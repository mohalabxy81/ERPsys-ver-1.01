import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { evaluateTenantLicense } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const { state, evaluation } = await evaluateTenantLicense(tenantId);
    return NextResponse.json({
      installationId: state.installationId,
      serverFingerprintHash: state.serverFingerprintHash,
      lastSyncedAt: state.lastSyncedAt,
      lastClockWatermarkAt: state.lastClockWatermarkAt,
      evaluation,
    });
  } catch (error) {
    return handleApiError(error, "تعذر قراءة حالة الترخيص", "GET /api/license/status");
  }
}
