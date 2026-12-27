import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import {
  computeTotpCode,
  decryptAes256Gcm,
  encryptAes256Gcm,
  generateAes256Key,
  generateEd25519KeyPair,
  generateTotpSecret,
  hashPasswordScrypt,
  signCanonicalJson,
  signVendorToken,
  unwrapDataKey,
  verifyTotpCode,
  wrapDataKey,
} from "../packages/security/src/index.ts";
import {
  buildServerFingerprintHash,
  isFeatureLicensed,
  verifySignedLicense,
  verifySignedReleaseManifest,
} from "../packages/licensing-sdk/src/index.ts";
import type { LicensePayload, SignedLicenseEnvelope } from "../packages/shared-contracts/src/index.ts";
import { PlatformStore } from "../apps/licensing-api/src/store.ts";
import { createLicensingApiServer } from "../apps/licensing-api/src/server.ts";
import { createVendorAdminServer } from "../apps/vendor-admin/src/server.ts";

function makeLicensePayload(overrides: Partial<LicensePayload> = {}): LicensePayload {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    licenseId: "LIC-TEST-001",
    customerId: "cust-1",
    customerName: "Acme Construction",
    productId: "ERPSYS-CONSTRUCTION",
    licenseType: "ANNUAL",
    deploymentType: "SELF_HOSTED",
    issuedAt: now.toISOString(),
    startsAt: now.toISOString(),
    expiresAt: new Date("2027-01-01T00:00:00.000Z").toISOString(),
    maintenanceExpiresAt: new Date("2027-01-01T00:00:00.000Z").toISOString(),
    gracePeriodDays: 7,
    features: ["projects", "wbs", "boq", "backups"],
    maxUsers: 25,
    maxInstallations: 1,
    activationId: "act-1",
    installationId: "inst-1",
    licenseVersion: 1,
    ...overrides,
  };
}

test("Ed25519 license signing, verification, tamper rejection, and wrong key rejection", () => {
  const keys = generateEd25519KeyPair();
  const otherKeys = generateEd25519KeyPair();
  const payload = makeLicensePayload();
  const env: SignedLicenseEnvelope = {
    algorithm: "Ed25519",
    keyId: keys.keyId,
    payload,
    signature: signCanonicalJson(payload, keys.privateKeyPem),
  };

  const valid = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    expectedProductId: "ERPSYS-CONSTRUCTION",
    expectedInstallationId: "inst-1",
  });
  assert.equal(valid.status, "ACTIVE");
  assert.equal(valid.validSignature, true);
  assert.equal(valid.canWriteBusinessData, true);
  assert.equal(isFeatureLicensed(valid, "wbs"), true);
  assert.equal(isFeatureLicensed(valid, "zatca_einvoice"), false);

  // Tamper payload
  const tampered: SignedLicenseEnvelope = { ...env, payload: { ...payload, maxUsers: 9999 } };
  const badSig = verifySignedLicense(tampered, keys.publicKeyPem);
  assert.equal(badSig.status, "INVALID_SIGNATURE");
  assert.equal(badSig.canWriteBusinessData, false);
  assert.equal(badSig.canReadBusinessData, true);
  assert.equal(badSig.canBackupData, true);
  assert.equal(badSig.canExportData, true);

  // Wrong public key
  const wrongKey = verifySignedLicense(env, otherKeys.publicKeyPem);
  assert.equal(wrongKey.status, "INVALID_SIGNATURE");
});

