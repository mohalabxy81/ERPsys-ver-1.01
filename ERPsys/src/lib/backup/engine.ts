import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma, withTenant } from "@/lib/prisma";
import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  type EncryptedSecretBlob,
  type WrappedDekEnvelope,
} from "@/lib/security/vault";
import {
  getActiveAsyncKmsProvider,
  type ExtendedWrappedDekEnvelope,
} from "@/lib/security/kms";
import {
  buildTenantBackupKey,
  getActiveAttachmentStorageAdapter,
  getActiveBackupStorageAdapter,
} from "@/lib/backup/storage";
import { storeDocumentAttachmentObject } from "@/lib/documents/storage";

export const BACKUP_FORMAT = "ERPSYS-PORTABLE-EXPORT-V2";
export const BACKUP_SCHEMA_VERSION = "2.0.0";
export const MIN_COMPATIBLE_SCHEMA_VERSION = "1.0.0";

export type ModelBackupDisposition =
  | "INCLUDED"
  | "GLOBAL_REFERENCE"
  | "EXCLUDED_SESSION_SECRET"
  | "EXCLUDED_TRANSIENT_QUEUE"
  | "METADATA_ONLY_NO_BINARY_BLOB";

/**
 * Explicit coverage matrix covering EVERY model in prisma/schema.prisma (59 models).
 */
export const BACKUP_MODEL_COVERAGE_MATRIX: Readonly<Record<string, ModelBackupDisposition>> = {
  Tenant: "INCLUDED",
  OrganizationUnit: "INCLUDED",
  Role: "INCLUDED",
  Permission: "GLOBAL_REFERENCE",
  RolePermission: "INCLUDED",
  User: "INCLUDED",
  RefreshToken: "EXCLUDED_SESSION_SECRET",
  AuditLog: "INCLUDED",
  Notification: "INCLUDED",
  UsageMetric: "INCLUDED",
  Party: "INCLUDED",
  ContractorWorkRate: "INCLUDED",
  Project: "INCLUDED",
  WbsNode: "INCLUDED",
  BoqItem: "INCLUDED",
  BoqRevision: "INCLUDED",
  BoqRevisionLine: "INCLUDED",
  BoqTemplate: "INCLUDED",
  BoqTemplateItem: "INCLUDED",
  MeasurementSheet: "INCLUDED",
  RateAnalysis: "INCLUDED",
  Material: "INCLUDED",
  Contract: "INCLUDED",
  VariationOrder: "INCLUDED",
  Ipc: "INCLUDED",
  IpcLine: "INCLUDED",
  PurchaseOrder: "INCLUDED",
  PoLine: "INCLUDED",
  GoodsReceipt: "INCLUDED",
  StockMove: "INCLUDED",
  ApInvoice: "INCLUDED",
  ApInvoiceLine: "INCLUDED",
  CostLedger: "INCLUDED",
  Cashflow: "INCLUDED",
  DailyReport: "INCLUDED",
  Rfi: "INCLUDED",
  Ncr: "INCLUDED",
  HseIncident: "INCLUDED",
  Document: "INCLUDED",
  DocumentAttachment: "INCLUDED",
  Brand: "INCLUDED",
  MaterialCategory: "INCLUDED",
  PartyCategoryLink: "INCLUDED",
  MaterialSpec: "INCLUDED",
  CommercialProduct: "INCLUDED",
  SupplierOffer: "INCLUDED",
  ProjectSpace: "INCLUDED",
  SpaceOpening: "INCLUDED",
  FinishSystem: "INCLUDED",
  FinishSystemLayer: "INCLUDED",
  QuantityEstimateLine: "INCLUDED",
  ScheduleActivity: "INCLUDED",
  CustomerLicenseState: "INCLUDED",
  CustomerBackupRecord: "INCLUDED",
  CustomerUpdateRequest: "INCLUDED",
  CustomerMigrationRequest: "INCLUDED",
  CustomerRecoveryRequest: "INCLUDED",
  CustomerSupportTicket: "INCLUDED",
  OutboxEvent: "EXCLUDED_TRANSIENT_QUEUE",
};

export interface BackupStorageHealth {
  healthy: boolean;
  deploymentMode: "CLOUD" | "SELF_HOSTED";
  configuredPath: string;
  isExternalToApp: boolean;
  objectStoreConfigured: boolean;
  writable: boolean;
  freeBytes: number | null;
  warnings: string[];
}

export interface PortableAttachmentBlob {
  attachmentId: string;
  documentId: string;
  version: number;
  filename: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
}

export const DEFAULT_BACKUP_INLINE_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export interface PortableExternalAttachmentRef {
  attachmentId: string;
  documentId: string;
  version: number;
  filename: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
}

export interface PortableExportV2 {
  format: typeof BACKUP_FORMAT;
  schemaVersion: string;
  minCompatibleSchemaVersion: string;
  exportedAt: string;
  tenantId: string;
  includesPasswordHashes: boolean;
  includesBinaryAttachments?: boolean;
  coverageCount: number;
  recordCounts: Record<string, number>;
  financialTotals: {
    projectsContractValue: number;
    boqTotalAmount: number;
    ipcsNetAmount: number;
    apInvoicesGrossAmount: number;
  };
  binaryAttachments?: PortableAttachmentBlob[];
  externalAttachmentRefs?: PortableExternalAttachmentRef[];
  data: Record<string, unknown>;
}

export interface EncryptedBackupArchive {
  backupId: string;
  tenantId: string;
  backupType: "DAILY" | "WEEKLY" | "PRE_UPDATE";
  format: typeof BACKUP_FORMAT;
  schemaVersion: string;
  createdAt: string;
  plaintextSha256: string;
  ciphertextSha256: string;
  sizeBytes: number;
  wrappedKey: WrappedDekEnvelope;
  payload: EncryptedSecretBlob;
  recordCounts: Record<string, number>;
  financialTotals: PortableExportV2["financialTotals"];
}

function getBackupRootDir(): string {
  const configured = process.env.BACKUP_STORAGE_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), ".backups");
}

