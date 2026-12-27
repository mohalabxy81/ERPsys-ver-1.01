/**
 * ERPsys Public Licensing Verification SDK.
 *
 * CRITICAL SECURITY BOUNDARY:
 * - This package performs verification ONLY using the vendor's Ed25519 PUBLIC key.
 * - It MUST NEVER contain signing logic or private keys.
 * - Customer data ownership is preserved unconditionally: read, backup, and export
 *   always remain permitted even when a subscription expires.
 */

import { createHash, randomBytes } from "node:crypto";
import type {
  ActivationRequest,
  ErpFeatureCode,
  LicenseEvaluationResult,
  SignedLicenseEnvelope,
  SignedReleaseManifest,
} from "../../shared-contracts/src/index.ts";
import { verifyCanonicalJson } from "../../security/src/index.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface VerifyLicenseOptions {
  now?: Date;
  expectedProductId?: string;
  expectedInstallationId?: string | null;
  revokedLicenseIds?: readonly string[];
  supersededActivationIds?: readonly string[];
  lastClockWatermarkIso?: string | null;
  maxClockRollbackMinutes?: number;
}

export function buildServerFingerprintHash(nonSensitiveInputs: {
  hostname?: string;
  platform?: string;
  arch?: string;
  installationSalt: string;
}): string {
  const raw = [
    nonSensitiveInputs.platform ?? "unknown",
    nonSensitiveInputs.arch ?? "unknown",
    nonSensitiveInputs.hostname ?? "host",
    nonSensitiveInputs.installationSalt,
  ].join("|");
  return createHash("sha256").update(raw).digest("hex");
}

export function createActivationRequest(input: {
  licenseId: string;
  installationId: string;
  serverFingerprintHash: string;
  appVersion: string;
}): ActivationRequest {
  return {
    licenseId: input.licenseId,
    installationId: input.installationId,
    serverFingerprintHash: input.serverFingerprintHash,
    appVersion: input.appVersion,
    nonce: randomBytes(16).toString("hex"),
    requestedAt: new Date().toISOString(),
  };
}

