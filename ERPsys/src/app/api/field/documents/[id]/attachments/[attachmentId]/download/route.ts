import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { readVerifiedAttachmentObject } from "@/lib/documents/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const { id: documentId, attachmentId } = await context.params;

    const meta = await withTenant(tenantId, (tx) =>
      tx.documentAttachment.findFirst({
        where: { id: attachmentId, documentId, tenantId },
      })
    );
    if (!meta) {
      return NextResponse.json({ error: "المرفق غير موجود" }, { status: 404 });
    }

    const bytes = await readVerifiedAttachmentObject(meta.storageKey, meta.sha256);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": meta.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${meta.filename.replace(/"/g, "")}"`,
        "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff",
        "X-Attachment-SHA256": meta.sha256,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ATTACHMENT_INTEGRITY_MISMATCH") {
      return NextResponse.json(
        { error: "تعذر تنزيل المرفق: عدم تطابق بصمة SHA-256 (الملف قد يكون تالفاً)." },
        { status: 500 }
      );
    }
    return handleApiError(error, "تعذر تنزيل المرفق", "GET /api/field/documents/[id]/attachments/[attachmentId]/download");
  }
}