function getBackupDir(tenantId: string): string {
  const root = getBackupRootDir();
  const safeTenant = tenantId.replace(/[^a-zA-Z0-9-]/g, "");
  const dir = path.join(root, safeTenant);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function checkBackupStorageHealth(): BackupStorageHealth {
  const deploymentMode =
    process.env.DEPLOYMENT_MODE?.toUpperCase() === "CLOUD" ? "CLOUD" : "SELF_HOSTED";
  const configuredPath = getBackupRootDir();
  const appRoot = path.resolve(process.cwd());
  const rel = path.relative(appRoot, configuredPath);
  const isExternalToApp = rel.startsWith("..") || path.isAbsolute(rel);
  const objectStoreConfigured = Boolean(process.env.BACKUP_OBJECT_STORE_URL?.trim());
  const warnings: string[] = [];

  let writable = false;
  let freeBytes: number | null = null;
  try {
    fs.mkdirSync(configuredPath, { recursive: true });
    const probe = path.join(configuredPath, `.health-probe-${randomUUID()}`);
    fs.writeFileSync(probe, "ok", { encoding: "utf8", mode: 0o600 });
    const back = fs.readFileSync(probe, "utf8");
    fs.unlinkSync(probe);
    writable = back === "ok";
    const st = fs.statfsSync(configuredPath);
    freeBytes = Number(st.bavail) * Number(st.bsize);
  } catch (err) {
    warnings.push(
      `فشل فحص الكتابة في مسار النسخ الاحتياطي: ${err instanceof Error ? err.message : "unknown"}`
    );
  }

  const minFreeBytes = Number(process.env.BACKUP_MIN_FREE_BYTES || 50 * 1024 * 1024);
  if (freeBytes !== null && freeBytes < minFreeBytes) {
    warnings.push(`المساحة الحرة (${Math.round(freeBytes / (1024 * 1024))}MB) أقل من الحد الأدنى المطلوب.`);
  }

  const allowLocalFallback =
    process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_DEV_BACKUP === "true";

  if (!isExternalToApp && !objectStoreConfigured) {
    warnings.push(
      "مسار النسخ الاحتياطي داخل مجلد التطبيق نفسه (.backups). في الإنتاج يجب تحديد BACKUP_STORAGE_DIR خارج الخادم أو ربط تخزين سحابي BACKUP_OBJECT_STORE_URL."
    );
  }
  if (deploymentMode === "CLOUD" && !objectStoreConfigured) {
    warnings.push("بيئة السحابة (CLOUD) تتطلب ربط BACKUP_OBJECT_STORE_URL لحماية النسخ عند فقدان الحاوية.");
  }

  const healthy =
    writable &&
    (freeBytes === null || freeBytes >= minFreeBytes) &&
    (allowLocalFallback || isExternalToApp || objectStoreConfigured);

  return {
    healthy,
    deploymentMode,
    configuredPath,
    isExternalToApp,
    objectStoreConfigured,
    writable,
    freeBytes,
    warnings,
  };
}

function sumNum(rows: Array<Record<string, unknown>>, field: string): number {
  let total = 0;
  for (const r of rows) {
    const v = Number(r[field] ?? 0);
    if (Number.isFinite(v)) total += v;
  }
  return Math.round(total * 100) / 100;
}

export async function checkBackupStorageHealthAsync() {
  const adapter = getActiveBackupStorageAdapter();
  return adapter.healthCheck();
}

export async function notifyBackupFailureAdmins(tenantId: string, title: string, message: string): Promise<void> {
  try {
    await withTenant(tenantId, async (tx) => {
      const admins = await tx.user.findMany({
        where: { tenantId, isActive: true, deletedAt: null, role: { name: "SystemAdmin" } },
        select: { id: true },
      });
      if (!admins.length) return;
      await tx.notification.createMany({
        data: admins.map((a) => ({
          tenantId,
          userId: a.id,
          title,
          message,
          isRead: false,
        })),
      });
    });
  } catch {
    // Do not mask primary backup error with notification failure
  }
}

export async function exportTenantPortableData(
  tenantId: string,
  options?: { includePasswordHashes?: boolean; includeBinaryAttachments?: boolean }
): Promise<PortableExportV2> {
  const includePasswordHashes = options?.includePasswordHashes === true;
  const includeBinaryAttachments = options?.includeBinaryAttachments === true;

  const base: PortableExportV2 = await withTenant(tenantId, async (tx) => {
    const [
      tenant,
      permissions,
      orgUnits,
      roles,
      rolePermissions,
      users,
      auditLogs,
      notifications,
      usageMetrics,
      parties,
      contractorWorkRates,
      projects,
      wbsNodes,
      boqItems,
      boqRevisions,
      boqRevisionLines,
      boqTemplates,
      boqTemplateItems,
      measurementSheets,
      rateAnalyses,
      materials,
      contracts,
      variationOrders,
      ipcs,
      ipcLines,
      purchaseOrders,
      poLines,
      goodsReceipts,
      stockMoves,
      apInvoices,
      apInvoiceLines,
      costLedger,
      cashflows,
      dailyReports,
      rfis,
      ncrs,
      hseIncidents,
      documents,
      documentAttachments,
      brands,
      materialCategories,
      partyCategoryLinks,
      materialSpecs,
      commercialProducts,
      supplierOffers,
      projectSpaces,
      spaceOpenings,
      finishSystems,
      finishSystemLayers,
      quantityEstimateLines,
      scheduleActivities,
      customerLicenseState,
      customerBackupRecords,
      customerUpdateRequests,
      customerMigrationRequests,
      customerRecoveryRequests,
      customerSupportTickets,
    ] = await Promise.all([
      tx.tenant.findFirst({ where: { id: tenantId } }),
      tx.permission.findMany({ orderBy: { code: "asc" } }),
      tx.organizationUnit.findMany({ where: { tenantId } }),
      tx.role.findMany({ where: { tenantId } }),
      tx.rolePermission.findMany({ where: { role: { tenantId } } }),
      tx.user.findMany({
        where: { tenantId },
        select: {
          id: true,
          tenantId: true,
          roleId: true,
          email: true,
          username: true,
          fullName: true,
          ...(includePasswordHashes ? { passwordHash: true } : {}),
          isActive: true,
          version: true,
          createdAt: true,
          updatedAt: true,
          deletedAt: true,
        },
      }),
      tx.auditLog.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 5000 }),
      tx.notification.findMany({ where: { tenantId } }),
      tx.usageMetric.findMany({ where: { tenantId } }),
      tx.party.findMany({ where: { tenantId } }),
      tx.contractorWorkRate.findMany({ where: { tenantId } }),
      tx.project.findMany({ where: { tenantId } }),
      tx.wbsNode.findMany({ where: { tenantId } }),
      tx.boqItem.findMany({ where: { tenantId } }),
      tx.boqRevision.findMany({ where: { tenantId } }),
      tx.boqRevisionLine.findMany({ where: { tenantId } }),
      tx.boqTemplate.findMany({ where: { tenantId } }),
      tx.boqTemplateItem.findMany({ where: { tenantId } }),
      tx.measurementSheet.findMany({ where: { tenantId } }),
      tx.rateAnalysis.findMany({ where: { tenantId } }),
      tx.material.findMany({ where: { tenantId } }),
      tx.contract.findMany({ where: { tenantId } }),
      tx.variationOrder.findMany({ where: { tenantId } }),
      tx.ipc.findMany({ where: { tenantId } }),
      tx.ipcLine.findMany({ where: { tenantId } }),
      tx.purchaseOrder.findMany({ where: { tenantId } }),
      tx.poLine.findMany({ where: { tenantId } }),
      tx.goodsReceipt.findMany({ where: { tenantId } }),
      tx.stockMove.findMany({ where: { tenantId } }),
      tx.apInvoice.findMany({ where: { tenantId } }),
      tx.apInvoiceLine.findMany({ where: { tenantId } }),
      tx.costLedger.findMany({ where: { tenantId } }),
      tx.cashflow.findMany({ where: { tenantId } }),
      tx.dailyReport.findMany({ where: { tenantId } }),
      tx.rfi.findMany({ where: { tenantId } }),
      tx.ncr.findMany({ where: { tenantId } }),
      tx.hseIncident.findMany({ where: { tenantId } }),
      tx.document.findMany({ where: { tenantId } }),
      tx.documentAttachment.findMany({ where: { tenantId } }),
      tx.brand.findMany({ where: { tenantId } }),
      tx.materialCategory.findMany({ where: { tenantId } }),
      tx.partyCategoryLink.findMany({ where: { tenantId } }),
      tx.materialSpec.findMany({ where: { tenantId } }),
      tx.commercialProduct.findMany({ where: { tenantId } }),
      tx.supplierOffer.findMany({ where: { tenantId } }),
      tx.projectSpace.findMany({ where: { tenantId } }),
      tx.spaceOpening.findMany({ where: { tenantId } }),
      tx.finishSystem.findMany({ where: { tenantId } }),
      tx.finishSystemLayer.findMany({ where: { tenantId } }),
      tx.quantityEstimateLine.findMany({ where: { tenantId } }),
      tx.scheduleActivity.findMany({ where: { tenantId } }),
      tx.customerLicenseState.findUnique({ where: { tenantId } }),
      tx.customerBackupRecord.findMany({ where: { tenantId } }),
      tx.customerUpdateRequest.findMany({ where: { tenantId } }),
      tx.customerMigrationRequest.findMany({ where: { tenantId } }),
      tx.customerRecoveryRequest.findMany({ where: { tenantId } }),
      tx.customerSupportTicket.findMany({ where: { tenantId } }),
    ]);

    const data: Record<string, unknown> = {
      tenant,
      permissions,
      orgUnits,
      roles,
      rolePermissions,
      users,
      auditLogs,
      notifications,
      usageMetrics,
      parties,
      contractorWorkRates,
      projects,
      wbsNodes,
      boqItems,
      boqRevisions,
      boqRevisionLines,
      boqTemplates,
      boqTemplateItems,
      measurementSheets,
      rateAnalyses,
      materials,
      contracts,
      variationOrders,
      ipcs,
      ipcLines,
      purchaseOrders,
      poLines,
      goodsReceipts,
      stockMoves,
      apInvoices,
      apInvoiceLines,
      costLedger,
      cashflows,
      dailyReports,
      rfis,
      ncrs,
      hseIncidents,
      documents,
      documentAttachments,
      brands,
      materialCategories,
      partyCategoryLinks,
      materialSpecs,
      commercialProducts,
      supplierOffers,
      projectSpaces,
      spaceOpenings,
      finishSystems,
      finishSystemLayers,
      quantityEstimateLines,
      scheduleActivities,
      customerLicenseState,
      customerBackupRecords,
      customerUpdateRequests,
      customerMigrationRequests,
      customerRecoveryRequests,
      customerSupportTickets,
    };

    const recordCounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v)) recordCounts[k] = v.length;
      else recordCounts[k] = v ? 1 : 0;
    }

    const financialTotals = {
      projectsContractValue: sumNum(projects as unknown as Array<Record<string, unknown>>, "contractValue"),
      boqTotalAmount: sumNum(boqItems as unknown as Array<Record<string, unknown>>, "totalAmount"),
      ipcsNetAmount: sumNum(ipcs as unknown as Array<Record<string, unknown>>, "netAmount"),
      apInvoicesGrossAmount: sumNum(apInvoices as unknown as Array<Record<string, unknown>>, "grossAmount"),
    };

    return {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      minCompatibleSchemaVersion: MIN_COMPATIBLE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tenantId,
      includesPasswordHashes: includePasswordHashes,
      coverageCount: Object.keys(data).length,
      recordCounts,
      financialTotals,
      data,
    };
  });

  if (includeBinaryAttachments) {
    const attRows = (base.data.documentAttachments as Array<{
      id: string;
      documentId: string;
      version: number;
      filename: string;
      mimeType: string;
      extension: string;
      sizeBytes: number;
      sha256: string;
      storageKey: string;
    }>) ?? [];
    const adapter = getActiveAttachmentStorageAdapter();
    const rawBudget = Number(process.env.BACKUP_INLINE_ATTACHMENT_MAX_BYTES);
    const maxInlineBytes =
      Number.isFinite(rawBudget) && rawBudget >= 0
        ? rawBudget
        : DEFAULT_BACKUP_INLINE_ATTACHMENT_MAX_BYTES;
    let inlineBytesUsed = 0;
    const blobs: PortableAttachmentBlob[] = [];
    const externalRefs: PortableExternalAttachmentRef[] = [];
    for (const att of attRows) {
      if (att.sizeBytes > maxInlineBytes || inlineBytesUsed + att.sizeBytes > maxInlineBytes) {
        externalRefs.push({
          attachmentId: att.id,
          documentId: att.documentId,
          version: att.version,
          filename: att.filename,
          mimeType: att.mimeType,
          extension: att.extension,
          sizeBytes: att.sizeBytes,
          sha256: att.sha256,
          storageKey: att.storageKey,
        });
        continue;
      }
      try {
        const raw = await adapter.getObject(att.storageKey);
        const checkHash = createHash("sha256").update(raw).digest("hex");
        if (checkHash.toLowerCase() !== att.sha256.toLowerCase()) {
          throw new Error(`Attachment SHA-256 mismatch during backup for ${att.filename}`);
        }
        if (inlineBytesUsed + raw.length > maxInlineBytes) {
          externalRefs.push({
            attachmentId: att.id,
            documentId: att.documentId,
            version: att.version,
            filename: att.filename,
            mimeType: att.mimeType,
            extension: att.extension,
            sizeBytes: raw.length,
            sha256: att.sha256,
            storageKey: att.storageKey,
          });
          continue;
        }
        inlineBytesUsed += raw.length;
        blobs.push({
          attachmentId: att.id,
          documentId: att.documentId,
          version: att.version,
          filename: att.filename,
          mimeType: att.mimeType,
          extension: att.extension,
          sizeBytes: att.sizeBytes,
          sha256: att.sha256,
          contentBase64: raw.toString("base64"),
        });
      } catch (err) {
        if (err instanceof Error && err.message.includes("SHA-256 mismatch")) throw err;
        // Attachment blob missing from storage — skip so caller/audit can report cleanly
      }
    }
    base.includesBinaryAttachments = true;
    base.binaryAttachments = blobs;
    if (externalRefs.length > 0) {
      base.externalAttachmentRefs = externalRefs;
    }
  }

  return base;
}

