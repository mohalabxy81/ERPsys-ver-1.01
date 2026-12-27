import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { toDecimal } from "@/lib/math/calculations";
import { evaluateTakeoffFormula } from "@/lib/math/takeoff";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");

    const sheets = await withTenant(tenantId, (tx) =>
      tx.measurementSheet.findMany({
        where: projectId ? { projectId } : undefined,
        orderBy: { measurementDate: "desc" },
        include: {
          project: { select: { code: true, name: true } },
          boqItem: {
            select: {
              itemNo: true,
              description: true,
              unit: true,
              qty: true,
              approvedVariationQty: true,
              executedQty: true,
            },
          },
        },
      })
    );

    return NextResponse.json(sheets);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب محاضر القياس الموقعي (JMS)",
      "GET /api/boq/measurement-sheets error"
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      projectId,
      boqItemId,
      jmsNumber,
      locationReference,
      measurementDate,
      takeoffFormula,
      measuredQty,
      consultantRepName,
      contractorRepName,
      sheetStatus,
      strictContractCap,
    } = await req.json();

    if (
      !projectId ||
      !boqItemId ||
      !jmsNumber ||
      !locationReference ||
      !measurementDate ||
      !consultantRepName ||
      !contractorRepName
    ) {
      return NextResponse.json(
        { error: "جميع بيانات محضر القياس الموقعي (JMS) مطلوبة" },
        { status: 400 }
      );
    }

    const computedQty = takeoffFormula
      ? evaluateTakeoffFormula(String(takeoffFormula))
      : Number(measuredQty);

    if (!Number.isFinite(computedQty) || computedQty <= 0) {
      return NextResponse.json(
        { error: "الكمية المقاسة يجب أن تكون أكبر من صفر" },
        { status: 400 }
      );
    }

    const parsedDate = new Date(measurementDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "تاريخ القياس غير صالح" }, { status: 400 });
    }

    const ALLOWED_STATUSES = new Set(["DRAFT", "AGREED_ON_SITE", "DISPUTED"]);
    const status = sheetStatus ? String(sheetStatus).toUpperCase() : "AGREED_ON_SITE";
    if (!ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: "حالة محضر القياس غير صالحة" }, { status: 400 });
    }

    const sheet = await withTenant(tenantId, async (tx) => {
      const boqItem = await tx.boqItem.findFirst({
        where: { id: boqItemId, projectId, deletedAt: null },
      });

      if (!boqItem) {
        throw new Error("BOQ_ITEM_NOT_FOUND");
      }

      const contractualQty = toDecimal(boqItem.qty.toString()).plus(
        toDecimal(boqItem.approvedVariationQty.toString())
      );
      const currentExecuted = toDecimal(boqItem.executedQty.toString());
      const projectedExecuted =
        status === "AGREED_ON_SITE"
          ? currentExecuted.plus(toDecimal(computedQty))
          : currentExecuted;
      const overrunQty = Decimal.max(0, projectedExecuted.minus(contractualQty));

      if (strictContractCap && overrunQty.gt(0)) {
        throw new Error(`CONTRACT_QTY_EXCEEDED:${overrunQty.toDecimalPlaces(4).toString()}`);
      }

      const created = await tx.measurementSheet.create({
        data: {
          tenantId,
          projectId,
          boqItemId,
          jmsNumber: String(jmsNumber).trim(),
          locationReference: String(locationReference).trim(),
          measurementDate: parsedDate,
          takeoffFormula: takeoffFormula ? String(takeoffFormula).trim() : null,
          measuredQty: computedQty,
          consultantRepName: String(consultantRepName).trim(),
          contractorRepName: String(contractorRepName).trim(),
          sheetStatus: status,
        },
      });

      if (status === "AGREED_ON_SITE") {
        await tx.boqItem.update({
          where: { id: boqItem.id },
          data: {
            executedQty: projectedExecuted.toDecimalPlaces(4).toNumber(),
          },
        });
      }

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "MeasurementSheet",
        entityId: created.id,
        diffJson: {
          jmsNumber: created.jmsNumber,
          boqItemId,
          measuredQty: computedQty,
          sheetStatus: status,
          overrunQty: overrunQty.toNumber(),
        },
      });

      return {
        ...created,
        contractualQty: contractualQty.toNumber(),
        newExecutedQty: projectedExecuted.toNumber(),
        overrunQty: overrunQty.toNumber(),
        requiresVariationOrder: overrunQty.gt(0),
      };
    });

    return NextResponse.json(sheet, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "BOQ_ITEM_NOT_FOUND") {
      return NextResponse.json({ error: "بند المقايسة غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message.startsWith("CONTRACT_QTY_EXCEEDED:")) {
      const over = error.message.split(":")[1];
      return NextResponse.json(
        {
          error: `الكمية المنفذة تتجاوز الكمية التعاقدية المعتمدة بمقدار ${over}؛ يلزم إصدار أمر تغيير (VO)`,
        },
        { status: 422 }
      );
    }
    return handleApiError(
      error,
      "تعذر حفظ محضر القياس الموقعي",
      "POST /api/boq/measurement-sheets error"
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { sheetId, locationReference, takeoffFormula, measuredQty, sheetStatus } = await req.json();

    if (!sheetId) return NextResponse.json({ error: "sheetId مطلوب" }, { status: 400 });

    const ALLOWED_STATUSES = new Set(["DRAFT", "AGREED_ON_SITE", "DISPUTED"]);
    if (sheetStatus !== undefined && !ALLOWED_STATUSES.has(String(sheetStatus).toUpperCase())) {
      return NextResponse.json({ error: "حالة محضر القياس غير صالحة" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.measurementSheet.findFirst({
        where: { id: sheetId },
        include: { boqItem: true },
      });
      if (!existing) throw new Error("SHEET_NOT_FOUND");

      const nextQty =
        takeoffFormula !== undefined && takeoffFormula
          ? evaluateTakeoffFormula(String(takeoffFormula))
          : measuredQty !== undefined
            ? Number(measuredQty)
            : Number(existing.measuredQty);

      if (!Number.isFinite(nextQty) || nextQty <= 0) {
        throw new Error("INVALID_QTY");
      }

      const nextStatus = sheetStatus ? String(sheetStatus).toUpperCase() : existing.sheetStatus;

      const oldAgreedContribution =
        existing.sheetStatus === "AGREED_ON_SITE" ? toDecimal(existing.measuredQty.toString()) : new Decimal(0);
      const newAgreedContribution =
        nextStatus === "AGREED_ON_SITE" ? toDecimal(nextQty) : new Decimal(0);
      const delta = newAgreedContribution.minus(oldAgreedContribution);

      const next = await tx.measurementSheet.update({
        where: { id: existing.id },
        data: {
          locationReference:
            locationReference !== undefined ? String(locationReference).trim() : existing.locationReference,
          takeoffFormula:
            takeoffFormula !== undefined
              ? takeoffFormula
                ? String(takeoffFormula).trim()
                : null
              : existing.takeoffFormula,
          measuredQty: nextQty,
          sheetStatus: nextStatus,
        },
      });

      if (!delta.isZero()) {
        const nextExecuted = Decimal.max(
          0,
          toDecimal(existing.boqItem.executedQty.toString()).plus(delta)
        );
        await tx.boqItem.update({
          where: { id: existing.boqItemId },
          data: { executedQty: nextExecuted.toDecimalPlaces(4).toNumber() },
        });
      }

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "MeasurementSheet",
        entityId: existing.id,
        diffJson: { measuredQty: nextQty, sheetStatus: nextStatus },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "SHEET_NOT_FOUND") {
      return NextResponse.json({ error: "محضر القياس غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_QTY") {
      return NextResponse.json({ error: "الكمية المقاسة يجب أن تكون أكبر من صفر" }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث محضر القياس", "PATCH /api/boq/measurement-sheets error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const sheetId = req.nextUrl.searchParams.get("sheetId");
    if (!sheetId) return NextResponse.json({ error: "sheetId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.measurementSheet.findFirst({
        where: { id: sheetId },
        include: { boqItem: true },
      });
      if (!existing) throw new Error("SHEET_NOT_FOUND");

      if (existing.sheetStatus === "AGREED_ON_SITE") {
        const nextExecuted = Decimal.max(
          0,
          toDecimal(existing.boqItem.executedQty.toString()).minus(
            toDecimal(existing.measuredQty.toString())
          )
        );
        await tx.boqItem.update({
          where: { id: existing.boqItemId },
          data: { executedQty: nextExecuted.toDecimalPlaces(4).toNumber() },
        });
      }

      await tx.measurementSheet.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "MeasurementSheet",
        entityId: existing.id,
        diffJson: { jmsNumber: existing.jmsNumber, measuredQty: Number(existing.measuredQty) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "SHEET_NOT_FOUND") {
      return NextResponse.json({ error: "محضر القياس غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف محضر القياس", "DELETE /api/boq/measurement-sheets error");
  }
}
