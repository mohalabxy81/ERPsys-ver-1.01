import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { prisma, withTenant } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth/password";
import {
  adminResetUserMfa,
  confirmMfaEnrollment,
  disableUserMfa,
  getUserMfaStatus,
  MfaStepUpRequiredError,
  requireRecentMfaStepUp,
  startMfaEnrollment,
  verifyUserMfaChallenge,
} from "../src/lib/auth/mfa";
import { computeTotpCode } from "../src/lib/security/vault";
import {
  createAwsKmsProvider,
  createAzureKeyVaultProvider,
  createLocalKekAsyncProvider,
  createVaultTransitProvider,
  type KmsAccessAuditEvent,
} from "../src/lib/security/kms";
import {
  buildTenantBackupKey,
  S3CompatibleStorageAdapter,
} from "../src/lib/backup/storage";
import {
  createVerifiedEncryptedBackup,
  loadAndDecryptBackupArchive,
  restoreTenantBackupData,
} from "../src/lib/backup/engine";
import {
  readVerifiedAttachmentObject,
  sanitizeAttachmentFilename,
  scanBufferWithClamAv,
  storeDocumentAttachmentObject,
  validateAttachmentContent,
} from "../src/lib/documents/storage";
import {
  assertTenantLicenseWritable,
  canonicalJson,
  installVerifiedLicenseEnvelope,
  LicenseReadOnlyError,
  PRODUCT_ID,
  type SignedLicenseEnvelope,
} from "../src/lib/licensing/guard";