async function decryptArchiveEnvelope(archive: EncryptedBackupArchive): Promise<PortableExportV2> {
  const kms = getActiveAsyncKmsProvider();
  const checkCipher = createHash("sha256").update(archive.payload.ciphertext, "utf8").digest("hex");
  if (checkCipher !== archive.ciphertextSha256) {
    throw new Error("عدم تطابق بصمة النص المشفر (ciphertextSha256)");
  }
  const dek = await kms.unwrapDataKey(archive.wrappedKey as ExtendedWrappedDekEnvelope);
  const decrypted = decryptAes256Gcm(archive.payload, dek);
  const checkPlain = createHash("sha256").update(decrypted).digest("hex");
  if (checkPlain !== archive.plaintextSha256) {
    throw new Error("عدم تطابق بصمة المحتوى الأصلي (plaintextSha256)");
  }
  return JSON.parse(decrypted.toString("utf8")) as PortableExportV2;
}

export function validateBackupCompatibility(portable: PortableExportV2): {
  compatible: boolean;
  reason?: string;
} {
  if (!portable || typeof portable !== "object" || !portable.data) {
    return { compatible: false, reason: "بنية ملف النسخة غير صالحة" };
  }
  if (
    portable.format !== BACKUP_FORMAT &&
    portable.format !== "ERPSYS-PORTABLE-EXPORT-V1"
  ) {
    return { compatible: false, reason: `صيغة نسخة غير مدعومة: ${String(portable.format)}` };
  }
  const ver = portable.schemaVersion || "1.0.0";
  const major = Number(String(ver).split(".")[0] || 0);
  if (major !== 1 && major !== 2) {
    return { compatible: false, reason: `إصدار المخطط (${ver}) غير متوافق مع النظام الحالي` };
  }
  return { compatible: true };
}

