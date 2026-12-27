import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { readVerifiedAttachmentObject } from "@/lib/documents/storage";
import { getActiveAttachmentStorageAdapter } from "@/lib/backup/storage";
import { buildThumbnailStorageKey } from "@/lib/documents/image-optimize";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const { id: documentId, attachmentId } = await context.params;
    const isThumb = req.nextUrl.searchParams.get("variant") === "thumb";

    const meta = await withTenant(tenantId, (tx) =>
      tx.documentAttachment.findFirst({
        where: { id: attachmentId, documentId, tenantId },
      })
    );
    if (!meta) {
      return NextResponse.json({ error: "المرفق غير موجود" }, { status: 404 });
    }

    const etag = isThumb ? `"${meta.sha256}-thumb"` : `"${meta.sha256}"`;
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": isThumb
            ? "private, max-age=86400, immutable"
            : "private, max-age=3600",
        },
      });
    }

    if (isThumb) {
      const adapter = getActiveAttachmentStorageAdapter();
      try {
        const thumbBytes = await adapter.getObject(buildThumbnailStorageKey(meta.storageKey));
        return new NextResponse(new Uint8Array(thumbBytes), {
          headers: {
            "Content-Type": "image/webp",
            "Content-Length": String(thumbBytes.length),
            "X-Content-Type-Options": "nosniff",
            ETag: etag,
            "Cache-Control": "private, max-age=86400, immutable",
          },
        });
      } catch {
        // Fall through to full verified attachment if thumbnail doesn't exist
      }
    }

    const bytes = await readVerifiedAttachmentObject(meta.storageKey, meta.sha256);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": meta.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${meta.filename.replace(/"/g, "")}"`,
        "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff",
        "X-Attachment-SHA256": meta.sha256,
        ETag: etag,
        "Cache-Control": "private, max-age=3600",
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
