import { withTenant } from "@/lib/prisma";
import {
  ForbiddenError,
  getSessionContext,
  type SessionContext,
} from "@/lib/tenant";

export const SYSTEM_ROLES = [
  "SystemAdmin",
  "ProjectManager",
  "SiteEngineer",
  "Procurement",
  "Accountant",
] as const;

export const SYSTEM_PERMISSIONS = [
  "projects:read",
  "projects:write",
  "boq:read",
  "boq:write",
  "boq:review",
  "boq:approve",
  "parties:read",
  "parties:write",
  "procurement:read",
  "procurement:write",
  "inventory:read",
  "inventory:write",
  "commercial:read",
  "commercial:write",
  "commercial:approve",
  "finance:read",
  "finance:write",
  "audit:read",
  "admin:manage",
] as const;

export type PermissionCode = (typeof SYSTEM_PERMISSIONS)[number];

export const ROLE_PERMISSIONS_MAP: Record<
  (typeof SYSTEM_ROLES)[number],
  readonly PermissionCode[]
> = {
  SystemAdmin: SYSTEM_PERMISSIONS,
  ProjectManager: [
    "projects:read",
    "projects:write",
    "boq:read",
    "boq:write",
    "boq:review",
    "boq:approve",
    "parties:read",
    "procurement:read",
    "inventory:read",
    "commercial:read",
    "commercial:write",
    "commercial:approve",
    "finance:read",
    "audit:read",
  ],
  SiteEngineer: [
    "projects:read",
    "boq:read",
    "boq:write",
    "procurement:read",
    "inventory:read",
    "inventory:write",
  ],
  Procurement: [
    "projects:read",
    "boq:read",
    "parties:read",
    "parties:write",
    "procurement:read",
    "procurement:write",
    "inventory:read",
    "inventory:write",
    "commercial:read",
  ],
  Accountant: [
    "projects:read",
    "boq:read",
    "parties:read",
    "procurement:read",
    "commercial:read",
    "commercial:approve",
    "finance:read",
    "finance:write",
    "audit:read",
  ],
};

/**
 * DB-driven RBAC check inside tenant RLS context.
 */
export async function hasPermission(
  tenantId: string,
  roleId: string,
  permissionCode: PermissionCode
): Promise<boolean> {
  if (!roleId) return false;
  return withTenant(tenantId, async (tx) => {
    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId },
      include: {
        permissions: {
          include: { permission: true },
        },
      },
    });
    if (!role) return false;
    if (role.name === "SystemAdmin") return true;
    return role.permissions.some((rp) => rp.permission.code === permissionCode);
  });
}

/**
 * Requires an authenticated session AND the specified RBAC permission.
 * Throws `UnauthorizedError` (401) or `ForbiddenError` (403).
 */
export async function requirePermission(
  permissionCode: PermissionCode
): Promise<SessionContext> {
  const session = await getSessionContext();
  const allowed = await hasPermission(
    session.tenantId,
    session.roleId,
    permissionCode
  );
  if (!allowed) {
    throw new ForbiddenError();
  }
  return session;
}
