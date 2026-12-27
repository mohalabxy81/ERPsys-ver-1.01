/**
 * Customer ERP Multi-Factor Authentication (TOTP RFC 6238) & Step-Up Enforcement.
 *
 * Security Guarantees:
 * - TOTP secrets are AES-256-GCM encrypted at rest via vault.ts (`mfaSecretEnc`).
 * - Single-use recovery codes are scrypt-hashed with random salts (NEVER stored in plaintext).
 * - TOTP replay protection via `mfaLastUsedStep` monotonic window check.
 * - Rate-limited MFA verification via distributed Redis (with memory fallback).
 * - Step-up authentication enforces recent verification (`MFA_STEPUP_WINDOW_MIN`, default 15 min)
 *   for users with MFA enabled before high-risk operations.
 */

import { randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimitDistributed } from "@/lib/auth/rate-limit";
import {
  computeTotpCode,
  decryptSecretString,
  encryptSecretString,
  generateTotpSecret,
  isEncryptedSecretBlob,
} from "@/lib/security/vault";
import { recordAuditLog } from "@/lib/audit";

export interface HashedRecoveryCode {
  hash: string;
  usedAt: string | null;
}

export class MfaStepUpRequiredError extends Error {
  readonly status = 403;
  readonly mfaStepUpRequired = true;
  constructor(message = "تتطلب هذه العملية الحساسة إعادة التحقق بخطوة ثانية (MFA Step-Up) حديثة.") {
    super(message);
    this.name = "MfaStepUpRequiredError";
  }
}

export class MfaRateLimitError extends Error {
  readonly status = 429;
  constructor(message = "تم تجاوز الحد المسموح لمحاولات التحقق الثنائي. حاول لاحقاً.") {
    super(message);
    this.name = "MfaRateLimitError";
  }
}

export function getMfaStepUpWindowMs(): number {
  const mins = Math.max(1, Number(process.env.MFA_STEPUP_WINDOW_MIN || 15) || 15);
  return mins * 60 * 1000;
}

export function buildOtpAuthUri(accountEmail: string, secretBase32: string, issuer = "ERPsys"): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretBase32)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function generatePlainRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

export function hashRecoveryCodes(codes: string[]): HashedRecoveryCode[] {
  return codes.map((c) => ({
    hash: hashPassword(normalizeRecoveryCode(c)),
    usedAt: null,
  }));
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Verifies a 6-digit TOTP code and returns the matched 30s time-step (for replay protection).
 */
export function verifyTotpWithStep(
  secretBase32: string,
  token: string,
  options?: { timestampMs?: number; windowSteps?: number; lastUsedStep?: number | null }
): { valid: boolean; step: number | null; replayDetected: boolean } {
  const normalized = String(token ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, step: null, replayDetected: false };
  }
  const now = options?.timestampMs ?? Date.now();
  const win = options?.windowSteps ?? 1;
  const currentStep = Math.floor(now / 1000 / 30);
  for (let delta = -win; delta <= win; delta++) {
    const step = currentStep + delta;
    const candidate = computeTotpCode(secretBase32, step * 30_000);
    if (timingSafeEqual(Buffer.from(candidate), Buffer.from(normalized))) {
      if (options?.lastUsedStep !== null && options?.lastUsedStep !== undefined && step <= options.lastUsedStep) {
        return { valid: false, step, replayDetected: true };
      }
      return { valid: true, step, replayDetected: false };
    }
  }
  return { valid: false, step: null, replayDetected: false };
}

export async function startMfaEnrollment(tenantId: string, userId: string, email: string) {
  const secretBase32 = generateTotpSecret();
  const encrypted = encryptSecretString(secretBase32);

  await withTenant(tenantId, async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, tenantId } });
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.mfaEnabled) {
      throw new Error("MFA_ALREADY_ENABLED");
    }
    await tx.user.update({
      where: { id: userId },
      data: { mfaSecretEnc: encrypted as unknown as Prisma.InputJsonValue },
    });
    await recordAuditLog(tx, {
      tenantId,
      userId,
      action: "UPDATE",
      entity: "UserMfaEnrollStart",
      entityId: userId,
    });
  });

  return {
    secretBase32,
    otpauthUri: buildOtpAuthUri(email, secretBase32),
  };
}

