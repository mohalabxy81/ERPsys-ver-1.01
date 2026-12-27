-- ERPsys Vendor Platform PostgreSQL Schema (erpsys_platform_db)
-- STRICTLY SEPARATE from Customer ERP databases.
-- Contains ZERO customer project records, financial records, documents, or plaintext backup keys.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS "VendorRole" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL UNIQUE,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "VendorPermission" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS "VendorRolePermission" (
  "roleId" UUID NOT NULL REFERENCES "VendorRole"("id") ON DELETE CASCADE,
  "permissionId" UUID NOT NULL REFERENCES "VendorPermission"("id") ON DELETE CASCADE,
  PRIMARY KEY ("roleId", "permissionId")
);

CREATE TABLE IF NOT EXISTS "VendorUser" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "roleId" UUID NOT NULL REFERENCES "VendorRole"("id"),
  "email" TEXT NOT NULL UNIQUE,
  "fullName" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "totpSecretEnc" TEXT,
  "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastLoginAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "CustomerAccount" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL UNIQUE,
  "companyName" TEXT NOT NULL,
  "contactName" TEXT NOT NULL,
  "contactEmail" TEXT NOT NULL,
  "countryCode" TEXT NOT NULL DEFAULT 'SA',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "deploymentType" TEXT NOT NULL DEFAULT 'SELF_HOSTED',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "CommercialPlan" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "licenseType" TEXT NOT NULL,
  "deploymentType" TEXT NOT NULL,
  "maxUsers" INTEGER NOT NULL,
  "maxInstallations" INTEGER NOT NULL DEFAULT 1,
  "gracePeriodDays" INTEGER NOT NULL DEFAULT 7,
  "featuresJson" JSONB NOT NULL,
  "priceAmount" DECIMAL(18,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'SAR',
  "isActive" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "Subscription" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "planId" UUID REFERENCES "CommercialPlan"("id"),
  "licenseType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3),
  "renewalDate" TIMESTAMP(3),
  "gracePeriodDays" INTEGER NOT NULL DEFAULT 7,
  "maintenanceExpiresAt" TIMESTAMP(3),
  "updateEntitled" BOOLEAN NOT NULL DEFAULT true,
  "paymentStatus" TEXT NOT NULL DEFAULT 'PAID',
  "customAgreementNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "License" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "licenseKeyId" TEXT NOT NULL UNIQUE,
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "subscriptionId" UUID REFERENCES "Subscription"("id"),
  "productId" TEXT NOT NULL DEFAULT 'ERPSYS-CONSTRUCTION',
  "licenseType" TEXT NOT NULL,
  "deploymentType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "maintenanceExpiresAt" TIMESTAMP(3),
  "gracePeriodDays" INTEGER NOT NULL DEFAULT 7,
  "featuresJson" JSONB NOT NULL,
  "maxUsers" INTEGER NOT NULL,
  "maxInstallations" INTEGER NOT NULL DEFAULT 1,
  "licenseVersion" INTEGER NOT NULL DEFAULT 1,
  "signedEnvelopeJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ServerRegistration" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "installationId" TEXT NOT NULL UNIQUE,
  "label" TEXT NOT NULL,
  "serverFingerprintHash" TEXT NOT NULL,
  "appVersion" TEXT NOT NULL,
  "lastSeenAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "LicenseActivation" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "licenseId" UUID NOT NULL REFERENCES "License"("id"),
  "serverId" UUID REFERENCES "ServerRegistration"("id"),
  "installationId" TEXT NOT NULL,
  "activationNonce" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "supersededById" UUID,
  "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "supersededAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "LicenseActivation_licenseId_status_idx" ON "LicenseActivation"("licenseId", "status");

CREATE TABLE IF NOT EXISTS "LicenseRecoveryRequest" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "trackingNo" TEXT NOT NULL UNIQUE,
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "licenseId" UUID NOT NULL REFERENCES "License"("id"),
  "scenario" TEXT NOT NULL,
  "newInstallationId" TEXT NOT NULL,
  "newFingerprintHash" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "riskLevel" TEXT NOT NULL DEFAULT 'NORMAL',
  "dualApprovalRequired" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "firstApprovedBy" TEXT,
  "secondApprovedBy" TEXT,
  "decisionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedAt" TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS "RecoveryAuthorization" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "recoveryRequestId" UUID NOT NULL UNIQUE REFERENCES "LicenseRecoveryRequest"("id"),
  "kmsKeyId" TEXT NOT NULL,
  "rewrapReference" TEXT NOT NULL,
  "authorizedBy" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "MigrationRequest" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "trackingNo" TEXT NOT NULL UNIQUE,
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "direction" TEXT NOT NULL,
  "destinationDesc" TEXT NOT NULL,
  "dataExportAuthorized" BOOLEAN NOT NULL DEFAULT true,
  "licenseTransferAuthorized" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "MigrationApproval" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "migrationRequestId" UUID NOT NULL REFERENCES "MigrationRequest"("id") ON DELETE CASCADE,
  "reviewerId" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "note" TEXT,
  "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "SoftwareRelease" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "productId" TEXT NOT NULL DEFAULT 'ERPSYS-CONSTRUCTION',
  "version" TEXT NOT NULL UNIQUE,
  "channel" TEXT NOT NULL DEFAULT 'STABLE',
  "minCompatibleVersion" TEXT NOT NULL,
  "requiresDbMigration" BOOLEAN NOT NULL DEFAULT false,
  "expectedDowntimeMin" INTEGER NOT NULL DEFAULT 5,
  "releaseNotesAr" TEXT NOT NULL,
  "releaseNotesEn" TEXT NOT NULL,
  "signedManifestJson" JSONB NOT NULL,
  "publishedBy" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "UpdatePackage" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "releaseId" UUID NOT NULL REFERENCES "SoftwareRelease"("id") ON DELETE CASCADE,
  "filename" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "downloadUrl" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "UpdateInstallation" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "releaseId" UUID NOT NULL REFERENCES "SoftwareRelease"("id"),
  "installationId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "backupVerified" BOOLEAN NOT NULL DEFAULT false,
  "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "BackupPolicy" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "scope" TEXT NOT NULL UNIQUE DEFAULT 'DEFAULT',
  "dailyEnabled" BOOLEAN NOT NULL DEFAULT true,
  "weeklyRecoveryRetainCount" INTEGER NOT NULL DEFAULT 1,
  "mandatoryPreUpdateBackup" BOOLEAN NOT NULL DEFAULT true,
  "encryptionAlgorithm" TEXT NOT NULL DEFAULT 'AES-256-GCM',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "BillingInvoice" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "invoiceNo" TEXT NOT NULL UNIQUE,
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "subscriptionId" UUID REFERENCES "Subscription"("id"),
  "amount" DECIMAL(18,2) NOT NULL,
  "vatAmount" DECIMAL(18,2) NOT NULL,
  "totalAmount" DECIMAL(18,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'SAR',
  "status" TEXT NOT NULL DEFAULT 'ISSUED',
  "dueDate" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "PaymentRecord" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "invoiceId" UUID NOT NULL REFERENCES "BillingInvoice"("id"),
  "referenceNo" TEXT NOT NULL UNIQUE,
  "method" TEXT NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "VendorSupportTicket" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ticketNo" TEXT NOT NULL UNIQUE,
  "customerId" UUID NOT NULL REFERENCES "CustomerAccount"("id"),
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "SecurityEvent" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "severity" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "actorId" TEXT,
  "targetId" TEXT,
  "summary" TEXT NOT NULL,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "SecurityEvent_severity_createdAt_idx" ON "SecurityEvent"("severity", "createdAt");

CREATE TABLE IF NOT EXISTS "PlatformAuditLog" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "vendorUserId" UUID REFERENCES "VendorUser"("id"),
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "metadataJson" JSONB,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_entity_createdAt_idx" ON "PlatformAuditLog"("entity", "createdAt");

-- Atomic Platform State Snapshot Table (supports ACID transactional store mirroring alongside normalized relational tables)
CREATE TABLE IF NOT EXISTS "PlatformConfigKV" (
  "key" TEXT PRIMARY KEY,
  "valueJson" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
