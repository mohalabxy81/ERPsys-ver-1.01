import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { SignJWT } from "jose";
import { prisma, withTenant } from "../src/lib/prisma";
import {
  BACKUP_MODEL_COVERAGE_MATRIX,
  checkBackupStorageHealth,
  createVerifiedEncryptedBackup,
  loadAndDecryptBackupArchive,
  reconcileWeeklyBackups,
  restoreTenantBackupData,
  verifyBackupFileExistsAndDecrypts,
} from "../src/lib/backup/engine";
import {
  computeTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from "../src/lib/security/vault";
import {
  approveUpdateWithPreBackup,
  executeUpdateInstallation,
  isSafePackageFilename,
  type SignedReleaseManifest,
} from "../src/lib/updates/manager";
import {
  checkRateLimitDistributed,
  clearDistributedRateLimit,
  resolveClientIp,
} from "../src/lib/auth/rate-limit";
import { verifyAccessToken } from "../src/lib/auth/jwt";
import { canonicalJson, PRODUCT_ID } from "../src/lib/licensing/guard";

function signManifest(pkgBytes: Buffer, version: string, overrides: Partial<SignedReleaseManifest["payload"]> = {}) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const payload: SignedReleaseManifest["payload"] = {
    releaseId: `REL-${version}`,
    productId: PRODUCT_ID,
    version,
    channel: "STABLE",
    publishedAt: new Date().toISOString(),
    minCompatibleVersion: "1.0.0",
    requiresDbMigration: false,
    expectedDowntimeMinutes: 2,
    releaseNotesAr: "تحديث تجريبي",
    releaseNotesEn: "Test release",
    packageFilename: `erpsys-${version}.tar.gz`,
    packageSha256: createHash("sha256").update(pkgBytes).digest("hex"),
    packageSizeBytes: pkgBytes.length,
    downloadPath: `/api/v1/updates/packages/${version}`,
    ...overrides,
  };
  const signature = sign(null, Buffer.from(canonicalJson(payload), "utf8"), privateKey).toString("base64");
  const manifest: SignedReleaseManifest = { algorithm: "Ed25519", keyId: "test-upd", payload, signature };
  return { manifest, publicKeyPem };
}

