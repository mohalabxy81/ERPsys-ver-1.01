import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import {
  restoreTenantBackupData,
  validateBackupCompatibility,
  type PortableExportV2,
} from "@/lib/backup/engine";

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const rawText = await req.text();
    if (!rawText || Buffer.byteLength(rawText, "utf8") > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "حجم ملف الاستيراد يجب ألا يتجاوز 25 ميجابايت" },
        { status: 400 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      portable?: PortableExportV2;
      dryRun?: boolean;
      confirmImport?: boolean;
    };
    const portable = parsed.portable ?? (parsed as unknown as PortableExportV2);
    const dryRun = parsed.dryRun !== false;

    const compat = validateBackupCompatibility(portable);
    if (!compat.compatible) {
      return NextResponse.json({ error: compat.reason || "صيغة ملف غير متوافقة" }, { status: 400 });
    }
    if (!dryRun && parsed.confirmImport !== true) {
      return NextResponse.json(
        { error: "الاستيراد الفعلي يتطلب تأكيداً صريحاً (confirmImport: true)." },
        { status: 400 }
      );
    }
    if (!dryRun) {
      await requireRecentMfaStepUp(tenantId, userId);
    }

    const result = await restoreTenantBackupData({
      targetTenantId: tenantId,
      portable,
      dryRun,
    });

    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "IMPORT",
        entity: "PortableDataImport",
        entityId: tenantId,
        diffJson: { dryRun, schemaVersion: result.schemaVersion, restoredCounts: result.restoredCounts },
      })
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return handleApiError(error, "تعذر استيراد البيانات المنقولة", "POST /api/migration/import");
  }
}
