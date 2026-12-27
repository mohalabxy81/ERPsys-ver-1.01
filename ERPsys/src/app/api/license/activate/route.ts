import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import {
  buildInstallationFingerprint,
  getOrCreateTenantLicenseState,
  installVerifiedLicenseEnvelope,
  type SignedLicenseEnvelope,
} from "@/lib/licensing/guard";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as {
      signedLicense?: SignedLicenseEnvelope;
      licenseId?: string;
    };

    const state = await getOrCreateTenantLicenseState(tenantId);

    // Offline activation: verify customer-provided signed license envelope using public key ONLY
    if (body.signedLicense) {
      const evaluation = await installVerifiedLicenseEnvelope(tenantId, body.signedLicense);
      await withTenant(tenantId, (tx) =>
        recordAuditLog(tx, {
          tenantId,
          userId,
          action: "UPDATE",
          entity: "LicenseActivation",
          entityId: evaluation.license?.licenseId ?? tenantId,
          diffJson: { mode: "offline", status: evaluation.status },
        })
      );
      return NextResponse.json({ ok: true, mode: "offline", evaluation });
    }

    // Online activation via Licensing API (sends minimal metadata only — never customer business data!)
    const licenseId = sanitizeString(String(body.licenseId ?? ""), 80);
    const licensingBase = process.env.LICENSING_API_URL?.replace(/\/$/, "");
    if (!licenseId) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم الترخيص أو إرفاق ملف الترخيص الموقّع" },
        { status: 400 }
      );
    }
    if (!licensingBase) {
      return NextResponse.json(
        { error: "LICENSING_API_URL غير مضبوط؛ يمكنك لصق ملف الترخيص الموقّع للتفعيل دون إنترنت." },
        { status: 503 }
      );
    }

    const fingerprint = state.serverFingerprintHash || buildInstallationFingerprint(state.installationId);
    const upstream = await fetch(`${licensingBase}/api/v1/licensing/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        licenseId,
        installationId: state.installationId,
        serverFingerprintHash: fingerprint,
        appVersion: process.env.APP_VERSION || "1.0.0",
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await upstream.json()) as {
      signedLicense?: SignedLicenseEnvelope;
      error?: string;
    };
    if (!upstream.ok || !data.signedLicense) {
      return NextResponse.json(
        { error: data.error || "تعذر تفعيل الترخيص من خادم التراخيص" },
        { status: upstream.status }
      );
    }

    const evaluation = await installVerifiedLicenseEnvelope(tenantId, data.signedLicense);
    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "LicenseActivation",
        entityId: licenseId,
        diffJson: { mode: "online", status: evaluation.status },
      })
    );
    return NextResponse.json({ ok: true, mode: "online", evaluation });
  } catch (error) {
    if (error instanceof Error && error.message.includes("توقيع")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return handleApiError(error, "تعذر تفعيل الترخيص", "POST /api/license/activate");
  }
}
