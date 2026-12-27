import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  VENDOR_ROLE_PERMISSIONS,
  type LicensePayload,
  type SignedLicenseEnvelope,
  type VendorPermissionCode,
  type VendorRoleName,
} from "../../../packages/shared-contracts/src/index.ts";
import {
  hashPasswordScrypt,
  signCanonicalJson,
  signVendorToken,
  verifyPasswordScrypt,
  verifyTotpCode,
  verifyVendorToken,
  type VendorTokenClaims,
} from "../../../packages/security/src/index.ts";
import {
  requireDeploymentType,
  requireEmail,
  requireFeatures,
  requireIsoDate,
  requireLicenseType,
  requireMigrationDirection,
  requireNonNegativeInt,
  requirePositiveInt,
  requireRecoveryScenario,
  requireString,
} from "../../../packages/validation/src/index.ts";
import { PlatformStore, type StoredVendorUser } from "./store.ts";
import { PgPlatformStore } from "./pg-store.ts";
import {
  checkPlatformRateLimit,
  clearPlatformRateLimit,
  resolveClientIp,
} from "../../../packages/security/src/redis-rate-limit.ts";

export type AnyPlatformStore = PlatformStore | PgPlatformStore;

const HIGH_RISK_PERMISSIONS = new Set<VendorPermissionCode>([
  "licenses:revoke",
  "recovery:approve",
  "migrations:approve",
  "releases:publish",
  "staff:manage",
  "config:manage",
]);

