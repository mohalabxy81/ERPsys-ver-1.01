import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("audit:read");
    const entity = req.nextUrl.searchParams.get("entity") ?? undefined;
    const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? 50);
    const take = Math.min(Math.max(1, Number.isFinite(limitParam) ? limitParam : 50), 200);

    const logs = await withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: entity ? { entity } : undefined,
        orderBy: { createdAt: "desc" },
        take,
        include: {
          user: { select: { fullName: true, email: true } },
        },
      })
    );

    return NextResponse.json(logs);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب سجل التدقيق",
      "GET /api/audit error"
    );
  }
}
