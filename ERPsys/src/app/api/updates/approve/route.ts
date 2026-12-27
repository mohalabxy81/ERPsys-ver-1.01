import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { approveUpdateWithPreBackup } from "@/lib/updates/manager";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as { version?: string; explicitApproval?: boolean };
    const version = sanitizeString(String(body.version ?? ""), 30);
    if (!version || body.explicitApproval !== true) {
      return NextResponse.json(
        { error: "يتطلب التحديث موافقة صريحة من مدير النظام وتحديد رقم الإصدار (لا يوجد تحديث صامت)." },
        { status: 400 }
      );
    }

    const updated = await approveUpdateWithPreBackup(tenantId, version, userId);
    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "APPROVE",
        entity: "SoftwareUpdate",
        entityId: updated.id,
        diffJson: { version, preUpdateBackupId: updated.preUpdateBackupId },
      })
    );
    return NextResponse.json({
      ok: true,
      update: updated,
      message: "تم اعتماد التحديث وأخذ نسخة احتياطية مشفّرة إلزامية بنجاح.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message.includes("توقيع")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return handleApiError(error, "تعذر اعتماد التحديث", "POST /api/updates/approve");
  }
}