test("Grace period, read-only expiration preserving export/backup, and perpetual offline licenses", () => {
  const keys = generateEd25519KeyPair();
  const annual = makeLicensePayload({ licenseType: "ANNUAL", expiresAt: "2026-06-01T00:00:00.000Z", gracePeriodDays: 7 });
  const env: SignedLicenseEnvelope = {
    algorithm: "Ed25519",
    keyId: keys.keyId,
    payload: annual,
    signature: signCanonicalJson(annual, keys.privateKeyPem),
  };

  // Within grace period (day 4)
  const grace = verifySignedLicense(env, keys.publicKeyPem, { now: new Date("2026-06-05T00:00:00.000Z") });
  assert.equal(grace.status, "GRACE_PERIOD");
  assert.equal(grace.canWriteBusinessData, true);
  assert.equal(grace.graceDaysRemaining, 3);

  // Beyond grace period -> EXPIRED_READ_ONLY (never deletes or locks customer data!)
  const expired = verifySignedLicense(env, keys.publicKeyPem, { now: new Date("2026-06-15T00:00:00.000Z") });
  assert.equal(expired.status, "EXPIRED_READ_ONLY");
  assert.equal(expired.canWriteBusinessData, false);
  assert.equal(expired.canReadBusinessData, true);
  assert.equal(expired.canBackupData, true);
  assert.equal(expired.canExportData, true);

  // Perpetual offline license stays ACTIVE years later
  const perp = makeLicensePayload({ licenseType: "PERPETUAL", expiresAt: null, maintenanceExpiresAt: "2027-01-01T00:00:00.000Z" });
  const perpEnv: SignedLicenseEnvelope = {
    algorithm: "Ed25519",
    keyId: keys.keyId,
    payload: perp,
    signature: signCanonicalJson(perp, keys.privateKeyPem),
  };
  const perpEval = verifySignedLicense(perpEnv, keys.publicKeyPem, { now: new Date("2035-01-01T00:00:00.000Z") });
  assert.equal(perpEval.status, "ACTIVE");
  assert.equal(perpEval.canWriteBusinessData, true);
  assert.ok(perpEval.warnings.some((w) => w.toLowerCase().includes("maintenance")));
});

test("Clock rollback detection, wrong installation, revoked and superseded activation rejection", () => {
  const keys = generateEd25519KeyPair();
  const payload = makeLicensePayload();
  const env: SignedLicenseEnvelope = {
    algorithm: "Ed25519",
    keyId: keys.keyId,
    payload,
    signature: signCanonicalJson(payload, keys.privateKeyPem),
  };

  const rollback = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    lastClockWatermarkIso: "2026-06-10T00:00:00.000Z",
    maxClockRollbackMinutes: 60,
  });
  assert.equal(rollback.clockRollbackDetected, true);
  assert.equal(rollback.status, "EXPIRED_READ_ONLY");
  assert.equal(rollback.canWriteBusinessData, false);
  assert.equal(rollback.canExportData, true);

  const wrongInst = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    expectedInstallationId: "inst-different",
  });
  assert.equal(wrongInst.status, "WRONG_INSTALLATION");

  const wrongProd = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    expectedProductId: "OTHER-PRODUCT",
  });
  assert.equal(wrongProd.status, "WRONG_INSTALLATION");

  const revoked = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    revokedLicenseIds: ["LIC-TEST-001"],
  });
  assert.equal(revoked.status, "REVOKED");

  const superseded = verifySignedLicense(env, keys.publicKeyPem, {
    now: new Date("2026-06-01T00:00:00.000Z"),
    supersededActivationIds: ["act-1"],
  });
  assert.equal(superseded.status, "REVOKED");
});

test("AES-256-GCM envelope encryption detects tampering and separates KEK/DEK", () => {
  const kek = generateAes256Key();
  const wrongKek = generateAes256Key();
  const dek = generateAes256Key();
  const plaintext = JSON.stringify({ tenant: "acme", amount: 125000 });

  const encrypted = encryptAes256Gcm(plaintext, dek);
  const wrapped = wrapDataKey(dek, kek, "customer-kek-v1");

  const unwrapped = unwrapDataKey(wrapped, kek);
  assert.equal(decryptAes256Gcm(encrypted, unwrapped).toString("utf8"), plaintext);

  // Wrong KEK cannot decrypt wrapped DEK
  assert.throws(() => unwrapDataKey(wrapped, wrongKek));

  // Tampered ciphertext rejected by GCM authTag
  const tamperedBuf = Buffer.from(encrypted.ciphertext, "base64");
  tamperedBuf[0] ^= 0xff;
  assert.throws(() =>
    decryptAes256Gcm({ ...encrypted, ciphertext: tamperedBuf.toString("base64") }, dek)
  );
});

