import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import {
  BACKUP_MODEL_COVERAGE_MATRIX,
  checkBackupStorageHealthAsync,
  createVerifiedEncryptedBackup,
  reconcileWeeklyBackups,
} from "@/lib/backup/engine";

// Backups ALWAYS remain permitted regardless of license expiry!
export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const [records, reconciliation, storageHealth] = await Promise.all([
      withTenant(tenantId, (tx) =>
        tx.customerBackupRecord.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 30,
        })
      ),
      reconcileWeeklyBackups(tenantId).catch(() => null),
      checkBackupStorageHealthAsync(),
    ]);
    const activeWeekly = records.find((r) => r.backupType === "WEEKLY" && r.isActiveRecovery) ?? null;

    const matrixValues = Object.values(BACKUP_MODEL_COVERAGE_MATRIX);
    const coverageSummary = {
      totalModels: matrixValues.length,
      included: matrixValues.filter((v) => v === "INCLUDED").length,
      globalReference: matrixValues.filter((v) => v === "GLOBAL_REFERENCE").length,
      metadataOnly: matrixValues.filter((v) => v === "METADATA_ONLY_NO_BINARY_BLOB").length,
      excludedSecrets: matrixValues.filter((v) => v === "EXCLUDED_SESSION_SECRET").length,
    };

    return NextResponse.json({
      policy: {
        encryptionAlgorithm: "AES-256-GCM",
        envelopeEncryption: true,
        weeklyRecoveryRetainCount: 1,
        mandatoryPreUpdateBackup: true,
        vendorCanDecrypt: false,
      },
      storageHealth,
      coverageSummary,
      reconciliation,
      activeWeekly,
      records,
    });
  } catch (error) {
    return handleApiError(error, "تعذر جلب حالة النسخ الاحتياطي", "GET /api/backups/status");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json().catch(() => ({}))) as { backupType?: string };
    const rawType = String(body.backupType ?? "WEEKLY").toUpperCase();
    const backupType =
      rawType === "DAILY" || rawType === "PRE_UPDATE" ? rawType : "WEEKLY";

    const record = await createVerifiedEncryptedBackup({
      tenantId,
      backupType,
      createdBy: userId,
    });

    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "EncryptedBackup",
        entityId: record.id,
        diffJson: { backupType, sizeBytes: record.sizeBytes, kmsKeyId: record.kmsKeyId },
      })
    );

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء النسخة الاحتياطية المشفّرة", "POST /api/backups/status");
  }
}