/**
 * Reconciles filesystem weekly backups with DB metadata after a crash.
 * Guarantees at least one verified weekly backup is preserved and cleans orphaned files safely.
 */
export async function reconcileWeeklyBackups(tenantId: string): Promise<{
  keptStorageKey: string | null;
  removedOrphanFiles: string[];
}> {
  const dir = getBackupDir(tenantId);
  const activeRecord = await withTenant(tenantId, (tx) =>
    tx.customerBackupRecord.findFirst({
      where: { tenantId, backupType: "WEEKLY", isActiveRecovery: true, verificationStatus: "VERIFIED" },
      orderBy: { createdAt: "desc" },
    })
  );

  const removedOrphanFiles: string[] = [];
  const entries = fs.readdirSync(dir);
  for (const name of entries) {
    if (name.endsWith(".staging.enc.json")) {
      fs.unlinkSync(path.join(dir, name));
      removedOrphanFiles.push(name);
      continue;
    }
    if (
      activeRecord &&
      name.startsWith("weekly-") &&
      name.endsWith(".enc.json") &&
      name !== activeRecord.storageKey
    ) {
      // Only remove stale weekly file if the active DB-committed weekly file exists & decrypts cleanly!
      if (await verifyBackupFileExistsAndDecryptsAsync(tenantId, activeRecord.storageKey)) {
        fs.unlinkSync(path.join(dir, name));
        removedOrphanFiles.push(name);
      }
    }
  }
  return { keptStorageKey: activeRecord?.storageKey ?? null, removedOrphanFiles };
}

/**
 * Crash-Consistent Atomic Encrypted Backup Engine:
 * 1. Validates deployment-aware storage health.
 * 2. Writes encrypted archive with immutable filename `weekly-<backupId>.enc.json` via `.staging`.
 * 3. Performs round-trip KMS unwrap + AES-256-GCM decrypt + SHA-256 verification BEFORE DB promotion.
 * 4. Atomically commits DB record promotion (`isActiveRecovery: true`) FIRST.
 * 5. Removes previous weekly backup file ONLY AFTER both verification & DB commit succeed!
 */
