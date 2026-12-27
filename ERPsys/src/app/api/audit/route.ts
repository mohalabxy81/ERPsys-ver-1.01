import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("audit:read");
    const entity = req.nextUrl.searchParams.get("entity") ?? undefined;
    const pagination = parsePaginationParams(req.nextUrl.searchParams, {
      defaultLimit: 50,
      maxLimit: 100,
    });

    const rows = await withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: entity ? { entity } : undefined,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: {
          user: { select: { fullName: true, email: true } },
        },
      })
    );

    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب سجل التدقيق",
      "GET /api/audit error"
    );
  }
}
