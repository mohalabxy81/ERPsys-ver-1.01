import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { diffBoqRevisions } from "@/lib/math/boq";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");
    const fromRev = Number(req.nextUrl.searchParams.get("from"));
    const toRev = Number(req.nextUrl.searchParams.get("to"));

    if (!projectId || !Number.isFinite(fromRev) || !Number.isFinite(toRev)) {
      return NextResponse.json(
        { error: "projectId و from و to مطلوبة" },
        { status: 400 }
      );
    }

    const diff = await withTenant(tenantId, async (tx) => {
      const [revA, revB] = await Promise.all([
        tx.boqRevision.findFirst({
          where: { projectId, revisionNo: fromRev },
          include: { lines: true },
        }),
        tx.boqRevision.findFirst({
          where: { projectId, revisionNo: toRev },
          include: { lines: true },
        }),
      ]);

      if (!revA || !revB) return null;

      return diffBoqRevisions(
        revA.lines.map((l) => ({
          itemNo: l.itemNo,
          description: l.description,
          unit: l.unit,
          qty: Number(l.qty),
          unitRate: Number(l.unitRate),
          totalAmount: Number(l.totalAmount),
        })),
        revB.lines.map((l) => ({
          itemNo: l.itemNo,
          description: l.description,
          unit: l.unit,
          qty: Number(l.qty),
          unitRate: Number(l.unitRate),
          totalAmount: Number(l.totalAmount),
        }))
      );
    });

    if (!diff) {
      return NextResponse.json(
        { error: "أحد الإصدارين غير موجود" },
        { status: 404 }
      );
    }

    return NextResponse.json(diff);
  } catch (error) {
    return handleApiError(error, "تعذر مقارنة الإصدارين", "GET /api/boq/compare error");
  }
}
