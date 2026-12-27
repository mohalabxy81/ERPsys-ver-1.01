import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { deleteAttachmentObject } from "@/lib/documents/storage";
import { buildThumbnailStorageKey } from "@/lib/documents/image-optimize";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { id: documentId, attachmentId } = await context.params;

    const deleted = await withTenant(tenantId, async (tx) => {
      const existing = await tx.documentAttachment.findFirst({
        where: { id: attachmentId, documentId, tenantId },
      });
      if (!existing) return null;
      await tx.documentAttachment.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "DocumentAttachment",
        entityId: existing.id,
        diffJson: { documentId, filename: existing.filename, version: existing.version },
      });
      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "المرفق غير موجود" }, { status: 404 });
    }
    await deleteAttachmentObject(deleted.storageKey).catch(() => {});
    await deleteAttachmentObject(buildThumbnailStorageKey(deleted.storageKey)).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "تعذر حذف المرفق", "DELETE /api/field/documents/[id]/attachments/[attachmentId]");
  }
}
