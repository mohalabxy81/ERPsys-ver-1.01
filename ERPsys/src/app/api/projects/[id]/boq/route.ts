import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateBoqLineTotal } from "@/lib/math/calculations";
import { exportBoqToExcelBuffer } from "@/lib/excel/safe-excel";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("boq:read");
    const format = req.nextUrl.searchParams.get("format");

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) return null;

      const items = await tx.boqItem.findMany({
        where: { projectId, deletedAt: null },
        orderBy: { itemNo: "asc" },
        include: { wbs: { select: { code: true, name: true } }, rates: true },
      });
      return { project, items };
    });

    if (!result) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    if (format === "xlsx") {
      const buffer = await exportBoqToExcelBuffer(
        result.project.code,
        result.project.name,
        result.items.map((item) => ({
          itemNo: item.itemNo,
          description: item.description,
          unit: item.unit,
          qty: Number(item.qty),
          executedQty: Number(item.executedQty),
          unitRate: Number(item.unitRate),
          totalAmount: Number(item.totalAmount),
          costCode: item.costCode,
        }))
      );

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="BOQ-${result.project.code}.xlsx"`,
        },
      });
    }

    return NextResponse.json(result.items);
  } catch (error) {
    return handleApiError(error, "تعذر جلب بنود المقايسة", "GET /api/projects/[id]/boq error");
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
    const { itemNo, description, unit, qty, unitRate, costCode, wbsId } =
      await req.json();

    if (!itemNo || !description || !unit || qty === undefined || unitRate === undefined) {
      return NextResponse.json(
        { error: "رقم البند والوصف والوحدة والكمية وسعر الوحدة مطلوبة" },
        { status: 400 }
      );
    }

    if (Number(qty) < 0 || Number(unitRate) < 0 || !Number.isFinite(Number(qty)) || !Number.isFinite(Number(unitRate))) {
      return NextResponse.json(
        { error: "الكمية وسعر الوحدة يجب أن يكونا رقمين غير سالبين" },
        { status: 400 }
      );
    }

    const totalAmount = calculateBoqLineTotal(qty, unitRate);

    const item = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.boqItem.create({
        data: {
          tenantId,
          projectId,
          wbsId: wbsId || null,
          itemNo: String(itemNo).trim(),
          description: String(description).trim(),
          unit: String(unit).trim(),
          qty: Number(qty),
          unitRate: Number(unitRate),
          totalAmount,
          costCode: String(costCode || "CC-GEN-01").trim(),
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "BoqItem",
        entityId: created.id,
        diffJson: { projectId, itemNo: created.itemNo, totalAmount },
      });

      return created;
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة بند المقايسة", "POST /api/projects/[id]/boq error");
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
    const {
      boqId,
      itemNo,
      description,
      unit,
      qty,
      unitRate,
      costCode,
      wbsId,
      status,
    } = await req.json();

    if (!boqId) {
      return NextResponse.json({ error: "boqId مطلوب" }, { status: 400 });
    }
    if (
      (qty !== undefined && (!Number.isFinite(Number(qty)) || Number(qty) < 0)) ||
      (unitRate !== undefined && (!Number.isFinite(Number(unitRate)) || Number(unitRate) < 0))
    ) {
      return NextResponse.json(
        { error: "الكمية وسعر الوحدة يجب أن يكونا رقمين غير سالبين" },
        { status: 400 }
      );
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqItem.findFirst({
        where: { id: boqId, projectId, deletedAt: null },
      });
      if (!existing) throw new Error("BOQ_NOT_FOUND");

      const nextQty = qty !== undefined ? Number(qty) : Number(existing.qty);
      const nextRate = unitRate !== undefined ? Number(unitRate) : Number(existing.unitRate);
      const totalAmount = existing.isGroup ? 0 : calculateBoqLineTotal(nextQty, nextRate);

      const next = await tx.boqItem.update({
        where: { id: existing.id },
        data: {
          itemNo: itemNo !== undefined ? String(itemNo).trim() : existing.itemNo,
          description: description !== undefined ? String(description).trim() : existing.description,
          unit: unit !== undefined ? String(unit).trim() : existing.unit,
          qty: nextQty,
          unitRate: nextRate,
          totalAmount,
          costCode: costCode !== undefined ? String(costCode).trim() : existing.costCode,
          wbsId: wbsId !== undefined ? wbsId || null : existing.wbsId,
          status: status !== undefined ? String(status).trim() : existing.status,
          version: existing.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "BoqItem",
        entityId: existing.id,
        diffJson: { itemNo: next.itemNo, qty: nextQty, unitRate: nextRate, totalAmount },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "BOQ_NOT_FOUND") {
      return NextResponse.json({ error: "بند المقايسة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث بند المقايسة", "PATCH /api/projects/[id]/boq error");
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
    const boqId = req.nextUrl.searchParams.get("boqId");
    if (!boqId) {
      return NextResponse.json({ error: "boqId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqItem.findFirst({
        where: { id: boqId, projectId, deletedAt: null },
      });
      if (!existing) throw new Error("BOQ_NOT_FOUND");

      await tx.boqItem.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), updatedBy: userId },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "BoqItem",
        entityId: existing.id,
        diffJson: { itemNo: existing.itemNo, description: existing.description },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "BOQ_NOT_FOUND") {
      return NextResponse.json({ error: "بند المقايسة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف بند المقايسة", "DELETE /api/projects/[id]/boq error");
  }
}