export async function createVerifiedEncryptedBackup(options: {
  tenantId: string;
  backupType: "DAILY" | "WEEKLY" | "PRE_UPDATE";
  createdBy: string;
  simulateVerificationFailure?: boolean;
  simulateDbCommitFailure?: boolean;
}) {
  const health = await checkBackupStorageHealthAsync();
  if (!health.healthy) {
    throw new Error(`تخزين النسخ الاحتياطي غير جاهز: ${health.warnings.join(" | ")}`);
  }

  const dir = getBackupDir(options.tenantId);
  const backupId = randomUUID();
  const finalFilename = `${options.backupType.toLowerCase()}-${backupId}.enc.json`;
  const stagingPath = path.join(dir, `${options.backupType.toLowerCase()}-${backupId}.staging.enc.json`);
  const finalPath = path.join(dir, finalFilename);

  const prevWeeklyRecords =
    options.backupType === "WEEKLY"
      ? await withTenant(options.tenantId, (tx) =>
          tx.customerBackupRecord.findMany({
            where: { tenantId: options.tenantId, backupType: "WEEKLY", isActiveRecovery: true },
            select: { id: true, storageKey: true },
          })
        )
      : [];

  try {
    const portable = await exportTenantPortableData(options.tenantId, {
      includePasswordHashes: true,
      includeBinaryAttachments: true,
    });
    const plaintextBuf = Buffer.from(JSON.stringify(portable), "utf8");
    const plaintextSha256 = createHash("sha256").update(plaintextBuf).digest("hex");

    const kms = getActiveAsyncKmsProvider();
    const dek32 = randomBytes(32);
    const payload = encryptAes256Gcm(plaintextBuf, dek32);
    const ciphertextSha256 = createHash("sha256").update(payload.ciphertext, "utf8").digest("hex");
    const wrappedKey = await kms.wrapDataKey(dek32);

    const archive: EncryptedBackupArchive = {
      backupId,
      tenantId: options.tenantId,
      backupType: options.backupType,
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      createdAt: new Date().toISOString(),
      plaintextSha256,
      ciphertextSha256,
      sizeBytes: Buffer.byteLength(payload.ciphertext, "utf8"),
      wrappedKey,
      payload,
      recordCounts: portable.recordCounts,
      financialTotals: portable.financialTotals,
    };

    fs.writeFileSync(stagingPath, JSON.stringify(archive), { encoding: "utf8", mode: 0o600 });

    // Round-trip verification BEFORE renaming or touching DB/previous backup!
    let verifiedOk = false;
    if (!options.simulateVerificationFailure) {
      const reloaded = JSON.parse(fs.readFileSync(stagingPath, "utf8")) as EncryptedBackupArchive;
      const decoded = await decryptArchiveEnvelope(reloaded);
      verifiedOk = validateBackupCompatibility(decoded).compatible;
    }

    if (!verifiedOk) {
      if (fs.existsSync(stagingPath)) fs.unlinkSync(stagingPath);
      await withTenant(options.tenantId, (tx) =>
        tx.customerBackupRecord.create({
          data: {
            id: backupId,
            tenantId: options.tenantId,
            backupType: options.backupType,
            storageKey: "FAILED_DISCARDED",
            plaintextSha256,
            ciphertextSha256,
            sizeBytes: archive.sizeBytes,
            encryptionAlg: "AES-256-GCM",
            kmsKeyId: kms.keyId,
            verificationStatus: "FAILED",
            isActiveRecovery: false,
            recordCountsJson: portable.recordCounts,
            createdBy: options.createdBy,
          },
        })
      );
      throw new Error(
        "فشل التحقق من سلامة النسخة الاحتياطية المشفرة — تم الاحتفاظ بالنسخة الأسبوعية السابقة السليمة دون مساس."
      );
    }

    // Rename staging to immutable final file (NEVER overwrites previous valid weekly file!)
    fs.renameSync(stagingPath, finalPath);

    if (options.simulateDbCommitFailure) {
      // Simulate crash/DB failure after rename: clean up unpromoted file & preserve old active backup
      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      throw new Error("Simulated DB commit failure — previous active weekly backup preserved.");
    }

    const record = await withTenant(options.tenantId, async (tx) => {
      if (options.backupType === "WEEKLY") {
        await tx.customerBackupRecord.updateMany({
          where: { tenantId: options.tenantId, backupType: "WEEKLY", isActiveRecovery: true },
          data: { isActiveRecovery: false },
        });
      }
      return tx.customerBackupRecord.create({
        data: {
          id: backupId,
          tenantId: options.tenantId,
          backupType: options.backupType,
          storageKey: finalFilename,
          plaintextSha256,
          ciphertextSha256,
          sizeBytes: archive.sizeBytes,
          encryptionAlg: "AES-256-GCM",
          kmsKeyId: kms.keyId,
          verificationStatus: "VERIFIED",
          isActiveRecovery: options.backupType === "WEEKLY",
          recordCountsJson: portable.recordCounts,
          verifiedAt: new Date(),
          createdBy: options.createdBy,
        },
      });
    });

    // If external S3-compatible object store is configured, replicate encrypted archive to S3 & verify!
    const storageAdapter = getActiveBackupStorageAdapter();
    if (storageAdapter.providerName === "S3_COMPATIBLE") {
      const objKey = buildTenantBackupKey(options.tenantId, finalFilename);
      const archiveBytes = fs.readFileSync(finalPath);
      await storageAdapter.putObject(objKey, archiveBytes, {
        contentType: "application/json",
        sha256: archive.ciphertextSha256,
      });
      const remoteBytes = await storageAdapter.getObject(objKey);
      const remoteParsed = JSON.parse(remoteBytes.toString("utf8")) as EncryptedBackupArchive;
      await decryptArchiveEnvelope(remoteParsed);
    }

    // Step 5: ONLY AFTER verification & DB commit succeed, remove old weekly files (retains exactly 1!)
    if (options.backupType === "WEEKLY") {
      for (const old of prevWeeklyRecords) {
        if (old.storageKey && old.storageKey !== finalFilename) {
          const oldPath = path.join(dir, path.basename(old.storageKey));
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
          if (storageAdapter.providerName === "S3_COMPATIBLE") {
            await storageAdapter
              .deleteObject(buildTenantBackupKey(options.tenantId, old.storageKey))
              .catch(() => {});
          }
        }
      }
    }

    return record;
  } catch (err) {
    if (fs.existsSync(stagingPath)) fs.unlinkSync(stagingPath);
    await notifyBackupFailureAdmins(
      options.tenantId,
      "فشل النسخ الاحتياطي المشفّر",
      err instanceof Error ? err.message : "خطأ غير متوقع أثناء النسخ الاحتياطي"
    );
    throw err;
  }
}

