import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  decryptSecretString,
  encryptSensitiveFieldsDeep,
  isEncryptedSecretBlob,
  maskSensitiveFieldsDeep,
} from "../src/lib/security/vault";
import {
  PRODUCT_ID,
  canonicalJson,
  evaluateSignedLicenseEnvelope,
  type LicensePayload,
  type SignedLicenseEnvelope,
} from "../src/lib/licensing/guard";
import {
  createVerifiedEncryptedBackup,
  verifyBackupFileExistsAndDecrypts,
} from "../src/lib/backup/engine";
import { prisma, withTenant } from "../src/lib/prisma";

function makeSignedTestLicense(overrides: Partial<LicensePayload> = {}) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const payload: LicensePayload = {
    licenseId: "LIC-CUST-TEST-1",
    customerId: "cust-test",
    customerName: "Test Construction Co",
    productId: PRODUCT_ID,
    licenseType: "ANNUAL",
    deploymentType: "SELF_HOSTED",
    issuedAt: "2026-01-01T00:00:00.000Z",
    startsAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2026-06-01T00:00:00.000Z",
    maintenanceExpiresAt: "2026-06-01T00:00:00.000Z",
    gracePeriodDays: 7,
    features: ["projects", "wbs", "boq", "backups"],
    maxUsers: 20,
    maxInstallations: 1,
    activationId: "act-test-1",
    installationId: "inst-test-1",
    licenseVersion: 1,
    ...overrides,
  };
  const signature = sign(
    null,
    Buffer.from(canonicalJson(payload), "utf8"),
    privateKey
  ).toString("base64");
  const envelope: SignedLicenseEnvelope = {
    algorithm: "Ed25519",
    keyId: "test-key",
    payload,
    signature,
  };
  return { envelope, publicKeyPem };
}

test("Vault: AES-256-GCM encrypts integration secrets, masks on read, ignores placeholder overwrite", () => {
  const encrypted = encryptSensitiveFieldsDeep({
    smtpHost: "smtp.example.com",
    smtpPassword: "SuperSecretSmtpPassword!99",
    apiKey: "sk_live_secret_value_12345",
  }) as Record<string, unknown>;

  assert.equal(encrypted.smtpHost, "smtp.example.com");
  assert.ok(isEncryptedSecretBlob(encrypted.smtpPassword));
  assert.ok(isEncryptedSecretBlob(encrypted.apiKey));
  assert.equal(
    decryptSecretString(encrypted.smtpPassword as Parameters<typeof decryptSecretString>[0]),
    "SuperSecretSmtpPassword!99"
  );

  const masked = maskSensitiveFieldsDeep(encrypted) as Record<string, unknown>;
  assert.equal(masked.smtpHost, "smtp.example.com");
  assert.ok(String(masked.smtpPassword).includes("••••"));
  assert.ok(!JSON.stringify(masked).includes("SuperSecretSmtpPassword"));
  assert.ok(!JSON.stringify(masked).includes("sk_live_secret_value_12345"));

  // Re-submitting mask placeholder skips overwriting secret
  const untouched = encryptSensitiveFieldsDeep({
    smtpHost: "smtp2.example.com",
    smtpPassword: "•••••••• (مشفّر)",
  }) as Record<string, unknown>;
  assert.equal("smtpPassword" in untouched, false);
});

test("Customer License Guard: public-key-only verification, grace period, read-only expiry, rollback detection", () => {
  const { envelope, publicKeyPem } = makeSignedTestLicense();

  const active = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
    now: new Date("2026-03-01T00:00:00.000Z"),
    expectedInstallationId: "inst-test-1",
  });
  assert.equal(active.status, "ACTIVE");
  assert.equal(active.canWriteBusinessData, true);

  const grace = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
    now: new Date("2026-06-04T00:00:00.000Z"),
    expectedInstallationId: "inst-test-1",
  });
  assert.equal(grace.status, "GRACE_PERIOD");
  assert.equal(grace.canWriteBusinessData, true);

  const expired = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
    now: new Date("2026-06-20T00:00:00.000Z"),
    expectedInstallationId: "inst-test-1",
  });
  assert.equal(expired.status, "EXPIRED_READ_ONLY");
  assert.equal(expired.canWriteBusinessData, false);
  assert.equal(expired.canReadBusinessData, true);
  assert.equal(expired.canBackupData, true);
  assert.equal(expired.canExportData, true);

  const tampered = evaluateSignedLicenseEnvelope(
    { ...envelope, payload: { ...envelope.payload, maxUsers: 9999 } },
    publicKeyPem
  );
  assert.equal(tampered.status, "INVALID_SIGNATURE");

  const rollback = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
    now: new Date("2026-03-01T00:00:00.000Z"),
    lastClockWatermarkIso: "2026-04-01T00:00:00.000Z",
  });
  assert.equal(rollback.clockRollbackDetected, true);
  assert.equal(rollback.status, "EXPIRED_READ_ONLY");
  assert.equal(rollback.canExportData, true);
});

