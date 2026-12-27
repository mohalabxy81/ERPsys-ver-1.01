import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateBoqLineTotal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { templateId, targetProjectId } = await req.json();

    if (!templateId || !targetProjectId) {
      return NextResponse.json(
        { error: "معرف القالب والمشروع الهدف مطلوبان" },
        { status: 400 }
      );
    }

    const appliedCount = await withTenant(tenantId, async (tx) => {
      const [template, project] = await Promise.all([
        tx.boqTemplate.findFirst({
          where: { id: templateId },
          include: { items: { orderBy: { itemNo: "asc" } } },
        }),
        tx.project.findFirst({
          where: { id: targetProjectId, deletedAt: null },
        }),
      ]);

      if (!template) throw new Error("TEMPLATE_NOT_FOUND");
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      if (template.items.length === 0) throw new Error("EMPTY_TEMPLATE");

      const result = await tx.boqItem.createMany({
        data: template.items.map((item) => ({
          tenantId,
          projectId: targetProjectId,
          isGroup: item.isGroup,
          itemNo: item.itemNo,
          measurementStandard: template.standard,
          description: item.description,
          descriptionEn: item.descriptionEn,
          unit: item.unit,
          qty: item.defaultQty,
          unitRate: item.defaultRate,
          totalAmount: item.isGroup
            ? 0
            : calculateBoqLineTotal(item.defaultQty.toString(), item.defaultRate.toString()),
          costCode: item.costCode,
          sourceType: "TEMPLATE",
          sourceRef: template.code,
          status: "DRAFT",
          createdBy: userId,
          updatedBy: userId,
        })),
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "BoqTemplateApply",
        entityId: targetProjectId,
        diffJson: {
          templateId: template.id,
          templateCode: template.code,
          appliedCount: result.count,
        },
      });

      return result.count;
    });

    return NextResponse.json({ appliedCount }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "TEMPLATE_NOT_FOUND") {
      return NextResponse.json({ error: "القالب غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع الهدف غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "EMPTY_TEMPLATE") {
      return NextResponse.json({ error: "القالب لا يحتوي على بنود" }, { status: 400 });
    }
    return handleApiError(
      error,
      "تعذر تطبيق القالب على المشروع",
      "POST /api/boq/templates/apply error"
    );
  }
}