export async function loadAndDecryptBackupArchiveAsync(tenantId: string, storageKey: string): Promise<{
  archive: EncryptedBackupArchive;
  portable: PortableExportV2;
}> {
  const dir = getBackupDir(tenantId);
  const fullPath = path.join(dir, path.basename(storageKey));
  if (!fs.existsSync(fullPath)) {
    throw new Error("ملف النسخة الاحتياطية غير موجود على التخزين");
  }
  const archive = JSON.parse(fs.readFileSync(fullPath, "utf8")) as EncryptedBackupArchive;
  const portable = await decryptArchiveEnvelope(archive);
  const compat = validateBackupCompatibility(portable);
  if (!compat.compatible) throw new Error(compat.reason || "نسخة غير متوافقة");
  return { archive, portable };
}

export async function verifyBackupFileExistsAndDecryptsAsync(tenantId: string, storageKey: string): Promise<boolean> {
  try {
    await loadAndDecryptBackupArchiveAsync(tenantId, storageKey);
    return true;
  } catch {
    return false;
  }
}

export function loadAndDecryptBackupArchive(tenantId: string, storageKey: string): {
  archive: EncryptedBackupArchive;
  portable: PortableExportV2;
} {
  const dir = getBackupDir(tenantId);
  const fullPath = path.join(dir, path.basename(storageKey));
  if (!fs.existsSync(fullPath)) {
    throw new Error("ملف النسخة الاحتياطية غير موجود على التخزين");
  }
  const archive = JSON.parse(fs.readFileSync(fullPath, "utf8")) as EncryptedBackupArchive;
  const checkCipher = createHash("sha256").update(archive.payload.ciphertext, "utf8").digest("hex");
  if (checkCipher !== archive.ciphertextSha256) {
    throw new Error("عدم تطابق بصمة النص المشفر (ciphertextSha256)");
  }
  if (archive.wrappedKey.kmsProvider === "EXTERNAL_KMS" && (archive.wrappedKey as ExtendedWrappedDekEnvelope).externalCiphertext) {
    throw new Error("Use loadAndDecryptBackupArchiveAsync() for external KMS archives.");
  }
  const dek = decryptAes256Gcm(
    archive.wrappedKey.encryptedDek,
    (() => {
      const prevRaw = process.env.BACKUP_PREVIOUS_KEKS_JSON?.trim();
      const activeHex = process.env.BACKUP_KEK_HEX?.trim();
      const activeId = process.env.BACKUP_KMS_KEY_ID?.trim();
      if (prevRaw && archive.wrappedKey.keyId !== activeId) {
        const parsed = JSON.parse(prevRaw) as Record<string, string>;
        const prevHex = parsed[archive.wrappedKey.keyId];
        if (prevHex && /^[0-9a-f]{64}$/i.test(prevHex)) return Buffer.from(prevHex, "hex");
      }
      if (activeHex && /^[0-9a-f]{64}$/i.test(activeHex)) return Buffer.from(activeHex, "hex");
      return createHash("sha256").update(`backup-envelope-kek:${process.env.JWT_ACCESS_SECRET || "erpsys-local-dev-only-vault-seed"}`, "utf8").digest();
    })()
  );
  const decrypted = decryptAes256Gcm(archive.payload, dek);
  const checkPlain = createHash("sha256").update(decrypted).digest("hex");
  if (checkPlain !== archive.plaintextSha256) {
    throw new Error("عدم تطابق بصمة المحتوى الأصلي (plaintextSha256)");
  }
  const portable = JSON.parse(decrypted.toString("utf8")) as PortableExportV2;
  const compat = validateBackupCompatibility(portable);
  if (!compat.compatible) throw new Error(compat.reason || "نسخة غير متوافقة");
  return { archive, portable };
}