test("Backup Coverage Matrix covers ALL 58 models in prisma/schema.prisma", () => {
  const schemaText = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
  const models = [...schemaText.matchAll(/^model\s+(\w+)\s+\{/gm)].map((m) => m[1]);
  assert.equal(models.length, 58);
  for (const m of models) {
    assert.ok(m in BACKUP_MODEL_COVERAGE_MATRIX, `Model ${m} missing from BACKUP_MODEL_COVERAGE_MATRIX`);
  }
});

test("Full Encrypted V2 Backup -> KEK Rotation -> Clean Isolated Tenant Restore matches counts & financial totals", async () => {
  const prevDir = process.env.BACKUP_STORAGE_DIR;
  const prevKek = process.env.BACKUP_KEK_HEX;
  const prevKekId = process.env.BACKUP_KMS_KEY_ID;
  const prevPrevKeks = process.env.BACKUP_PREVIOUS_KEKS_JSON;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-dr-restore-"));

  const oldKekHex = randomBytes(32).toString("hex");
  const newKekHex = randomBytes(32).toString("hex");
  process.env.BACKUP_STORAGE_DIR = tmpDir;
  process.env.BACKUP_KEK_HEX = oldKekHex;
  process.env.BACKUP_KMS_KEY_ID = "kek-v1-test";

  const srcTenant = await prisma.tenant.create({
    data: { slug: `dr-src-${Date.now()}`, name: "DR Source Construction" },
  });
  const dstTenant = await prisma.tenant.create({
    data: { slug: `dr-dst-${Date.now()}`, name: "DR Clean Target" },
  });

  try {
    await withTenant(srcTenant.id, async (tx) => {
      const role = await tx.role.create({ data: { tenantId: srcTenant.id, name: "SystemAdmin" } });
      await tx.user.create({
        data: {
          tenantId: srcTenant.id,
          roleId: role.id,
          email: "admin@dr.local",
          username: "dradmin",
          fullName: "DR Admin",
          passwordHash: "salt:hash",
        },
      });
      const party = await tx.party.create({
        data: { tenantId: srcTenant.id, type: "CLIENT", name: "DR Client", createdBy: "dr", updatedBy: "dr" },
      });
      const project = await tx.project.create({
        data: {
          tenantId: srcTenant.id,
          clientId: party.id,
          code: "DR-PRJ-1",
          name: "Villa DR",
          contractValue: 1500000,
          createdBy: "dr",
          updatedBy: "dr",
        },
      });
      const wbs = await tx.wbsNode.create({
        data: { tenantId: srcTenant.id, projectId: project.id, code: "WBS-1", name: "Concrete" },
      });
      await tx.boqItem.create({
        data: {
          tenantId: srcTenant.id,
          projectId: project.id,
          wbsId: wbs.id,
          itemNo: "1.01",
          description: "RC Footings",
          unit: "m3",
          qty: 100,
          unitRate: 5000,
          totalAmount: 500000,
          costCode: "03-30",
          createdBy: "dr",
          updatedBy: "dr",
        },
      });
      const contract = await tx.contract.create({
        data: {
          tenantId: srcTenant.id,
          projectId: project.id,
          partyId: party.id,
          contractType: "SUBCONTRACT",
          title: "Structure Contract",
          contractValue: 500000,
          createdBy: "dr",
          updatedBy: "dr",
        },
      });
      await tx.ipc.create({
        data: {
          tenantId: srcTenant.id,
          contractId: contract.id,
          ipcNo: "IPC-1",
          periodFrom: new Date("2026-01-01"),
          periodTo: new Date("2026-01-31"),
          grossAmount: 100000,
          advanceRecovery: 0,
          retentionAmount: 0,
          ldAmount: 0,
          otherDeductions: 0,
          vatAmount: 0,
          netAmount: 100000,
        },
      });
      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: srcTenant.id,
          projectId: project.id,
          partyId: party.id,
          poNumber: "PO-DR-1",
          orderDate: new Date("2026-01-02"),
          deliveryDate: new Date("2026-01-10"),
          totalAmount: 25000,
          vatAmount: 0,
        },
      });
      await tx.apInvoice.create({
        data: {
          tenantId: srcTenant.id,
          poId: po.id,
          partyId: party.id,
          vendorInvoiceNo: "VINV-1",
          invoiceDate: new Date("2026-01-11"),
          netAmount: 25000,
          vatAmount: 0,
          grossAmount: 25000,
          matchStatus: "MATCHED",
        },
      });
      await tx.document.create({
        data: { tenantId: srcTenant.id, projectId: project.id, docNumber: "DOC-DR-1", title: "Drawing 1" },
      });
      await tx.scheduleActivity.create({
        data: { tenantId: srcTenant.id, projectId: project.id, wbsId: wbs.id, activityCode: "A100", name: "Excavation", durationDays: 5 },
      });
    });

    const bkp1 = await createVerifiedEncryptedBackup({
      tenantId: srcTenant.id,
      backupType: "WEEKLY",
      createdBy: "dr-test",
    });

    // Crash-consistency test: DB commit failure on replacement MUST preserve bkp1!
    await assert.rejects(() =>
      createVerifiedEncryptedBackup({
        tenantId: srcTenant.id,
        backupType: "WEEKLY",
        createdBy: "dr-test",
        simulateDbCommitFailure: true,
      })
    );
    assert.equal(verifyBackupFileExistsAndDecrypts(srcTenant.id, bkp1.storageKey), true);

    // Rotate active KEK -> verify old archive STILL decrypts via BACKUP_PREVIOUS_KEKS_JSON!
    process.env.BACKUP_KEK_HEX = newKekHex;
    process.env.BACKUP_KMS_KEY_ID = "kek-v2-test";
    process.env.BACKUP_PREVIOUS_KEKS_JSON = JSON.stringify({ "kek-v1-test": oldKekHex });

    const { portable } = loadAndDecryptBackupArchive(srcTenant.id, bkp1.storageKey);
    const restoreRes = await restoreTenantBackupData({
      targetTenantId: dstTenant.id,
      portable,
      dryRun: false,
      remapIdsForIsolatedTest: true,
    });
    assert.equal(restoreRes.restoredCounts.projects, 1);
    assert.equal(restoreRes.restoredCounts.boqItems, 1);
    assert.equal(restoreRes.restoredCounts.ipcs, 1);
    assert.equal(restoreRes.restoredCounts.apInvoices, 1);
    assert.equal(restoreRes.restoredCounts.documents, 1);
    assert.equal(restoreRes.restoredCounts.scheduleActivities, 1);
    assert.deepEqual(restoreRes.restoredFinancialTotals, {
      projectsContractValue: 1500000,
      boqTotalAmount: 500000,
      ipcsNetAmount: 100000,
      apInvoicesGrossAmount: 25000,
    });

    // Promote new weekly backup #2 -> old file removed, exactly 1 active weekly remains
    const bkp2 = await createVerifiedEncryptedBackup({
      tenantId: srcTenant.id,
      backupType: "WEEKLY",
      createdBy: "dr-test",
    });
    const srcDir = path.join(tmpDir, srcTenant.id);
    fs.writeFileSync(path.join(srcDir, "weekly-orphan.staging.enc.json"), "stale");
    const rec = await reconcileWeeklyBackups(srcTenant.id);
    assert.equal(rec.keptStorageKey, bkp2.storageKey);
    assert.ok(rec.removedOrphanFiles.includes("weekly-orphan.staging.enc.json"));
    const weeklyFiles = fs.readdirSync(srcDir).filter((f) => f.startsWith("weekly-") && f.endsWith(".enc.json"));
    assert.deepEqual(weeklyFiles, [bkp2.storageKey]);
  } finally {
    // Cleanup target & source tenants in reverse FK order
    for (const tid of [dstTenant.id, srcTenant.id]) {
      await withTenant(tid, async (tx) => {
        await tx.customerBackupRecord.deleteMany({ where: { tenantId: tid } });
        await tx.scheduleActivity.deleteMany({ where: { tenantId: tid } });
        await tx.document.deleteMany({ where: { tenantId: tid } });
        await tx.apInvoiceLine.deleteMany({ where: { tenantId: tid } });
        await tx.apInvoice.deleteMany({ where: { tenantId: tid } });
        await tx.poLine.deleteMany({ where: { tenantId: tid } });
        await tx.purchaseOrder.deleteMany({ where: { tenantId: tid } });
        await tx.ipcLine.deleteMany({ where: { tenantId: tid } });
        await tx.ipc.deleteMany({ where: { tenantId: tid } });
        await tx.variationOrder.deleteMany({ where: { tenantId: tid } });
        await tx.contract.deleteMany({ where: { tenantId: tid } });
        await tx.boqItem.deleteMany({ where: { tenantId: tid } });
        await tx.wbsNode.deleteMany({ where: { tenantId: tid } });
        await tx.project.deleteMany({ where: { tenantId: tid } });
        await tx.party.deleteMany({ where: { tenantId: tid } });
        await tx.notification.deleteMany({ where: { tenantId: tid } });
        await tx.user.deleteMany({ where: { tenantId: tid } });
        await tx.rolePermission.deleteMany({});
        await tx.role.deleteMany({ where: { tenantId: tid } });
      });
      await prisma.tenant.delete({ where: { id: tid } });
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
    if (prevKek === undefined) delete process.env.BACKUP_KEK_HEX; else process.env.BACKUP_KEK_HEX = prevKek;
    if (prevKekId === undefined) delete process.env.BACKUP_KMS_KEY_ID; else process.env.BACKUP_KMS_KEY_ID = prevKekId;
    if (prevPrevKeks === undefined) delete process.env.BACKUP_PREVIOUS_KEKS_JSON; else process.env.BACKUP_PREVIOUS_KEKS_JSON = prevPrevKeks;
  }
});

