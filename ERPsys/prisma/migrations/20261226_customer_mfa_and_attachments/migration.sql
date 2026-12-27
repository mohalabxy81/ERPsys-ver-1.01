-- Additive Non-Destructive Migration: Customer MFA & Binary Document Attachments
-- Zero tables dropped. Zero existing customer records modified or destroyed.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "mfaSecretEnc" JSONB,
  ADD COLUMN IF NOT EXISTS "mfaRecoveryCodesJson" JSONB,
  ADD COLUMN IF NOT EXISTS "mfaLastVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "mfaLastUsedStep" INTEGER;

CREATE TABLE IF NOT EXISTS "DocumentAttachment" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenantId"    UUID NOT NULL REFERENCES "Tenant"("id"),
  "documentId"  UUID NOT NULL REFERENCES "Document"("id") ON DELETE CASCADE,
  "version"     INTEGER NOT NULL DEFAULT 1,
  "filename"    TEXT NOT NULL,
  "mimeType"    TEXT NOT NULL,
  "extension"   TEXT NOT NULL,
  "sizeBytes"   INTEGER NOT NULL,
  "sha256"      TEXT NOT NULL,
  "storageKey"  TEXT NOT NULL,
  "scanStatus"  TEXT NOT NULL DEFAULT 'SKIPPED_SCANNER_UNAVAILABLE',
  "uploadedBy"  TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("documentId", "version")
);

CREATE INDEX IF NOT EXISTS "DocumentAttachment_tenantId_documentId_idx"
  ON "DocumentAttachment"("tenantId", "documentId");

ALTER TABLE "DocumentAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentAttachment" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON "DocumentAttachment";
CREATE POLICY tenant_isolation_policy ON "DocumentAttachment"
  USING ("tenantId"::text = current_setting('app.current_tenant_id', true))
  WITH CHECK ("tenantId"::text = current_setting('app.current_tenant_id', true));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "DocumentAttachment" TO erpsys_app;
  END IF;
END $$;
