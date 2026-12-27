import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const branches = await withTenant(tenantId, (tx) =>
      tx.organizationUnit.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: { code: "asc" },
      })
    );
    return NextResponse.json(branches);
  } catch (error) {
    return handleApiError(error, "تعذر جلب الفروع", "GET /api/settings/branches");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as Record<string, unknown>;
    const code = sanitizeString(String(body.code ?? ""), 30).toUpperCase();
    const name = sanitizeString(String(body.name ?? ""), 120);
    const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
    if (!code || !name) {
      return NextResponse.json({ error: "الكود والاسم مطلوبان" }, { status: 400 });
    }
    const branch = await withTenant(tenantId, async (tx) => {
      const created = await tx.organizationUnit.create({
        data: { tenantId, code, name, parentId },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "OrganizationUnit",
        entityId: created.id,
        diffJson: { code, name },
      });
      return created;
    });
    return NextResponse.json(branch, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إضافة الفرع", "POST /api/settings/branches");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as Record<string, unknown>;
    const id = sanitizeString(String(body.id ?? ""), 64);
    const name = sanitizeString(String(body.name ?? ""), 120);
    if (!id || !name) return NextResponse.json({ error: "المعرف والاسم مطلوبان" }, { status: 400 });
    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.organizationUnit.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) return null;
      const next = await tx.organizationUnit.update({ where: { id }, data: { name } });
      await recordAuditLog(tx, { tenantId, userId, action: "UPDATE", entity: "OrganizationUnit", entityId: id, diffJson: { name } });
      return next;
    });
    if (!updated) return NextResponse.json({ error: "الفرع غير موجود" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, "تعذر تعديل الفرع", "PATCH /api/settings/branches");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (!id) return NextResponse.json({ error: "المعرف مطلوب" }, { status: 400 });
    const removed = await withTenant(tenantId, async (tx) => {
      const existing = await tx.organizationUnit.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) return null;
      await tx.organizationUnit.update({ where: { id }, data: { deletedAt: new Date() } });
      await recordAuditLog(tx, { tenantId, userId, action: "DELETE", entity: "OrganizationUnit", entityId: id });
      return true;
    });
    if (!removed) return NextResponse.json({ error: "الفرع غير موجود" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "تعذر حذف الفرع", "DELETE /api/settings/branches");
  }
}
