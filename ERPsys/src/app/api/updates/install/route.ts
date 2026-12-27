import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { executeUpdateInstallation } from "@/lib/updates/manager";
import { sanitizeText } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as { version?: string; confirmInstall?: boolean };
    const version = sanitizeText(String(body.version ?? ""), 30);

    if (!version || body.confirmInstall !== true) {
      return NextResponse.json(
        { error: "تثبيت التحديث يتطلب رقم الإصدار وتأكيداً صريحاً (confirmInstall: true)." },
        { status: 400 }
      );
    }

    const result = await executeUpdateInstallation(tenantId, version, userId);

    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "SoftwareUpdateInstall",
        entityId: version,
        diffJson: {
          status: result.status,
          preUpdateBackupId: result.preUpdateBackupId,
          migrationCompleted: result.migrationCompleted,
        },
      })
    );

    const httpCode = result.status === "APPLIED" ? 200 : 500;
    return NextResponse.json(result, { status: httpCode });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تنفيذ تثبيت التحديث", "POST /api/updates/install");
  }
}
