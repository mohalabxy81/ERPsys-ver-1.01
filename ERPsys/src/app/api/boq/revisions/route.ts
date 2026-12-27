import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { BoqItemStatus, summarizeBoqPackage } from "@/lib/math/boq";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId مطلوب" }, { status: 400 });
    }

    const revisions = await withTenant(tenantId, (tx) =>
      tx.boqRevision.findMany({
        where: { projectId },
        orderBy: { revisionNo: "desc" },
        include: { _count: { select: { lines: true } } },
      })
    );
    return NextResponse.json(revisions);
  } catch (error) {
    return handleApiError(error, "تعذر جلب الإصدارات", "GET /api/boq/revisions error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, reason } = await req.json();

    if (!projectId || !reason) {
      return NextResponse.json({ error: "المشروع وسبب الإصدار مطلوبان" }, { status: 400 });
    }

    const rev = await withTenant(tenantId, async (tx) => {
      const items = await tx.boqItem.findMany({
        where: { projectId, deletedAt: null },
        orderBy: { itemNo: "asc" },
      });
      if (items.length === 0) {
        throw new Error("EMPTY_BOQ");
      }

      const lastRev = await tx.boqRevision.findFirst({
        where: { projectId },
        orderBy: { revisionNo: "desc" },
      });
      const nextRevNo = (lastRev?.revisionNo ?? 0) + 1;

      const summary = summarizeBoqPackage(
        items.map((i) => ({
          qty: Number(i.qty),
          unitRate: Number(i.unitRate),
          discountPct: Number(i.discountPct),
          vatRate: Number(i.vatRate),
          status: i.status as BoqItemStatus,
          isGroup: i.isGroup,
          costCode: i.costCode,
        }))
      );

      const created = await tx.boqRevision.create({
        data: {
          tenantId,
          projectId,
          revisionNo: nextRevNo,
          status: "DRAFT",
          reason: String(reason).trim(),
          totalAmount: summary.revisedTotal,
          createdBy: userId,
          lines: {
            create: items.map((i) => ({
              tenantId,
              boqItemId: i.id,
              itemNo: i.itemNo,
              description: i.description,
              descriptionEn: i.descriptionEn,
              unit: i.unit,
              qty: i.qty,
              unitRate: i.unitRate,
              totalAmount: i.totalAmount,
              costCode: i.costCode,
              status: i.status,
            })),
          },
        },
      });

      await tx.boqItem.updateMany({
        where: { projectId, deletedAt: null },
        data: { revisionNo: nextRevNo },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "BoqRevision",
        entityId: created.id,
        diffJson: { projectId, revisionNo: nextRevNo, reason },
      });

      return created;
    });

    return NextResponse.json(rev, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPTY_BOQ") {
      return NextResponse.json({ error: "لا توجد بنود BOQ لإنشاء إصدار" }, { status: 400 });
    }
    return handleApiError(error, "تعذر إنشاء الإصدار", "POST /api/boq/revisions error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:approve");
    await assertTenantLicenseWritable(tenantId);
    const { revisionId } = await req.json();
    if (!revisionId) {
      return NextResponse.json({ error: "revisionId مطلوب" }, { status: 400 });
    }

    const approved = await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqRevision.findFirst({ where: { id: revisionId } });
      if (!existing) throw new Error("NOT_FOUND");
      if (existing.status === "APPROVED") throw new Error("ALREADY_APPROVED");

      const updated = await tx.boqRevision.update({
        where: { id: existing.id },
        data: {
          status: "APPROVED",
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "APPROVE",
        entity: "BoqRevision",
        entityId: existing.id,
        diffJson: { revisionNo: existing.revisionNo },
      });

      return updated;
    });

    return NextResponse.json(approved);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "ALREADY_APPROVED") {
      return NextResponse.json({ error: "الإصدار معتمد مسبقاً" }, { status: 422 });
    }
    return handleApiError(error, "تعذر اعتماد الإصدار", "PATCH /api/boq/revisions error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:approve");
    await assertTenantLicenseWritable(tenantId);
    const revisionId = req.nextUrl.searchParams.get("revisionId");
    if (!revisionId) {
      return NextResponse.json({ error: "revisionId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqRevision.findFirst({ where: { id: revisionId } });
      if (!existing) throw new Error("NOT_FOUND");
      if (existing.status === "APPROVED") throw new Error("LOCKED_APPROVED");
      await tx.boqRevisionLine.deleteMany({ where: { revisionId: existing.id } });
      await tx.boqRevision.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "DELETE",
        entity: "BoqRevision",
        entityId: existing.id,
        diffJson: { revisionNo: existing.revisionNo },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "LOCKED_APPROVED") {
      return NextResponse.json({ error: "لا يمكن حذف إصدار معتمد" }, { status: 422 });
    }
    return handleApiError(error, "تعذر حذف الإصدار", "DELETE /api/boq/revisions error");
  }
}
