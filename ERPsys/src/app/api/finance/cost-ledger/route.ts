import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { buildSafeCsv } from "@/lib/excel/safe-csv";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("finance:read");
    const projectId = req.nextUrl.searchParams.get("projectId") ?? undefined;
    const format = req.nextUrl.searchParams.get("format");
    const pagination = parsePaginationParams(req.nextUrl.searchParams, {
      defaultLimit: 50,
      maxLimit: 100,
    });

    if (format === "csv") {
      const ledgerRows = await withTenant(tenantId, (tx) =>
        tx.costLedger.findMany({
          where: projectId ? { projectId } : undefined,
          orderBy: [{ entryDate: "desc" }, { id: "desc" }],
          take: 5000,
          include: { project: { select: { code: true, name: true } } },
        })
      );
      const csv = buildSafeCsv(
        ["التاريخ", "كود المشروع", "اسم المشروع", "كود التكلفة", "المصدر", "النوع", "المبلغ"],
        ledgerRows.map((l) => [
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
          "Cache-Control": "no-store, private",
        },
      });
    }

    const data = await withTenant(tenantId, async (tx) => {
      const [ledgerRows, cashflows] = await Promise.all([
        tx.costLedger.findMany({
          where: projectId ? { projectId } : undefined,
          orderBy: [{ entryDate: "desc" }, { id: "desc" }],
          ...buildCursorArgs(pagination),
          include: { project: { select: { code: true, name: true } } },
        }),
        tx.cashflow.findMany({
          where: projectId ? { projectId } : undefined,
          orderBy: [{ flowDate: "desc" }, { id: "desc" }],
          take: pagination.limit,
          include: { project: { select: { code: true, name: true } } },
        }),
      ]);
      return { ledgerRows, cashflows };
    });

    const sliced = slicePaginatedRows(data.ledgerRows, pagination.limit);
    return NextResponse.json(
      { ledger: sliced.items, cashflows: data.cashflows },
      { headers: sliced.headers }
    );
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب دفتر التكاليف والتدفق النقدي",
      "GET /api/finance/cost-ledger error"
    );
  }
}
