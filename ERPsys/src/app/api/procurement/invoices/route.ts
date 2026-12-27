import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { evaluateThreeWayMatch } from "@/lib/math/procurement";
import { roundMoney, toDecimal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const pagination = parsePaginationParams(req.nextUrl.searchParams);
    const rows = await withTenant(tenantId, (tx) =>
      tx.apInvoice.findMany({
        orderBy: [{ invoiceDate: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: {
          po: { select: { poNumber: true } },
          party: { select: { name: true } },
          lines: {
            include: {
              poLine: { select: { description: true, unit: true, costCode: true } },
            },
          },
        },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب فواتير الموردين",
      "GET /api/procurement/invoices error"
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("finance:write");
    await assertTenantLicenseWritable(tenantId);
    const { poId, vendorInvoiceNo, lines } = await req.json();

    if (!poId || !vendorInvoiceNo || !Array.isArray(lines) || lines.length === 0) {
      return NextResponse.json(
        { error: "أمر الشراء ورقم فاتورة المورد وبنود الفاتورة مطلوبة" },
        { status: 400 }
      );
    }

    const normalizedVendorInvNo = String(vendorInvoiceNo).trim();
    if (!normalizedVendorInvNo) {
      return NextResponse.json({ error: "رقم فاتورة المورد غير صالح" }, { status: 400 });
    }

    // Reject duplicate poLineId in the same request and non-positive quantities
    const seenLineIds = new Set<string>();
    for (const invLine of lines as Array<{ poLineId?: string; qty?: number; unitPrice?: number }>) {
      if (!invLine.poLineId || seenLineIds.has(invLine.poLineId)) {
        return NextResponse.json(
          { error: "معرفات بنود أمر الشراء غير صالحة أو مكررة في الفاتورة" },
          { status: 400 }
        );
      }
      seenLineIds.add(invLine.poLineId);
      if (
        invLine.qty === undefined ||
        invLine.unitPrice === undefined ||
        Number(invLine.qty) <= 0 ||
        Number(invLine.unitPrice) < 0 ||
        !Number.isFinite(Number(invLine.qty)) ||
        !Number.isFinite(Number(invLine.unitPrice))
      ) {
        return NextResponse.json(
          { error: "كمية البند يجب أن تكون أكبر من صفر وسعر الوحدة غير سالب" },
          { status: 400 }
        );
      }
    }

    const result = await withTenant(tenantId, async (tx) => {
      const [po, tenant] = await Promise.all([
        tx.purchaseOrder.findFirst({
          where: { id: poId },
          include: {
            lines: {
              include: {
                grns: true,
                invoiceLines: {
                  where: {
                    apInvoice: {
                      matchStatus: { notIn: ["MISMATCH", "REJECTED", "CANCELLED"] },
                    },
                  },
                },
              },
            },
          },
        }),
        tx.tenant.findUnique({
          where: { id: tenantId },
          select: { vatRate: true },
        }),
      ]);

      if (!po) {
        throw new Error("PO_NOT_FOUND");
      }

      const duplicate = await tx.apInvoice.findFirst({
        where: { partyId: po.partyId, vendorInvoiceNo: normalizedVendorInvNo },
        select: { id: true },
      });
      if (duplicate) {
        throw new Error("DUPLICATE_VENDOR_INVOICE");
      }

      const matchInputs = (
        lines as Array<{ poLineId: string; qty: number; unitPrice: number }>
      ).map((invLine) => {
        const poLine = po.lines.find((l) => l.id === invLine.poLineId);
        if (!poLine) {
          throw new Error("PO_LINE_NOT_FOUND");
        }
        const grnQty = poLine.grns.reduce(
          (s, g) => s.plus(toDecimal(g.receivedQty.toString())),
          new Decimal(0)
        );
        const previouslyInvoicedQty = poLine.invoiceLines.reduce(
          (s, il) => s.plus(toDecimal(il.qty.toString())),
          new Decimal(0)
        );
        return {
          lineNo: poLine.description,
          poQty: poLine.qty.toString(),
          poUnitPrice: poLine.unitPrice.toString(),
          grnQty: grnQty.toString(),
          previouslyInvoicedQty: previouslyInvoicedQty.toString(),
          invoiceQty: invLine.qty,
          invoiceUnitPrice: invLine.unitPrice,
        };
      });

      const match = evaluateThreeWayMatch(matchInputs, {
        toleranceQtyPct: 0.02,
        tolerancePricePct: 0.02,
        allowPartial: true,
      });

      if (match.matchStatus === "MISMATCH") {
        return { blocked: true as const, match };
      }

      const persistedLines = (
        lines as Array<{ poLineId: string; qty: number; unitPrice: number }>
      ).map((l) => {
        const qtyDec = toDecimal(l.qty);
        const priceDec = toDecimal(l.unitPrice);
        const lineTotal = roundMoney(qtyDec.mul(priceDec));
        return {
          tenantId,
          poLineId: l.poLineId,
          qty: qtyDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
          unitPrice: roundMoney(priceDec),
          lineTotal,
        };
      });

      const netDec = persistedLines.reduce(
        (sum, l) => sum.plus(l.lineTotal),
        new Decimal(0)
      );
      const vatRate = toDecimal(tenant?.vatRate?.toString() ?? "0.15");
      const netAmount = roundMoney(netDec);
      const vatAmount = roundMoney(netDec.mul(vatRate));
      const grossAmount = roundMoney(netDec.plus(vatAmount));

      const created = await tx.apInvoice.create({
        data: {
          tenantId,
          poId: po.id,
          partyId: po.partyId,
          vendorInvoiceNo: normalizedVendorInvNo,
          invoiceDate: new Date(),
          netAmount,
          vatAmount,
          grossAmount,
          matchStatus: "MATCHED",
          createdBy: userId,
          lines: {
            create: persistedLines,
          },
        },
        include: { lines: true },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "ApInvoice",
        entityId: created.id,
        diffJson: {
          vendorInvoiceNo: normalizedVendorInvNo,
          netAmount,
          vatAmount,
          grossAmount,
          lineCount: persistedLines.length,
          matchStatus: "MATCHED",
        },
      });

      return { blocked: false as const, invoice: created };
    });

    if (result.blocked) {
      return NextResponse.json(
        {
          error: "فشل المطابقة الثلاثية (3-Way Match) — تم حظر الصرف",
          reasons: result.match.reasons,
        },
        { status: 422 }
      );
    }

    return NextResponse.json(result.invoice, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === "PO_NOT_FOUND" || error.message === "PO_LINE_NOT_FOUND")) {
      return NextResponse.json({ error: "أمر الشراء أو البند غير موجود" }, { status: 404 });
    }
    if (
      (error instanceof Error && error.message === "DUPLICATE_VENDOR_INVOICE") ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    ) {
      return NextResponse.json(
        { error: "رقم فاتورة المورد مسجل مسبقاً لهذا المورد" },
        { status: 409 }
      );
    }
    return handleApiError(
      error,
      "تعذر تسجيل فاتورة المورد",
      "POST /api/procurement/invoices error"
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("finance:write");
    await assertTenantLicenseWritable(tenantId);
    const { invoiceId, vendorInvoiceNo, invoiceDate, matchStatus } = await req.json();
    if (!invoiceId) {
      return NextResponse.json({ error: "invoiceId مطلوب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.apInvoice.findFirst({ where: { id: invoiceId } });
      if (!existing) throw new Error("INVOICE_NOT_FOUND");

      const nextDate = invoiceDate ? new Date(invoiceDate) : existing.invoiceDate;
      if (Number.isNaN(nextDate.getTime())) {
        throw new Error("INVALID_DATE");
      }

      const nextMatch = matchStatus
        ? ["MATCHED", "MISMATCH", "HOLD"].includes(String(matchStatus).toUpperCase())
          ? String(matchStatus).toUpperCase()
          : existing.matchStatus
        : existing.matchStatus;

      const next = await tx.apInvoice.update({
        where: { id: existing.id },
        data: {
          vendorInvoiceNo:
            vendorInvoiceNo !== undefined
              ? String(vendorInvoiceNo).trim()
              : existing.vendorInvoiceNo,
          invoiceDate: nextDate,
          matchStatus: nextMatch,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "ApInvoice",
        entityId: existing.id,
        diffJson: { vendorInvoiceNo: next.vendorInvoiceNo, matchStatus: next.matchStatus },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "INVOICE_NOT_FOUND") {
      return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_DATE") {
      return NextResponse.json({ error: "تاريخ الفاتورة غير صالح" }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "رقم فاتورة المورد مستخدم مسبقاً" }, { status: 409 });
    }
    return handleApiError(error, "تعذر تحديث الفاتورة", "PATCH /api/procurement/invoices error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("finance:write");
    await assertTenantLicenseWritable(tenantId);
    const invoiceId = req.nextUrl.searchParams.get("invoiceId");
    if (!invoiceId) {
      return NextResponse.json({ error: "invoiceId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.apInvoice.findFirst({ where: { id: invoiceId } });
      if (!existing) throw new Error("INVOICE_NOT_FOUND");

      await tx.apInvoiceLine.deleteMany({ where: { apInvoiceId: existing.id } });
      await tx.apInvoice.delete({ where: { id: existing.id } });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "ApInvoice",
        entityId: existing.id,
        diffJson: { vendorInvoiceNo: existing.vendorInvoiceNo, grossAmount: Number(existing.grossAmount) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "INVOICE_NOT_FOUND") {
      return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف الفاتورة", "DELETE /api/procurement/invoices error");
  }
}
