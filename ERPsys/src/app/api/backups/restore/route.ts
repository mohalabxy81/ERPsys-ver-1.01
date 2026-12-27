import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { loadAndDecryptBackupArchiveAsync, restoreTenantBackupData } from "@/lib/backup/engine";
import { sanitizeText } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as {
      backupId?: string;
      dryRun?: boolean;
      confirmRestore?: boolean;
    };
    const backupId = sanitizeText(String(body.backupId ?? ""), 64);
    const dryRun = body.dryRun !== false;

    if (!backupId) {
      return NextResponse.json({ error: "معرف النسخة الاحتياطية مطلوب" }, { status: 400 });
    }
    if (!dryRun && body.confirmRestore !== true) {
      return NextResponse.json(
        { error: "الاستعادة الفعلية تتطلب تأكيداً صريحاً (confirmRestore: true)." },
        { status: 400 }
      );
    }
    if (!dryRun) {
      await requireRecentMfaStepUp(tenantId, userId);
    }

    const record = await withTenant(tenantId, (tx) =>
      tx.customerBackupRecord.findFirst({
        where: { id: backupId, tenantId, verificationStatus: "VERIFIED" },
      })
    );
    if (!record) {
      return NextResponse.json({ error: "النسخة الاحتياطية غير موجودة أو غير موثقة" }, { status: 404 });
    }

    const { portable } = await loadAndDecryptBackupArchiveAsync(tenantId, record.storageKey);
    const result = await restoreTenantBackupData({
      targetTenantId: tenantId,
      portable,
      dryRun,
    });

    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: dryRun ? "UPDATE" : "APPROVE",
        entity: "BackupRestore",
        entityId: backupId,
        diffJson: { dryRun, schemaVersion: result.schemaVersion },
      })
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return handleApiError(error, "تعذر تنفيذ استعادة النسخة الاحتياطية", "POST /api/backups/restore");
  }
}