export async function confirmMfaEnrollment(tenantId: string, userId: string, totpCode: string) {
  const rl = await checkRateLimitDistributed(`mfa:${tenantId}:${userId}`, {
    maxRequests: 6,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.allowed) throw new MfaRateLimitError();

  return withTenant(tenantId, async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, tenantId } });
    if (!user || !isEncryptedSecretBlob(user.mfaSecretEnc)) {
      throw new Error("MFA_ENROLLMENT_NOT_STARTED");
    }
    const secret = decryptSecretString(user.mfaSecretEnc);
    const check = verifyTotpWithStep(secret, totpCode, { lastUsedStep: user.mfaLastUsedStep });
    if (!check.valid || check.step === null) {
      throw new Error(check.replayDetected ? "MFA_REPLAY_DETECTED" : "MFA_INVALID_CODE");
    }

    const recoveryCodes = generatePlainRecoveryCodes(8);
    const hashed = hashRecoveryCodes(recoveryCodes);

    await tx.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: true,
        mfaRecoveryCodesJson: hashed as unknown as Prisma.InputJsonValue,
        mfaLastVerifiedAt: new Date(),
        mfaLastUsedStep: check.step,
      },
    });
    await recordAuditLog(tx, {
      tenantId,
      userId,
      action: "APPROVE",
      entity: "UserMfaEnabled",
      entityId: userId,
    });

    return { mfaEnabled: true, recoveryCodes };
  });
}

export async function verifyUserMfaChallenge(
  tenantId: string,
  userId: string,
  input: { totpCode?: string; recoveryCode?: string }
): Promise<{ verified: boolean; method: "totp" | "recovery"; reason?: string }> {
  const rl = await checkRateLimitDistributed(`mfa:${tenantId}:${userId}`, {
    maxRequests: 6,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.allowed) throw new MfaRateLimitError();

  return withTenant(tenantId, async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, tenantId, isActive: true, deletedAt: null } });
    if (!user || !user.mfaEnabled || !isEncryptedSecretBlob(user.mfaSecretEnc)) {
      return { verified: false, method: "totp", reason: "MFA_NOT_ENABLED" };
    }

    if (input.totpCode) {
      const secret = decryptSecretString(user.mfaSecretEnc);
      const check = verifyTotpWithStep(secret, input.totpCode, { lastUsedStep: user.mfaLastUsedStep });
      if (!check.valid || check.step === null) {
        return {
          verified: false,
          method: "totp",
          reason: check.replayDetected ? "MFA_REPLAY_DETECTED" : "MFA_INVALID_CODE",
        };
      }
      await tx.user.update({
        where: { id: userId },
        data: { mfaLastVerifiedAt: new Date(), mfaLastUsedStep: check.step },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "APPROVE",
        entity: "UserMfaStepUp",
        entityId: userId,
        diffJson: { method: "totp" },
      });
      return { verified: true, method: "totp" };
    }

    if (input.recoveryCode) {
      const norm = normalizeRecoveryCode(input.recoveryCode);
      const list = Array.isArray(user.mfaRecoveryCodesJson)
        ? (user.mfaRecoveryCodesJson as unknown as HashedRecoveryCode[])
        : [];
      const idx = list.findIndex((item) => !item.usedAt && verifyPassword(norm, item.hash));
      if (idx === -1) {
        return { verified: false, method: "recovery", reason: "RECOVERY_CODE_INVALID_OR_USED" };
      }
      const updatedList = list.map((item, i) =>
        i === idx ? { ...item, usedAt: new Date().toISOString() } : item
      );
      await tx.user.update({
        where: { id: userId },
        data: {
          mfaRecoveryCodesJson: updatedList as unknown as Prisma.InputJsonValue,
          mfaLastVerifiedAt: new Date(),
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "APPROVE",
        entity: "UserMfaRecoveryUsed",
        entityId: userId,
        diffJson: { remainingRecoveryCodes: updatedList.filter((c) => !c.usedAt).length },
      });
      return { verified: true, method: "recovery" };
    }

    return { verified: false, method: "totp", reason: "CODE_REQUIRED" };
  });
}

