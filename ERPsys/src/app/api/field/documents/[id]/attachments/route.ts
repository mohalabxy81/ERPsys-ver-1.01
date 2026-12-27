import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import {
  scanBufferWithClamAv,
  storeDocumentAttachmentObject,
  validateAttachmentContent,
} from "@/lib/documents/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const { id: documentId } = await context.params;

    const list = await withTenant(tenantId, async (tx) => {
      const doc = await tx.document.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) return null;
      return tx.documentAttachment.findMany({
        where: { tenantId, documentId },
        orderBy: { version: "desc" },
        select: {
          id: true,
          version: true,
          filename: true,
          mimeType: true,
          extension: true,
          sizeBytes: true,
          sha256: true,
          scanStatus: true,
          uploadedBy: true,
          createdAt: true,
        },
      });
    });

    if (list === null) {
      return NextResponse.json({ error: "الوثيقة غير موجودة" }, { status: 404 });
    }
    return NextResponse.json(list);
  } catch (error) {
    return handleApiError(error, "تعذر جلب مرفقات الوثيقة", "GET /api/field/documents/[id]/attachments");
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { id: documentId } = await context.params;

    const doc = await withTenant(tenantId, (tx) =>
      tx.document.findFirst({ where: { id: documentId, tenantId } })
    );
    if (!doc) {
      return NextResponse.json({ error: "الوثيقة غير موجودة" }, { status: 404 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "ملف المرفق مطلوب (field: file)." }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const validation = validateAttachmentContent(file.name, bytes);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.reason }, { status: 400 });
    }

    const scan = await scanBufferWithClamAv(bytes);
    if (scan.status === "INFECTED") {
      await withTenant(tenantId, (tx) =>
        recordAuditLog(tx, {
          tenantId,
          userId,
          action: "DELETE",
          entity: "DocumentAttachmentBlockedMalware",
          entityId: documentId,
          diffJson: { filename: validation.sanitizedFilename, detail: scan.detail },
        })
      );
      return NextResponse.json(
        { error: "تم رفض الملف بعد اكتشاف محتوى ضار أثناء الفحص الأمني." },
        { status: 422 }
      );
    }

    if (
      process.env.MALWARE_SCAN_REQUIRED?.toLowerCase() === "true" &&
      scan.status !== "CLEAN"
    ) {
      return NextResponse.json(
        { error: "فحص البرمجيات الخبيثة إلزامي لكن خدمة ClamAV غير متاحة حالياً." },
        { status: 503 }
      );
    }

    const attachmentId = randomUUID();
    const stored = await storeDocumentAttachmentObject({
      tenantId,
      documentId,
      attachmentId,
      extension: validation.extension,
      mimeType: file.type || "application/octet-stream",
      bytes,
    });

    const created = await withTenant(tenantId, async (tx) => {
      const latest = await tx.documentAttachment.findFirst({
        where: { tenantId, documentId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const nextVersion = (latest?.version ?? 0) + 1;

      const row = await tx.documentAttachment.create({
        data: {
          id: attachmentId,
          tenantId,
          documentId,
          version: nextVersion,
          filename: validation.sanitizedFilename,
          mimeType: file.type || "application/octet-stream",
          extension: validation.extension,
          sizeBytes: bytes.length,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          scanStatus: scan.status,
          uploadedBy: userId,
        },
        select: {
          id: true,
          version: true,
          filename: true,
          mimeType: true,
          extension: true,
          sizeBytes: true,
          sha256: true,
          scanStatus: true,
          uploadedBy: true,
          createdAt: true,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "DocumentAttachment",
        entityId: row.id,
        diffJson: { documentId, version: nextVersion, sha256: stored.sha256, scanStatus: scan.status },
      });
      return row;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر رفع المرفق", "POST /api/field/documents/[id]/attachments");
  }
}
