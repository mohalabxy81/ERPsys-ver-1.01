import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { PlatformStore } from "../apps/licensing-api/src/store.ts";
import { PgPlatformStore } from "../apps/licensing-api/src/pg-store.ts";
import { createLicensingApiServer } from "../apps/licensing-api/src/server.ts";
import { createUpdateServiceServer } from "../apps/update-service/src/server.ts";
import { clearPlatformRateLimit } from "../packages/security/src/redis-rate-limit.ts";

function listen(server: http.Server): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

test("Update Service Artifact Hosting: valid download, SHA-256 header, HTTP Range 206, traversal blocked, corruption detected", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-upd-art-"));
  const payload = Buffer.from("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-erpsys-release-bundle", "utf8");
  const expectedSha = createHash("sha256").update(payload).digest("hex");
  fs.writeFileSync(path.join(tmpDir, "erpsys-1.2.0-bundle.tar.gz"), payload);

  const mockFeed = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        release: {
          version: "1.2.0",
          signedManifest: {
            payload: {
              packageFilename: "erpsys-1.2.0-bundle.tar.gz",
              packageSha256: expectedSha,
            },
          },
        },
      })
    );
  });
  const feedSrv = await listen(mockFeed);
  const updSrv = await listen(createUpdateServiceServer({ artifactsDir: tmpDir, licensingApiUrl: feedSrv.url }));

  try {
    // Health check reports artifactStorageConfigured = true
    const health = await fetch(`${updSrv.url}/health`).then((r) => r.json());
    assert.equal(health.artifactStorageConfigured, true);

    // Full download
    const full = await fetch(`${updSrv.url}/api/v1/updates/packages/1.2.0`);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("x-artifact-sha256"), expectedSha);
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), payload);

    // Resumable Range download (HTTP 206)
    const partial = await fetch(`${updSrv.url}/api/v1/updates/packages/1.2.0`, {
      headers: { Range: "bytes=0-9" },
    });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("content-range"), `bytes 0-9/${payload.length}`);
    assert.equal(await partial.text(), "0123456789");

    // Path traversal blocked
    const trav = await fetch(`${updSrv.url}/api/v1/updates/packages/..%2F..%2Fetc%2Fpasswd`);
    assert.equal(trav.status, 400);

    // Missing artifact -> 404
    const miss = await fetch(`${updSrv.url}/api/v1/updates/packages/9.9.9`);
    assert.equal(miss.status, 404);

    // Corrupted artifact on disk -> 500 mismatch
    fs.writeFileSync(path.join(tmpDir, "erpsys-1.2.0-bundle.tar.gz"), Buffer.from("CORRUPTED_DATA"));
    const corrupt = await fetch(`${updSrv.url}/api/v1/updates/packages/1.2.0`);
    assert.equal(corrupt.status, 500);
  } finally {
    await updSrv.close();
    await feedSrv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Distributed Redis Rate Limiting across TWO independent Licensing API instances", async () => {
  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) {
    console.log("Skipping live Redis multi-instance test (REDIS_URL not set).");
    return;
  }

  const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-rl-1-"));
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-rl-2-"));
  const testEmail = `rl-${Date.now()}@vendor.test`;
  const testIp = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  await clearPlatformRateLimit(`vendor-login-ip:${testIp}`, redisUrl);
  await clearPlatformRateLimit(`vendor-login:${testIp}:${testEmail}`, redisUrl);

  const srv1 = await listen(
    createLicensingApiServer(new PlatformStore({ dataDir: tmp1, keysDir: tmp1 }), {
      jwtSecret: "test-jwt-secret-minimum-32-characters-long!!",
      redisUrl,
    })
  );
  const srv2 = await listen(
    createLicensingApiServer(new PlatformStore({ dataDir: tmp2, keysDir: tmp2 }), {
      jwtSecret: "test-jwt-secret-minimum-32-characters-long!!",
      redisUrl,
    })
  );

  try {
    const attempt = (baseUrl: string) =>
      fetch(`${baseUrl}/api/v1/vendor/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": testIp,
        },
        body: JSON.stringify({ email: testEmail, password: "wrong-password" }),
      });

    // 3 failures on instance 1 + 2 failures on instance 2 = 5 shared in Redis
    for (let i = 0; i < 3; i++) {
      const r = await attempt(srv1.url);
      assert.equal(r.headers.get("x-ratelimit-backend"), "redis");
      assert.equal(r.status, 401);
    }
    for (let i = 0; i < 2; i++) {
      const r = await attempt(srv2.url);
      assert.equal(r.headers.get("x-ratelimit-backend"), "redis");
      assert.equal(r.status, 401);
    }

    // 6th attempt switching back to instance 1 OR instance 2 MUST return 429!
    const blocked1 = await attempt(srv1.url);
    assert.equal(blocked1.status, 429);
    const blocked2 = await attempt(srv2.url);
    assert.equal(blocked2.status, 429);
  } finally {
    await clearPlatformRateLimit(`vendor-login-ip:${testIp}`, redisUrl);
    await clearPlatformRateLimit(`vendor-login:${testIp}:${testEmail}`, redisUrl);
    await srv1.close();
    await srv2.close();
    fs.rmSync(tmp1, { recursive: true, force: true });
    fs.rmSync(tmp2, { recursive: true, force: true });
  }
});

test("PgPlatformStore: JSON->PostgreSQL migration, relational sync, concurrent writes & restart recovery", async () => {
  const dbUrl = process.env.VENDOR_DATABASE_URL?.trim();
  if (!dbUrl) {
    console.log("Skipping live PostgreSQL vendor store test (VENDOR_DATABASE_URL not set).");
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-pg-mig-"));
  const legacyJson = new PlatformStore({ dataDir: tmpDir, keysDir: tmpDir });
  legacyJson.state.customers.push({
    id: randomUUID(),
    code: `CUST-PG-${Date.now()}`,
    companyName: "PG Migration Test Corp",
    contactName: "Owner",
    contactEmail: "owner@pgtest.local",
    countryCode: "SA",
    status: "ACTIVE",
    deploymentType: "SELF_HOSTED",
    createdAt: new Date().toISOString(),
  });
  legacyJson.save();

  const pgStore = new PgPlatformStore({
    databaseUrl: dbUrl,
    keysDir: tmpDir,
    legacyDataDir: tmpDir,
  });

  try {
    const info = await pgStore.init({ autoMigrate: true });
    assert.equal(info.migratedFromJson, true);
    assert.ok(fs.existsSync(path.join(tmpDir, "platform-store.json")), "Legacy JSON must be preserved untouched");

    // Concurrent transactional writes test
    await Promise.all([
      (async () => {
        pgStore.audit(null, "CONC_A", "System", "a");
        await pgStore.saveAsync();
      })(),
      (async () => {
        pgStore.audit(null, "CONC_B", "System", "b");
        await pgStore.saveAsync();
      })(),
    ]);

    // Simulate full process restart with a brand-new PgPlatformStore instance
    const pgHealth = await pgStore.checkHealth();
    assert.equal(pgHealth.healthy, true);
    await pgStore.close();

    const restarted = new PgPlatformStore({
      databaseUrl: dbUrl,
      keysDir: tmpDir,
      legacyDataDir: tmpDir,
    });
    try {
      await restarted.init({ autoMigrate: false });
      assert.equal(restarted.state.customers.length, 1);
      assert.equal(restarted.state.customers[0].companyName, "PG Migration Test Corp");
      const actions = restarted.state.auditLogs.map((a) => a.action);
      assert.ok(actions.includes("CONC_A") && actions.includes("CONC_B"));
    } finally {
      await restarted.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