export function verifySignedLicense(
  envelope: SignedLicenseEnvelope | null | undefined,
  publicKeyPem: string,
  options?: VerifyLicenseOptions
): LicenseEvaluationResult {
  const baseReadOnlyPreserve = {
    canReadBusinessData: true,
    canBackupData: true,
    canExportData: true,
  };

  if (!envelope || !envelope.payload || !envelope.signature) {
    return {
      status: "UNLICENSED",
      validSignature: false,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["No signed license installed."],
      license: null,
    };
  }

  if (envelope.algorithm !== "Ed25519") {
    return {
      status: "INVALID_SIGNATURE",
      validSignature: false,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["Unsupported signature algorithm."],
      license: null,
    };
  }

  const validSig = verifyCanonicalJson(envelope.payload, envelope.signature, publicKeyPem);
  if (!validSig) {
    return {
      status: "INVALID_SIGNATURE",
      validSignature: false,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["License signature verification failed (tampered or wrong public key)."],
      license: null,
    };
  }

  const lic = envelope.payload;
  const warnings: string[] = [];

  if (options?.expectedProductId && lic.productId !== options.expectedProductId) {
    return {
      status: "WRONG_INSTALLATION",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["License product ID does not match this ERP application."],
      license: lic,
    };
  }

  if (options?.revokedLicenseIds?.includes(lic.licenseId)) {
    return {
      status: "REVOKED",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: false,
      warnings: ["License has been revoked by the vendor. Data remains read-only and exportable."],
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
      ...baseReadOnlyPreserve,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: false,
      warnings: ["This installation activation was superseded by a license transfer/recovery."],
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
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected: false,
      warnings: ["License is bound to a different installation identifier."],
      license: lic,
    };
  }

  const now = options?.now ?? new Date();
  const maxRollbackMs = (options?.maxClockRollbackMinutes ?? 60) * 60 * 1000;
  let clockRollbackDetected = false;

  if (options?.lastClockWatermarkIso) {
    const watermarkMs = new Date(options.lastClockWatermarkIso).getTime();
    if (Number.isFinite(watermarkMs) && now.getTime() + maxRollbackMs < watermarkMs) {
      clockRollbackDetected = true;
      warnings.push(
        "OS clock rollback detected compared to last verified watermark. Note: offline clock checks cannot defend against root-level VM snapshot rollback."
      );
    }
  }

  const startsMs = new Date(lic.startsAt).getTime();
  if (now.getTime() < startsMs) {
    return {
      status: "NOT_YET_VALID",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected,
      warnings: ["License start date is in the future."],
      license: lic,
    };
  }

  // Perpetual licenses operate offline indefinitely within their scope
  if (lic.licenseType === "PERPETUAL") {
    if (lic.maintenanceExpiresAt) {
      const maintEnd = new Date(lic.maintenanceExpiresAt).getTime();
      if (now.getTime() > maintEnd) {
        warnings.push("Maintenance/update entitlement expired; perpetual core usage remains active.");
      }
    }
    return {
      status: "ACTIVE",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseReadOnlyPreserve,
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
      ...baseReadOnlyPreserve,
      daysRemaining: null,
      graceDaysRemaining: null,
      clockRollbackDetected,
      warnings: ["Subscription license missing expiresAt."],
      license: lic,
    };
  }

  const expiresMs = new Date(lic.expiresAt).getTime();
  const graceDays = Number.isInteger(lic.gracePeriodDays) && lic.gracePeriodDays >= 0
    ? lic.gracePeriodDays
    : 7;
  const graceEndMs = expiresMs + graceDays * MS_PER_DAY;

  if (clockRollbackDetected) {
    return {
      status: "EXPIRED_READ_ONLY",
      validSignature: true,
      canWriteBusinessData: false,
      ...baseReadOnlyPreserve,
      daysRemaining: 0,
      graceDaysRemaining: 0,
      clockRollbackDetected: true,
      warnings,
      license: lic,
    };
  }

  if (now.getTime() <= expiresMs) {
    const daysRemaining = Math.ceil((expiresMs - now.getTime()) / MS_PER_DAY);
    if (daysRemaining <= 14) {
      warnings.push(`Subscription expires in ${daysRemaining} day(s). Please renew soon.`);
    }
    return {
      status: "ACTIVE",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseReadOnlyPreserve,
      daysRemaining,
      graceDaysRemaining: graceDays,
      clockRollbackDetected: false,
      warnings,
      license: lic,
    };
  }

  if (now.getTime() <= graceEndMs) {
    const graceDaysRemaining = Math.ceil((graceEndMs - now.getTime()) / MS_PER_DAY);
    warnings.push(
      `Subscription expired. Operating in ${graceDaysRemaining}-day grace period.`
    );
    return {
      status: "GRACE_PERIOD",
      validSignature: true,
      canWriteBusinessData: true,
      ...baseReadOnlyPreserve,
      daysRemaining: 0,
      graceDaysRemaining,
      clockRollbackDetected: false,
      warnings,
      license: lic,
    };
  }

  warnings.push(
    "Subscription expired beyond grace period. New business transactions are disabled; read, backup, and export remain enabled."
  );
  return {
    status: "EXPIRED_READ_ONLY",
    validSignature: true,
    canWriteBusinessData: false,
    ...baseReadOnlyPreserve,
    daysRemaining: 0,
    graceDaysRemaining: 0,
    clockRollbackDetected: false,
    warnings,
    license: lic,
  };
}

export function isFeatureLicensed(
  evaluation: LicenseEvaluationResult,
  feature: ErpFeatureCode
): boolean {
  if (!evaluation.license || !evaluation.validSignature) return false;
  return evaluation.license.features.includes(feature);
}

export function verifySignedReleaseManifest(
  manifest: SignedReleaseManifest,
  publicKeyPem: string
): { valid: boolean; reason?: string } {
  if (!manifest || manifest.algorithm !== "Ed25519" || !manifest.payload || !manifest.signature) {
    return { valid: false, reason: "Invalid manifest structure" };
  }
  const ok = verifyCanonicalJson(manifest.payload, manifest.signature, publicKeyPem);
  if (!ok) {
    return { valid: false, reason: "Release manifest Ed25519 signature verification failed" };
  }
  if (!/^[a-f0-9]{64}$/i.test(manifest.payload.packageSha256)) {
    return { valid: false, reason: "Invalid SHA-256 package digest format" };
  }
  return { valid: true };
}
