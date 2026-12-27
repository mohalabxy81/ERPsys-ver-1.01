import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { buildSafeCsv } from "@/lib/excel/safe-csv";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("finance:read");
    const projectId = req.nextUrl.searchParams.get("projectId") ?? undefined;
    const format = req.nextUrl.searchParams.get("format");

    const data = await withTenant(tenantId, async (tx) => {
      const [ledger, cashflows] = await Promise.all([
        tx.costLedger.findMany({
          where: projectId ? { projectId } : undefined,
          orderBy: { entryDate: "desc" },
          include: { project: { select: { code: true, name: true } } },
        }),
        tx.cashflow.findMany({
          where: projectId ? { projectId } : undefined,
          orderBy: { flowDate: "desc" },
          include: { project: { select: { code: true, name: true } } },
        }),
      ]);
      return { ledger, cashflows };
    });

    if (format === "csv") {
      const csv = buildSafeCsv(
        ["التاريخ", "كود المشروع", "اسم المشروع", "كود التكلفة", "المصدر", "النوع", "المبلغ"],
        data.ledger.map((l) => [
          l.entryDate.toISOString().slice(0, 10),
          l.project.code,
          l.project.name,
          l.costCode,
          l.sourceType,
          l.entryType,
          Number(l.amount).toFixed(2),
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="cost-ledger.csv"',
        },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب دفتر التكاليف والتدفق النقدي",
      "GET /api/finance/cost-ledger error"
    );
  }
}
