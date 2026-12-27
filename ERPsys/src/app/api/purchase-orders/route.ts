import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateBoqLineTotal, roundMoney, toDecimal } from "@/lib/math/calculations";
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
      tx.purchaseOrder.findMany({
        orderBy: [{ orderDate: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: {
          project: { select: { code: true, name: true } },
          party: { select: { code: true, name: true } },
          lines: true,
        },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب أوامر الشراء",
      "GET /api/purchase-orders error"
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();
    const { poNumber, projectId, supplierId, deliveryDate, items } = body;

    if (!poNumber || !projectId || !supplierId || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "رقم أمر الشراء والمشروع والمورد وبند واحد على الأقل مطلوبة" },
        { status: 400 }
      );
    }

    for (const item of items as Array<{ description?: string; quantity?: number; unitPrice?: number }>) {
      if (
        !item.description ||
        Number(item.quantity) <= 0 ||
        Number(item.unitPrice) < 0 ||
        !Number.isFinite(Number(item.quantity)) ||
        !Number.isFinite(Number(item.unitPrice))
      ) {
        return NextResponse.json(
          { error: "كل بند يجب أن يحتوي على وصف وكمية أكبر من صفر وسعر غير سالب" },
          { status: 400 }
        );
      }
    }

    const normalizedLines = items.map(
      (item: {
        costCode?: string;
        description: string;
        unit: string;
        quantity: number;
        unitPrice: number;
      }) => {
        const qty = Number(item.quantity);
        const price = Number(item.unitPrice);
        return {
          tenantId,
          costCode: String(item.costCode || "CC-GEN-01").trim(),
          description: String(item.description).trim(),
          unit: String(item.unit || "وحدة").trim(),
          qty,
          unitPrice: price,
          lineTotal: calculateBoqLineTotal(qty, price),
        };
      }
    );

    const totalDec = normalizedLines.reduce(
      (sum, line) => sum.plus(line.lineTotal),
      new Decimal(0)
    );
    const totalAmount = roundMoney(totalDec);

    const po = await withTenant(tenantId, async (tx) => {
      const [project, party, tenant] = await Promise.all([
        tx.project.findFirst({ where: { id: projectId, deletedAt: null } }),
        tx.party.findFirst({ where: { id: supplierId, deletedAt: null } }),
        tx.tenant.findUnique({ where: { id: tenantId }, select: { vatRate: true } }),
      ]);

      if (!project || !party) {
        throw new Error("REF_NOT_FOUND");
      }

      const vatRate = toDecimal(tenant?.vatRate?.toString() ?? "0.15");
      const vatAmount = roundMoney(totalDec.mul(vatRate));

      const created = await tx.purchaseOrder.create({
        data: {
          tenantId,
          poNumber: String(poNumber).trim(),
          projectId,
          partyId: supplierId,
          orderDate: new Date(),
          deliveryDate: deliveryDate ? new Date(deliveryDate) : new Date(),
          totalAmount,
          vatAmount,
          approvalStatus: "SENT",
          lines: { create: normalizedLines },
        },
        include: { lines: true },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "PurchaseOrder",
        entityId: created.id,
        diffJson: { poNumber: created.poNumber, totalAmount, vatAmount },
      });

      return created;
    });

    return NextResponse.json(po, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "REF_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع أو المورد غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر إنشاء أمر الشراء",
      "POST /api/purchase-orders error"
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { poId, poNumber, deliveryDate, approvalStatus } = await req.json();

    if (!poId) return NextResponse.json({ error: "poId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.purchaseOrder.findFirst({
        where: { id: poId },
        include: { lines: { include: { grns: true } } },
      });
      if (!existing) throw new Error("PO_NOT_FOUND");

      const hasGrns = existing.lines.some((l) => l.grns.length > 0);
      if (approvalStatus === "CANCELLED" && hasGrns) {
        throw new Error("PO_HAS_RECEIPTS");
      }

      const next = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          poNumber: poNumber !== undefined ? String(poNumber).trim() : existing.poNumber,
          deliveryDate: deliveryDate ? new Date(deliveryDate) : existing.deliveryDate,
          approvalStatus: approvalStatus ? String(approvalStatus).toUpperCase() : existing.approvalStatus,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "PurchaseOrder",
        entityId: existing.id,
        diffJson: { poNumber: next.poNumber, approvalStatus: next.approvalStatus, deliveryDate: next.deliveryDate },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "PO_NOT_FOUND") {
      return NextResponse.json({ error: "أمر الشراء غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "PO_HAS_RECEIPTS") {
      return NextResponse.json(
        { error: "لا يمكن إلغاء أمر شراء تم تسجيل استلام بضاعة عليه" },
        { status: 422 }
      );
    }
    return handleApiError(error, "تعذر تحديث أمر الشراء", "PATCH /api/purchase-orders error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const poId = req.nextUrl.searchParams.get("poId");
    if (!poId) return NextResponse.json({ error: "poId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.purchaseOrder.findFirst({
        where: { id: poId },
        include: {
          lines: { include: { grns: true } },
          invoices: { select: { id: true } },
        },
      });
      if (!existing) throw new Error("PO_NOT_FOUND");
      if (existing.lines.some((l) => l.grns.length > 0) || existing.invoices.length > 0) {
        throw new Error("PO_HAS_LINKS");
      }

      await tx.poLine.deleteMany({ where: { poId: existing.id } });
      await tx.purchaseOrder.delete({ where: { id: existing.id } });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "PurchaseOrder",
        entityId: existing.id,
        diffJson: { poNumber: existing.poNumber },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "PO_NOT_FOUND") {
      return NextResponse.json({ error: "أمر الشراء غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "PO_HAS_LINKS") {
      return NextResponse.json(
        { error: "لا يمكن حذف أمر شراء مرتبط بسندات استلام أو فواتير موردين" },
        { status: 422 }
      );
    }
    return handleApiError(error, "تعذر حذف أمر الشراء", "DELETE /api/purchase-orders error");
  }
}
