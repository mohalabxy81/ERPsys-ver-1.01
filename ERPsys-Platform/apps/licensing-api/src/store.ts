import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import type {
  DeploymentType,
  ErpFeatureCode,
  LicenseType,
  MigrationDirection,
  RecoveryScenario,
  SignedLicenseEnvelope,
  SignedReleaseManifest,
  VendorRoleName,
} from "../../../packages/shared-contracts/src/index.ts";
import {
  generateEd25519KeyPair,
  hashPasswordScrypt,
  signCanonicalJson,
} from "../../../packages/security/src/index.ts";

export interface StoredVendorUser {
  id: string;
  email: string;
  fullName: string;
  role: VendorRoleName;
  passwordHash: string;
  totpSecret: string | null;
  mfaEnabled: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StoredCustomer {
  id: string;
  code: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  countryCode: string;
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
  deploymentType: DeploymentType;
  createdAt: string;
}

export interface StoredSubscription {
  id: string;
  customerId: string;
  licenseType: LicenseType;
  status: "ACTIVE" | "PAST_DUE" | "EXPIRED" | "CANCELLED";
  startsAt: string;
  endsAt: string | null;
  renewalDate: string | null;
  gracePeriodDays: number;
  maintenanceExpiresAt: string | null;
  updateEntitled: boolean;
  paymentStatus: "PAID" | "PENDING" | "OVERDUE";
  notes: string | null;
  createdAt: string;
}

export interface StoredLicense {
  licenseId: string;
  customerId: string;
  customerName: string;
  subscriptionId: string | null;
  productId: string;
  licenseType: LicenseType;
  deploymentType: DeploymentType;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  startsAt: string;
  expiresAt: string | null;
  maintenanceExpiresAt: string | null;
  gracePeriodDays: number;
  features: ErpFeatureCode[];
  maxUsers: number;
  maxInstallations: number;
  licenseVersion: number;
  signedEnvelope: SignedLicenseEnvelope;
  createdAt: string;
}

export interface StoredServer {
  id: string;
  customerId: string;
  installationId: string;
  label: string;
  serverFingerprintHash: string;
  appVersion: string;
  status: "ACTIVE" | "DECOMMISSIONED" | "LOST";
  lastSeenAt: string;
}

export interface StoredActivation {
  id: string;
  licenseId: string;
  customerId: string;
  installationId: string;
  serverFingerprintHash: string;
  nonce: string;
  status: "ACTIVE" | "SUPERSEDED" | "REVOKED";
  supersededById: string | null;
  activatedAt: string;
  supersededAt: string | null;
}

export interface StoredRecoveryRequest {
  id: string;
  trackingNo: string;
  customerId: string;
  licenseId: string;
  scenario: RecoveryScenario;
  newInstallationId: string;
  newFingerprintHash: string;
  reason: string;
  riskLevel: "NORMAL" | "HIGH";
  dualApprovalRequired: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED" | "ISSUED";
  firstApprovedBy: string | null;
  secondApprovedBy: string | null;
  decisionNote: string | null;
  replacementEnvelope: SignedLicenseEnvelope | null;
  kmsRewrapReference: string | null; // Opaque reference only — NEVER plaintext backup key!
  createdAt: string;
  decidedAt: string | null;
}

export interface StoredMigrationRequest {
  id: string;
  trackingNo: string;
  customerId: string;
  direction: MigrationDirection;
  destinationDesc: string;
  dataExportAuthorized: boolean; // Separated from license transfer!
  licenseTransferAuthorized: boolean;
  status: "PENDING" | "INFO_REQUIRED" | "APPROVED" | "REJECTED" | "COMPLETED";
  decisions: Array<{ reviewerId: string; decision: string; note: string; decidedAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface StoredRelease {
  id: string;
  version: string;
  channel: "STABLE" | "SECURITY" | "MAINTENANCE";
  minCompatibleVersion: string;
  requiresDbMigration: boolean;
  expectedDowntimeMinutes: number;
  releaseNotesAr: string;
  releaseNotesEn: string;
  signedManifest: SignedReleaseManifest;
  publishedBy: string;
  publishedAt: string;
}

export interface StoredBillingInvoice {
  id: string;
  invoiceNo: string;
  customerId: string;
  subscriptionId: string | null;
  amount: number;
  vatAmount: number;
  totalAmount: number;
  currency: string;
  status: "ISSUED" | "PAID" | "OVERDUE" | "VOID";
  dueDate: string;
  createdAt: string;
}

export interface StoredPayment {
  id: string;
  invoiceId: string;
  referenceNo: string;
  method: string;
  amount: number;
  paidAt: string;
}

export interface StoredSupportTicket {
  id: string;
  ticketNo: string;
  customerId: string;
  category: string;
  subject: string;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  createdAt: string;
}

export interface StoredSecurityEvent {
  id: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  eventType: string;
  actorId: string | null;
  targetId: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface StoredAuditEntry {
  id: string;
  vendorUserId: string | null;
  action: string;
  entity: string;
  entityId: string;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface PlatformStoreState {
  config: {
    dualApprovalEnabled: boolean;
    defaultGracePeriodDays: number;
    productId: string;
    mfaRequiredForHighRisk: boolean;
    backupPolicy: {
      dailyEnabled: boolean;
      weeklyRecoveryRetainCount: 1;
      mandatoryPreUpdateBackup: true;
      encryptionAlgorithm: "AES-256-GCM";
    };
  };
  vendorUsers: StoredVendorUser[];
  customers: StoredCustomer[];
  subscriptions: StoredSubscription[];
  licenses: StoredLicense[];
  servers: StoredServer[];
  activations: StoredActivation[];
  recoveryRequests: StoredRecoveryRequest[];
  migrationRequests: StoredMigrationRequest[];
  releases: StoredRelease[];
  invoices: StoredBillingInvoice[];
  payments: StoredPayment[];
  supportTickets: StoredSupportTicket[];
  securityEvents: StoredSecurityEvent[];
  auditLogs: StoredAuditEntry[];
}

export interface SigningKeyBundle {
  licenseKeyId: string;
  licensePrivateKeyPem: string;
  licensePublicKeyPem: string;
  updateKeyId: string;
  updatePrivateKeyPem: string;
  updatePublicKeyPem: string;
}

export function loadOrGenerateSigningKeys(keysDir: string): SigningKeyBundle {
  if (
    process.env.LICENSE_PRIVATE_KEY &&
    process.env.LICENSE_PUBLIC_KEY &&
    process.env.UPDATE_PRIVATE_KEY &&
    process.env.UPDATE_PUBLIC_KEY
  ) {
    return {
      licenseKeyId: process.env.LICENSE_KEY_ID || "env-license-ed25519",
      licensePrivateKeyPem: process.env.LICENSE_PRIVATE_KEY,
      licensePublicKeyPem: process.env.LICENSE_PUBLIC_KEY,
      updateKeyId: process.env.UPDATE_KEY_ID || "env-update-ed25519",
      updatePrivateKeyPem: process.env.UPDATE_PRIVATE_KEY,
      updatePublicKeyPem: process.env.UPDATE_PUBLIC_KEY,
    };
  }

  fs.mkdirSync(keysDir, { recursive: true });
  const licPrivPath = path.join(keysDir, "license-private.pem");
  const licPubPath = path.join(keysDir, "license-public.pem");
  const updPrivPath = path.join(keysDir, "update-private.pem");
  const updPubPath = path.join(keysDir, "update-public.pem");

  if (!fs.existsSync(licPrivPath) || !fs.existsSync(licPubPath)) {
    const pair = generateEd25519KeyPair();
    fs.writeFileSync(licPrivPath, pair.privateKeyPem, { mode: 0o600 });
    fs.writeFileSync(licPubPath, pair.publicKeyPem, { mode: 0o644 });
  }
  if (!fs.existsSync(updPrivPath) || !fs.existsSync(updPubPath)) {
    const pair = generateEd25519KeyPair();
    fs.writeFileSync(updPrivPath, pair.privateKeyPem, { mode: 0o600 });
    fs.writeFileSync(updPubPath, pair.publicKeyPem, { mode: 0o644 });
  }

  const licPriv = fs.readFileSync(licPrivPath, "utf8");
  const licPub = fs.readFileSync(licPubPath, "utf8");
  const updPriv = fs.readFileSync(updPrivPath, "utf8");
  const updPub = fs.readFileSync(updPubPath, "utf8");

  return {
    licenseKeyId: "local-license-ed25519",
    licensePrivateKeyPem: licPriv,
    licensePublicKeyPem: licPub,
    updateKeyId: "local-update-ed25519",
    updatePrivateKeyPem: updPriv,
    updatePublicKeyPem: updPub,
  };
}

export class PlatformStore {
  private readonly filePath: string;
  public state: PlatformStoreState;
  public readonly keys: SigningKeyBundle;

  constructor(options?: { dataDir?: string; keysDir?: string }) {
    const dataDir = options?.dataDir ?? path.resolve("data");
    const keysDir = options?.keysDir ?? path.resolve("keys");
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, "platform-store.json");
    this.keys = loadOrGenerateSigningKeys(keysDir);

    if (fs.existsSync(this.filePath)) {
      this.state = JSON.parse(fs.readFileSync(this.filePath, "utf8")) as PlatformStoreState;
    } else {
      this.state = this.createInitialState();
      this.save();
    }
  }

  private createInitialState(): PlatformStoreState {
    const ownerPassword =
      process.env.VENDOR_OWNER_PASSWORD || randomBytes(18).toString("base64url");
    if (!process.env.VENDOR_OWNER_PASSWORD) {
      console.warn(
        "[Vendor Platform] VENDOR_OWNER_PASSWORD not set. Generated ephemeral bootstrap password (set VENDOR_OWNER_PASSWORD in .env for persistent login)."
      );
    }
    const ownerUser: StoredVendorUser = {
      id: randomUUID(),
      email: (process.env.VENDOR_OWNER_EMAIL || "owner@vendor.local").toLowerCase(),
      fullName: "Platform System Owner",
      role: "SYSTEM_OWNER",
      passwordHash: hashPasswordScrypt(ownerPassword),
      totpSecret: process.env.VENDOR_OWNER_TOTP_SECRET || null,
      mfaEnabled: Boolean(process.env.VENDOR_OWNER_TOTP_SECRET),
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };

    const initialReleasePayload = {
      releaseId: "REL-2026-100",
      productId: "ERPSYS-CONSTRUCTION",
      version: "1.1.0",
      channel: "STABLE" as const,
      publishedAt: new Date().toISOString(),
      minCompatibleVersion: "1.0.0",
      requiresDbMigration: false,
      expectedDowntimeMinutes: 3,
      releaseNotesAr: "تحديث استقرار وأمان شامل مع دعم التراخيص الموقّعة والنسخ الاحتياطي المشفّر.",
      releaseNotesEn: "Stability and security update adding signed licensing and encrypted backups.",
      packageFilename: "erpsys-1.1.0-bundle.tar.gz",
      packageSha256: "0".repeat(64),
      packageSizeBytes: 0,
      downloadPath: "/api/v1/updates/packages/1.1.0",
    };

    return {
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
      vendorUsers: [ownerUser],
      customers: [],
      subscriptions: [],
      licenses: [],
      servers: [],
      activations: [],
      recoveryRequests: [],
      migrationRequests: [],
      releases: [
        {
          id: randomUUID(),
          version: initialReleasePayload.version,
          channel: initialReleasePayload.channel,
          minCompatibleVersion: initialReleasePayload.minCompatibleVersion,
          requiresDbMigration: initialReleasePayload.requiresDbMigration,
          expectedDowntimeMinutes: initialReleasePayload.expectedDowntimeMinutes,
          releaseNotesAr: initialReleasePayload.releaseNotesAr,
          releaseNotesEn: initialReleasePayload.releaseNotesEn,
          signedManifest: {
            algorithm: "Ed25519",
            keyId: this.keys.updateKeyId,
            payload: initialReleasePayload,
            signature: signCanonicalJson(initialReleasePayload, this.keys.updatePrivateKeyPem),
          },
          publishedBy: ownerUser.id,
          publishedAt: initialReleasePayload.publishedAt,
        },
      ],
      invoices: [],
      payments: [],
      supportTickets: [],
      securityEvents: [],
      auditLogs: [
        {
          id: randomUUID(),
          vendorUserId: ownerUser.id,
          action: "PLATFORM_BOOTSTRAP",
          entity: "System",
          entityId: "vendor-platform",
          metadata: { licenseKeyId: this.keys.licenseKeyId, updateKeyId: this.keys.updateKeyId },
          ipAddress: null,
          createdAt: new Date().toISOString(),
        },
      ],
    };
  }

  public save(): void {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  public async saveAsync(): Promise<void> {
    this.save();
  }

  public async checkHealth(): Promise<{ storageBackend: "json-file" | "postgresql"; healthy: boolean }> {
    return { storageBackend: "json-file", healthy: true };
  }

  public async close(): Promise<void> {
    // No persistent connections for file store
  }

  public audit(
    vendorUserId: string | null,
    action: string,
    entity: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
    ipAddress: string | null = null
  ): void {
    this.state.auditLogs.unshift({
      id: randomUUID(),
      vendorUserId,
      action,
      entity,
      entityId,
      metadata,
      ipAddress,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 5000) {
      this.state.auditLogs.length = 5000;
    }
  }

  public securityEvent(
    severity: StoredSecurityEvent["severity"],
    eventType: string,
    summary: string,
    actorId: string | null = null,
    targetId: string | null = null,
    ipAddress: string | null = null
  ): void {
    this.state.securityEvents.unshift({
      id: randomUUID(),
      severity,
      eventType,
      actorId,
      targetId,
      summary,
      ipAddress,
      createdAt: new Date().toISOString(),
    });
    if (this.state.securityEvents.length > 2000) {
      this.state.securityEvents.length = 2000;
    }
  }
}
