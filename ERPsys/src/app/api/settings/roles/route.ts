import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission, SYSTEM_PERMISSIONS } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const [roles, permissions] = await withTenant(tenantId, async (tx) =>
      Promise.all([
        tx.role.findMany({
          where: { tenantId },
          include: {
            permissions: { include: { permission: true } },
            _count: { select: { users: true } },
          },
          orderBy: { name: "asc" },
        }),
        tx.permission.findMany({ orderBy: { code: "asc" } }),
      ])
    );
    return NextResponse.json({
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        usersCount: r._count.users,
        permissions: r.permissions.map((p) => p.permission.code),
      })),
      availablePermissions: permissions.length
        ? permissions.map((p) => p.code)
        : [...SYSTEM_PERMISSIONS],
    });
  } catch (error) {
    return handleApiError(error, "تعذر جلب الأدوار والصلاحيات", "GET /api/settings/roles");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const body = (await req.json()) as Record<string, unknown>;
    const name = sanitizeString(String(body.name ?? ""), 60);
    const permCodes = Array.isArray(body.permissions)
      ? body.permissions.map((p) => String(p))
      : [];
    if (!name) return NextResponse.json({ error: "اسم الدور مطلوب" }, { status: 400 });

    const created = await withTenant(tenantId, async (tx) => {
      const role = await tx.role.create({ data: { tenantId, name } });
      const perms = await tx.permission.findMany({ where: { code: { in: permCodes } } });
      if (perms.length) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
      await recordAuditLog(tx, { tenantId, userId, action: "CREATE", entity: "Role", entityId: role.id, diffJson: { name, permissions: permCodes } });
      return { id: role.id, name: role.name, usersCount: 0, permissions: perms.map((p) => p.code) };
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء الدور", "POST /api/settings/roles");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const body = (await req.json()) as Record<string, unknown>;
    const id = sanitizeString(String(body.id ?? ""), 64);
    const permCodes = Array.isArray(body.permissions) ? body.permissions.map((p) => String(p)) : [];
    if (!id) return NextResponse.json({ error: "معرف الدور مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const role = await tx.role.findFirst({ where: { id, tenantId } });
      if (!role) return null;
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      const perms = await tx.permission.findMany({ where: { code: { in: permCodes } } });
      if (perms.length) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
      await recordAuditLog(tx, { tenantId, userId, action: "UPDATE", entity: "Role", entityId: role.id, diffJson: { permissions: perms.map((p) => p.code) } });
      return { id: role.id, name: role.name, permissions: perms.map((p) => p.code) };
    });

    if (!updated) return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, "تعذر تحديث صلاحيات الدور", "PATCH /api/settings/roles");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (!id) return NextResponse.json({ error: "معرف الدور مطلوب" }, { status: 400 });
    const result = await withTenant(tenantId, async (tx) => {
      const role = await tx.role.findFirst({ where: { id, tenantId }, include: { _count: { select: { users: true } } } });
      if (!role) return "NOT_FOUND";
      if (role.name === "SystemAdmin" || role._count.users > 0) return "IN_USE";
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.role.delete({ where: { id } });
      await recordAuditLog(tx, { tenantId, userId, action: "DELETE", entity: "Role", entityId: id });
      return "OK";
    });
    if (result === "NOT_FOUND") return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    if (result === "IN_USE") return NextResponse.json({ error: "لا يمكن حذف دور مرتبط بمستخدمين أو دور SystemAdmin" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "تعذر حذف الدور", "DELETE /api/settings/roles");
  }
}