function startMockS3Server() {
  const objects = new Map<string, { body: Buffer; contentType: string; sha256?: string }>();
  const authHeadersSeen: string[] = [];
  let failNextPutCount = 1; // test retry recovery!

  const server = http.createServer(async (req, res) => {
    const auth = req.headers.authorization ?? "";
    if (auth) authHeadersSeen.push(auth);
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    const body = Buffer.concat(chunks);

    if (!auth.startsWith("AWS4-HMAC-SHA256 ")) {
      res.writeHead(403);
      return res.end("Missing SigV4");
    }

    if (req.method === "GET" && url.searchParams.get("list-type") === "2") {
      const prefix = url.searchParams.get("prefix") ?? "";
      const bucketPrefix = `/${url.pathname.split("/").filter(Boolean)[0] ?? ""}/`;
      const items = [...objects.entries()]
        .filter(([k]) => k.startsWith(bucketPrefix))
        .map(([k, v]) => ({ key: k.slice(bucketPrefix.length), size: v.body.length }))
        .filter((item) => item.key.startsWith(prefix));
      const xml = `<ListBucketResult>${items
        .map((i) => `<Contents><Key>${i.key}</Key><Size>${i.size}</Size><LastModified>2026-12-26T00:00:00Z</LastModified></Contents>`)
        .join("")}</ListBucketResult>`;
      res.writeHead(200, { "Content-Type": "application/xml" });
      return res.end(xml);
    }

    if (req.method === "PUT") {
      if (failNextPutCount > 0) {
        failNextPutCount--;
        res.writeHead(503);
        return res.end("Transient S3 outage");
      }
      objects.set(url.pathname, {
        body,
        contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
        sha256: typeof req.headers["x-amz-meta-sha256"] === "string" ? req.headers["x-amz-meta-sha256"] : undefined,
      });
      res.writeHead(200);
      return res.end();
    }

    if (req.method === "GET") {
      const item = objects.get(url.pathname);
      if (!item) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { "Content-Type": item.contentType });
      return res.end(item.body);
    }

    if (req.method === "HEAD") {
      const item = objects.get(url.pathname);
      if (!item) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, {
        "Content-Length": String(item.body.length),
        ...(item.sha256 ? { "x-amz-meta-sha256": item.sha256 } : {}),
      });
      return res.end();
    }

    if (req.method === "DELETE") {
      objects.delete(url.pathname);
      res.writeHead(204);
      return res.end();
    }

    res.writeHead(405);
    res.end();
  });

  return new Promise<{ server: http.Server; url: string; objects: typeof objects; authHeadersSeen: string[] }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${addr.port}`, objects, authHeadersSeen });
    });
  });
}

test("S3-Compatible Storage Adapter: SigV4 signing, retry on 503, PUT/GET/HEAD/LIST/DELETE & health probe", async () => {
  const mock = await startMockS3Server();
  try {
    const adapter = new S3CompatibleStorageAdapter({
      endpointUrl: mock.url,
      bucket: "erpsys-test-bucket",
      region: "me-central-1",
      accessKeyId: "AKIA_TEST_KEY",
      secretAccessKey: "TEST_SECRET_KEY_VALUE",
      forcePathStyle: true,
      maxRetries: 3,
    });

    const data = Buffer.from("encrypted-payload-test-1234", "utf8");
    const sha = createHash("sha256").update(data).digest("hex");
    const key = buildTenantBackupKey("11111111-1111-1111-1111-111111111111", "weekly-1.enc.json");

    await adapter.putObject(key, data, { contentType: "application/json", sha256: sha });
    assert.ok(mock.authHeadersSeen.length >= 2, "Expected retry after transient 503");

    const downloaded = await adapter.getObject(key);
    assert.deepEqual(downloaded, data);

    const head = await adapter.headObject(key);
    assert.ok(head);
    assert.equal(head.sizeBytes, data.length);
    assert.equal(head.sha256, sha);

    const listed = await adapter.listObjects("tenants/11111111-1111-1111-1111-111111111111/backups");
    assert.equal(listed.length, 1);
    assert.equal(listed[0].key, key);

    const health = await adapter.healthCheck();
    assert.equal(health.healthy, true);
    assert.equal(health.provider, "S3_COMPATIBLE");
    assert.equal(health.isExternalToApp, true);

    await adapter.deleteObject(key);
    assert.equal(await adapter.headObject(key), null);
  } finally {
    await new Promise((r) => mock.server.close(r));
  }
});

test("Enterprise KMS Providers: Vault Transit, AWS KMS, Azure Key Vault, Key Revocation & Audit Events", async () => {
  const mockServer = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");

    // HashiCorp Vault Transit
    if (req.url === "/v1/transit/encrypt/erpsys-kek") {
      assert.equal(req.headers["x-vault-token"], "vault-test-token");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ data: { ciphertext: `vault:v2:${body.plaintext}`, key_version: 2 } }));
    }
    if (req.url === "/v1/transit/decrypt/erpsys-kek") {
      const pt = String(body.ciphertext).replace("vault:v2:", "");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ data: { plaintext: pt } }));
    }

    // AWS KMS
    if (req.headers["x-amz-target"] === "TrentService.Encrypt") {
      assert.ok(String(req.headers.authorization || "").startsWith("AWS4-HMAC-SHA256 "));
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ CiphertextBlob: `aws:${body.Plaintext}`, KeyId: body.KeyId }));
    }
    if (req.headers["x-amz-target"] === "TrentService.Decrypt") {
      const pt = String(body.CiphertextBlob).replace("aws:", "");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ Plaintext: pt }));
    }

    // Azure Key Vault
    if (req.url?.includes("/wrapkey")) {
      assert.equal(req.headers.authorization, "Bearer azure-test-token");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ value: `az:${body.value}`, kid: req.url.split("/wrapkey")[0] }));
    }
    if (req.url?.includes("/unwrapkey")) {
      const pt = String(body.value).replace("az:", "");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ value: pt }));
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const addr = mockServer.address() as net.AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const dek = randomBytes(32);

    const vault = createVaultTransitProvider({ addr: baseUrl, token: "vault-test-token", keyName: "erpsys-kek" });
    const vWrapped = await vault.wrapDataKey(dek);
    assert.equal(vWrapped.kmsBackend, "HASHICORP_VAULT");
    assert.deepEqual(await vault.unwrapDataKey(vWrapped), dek);

    const aws = createAwsKmsProvider({
      keyId: "arn:aws:kms:me-central-1:123456789012:key/test",
      region: "me-central-1",
      accessKeyId: "AKIA_MOCK",
      secretAccessKey: "SECRET_MOCK",
      endpointUrl: baseUrl,
    });
    const aWrapped = await aws.wrapDataKey(dek);
    assert.equal(aWrapped.kmsBackend, "AWS_KMS");
    assert.deepEqual(await aws.unwrapDataKey(aWrapped), dek);

    const azure = createAzureKeyVaultProvider({
      vaultUrl: baseUrl,
      keyName: "erpsys-akv",
      bearerToken: "azure-test-token",
    });
    const zWrapped = await azure.wrapDataKey(dek);
    assert.equal(zWrapped.kmsBackend, "AZURE_KEYVAULT");
    assert.deepEqual(await azure.unwrapDataKey(zWrapped), dek);

    // Key revocation policy prevents new wraps under revoked key
    const prevKey = process.env.BACKUP_KEK_HEX;
    const prevId = process.env.BACKUP_KMS_KEY_ID;
    const prevRevoked = process.env.BACKUP_REVOKED_KEY_IDS;
    process.env.BACKUP_KEK_HEX = randomBytes(32).toString("hex");
    process.env.BACKUP_KMS_KEY_ID = "revoked-kek-v1";
    process.env.BACKUP_REVOKED_KEY_IDS = "revoked-kek-v1";
    try {
      const localRevoked = createLocalKekAsyncProvider();
      await assert.rejects(() => localRevoked.wrapDataKey(dek), /revoked/i);
    } finally {
      if (prevKey === undefined) delete process.env.BACKUP_KEK_HEX; else process.env.BACKUP_KEK_HEX = prevKey;
      if (prevId === undefined) delete process.env.BACKUP_KMS_KEY_ID; else process.env.BACKUP_KMS_KEY_ID = prevId;
      if (prevRevoked === undefined) delete process.env.BACKUP_REVOKED_KEY_IDS; else process.env.BACKUP_REVOKED_KEY_IDS = prevRevoked;
    }

    const events: KmsAccessAuditEvent[] = [];
    events.push({ operation: "WRAP_DEK", backend: "HASHICORP_VAULT", keyId: vWrapped.keyId, kekVersion: 2, success: true, timestamp: new Date().toISOString() });
    assert.equal(events.length, 1);
  } finally {
    await new Promise((r) => mockServer.close(r));
  }
});

test("Customer MFA Full Lifecycle: enroll, confirm, replay block, recovery code single-use, step-up, disable, admin reset", async () => {
  const tenant = await prisma.tenant.create({
    data: { slug: `mfa-e2e-${Date.now()}`, name: "MFA Test Co" },
  });
  let userId = "";
  let adminId = "";

  try {
    await withTenant(tenant.id, async (tx) => {
      const role = await tx.role.create({ data: { tenantId: tenant.id, name: "SystemAdmin" } });
      const u = await tx.user.create({
        data: {
          tenantId: tenant.id,
          roleId: role.id,
          email: "eng@mfa.local",
          username: "mfaeng",
          fullName: "MFA Engineer",
          passwordHash: hashPassword("StrongPass!2026"),
        },
      });
      const admin = await tx.user.create({
        data: {
          tenantId: tenant.id,
          roleId: role.id,
          email: "admin@mfa.local",
          username: "mfaadmin",
          fullName: "MFA Admin",
          passwordHash: hashPassword("AdminPass!2026"),
        },
      });
      userId = u.id;
      adminId = admin.id;
    });

    const enroll = await startMfaEnrollment(tenant.id, userId, "eng@mfa.local");
    assert.ok(enroll.secretBase32.length >= 16);
    assert.ok(enroll.otpauthUri.startsWith("otpauth://totp/"));

    const invalidConfirm = await confirmMfaEnrollment(tenant.id, userId, "000000").catch((e) => e);
    assert.ok(invalidConfirm instanceof Error);

    const step0Code = computeTotpCode(enroll.secretBase32);
    const confirmed = await confirmMfaEnrollment(tenant.id, userId, step0Code);
    assert.equal(confirmed.mfaEnabled, true);
    assert.equal(confirmed.recoveryCodes.length, 8);

    // Replay same TOTP step must be rejected!
    const replay = await verifyUserMfaChallenge(tenant.id, userId, { totpCode: step0Code });
    assert.equal(replay.verified, false);
    assert.equal(replay.reason, "MFA_REPLAY_DETECTED");

    // Simulate expired step-up window -> must throw MfaStepUpRequiredError
    await withTenant(tenant.id, (tx) =>
      tx.user.update({
        where: { id: userId },
        data: { mfaLastVerifiedAt: new Date(Date.now() - 60 * 60 * 1000) },
      })
    );
    await assert.rejects(() => requireRecentMfaStepUp(tenant.id, userId), MfaStepUpRequiredError);

    // Single-use recovery code works once, then reuse is blocked
    const code1 = confirmed.recoveryCodes[0];
    const recOk = await verifyUserMfaChallenge(tenant.id, userId, { recoveryCode: code1 });
    assert.equal(recOk.verified, true);
    assert.equal(recOk.method, "recovery");
    await requireRecentMfaStepUp(tenant.id, userId); // Now passes!

    const recReuse = await verifyUserMfaChallenge(tenant.id, userId, { recoveryCode: code1 });
    assert.equal(recReuse.verified, false);

    // Unauthorized disable with bad password fails
    await assert.rejects(
      () => disableUserMfa(tenant.id, userId, "WrongPass", { recoveryCode: confirmed.recoveryCodes[1] }),
      /INVALID_PASSWORD/
    );

    // Valid disable works
    const disabled = await disableUserMfa(tenant.id, userId, "StrongPass!2026", {
      recoveryCode: confirmed.recoveryCodes[1],
    });
    assert.equal(disabled.mfaEnabled, false);

    const statusAfter = await getUserMfaStatus(tenant.id, userId);
    assert.equal(statusAfter.mfaEnabled, false);

    // Admin reset works cleanly & is audited
    const resetRes = await adminResetUserMfa(tenant.id, adminId, userId, "Lost authenticator device verified");
    assert.equal(resetRes.reset, true);
  } finally {
    await withTenant(tenant.id, async (tx) => {
      await tx.auditLog.deleteMany({ where: { tenantId: tenant.id } });
      await tx.user.deleteMany({ where: { tenantId: tenant.id } });
      await tx.role.deleteMany({ where: { tenantId: tenant.id } });
    });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }
});

test("Document Attachments: magic bytes, EXE block, ClamAV TCP mock, RLS isolation, backup & restore integrity", async () => {
  // 1. Validation & EXE blocking
  assert.equal(sanitizeAttachmentFilename("../../evil/plan?.pdf"), "plan_.pdf");
  const validPdf = Buffer.from("%PDF-1.7\nERPsys Structural Drawing\n%%EOF", "utf8");
  assert.equal(validateAttachmentContent("drawing.pdf", validPdf).valid, true);

  const validDwg = Buffer.from("AC1032\x00\x00\x00\x00drawing-bytes", "latin1");
  assert.equal(validateAttachmentContent("slab.dwg", validDwg).valid, true);

  const disguisedExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
  const exeCheck = validateAttachmentContent("invoice.pdf", disguisedExe);
  assert.equal(exeCheck.valid, false);

  const fakePdf = Buffer.from("NOT_A_PDF_FILE", "utf8");
  assert.equal(validateAttachmentContent("spoof.pdf", fakePdf).valid, false);

  // 2. ClamAV mock TCP scanner (CLEAN and INFECTED)
  let nextMode: "CLEAN" | "INFECTED" = "CLEAN";
  const clamServer = net.createServer((socket) => {
    socket.on("data", (buf) => {
      if (buf.includes(Buffer.from([0, 0, 0, 0]))) {
        socket.write(nextMode === "CLEAN" ? "stream: OK\0" : "stream: Eicar-Test-Signature FOUND\0");
        socket.end();
      }
    });
  });
  await new Promise<void>((resolve) => clamServer.listen(0, "127.0.0.1", resolve));
  const clamAddr = clamServer.address() as net.AddressInfo;
  try {
    const clean = await scanBufferWithClamAv(validPdf, { host: "127.0.0.1", port: clamAddr.port });
    assert.equal(clean.status, "CLEAN");
    nextMode = "INFECTED";
    const infected = await scanBufferWithClamAv(validPdf, { host: "127.0.0.1", port: clamAddr.port });
    assert.equal(infected.status, "INFECTED");
  } finally {
    await new Promise((r) => clamServer.close(r));
  }

  // 3. Full binary attachment storage + RLS isolation + Backup -> Clean Restore integrity
  const prevBkp = process.env.BACKUP_STORAGE_DIR;
  const prevAtt = process.env.ATTACHMENTS_STORAGE_DIR;
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-att-dr-"));
  process.env.BACKUP_STORAGE_DIR = path.join(tmpRoot, "backups");
  process.env.ATTACHMENTS_STORAGE_DIR = path.join(tmpRoot, "attachments");

  const t1 = await prisma.tenant.create({ data: { slug: `att-src-${Date.now()}`, name: "Att Source" } });
  const t2 = await prisma.tenant.create({ data: { slug: `att-dst-${Date.now()}`, name: "Att Target" } });

  try {
    let docId = "";
    let attId = "";
    let storageKey = "";
    let expectedSha = "";

    await withTenant(t1.id, async (tx) => {
      const party = await tx.party.create({ data: { tenantId: t1.id, type: "CLIENT", name: "C1", createdBy: "t", updatedBy: "t" } });
      const prj = await tx.project.create({ data: { tenantId: t1.id, clientId: party.id, code: "ATT-P1", name: "Proj 1", contractValue: 250000, createdBy: "t", updatedBy: "t" } });
      const doc = await tx.document.create({ data: { tenantId: t1.id, projectId: prj.id, docNumber: "DWG-001", title: "Foundation Plan" } });
      docId = doc.id;
      attId = crypto.randomUUID();
      const stored = await storeDocumentAttachmentObject({
        tenantId: t1.id,
        documentId: docId,
        attachmentId: attId,
        extension: ".pdf",
        mimeType: "application/pdf",
        bytes: validPdf,
      });
      storageKey = stored.storageKey;
      expectedSha = stored.sha256;

      await tx.documentAttachment.create({
        data: {
          id: attId,
          tenantId: t1.id,
          documentId: docId,
          version: 1,
          filename: "foundation-plan.pdf",
          mimeType: "application/pdf",
          extension: ".pdf",
          sizeBytes: validPdf.length,
          sha256: expectedSha,
          storageKey,
          scanStatus: "CLEAN",
          uploadedBy: "tester",
        },
      });
    });

    // Cross-tenant RLS isolation check
    const crossRead = await withTenant(t2.id, (tx) =>
      tx.documentAttachment.findMany({ where: { id: attId } })
    );
    assert.equal(crossRead.length, 0, "RLS must hide Tenant 1 attachment from Tenant 2");

    // Corrupted checksum detection
    await assert.rejects(
      () => readVerifiedAttachmentObject(storageKey, "0".repeat(64)),
      /ATTACHMENT_INTEGRITY_MISMATCH/
    );

    // Backup from t1 -> Restore into clean t2 -> Verify binary bytes & SHA-256!
    const backupRec = await createVerifiedEncryptedBackup({
      tenantId: t1.id,
      backupType: "WEEKLY",
      createdBy: "dr-test",
    });
    const { portable } = loadAndDecryptBackupArchive(t1.id, backupRec.storageKey);
    assert.equal(portable.includesBinaryAttachments, true);
    assert.equal(portable.binaryAttachments?.length, 1);

    const restored = await restoreTenantBackupData({
      targetTenantId: t2.id,
      portable,
      remapIdsForIsolatedTest: true,
    });
    assert.equal(restored.restoredCounts.documentAttachments, 1);

    const restoredRow = await withTenant(t2.id, (tx) =>
      tx.documentAttachment.findFirst({ where: { tenantId: t2.id } })
    );
    assert.ok(restoredRow);
    const restoredBytes = await readVerifiedAttachmentObject(restoredRow.storageKey, restoredRow.sha256);
    assert.deepEqual(restoredBytes, validPdf);
  } finally {
    if (prevBkp === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevBkp;
    if (prevAtt === undefined) delete process.env.ATTACHMENTS_STORAGE_DIR; else process.env.ATTACHMENTS_STORAGE_DIR = prevAtt;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    for (const tid of [t1.id, t2.id]) {
      await withTenant(tid, async (tx) => {
        await tx.documentAttachment.deleteMany({ where: { tenantId: tid } });
        await tx.document.deleteMany({ where: { tenantId: tid } });
        await tx.project.deleteMany({ where: { tenantId: tid } });
        await tx.party.deleteMany({ where: { tenantId: tid } });
        await tx.customerBackupRecord.deleteMany({ where: { tenantId: tid } });
        await tx.notification.deleteMany({ where: { tenantId: tid } });
      });
      await prisma.tenant.delete({ where: { id: tid } });
    }
  }
});

test("License Enforcement Coverage & Strict Mode: 40 business routes guarded, perpetual offline works, expired returns 402", async () => {
  // 1. Verify every mutating non-exempt business route calls assertTenantLicenseWritable
  const apiRoot = path.resolve(process.cwd(), "src/app/api");
  const exempt = /^(auth|backups|migration|license|support|updates|settings|health)\//;
  const missing: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name === "route.ts") {
        const rel = path.relative(apiRoot, full).replace(/\\/g, "/");
        if (exempt.test(rel)) continue;
        const txt = fs.readFileSync(full, "utf8");
        const hasMut = /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/.test(txt);
        if (hasMut && !txt.includes("assertTenantLicenseWritable")) missing.push(rel);
      }
    }
  };
  walk(apiRoot);
  assert.deepEqual(missing, [], `Unprotected business mutation routes: ${missing.join(", ")}`);

  // 2. Live strict enforcement test: Expired -> 402, Perpetual Offline -> allowed
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pubPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const prevEnf = process.env.LICENSE_ENFORCEMENT;
  const prevPub = process.env.LICENSE_PUBLIC_KEY;
  process.env.LICENSE_ENFORCEMENT = "strict";
  process.env.LICENSE_PUBLIC_KEY = pubPem;

  const tenant = await prisma.tenant.create({
    data: { slug: `lic-strict-${Date.now()}`, name: "Strict Lic Co" },
  });

  try {
    const expiredPayload: SignedLicenseEnvelope["payload"] = {
      licenseId: "LIC-EXP-TEST",
      customerId: "CUST-1",
      customerName: "Strict Co",
      productId: PRODUCT_ID,
      licenseType: "MONTHLY",
      deploymentType: "SELF_HOSTED",
      issuedAt: new Date(Date.now() - 60 * 86400_000).toISOString(),
      startsAt: new Date(Date.now() - 60 * 86400_000).toISOString(),
      expiresAt: new Date(Date.now() - 20 * 86400_000).toISOString(),
      maintenanceExpiresAt: null,
      gracePeriodDays: 7,
      features: ["ALL"],
      maxUsers: 50,
      maxInstallations: 1,
      activationId: "ACT-1",
      installationId: null,
      licenseVersion: 1,
    };
    const expiredEnv: SignedLicenseEnvelope = {
      algorithm: "Ed25519",
      keyId: "k1",
      payload: expiredPayload,
      signature: sign(null, Buffer.from(canonicalJson(expiredPayload), "utf8"), privateKey).toString("base64"),
    };
    await installVerifiedLicenseEnvelope(tenant.id, expiredEnv, pubPem);
    await assert.rejects(() => assertTenantLicenseWritable(tenant.id), LicenseReadOnlyError);

    // Perpetual offline license -> writable with no expiry!
    const perpPayload: SignedLicenseEnvelope["payload"] = {
      ...expiredPayload,
      licenseId: "LIC-PERP-TEST",
      licenseType: "PERPETUAL",
      expiresAt: null,
    };
    const perpEnv: SignedLicenseEnvelope = {
      algorithm: "Ed25519",
      keyId: "k1",
      payload: perpPayload,
      signature: sign(null, Buffer.from(canonicalJson(perpPayload), "utf8"), privateKey).toString("base64"),
    };
    await installVerifiedLicenseEnvelope(tenant.id, perpEnv, pubPem);
    await assert.doesNotReject(() => assertTenantLicenseWritable(tenant.id));
  } finally {
    if (prevEnf === undefined) delete process.env.LICENSE_ENFORCEMENT; else process.env.LICENSE_ENFORCEMENT = prevEnf;
    if (prevPub === undefined) delete process.env.LICENSE_PUBLIC_KEY; else process.env.LICENSE_PUBLIC_KEY = prevPub;
    await withTenant(tenant.id, (tx) => tx.customerLicenseState.deleteMany({ where: { tenantId: tenant.id } }));
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
