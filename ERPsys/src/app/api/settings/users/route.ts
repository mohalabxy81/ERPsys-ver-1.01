import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const users = await withTenant(tenantId, (tx) =>
      tx.user.findMany({
        where: { tenantId, deletedAt: null },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          isActive: true,
          roleId: true,
          role: { select: { id: true, name: true } },
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "asc" },
      })
    );
    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error, "تعذر جلب المستخدمين", "GET /api/settings/users");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const body = (await req.json()) as Record<string, unknown>;
    const email = sanitizeString(String(body.email ?? ""), 160).toLowerCase();
    const username = sanitizeString(String(body.username ?? ""), 60).toLowerCase();
    const fullName = sanitizeString(String(body.fullName ?? ""), 120);
    const password = String(body.password ?? "");
    const roleId = sanitizeString(String(body.roleId ?? ""), 64);

    if (!email || !username || !fullName || !roleId || password.length < 10) {
      return NextResponse.json(
        { error: "جميع الحقول مطلوبة وكلمة المرور لا تقل عن 10 أحرف" },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);
    const created = await withTenant(tenantId, async (tx) => {
      const role = await tx.role.findFirst({ where: { id: roleId, tenantId } });
      if (!role) throw new Error("ROLE_NOT_FOUND");
      const user = await tx.user.create({
        data: { tenantId, roleId, email, username, fullName, passwordHash, isActive: true },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          isActive: true,
          roleId: true,
          role: { select: { id: true, name: true } },
          createdAt: true,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "User",
        entityId: user.id,
        diffJson: { email, username, role: role.name },
      });
      return user;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ROLE_NOT_FOUND") {
      return NextResponse.json({ error: "الدور غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إنشاء المستخدم", "POST /api/settings/users");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const body = (await req.json()) as Record<string, unknown>;
    const id = sanitizeString(String(body.id ?? ""), 64);
    if (!id) return NextResponse.json({ error: "معرف المستخدم مطلوب" }, { status: 400 });

    const data: Record<string, unknown> = {};
    if (body.fullName) data.fullName = sanitizeString(String(body.fullName), 120);
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;
    if (body.roleId) data.roleId = sanitizeString(String(body.roleId), 64);
    if (typeof body.newPassword === "string" && body.newPassword.length >= 10) {
      data.passwordHash = await hashPassword(body.newPassword);
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.user.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) return null;
      if (id === userId && data.isActive === false) {
        throw new Error("SELF_DISABLE");
      }
      const next = await tx.user.update({
        where: { id },
        data,
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          isActive: true,
          roleId: true,
          role: { select: { id: true, name: true } },
        },
      });
      // Revoke active refresh sessions when disabling user or resetting password
      if (data.isActive === false || data.passwordHash) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "User",
        entityId: id,
        diffJson: {
          isActive: typeof data.isActive === "boolean" ? data.isActive : null,
          roleChanged: Boolean(data.roleId),
          passwordReset: Boolean(data.passwordHash),
        },
      });
      return next;
    });

    if (!updated) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "SELF_DISABLE") {
      return NextResponse.json({ error: "لا يمكنك تعطيل حسابك الحالي" }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث المستخدم", "PATCH /api/settings/users");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(tenantId, userId);
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (!id) return NextResponse.json({ error: "معرف المستخدم مطلوب" }, { status: 400 });
    if (id === userId) return NextResponse.json({ error: "لا يمكنك حذف حسابك الحالي" }, { status: 400 });

    const ok = await withTenant(tenantId, async (tx) => {
      const existing = await tx.user.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) return false;
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.user.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
      await recordAuditLog(tx, { tenantId, userId, action: "DELETE", entity: "User", entityId: id });
      return true;
    });
    if (!ok) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "تعذر حذف المستخدم", "DELETE /api/settings/users");
  }
}
