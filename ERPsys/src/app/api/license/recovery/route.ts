import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { buildInstallationFingerprint, getOrCreateTenantLicenseState } from "@/lib/licensing/guard";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

const VALID_SCENARIOS = new Set([
  "SERVER_LOSS",
  "HARDWARE_FAILURE",
  "HOSTING_EXPIRED",
  "SERVER_REPLACEMENT",
  "OS_FAILURE",
  "DISASTER_RECOVERY",
]);

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const list = await withTenant(tenantId, (tx) =>
      tx.customerRecoveryRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      })
    );
    return NextResponse.json(list);
  } catch (error) {
    return handleApiError(error, "تعذر جلب طلبات استعادة الترخيص", "GET /api/license/recovery");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const body = (await req.json()) as Record<string, unknown>;
    const state = await getOrCreateTenantLicenseState(tenantId);
    const licenseId = sanitizeString(String(body.licenseId ?? state.licenseId ?? ""), 80);
    const scenario = String(body.scenario ?? "SERVER_REPLACEMENT").toUpperCase();
    const reason = sanitizeString(String(body.reason ?? ""), 500);

    if (!licenseId || reason.length < 5 || !VALID_SCENARIOS.has(scenario)) {
      return NextResponse.json(
        { error: "رقم الترخيص وسيناريو صحيح وسبب لا يقل عن 5 أحرف مطلوبة" },
        { status: 400 }
      );
    }

    const fingerprint = state.serverFingerprintHash || buildInstallationFingerprint(state.installationId);
    let trackingNo = `REC-LOCAL-${Date.now().toString(36).toUpperCase()}`;
    let vendorResp: Record<string, unknown> | null = null;
    let status = "PENDING";

    const licensingBase = process.env.LICENSING_API_URL?.replace(/\/$/, "");
    if (licensingBase) {
      try {
        const res = await fetch(`${licensingBase}/api/v1/licensing/recovery-requests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            licenseId,
            scenario,
            newInstallationId: state.installationId,
            newFingerprintHash: fingerprint,
            reason,
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          vendorResp = (await res.json()) as Record<string, unknown>;
          if (typeof vendorResp.trackingNo === "string") trackingNo = vendorResp.trackingNo;
          if (typeof vendorResp.status === "string") status = vendorResp.status;
        }
      } catch {
        // Keep local pending ticket so customer can submit offline
      }
    }

    const created = await withTenant(tenantId, async (tx) => {
      const row = await tx.customerRecoveryRequest.create({
        data: {
          tenantId,
          trackingNo,
          licenseId,
          scenario,
          newInstallationId: state.installationId,
          newFingerprintHash: fingerprint,
          reason,
          status,
          vendorResponseJson: vendorResp ? (vendorResp as Prisma.InputJsonValue) : Prisma.JsonNull,
          requestedBy: userId,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "LicenseRecoveryRequest",
        entityId: row.id,
        diffJson: { trackingNo, scenario },
      });
      return row;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إرسال طلب استعادة الترخيص", "POST /api/license/recovery");
  }
}
