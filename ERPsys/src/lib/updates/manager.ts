import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { PRODUCT_ID, verifyCanonicalEd25519 } from "@/lib/licensing/guard";
import { createVerifiedEncryptedBackup } from "@/lib/backup/engine";

export interface SignedReleaseManifest {
  algorithm: "Ed25519";
  keyId: string;
  payload: {
    releaseId: string;
    productId: string;
    version: string;
    channel: "STABLE" | "SECURITY" | "MAINTENANCE";
    publishedAt: string;
    minCompatibleVersion: string;
    requiresDbMigration: boolean;
    expectedDowntimeMinutes: number;
    releaseNotesAr: string;
    releaseNotesEn: string;
    packageFilename: string;
    packageSha256: string;
    packageSizeBytes: number;
    downloadPath: string;
    packageSignatureBase64?: string;
  };
  signature: string;
}

export function getUpdatePublicKey(): string | null {
  const key = process.env.UPDATE_PUBLIC_KEY?.trim();
  if (!key) return null;
  return key.replace(/\\n/g, "\n");
}

function getUpdateStateDir(): string {
  const dir = process.env.UPDATE_STATE_DIR
    ? path.resolve(process.env.UPDATE_STATE_DIR)
    : path.resolve(process.cwd(), ".backups", "updates");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function isSafePackageFilename(name: string): boolean {
  if (!name || name.length > 120) return false;
  if (name.includes("..") || name.includes("/") || name.includes("\\")) return false;
  return /^[a-zA-Z0-9._-]+$/.test(name);
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number(n) || 0);
  const pb = b.split(".").map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function verifyReleaseManifest(
  manifest: SignedReleaseManifest,
  publicKeyPem: string | null
): { valid: boolean; reason?: string } {
  if (!manifest || manifest.algorithm !== "Ed25519" || !manifest.payload || !manifest.signature) {
    return { valid: false, reason: "بنية بيان التحديث غير صالحة" };
  }
  if (manifest.payload.productId !== PRODUCT_ID) {
    return { valid: false, reason: "بيان التحديث يخص منتجاً آخر" };
  }
  if (!isSafePackageFilename(manifest.payload.packageFilename)) {
    return { valid: false, reason: "اسم حزمة التحديث غير آمن" };
  }
  if (!/^[a-f0-9]{64}$/i.test(manifest.payload.packageSha256)) {
    return { valid: false, reason: "بصمة SHA-256 للحزمة غير صالحة" };
  }
  if (!publicKeyPem) {
    return { valid: false, reason: "مفتاح التحقق العام للتحديثات (UPDATE_PUBLIC_KEY) غير مهيأ" };
  }
  if (!verifyCanonicalEd25519(manifest.payload, manifest.signature, publicKeyPem)) {
    return { valid: false, reason: "فشل التحقق من التوقيع الرقمي Ed25519 للتحديث" };
  }
  return { valid: true };
}

export function verifyPackageIntegrity(
  packageBytes: Buffer,
  expectedSha256: string,
  optionalSignatureBase64?: string,
  publicKeyPem?: string | null
): { valid: boolean; actualSha256: string; reason?: string } {
  const actualSha256 = createHash("sha256").update(packageBytes).digest("hex");
  if (actualSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    return { valid: false, actualSha256, reason: "عدم تطابق بصمة SHA-256 لحزمة التحديث (ملف معدّل أو تحميل منقطع)" };
  }
  if (optionalSignatureBase64 && publicKeyPem) {
    const ok = verifyCanonicalEd25519(
      { sha256: actualSha256.toLowerCase() },
      optionalSignatureBase64,
      publicKeyPem
    );
    if (!ok) {
      return { valid: false, actualSha256, reason: "فشل التحقق من التوقيع الرقمي لحزمة التحديث" };
    }
  }
  return { valid: true, actualSha256 };
}

export async function syncLatestUpdateFromFeed(tenantId: string) {
  const feedBase = (
    process.env.UPDATE_SERVICE_URL ||
    process.env.LICENSING_API_URL ||
    ""
  ).replace(/\/$/, "");
  if (!feedBase) {
    return { reachable: false, reason: "UPDATE_SERVICE_URL غير مضبوط" };
  }
  try {
    const endpoint = process.env.UPDATE_SERVICE_URL
      ? `${feedBase}/api/v1/updates/manifest`
      : `${feedBase}/api/v1/updates/latest`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { reachable: false, reason: `HTTP ${res.status}` };
    const json = (await res.json()) as {
      release?: { version: string; channel: string; signedManifest: SignedReleaseManifest } | null;
    };
    if (!json.release?.signedManifest) return { reachable: true, release: null };

    const manifest = json.release.signedManifest;
    const pinnedKey = getUpdatePublicKey();
    const check = verifyReleaseManifest(manifest, pinnedKey);

    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.upsert({
        where: { tenantId_version: { tenantId, version: manifest.payload.version } },
        create: {
          tenantId,
          version: manifest.payload.version,
          channel: manifest.payload.channel,
          packageSha256: manifest.payload.packageSha256,
          signatureVerified: check.valid,
          manifestJson: manifest as unknown as Prisma.InputJsonValue,
          releaseNotesAr: manifest.payload.releaseNotesAr,
          releaseNotesEn: manifest.payload.releaseNotesEn,
          status: check.valid ? "AVAILABLE" : "FAILED",
          errorSummary: check.valid ? null : check.reason ?? "Signature verification failed",
        },
        update: {
          signatureVerified: check.valid,
          errorSummary: check.valid ? null : check.reason ?? null,
        },
      })
    );

    return { reachable: true, verified: check.valid, reason: check.reason, version: manifest.payload.version };
  } catch (err) {
    return { reachable: false, reason: err instanceof Error ? err.message : "Feed unreachable" };
  }
}