export async function disableUserMfa(
  tenantId: string,
  userId: string,
  currentPassword: string,
  proof: { totpCode?: string; recoveryCode?: string }
) {
  const user = await withTenant(tenantId, (tx) =>
    tx.user.findFirst({ where: { id: userId, tenantId, isActive: true, deletedAt: null } })
  );
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    throw new Error("INVALID_PASSWORD");
  }
  if (!user.mfaEnabled) throw new Error("MFA_NOT_ENABLED");

  const check = await verifyUserMfaChallenge(tenantId, userId, proof);
  if (!check.verified) {
    throw new Error(check.reason || "MFA_INVALID_CODE");
  }

  await withTenant(tenantId, async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: false,
        mfaSecretEnc: Prisma.JsonNull,
        mfaRecoveryCodesJson: Prisma.JsonNull,
        mfaLastVerifiedAt: null,
        mfaLastUsedStep: null,
      },
    });
    await recordAuditLog(tx, {
      tenantId,
      userId,
      action: "DELETE",
      entity: "UserMfaDisabled",
      entityId: userId,
    });
  });
  return { mfaEnabled: false };
}

export async function adminResetUserMfa(
  tenantId: string,
  adminUserId: string,
  targetUserId: string,
  reason: string
) {
  await withTenant(tenantId, async (tx) => {
    const target = await tx.user.findFirst({ where: { id: targetUserId, tenantId } });
    if (!target) throw new Error("USER_NOT_FOUND");
    await tx.user.update({
      where: { id: targetUserId },
      data: {
        mfaEnabled: false,
        mfaSecretEnc: Prisma.JsonNull,
        mfaRecoveryCodesJson: Prisma.JsonNull,
        mfaLastVerifiedAt: null,
        mfaLastUsedStep: null,
      },
    });
    await recordAuditLog(tx, {
      tenantId,
      userId: adminUserId,
      action: "DELETE",
      entity: "UserMfaAdminReset",
      entityId: targetUserId,
      diffJson: { reason },
    });
  });
  return { reset: true, targetUserId };
}

/**
 * Enforces recent MFA step-up verification before high-risk operations when the user has MFA enabled.
 * Set `MFA_REQUIRED_FOR_HIGH_RISK=true` to also require MFA enrollment itself on high-risk actions.
 */
export async function requireRecentMfaStepUp(tenantId: string, userId: string): Promise<void> {
  const user = await withTenant(tenantId, (tx) =>
    tx.user.findFirst({
      where: { id: userId, tenantId, isActive: true, deletedAt: null },
      select: { mfaEnabled: true, mfaLastVerifiedAt: true },
    })
  );
  if (!user) throw new MfaStepUpRequiredError("المستخدم غير نشط.");

  const requireEnrollment = process.env.MFA_REQUIRED_FOR_HIGH_RISK?.toLowerCase() === "true";
  if (!user.mfaEnabled) {
    if (requireEnrollment) {
      throw new MfaStepUpRequiredError("يجب تفعيل التحقق الثنائي (MFA) قبل تنفيذ هذه العملية الحساسة.");
    }
    return;
  }

  const lastMs = user.mfaLastVerifiedAt?.getTime() ?? 0;
  if (!lastMs || Date.now() - lastMs > getMfaStepUpWindowMs()) {
    throw new MfaStepUpRequiredError();
  }
}

export async function getUserMfaStatus(tenantId: string, userId: string) {
  const user = await withTenant(tenantId, (tx) =>
    tx.user.findFirst({
      where: { id: userId, tenantId },
      select: { mfaEnabled: true, mfaLastVerifiedAt: true, mfaRecoveryCodesJson: true, mfaSecretEnc: true },
    })
  );
  if (!user) throw new Error("USER_NOT_FOUND");
  const codes = Array.isArray(user.mfaRecoveryCodesJson)
    ? (user.mfaRecoveryCodesJson as unknown as HashedRecoveryCode[])
    : [];
  const stepUpValid =
    Boolean(user.mfaEnabled) &&
    Boolean(user.mfaLastVerifiedAt) &&
    Date.now() - (user.mfaLastVerifiedAt?.getTime() ?? 0) <= getMfaStepUpWindowMs();

  return {
    mfaEnabled: user.mfaEnabled,
    enrollmentPending: !user.mfaEnabled && Boolean(user.mfaSecretEnc),
    stepUpValid,
    lastVerifiedAt: user.mfaLastVerifiedAt?.toISOString() ?? null,
    remainingRecoveryCodes: codes.filter((c) => !c.usedAt).length,
  };
}
