import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateSpaceGeometry, estimateMaterialFromSurface } from "@/lib/math/estimation";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");

    const lines = await withTenant(tenantId, (tx) =>
      tx.quantityEstimateLine.findMany({
        where: projectId ? { projectId } : undefined,
        orderBy: { createdAt: "desc" },
        include: {
          space: { select: { buildingName: true, floorName: true, unitName: true, spaceName: true } },
          spec: { select: { code: true, name: true, baseUnit: true } },
          product: { select: { name: true, packUnit: true, packContentQty: true } },
          boqItem: { select: { id: true, itemNo: true, description: true, qty: true } },
          supplierOffer: {
            select: {
              id: true,
              unitPrice: true,
              validTo: true,
              party: { select: { name: true } },
            },
          },
        },
      })
    );

    return NextResponse.json(lines);
  } catch (error) {
    return handleApiError(error, "تعذر جلب سطور التقدير الكمي", "GET /api/estimation/estimates error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      projectId,
      spaceId,
      finishSystemId,
      surfaceType = "WALL",
      supplierOfferId,
      boqItemId,
    } = await req.json();

    if (!projectId || !spaceId || !finishSystemId) {
      return NextResponse.json(
        { error: "المشروع والفراغ ونظام التشطيب مطلوبة" },
        { status: 400 }
      );
    }

    const result = await withTenant(tenantId, async (tx) => {
      const [space, finishSystem] = await Promise.all([
        tx.projectSpace.findFirst({
          where: { id: spaceId, projectId },
          include: { openings: true },
        }),
        tx.finishSystem.findFirst({
          where: { id: finishSystemId },
          include: {
            layers: {
              orderBy: { stepOrder: "asc" },
              include: { spec: true, product: true },
            },
          },
        }),
      ]);

      if (!space) throw new Error("SPACE_NOT_FOUND");
      if (!finishSystem) throw new Error("FINISH_SYSTEM_NOT_FOUND");

      const geo = calculateSpaceGeometry({
        lengthM: Number(space.lengthM),
        widthM: Number(space.widthM),
        heightM: Number(space.heightM),
        openings: space.openings.map((o) => ({
          label: o.label,
          openingType: o.openingType,
          widthM: Number(o.widthM),
          heightM: Number(o.heightM),
          count: o.count,
        })),
        manualFloorArea: space.manualFloorArea !== null ? Number(space.manualFloorArea) : undefined,
        manualWallArea: space.manualWallArea !== null ? Number(space.manualWallArea) : undefined,
        manualCeilingArea: space.manualCeilingArea !== null ? Number(space.manualCeilingArea) : undefined,
      });

      const targetArea =
        surfaceType === "FLOOR"
          ? geo.effectiveFloorArea
          : surfaceType === "CEILING"
            ? geo.effectiveCeilingArea
            : geo.effectiveWallArea;

      let linkedBoqQty: number | null = null;
      if (boqItemId) {
        const boq = await tx.boqItem.findFirst({ where: { id: boqItemId, projectId, deletedAt: null } });
        if (boq) linkedBoqQty = Number(boq.qty);
      }

      const createdLines = [];
      const warnings: Array<{ specName: string; missingFields: string[] }> = [];

      for (const layer of finishSystem.layers) {
        const est = estimateMaterialFromSurface({
          surfaceArea: targetArea,
          coatsCount: layer.coatsCount,
          coverageRatePerUnit:
            layer.coverageRatePerUnit !== null ? Number(layer.coverageRatePerUnit) : null,
          wastePct: layer.wastePct !== null ? Number(layer.wastePct) : null,
          packContentQty: layer.product ? Number(layer.product.packContentQty) : null,
          isTechnicalVerified: layer.isTechnicalVerified,
        });

        if (est.status === "INCOMPLETE_TECHNICAL_DATA") {
          warnings.push({
            specName: layer.spec.name,
            missingFields: est.missingFields,
          });
        }

        const line = await tx.quantityEstimateLine.create({
          data: {
            tenantId,
            projectId,
            spaceId: space.id,
            boqItemId: boqItemId || null,
            specId: layer.specId,
            productId: layer.productId,
            supplierOfferId: supplierOfferId || null,
            surfaceType,
            calculationFormula: est.formulaText,
            theoreticalQty: est.theoreticalQty ?? 0,
            wasteQty: est.wasteQty ?? 0,
            totalWithWasteQty: est.totalWithWasteQty ?? 0,
            packCountCeil: est.commercialPackCount ?? 0,
            boqQtySnapshot: linkedBoqQty,
            approvalStatus:
              est.status === "INCOMPLETE_TECHNICAL_DATA" ? "INCOMPLETE_DATA" : "DRAFT",
            createdBy: userId,
          },
        });
        createdLines.push(line);
      }

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "QuantityEstimate",
        entityId: space.id,
        diffJson: {
          finishSystem: finishSystem.code,
          surfaceType,
          targetArea,
          linesCount: createdLines.length,
          warningsCount: warnings.length,
        },
      });

      return { geometry: geo, lines: createdLines, warnings };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === "SPACE_NOT_FOUND" || error.message === "FINISH_SYSTEM_NOT_FOUND")) {
      return NextResponse.json({ error: "الفراغ أو نظام التشطيب غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حساب وحفظ التقدير", "POST /api/estimation/estimates error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      estimateId,
      boqItemId,
      manualAdjustedQty,
      adjustmentReason,
      approvedQty,
      approvalStatus,
      varianceReason,
    } = body;
    const { tenantId, userId } = await requirePermission(
      approvalStatus === "APPROVED" ? "boq:approve" : "boq:write"
    );
    await assertTenantLicenseWritable(tenantId);

    if (!estimateId) {
      return NextResponse.json({ error: "estimateId مطلوب" }, { status: 400 });
    }
    if (
      (manualAdjustedQty !== undefined && (!Number.isFinite(Number(manualAdjustedQty)) || Number(manualAdjustedQty) < 0)) ||
      (approvedQty !== undefined && (!Number.isFinite(Number(approvedQty)) || Number(approvedQty) < 0))
    ) {
      return NextResponse.json(
        { error: "الكميات المعدلة أو المعتمدة لا يمكن أن تكون سالبة" },
        { status: 400 }
      );
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.quantityEstimateLine.findFirst({ where: { id: estimateId } });
      if (!existing) throw new Error("NOT_FOUND");

      if (approvalStatus === "APPROVED" && existing.approvalStatus === "INCOMPLETE_DATA") {
        throw new Error("INCOMPLETE_DATA_CANNOT_APPROVE");
      }

      let boqSnapshot = existing.boqQtySnapshot;
      if (boqItemId) {
        const boq = await tx.boqItem.findFirst({
          where: { id: boqItemId, projectId: existing.projectId, deletedAt: null },
        });
        if (!boq) throw new Error("BOQ_NOT_FOUND");
        boqSnapshot = boq.qty;
      }

      const next = await tx.quantityEstimateLine.update({
        where: { id: existing.id },
        data: {
          boqItemId: boqItemId !== undefined ? boqItemId : existing.boqItemId,
          boqQtySnapshot: boqSnapshot,
          manualAdjustedQty:
            manualAdjustedQty !== undefined ? Number(manualAdjustedQty) : existing.manualAdjustedQty,
          adjustmentReason: adjustmentReason ?? existing.adjustmentReason,
          approvedQty: approvedQty !== undefined ? Number(approvedQty) : existing.approvedQty,
          approvalStatus: approvalStatus ?? existing.approvalStatus,
          varianceReason: varianceReason ?? existing.varianceReason,
          approvedBy: approvalStatus === "APPROVED" ? userId : existing.approvedBy,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: approvalStatus === "APPROVED" ? "APPROVE" : "UPDATE",
        entity: "QuantityEstimateLine",
        entityId: existing.id,
        diffJson: { boqItemId, approvedQty, approvalStatus, varianceReason },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "INCOMPLETE_DATA_CANNOT_APPROVE") {
      return NextResponse.json(
        { error: "لا يمكن اعتماد تقدير بياناته الفنية ناقصة (INCOMPLETE_DATA)" },
        { status: 422 }
      );
    }
    if (error instanceof Error && (error.message === "NOT_FOUND" || error.message === "BOQ_NOT_FOUND")) {
      return NextResponse.json({ error: "السجل أو بند BOQ غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث التقدير", "PATCH /api/estimation/estimates error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const estimateId = req.nextUrl.searchParams.get("estimateId");
    if (!estimateId) {
      return NextResponse.json({ error: "estimateId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.quantityEstimateLine.findFirst({ where: { id: estimateId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.quantityEstimateLine.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "DELETE",
        entity: "QuantityEstimateLine",
        entityId: existing.id,
        diffJson: { surfaceType: existing.surfaceType },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "سطر التقدير غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف سطر التقدير", "DELETE /api/estimation/estimates error");
  }
}
