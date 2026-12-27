import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const pagination = parsePaginationParams(req.nextUrl.searchParams, {
      defaultLimit: 50,
      maxLimit: 100,
    });
    const docs = await withTenant(tenantId, (tx) =>
      tx.document.findMany({
        orderBy: [{ docNumber: "asc" }, { id: "asc" }],
        ...buildCursorArgs(pagination),
        include: { project: { select: { code: true, name: true } } },
      })
    );
    const page = slicePaginatedRows(docs, pagination.limit);
    return NextResponse.json(page.items, { headers: page.headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب الوثائق والمخططات (CDE)", "GET /api/field/documents error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, docNumber, title, cdeState, revision } = await req.json();

    if (!projectId || !docNumber || !title) {
      return NextResponse.json({ error: "المشروع ورقم الوثيقة والعنوان مطلوبة" }, { status: 400 });
    }

    const doc = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.document.create({
        data: {
          tenantId,
          projectId,
          docNumber: String(docNumber).trim(),
          title: String(title).trim(),
          cdeState: cdeState || "WIP",
          revision: revision || "P01",
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Document",
        entityId: created.id,
        diffJson: { projectId, docNumber: created.docNumber, cdeState: created.cdeState },
      });

      return created;
    });

    return NextResponse.json(doc, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تسجيل الوثيقة", "POST /api/field/documents error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { documentId, title, cdeState, revision } = await req.json();
    if (!documentId) return NextResponse.json({ error: "documentId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.document.findFirst({ where: { id: documentId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.document.update({
        where: { id: existing.id },
        data: {
          title: title !== undefined ? String(title).trim() : existing.title,
          cdeState: cdeState !== undefined ? String(cdeState).trim().toUpperCase() : existing.cdeState,
          revision: revision !== undefined ? String(revision).trim() : existing.revision,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Document",
        entityId: existing.id,
        diffJson: { cdeState: next.cdeState, revision: next.revision },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الوثيقة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث الوثيقة", "PATCH /api/field/documents error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const documentId = req.nextUrl.searchParams.get("documentId");
    if (!documentId) return NextResponse.json({ error: "documentId مطلوب" }, { status: 400 });
    await withTenant(tenantId, async (tx) => {
      const existing = await tx.document.findFirst({ where: { id: documentId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.document.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Document",
        entityId: existing.id,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "الوثيقة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف الوثيقة", "DELETE /api/field/documents error");
  }
}