test("Storage Health check flags local app dir & passes for external writable dir", () => {
  const prevDir = process.env.BACKUP_STORAGE_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-storage-ok-"));
  try {
    process.env.BACKUP_STORAGE_DIR = tmpDir;
    const okHealth = checkBackupStorageHealth();
    assert.equal(okHealth.writable, true);
    assert.equal(okHealth.isExternalToApp, true);
    assert.equal(okHealth.healthy, true);

    delete process.env.BACKUP_STORAGE_DIR;
    const localHealth = checkBackupStorageHealth();
    assert.equal(localHealth.isExternalToApp, false);
    assert.ok(localHealth.warnings.some((w) => w.includes(".backups")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
  }
});

test("Update Installer: safe filename, valid install, bad SHA-256, low disk, app rollback, and non-reversible DB migration flag", async () => {
  assert.equal(isSafePackageFilename("../evil.tar.gz"), false);
  assert.equal(isSafePackageFilename("erpsys-1.2.0.tar.gz"), true);

  const prevDir = process.env.BACKUP_STORAGE_DIR;
  const prevUpdDir = process.env.UPDATE_STATE_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-upd-test-"));
  process.env.BACKUP_STORAGE_DIR = path.join(tmpDir, "bkp");
  process.env.UPDATE_STATE_DIR = path.join(tmpDir, "upd");

  const tenant = await prisma.tenant.create({
    data: { slug: `upd-test-${Date.now()}`, name: "Update Test Tenant" },
  });

  try {
    const pkgBytes = Buffer.from("signed-release-bundle-v1.2.0");
    const { manifest, publicKeyPem } = signManifest(pkgBytes, "1.2.0", { requiresDbMigration: false });
    await withTenant(tenant.id, (tx) =>
      tx.customerUpdateRequest.create({
        data: {
          tenantId: tenant.id,
          version: "1.2.0",
          packageSha256: manifest.payload.packageSha256,
          signatureVerified: true,
          manifestJson: manifest as unknown as object,
          status: "AVAILABLE",
        },
      })
    );
    await approveUpdateWithPreBackup(tenant.id, "1.2.0", "admin-test");

    // 1. Modified package rejected
    const badHashRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
      publicKeyPem,
      fetchPackageBytes: async () => Buffer.from("corrupted-bytes"),
    });
    assert.equal(badHashRes.status, "FAILED");

    // 2. Insufficient disk rejected
    await assert.rejects(() =>
      executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
        publicKeyPem,
        availableDiskBytes: 1024,
        fetchPackageBytes: async () => pkgBytes,
      })
    );

    // 3. Failed health check before DB migration -> ROLLED_BACK
    let rolledBackTo = "";
    const rbRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
      publicKeyPem,
      currentVersion: "1.0.0",
      fetchPackageBytes: async () => pkgBytes,
      installRelease: async () => {},
      healthCheck: async () => false,
      rollbackRelease: async (prev) => { rolledBackTo = prev; },
    });
    assert.equal(rbRes.status, "ROLLED_BACK");
    assert.equal(rolledBackTo, "1.0.0");

    // 4. Valid install -> APPLIED
    const okRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
      publicKeyPem,
      currentVersion: "1.0.0",
      fetchPackageBytes: async () => pkgBytes,
      installRelease: async () => {},
      healthCheck: async () => true,
    });
    assert.equal(okRes.status, "APPLIED");

    // 5. Failed health check AFTER DB migration -> ROLLBACK_BACKUP_REQUIRED (honest!)
    const { manifest: migMan, publicKeyPem: migKey } = signManifest(pkgBytes, "1.3.0", { requiresDbMigration: true });
    await withTenant(tenant.id, (tx) =>
      tx.customerUpdateRequest.create({
        data: {
          tenantId: tenant.id,
          version: "1.3.0",
          packageSha256: migMan.payload.packageSha256,
          signatureVerified: true,
          manifestJson: migMan as unknown as object,
          status: "PRE_UPDATE_BACKUP_DONE",
          approvedBy: "admin-test",
          approvedAt: new Date(),
        },
      })
    );
    const migFail = await executeUpdateInstallation(tenant.id, "1.3.0", "admin-test", {
      publicKeyPem: migKey,
      currentVersion: "1.2.0",
      fetchPackageBytes: async () => pkgBytes,
      installRelease: async () => {},
      runMigrations: async () => {},
      healthCheck: async () => false,
    });
    assert.equal(migFail.status, "ROLLBACK_BACKUP_REQUIRED");
    assert.equal(migFail.migrationCompleted, true);
  } finally {
    await withTenant(tenant.id, async (tx) => {
      await tx.customerUpdateRequest.deleteMany({ where: { tenantId: tenant.id } });
      await tx.customerBackupRecord.deleteMany({ where: { tenantId: tenant.id } });
    });
    await prisma.tenant.delete({ where: { id: tenant.id } });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
    if (prevUpdDir === undefined) delete process.env.UPDATE_STATE_DIR; else process.env.UPDATE_STATE_DIR = prevUpdDir;
  }
});