function getVendorJwtSecret(): string {
  const s = process.env.VENDOR_JWT_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: VENDOR_JWT_SECRET (>=32 chars) must be set in production.");
  }
  return "dev-only-vendor-platform-jwt-secret-min-32-chars!!";
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cache-Control": "no-store, private",
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: http.IncomingMessage, maxBytes = 256 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
    chunks.push(buf);
  }
  if (total === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

const loginFailures = new Map<string, { count: number; resetAt: number }>();

function checkLoginLimit(key: string): boolean {
  const now = Date.now();
  const rec = loginFailures.get(key);
  if (!rec || now >= rec.resetAt) return true;
  return rec.count < 5;
}

function recordLoginFail(key: string): void {
  const now = Date.now();
  const rec = loginFailures.get(key);
  if (!rec || now >= rec.resetAt) {
    loginFailures.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    rec.count += 1;
  }
}

export function createLicensingApiServer(store: AnyPlatformStore, options?: { jwtSecret?: string; redisUrl?: string }) {
  const jwtSecret = options?.jwtSecret ?? getVendorJwtSecret();
  const redisUrl = options?.redisUrl;

  function signLicenseEnvelope(payload: LicensePayload): SignedLicenseEnvelope {
    return {
      algorithm: "Ed25519",
      keyId: store.keys.licenseKeyId,
      payload,
      signature: signCanonicalJson(payload, store.keys.licensePrivateKeyPem),
    };
  }

  function authenticateVendor(req: http.IncomingMessage): {
    claims: VendorTokenClaims;
    user: StoredVendorUser;
  } {
    const auth = req.headers.authorization;
    const token = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
    if (!token) throw new Error("UNAUTHORIZED");
    let claims: VendorTokenClaims;
    try {
      claims = verifyVendorToken(token, jwtSecret, {
        issuer: "erpsys-vendor-platform",
        audience: "erpsys-vendor-admin",
      });
    } catch {
      throw new Error("UNAUTHORIZED");
    }
    const user = store.state.vendorUsers.find((u) => u.id === claims.sub && u.isActive);
    if (!user) throw new Error("UNAUTHORIZED");
    return { claims, user };
  }

  function requireVendorPerm(
    req: http.IncomingMessage,
    perm: VendorPermissionCode
  ): { claims: VendorTokenClaims; user: StoredVendorUser } {
    const ctx = authenticateVendor(req);
    const allowed = VENDOR_ROLE_PERMISSIONS[ctx.user.role] ?? [];
    if (!allowed.includes(perm)) {
      throw new Error("FORBIDDEN");
    }
    if (
      HIGH_RISK_PERMISSIONS.has(perm) &&
      store.state.config.mfaRequiredForHighRisk &&
      ctx.user.mfaEnabled &&
      !ctx.claims.mfaVerified
    ) {
      throw new Error("MFA_REQUIRED");
    }
    return ctx;
  }

  return http.createServer(async (req, res) => {
    const ip = resolveClientIp(req.headers) !== "local"
      ? resolveClientIp(req.headers)
      : (req.socket.remoteAddress ?? "unknown");
    const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const method = (req.method ?? "GET").toUpperCase();

    try {
      // Health & public verification keys (NO private keys ever exposed!)
      if (method === "GET" && pathname === "/health") {
        const dbHealth = await store.checkHealth();
        return sendJson(res, dbHealth.healthy ? 200 : 503, {
          status: dbHealth.healthy ? "ok" : "degraded",
          service: "erpsys-licensing-api",
          storageBackend: dbHealth.storageBackend,
        });
      }

      // Distributed Redis rate limiting across all licensing & vendor APIs
      const isLogin = method === "POST" && pathname === "/api/v1/vendor/auth/login";
      const isActivate = method === "POST" && pathname === "/api/v1/licensing/activate";
      const isRecovery = method === "POST" && pathname === "/api/v1/licensing/recovery-requests";
      const isMigration = method === "POST" && pathname === "/api/v1/migrations/requests";
      const isVendorWrite = method !== "GET" && pathname.startsWith("/api/v1/vendor/");
      const bucketKey = isLogin
        ? `vendor-login-ip:${ip}`
        : isActivate
          ? `license-activate:${ip}`
          : isRecovery
            ? `license-recovery:${ip}`
            : isMigration
              ? `migration-req:${ip}`
              : isVendorWrite
                ? `vendor-write:${ip}`
                : `platform-api:${ip}`;
      const maxReq = isLogin ? 20 : isRecovery ? 10 : isMigration ? 15 : isActivate ? 30 : isVendorWrite ? 60 : 240;
      const winMs = isLogin || isRecovery || isMigration ? 15 * 60 * 1000 : isActivate ? 5 * 60 * 1000 : 60 * 1000;
      const apiLimit = await checkPlatformRateLimit(bucketKey, { maxRequests: maxReq, windowMs: winMs, redisUrl });
      res.setHeader("X-RateLimit-Backend", apiLimit.backend);
      if (!apiLimit.allowed) {
        store.securityEvent("MEDIUM", "RATE_LIMIT_EXCEEDED", `Rate limit hit for ${pathname}`, null, null, ip);
        await store.saveAsync();
        res.setHeader("Retry-After", String(apiLimit.retryAfterSeconds));
        return sendJson(res, 429, { error: "Rate limit exceeded. Retry later." });
      }

      if (method === "GET" && pathname === "/api/v1/public-keys") {
        return sendJson(res, 200, {
          licenseKeyId: store.keys.licenseKeyId,
          licensePublicKeyPem: store.keys.licensePublicKeyPem,
          updateKeyId: store.keys.updateKeyId,
          updatePublicKeyPem: store.keys.updatePublicKeyPem,
        });
      }

      // ==================================================
      // VENDOR AUTH (Completely isolated from Customer ERP!)
      // ==================================================
      if (method === "POST" && pathname === "/api/v1/vendor/auth/login") {
        const body = await readJsonBody(req);
        const email = requireEmail(body.email);
        const password = typeof body.password === "string" ? body.password : "";
        const totpCode = typeof body.totpCode === "string" ? body.totpCode : "";
        const rateKey = `${ip}:${email}`;

        const loginLimit = await checkPlatformRateLimit(`vendor-login:${rateKey}`, {
          maxRequests: 5,
          windowMs: 15 * 60 * 1000,
          redisUrl,
        });
        if (!loginLimit.allowed || !checkLoginLimit(rateKey)) {
          store.securityEvent("HIGH", "VENDOR_LOGIN_LOCKED", `Vendor login locked for ${email}`, null, null, ip);
          await store.saveAsync();
          return sendJson(res, 429, { error: "Too many failed attempts. Try again in 15 minutes." });
        }

        const user = store.state.vendorUsers.find(
          (u) => u.email.toLowerCase() === email && u.isActive
        );
        if (!user || !verifyPasswordScrypt(password, user.passwordHash)) {
          recordLoginFail(rateKey);
          store.securityEvent("MEDIUM", "VENDOR_LOGIN_FAILED", `Failed vendor login for ${email}`, null, null, ip);
          await store.saveAsync();
          return sendJson(res, 401, { error: "Invalid credentials" });
        }

        let mfaVerified = false;
        if (user.mfaEnabled && user.totpSecret) {
          if (!totpCode || !verifyTotpCode(user.totpSecret, totpCode)) {
            recordLoginFail(rateKey);
            store.securityEvent("HIGH", "VENDOR_MFA_FAILED", `Failed MFA for ${email}`, user.id, null, ip);
            await store.saveAsync();
            return sendJson(res, 401, { error: "Valid MFA code required", mfaRequired: true });
          }
          mfaVerified = true;
        }

        loginFailures.delete(rateKey);
        await clearPlatformRateLimit(`vendor-login:${rateKey}`, redisUrl);
        user.lastLoginAt = new Date().toISOString();
        const token = signVendorToken(
          { sub: user.id, email: user.email, role: user.role, mfaVerified },
          jwtSecret
        );
        store.audit(user.id, "VENDOR_LOGIN", "VendorUser", user.id, { mfaVerified }, ip);
        await store.saveAsync();

        return sendJson(res, 200, {
          accessToken: token,
          user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, mfaEnabled: user.mfaEnabled },
        });
      }

      // ==================================================
      // CUSTOMER-FACING LICENSING / RECOVERY / MIGRATION
      // (Minimal metadata only — NEVER accepts customer DB/projects/docs!)
      // ==================================================
      if (method === "POST" && pathname === "/api/v1/licensing/activate") {
        const body = await readJsonBody(req);
        const licenseId = requireString(body.licenseId, "licenseId", 3, 80);
        const installationId = requireString(body.installationId, "installationId", 3, 120);
        const serverFingerprintHash = requireString(body.serverFingerprintHash, "serverFingerprintHash", 16, 128);
        const appVersion = requireString(body.appVersion, "appVersion", 1, 30);
        const nonce = requireString(body.nonce ?? randomBytes(16).toString("hex"), "nonce", 8, 64);

        const lic = store.state.licenses.find((l) => l.licenseId === licenseId);
        if (!lic) return sendJson(res, 404, { error: "License not found" });
        if (lic.status !== "ACTIVE") {
          return sendJson(res, 403, { error: `License status is ${lic.status}` });
        }

        const activeCount = store.state.activations.filter(
          (a) => a.licenseId === lic.licenseId && a.status === "ACTIVE" && a.installationId !== installationId
        ).length;
        if (activeCount >= lic.maxInstallations) {
          store.securityEvent(
            "HIGH",
            "DUPLICATE_ACTIVATION_BLOCKED",
            `License ${lic.licenseId} activation cap reached by ${installationId}`,
            null,
            lic.licenseId,
            ip
          );
          await store.saveAsync();
          return sendJson(res, 409, {
            error: "Maximum installations reached. Submit a license recovery or transfer request.",
          });
        }

        let server = store.state.servers.find((s) => s.installationId === installationId);
        if (!server) {
          server = {
            id: randomUUID(),
            customerId: lic.customerId,
            installationId,
            label: requireString(body.label ?? installationId, "label", 1, 80),
            serverFingerprintHash,
            appVersion,
            status: "ACTIVE",
            lastSeenAt: new Date().toISOString(),
          };
          store.state.servers.push(server);
        } else {
          server.lastSeenAt = new Date().toISOString();
          server.appVersion = appVersion;
        }

        const activationId = randomUUID();
        store.state.activations.push({
          id: activationId,
          licenseId: lic.licenseId,
          customerId: lic.customerId,
          installationId,
          serverFingerprintHash,
          nonce,
          status: "ACTIVE",
          supersededById: null,
          activatedAt: new Date().toISOString(),
          supersededAt: null,
        });

        lic.licenseVersion += 1;
        const nextPayload: LicensePayload = {
          ...lic.signedEnvelope.payload,
          activationId,
          installationId,
          licenseVersion: lic.licenseVersion,
          issuedAt: new Date().toISOString(),
        };
        lic.signedEnvelope = signLicenseEnvelope(nextPayload);
        store.audit(null, "LICENSE_ACTIVATED", "License", lic.licenseId, { installationId, activationId }, ip);
        await store.saveAsync();

        return sendJson(res, 200, {
          activationId,
          signedLicense: lic.signedEnvelope,
          publicKeyPem: store.keys.licensePublicKeyPem,
        });
      }

      if (method === "POST" && pathname === "/api/v1/licensing/recovery-requests") {
        const body = await readJsonBody(req);
        const licenseId = requireString(body.licenseId, "licenseId", 3, 80);
        const scenario = requireRecoveryScenario(body.scenario);
        const newInstallationId = requireString(body.newInstallationId, "newInstallationId", 3, 120);
        const newFingerprintHash = requireString(body.newFingerprintHash, "newFingerprintHash", 16, 128);
        const reason = requireString(body.reason, "reason", 5, 500);

        const lic = store.state.licenses.find((l) => l.licenseId === licenseId);
        if (!lic) return sendJson(res, 404, { error: "License not found" });

        const recentRecoveries = store.state.recoveryRequests.filter(
          (r) => r.licenseId === licenseId && Date.now() - new Date(r.createdAt).getTime() < 30 * 86400 * 1000
        ).length;
        const riskLevel = recentRecoveries >= 1 || scenario === "SERVER_LOSS" ? "HIGH" : "NORMAL";
        const dualApprovalRequired = store.state.config.dualApprovalEnabled && riskLevel === "HIGH";

        const reqRecord = {
          id: randomUUID(),
          trackingNo: `REC-${Date.now().toString(36).toUpperCase()}`,
          customerId: lic.customerId,
          licenseId: lic.licenseId,
          scenario,
          newInstallationId,
          newFingerprintHash,
          reason,
          riskLevel,
          dualApprovalRequired,
          status: "PENDING" as const,
          firstApprovedBy: null,
          secondApprovedBy: null,
          decisionNote: null,
          replacementEnvelope: null,
          kmsRewrapReference: null,
          createdAt: new Date().toISOString(),
          decidedAt: null,
        };
        store.state.recoveryRequests.unshift(reqRecord);
        store.securityEvent(
          riskLevel === "HIGH" ? "HIGH" : "LOW",
          "RECOVERY_REQUESTED",
          `Recovery ${reqRecord.trackingNo} (${scenario}) for ${lic.licenseId}`,
          null,
          lic.licenseId,
          ip
        );
        await store.saveAsync();
        return sendJson(res, 201, {
          trackingNo: reqRecord.trackingNo,
          status: reqRecord.status,
          riskLevel: reqRecord.riskLevel,
          dualApprovalRequired: reqRecord.dualApprovalRequired,
        });
      }

      if (method === "POST" && pathname === "/api/v1/migrations/requests") {
        const body = await readJsonBody(req);
        const customerId = requireString(body.customerId, "customerId", 3, 80);
        const direction = requireMigrationDirection(body.direction);
        const destinationDesc = requireString(body.destinationDesc, "destinationDesc", 3, 400);

        const cust = store.state.customers.find((c) => c.id === customerId || c.code === customerId);
        if (!cust) return sendJson(res, 404, { error: "Customer account not found" });

        const record = {
          id: randomUUID(),
          trackingNo: `MIG-${Date.now().toString(36).toUpperCase()}`,
          customerId: cust.id,
          direction,
          destinationDesc,
          // Data export right is ALWAYS independent from license transfer authorization!
          dataExportAuthorized: true,
          licenseTransferAuthorized: false,
          status: "PENDING" as const,
          decisions: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        store.state.migrationRequests.unshift(record);
        store.audit(null, "MIGRATION_REQUESTED", "MigrationRequest", record.id, { direction }, ip);
        await store.saveAsync();
        return sendJson(res, 201, record);
      }

      // Public signed release manifest feed
      if (method === "GET" && pathname === "/api/v1/updates/latest") {
        const latest = store.state.releases[0] ?? null;
        return sendJson(res, 200, {
          release: latest
            ? {
                version: latest.version,
                channel: latest.channel,
                signedManifest: latest.signedManifest,
              }
            : null,
          updatePublicKeyPem: store.keys.updatePublicKeyPem,
        });
      }

      // ==================================================
      // VENDOR CONTROL CENTER API (/api/v1/vendor/*)
      // ==================================================
      if (method === "GET" && pathname === "/api/v1/vendor/overview") {
        requireVendorPerm(req, "overview:read");
        const s = store.state;
        return sendJson(res, 200, {
          customersCount: s.customers.length,
          activeLicenses: s.licenses.filter((l) => l.status === "ACTIVE").length,
          suspendedLicenses: s.licenses.filter((l) => l.status === "SUSPENDED").length,
          revokedLicenses: s.licenses.filter((l) => l.status === "REVOKED").length,
          expiredLicenses: s.licenses.filter(
            (l) => l.expiresAt && new Date(l.expiresAt).getTime() < Date.now()
          ).length,
          activeSubscriptions: s.subscriptions.filter((sub) => sub.status === "ACTIVE").length,
          pendingRenewals: s.subscriptions.filter(
            (sub) => sub.endsAt && new Date(sub.endsAt).getTime() - Date.now() < 30 * 86400 * 1000
          ).length,
          pendingRecoveryRequests: s.recoveryRequests.filter((r) => r.status === "PENDING").length,
          pendingMigrationRequests: s.migrationRequests.filter((m) => m.status === "PENDING").length,
          registeredInstallations: s.servers.filter((srv) => srv.status === "ACTIVE").length,
          availableReleases: s.releases.length,
          recentSecurityAlerts: s.securityEvents.filter(
            (e) => e.severity === "HIGH" || e.severity === "CRITICAL"
          ).length,
        });
      }

      if (method === "GET" && pathname === "/api/v1/vendor/customers") {
        requireVendorPerm(req, "customers:read");
        return sendJson(res, 200, store.state.customers);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/customers") {
        const { user } = requireVendorPerm(req, "customers:write");
        const body = await readJsonBody(req);
        const customer = {
          id: randomUUID(),
          code: requireString(body.code, "code", 2, 40).toUpperCase(),
          companyName: requireString(body.companyName, "companyName", 2, 160),
          contactName: requireString(body.contactName, "contactName", 2, 120),
          contactEmail: requireEmail(body.contactEmail, "contactEmail"),
          countryCode: requireString(body.countryCode ?? "SA", "countryCode", 2, 4).toUpperCase(),
          status: "ACTIVE" as const,
          deploymentType: requireDeploymentType(body.deploymentType ?? "SELF_HOSTED"),
          createdAt: new Date().toISOString(),
        };
        if (store.state.customers.some((c) => c.code === customer.code)) {
          return sendJson(res, 409, { error: "Customer code already exists" });
        }
        store.state.customers.unshift(customer);
        store.audit(user.id, "CUSTOMER_CREATED", "CustomerAccount", customer.id, { code: customer.code }, ip);
        await store.saveAsync();
        return sendJson(res, 201, customer);
      }

      if (method === "GET" && pathname === "/api/v1/vendor/licenses") {
        requireVendorPerm(req, "licenses:read");
        return sendJson(res, 200, store.state.licenses);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/licenses") {
        const { user } = requireVendorPerm(req, "licenses:write");
        const body = await readJsonBody(req);
        const customerId = requireString(body.customerId, "customerId", 3, 80);
        const customer = store.state.customers.find((c) => c.id === customerId || c.code === customerId);
        if (!customer) return sendJson(res, 404, { error: "Customer not found" });

        const licenseType = requireLicenseType(body.licenseType);
        const deploymentType = requireDeploymentType(body.deploymentType ?? customer.deploymentType);
        const startsAt = body.startsAt ? requireIsoDate(body.startsAt, "startsAt") : new Date().toISOString();
        const expiresAt =
          licenseType === "PERPETUAL"
            ? null
            : body.expiresAt
              ? requireIsoDate(body.expiresAt, "expiresAt")
              : new Date(
                  Date.now() + (licenseType === "MONTHLY" ? 30 : 365) * 86400 * 1000
                ).toISOString();
        const maintenanceExpiresAt = body.maintenanceExpiresAt
          ? requireIsoDate(body.maintenanceExpiresAt, "maintenanceExpiresAt")
          : expiresAt ?? new Date(Date.now() + 365 * 86400 * 1000).toISOString();
        const gracePeriodDays =
          body.gracePeriodDays !== undefined
            ? requireNonNegativeInt(body.gracePeriodDays, "gracePeriodDays", 90)
            : store.state.config.defaultGracePeriodDays;
        const features = requireFeatures(body.features);
        const maxUsers = requirePositiveInt(body.maxUsers ?? 25, "maxUsers");
        const maxInstallations = requirePositiveInt(body.maxInstallations ?? 1, "maxInstallations", 100);

        const licenseId = `LIC-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
        const payload: LicensePayload = {
          licenseId,
          customerId: customer.id,
          customerName: customer.companyName,
          productId: store.state.config.productId,
          licenseType,
          deploymentType,
          issuedAt: new Date().toISOString(),
          startsAt,
          expiresAt,
          maintenanceExpiresAt,
          gracePeriodDays,
          features,
          maxUsers,
          maxInstallations,
          activationId: null,
          installationId: null,
          licenseVersion: 1,
        };
        const signedEnvelope = signLicenseEnvelope(payload);
        const record = {
          licenseId,
          customerId: customer.id,
          customerName: customer.companyName,
          subscriptionId: null,
          productId: payload.productId,
          licenseType,
          deploymentType,
          status: "ACTIVE" as const,
          startsAt,
          expiresAt,
          maintenanceExpiresAt,
          gracePeriodDays,
          features,
          maxUsers,
          maxInstallations,
          licenseVersion: 1,
          signedEnvelope,
          createdAt: payload.issuedAt,
        };
        store.state.licenses.unshift(record);
        store.audit(user.id, "LICENSE_CREATED", "License", licenseId, { customerCode: customer.code, licenseType }, ip);
        await store.saveAsync();
        return sendJson(res, 201, record);
      }

      if (method === "POST" && pathname === "/api/v1/vendor/licenses/revoke") {
        const { user } = requireVendorPerm(req, "licenses:revoke");
        const body = await readJsonBody(req);
        const licenseId = requireString(body.licenseId, "licenseId", 3, 80);
        const reason = requireString(body.reason ?? "Administrative revocation", "reason", 3, 300);
        const lic = store.state.licenses.find((l) => l.licenseId === licenseId);
        if (!lic) return sendJson(res, 404, { error: "License not found" });
        lic.status = "REVOKED";
        for (const act of store.state.activations) {
          if (act.licenseId === licenseId && act.status === "ACTIVE") {
            act.status = "REVOKED";
          }
        }
        store.securityEvent("CRITICAL", "LICENSE_REVOKED", `License ${licenseId} revoked: ${reason}`, user.id, licenseId, ip);
        store.audit(user.id, "LICENSE_REVOKED", "License", licenseId, { reason }, ip);
        await store.saveAsync();
        return sendJson(res, 200, { ok: true, licenseId, status: lic.status });
      }

      if (method === "GET" && pathname === "/api/v1/vendor/recovery") {
        requireVendorPerm(req, "recovery:read");
        return sendJson(res, 200, store.state.recoveryRequests);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/recovery/decide") {
        const { user } = requireVendorPerm(req, "recovery:approve");
        const body = await readJsonBody(req);
        const requestId = requireString(body.requestId, "requestId", 3, 80);
        const decision = String(body.decision ?? "").toUpperCase();
        const note = requireString(body.note ?? "", "note", 0, 500);

        const rec = store.state.recoveryRequests.find((r) => r.id === requestId || r.trackingNo === requestId);
        if (!rec) return sendJson(res, 404, { error: "Recovery request not found" });
        if (rec.status !== "PENDING") {
          return sendJson(res, 409, { error: `Recovery request is already ${rec.status}` });
        }

        if (decision === "REJECT") {
          rec.status = "REJECTED";
          rec.decisionNote = note;
          rec.decidedAt = new Date().toISOString();
          store.audit(user.id, "RECOVERY_REJECTED", "LicenseRecoveryRequest", rec.id, { note }, ip);
          await store.saveAsync();
          return sendJson(res, 200, rec);
        }

        if (decision !== "APPROVE") {
          return sendJson(res, 400, { error: "decision must be APPROVE or REJECT" });
        }

        if (rec.dualApprovalRequired && !rec.firstApprovedBy) {
          rec.firstApprovedBy = user.id;
          rec.decisionNote = note || "First approval granted; awaiting second approver.";
          store.audit(user.id, "RECOVERY_FIRST_APPROVAL", "LicenseRecoveryRequest", rec.id, {}, ip);
          await store.saveAsync();
          return sendJson(res, 200, { ...rec, awaitingSecondApproval: true });
        }
        if (rec.dualApprovalRequired && rec.firstApprovedBy === user.id) {
          return sendJson(res, 403, { error: "Dual approval requires a DIFFERENT vendor administrator." });
        }

        const lic = store.state.licenses.find((l) => l.licenseId === rec.licenseId);
        if (!lic) return sendJson(res, 404, { error: "Associated license not found" });

        // Supersede old activations without requiring access to the lost server!
        const newActivationId = randomUUID();
        for (const act of store.state.activations) {
          if (act.licenseId === lic.licenseId && act.status === "ACTIVE") {
            act.status = "SUPERSEDED";
            act.supersededById = newActivationId;
            act.supersededAt = new Date().toISOString();
          }
        }
        for (const srv of store.state.servers) {
          if (srv.customerId === rec.customerId && srv.status === "ACTIVE" && srv.installationId !== rec.newInstallationId) {
            srv.status = rec.scenario === "SERVER_LOSS" ? "LOST" : "DECOMMISSIONED";
          }
        }

        store.state.activations.push({
          id: newActivationId,
          licenseId: lic.licenseId,
          customerId: rec.customerId,
          installationId: rec.newInstallationId,
          serverFingerprintHash: rec.newFingerprintHash,
          nonce: randomBytes(16).toString("hex"),
          status: "ACTIVE",
          supersededById: null,
          activatedAt: new Date().toISOString(),
          supersededAt: null,
        });

        lic.licenseVersion += 1;
        const nextPayload: LicensePayload = {
          ...lic.signedEnvelope.payload,
          activationId: newActivationId,
          installationId: rec.newInstallationId,
          licenseVersion: lic.licenseVersion,
          issuedAt: new Date().toISOString(),
        };
        lic.signedEnvelope = signLicenseEnvelope(nextPayload);

        rec.secondApprovedBy = rec.dualApprovalRequired ? user.id : null;
        if (!rec.firstApprovedBy) rec.firstApprovedBy = user.id;
        rec.status = "ISSUED";
        rec.decisionNote = note;
        rec.decidedAt = new Date().toISOString();
        rec.replacementEnvelope = lic.signedEnvelope;
        // Privacy guarantee: opaque KMS rewrap reference only; License Admin NEVER receives backup decryption key!
        rec.kmsRewrapReference = `kms-rewrap://${rec.trackingNo}/${randomUUID()}`;

        store.audit(
          user.id,
          "RECOVERY_APPROVED_AND_ISSUED",
          "LicenseRecoveryRequest",
          rec.id,
          { newActivationId, newInstallationId: rec.newInstallationId, kmsRewrapReference: rec.kmsRewrapReference },
          ip
        );
        await store.saveAsync();
        return sendJson(res, 200, rec);
      }

      if (method === "GET" && pathname === "/api/v1/vendor/migrations") {
        requireVendorPerm(req, "migrations:read");
        return sendJson(res, 200, store.state.migrationRequests);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/migrations/decide") {
        const { user } = requireVendorPerm(req, "migrations:approve");
        const body = await readJsonBody(req);
        const requestId = requireString(body.requestId, "requestId", 3, 80);
        const decision = String(body.decision ?? "").toUpperCase();
        const note = requireString(body.note ?? "", "note", 0, 500);

        const mig = store.state.migrationRequests.find((m) => m.id === requestId || m.trackingNo === requestId);
        if (!mig) return sendJson(res, 404, { error: "Migration request not found" });

        if (!["APPROVE", "REJECT", "INFO_REQUIRED"].includes(decision)) {
          return sendJson(res, 400, { error: "Invalid migration decision" });
        }
        // Data export remains authorized regardless of license transfer approval!
        mig.dataExportAuthorized = true;
        mig.licenseTransferAuthorized = decision === "APPROVE";
        mig.status = decision === "APPROVE" ? "APPROVED" : decision === "REJECT" ? "REJECTED" : "INFO_REQUIRED";
        mig.updatedAt = new Date().toISOString();
        mig.decisions.push({ reviewerId: user.id, decision: mig.status, note, decidedAt: mig.updatedAt });
        store.audit(user.id, "MIGRATION_DECIDED", "MigrationRequest", mig.id, { status: mig.status }, ip);
        await store.saveAsync();
        return sendJson(res, 200, mig);
      }

      if (method === "GET" && pathname === "/api/v1/vendor/releases") {
        requireVendorPerm(req, "releases:read");
        return sendJson(res, 200, store.state.releases);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/releases") {
        const { user } = requireVendorPerm(req, "releases:publish");
        const body = await readJsonBody(req);
        const version = requireString(body.version, "version", 1, 30);
        const payload = {
          releaseId: `REL-${Date.now().toString(36).toUpperCase()}`,
          productId: store.state.config.productId,
          version,
          channel: (["STABLE", "SECURITY", "MAINTENANCE"].includes(String(body.channel))
            ? String(body.channel)
            : "STABLE") as "STABLE" | "SECURITY" | "MAINTENANCE",
          publishedAt: new Date().toISOString(),
          minCompatibleVersion: requireString(body.minCompatibleVersion ?? "1.0.0", "minCompatibleVersion", 1, 30),
          requiresDbMigration: Boolean(body.requiresDbMigration),
          expectedDowntimeMinutes: requireNonNegativeInt(body.expectedDowntimeMinutes ?? 5, "expectedDowntimeMinutes", 240),
          releaseNotesAr: requireString(body.releaseNotesAr ?? "تحديث جديد للنظام", "releaseNotesAr", 1, 2000),
          releaseNotesEn: requireString(body.releaseNotesEn ?? "New release", "releaseNotesEn", 1, 2000),
          packageFilename: requireString(body.packageFilename ?? `erpsys-${version}.tar.gz`, "packageFilename", 3, 120),
          packageSha256: requireString(body.packageSha256, "packageSha256", 64, 64),
          packageSizeBytes: requireNonNegativeInt(body.packageSizeBytes ?? 0, "packageSizeBytes", 1_000_000_000),
          downloadPath: `/api/v1/updates/packages/${encodeURIComponent(version)}`,
        };
        const record = {
          id: randomUUID(),
          version: payload.version,
          channel: payload.channel,
          minCompatibleVersion: payload.minCompatibleVersion,
          requiresDbMigration: payload.requiresDbMigration,
          expectedDowntimeMinutes: payload.expectedDowntimeMinutes,
          releaseNotesAr: payload.releaseNotesAr,
          releaseNotesEn: payload.releaseNotesEn,
          signedManifest: {
            algorithm: "Ed25519" as const,
            keyId: store.keys.updateKeyId,
            payload,
            signature: signCanonicalJson(payload, store.keys.updatePrivateKeyPem),
          },
          publishedBy: user.id,
          publishedAt: payload.publishedAt,
        };
        store.state.releases.unshift(record);
        store.audit(user.id, "RELEASE_PUBLISHED", "SoftwareRelease", record.id, { version }, ip);
        await store.saveAsync();
        return sendJson(res, 201, record);
      }

      if (method === "GET" && pathname === "/api/v1/vendor/subscriptions") {
        requireVendorPerm(req, "subscriptions:read");
        return sendJson(res, 200, store.state.subscriptions);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/subscriptions") {
        const { user } = requireVendorPerm(req, "subscriptions:write");
        const body = await readJsonBody(req);
        const customerId = requireString(body.customerId, "customerId", 3, 80);
        const customer = store.state.customers.find((c) => c.id === customerId || c.code === customerId);
        if (!customer) return sendJson(res, 404, { error: "Customer not found" });
        const licenseType = requireLicenseType(body.licenseType);
        const startsAt = body.startsAt ? requireIsoDate(body.startsAt, "startsAt") : new Date().toISOString();
        const endsAt =
          licenseType === "PERPETUAL"
            ? null
            : body.endsAt
              ? requireIsoDate(body.endsAt, "endsAt")
              : new Date(Date.now() + (licenseType === "MONTHLY" ? 30 : 365) * 86400 * 1000).toISOString();
        const sub = {
          id: randomUUID(),
          customerId: customer.id,
          licenseType,
          status: "ACTIVE" as const,
          startsAt,
          endsAt,
          renewalDate: endsAt,
          gracePeriodDays: body.gracePeriodDays !== undefined
            ? requireNonNegativeInt(body.gracePeriodDays, "gracePeriodDays", 90)
            : store.state.config.defaultGracePeriodDays,
          maintenanceExpiresAt: endsAt ?? new Date(Date.now() + 365 * 86400 * 1000).toISOString(),
          updateEntitled: true,
          paymentStatus: (["PAID", "PENDING", "OVERDUE"].includes(String(body.paymentStatus))
            ? String(body.paymentStatus)
            : "PENDING") as "PAID" | "PENDING" | "OVERDUE",
          notes: body.notes ? requireString(body.notes, "notes", 0, 500) : null,
          createdAt: new Date().toISOString(),
        };
        store.state.subscriptions.unshift(sub);
        store.audit(user.id, "SUBSCRIPTION_CREATED", "Subscription", sub.id, { customerId: customer.id, licenseType }, ip);
        await store.saveAsync();
        return sendJson(res, 201, sub);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/licenses/suspend") {
        const { user } = requireVendorPerm(req, "licenses:write");
        const body = await readJsonBody(req);
        const licenseId = requireString(body.licenseId, "licenseId", 3, 80);
        const suspend = body.suspend !== false;
        const lic = store.state.licenses.find((l) => l.licenseId === licenseId);
        if (!lic) return sendJson(res, 404, { error: "License not found" });
        if (lic.status === "REVOKED") return sendJson(res, 409, { error: "Revoked licenses cannot be reactivated" });
        lic.status = suspend ? "SUSPENDED" : "ACTIVE";
        store.audit(user.id, suspend ? "LICENSE_SUSPENDED" : "LICENSE_REACTIVATED", "License", licenseId, {}, ip);
        await store.saveAsync();
        return sendJson(res, 200, { ok: true, licenseId, status: lic.status });
      }
      if (method === "GET" && pathname === "/api/v1/vendor/activations") {
        requireVendorPerm(req, "activations:read");
        return sendJson(res, 200, { activations: store.state.activations, servers: store.state.servers });
      }
      if (method === "GET" && pathname === "/api/v1/vendor/billing") {
        requireVendorPerm(req, "billing:read");
        return sendJson(res, 200, { invoices: store.state.invoices, payments: store.state.payments });
      }
      if (method === "POST" && pathname === "/api/v1/vendor/billing/invoices") {
        const { user } = requireVendorPerm(req, "billing:write");
        const body = await readJsonBody(req);
        const customerId = requireString(body.customerId, "customerId", 3, 80);
        const customer = store.state.customers.find((c) => c.id === customerId || c.code === customerId);
        if (!customer) return sendJson(res, 404, { error: "Customer not found" });
        const amount = Number(body.amount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
          return sendJson(res, 400, { error: "amount must be a positive number" });
        }
        const vatRate = Number.isFinite(Number(body.vatRate)) ? Math.min(Math.max(Number(body.vatRate), 0), 1) : 0.15;
        const vatAmount = Math.round(amount * vatRate * 100) / 100;
        const totalAmount = Math.round((amount + vatAmount) * 100) / 100;
        const inv = {
          id: randomUUID(),
          invoiceNo: `INV-${Date.now().toString(36).toUpperCase()}`,
          customerId: customer.id,
          subscriptionId: typeof body.subscriptionId === "string" && body.subscriptionId ? body.subscriptionId : null,
          amount,
          vatAmount,
          totalAmount,
          currency: requireString(body.currency ?? "SAR", "currency", 3, 4).toUpperCase(),
          status: "ISSUED" as const,
          dueDate: body.dueDate ? requireIsoDate(body.dueDate, "dueDate") : new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
        };
        store.state.invoices.unshift(inv);
        store.audit(user.id, "INVOICE_ISSUED", "BillingInvoice", inv.id, { invoiceNo: inv.invoiceNo, totalAmount }, ip);
        await store.saveAsync();
        return sendJson(res, 201, inv);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/billing/payments") {
        const { user } = requireVendorPerm(req, "billing:write");
        const body = await readJsonBody(req);
        const invoiceId = requireString(body.invoiceId, "invoiceId", 3, 80);
        const inv = store.state.invoices.find((i) => i.id === invoiceId || i.invoiceNo === invoiceId);
        if (!inv) return sendJson(res, 404, { error: "Invoice not found" });
        const amount = body.amount !== undefined ? Number(body.amount) : inv.totalAmount;
        if (!Number.isFinite(amount) || amount <= 0) return sendJson(res, 400, { error: "amount must be positive" });
        const payment = {
          id: randomUUID(),
          invoiceId: inv.id,
          referenceNo: requireString(body.referenceNo ?? `PAY-${Date.now().toString(36).toUpperCase()}`, "referenceNo", 3, 80),
          method: requireString(body.method ?? "BANK_TRANSFER", "method", 2, 40).toUpperCase(),
          amount,
          paidAt: new Date().toISOString(),
        };
        store.state.payments.unshift(payment);
        const paidTotal = store.state.payments
          .filter((p) => p.invoiceId === inv.id)
          .reduce((sum, p) => sum + p.amount, 0);
        if (paidTotal >= inv.totalAmount) inv.status = "PAID";
        store.audit(user.id, "PAYMENT_RECORDED", "Payment", payment.id, { invoiceNo: inv.invoiceNo, amount }, ip);
        await store.saveAsync();
        return sendJson(res, 201, { payment, invoiceStatus: inv.status });
      }
      if (method === "GET" && pathname === "/api/v1/vendor/support") {
        requireVendorPerm(req, "support:read");
        return sendJson(res, 200, store.state.supportTickets);
      }
      if (method === "POST" && pathname === "/api/v1/vendor/support") {
        const { user } = requireVendorPerm(req, "support:write");
        const body = await readJsonBody(req);
        const customerId = requireString(body.customerId, "customerId", 3, 80);
        const priority = ["LOW", "NORMAL", "HIGH", "URGENT"].includes(String(body.priority).toUpperCase())
          ? (String(body.priority).toUpperCase() as "LOW" | "NORMAL" | "HIGH" | "URGENT")
          : "NORMAL";
        const ticket = {
          id: randomUUID(),
          ticketNo: `SUP-${Date.now().toString(36).toUpperCase()}`,
          customerId,
          category: requireString(body.category ?? "LICENSING", "category", 2, 40).toUpperCase(),
          subject: requireString(body.subject, "subject", 3, 200),
          priority,
          status: "OPEN" as const,
          createdAt: new Date().toISOString(),
        };
        store.state.supportTickets.unshift(ticket);
        store.audit(user.id, "SUPPORT_TICKET_CREATED", "SupportTicket", ticket.id, { ticketNo: ticket.ticketNo }, ip);
        await store.saveAsync();
        return sendJson(res, 201, ticket);
      }
      if (method === "GET" && pathname === "/api/v1/vendor/security") {
        requireVendorPerm(req, "security:read");
        return sendJson(res, 200, store.state.securityEvents);
      }
      if (method === "GET" && pathname === "/api/v1/vendor/audit") {
        requireVendorPerm(req, "audit:read");
        return sendJson(res, 200, store.state.auditLogs);
      }
      if (method === "GET" && pathname === "/api/v1/vendor/staff") {
        requireVendorPerm(req, "staff:manage");
        return sendJson(
          res,
          200,
          store.state.vendorUsers.map(({ passwordHash: _ph, totpSecret: _ts, ...safe }) => safe)
        );
      }
      if (method === "POST" && pathname === "/api/v1/vendor/staff") {
        const { user } = requireVendorPerm(req, "staff:manage");
        const body = await readJsonBody(req);
        const role = String(body.role ?? "") as VendorRoleName;
        if (!(role in VENDOR_ROLE_PERMISSIONS)) {
          return sendJson(res, 400, { error: "Invalid vendor role" });
        }
        const email = requireEmail(body.email);
        if (store.state.vendorUsers.some((u) => u.email.toLowerCase() === email)) {
          return sendJson(res, 409, { error: "Staff email already exists" });
        }
        const staffPassword = requireString(body.password, "password", 12, 128);
        const newStaff: StoredVendorUser = {
          id: randomUUID(),
          email,
          fullName: requireString(body.fullName, "fullName", 2, 120),
          role,
          passwordHash: hashPasswordScrypt(staffPassword),
          totpSecret: null,
          mfaEnabled: false,
          isActive: true,
          lastLoginAt: null,
          createdAt: new Date().toISOString(),
        };
        store.state.vendorUsers.push(newStaff);
        store.audit(user.id, "VENDOR_STAFF_CREATED", "VendorUser", newStaff.id, { email, role }, ip);
        await store.saveAsync();
        const { passwordHash: _ph, totpSecret: _ts, ...safe } = newStaff;
        return sendJson(res, 201, safe);
      }
      if (method === "GET" && pathname === "/api/v1/vendor/config") {
        requireVendorPerm(req, "security:read");
        return sendJson(res, 200, { ...store.state.config, roles: VENDOR_ROLE_PERMISSIONS });
      }
      if (method === "PATCH" && pathname === "/api/v1/vendor/config") {
        const { user } = requireVendorPerm(req, "config:manage");
        const body = await readJsonBody(req);
        if (typeof body.dualApprovalEnabled === "boolean") {
          store.state.config.dualApprovalEnabled = body.dualApprovalEnabled;
        }
        if (typeof body.mfaRequiredForHighRisk === "boolean") {
          store.state.config.mfaRequiredForHighRisk = body.mfaRequiredForHighRisk;
        }
        if (body.defaultGracePeriodDays !== undefined) {
          store.state.config.defaultGracePeriodDays = requireNonNegativeInt(
            body.defaultGracePeriodDays,
            "defaultGracePeriodDays",
            90
          );
        }
        store.audit(user.id, "VENDOR_CONFIG_UPDATED", "System", "vendor-config", {
          dualApprovalEnabled: store.state.config.dualApprovalEnabled,
          mfaRequiredForHighRisk: store.state.config.mfaRequiredForHighRisk,
          defaultGracePeriodDays: store.state.config.defaultGracePeriodDays,
        }, ip);
        await store.saveAsync();
        return sendJson(res, 200, { ...store.state.config, roles: VENDOR_ROLE_PERMISSIONS });
      }

      return sendJson(res, 404, { error: "Endpoint not found" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "INTERNAL_ERROR";
      if (msg === "UNAUTHORIZED") return sendJson(res, 401, { error: "Authentication required" });
      if (msg === "FORBIDDEN") return sendJson(res, 403, { error: "Insufficient vendor permissions" });
      if (msg === "MFA_REQUIRED") return sendJson(res, 403, { error: "Step-up MFA verification required for this operation" });
      if (msg === "PAYLOAD_TOO_LARGE") return sendJson(res, 413, { error: "Payload too large" });
      if (msg.includes("must be") || msg.includes("Invalid") || msg.includes("Unknown") || msg.includes("At least one")) {
        return sendJson(res, 400, { error: msg });
      }
      console.error("[licensing-api error]", msg);
      return sendJson(res, 500, { error: "Internal platform error" });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.LICENSING_API_PORT || 4200);
  const usePg = Boolean(process.env.VENDOR_DATABASE_URL?.trim());
  const store: AnyPlatformStore = usePg ? new PgPlatformStore() : new PlatformStore();
  if (store instanceof PgPlatformStore) {
    const info = await store.init({ autoMigrate: true });
    console.log(
      `[ERPsys Licensing API] PostgreSQL store initialized (migratedFromJson=${info.migratedFromJson}, fresh=${info.bootstrappedFresh})`
    );
  } else {
    console.warn("[ERPsys Licensing API] VENDOR_DATABASE_URL not set — using local JSON store (dev/test only).");
  }
  const server = createLicensingApiServer(store);
  server.listen(port, process.env.LICENSING_API_HOST || "127.0.0.1", () => {
    console.log(`[ERPsys Licensing API] Listening on http://127.0.0.1:${port}`);
  });
}
