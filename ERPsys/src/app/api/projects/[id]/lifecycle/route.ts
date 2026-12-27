import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { evaluateProjectLifecycleReadiness } from "@/lib/math/lifecycle";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("projects:read");

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) return null;

      const [
        wbsCount,
        boqItemCount,
        approvedBoqRevisionCount,
        contractCount,
        poCount,
        dailyReportCount,
        openNcrCount,
        ipcCount,
        documentCount,
      ] = await Promise.all([
        tx.wbsNode.count({ where: { projectId, deletedAt: null } }),
        tx.boqItem.count({ where: { projectId, deletedAt: null } }),
        tx.boqRevision.count({ where: { projectId, status: "APPROVED" } }),
        tx.contract.count({ where: { projectId, deletedAt: null } }),
        tx.purchaseOrder.count({ where: { projectId } }),
        tx.dailyReport.count({ where: { projectId } }),
        tx.ncr.count({ where: { projectId, status: { not: "CLOSED" } } }),
        tx.ipc.count({ where: { contract: { projectId } } }),
        tx.document.count({ where: { projectId } }),
      ]);

      const evaluation = evaluateProjectLifecycleReadiness({
        projectExists: true,
        projectStatus: project.status,
        wbsCount,
        boqItemCount,
        approvedBoqRevisionCount,
        contractCount,
        poCount,
        dailyReportCount,
        openNcrCount,
        ipcCount,
        documentCount,
      });

      return {
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        ...evaluation,
      };
    });

    if (!result) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "تعذر تقييم دورة حياة المشروع", "GET /api/projects/[id]/lifecycle error");
  }
}
