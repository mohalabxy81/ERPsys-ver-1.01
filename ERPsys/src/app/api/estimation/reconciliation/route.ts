import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { toDecimal } from "@/lib/math/calculations";
import { calculateMaterialReconciliation } from "@/lib/math/takeoff";
import Decimal from "decimal.js";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");
    const tolerancePct = Number(req.nextUrl.searchParams.get("tolerancePct") ?? 0.05);

    if (!projectId) {
      return NextResponse.json({ error: "projectId مطلوب" }, { status: 400 });
    }
    if (!Number.isFinite(tolerancePct) || tolerancePct < 0 || tolerancePct > 1) {
      return NextResponse.json(
        { error: "نسبة التسامح يجب أن تكون بين 0 و 1" },
        { status: 400 }
      );
    }

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        select: { id: true, code: true, name: true },
      });
      if (!project) return null;

      const [estimates, stockMovesOut] = await Promise.all([
        tx.quantityEstimateLine.findMany({
          where: { projectId },
          include: {
            boqItem: { select: { costCode: true, itemNo: true, description: true } },
            spec: { select: { code: true, name: true, baseUnit: true } },
          },
        }),
        tx.stockMove.findMany({
          where: { projectId, moveType: "OUT" },
        }),
      ]);

      const buckets = new Map<
        string,
        { label: string; theo: Decimal; actual: Decimal }
      >();

      for (const est of estimates) {
        const key = est.boqItem?.costCode || est.spec.code;
        const label = est.boqItem
          ? `${est.boqItem.itemNo} — ${est.spec.name}`
          : est.spec.name;
        const entry = buckets.get(key) ?? {
          label,
          theo: new Decimal(0),
          actual: new Decimal(0),
        };
        entry.theo = entry.theo.plus(toDecimal(est.totalWithWasteQty.toString()));
        buckets.set(key, entry);
      }

      for (const mv of stockMovesOut) {
        const key = mv.costCode;
        const entry = buckets.get(key) ?? {
          label: `كود تكلفة ${key}`,
          theo: new Decimal(0),
          actual: new Decimal(0),
        };
        entry.actual = entry.actual.plus(toDecimal(mv.qty.toString()));
        buckets.set(key, entry);
      }

      const rows = Array.from(buckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([costCode, b]) =>
          calculateMaterialReconciliation({
            costCode,
            label: b.label,
            theoreticalWithWasteQty: b.theo.toString(),
            actualIssuedQty: b.actual.toString(),
            tolerancePct,
          })
        );

      return {
        project,
        tolerancePct,
        rows,
        overConsumptionCount: rows.filter((r) => r.status === "OVER_CONSUMPTION").length,
      };
    });

    if (!result) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر إجراء مطابقة الحصر مع المخزن",
      "GET /api/estimation/reconciliation error"
    );
  }
}