test("RFC 6238 TOTP MFA verification accepts current token and rejects bad codes", () => {
  const secret = generateTotpSecret();
  const nowMs = Date.now();
  const code = computeTotpCode(secret, nowMs);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpCode(secret, code, { timestampMs: nowMs }), true);
  assert.equal(verifyTotpCode(secret, "000000", { timestampMs: nowMs }), code === "000000");
  assert.equal(verifyTotpCode(secret, "abcdef", { timestampMs: nowMs }), false);
});

test("End-to-end Licensing API & Vendor Admin isolation, MFA step-up, dual approval, and migration separation", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-platform-test-"));
  const jwtSecret = "test-vendor-jwt-secret-with-more-than-32-chars!!";
  const ownerTotp = generateTotpSecret();
  const admin2Totp = generateTotpSecret();
  const prevOwnerEmail = process.env.VENDOR_OWNER_EMAIL;
  const prevOwnerPass = process.env.VENDOR_OWNER_PASSWORD;
  const prevOwnerTotp = process.env.VENDOR_OWNER_TOTP_SECRET;

  process.env.VENDOR_OWNER_EMAIL = "owner@test.vendor";
  process.env.VENDOR_OWNER_PASSWORD = "OwnerStrongPassword!123";
  process.env.VENDOR_OWNER_TOTP_SECRET = ownerTotp;

  const store = new PlatformStore({
    dataDir: path.join(tmpDir, "data"),
    keysDir: path.join(tmpDir, "keys"),
  });
  // Add a second MFA-enabled License Admin for dual-approval test
  store.state.vendorUsers.push({
    id: "lic-admin-2",
    email: "licadmin2@test.vendor",
    fullName: "Second License Admin",
    role: "LICENSE_ADMIN",
    passwordHash: hashPasswordScrypt("SecondAdminPassword!123"),
    totpSecret: admin2Totp,
    mfaEnabled: true,
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  });
  store.save();

  const apiServer = createLicensingApiServer(store, { jwtSecret });
  await new Promise<void>((resolve) => apiServer.listen(0, "127.0.0.1", resolve));
  const apiPort = (apiServer.address() as AddressInfo).port;
  const apiBase = `http://127.0.0.1:${apiPort}`;

  const uiServer = createVendorAdminServer(apiBase);
  await new Promise<void>((resolve) => uiServer.listen(0, "127.0.0.1", resolve));
  const uiPort = (uiServer.address() as AddressInfo).port;
  const uiBase = `http://127.0.0.1:${uiPort}`;

  try {
    // 1. Public keys never leak private keys
    const pubKeys = await (await fetch(`${apiBase}/api/v1/public-keys`)).json() as Record<string, string>;
    assert.ok(pubKeys.licensePublicKeyPem.includes("PUBLIC KEY"));
    assert.ok(!JSON.stringify(pubKeys).includes("PRIVATE KEY"));

    // 2. Customer/forged JWT rejected by vendor endpoints
    const customerToken = signVendorToken(
      { sub: "cust-user", email: "c@cust.com", role: "SYSTEM_OWNER", mfaVerified: true },
      "different-customer-secret-that-is-32-chars!!"
    );
    const forgedRes = await fetch(`${apiBase}/api/v1/vendor/overview`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(forgedRes.status, 401);

    // 3. MFA-missing token blocked from high-risk action
    const noMfaToken = signVendorToken(
      { sub: store.state.vendorUsers[0].id, email: "owner@test.vendor", role: "SYSTEM_OWNER", mfaVerified: false },
      jwtSecret
    );
    const stepUpBlock = await fetch(`${apiBase}/api/v1/vendor/licenses/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${noMfaToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ licenseId: "LIC-NONE" }),
    });
    assert.equal(stepUpBlock.status, 403);

    // 4. Login lockout after 5 bad attempts
    for (let i = 0; i < 5; i++) {
      const bad = await fetch(`${apiBase}/api/v1/vendor/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "brute@test.vendor", password: "wrong" }),
      });
      assert.equal(bad.status, 401);
    }
    const locked = await fetch(`${apiBase}/api/v1/vendor/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "brute@test.vendor", password: "wrong" }),
    });
    assert.equal(locked.status, 429);

    // 5. Real MFA login for both owner and second license admin
    const loginOwner = await (await fetch(`${apiBase}/api/v1/vendor/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "owner@test.vendor",
        password: "OwnerStrongPassword!123",
        totpCode: computeTotpCode(ownerTotp),
      }),
    })).json() as { accessToken: string };
    const loginAdmin2 = await (await fetch(`${apiBase}/api/v1/vendor/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "licadmin2@test.vendor",
        password: "SecondAdminPassword!123",
        totpCode: computeTotpCode(admin2Totp),
      }),
    })).json() as { accessToken: string };

    // 6. Create customer & issue license
    const customerRes = await fetch(`${apiBase}/api/v1/vendor/customers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginOwner.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        code: "ALMAJED",
        companyName: "Al Majed Contracting",
        contactName: "Tariq",
        contactEmail: "tariq@almajed.sa",
        deploymentType: "SELF_HOSTED",
      }),
    });
    assert.equal(customerRes.status, 201);
    const customer = await customerRes.json() as { id: string };

    const licRes = await fetch(`${apiBase}/api/v1/vendor/licenses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginOwner.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: customer.id,
        licenseType: "ANNUAL",
        maxInstallations: 1,
        maxUsers: 30,
        features: ["projects", "wbs", "boq", "backups"],
      }),
    });
    assert.equal(licRes.status, 201);
    const lic = await licRes.json() as { licenseId: string };

    // 7. Activate on server 1; duplicate server 2 blocked (409)
    const fp1 = buildServerFingerprintHash({ hostname: "srv-1", platform: "linux", arch: "x64", installationSalt: "salt-1" });
    const fp2 = buildServerFingerprintHash({ hostname: "srv-2", platform: "linux", arch: "x64", installationSalt: "salt-2" });
    const act1Res = await fetch(`${apiBase}/api/v1/licensing/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseId: lic.licenseId, installationId: "inst-srv-1", serverFingerprintHash: fp1, appVersion: "1.0.0" }),
    });
    assert.equal(act1Res.status, 200);
    const act1 = await act1Res.json() as { activationId: string };

    const act2Res = await fetch(`${apiBase}/api/v1/licensing/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseId: lic.licenseId, installationId: "inst-srv-2", serverFingerprintHash: fp2, appVersion: "1.0.0" }),
    });
    assert.equal(act2Res.status, 409);

    // 8. Lost-server recovery WITHOUT old server -> dual approval required
    const recRes = await fetch(`${apiBase}/api/v1/licensing/recovery-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        licenseId: lic.licenseId,
        scenario: "SERVER_LOSS",
        newInstallationId: "inst-srv-new",
        newFingerprintHash: fp2,
        reason: "Primary host hardware destroyed completely",
      }),
    });
    assert.equal(recRes.status, 201);
    const rec = await recRes.json() as { trackingNo: string; dualApprovalRequired: boolean };
    assert.equal(rec.dualApprovalRequired, true);

    // First approval by owner
    const dec1 = await (await fetch(`${apiBase}/api/v1/vendor/recovery/decide`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginOwner.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: rec.trackingNo, decision: "APPROVE", note: "Identity verified" }),
    })).json() as { awaitingSecondApproval?: boolean };
    assert.equal(dec1.awaitingSecondApproval, true);

    // Same admin attempting second approval is blocked (403)
    const sameAdminRes = await fetch(`${apiBase}/api/v1/vendor/recovery/decide`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginOwner.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: rec.trackingNo, decision: "APPROVE" }),
    });
    assert.equal(sameAdminRes.status, 403);

    // Second DISTINCT admin approves -> issues replacement & supersedes old activation, NO plaintext DEK leaked
    const dec2 = await (await fetch(`${apiBase}/api/v1/vendor/recovery/decide`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginAdmin2.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: rec.trackingNo, decision: "APPROVE", note: "Second approval complete" }),
    })).json() as { status: string; replacementEnvelope: SignedLicenseEnvelope; kmsRewrapReference: string };
    assert.equal(dec2.status, "ISSUED");
    assert.ok(dec2.kmsRewrapReference.startsWith("kms-rewrap://"));
    assert.ok(!("dek" in dec2) && !("backupKey" in dec2));
    assert.equal(verifySignedLicense(dec2.replacementEnvelope, pubKeys.licensePublicKeyPem, {
      expectedInstallationId: "inst-srv-new",
    }).status, "ACTIVE");
    assert.equal(verifySignedLicense(dec2.replacementEnvelope, pubKeys.licensePublicKeyPem, {
      supersededActivationIds: [act1.activationId],
    }).status, "ACTIVE");

    const oldAct = store.state.activations.find((a) => a.id === act1.activationId);
    assert.equal(oldAct?.status, "SUPERSEDED");

    // 9. Migration decision keeps dataExportAuthorized = true even when license transfer is REJECTED
    const migRes = await fetch(`${apiBase}/api/v1/migrations/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: customer.id,
        direction: "CLOUD_TO_SELF_HOSTED",
        destinationDesc: "On-premise Riyadh DC",
      }),
    });
    assert.equal(migRes.status, 201);
    const mig = await migRes.json() as { id: string };

    const migDec = await (await fetch(`${apiBase}/api/v1/vendor/migrations/decide`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginOwner.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: mig.id, decision: "REJECT", note: "Transfer pending contract review" }),
    })).json() as { dataExportAuthorized: boolean; licenseTransferAuthorized: boolean; status: string };
    assert.equal(migDec.status, "REJECTED");
    assert.equal(migDec.licenseTransferAuthorized, false);
    assert.equal(migDec.dataExportAuthorized, true);

    // 10. Signed update manifest verifies and rejects tampering
    const upd = await (await fetch(`${apiBase}/api/v1/updates/latest`)).json() as {
      release: { signedManifest: Parameters<typeof verifySignedReleaseManifest>[0] };
      updatePublicKeyPem: string;
    };
    assert.equal(verifySignedReleaseManifest(upd.release.signedManifest, upd.updatePublicKeyPem).valid, true);
    const badUpd = structuredClone(upd.release.signedManifest);
    badUpd.payload.version = "9.9.9-evil";
    assert.equal(verifySignedReleaseManifest(badUpd, upd.updatePublicKeyPem).valid, false);

    // 11. Vendor Admin UI serves isolated login page with strict CSP and rejects unauth proxy calls
    const htmlRes = await fetch(`${uiBase}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
    assert.equal(htmlRes.headers.get("x-frame-options"), "DENY");
    const proxyUnauth = await fetch(`${uiBase}/proxy/overview`);
    assert.equal(proxyUnauth.status, 401);
    const crossOrigin = await fetch(`${uiBase}/api/logout`, {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(crossOrigin.status, 403);
  } finally {
    apiServer.close();
    uiServer.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevOwnerEmail === undefined) delete process.env.VENDOR_OWNER_EMAIL; else process.env.VENDOR_OWNER_EMAIL = prevOwnerEmail;
    if (prevOwnerPass === undefined) delete process.env.VENDOR_OWNER_PASSWORD; else process.env.VENDOR_OWNER_PASSWORD = prevOwnerPass;
    if (prevOwnerTotp === undefined) delete process.env.VENDOR_OWNER_TOTP_SECRET; else process.env.VENDOR_OWNER_TOTP_SECRET = prevOwnerTotp;
  }
});
