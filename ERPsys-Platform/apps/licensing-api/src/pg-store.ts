/**
 * Production PostgreSQL Persistence Layer for ERPsys-Platform (`erpsys_platform_db`).
 *
 * - Strictly separate database from Customer ERP (`VENDOR_DATABASE_URL`).
 * - ACID transactional writes serialized with PostgreSQL advisory transaction lock.
 * - Safe idempotent migration from legacy `data/platform-store.json` (preserves JSON file untouched).
 * - Syncs ALL normalized relational tables (`VendorRole`, `VendorPermission`, `VendorRolePermission`,
 *   `VendorUser`, `CustomerAccount`, `Subscription`, `License`, `ServerRegistration`,
 *   `LicenseActivation`, `LicenseRecoveryRequest`, `MigrationRequest`, `SoftwareRelease`,
 *   `BackupPolicy`, `BillingInvoice`, `PaymentRecord`, `VendorSupportTicket`, `SecurityEvent`,
 *   `PlatformAuditLog`) alongside atomic `PlatformConfigKV` state snapshot.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import pg from "pg";
import {
  VENDOR_ROLE_PERMISSIONS,
  type VendorRoleName,
} from "../../../packages/shared-contracts/src/index.ts";
import {
  loadOrGenerateSigningKeys,
  PlatformStore,
  type PlatformStoreState,
  type SigningKeyBundle,
  type StoredAuditEntry,
  type StoredSecurityEvent,
} from "./store.ts";

const { Pool } = pg;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toDeterministicUuid(input: string): string {
  if (UUID_RE.test(input)) return input.toLowerCase();
  const h = createHash("sha256").update(`erpsys-platform:${input}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const STATE_KEY = "platform_state_v1";
const ADVISORY_LOCK_ID = 90210420;

export class PgPlatformStore {
  public state: PlatformStoreState;
  public readonly keys: SigningKeyBundle;
  private readonly pool: pg.Pool;
  private readonly legacyJsonPath: string;
  private readonly keysDir: string;
  private readonly migrationSqlPath: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(options?: {
    databaseUrl?: string;
    keysDir?: string;
    legacyDataDir?: string;
    maxPoolSize?: number;
  }) {
    const connectionString = options?.databaseUrl ?? process.env.VENDOR_DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error("VENDOR_DATABASE_URL is required for PgPlatformStore.");
    }
    this.pool = new Pool({
      connectionString,
      max: options?.maxPoolSize ?? Number(process.env.VENDOR_DB_POOL_MAX || 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    const keysDir = options?.keysDir ?? path.resolve("keys");
    this.keysDir = keysDir;
    this.keys = loadOrGenerateSigningKeys(keysDir);
    const dataDir = options?.legacyDataDir ?? path.resolve("data");
    this.legacyJsonPath = path.join(dataDir, "platform-store.json");
    this.migrationSqlPath = path.resolve(
      "prisma/migrations/20261226_init_vendor_platform/migration.sql"
    );
    // Initial empty placeholder until init() loads DB state
    this.state = {
      config: {
        dualApprovalEnabled: true,
        defaultGracePeriodDays: 7,
        productId: "ERPSYS-CONSTRUCTION",
        mfaRequiredForHighRisk: true,
        backupPolicy: {
          dailyEnabled: true,
          weeklyRecoveryRetainCount: 1,
          mandatoryPreUpdateBackup: true,
          encryptionAlgorithm: "AES-256-GCM",
        },
      },
      vendorUsers: [],
      customers: [],
      subscriptions: [],
      licenses: [],
      servers: [],
      activations: [],
      recoveryRequests: [],
      migrationRequests: [],
      releases: [],
      invoices: [],
      payments: [],
      supportTickets: [],
      securityEvents: [],
      auditLogs: [],
    };
  }

  public async init(options?: { autoMigrate?: boolean; seedState?: PlatformStoreState }): Promise<{
    migratedFromJson: boolean;
    bootstrappedFresh: boolean;
  }> {
    if (options?.autoMigrate !== false) {
      const migFiles = [
        this.migrationSqlPath,
        path.resolve("prisma/migrations/20261227_perf_fk_indexes/migration.sql"),
      ];
      for (const f of migFiles) {
        if (fs.existsSync(f)) {
          await this.pool.query(fs.readFileSync(f, "utf8"));
        }
      }
    }

    const existing = await this.pool.query<{ valueJson: PlatformStoreState }>(
      `SELECT "valueJson" FROM "PlatformConfigKV" WHERE "key" = $1`,
      [STATE_KEY]
    );

    if (existing.rows.length > 0 && existing.rows[0].valueJson) {
      this.state = existing.rows[0].valueJson;
      return { migratedFromJson: false, bootstrappedFresh: false };
    }

    // Safe non-destructive migration from legacy JSON file if present
    if (options?.seedState) {
      this.state = options.seedState;
      await this.saveAsync();
      return { migratedFromJson: false, bootstrappedFresh: true };
    }

    if (fs.existsSync(this.legacyJsonPath)) {
      const raw = JSON.parse(fs.readFileSync(this.legacyJsonPath, "utf8")) as PlatformStoreState;
      this.state = raw;
      await this.saveAsync();
      return { migratedFromJson: true, bootstrappedFresh: false };
    }

    // Fresh bootstrap using PlatformStore's bootstrap generator (without touching disk JSON)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-pg-boot-"));
    try {
      const boot = new PlatformStore({
        dataDir: tmpDir,
        keysDir: this.keysDir,
      });
      this.state = boot.state;
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    await this.saveAsync();
    return { migratedFromJson: false, bootstrappedFresh: true };
  }

  public async reloadAsync(): Promise<void> {
    const res = await this.pool.query<{ valueJson: PlatformStoreState }>(
      `SELECT "valueJson" FROM "PlatformConfigKV" WHERE "key" = $1`,
      [STATE_KEY]
    );
    if (res.rows.length > 0 && res.rows[0].valueJson) {
      this.state = res.rows[0].valueJson;
    }
  }

  public save(): void {
    // Queue async commit when invoked via legacy synchronous call site
    this.writeChain = this.writeChain
      .then(() => this.persistTransactional())
      .catch((err) => {
        console.error("[PgPlatformStore save error]", err instanceof Error ? err.message : err);
      });
  }

  public async saveAsync(): Promise<void> {
    const run = this.writeChain.then(() => this.persistTransactional());
    this.writeChain = run.catch(() => {});
    await run;
  }

  private async persistTransactional(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [ADVISORY_LOCK_ID]);

      // 1. Atomic state snapshot
      await client.query(
        `INSERT INTO "PlatformConfigKV" ("key", "valueJson", "updatedAt")
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT ("key") DO UPDATE SET "valueJson" = EXCLUDED."valueJson", "updatedAt" = NOW()`,
        [STATE_KEY, JSON.stringify(this.state)]
      );

      // 2. BackupPolicy singleton
      await client.query(
        `INSERT INTO "BackupPolicy" ("scope", "dailyEnabled", "weeklyRecoveryRetainCount", "mandatoryPreUpdateBackup", "encryptionAlgorithm", "updatedAt")
         VALUES ('DEFAULT', $1, $2, $3, $4, NOW())
         ON CONFLICT ("scope") DO UPDATE SET
           "dailyEnabled" = EXCLUDED."dailyEnabled",
           "weeklyRecoveryRetainCount" = EXCLUDED."weeklyRecoveryRetainCount",
           "mandatoryPreUpdateBackup" = EXCLUDED."mandatoryPreUpdateBackup",
           "encryptionAlgorithm" = EXCLUDED."encryptionAlgorithm",
           "updatedAt" = NOW()`,
        [
          this.state.config.backupPolicy.dailyEnabled,
          this.state.config.backupPolicy.weeklyRecoveryRetainCount,
          this.state.config.backupPolicy.mandatoryPreUpdateBackup,
          this.state.config.backupPolicy.encryptionAlgorithm,
        ]
      );

      // 3. Roles & Permissions
      const roleIdByName = new Map<string, string>();
      for (const [roleName, perms] of Object.entries(VENDOR_ROLE_PERMISSIONS) as Array<
        [VendorRoleName, readonly string[]]
      >) {
        const rid = toDeterministicUuid(`role:${roleName}`);
        roleIdByName.set(roleName, rid);
        await client.query(
          `INSERT INTO "VendorRole" ("id", "name", "description")
           VALUES ($1, $2, $3)
           ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description"`,
          [rid, roleName, `Vendor role ${roleName}`]
        );
        const roleRow = await client.query<{ id: string }>(
          `SELECT "id" FROM "VendorRole" WHERE "name" = $1`,
          [roleName]
        );
        const actualRoleId = roleRow.rows[0].id;
        roleIdByName.set(roleName, actualRoleId);

        for (const code of perms) {
          const pid = toDeterministicUuid(`perm:${code}`);
          await client.query(
            `INSERT INTO "VendorPermission" ("id", "code") VALUES ($1, $2) ON CONFLICT ("code") DO NOTHING`,
            [pid, code]
          );
          const pRow = await client.query<{ id: string }>(
            `SELECT "id" FROM "VendorPermission" WHERE "code" = $1`,
            [code]
          );
          await client.query(
            `INSERT INTO "VendorRolePermission" ("roleId", "permissionId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [actualRoleId, pRow.rows[0].id]
          );
        }
      }

      // 4. Vendor Users
      for (const u of this.state.vendorUsers) {
        const roleId = roleIdByName.get(u.role) ?? toDeterministicUuid(`role:${u.role}`);
        await client.query(
          `INSERT INTO "VendorUser" ("id", "roleId", "email", "fullName", "passwordHash", "totpSecretEnc", "mfaEnabled", "isActive", "lastLoginAt", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
           ON CONFLICT ("id") DO UPDATE SET
             "roleId" = EXCLUDED."roleId",
             "fullName" = EXCLUDED."fullName",
             "passwordHash" = EXCLUDED."passwordHash",
             "totpSecretEnc" = EXCLUDED."totpSecretEnc",
             "mfaEnabled" = EXCLUDED."mfaEnabled",
             "isActive" = EXCLUDED."isActive",
             "lastLoginAt" = EXCLUDED."lastLoginAt",
             "updatedAt" = NOW()`,
          [
            toDeterministicUuid(u.id),
            roleId,
            u.email.toLowerCase(),
            u.fullName,
            u.passwordHash,
            u.totpSecret,
            u.mfaEnabled,
            u.isActive,
            u.lastLoginAt,
            u.createdAt,
          ]
        );
      }

      // 5. Customers
      for (const c of this.state.customers) {
        await client.query(
          `INSERT INTO "CustomerAccount" ("id", "code", "companyName", "contactName", "contactEmail", "countryCode", "status", "deploymentType", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
           ON CONFLICT ("id") DO UPDATE SET
             "companyName" = EXCLUDED."companyName",
             "contactName" = EXCLUDED."contactName",
             "contactEmail" = EXCLUDED."contactEmail",
             "status" = EXCLUDED."status",
             "deploymentType" = EXCLUDED."deploymentType",
             "updatedAt" = NOW()`,
          [
            toDeterministicUuid(c.id),
            c.code,
            c.companyName,
            c.contactName,
            c.contactEmail,
            c.countryCode,
            c.status,
            c.deploymentType,
            c.createdAt,
          ]
        );
      }

      // 6. Subscriptions
      for (const s of this.state.subscriptions) {
        await client.query(
          `INSERT INTO "Subscription" ("id", "customerId", "licenseType", "status", "startsAt", "endsAt", "renewalDate", "gracePeriodDays", "maintenanceExpiresAt", "updateEntitled", "paymentStatus", "customAgreementNotes", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
           ON CONFLICT ("id") DO UPDATE SET
             "status" = EXCLUDED."status",
             "endsAt" = EXCLUDED."endsAt",
             "renewalDate" = EXCLUDED."renewalDate",
             "paymentStatus" = EXCLUDED."paymentStatus",
             "updateEntitled" = EXCLUDED."updateEntitled",
             "updatedAt" = NOW()`,
          [
            toDeterministicUuid(s.id),
            toDeterministicUuid(s.customerId),
            s.licenseType,
            s.status,
            s.startsAt,
            s.endsAt,
            s.renewalDate,
            s.gracePeriodDays,
            s.maintenanceExpiresAt,
            s.updateEntitled,
            s.paymentStatus,
            s.notes,
            s.createdAt,
          ]
        );
      }

      // 7. Licenses
      for (const l of this.state.licenses) {
        await client.query(
          `INSERT INTO "License" ("id", "licenseKeyId", "customerId", "subscriptionId", "productId", "licenseType", "deploymentType", "status", "startsAt", "expiresAt", "maintenanceExpiresAt", "gracePeriodDays", "featuresJson", "maxUsers", "maxInstallations", "licenseVersion", "signedEnvelopeJson", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, $17::jsonb, $18, NOW())
           ON CONFLICT ("licenseKeyId") DO UPDATE SET
             "status" = EXCLUDED."status",
             "expiresAt" = EXCLUDED."expiresAt",
             "licenseVersion" = EXCLUDED."licenseVersion",
             "signedEnvelopeJson" = EXCLUDED."signedEnvelopeJson",
             "updatedAt" = NOW()`,
          [
            toDeterministicUuid(`lic:${l.licenseId}`),
            l.licenseId,
            toDeterministicUuid(l.customerId),
            l.subscriptionId ? toDeterministicUuid(l.subscriptionId) : null,
            l.productId,
            l.licenseType,
            l.deploymentType,
            l.status,
            l.startsAt,
            l.expiresAt,
            l.maintenanceExpiresAt,
            l.gracePeriodDays,
            JSON.stringify(l.features),
            l.maxUsers,
            l.maxInstallations,
            l.licenseVersion,
            JSON.stringify(l.signedEnvelope),
            l.createdAt,
          ]
        );
      }

      // 8. Servers
      for (const srv of this.state.servers) {
        await client.query(
          `INSERT INTO "ServerRegistration" ("id", "customerId", "installationId", "label", "serverFingerprintHash", "appVersion", "lastSeenAt", "status")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT ("installationId") DO UPDATE SET
             "appVersion" = EXCLUDED."appVersion",
             "lastSeenAt" = EXCLUDED."lastSeenAt",
             "status" = EXCLUDED."status"`,
          [
            toDeterministicUuid(srv.id),
            toDeterministicUuid(srv.customerId),
            srv.installationId,
            srv.label,
            srv.serverFingerprintHash,
            srv.appVersion,
            srv.lastSeenAt,
            srv.status,
          ]
        );
      }

      // 9. Activations
      for (const a of this.state.activations) {
        await client.query(
          `INSERT INTO "LicenseActivation" ("id", "licenseId", "installationId", "activationNonce", "status", "supersededById", "activatedAt", "supersededAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT ("id") DO UPDATE SET
             "status" = EXCLUDED."status",
             "supersededById" = EXCLUDED."supersededById",
             "supersededAt" = EXCLUDED."supersededAt"`,
          [
            toDeterministicUuid(a.id),
            toDeterministicUuid(`lic:${a.licenseId}`),
            a.installationId,
            a.nonce,
            a.status,
            a.supersededById ? toDeterministicUuid(a.supersededById) : null,
            a.activatedAt,
            a.supersededAt,
          ]
        );
      }

      // 10. Recovery Requests
      for (const r of this.state.recoveryRequests) {
        await client.query(
          `INSERT INTO "LicenseRecoveryRequest" ("id", "trackingNo", "customerId", "licenseId", "scenario", "newInstallationId", "newFingerprintHash", "reason", "riskLevel", "dualApprovalRequired", "status", "firstApprovedBy", "secondApprovedBy", "decisionNote", "createdAt", "decidedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT ("id") DO UPDATE SET
             "status" = EXCLUDED."status",
             "firstApprovedBy" = EXCLUDED."firstApprovedBy",
             "secondApprovedBy" = EXCLUDED."secondApprovedBy",
             "decisionNote" = EXCLUDED."decisionNote",
             "decidedAt" = EXCLUDED."decidedAt"`,
          [
            toDeterministicUuid(r.id),
            r.trackingNo,
            toDeterministicUuid(r.customerId),
            toDeterministicUuid(`lic:${r.licenseId}`),
            r.scenario,
            r.newInstallationId,
            r.newFingerprintHash,
            r.reason,
            r.riskLevel,
            r.dualApprovalRequired,
            r.status,
            r.firstApprovedBy,
            r.secondApprovedBy,
            r.decisionNote,
            r.createdAt,
            r.decidedAt ?? null,
          ]
        );
      }

      // 11. Migration Requests
      for (const m of this.state.migrationRequests) {
        await client.query(
          `INSERT INTO "MigrationRequest" ("id", "trackingNo", "customerId", "direction", "destinationDesc", "dataExportAuthorized", "licenseTransferAuthorized", "status", "notes", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
           ON CONFLICT ("id") DO UPDATE SET
             "dataExportAuthorized" = EXCLUDED."dataExportAuthorized",
             "licenseTransferAuthorized" = EXCLUDED."licenseTransferAuthorized",
             "status" = EXCLUDED."status",
             "notes" = EXCLUDED."notes",
             "updatedAt" = NOW()`,
          [
            toDeterministicUuid(m.id),
            m.trackingNo,
            toDeterministicUuid(m.customerId),
            m.direction,
            m.destinationDesc,
            m.dataExportAuthorized,
            m.licenseTransferAuthorized,
            m.status,
            m.notes ?? null,
            m.createdAt,
          ]
        );
      }

      // 12. Software Releases
      for (const rel of this.state.releases) {
        await client.query(
          `INSERT INTO "SoftwareRelease" ("id", "productId", "version", "channel", "minCompatibleVersion", "requiresDbMigration", "expectedDowntimeMin", "releaseNotesAr", "releaseNotesEn", "signedManifestJson", "publishedBy", "publishedAt")
           VALUES ($1, 'ERPSYS-CONSTRUCTION', $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
           ON CONFLICT ("version") DO UPDATE SET
             "signedManifestJson" = EXCLUDED."signedManifestJson",
             "releaseNotesAr" = EXCLUDED."releaseNotesAr",
             "releaseNotesEn" = EXCLUDED."releaseNotesEn"`,
          [
            toDeterministicUuid(rel.id),
            rel.version,
            rel.channel,
            rel.minCompatibleVersion,
            rel.requiresDbMigration,
            rel.expectedDowntimeMinutes,
            rel.releaseNotesAr,
            rel.releaseNotesEn,
            JSON.stringify(rel.signedManifest),
            rel.publishedBy,
            rel.publishedAt,
          ]
        );
      }

      // 13. Billing Invoices & Payments
      for (const inv of this.state.invoices) {
        await client.query(
          `INSERT INTO "BillingInvoice" ("id", "invoiceNo", "customerId", "subscriptionId", "amount", "vatAmount", "totalAmount", "currency", "status", "dueDate", "createdAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT ("id") DO UPDATE SET "status" = EXCLUDED."status"`,
          [
            toDeterministicUuid(inv.id),
            inv.invoiceNo,
            toDeterministicUuid(inv.customerId),
            inv.subscriptionId ? toDeterministicUuid(inv.subscriptionId) : null,
            inv.amount,
            inv.vatAmount,
            inv.totalAmount,
            inv.currency,
            inv.status,
            inv.dueDate,
            inv.createdAt,
          ]
        );
      }
      for (const pay of this.state.payments) {
        await client.query(
          `INSERT INTO "PaymentRecord" ("id", "invoiceId", "referenceNo", "method", "amount", "paidAt")
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT ("id") DO NOTHING`,
          [
            toDeterministicUuid(pay.id),
            toDeterministicUuid(pay.invoiceId),
            pay.referenceNo,
            pay.method,
            pay.amount,
            pay.paidAt,
          ]
        );
      }

      // 14. Support Tickets
      for (const t of this.state.supportTickets) {
        await client.query(
          `INSERT INTO "VendorSupportTicket" ("id", "ticketNo", "customerId", "category", "subject", "priority", "status", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
           ON CONFLICT ("id") DO UPDATE SET "status" = EXCLUDED."status", "updatedAt" = NOW()`,
          [
            toDeterministicUuid(t.id),
            t.ticketNo,
            toDeterministicUuid(t.customerId),
            t.category,
            t.subject,
            t.priority,
            t.status,
            t.createdAt,
          ]
        );
      }

      // 15. Recent Security Events & Audit Logs (append-only via ON CONFLICT DO NOTHING)
      for (const ev of this.state.securityEvents.slice(0, 100)) {
        await client.query(
          `INSERT INTO "SecurityEvent" ("id", "severity", "eventType", "actorId", "targetId", "summary", "ipAddress", "createdAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT ("id") DO NOTHING`,
          [
            toDeterministicUuid(ev.id),
            ev.severity,
            ev.eventType,
            ev.actorId,
            ev.targetId,
            ev.summary,
            ev.ipAddress,
            ev.createdAt,
          ]
        );
      }
      for (const log of this.state.auditLogs.slice(0, 100)) {
        const knownUser =
          log.vendorUserId && this.state.vendorUsers.some((u) => u.id === log.vendorUserId)
            ? toDeterministicUuid(log.vendorUserId)
            : null;
        await client.query(
          `INSERT INTO "PlatformAuditLog" ("id", "vendorUserId", "action", "entity", "entityId", "metadataJson", "ipAddress", "createdAt")
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
           ON CONFLICT ("id") DO NOTHING`,
          [
            toDeterministicUuid(log.id),
            knownUser,
            log.action,
            log.entity,
            log.entityId,
            JSON.stringify(log.metadata ?? {}),
            log.ipAddress,
            log.createdAt,
          ]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  public audit(
    vendorUserId: string | null,
    action: string,
    entity: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
    ipAddress: string | null = null
  ): void {
    const entry: StoredAuditEntry = {
      id: toDeterministicUuid(`audit:${Date.now()}:${Math.random()}`),
      vendorUserId,
      action,
      entity,
      entityId,
      metadata,
      ipAddress,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(entry);
    if (this.state.auditLogs.length > 5000) this.state.auditLogs.length = 5000;
  }

  public securityEvent(
    severity: StoredSecurityEvent["severity"],
    eventType: string,
    summary: string,
    actorId: string | null = null,
    targetId: string | null = null,
    ipAddress: string | null = null
  ): void {
    const ev: StoredSecurityEvent = {
      id: toDeterministicUuid(`sec:${Date.now()}:${Math.random()}`),
      severity,
      eventType,
      actorId,
      targetId,
      summary,
      ipAddress,
      createdAt: new Date().toISOString(),
    };
    this.state.securityEvents.unshift(ev);
    if (this.state.securityEvents.length > 2000) this.state.securityEvents.length = 2000;
  }

  public async checkHealth(): Promise<{ storageBackend: "postgresql"; healthy: boolean }> {
    try {
      await this.pool.query("SELECT 1");
      return { storageBackend: "postgresql", healthy: true };
    } catch {
      return { storageBackend: "postgresql", healthy: false };
    }
  }

  public async close(): Promise<void> {
    await this.writeChain.catch(() => {});
    await this.pool.end();
  }
}
