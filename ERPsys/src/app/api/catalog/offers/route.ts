import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { compareOffersForSpec } from "@/lib/math/offers";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const specId = req.nextUrl.searchParams.get("specId");
    const targetProductId = req.nextUrl.searchParams.get("targetProductId") ?? undefined;
    const compare = req.nextUrl.searchParams.get("compare") === "1";
    const compareByParam = req.nextUrl.searchParams.get("compareBy");
    const compareBy =
      compareByParam === "LANDED_COST" ? "LANDED_COST" : "UNIT_PRICE";
    const orderPackQtyParam = req.nextUrl.searchParams.get("orderPackQty");
    const orderPackQty =
      orderPackQtyParam && Number(orderPackQtyParam) > 0
        ? Number(orderPackQtyParam)
        : undefined;
    const pagination = parsePaginationParams(req.nextUrl.searchParams, {
      defaultLimit: compare ? 100 : 50,
      maxLimit: compare ? 200 : 100,
    });

    const rows = await withTenant(tenantId, (tx) =>
      tx.supplierOffer.findMany({
        where: specId ? { specId } : undefined,
        orderBy: [{ validTo: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: {
          party: { select: { id: true, code: true, name: true } },
          product: {
            include: { brand: { select: { name: true } } },
          },
          spec: { select: { id: true, code: true, name: true, baseUnit: true } },
        },
      })
    );
    const { items: offers, headers } = slicePaginatedRows(rows, pagination.limit);

    if (compare) {
      const comparison = compareOffersForSpec(
        offers.map((o) => ({
          id: o.id,
          partyId: o.partyId,
          partyName: o.party.name,
          productId: o.productId,
          productName: o.product.name,
          brandName: o.product.brand.name,
          currency: o.currency,
          unitPrice: Number(o.unitPrice),
          saleUnit: o.saleUnit,
          baseUnit: o.product.baseUnit,
          packContentQty: Number(o.packContentQty),
          discountPct: Number(o.discountPct),
          taxRatePct: Number(o.taxRatePct),
          deliveryFee: Number(o.deliveryFee),
          extraFee: Number(o.extraFee),
          validFrom: o.validFrom,
          validTo: o.validTo,
          minOrderQty: Number(o.minOrderQty),
          leadTimeDays: o.leadTimeDays,
          documentRef: o.documentRef,
          documentStatus: o.documentStatus,
          isSpecCompliant: o.isSpecCompliant,
          isApproved: o.isApproved,
        })),
        { targetProductId, compareBy, orderPackQty }
      );
      return NextResponse.json({ rawCount: offers.length, ...comparison }, { headers });
    }

    return NextResponse.json(offers, { headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب عروض الموردين", "GET /api/catalog/offers error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();
    const {
      partyId,
      productId,
      specId,
      supplierSku,
      unitPrice,
      saleUnit,
      packContentQty,
      discountPct,
      taxRatePct,
      deliveryFee,
      extraFee,
      validFrom,
      validTo,
      minOrderQty,
      leadTimeDays,
      paymentTerms,
      stockAvailableQty,
      stockSource,
      documentRef,
      isSpecCompliant,
    } = body;

    if (!partyId || !productId || !specId || unitPrice === undefined || !saleUnit || !packContentQty || !validFrom || !validTo) {
      return NextResponse.json(
        { error: "المورد والمنتج والمواصفة والسعر والعبوة وتواريخ الصلاحية مطلوبة" },
        { status: 400 }
      );
    }

    if (
      Number(unitPrice) < 0 ||
      Number(packContentQty) <= 0 ||
      Number(deliveryFee ?? 0) < 0 ||
      Number(extraFee ?? 0) < 0 ||
      Number(minOrderQty ?? 1) <= 0
    ) {
      return NextResponse.json(
        { error: "قيم السعر أو العبوة أو الرسوم أو الحد الأدنى للطلب غير صالحة" },
        { status: 400 }
      );
    }

    const fromDate = new Date(validFrom);
    const toDate = new Date(validTo);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || fromDate > toDate) {
      return NextResponse.json(
        { error: "تواريخ صلاحية العرض غير صالحة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const [party, product, spec, tenant] = await Promise.all([
        tx.party.findFirst({ where: { id: partyId, deletedAt: null } }),
        tx.commercialProduct.findFirst({ where: { id: productId } }),
        tx.materialSpec.findFirst({ where: { id: specId } }),
        tx.tenant.findUnique({ where: { id: tenantId }, select: { vatRate: true } }),
      ]);
      if (!party || !product || !spec) {
        throw new Error("REF_NOT_FOUND");
      }

      const offer = await tx.supplierOffer.create({
        data: {
          tenantId,
          partyId,
          productId,
          specId,
          supplierSku: supplierSku ? String(supplierSku).trim() : null,
          unitPrice: Number(unitPrice),
          saleUnit: String(saleUnit).trim(),
          packContentQty: Number(packContentQty),
          discountPct: discountPct !== undefined ? Number(discountPct) : 0,
          taxRatePct: taxRatePct !== undefined ? Number(taxRatePct) : Number(tenant?.vatRate ?? 0.15),
          deliveryFee: deliveryFee !== undefined ? Number(deliveryFee) : 0,
          extraFee: extraFee !== undefined ? Number(extraFee) : 0,
          validFrom: fromDate,
          validTo: toDate,
          minOrderQty: minOrderQty !== undefined ? Number(minOrderQty) : 1,
          leadTimeDays: leadTimeDays !== undefined ? Number(leadTimeDays) : 3,
          paymentTerms: paymentTerms ? String(paymentTerms).trim() : null,
          stockAvailableQty: stockAvailableQty !== undefined ? Number(stockAvailableQty) : null,
          stockSource: stockSource ? String(stockSource).trim() : null,
          stockUpdatedAt: stockAvailableQty !== undefined ? new Date() : null,
          documentRef: documentRef ? String(documentRef).trim() : null,
          documentStatus: "PENDING",
          isSpecCompliant: isSpecCompliant !== undefined ? Boolean(isSpecCompliant) : true,
          isApproved: false,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "SupplierOffer",
        entityId: offer.id,
        diffJson: { partyId, productId, unitPrice: Number(unitPrice), validTo },
      });

      return offer;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "REF_NOT_FOUND") {
      return NextResponse.json({ error: "المورد أو المنتج أو المواصفة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة عرض المورد", "POST /api/catalog/offers error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      offerId,
      isApproved,
      documentStatus,
      unitPrice,
      discountPct,
      deliveryFee,
      extraFee,
      validFrom,
      validTo,
      minOrderQty,
      leadTimeDays,
      isSpecCompliant,
    } = body;
    const { tenantId, userId } = await requirePermission(
      isApproved !== undefined || documentStatus === "APPROVED"
        ? "commercial:approve"
        : "procurement:write"
    );
    await assertTenantLicenseWritable(tenantId);
    if (!offerId) {
      return NextResponse.json({ error: "offerId مطلوب" }, { status: 400 });
    }
    if (
      (unitPrice !== undefined && Number(unitPrice) < 0) ||
      (deliveryFee !== undefined && Number(deliveryFee) < 0) ||
      (extraFee !== undefined && Number(extraFee) < 0) ||
      (minOrderQty !== undefined && Number(minOrderQty) <= 0)
    ) {
      return NextResponse.json({ error: "قيم الأسعار أو الرسوم أو الحد الأدنى غير صالحة" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.supplierOffer.findFirst({ where: { id: offerId } });
      if (!existing) throw new Error("NOT_FOUND");

      const nextFrom = validFrom !== undefined ? new Date(validFrom) : existing.validFrom;
      const nextTo = validTo !== undefined ? new Date(validTo) : existing.validTo;
      if (Number.isNaN(nextFrom.getTime()) || Number.isNaN(nextTo.getTime()) || nextFrom > nextTo) {
        throw new Error("INVALID_DATES");
      }

      const next = await tx.supplierOffer.update({
        where: { id: existing.id },
        data: {
          isApproved: isApproved !== undefined ? Boolean(isApproved) : existing.isApproved,
          documentStatus: documentStatus ?? existing.documentStatus,
          unitPrice: unitPrice !== undefined ? Number(unitPrice) : existing.unitPrice,
          discountPct: discountPct !== undefined ? Number(discountPct) : existing.discountPct,
          deliveryFee: deliveryFee !== undefined ? Number(deliveryFee) : existing.deliveryFee,
          extraFee: extraFee !== undefined ? Number(extraFee) : existing.extraFee,
          validFrom: nextFrom,
          validTo: nextTo,
          minOrderQty: minOrderQty !== undefined ? Number(minOrderQty) : existing.minOrderQty,
          leadTimeDays: leadTimeDays !== undefined ? Number(leadTimeDays) : existing.leadTimeDays,
          isSpecCompliant: isSpecCompliant !== undefined ? Boolean(isSpecCompliant) : existing.isSpecCompliant,
          version: existing.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: isApproved ? "APPROVE" : "UPDATE",
        entity: "SupplierOffer",
        entityId: existing.id,
        diffJson: {
          isApproved: next.isApproved,
          documentStatus: next.documentStatus,
          unitPrice: Number(next.unitPrice),
        },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_DATES") {
      return NextResponse.json({ error: "تواريخ الصلاحية غير صالحة" }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث العرض", "PATCH /api/catalog/offers error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const offerId = req.nextUrl.searchParams.get("offerId");
    if (!offerId) return NextResponse.json({ error: "offerId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.supplierOffer.findFirst({ where: { id: offerId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.supplierOffer.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "SupplierOffer",
        entityId: existing.id,
        diffJson: { partyId: existing.partyId, productId: existing.productId },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف العرض", "DELETE /api/catalog/offers error");
  }
}
