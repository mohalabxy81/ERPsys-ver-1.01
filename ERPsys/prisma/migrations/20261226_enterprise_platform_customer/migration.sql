-- Additive Non-Destructive Migration: Customer-Side Enterprise Platform State
-- Creates ONLY customer-scoped tables. Zero vendor tables. Zero data dropped or altered.

CREATE TABLE IF NOT EXISTS "CustomerLicenseState" (
  "id"                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"                    UUID NOT NULL UNIQUE REFERENCES "Tenant"("id"),
  "installationId"              TEXT NOT NULL,
  "serverFingerprintHash"       TEXT,
  "licenseId"                   TEXT,
  "licenseType"                 TEXT,
  "deploymentType"              TEXT NOT NULL DEFAULT 'SELF_HOSTED',
  "status"                      TEXT NOT NULL DEFAULT 'UNLICENSED',
  "expiresAt"                   TIMESTAMP(3),
  "maintenanceExpiresAt"        TIMESTAMP(3),
  "gracePeriodDays"             INTEGER NOT NULL DEFAULT 7,
  "signedEnvelopeJson"          JSONB,
  "revokedLicenseIdsJson"       JSONB,
  "supersededActivationIdsJson" JSONB,
  "lastClockWatermarkAt"        TIMESTAMP(3),
  "lastSyncedAt"                TIMESTAMP(3),
  "updatedAt"                   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt"                   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "CustomerBackupRecord" (
  "id"                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"           UUID NOT NULL REFERENCES "Tenant"("id"),
  "backupType"         TEXT NOT NULL DEFAULT 'WEEKLY',
  "storageKey"         TEXT NOT NULL,
  "plaintextSha256"    TEXT NOT NULL,
  "ciphertextSha256"   TEXT NOT NULL,
  "sizeBytes"          INTEGER NOT NULL,
  "encryptionAlg"      TEXT NOT NULL DEFAULT 'AES-256-GCM',
  "kmsKeyId"           TEXT NOT NULL,
  "verificationStatus" TEXT NOT NULL DEFAULT 'VERIFIED',
  "isActiveRecovery"   BOOLEAN NOT NULL DEFAULT false,
  "recordCountsJson"   JSONB,
  "verifiedAt"         TIMESTAMP(3),
  "createdBy"          TEXT NOT NULL DEFAULT 'system',
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "CustomerBackupRecord_tenantId_backupType_idx" ON "CustomerBackupRecord"("tenantId", "backupType");
CREATE INDEX IF NOT EXISTS "CustomerBackupRecord_tenantId_isActiveRecovery_idx" ON "CustomerBackupRecord"("tenantId", "isActiveRecovery");

CREATE TABLE IF NOT EXISTS "CustomerUpdateRequest" (
  "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"          UUID NOT NULL REFERENCES "Tenant"("id"),
  "version"           TEXT NOT NULL,
  "channel"           TEXT NOT NULL DEFAULT 'STABLE',
  "packageSha256"     TEXT NOT NULL,
  "signatureVerified" BOOLEAN NOT NULL DEFAULT false,
  "manifestJson"      JSONB NOT NULL,
  "releaseNotesAr"    TEXT,
  "releaseNotesEn"    TEXT,
  "status"            TEXT NOT NULL DEFAULT 'AVAILABLE',
  "preUpdateBackupId" UUID,
  "approvedBy"        TEXT,
  "approvedAt"        TIMESTAMP(3),
  "appliedAt"         TIMESTAMP(3),
  "errorSummary"      TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("tenantId", "version")
);
CREATE INDEX IF NOT EXISTS "CustomerUpdateRequest_tenantId_status_idx" ON "CustomerUpdateRequest"("tenantId", "status");

CREATE TABLE IF NOT EXISTS "CustomerMigrationRequest" (
  "id"                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"                  UUID NOT NULL REFERENCES "Tenant"("id"),
  "trackingNo"                TEXT NOT NULL,
  "direction"                 TEXT NOT NULL,
  "destinationDesc"           TEXT NOT NULL,
  "dataExportAuthorized"      BOOLEAN NOT NULL DEFAULT true,
  "licenseTransferAuthorized" BOOLEAN NOT NULL DEFAULT false,
  "status"                    TEXT NOT NULL DEFAULT 'PENDING',
  "notes"                     TEXT,
  "requestedBy"               TEXT NOT NULL,
  "createdAt"                 TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"                 TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("tenantId", "trackingNo")
);
CREATE INDEX IF NOT EXISTS "CustomerMigrationRequest_tenantId_idx" ON "CustomerMigrationRequest"("tenantId");

CREATE TABLE IF NOT EXISTS "CustomerRecoveryRequest" (
  "id"                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"           UUID NOT NULL REFERENCES "Tenant"("id"),
  "trackingNo"         TEXT NOT NULL,
  "licenseId"          TEXT NOT NULL,
  "scenario"           TEXT NOT NULL,
  "newInstallationId"  TEXT NOT NULL,
  "newFingerprintHash" TEXT NOT NULL,
  "reason"             TEXT NOT NULL,
  "status"             TEXT NOT NULL DEFAULT 'PENDING',
  "vendorResponseJson" JSONB,
  "requestedBy"        TEXT NOT NULL,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("tenantId", "trackingNo")
);
CREATE INDEX IF NOT EXISTS "CustomerRecoveryRequest_tenantId_idx" ON "CustomerRecoveryRequest"("tenantId");

CREATE TABLE IF NOT EXISTS "CustomerSupportTicket" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"    UUID NOT NULL REFERENCES "Tenant"("id"),
  "ticketNo"    TEXT NOT NULL,
  "category"    TEXT NOT NULL DEFAULT 'GENERAL',
  "subject"     TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "priority"    TEXT NOT NULL DEFAULT 'NORMAL',
  "status"      TEXT NOT NULL DEFAULT 'OPEN',
  "createdBy"   TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("tenantId", "ticketNo")
);
CREATE INDEX IF NOT EXISTS "CustomerSupportTicket_tenantId_status_idx" ON "CustomerSupportTicket"("tenantId", "status");

DO $$
DECLARE
  tbl TEXT;
  new_tables TEXT[] := ARRAY[
    'CustomerLicenseState',
    'CustomerBackupRecord',
    'CustomerUpdateRequest',
    'CustomerMigrationRequest',
    'CustomerRecoveryRequest',
    'CustomerSupportTicket'
  ];
BEGIN
  FOREACH tbl IN ARRAY new_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING ("tenantId"::text = current_setting(''app.current_tenant_id'', true)) WITH CHECK ("tenantId"::text = current_setting(''app.current_tenant_id'', true));',
      tbl
    );
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO erpsys_app;', tbl);
    END IF;
  END LOOP;
END $$;