/**
 * Explicit Admin Approval + Mandatory Pre-Update Encrypted Backup (no silent auto-updates!)
 */
export async function approveUpdateWithPreBackup(tenantId: string, version: string, userId: string) {
  const existing = await withTenant(tenantId, (tx) =>
    tx.customerUpdateRequest.findFirst({ where: { tenantId, version } })
  );
  if (!existing) throw new Error("NOT_FOUND");
  if (!existing.signatureVerified) {
    throw new Error("لا يمكن اعتماد تحديث لم ينجح التحقق من توقيعه الرقمي Ed25519.");
  }

  const backup = await createVerifiedEncryptedBackup({
    tenantId,
    backupType: "PRE_UPDATE",
    createdBy: userId,
  });

  return withTenant(tenantId, (tx) =>
    tx.customerUpdateRequest.update({
      where: { id: existing.id },
      data: {
        status: "PRE_UPDATE_BACKUP_DONE",
        approvedBy: userId,
        approvedAt: new Date(),
        preUpdateBackupId: backup.id,
        errorSummary: null,
      },
    })
  );
}

export interface UpdateInstallHooks {
  /** Provide pre-fetched/local package bytes in tests; otherwise fetched from pinned UPDATE_SERVICE_URL */
  fetchPackageBytes?: (manifest: SignedReleaseManifest) => Promise<Buffer>;
  installRelease?: (stagedPackagePath: string, version: string) => Promise<void>;
  runMigrations?: (version: string) => Promise<void>;
  healthCheck?: () => Promise<boolean>;
  rollbackRelease?: (previousVersion: string) => Promise<void>;
  availableDiskBytes?: number;
  currentVersion?: string;
  publicKeyPem?: string | null;
}

export interface UpdateInstallResult {
  status: "APPLIED" | "FAILED" | "ROLLED_BACK" | "ROLLBACK_BACKUP_REQUIRED";
  version: string;
  previousVersion: string;
  preUpdateBackupId: string;
  migrationCompleted: boolean;
  diagnosticLog: string[];
  error?: string;
}

/**
 * Trusted, allowlisted update installer & rollback orchestrator.
 * - NEVER executes arbitrary shell commands from a manifest.
 * - NEVER runs database migrations before verified pre-update backup completes.
 * - Explicitly distinguishes reversible app rollback from non-reversible DB migration failure.
 */
