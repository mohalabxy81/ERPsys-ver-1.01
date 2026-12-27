/**
 * Customer ERP Public-Key-Only License Guard.
 *
 * SECURITY BOUNDARY:
 * - Uses Ed25519 PUBLIC verification keys ONLY.
 * - Contains ZERO signing routines and ZERO vendor private keys.
 * - Customer data ownership is unconditional: read, backup, and export ALWAYS remain allowed.
 */

import { createHash, createPublicKey, randomUUID, verify } from "node:crypto";
import os from "node:os";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";

export const PRODUCT_ID = "ERPSYS-CONSTRUCTION";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type LicenseStatus =
  | "ACTIVE"
  | "GRACE_PERIOD"
  | "EXPIRED_READ_ONLY"
  | "SUSPENDED"
  | "REVOKED"
  | "NOT_YET_VALID"
  | "INVALID_SIGNATURE"
  | "WRONG_INSTALLATION"
  | "UNLICENSED";

export interface LicensePayload {
  licenseId: string;
  customerId: string;
  customerName: string;
  productId: string;
  licenseType: "MONTHLY" | "ANNUAL" | "PERPETUAL";
  deploymentType: "CLOUD" | "SELF_HOSTED";
  issuedAt: string;
  startsAt: string;
  expiresAt: string | null;
  maintenanceExpiresAt: string | null;
  gracePeriodDays: number;
  features: string[];
  maxUsers: number;
  maxInstallations: number;
  activationId: string | null;
  installationId: string | null;
  licenseVersion: number;
}

export interface SignedLicenseEnvelope {
  algorithm: "Ed25519";
  keyId: string;
  payload: LicensePayload;
  signature: string;
}