export function verifyBackupFileExistsAndDecrypts(tenantId: string, storageKey: string): boolean {
  try {
    loadAndDecryptBackupArchive(tenantId, storageKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Restores a portable V1/V2 backup payload into a target tenant in strict FK topological order.
 * Supports:
 * - `dryRun: true` (validates & computes expected counts without mutating DB)
 * - Clean recovery into a brand-new isolated tenant (`remapIdsToNewTenant: true` rewrites IDs cleanly so source & target can coexist in the same PostgreSQL DB during DR tests!)
 */
export async function restoreTenantBackupData(options: {
  targetTenantId: string;
  portable: PortableExportV2;
  dryRun?: boolean;
  remapIdsForIsolatedTest?: boolean;
  fallbackPasswordHash?: string;
}) {
  const compat = validateBackupCompatibility(options.portable);
  if (!compat.compatible) throw new Error(compat.reason || "نسخة غير متوافقة");

  const rawData = options.portable.data;
  const list = (key: string): Array<Record<string, unknown>> =>
    Array.isArray(rawData[key]) ? (rawData[key] as Array<Record<string, unknown>>) : [];

  const summary = {
    schemaVersion: options.portable.schemaVersion || "1.0.0",
    targetTenantId: options.targetTenantId,
    dryRun: Boolean(options.dryRun),
    restoredCounts: {} as Record<string, number>,
    sourceFinancialTotals: options.portable.financialTotals ?? null,
    restoredFinancialTotals: null as PortableExportV2["financialTotals"] | null,
  };

  if (options.dryRun) {
    for (const [k, v] of Object.entries(rawData)) {
      summary.restoredCounts[k] = Array.isArray(v) ? v.length : v ? 1 : 0;
    }
    return summary;
  }

  // UUID remapping allows restoring an archive into a brand-new isolated tenant side-by-side without PK collisions!
  const idMap = new Map<string, string>();
  const mapId = (orig: unknown): string => {
    if (typeof orig !== "string" || !orig) return orig as string;
    if (!options.remapIdsForIsolatedTest) return orig;
    let mapped = idMap.get(orig);
    if (!mapped) {
      mapped = randomUUID();
      idMap.set(orig, mapped);
    }
    return mapped;
  };
  const mapOptId = (orig: unknown): string | null =>
    orig === null || orig === undefined || orig === "" ? null : mapId(orig);

  const normalizeRow = (
    row: Record<string, unknown>,
    fkFields: string[] = [],
    optFkFields: string[] = []
  ) => {
    const out: Record<string, unknown> = { ...row };
    if ("id" in out && typeof out.id === "string") out.id = mapId(out.id);
    if ("tenantId" in out) out.tenantId = options.targetTenantId;
    for (const f of fkFields) if (out[f]) out[f] = mapId(out[f]);
    for (const f of optFkFields) out[f] = mapOptId(out[f]);
    return out;
  };

  // Pre-create ID map for all primary keys first so self-references (`parentId`) resolve consistently
  if (options.remapIdsForIsolatedTest) {
    for (const [k, v] of Object.entries(rawData)) {
      if (k === "permissions") continue;
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item && typeof item === "object" && "id" in item && typeof (item as { id?: unknown }).id === "string") {
            mapId((item as { id: string }).id);
          }
        }
      }
    }
  }

  // Ensure global Permission codes exist (non-destructive)
  const perms = list("permissions");
  for (const p of perms) {
    if (typeof p.code === "string") {
      await prisma.permission.upsert({
        where: { code: p.code },
        update: {},
        create: { code: p.code },
      });
    }
  }
  const dbPerms = await prisma.permission.findMany();
  const permIdByCode = new Map(dbPerms.map((p) => [p.code, p.id]));
  const srcPermCodeById = new Map(
    perms.map((p) => [String(p.id), String(p.code)])
  );

  await withTenant(options.targetTenantId, async (tx) => {
    const insertMany = async (
      key: string,
      modelName: string,
      rows: Array<Record<string, unknown>>,
      fkFields: string[] = [],
      optFkFields: string[] = [],
      transform?: (r: Record<string, unknown>) => Record<string, unknown>
    ) => {
      if (!rows.length) {
        summary.restoredCounts[key] = 0;
        return;
      }
      const mapped = rows.map((r) => {
        const base = normalizeRow(r, fkFields, optFkFields);
        return transform ? transform(base) : base;
      });
      const delegate = (tx as unknown as Record<string, { createMany: (args: { data: unknown[]; skipDuplicates: boolean }) => Promise<{ count: number }> }>)[modelName];
      const res = await delegate.createMany({ data: mapped, skipDuplicates: true });
      summary.restoredCounts[key] = res.count;
    };

    // Strict FK topological insertion order:
    await insertMany("orgUnits", "organizationUnit", list("orgUnits"), [], ["parentId"]);
    await insertMany("roles", "role", list("roles"));

    // RolePermission needs global Permission ID resolution
    const rpRows = list("rolePermissions");
    const rpMapped: Array<{ roleId: string; permissionId: string }> = [];
    for (const rp of rpRows) {
      const code = srcPermCodeById.get(String(rp.permissionId));
      const realPermId = code ? permIdByCode.get(code) : String(rp.permissionId);
      if (realPermId && rp.roleId) {
        rpMapped.push({ roleId: mapId(rp.roleId), permissionId: realPermId });
      }
    }
    if (rpMapped.length) {
      const res = await tx.rolePermission.createMany({ data: rpMapped, skipDuplicates: true });
      summary.restoredCounts.rolePermissions = res.count;
    } else {
      summary.restoredCounts.rolePermissions = 0;
    }

    await insertMany("users", "user", list("users"), ["roleId"], [], (r) => ({
      ...r,
      passwordHash:
        typeof r.passwordHash === "string" && r.passwordHash
          ? r.passwordHash
          : options.fallbackPasswordHash ?? `RESTORE_RESET_REQUIRED:${randomUUID()}`,
    }));

    await insertMany("parties", "party", list("parties"));
    await insertMany("contractorWorkRates", "contractorWorkRate", list("contractorWorkRates"), ["partyId"]);
    await insertMany("projects", "project", list("projects"), ["clientId"]);
    await insertMany("wbsNodes", "wbsNode", list("wbsNodes"), ["projectId"], ["parentId"]);
    await insertMany("materials", "material", list("materials"));
    await insertMany("brands", "brand", list("brands"));
    await insertMany("materialCategories", "materialCategory", list("materialCategories"), [], ["parentId"]);
    await insertMany("partyCategoryLinks", "partyCategoryLink", list("partyCategoryLinks"), ["partyId", "categoryId"]);
    await insertMany("materialSpecs", "materialSpec", list("materialSpecs"), ["categoryId"]);
    await insertMany("commercialProducts", "commercialProduct", list("commercialProducts"), ["specId", "brandId"]);
    await insertMany("supplierOffers", "supplierOffer", list("supplierOffers"), ["partyId", "productId", "specId"]);

    await insertMany("boqItems", "boqItem", list("boqItems"), ["projectId"], ["wbsId", "parentId"]);
    await insertMany("boqRevisions", "boqRevision", list("boqRevisions"), ["projectId"]);
    await insertMany("boqRevisionLines", "boqRevisionLine", list("boqRevisionLines"), ["revisionId", "boqItemId"]);
    await insertMany("boqTemplates", "boqTemplate", list("boqTemplates"));
    await insertMany("boqTemplateItems", "boqTemplateItem", list("boqTemplateItems"), ["templateId"]);
    await insertMany("measurementSheets", "measurementSheet", list("measurementSheets"), ["projectId", "boqItemId"]);
    await insertMany("rateAnalyses", "rateAnalysis", list("rateAnalyses"), ["boqId"]);

    await insertMany("contracts", "contract", list("contracts"), ["projectId", "partyId"]);
    await insertMany("variationOrders", "variationOrder", list("variationOrders"), ["contractId"]);
    await insertMany("ipcs", "ipc", list("ipcs"), ["contractId"]);
    await insertMany("ipcLines", "ipcLine", list("ipcLines"), ["ipcId", "boqId"]);

    await insertMany("purchaseOrders", "purchaseOrder", list("purchaseOrders"), ["projectId", "partyId"]);
    await insertMany("poLines", "poLine", list("poLines"), ["poId"]);
    await insertMany("goodsReceipts", "goodsReceipt", list("goodsReceipts"), ["poLineId"]);
    await insertMany("stockMoves", "stockMove", list("stockMoves"), ["projectId"], ["grnId"]);
    await insertMany("apInvoices", "apInvoice", list("apInvoices"), ["poId", "partyId"]);
    await insertMany("apInvoiceLines", "apInvoiceLine", list("apInvoiceLines"), ["apInvoiceId", "poLineId"]);

    await insertMany("costLedger", "costLedger", list("costLedger"), ["projectId"]);
    await insertMany("cashflows", "cashflow", list("cashflows"), ["projectId"]);
    await insertMany("dailyReports", "dailyReport", list("dailyReports"), ["projectId"]);
    await insertMany("rfis", "rfi", list("rfis"), ["projectId"]);
    await insertMany("ncrs", "ncr", list("ncrs"), ["projectId"]);
    await insertMany("hseIncidents", "hseIncident", list("hseIncidents"), ["projectId"]);
    await insertMany("documents", "document", list("documents"), ["projectId"]);

    // Restore binary attachment objects & DocumentAttachment rows preserving FK & SHA-256 integrity
    const attRows = list("documentAttachments");
    const blobByOrigId = new Map<string, PortableAttachmentBlob>(
      (options.portable.binaryAttachments ?? []).map((b) => [b.attachmentId, b])
    );
    const restoredAttRows: Array<Record<string, unknown>> = [];
    for (const row of attRows) {
      const origId = String(row.id ?? "");
      const mappedId = mapId(origId);
      const mappedDocId = mapId(String(row.documentId ?? ""));
      const blob = blobByOrigId.get(origId);
      let storageKey = String(row.storageKey ?? "");
      if (blob) {
        const bytes = Buffer.from(blob.contentBase64, "base64");
        const actualSha = createHash("sha256").update(bytes).digest("hex");
        if (actualSha.toLowerCase() !== blob.sha256.toLowerCase()) {
          throw new Error(`BACKUP_ATTACHMENT_CORRUPTED:${blob.filename}`);
        }
        const stored = await storeDocumentAttachmentObject({
          tenantId: options.targetTenantId,
          documentId: mappedDocId,
          attachmentId: mappedId,
          extension: blob.extension,
          mimeType: blob.mimeType,
          bytes,
        });
        storageKey = stored.storageKey;
      }
      restoredAttRows.push({
        ...normalizeRow(row, ["documentId"]),
        id: mappedId,
        documentId: mappedDocId,
        storageKey,
      });
    }
    if (restoredAttRows.length) {
      const attRes = await tx.documentAttachment.createMany({
        data: restoredAttRows as unknown as Prisma.DocumentAttachmentCreateManyInput[],
        skipDuplicates: true,
      });
      summary.restoredCounts.documentAttachments = attRes.count;
    } else {
      summary.restoredCounts.documentAttachments = 0;
    }

    await insertMany("projectSpaces", "projectSpace", list("projectSpaces"), ["projectId"]);
    await insertMany("spaceOpenings", "spaceOpening", list("spaceOpenings"), ["spaceId"]);
    await insertMany("finishSystems", "finishSystem", list("finishSystems"));
    await insertMany("finishSystemLayers", "finishSystemLayer", list("finishSystemLayers"), ["finishSystemId", "specId"], ["productId"]);
    await insertMany("quantityEstimateLines", "quantityEstimateLine", list("quantityEstimateLines"), ["projectId", "specId"], ["spaceId", "boqItemId", "productId", "supplierOfferId"]);
    await insertMany("scheduleActivities", "scheduleActivity", list("scheduleActivities"), ["projectId"], ["wbsId"]);

    await insertMany("auditLogs", "auditLog", list("auditLogs"), [], ["userId"]);
    await insertMany("notifications", "notification", list("notifications"), ["userId"]);
    await insertMany("usageMetrics", "usageMetric", list("usageMetrics"));
    await insertMany("customerUpdateRequests", "customerUpdateRequest", list("customerUpdateRequests"));
    await insertMany("customerMigrationRequests", "customerMigrationRequest", list("customerMigrationRequests"));
    await insertMany("customerRecoveryRequests", "customerRecoveryRequest", list("customerRecoveryRequests"));
    await insertMany("customerSupportTickets", "customerSupportTicket", list("customerSupportTickets"));

    // Recompute financial totals directly from restored PostgreSQL rows for reconciliation!
    const [rProjects, rBoq, rIpcs, rAp] = await Promise.all([
      tx.project.findMany({ where: { tenantId: options.targetTenantId }, select: { contractValue: true } }),
      tx.boqItem.findMany({ where: { tenantId: options.targetTenantId }, select: { totalAmount: true } }),
      tx.ipc.findMany({ where: { tenantId: options.targetTenantId }, select: { netAmount: true } }),
      tx.apInvoice.findMany({ where: { tenantId: options.targetTenantId }, select: { grossAmount: true } }),
    ]);

    summary.restoredFinancialTotals = {
      projectsContractValue: sumNum(rProjects as unknown as Array<Record<string, unknown>>, "contractValue"),
      boqTotalAmount: sumNum(rBoq as unknown as Array<Record<string, unknown>>, "totalAmount"),
      ipcsNetAmount: sumNum(rIpcs as unknown as Array<Record<string, unknown>>, "netAmount"),
      apInvoicesGrossAmount: sumNum(rAp as unknown as Array<Record<string, unknown>>, "grossAmount"),
    };

    // Optional tenant settings restore (non-destructive merge)
    if (rawData.tenant && typeof rawData.tenant === "object") {
      const tObj = rawData.tenant as Record<string, unknown>;
      if (tObj.settingsJson) {
        await tx.tenant.update({
          where: { id: options.targetTenantId },
          data: { settingsJson: tObj.settingsJson as Prisma.InputJsonValue },
        });
      }
    }
  });

  return summary;
}
