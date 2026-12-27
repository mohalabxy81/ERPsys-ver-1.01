import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import {
  calculateBoqLineTotal,
  calculateRateAnalysisNetCost,
  toDecimal,
} from "@/lib/math/calculations";
import { calculateRateMarkup } from "@/lib/math/pricing";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("boq:read");
    const overheadPct = Number(req.nextUrl.searchParams.get("overheadPct") ?? 0.1);
    const profitPct = Number(req.nextUrl.searchParams.get("profitPct") ?? 0.15);

    if (
      !Number.isFinite(overheadPct) ||
      overheadPct < 0 ||
      overheadPct > 1 ||
      !Number.isFinite(profitPct) ||
      profitPct < 0 ||
      profitPct > 1
    ) {
      return NextResponse.json(
        { error: "نسب المصاريف غير المباشرة والربح يجب أن تكون بين 0 و 1" },
        { status: 400 }
      );
    }

    const data = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        select: { id: true, code: true, name: true },
      });
      if (!project) return null;

      const [boqItems, workRates, marketOffers] = await Promise.all([
        tx.boqItem.findMany({
          where: { projectId, deletedAt: null, isGroup: false },
          orderBy: { itemNo: "asc" },
          include: { rates: true },
        }),
        tx.contractorWorkRate.findMany({
          where: { isApproved: true },
          orderBy: [{ specialty: "asc" }, { unitRate: "asc" }],
          include: { party: { select: { name: true } } },
        }),
        tx.supplierOffer.findMany({
          where: {
            isApproved: true,
            isSpecCompliant: true,
            validTo: { gte: new Date() },
          },
          orderBy: { unitPrice: "asc" },
          include: {
            party: { select: { name: true } },
            product: { select: { name: true, baseUnit: true } },
            spec: { select: { code: true, name: true, baseUnit: true } },
          },
          take: 50,
        }),
      ]);

      const itemsWithPricing = boqItems.map((item) => {
        const directCostDec = item.rates.reduce(
          (sum, r) => sum.plus(toDecimal(r.netCost.toString())),
          new Decimal(0)
        );
        const markup = calculateRateMarkup({
          directCostPerUnit: directCostDec.toString(),
          overheadPct,
          profitPct,
          currentUnitRate: item.unitRate.toString(),
        });
        return {
          id: item.id,
          itemNo: item.itemNo,
          description: item.description,
          unit: item.unit,
          qty: Number(item.qty),
          unitRate: Number(item.unitRate),
          totalAmount: Number(item.totalAmount),
          costCode: item.costCode,
          rates: item.rates.map((r) => ({
            id: r.id,
            resourceType: r.resourceType,
            resourceName: r.resourceName,
            qtyPerUnit: Number(r.qtyPerUnit),
            unitCost: Number(r.unitCost),
            wastePct: Number(r.wastePct),
            netCost: Number(r.netCost),
          })),
          pricing: markup,
        };
      });

      return {
        project,
        overheadPct,
        profitPct,
        items: itemsWithPricing,
        workRates: workRates.map((w) => ({
          id: w.id,
          rateCode: w.rateCode,
          specialty: w.specialty,
          activityDescription: w.activityDescription,
          unit: w.unit,
          unitRate: Number(w.unitRate),
          partyName: w.party.name,
        })),
        marketOffers: marketOffers.map((o) => ({
          id: o.id,
          partyName: o.party.name,
          specName: o.spec.name,
          productName: o.product.name,
          saleUnit: o.saleUnit,
          baseUnit: o.product.baseUnit,
          packContentQty: Number(o.packContentQty),
          unitPrice: Number(o.unitPrice),
          baseUnitPrice: toDecimal(o.unitPrice.toString())
            .div(toDecimal(o.packContentQty.toString()))
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber(),
        })),
      };
    });

    if (!data) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب تحليل الأسعار",
      "GET /api/projects/[id]/rate-analysis error"
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { boqId, resourceType, resourceName, qtyPerUnit, unitCost, wastePct } =
      await req.json();

    if (!boqId || !resourceType || !resourceName || qtyPerUnit === undefined || unitCost === undefined) {
      return NextResponse.json({ error: "جميع بيانات تحليل السعر مطلوبة" }, { status: 400 });
    }

    if (
      Number(qtyPerUnit) <= 0 ||
      Number(unitCost) < 0 ||
      Number(wastePct ?? 0) < 0 ||
      !Number.isFinite(Number(qtyPerUnit)) ||
      !Number.isFinite(Number(unitCost))
    ) {
      return NextResponse.json(
        { error: "الكمية يجب أن تكون أكبر من صفر والتكلفة ونسبة الهالك غير سالبة" },
        { status: 400 }
      );
    }

    const netCost = calculateRateAnalysisNetCost(qtyPerUnit, unitCost, wastePct ?? 0);

    const rate = await withTenant(tenantId, async (tx) => {
      const boq = await tx.boqItem.findFirst({
        where: { id: boqId, projectId, deletedAt: null },
      });
      if (!boq) {
        throw new Error("BOQ_NOT_FOUND");
      }

      const created = await tx.rateAnalysis.create({
        data: {
          tenantId,
          boqId,
          resourceType: String(resourceType).trim(),
          resourceName: String(resourceName).trim(),
          qtyPerUnit: Number(qtyPerUnit),
          unitCost: Number(unitCost),
          wastePct: Number(wastePct ?? 0),
          netCost,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "RateAnalysis",
        entityId: created.id,
        diffJson: { boqId, resourceName: created.resourceName, netCost },
      });

      return created;
    });

    return NextResponse.json(rate, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "BOQ_NOT_FOUND") {
      return NextResponse.json({ error: "بند المقايسة غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر إضافة تحليل السعر",
      "POST /api/projects/[id]/rate-analysis error"
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { boqId, newUnitRate } = await req.json();

    if (!boqId || newUnitRate === undefined || Number(newUnitRate) < 0 || !Number.isFinite(Number(newUnitRate))) {
      return NextResponse.json(
        { error: "معرف البند وسعر الوحدة الجديد غير السالب مطلوبان" },
        { status: 400 }
      );
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const boq = await tx.boqItem.findFirst({
        where: { id: boqId, projectId, deletedAt: null },
      });
      if (!boq) throw new Error("BOQ_NOT_FOUND");

      const totalAmount = calculateBoqLineTotal(boq.qty.toString(), Number(newUnitRate));
      const next = await tx.boqItem.update({
        where: { id: boq.id },
        data: {
          unitRate: Number(newUnitRate),
          totalAmount,
          version: boq.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "BoqItem",
        entityId: boq.id,
        diffJson: {
          oldUnitRate: Number(boq.unitRate),
          newUnitRate: Number(newUnitRate),
          totalAmount,
        },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "BOQ_NOT_FOUND") {
      return NextResponse.json({ error: "بند المقايسة غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر تحديث سعر البند",
      "PATCH /api/projects/[id]/rate-analysis error"
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const rateId = req.nextUrl.searchParams.get("rateId");
    if (!rateId) {
      return NextResponse.json({ error: "rateId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.rateAnalysis.findFirst({
        where: { id: rateId, boq: { projectId } },
      });
      if (!existing) throw new Error("RATE_NOT_FOUND");

      await tx.rateAnalysis.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "RateAnalysis",
        entityId: existing.id,
        diffJson: { resourceName: existing.resourceName, netCost: Number(existing.netCost) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_NOT_FOUND") {
      return NextResponse.json({ error: "مكون تحليل السعر غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر حذف مكون تحليل السعر",
      "DELETE /api/projects/[id]/rate-analysis error"
    );
  }
}