export interface LicenseEvaluation {
  status: LicenseStatus;
  enforcementMode: "advisory" | "strict";
  validSignature: boolean;
  canWriteBusinessData: boolean;
  canReadBusinessData: true;
  canBackupData: true;
  canExportData: true;
  daysRemaining: number | null;
  graceDaysRemaining: number | null;
  clockRollbackDetected: boolean;
  warnings: string[];
  license: LicensePayload | null;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export function verifyCanonicalEd25519(
  payload: unknown,
  signatureBase64: string,
  publicKeyPem: string
): boolean {
  try {
    const pub = createPublicKey(publicKeyPem);
    const data = Buffer.from(canonicalJson(payload), "utf8");
    const sig = Buffer.from(signatureBase64, "base64");
    return verify(null, data, pub, sig);
  } catch {
    return false;
  }
}

export function buildInstallationFingerprint(installationId: string): string {
  const raw = [os.platform(), os.arch(), os.hostname(), installationId].join("|");
  return createHash("sha256").update(raw).digest("hex");
}

export function getLicensePublicKey(): string | null {
  const key = process.env.LICENSE_PUBLIC_KEY?.trim();
  if (!key) return null;
  // Normalize escaped newlines from .env files
  return key.replace(/\\n/g, "\n");
}

export function getEnforcementMode(): "advisory" | "strict" {
  return process.env.LICENSE_ENFORCEMENT?.toLowerCase() === "strict"
    ? "strict"
    : "advisory";
}

export function evaluateSignedLicenseEnvelope(
  envelope: SignedLicenseEnvelope | null | undefined,
  publicKeyPem: string | null,
  options?: {
    now?: Date;
    expectedInstallationId?: string | null;
    revokedLicenseIds?: string[];
    supersededActivationIds?: string[];
    lastClockWatermarkIso?: string | null;
    maxClockRollbackMinutes?: number;
  }
): LicenseEvaluation {
  const enforcementMode = getEnforcementMode();
  const baseRights = {
    enforcementMode,
    canReadBusinessData: true as const,
    canBackupData: true as const,
    canExportData: true as const,
  };

  if (!envelope || !envelope.payload || !envelope.signature) {
    return {
      status: "UNLICENSED",
      validSignature: false,
      canWriteBusinessData: enforcementMode !== "strict",
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: [
        enforcementMode === "strict"
          ? "لا يوجد ترخيص فعّال. الكتابة موقوفة مؤقتاً وتظل القراءة والنسخ الاحتياطي والتصدير متاحة."
          : "النظام يعمل بدون ترخيص مثبّت في الوضع الإرشادي (Advisory). يمكنك تفعيل الترخيص من الإعدادات.",
      ],
      license: null,
    };
  }

  if (!publicKeyPem) {
    return {
      status: "INVALID_SIGNATURE",
      validSignature: false,
      canWriteBusinessData: enforcementMode !== "strict",
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["مفتاح التحقق العام (LICENSE_PUBLIC_KEY) غير مهيأ على الخادم."],
      license: envelope.payload,
    };
  }

  if (
    envelope.algorithm !== "Ed25519" ||
    !verifyCanonicalEd25519(envelope.payload, envelope.signature, publicKeyPem)
  ) {
    return {
      status: "INVALID_SIGNATURE",
      validSignature: false,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["فشل التحقق من توقيع الترخيص (ملف معدّل أو مفتاح عام غير مطابق)."],
      license: null,
    };
  }

  const lic = envelope.payload;
  const warnings: string[] = [];

  if (lic.productId !== PRODUCT_ID) {
    return {
      status: "WRONG_INSTALLATION",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["معرّف المنتج في الترخيص لا يطابق ERPsys."],
      license: lic,
    };
  }

  if (options?.revokedLicenseIds?.includes(lic.licenseId)) {
    return {
      status: "REVOKED",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: false,
      warnings: ["تم إلغاء هذا الترخيص من منصة المزوّد. القراءة والنسخ الاحتياطي والتصدير متاحة دائماً."],
      license: lic,
    };
  }

  if (
    lic.activationId &&
    options?.supersededActivationIds?.includes(lic.activationId)
  ) {
    return {
      status: "REVOKED",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: false,
      warnings: ["تم استبدال هذا التفعيل بعملية استعادة أو نقل ترخيص على خادم جديد."],
      license: lic,
    };
  }

  if (
    lic.installationId &&
    options?.expectedInstallationId &&
    lic.installationId !== options.expectedInstallationId
  ) {
    return {
      status: "WRONG_INSTALLATION",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["هذا الترخيص مرتبط بتثبيت آخر. قدّم طلب استعادة أو نقل."],
      license: lic,
    };
  }

  const now = options?.now ?? new Date();
  const maxRollbackMs = (options?.maxClockRollbackMinutes ?? 60) * 60 * 1000;
  let clockRollbackDetected = false;

  if (options?.lastClockWatermarkIso) {
    const wm = new Date(options.lastClockWatermarkIso).getTime();
    if (Number.isFinite(wm) && now.getTime() + maxRollbackMs < wm) {
      clockRollbackDetected = true;
      warnings.push("تم رصد رجوع ساعة الخادم للخلف مقارنةً بآخر علامة زمنية موثقة.");
    }
  }

  if (now.getTime() < new Date(lic.startsAt).getTime()) {
    return {
      status: "NOT_YET_VALID",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected,
      warnings: ["تاريخ بداية الترخيص لم يحن بعد."],
      license: lic,
    };
  }

  if (lic.licenseType === "PERPETUAL") {
    if (lic.maintenanceExpiresAt && now.getTime() > new Date(lic.maintenanceExpiresAt).getTime()) {
      warnings.push("انتهت فترة الصيانة والتحديثات؛ التشغيل الدائم للنظام يظل مفعّلاً.");
    }
    return {
      status: "ACTIVE",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected,
      warnings,
      license: lic,
    };
  }

  if (!lic.expiresAt) {
    return {
      status: "INVALID_SIGNATURE",
      validSignature: false,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected,
      warnings: ["ترخيص الاشتراك يفتقد تاريخ الانتهاء."],
      license: lic,
    };
  }

  if (clockRollbackDetected) {
    return {
      status: "EXPIRED_READ_ONLY",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseRights,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: true,
      warnings,
      license: lic,
    };
  }

  const expiresMs = new Date(lic.expiresAt).getTime();
  const graceDays = Number.isInteger(lic.gracePeriodDays) && lic.gracePeriodDays >= 0 ? lic.gracePeriodDays : 7;
  const graceEndMs = expiresMs + graceDays * MS_PER_DAY;

  if (now.getTime() <= expiresMs) {
    const daysRemaining = Math.ceil((expiresMs - now.getTime()) / MS_PER_DAY);
    if (daysRemaining <= 14) warnings.push(`ينتهي الاشتراك خلال ${daysRemaining} يوم.`);
    return {
      status: "ACTIVE",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseRights,
      daysRemaining,
      graceDaysRemaining: graceDays,
      clockRollbackDetected: false,
      warnings,
      license: lic,
    };
  }

  if (now.getTime() <= graceEndMs) {
    const graceDaysRemaining = Math.ceil((graceEndMs - now.getTime()) / MS_PER_DAY);
    warnings.push(`انتهى الاشتراك والنظام في فترة السماح (${graceDaysRemaining} يوم متبقي).`);
    return {
      status: "GRACE_PERIOD",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseRights,
      daysRemaining: 0,
      graceDaysRemaining,
      clockRollbackDetected: false,
      warnings,
      license: lic,
    };
  }

  warnings.push("انتهى الترخيص بعد فترة السماح: تم تفعيل وضع القراءة فقط مع إتاحة النسخ الاحتياطي والتصدير دائماً.");
  return {
    status: "EXPIRED_READ_ONLY",
    validSignature: true,
    canWriteBusinessData: false,
    ...baseRights,
    daysRemaining: 0,
    graceDaysRemaining: 0,
    clockRollbackDetected: false,
    warnings,
    license: lic,
  };
}

export async function getOrCreateTenantLicenseState(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    let state = await tx.customerLicenseState.findUnique({ where: { tenantId } });
    if (!state) {
      const installationId = `erpsys-${randomUUID().slice(0, 12)}`;
      state = await tx.customerLicenseState.create({
        data: {
          tenantId,
          installationId,
          serverFingerprintHash: buildInstallationFingerprint(installationId),
          deploymentType: "SELF_HOSTED",
          status: "UNLICENSED",
          lastClockWatermarkAt: new Date(),
        },
      });
    }
    return state;
  });
}

