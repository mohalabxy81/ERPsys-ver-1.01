/**
 * Shared public contracts for ERPsys Enterprise Platform.
 * CRITICAL: Never place private keys, vendor secrets, or signing credentials here.
 */

export type LicenseType = "MONTHLY" | "ANNUAL" | "PERPETUAL";
export type DeploymentType = "CLOUD" | "SELF_HOSTED";

export type LicenseLifecycleStatus =
  | "ACTIVE"
  | "GRACE_PERIOD"
  | "EXPIRED_READ_ONLY"
  | "SUSPENDED"
  | "REVOKED"
  | "NOT_YET_VALID"
  | "INVALID_SIGNATURE"
  | "WRONG_INSTALLATION"
  | "UNLICENSED";

export type RecoveryScenario =
  | "SERVER_LOSS"
  | "HARDWARE_FAILURE"
  | "HOSTING_EXPIRED"
  | "SERVER_REPLACEMENT"
  | "OS_FAILURE"
  | "DISASTER_RECOVERY";

export type MigrationDirection =
  | "CLOUD_TO_SELF_HOSTED"
  | "SELF_HOSTED_TO_CLOUD"
  | "SELF_HOSTED_TO_SELF_HOSTED"
  | "CLOUD_TO_CLOUD";

export type VendorRoleName =
  | "SYSTEM_OWNER"
  | "LICENSE_ADMIN"
  | "BACKUP_RECOVERY_OFFICER"
  | "SUPPORT_AGENT"
  | "SECURITY_ADMIN"
  | "BILLING_ADMIN";

export type VendorPermissionCode =
  | "overview:read"
  | "customers:read"
  | "customers:write"
  | "licenses:read"
  | "licenses:write"
  | "licenses:revoke"
  | "subscriptions:read"
  | "subscriptions:write"
  | "activations:read"
  | "recovery:read"
  | "recovery:approve"
  | "migrations:read"
  | "migrations:approve"
  | "releases:read"
  | "releases:publish"
  | "billing:read"
  | "billing:write"
  | "support:read"
  | "support:write"
  | "security:read"
  | "security:manage"
  | "audit:read"
  | "staff:manage"
  | "config:manage"
  | "kms:rewrap_authorize";

export const VENDOR_ROLE_PERMISSIONS: Record<VendorRoleName, readonly VendorPermissionCode[]> = {
  SYSTEM_OWNER: [
    "overview:read", "customers:read", "customers:write",
    "licenses:read", "licenses:write", "licenses:revoke",
    "subscriptions:read", "subscriptions:write", "activations:read",
    "recovery:read", "recovery:approve", "migrations:read", "migrations:approve",
    "releases:read", "releases:publish", "billing:read", "billing:write",
    "support:read", "support:write", "security:read", "security:manage",
    "audit:read", "staff:manage", "config:manage",
  ],
  LICENSE_ADMIN: [
    "overview:read", "customers:read",
    "licenses:read", "licenses:write", "licenses:revoke",
    "subscriptions:read", "subscriptions:write", "activations:read",
    "recovery:read", "recovery:approve", "migrations:read", "migrations:approve",
    "audit:read",
  ],
  // Separation of Duties: ONLY Backup Recovery Officer authorizes KMS key-rewrap,
  // and even this role has ZERO license-generation or direct backup-archive download rights!
  BACKUP_RECOVERY_OFFICER: [
    "overview:read", "recovery:read", "kms:rewrap_authorize", "audit:read",
  ],
  SUPPORT_AGENT: [
    "overview:read", "customers:read",
    "licenses:read", "activations:read", "recovery:read", "migrations:read",
    "releases:read", "support:read", "support:write",
  ],
  SECURITY_ADMIN: [
    "overview:read", "customers:read", "activations:read",
    "recovery:read", "security:read", "security:manage", "audit:read",
    "releases:read",
  ],
  BILLING_ADMIN: [
    "overview:read", "customers:read", "subscriptions:read", "subscriptions:write",
    "billing:read", "billing:write", "audit:read",
  ],
};

export const ERP_FEATURES = [
  "projects",
  "wbs",
  "boq",
  "schedule_cpm",
  "primavera_sync",
  "estimation",
  "pricing_bbs",
  "catalog",
  "suppliers",
  "subcontracts",
  "procurement",
  "inventory",
  "finance",
  "field_ops",
  "zatca_einvoice",
  "smart_insights",
  "backups",
  "api_integrations",
] as const;

export type ErpFeatureCode = (typeof ERP_FEATURES)[number];

export interface LicensePayload {
  licenseId: string;
  customerId: string;
  customerName: string;
  productId: string;
  licenseType: LicenseType;
  deploymentType: DeploymentType;
  issuedAt: string; // ISO-8601 UTC
  startsAt: string; // ISO-8601 UTC
  expiresAt: string | null; // null only for PERPETUAL
  maintenanceExpiresAt: string | null;
  gracePeriodDays: number; // default 7
  features: ErpFeatureCode[];
  maxUsers: number;
  maxInstallations: number;
  activationId: string | null;
  installationId: string | null;
  licenseVersion: number;
}

export interface SignedLicenseEnvelope {
  algorithm: "Ed25519";
  keyId: string;
  payload: LicensePayload;
  signature: string; // base64
}

export interface ActivationRequest {
  licenseId: string;
  installationId: string;
  serverFingerprintHash: string; // non-invasive hashed fingerprint
  appVersion: string;
  nonce: string;
  requestedAt: string;
}

export interface LicenseEvaluationResult {
  status: LicenseLifecycleStatus;
  validSignature: boolean;
  canWriteBusinessData: boolean;
  canReadBusinessData: boolean; // ALWAYS true for customer data ownership
  canBackupData: boolean; // ALWAYS true
  canExportData: boolean; // ALWAYS true
  daysRemaining: number | null;
  graceDaysRemaining: number | null;
  clockRollbackDetected: boolean;
  warnings: string[];
  license: LicensePayload | null;
}

export interface ReleaseManifestPayload {
  releaseId: string;
  productId: string;
  version: string;
  channel: "STABLE" | "SECURITY" | "MAINTENANCE";
  publishedAt: string;
  minCompatibleVersion: string;
  requiresDbMigration: boolean;
  expectedDowntimeMinutes: number;
  releaseNotesAr: string;
  releaseNotesEn: string;
  packageFilename: string;
  packageSha256: string;
  packageSizeBytes: number;
  downloadPath: string;
}

export interface SignedReleaseManifest {
  algorithm: "Ed25519";
  keyId: string;
  payload: ReleaseManifestPayload;
  signature: string; // base64
}

export interface EncryptedBlobEnvelope {
  algorithm: "AES-256-GCM";
  iv: string; // base64 (12 bytes)
  authTag: string; // base64 (16 bytes)
  ciphertext: string; // base64
}

export interface WrappedKeyEnvelope {
  kmsProvider: "CUSTOMER_LOCAL_KEK" | "EXTERNAL_KMS";
  keyId: string;
  encryptedDek: EncryptedBlobEnvelope;
}

export interface BackupArchiveManifest {
  backupId: string;
  tenantId: string;
  backupType: "DAILY" | "WEEKLY" | "PRE_UPDATE";
  createdAt: string;
  appVersion: string;
  plaintextSha256: string;
  ciphertextSha256: string;
  sizeBytes: number;
  wrappedKey: WrappedKeyEnvelope;
  payload: EncryptedBlobEnvelope;
  recordCounts: Record<string, number>;
}
