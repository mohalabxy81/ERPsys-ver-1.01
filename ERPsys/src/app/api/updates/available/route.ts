import { NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { syncLatestUpdateFromFeed } from "@/lib/updates/manager";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const feedStatus = await syncLatestUpdateFromFeed(tenantId);
    const updates = await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      })
    );
    return NextResponse.json({
      currentVersion: process.env.APP_VERSION || "1.0.0",
      feedStatus,
      updates,
    });
  } catch (error) {
    return handleApiError(error, "تعذر فحص التحديثات المتاحة", "GET /api/updates/available");
  }
}