export async function evaluateTenantLicense(tenantId: string) {
  const state = await getOrCreateTenantLicenseState(tenantId);
  const evaluation = evaluateSignedLicenseEnvelope(
    (state.signedEnvelopeJson as SignedLicenseEnvelope | null) ?? null,
    getLicensePublicKey(),
    {
      expectedInstallationId: state.installationId,
      revokedLicenseIds: Array.isArray(state.revokedLicenseIdsJson)
        ? (state.revokedLicenseIdsJson as string[])
        : [],
      supersededActivationIds: Array.isArray(state.supersededActivationIdsJson)
        ? (state.supersededActivationIdsJson as string[])
        : [],
      lastClockWatermarkIso: state.lastClockWatermarkAt?.toISOString() ?? null,
    }
  );

  // Monotonically advance watermark only if no rollback was detected
  if (!evaluation.clockRollbackDetected) {
    const now = new Date();
    if (!state.lastClockWatermarkAt || now.getTime() > state.lastClockWatermarkAt.getTime()) {
      await withTenant(tenantId, (tx) =>
        tx.customerLicenseState.update({
          where: { tenantId },
          data: {
            lastClockWatermarkAt: now,
            status: evaluation.status,
          },
        })
      );
    }
  } else {
    await withTenant(tenantId, (tx) =>
      tx.customerLicenseState.update({
        where: { tenantId },
        data: { status: evaluation.status },
      })
    );
  }

  return { state, evaluation };
}

export class LicenseReadOnlyError extends Error {
  readonly status = 402;
  constructor(message = "الترخيص منتهي أو غير مفعّل: النظام في وضع القراءة فقط (تظل القراءة والنسخ الاحتياطي والتصدير متاحة دائماً).") {
    super(message);
    this.name = "LicenseReadOnlyError";
  }
}

/**
 * Enforces read-only mode on mutating business routes when LICENSE_ENFORCEMENT=strict.
 * Never call this on read, backup, export, migration, license, or support routes!
 */
export async function assertTenantLicenseWritable(tenantId: string): Promise<void> {
  if (getEnforcementMode() !== "strict") return;
  const { evaluation } = await evaluateTenantLicense(tenantId);
  if (!evaluation.canWriteBusinessData) {
    throw new LicenseReadOnlyError(evaluation.warnings[0]);
  }
}

export async function installVerifiedLicenseEnvelope(
  tenantId: string,
  envelope: SignedLicenseEnvelope,
  overridePublicKeyPem?: string
) {
  const state = await getOrCreateTenantLicenseState(tenantId);
  const pubKey = overridePublicKeyPem || getLicensePublicKey();
  const evaluation = evaluateSignedLicenseEnvelope(envelope, pubKey, {
    expectedInstallationId: state.installationId,
  });
  if (!evaluation.validSignature || !evaluation.license) {
    throw new Error(evaluation.warnings[0] || "توقيع الترخيص غير صالح");
  }
  const lic = evaluation.license;
  await withTenant(tenantId, (tx) =>
    tx.customerLicenseState.update({
      where: { tenantId },
      data: {
        licenseId: lic.licenseId,
        licenseType: lic.licenseType,
        deploymentType: lic.deploymentType,
        status: evaluation.status,
        expiresAt: lic.expiresAt ? new Date(lic.expiresAt) : null,
        maintenanceExpiresAt: lic.maintenanceExpiresAt ? new Date(lic.maintenanceExpiresAt) : null,
        gracePeriodDays: lic.gracePeriodDays,
        signedEnvelopeJson: envelope as unknown as Prisma.InputJsonValue,
        lastClockWatermarkAt: new Date(),
        lastSyncedAt: new Date(),
      },
    })
  );
  return evaluation;
}