test("Distributed Redis Rate Limiter & Trusted Proxy IP extraction", async () => {
  const hdrs = new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.5" });
  const origProxy = process.env.TRUSTED_PROXY_COUNT;
  process.env.TRUSTED_PROXY_COUNT = "1";
  assert.equal(resolveClientIp(hdrs), "10.0.0.5");
  process.env.TRUSTED_PROXY_COUNT = "2";
  assert.equal(resolveClientIp(hdrs), "1.2.3.4");
  if (origProxy === undefined) delete process.env.TRUSTED_PROXY_COUNT; else process.env.TRUSTED_PROXY_COUNT = origProxy;

  // Test against live local Redis (127.0.0.1:6379)
  const testKey = `test-dist-${Date.now()}`;
  const redisUrl = "redis://127.0.0.1:6379";
  try {
    const r1 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
    const r2 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
    const r3 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
    assert.equal(r1.backend, "redis");
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
  } finally {
    await clearDistributedRateLimit(testKey, redisUrl);
  }
});

test("Customer JWT rejects Vendor issuer even if secret matches, and Customer TOTP MFA works", async () => {
  const secret = new TextEncoder().encode(
    process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.length >= 32
      ? process.env.JWT_ACCESS_SECRET
      : "dev-only-erpsys-secret-key-min-32-chars!!"
  );
  const vendorJwt = await new SignJWT({ tenantId: "11111111-1111-1111-1111-111111111111", roleId: "r", roleName: "SYSTEM_OWNER", email: "v@vendor.local" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("erpsys-vendor-platform")
    .setAudience("erpsys-vendor-admin")
    .setSubject("vendor-1")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);

  await assert.rejects(() => verifyAccessToken(vendorJwt));

  const totpSecret = generateTotpSecret();
  const code = computeTotpCode(totpSecret);
  assert.equal(verifyTotpCode(totpSecret, code), true);
  assert.equal(verifyTotpCode(totpSecret, "invalid"), false);
});

test.after(async () => {
  await prisma.$disconnect();
});
