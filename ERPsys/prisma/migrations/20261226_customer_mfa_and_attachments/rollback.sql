-- Rollback for 20261226_customer_mfa_and_attachments (use ONLY after backing up attachments!)
DROP POLICY IF EXISTS tenant_isolation_policy ON "DocumentAttachment";
DROP TABLE IF EXISTS "DocumentAttachment";

ALTER TABLE "User"
  DROP COLUMN IF EXISTS "mfaLastUsedStep",
  DROP COLUMN IF EXISTS "mfaLastVerifiedAt",
  DROP COLUMN IF EXISTS "mfaRecoveryCodesJson",
  DROP COLUMN IF EXISTS "mfaSecretEnc",
  DROP COLUMN IF EXISTS "mfaEnabled";