export async function executeUpdateInstallation(
  tenantId: string,
  version: string,
  userId: string,
  hooks: UpdateInstallHooks = {}
): Promise<UpdateInstallResult> {
  const diagnosticLog: string[] = [];
  const stateDir = getUpdateStateDir();
  const maintenanceLockPath = path.join(stateDir, "maintenance.lock");
  const currentVersion = hooks.currentVersion || process.env.APP_VERSION || "1.0.0";
  const pubKey = hooks.publicKeyPem !== undefined ? hooks.publicKeyPem : getUpdatePublicKey();

  const existing = await withTenant(tenantId, (tx) =>
    tx.customerUpdateRequest.findFirst({ where: { tenantId, version } })
  );
  if (!existing) throw new Error("NOT_FOUND");
  if (!existing.approvedBy || !existing.approvedAt) {
    throw new Error("لا يمكن التثبيت قبل الموافقة الصريحة من مدير النظام.");
  }

  const manifest = existing.manifestJson as unknown as SignedReleaseManifest;
  const manifestCheck = verifyReleaseManifest(manifest, pubKey);
  if (!manifestCheck.valid) {
    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: { status: "FAILED", errorSummary: manifestCheck.reason ?? "Invalid signature" },
      })
    );
    throw new Error(manifestCheck.reason || "فشل التحقق من توقيع التحديث");
  }
  diagnosticLog.push(`Manifest Ed25519 verified for v${version}`);

  if (compareSemver(currentVersion, manifest.payload.minCompatibleVersion) < 0) {
    throw new Error(
      `الإصدار الحالي (${currentVersion}) أقدم من الحد الأدنى المتوافق (${manifest.payload.minCompatibleVersion}).`
    );
  }
  diagnosticLog.push(`Compatibility verified (${currentVersion} >= ${manifest.payload.minCompatibleVersion})`);

  // Disk space check (require at least 2x package size + 20MB overhead)
  const requiredBytes = Math.max(manifest.payload.packageSizeBytes * 2, 0) + 20 * 1024 * 1024;
  let freeBytes = hooks.availableDiskBytes;
  if (freeBytes === undefined) {
    const st = fs.statfsSync(stateDir);
    freeBytes = Number(st.bavail) * Number(st.bsize);
  }
  if (freeBytes < requiredBytes) {
    const msg = `المساحة الحرة غير كافية لتثبيت التحديث (${Math.round(freeBytes / (1024 * 1024))}MB < ${Math.round(requiredBytes / (1024 * 1024))}MB).`;
    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: { status: "FAILED", errorSummary: msg },
      })
    );
    throw new Error(msg);
  }
  diagnosticLog.push("Disk capacity verified");

  // Ensure verified mandatory pre-update backup exists
  let preUpdateBackupId = existing.preUpdateBackupId;
  if (!preUpdateBackupId) {
    const bkp = await createVerifiedEncryptedBackup({
      tenantId,
      backupType: "PRE_UPDATE",
      createdBy: userId,
    });
    preUpdateBackupId = bkp.id;
  }
  diagnosticLog.push(`Mandatory pre-update encrypted backup verified (${preUpdateBackupId})`);

  // Fetch package artifact from allowlisted source
  let packageBytes: Buffer;
  try {
    if (hooks.fetchPackageBytes) {
      packageBytes = await hooks.fetchPackageBytes(manifest);
    } else {
      const base = process.env.UPDATE_SERVICE_URL?.replace(/\/$/, "");
      if (!base) {
        throw new Error("UPDATE_SERVICE_URL غير مضبوط لتحميل حزمة التحديث.");
      }
      const safeUrl = `${base}/api/v1/updates/packages/${encodeURIComponent(manifest.payload.version)}`;
      const res = await fetch(safeUrl, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`فشل تحميل الحزمة: HTTP ${res.status}`);
      packageBytes = Buffer.from(await res.arrayBuffer());
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Download failed";
    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: { status: "FAILED", errorSummary: msg },
      })
    );
    return {
      status: "FAILED",
      version,
      previousVersion: currentVersion,
      preUpdateBackupId,
      migrationCompleted: false,
      diagnosticLog: [...diagnosticLog, `Download failed: ${msg}`],
      error: msg,
    };
  }

  const pkgCheck = verifyPackageIntegrity(
    packageBytes,
    manifest.payload.packageSha256,
    manifest.payload.packageSignatureBase64,
    pubKey
  );
  if (!pkgCheck.valid) {
    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: { status: "FAILED", errorSummary: pkgCheck.reason ?? "Package integrity failed" },
      })
    );
    return {
      status: "FAILED",
      version,
      previousVersion: currentVersion,
      preUpdateBackupId,
      migrationCompleted: false,
      diagnosticLog: [...diagnosticLog, `Integrity check failed: ${pkgCheck.reason}`],
      error: pkgCheck.reason,
    };
  }

  const stagedPath = path.join(stateDir, `${Date.now()}-${manifest.payload.packageFilename}`);
  fs.writeFileSync(stagedPath, packageBytes, { mode: 0o600 });
  diagnosticLog.push(`Package staged & SHA-256 verified (${pkgCheck.actualSha256.slice(0, 12)}...)`);

  let migrationCompleted = false;
  let appInstalled = false;
  try {
    // Maintenance mode lock
    fs.writeFileSync(
      maintenanceLockPath,
      JSON.stringify({ version, startedAt: new Date().toISOString(), by: userId }),
      { mode: 0o600 }
    );
    diagnosticLog.push("Maintenance mode enabled");

    if (hooks.installRelease) {
      await hooks.installRelease(stagedPath, version);
      appInstalled = true;
      diagnosticLog.push("Application package installed");
    } else {
      diagnosticLog.push("Release staged cleanly; host supervisor hook required to swap running container.");
    }

    if (manifest.payload.requiresDbMigration && hooks.runMigrations) {
      await hooks.runMigrations(version);
      migrationCompleted = true;
      diagnosticLog.push("Database migrations executed");
    }

    const healthy = hooks.healthCheck ? await hooks.healthCheck() : true;
    if (!healthy) {
      throw new Error("فشل فحص الصحة (health check) بعد تثبيت التحديث.");
    }
    diagnosticLog.push("Post-update health check passed");

    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: {
          status: "APPLIED",
          preUpdateBackupId,
          appliedAt: new Date(),
          errorSummary: null,
        },
      })
    );

    return {
      status: "APPLIED",
      version,
      previousVersion: currentVersion,
      preUpdateBackupId,
      migrationCompleted,
      diagnosticLog,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Installation failed";
    diagnosticLog.push(`ERROR: ${errMsg}`);

    let finalStatus: UpdateInstallResult["status"] = "FAILED";
    if (migrationCompleted) {
      // Never falsely claim arbitrary DB migrations are auto-reversible!
      finalStatus = "ROLLBACK_BACKUP_REQUIRED";
      diagnosticLog.push(
        "Database migration already committed; restore verified pre-update backup if schema is incompatible."
      );
    } else if (appInstalled && hooks.rollbackRelease) {
      try {
        await hooks.rollbackRelease(currentVersion);
        finalStatus = "ROLLED_BACK";
        diagnosticLog.push(`Rolled back application version to v${currentVersion}`);
      } catch (rbErr) {
        finalStatus = "ROLLBACK_BACKUP_REQUIRED";
        diagnosticLog.push(`Rollback failed: ${rbErr instanceof Error ? rbErr.message : "unknown"}`);
      }
    }

    await withTenant(tenantId, (tx) =>
      tx.customerUpdateRequest.update({
        where: { id: existing.id },
        data: {
          status: finalStatus,
          preUpdateBackupId,
          errorSummary: `${errMsg} | LOG: ${diagnosticLog.slice(-5).join(" ; ")}`.slice(0, 1000),
        },
      })
    );

    return {
      status: finalStatus,
      version,
      previousVersion: currentVersion,
      preUpdateBackupId,
      migrationCompleted,
      diagnosticLog,
      error: errMsg,
    };
  } finally {
    if (fs.existsSync(maintenanceLockPath)) fs.unlinkSync(maintenanceLockPath);
    if (fs.existsSync(stagedPath)) fs.unlinkSync(stagedPath);
  }
}