test("Atomic Weekly Backup & RLS: preserves prior valid backup on verification failure", async () => {
  const prevDir = process.env.BACKUP_STORAGE_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-backup-test-"));
  process.env.BACKUP_STORAGE_DIR = tmpDir;

  const tenant = await prisma.tenant.create({
    data: { slug: `bkp-test-${Date.now()}`, name: "Backup Isolation Test Tenant" },
  });
  const otherTenant = await prisma.tenant.create({
    data: { slug: `bkp-other-${Date.now()}`, name: "Other Tenant" },
  });

  try {
    // 1. Create valid active weekly backup
    const first = await createVerifiedEncryptedBackup({
      tenantId: tenant.id,
      backupType: "WEEKLY",
      createdBy: "test-runner",
    });
    assert.equal(first.verificationStatus, "VERIFIED");
    assert.equal(first.isActiveRecovery, true);
    assert.equal(verifyBackupFileExistsAndDecrypts(tenant.id, first.storageKey), true);

    // 2. Second backup fails verification -> MUST preserve first valid backup!
    await assert.rejects(() =>
      createVerifiedEncryptedBackup({
        tenantId: tenant.id,
        backupType: "WEEKLY",
        createdBy: "test-runner",
        simulateVerificationFailure: true,
      })
    );
    const stillActive = await withTenant(tenant.id, (tx) =>
      tx.customerBackupRecord.findMany({ where: { backupType: "WEEKLY", isActiveRecovery: true } })
    );
    assert.equal(stillActive.length, 1);
    assert.equal(stillActive[0].id, first.id);
    assert.equal(verifyBackupFileExistsAndDecrypts(tenant.id, first.storageKey), true);

    // 3. RLS blocks cross-tenant backup record visibility
    const crossTenant = await withTenant(otherTenant.id, (tx) =>
      tx.customerBackupRecord.findMany({ where: { id: first.id } })
    );
    assert.equal(crossTenant.length, 0);

    // 4. Third valid backup atomically promotes itself and demotes first
    const third = await createVerifiedEncryptedBackup({
      tenantId: tenant.id,
      backupType: "WEEKLY",
      createdBy: "test-runner",
    });
    assert.equal(third.isActiveRecovery, true);
    const activeNow = await withTenant(tenant.id, (tx) =>
      tx.customerBackupRecord.findMany({ where: { backupType: "WEEKLY", isActiveRecovery: true } })
    );
    assert.equal(activeNow.length, 1);
    assert.equal(activeNow[0].id, third.id);
  } finally {
    await withTenant(tenant.id, (tx) =>
      tx.customerBackupRecord.deleteMany({ where: { tenantId: tenant.id } })
    );
    await prisma.tenant.delete({ where: { id: tenant.id } });
    await prisma.tenant.delete({ where: { id: otherTenant.id } });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR;
    else process.env.BACKUP_STORAGE_DIR = prevDir;
  }
});

test("Strict 3-App Separation: Customer ERP src/ has ZERO vendor routes, private keys, or platform imports", () => {
  const srcRoot = path.resolve(process.cwd(), "src");
  const files: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) files.push(full);
    }
  }
  walk(srcRoot);

  const forbiddenRoutes = files.filter((f) =>
    f.replace(/\\/g, "/").includes("/app/vendor") ||
    f.replace(/\\/g, "/").includes("/app/api/vendor")
  );
  assert.deepEqual(forbiddenRoutes, [], `Vendor routes found inside Customer ERP: ${forbiddenRoutes.join(", ")}`);

  const forbiddenContentPatterns = [
    "-----BEGIN PRIVATE KEY-----",
    "-----BEGIN RSA PRIVATE KEY-----",
    "LICENSE_PRIVATE_KEY",
    "UPDATE_PRIVATE_KEY",
    "ERPsys-Platform",
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    for (const pat of forbiddenContentPatterns) {
      assert.ok(
        !content.includes(pat),
        `Forbidden vendor secret/reference "${pat}" found in ${file}`
      );
    }
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
