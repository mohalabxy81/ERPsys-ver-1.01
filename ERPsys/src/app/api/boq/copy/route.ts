import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { sourceProjectId, targetProjectId, reason } = await req.json();

    if (!sourceProjectId || !targetProjectId || sourceProjectId === targetProjectId) {
      return NextResponse.json(
        { error: "يجب تحديد مشروع مصدر ومشروع هدف مختلفين" },
        { status: 400 }
      );
    }

    const copiedCount = await withTenant(tenantId, async (tx) => {
      const [src, dst] = await Promise.all([
        tx.project.findFirst({ where: { id: sourceProjectId, deletedAt: null } }),
        tx.project.findFirst({ where: { id: targetProjectId, deletedAt: null } }),
      ]);
      if (!src || !dst) throw new Error("PROJECT_NOT_FOUND");

      const sourceItems = await tx.boqItem.findMany({
        where: { projectId: sourceProjectId, deletedAt: null },
        orderBy: { itemNo: "asc" },
      });

      const idMap = new Map<string, string>();
      const roots = sourceItems.filter((i) => !i.parentId);
      const children = sourceItems.filter((i) => Boolean(i.parentId));
      let count = 0;

      for (const item of [...roots, ...children]) {
        const created = await tx.boqItem.create({
          data: {
            tenantId,
            projectId: targetProjectId,
            parentId: item.parentId ? idMap.get(item.parentId) ?? null : null,
            isGroup: item.isGroup,
            itemNo: item.itemNo,
            measurementStandard: item.measurementStandard,
            description: item.description,
            descriptionEn: item.descriptionEn,
            unit: item.unit,
            qty: item.qty,
            unitRate: item.unitRate,
            discountPct: item.discountPct,
            vatRate: item.vatRate,
            totalAmount: item.totalAmount,
            costCode: item.costCode,
            locationZone: item.locationZone,
            notes: item.notes,
            sourceType: "COPIED_PROJECT",
            sourceRef: sourceProjectId,
            status: "DRAFT",
            revisionNo: 1,
            createdBy: userId,
            updatedBy: userId,
          },
        });
        idMap.set(item.id, created.id);
        count++;
      }

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "BoqCopy",
        entityId: targetProjectId,
        diffJson: { sourceProjectId, copiedCount: count, reason },
      });

      return count;
    });

    return NextResponse.json({ copiedCount }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع المصدر أو الهدف غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر نسخ المقايسة", "POST /api/boq/copy error");
  }
}
