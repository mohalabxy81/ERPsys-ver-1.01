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
 * Loads the full set of RBAC permission codes granted to a role in a single query.
 * Avoids N+1 lookups when guarding multi-entity endpoints like global search.
 */
export async function getRolePermissionSet(
  tenantId: string,
  roleId: string
): Promise<Set<string>> {
  if (!roleId) return new Set();
  return withTenant(tenantId, async (tx) => {
    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId },
      select: {
        name: true,
        permissions: {
          select: { permission: { select: { code: true } } },
        },
      },
    });
    if (!role) return new Set<string>();
    if (role.name === "SystemAdmin") {
      return new Set<string>(SYSTEM_PERMISSIONS);
    }
    return new Set(role.permissions.map((rp) => rp.permission.code));
  });
}

/**
 * Pure helper for filtering search/read scopes by role permission set.
 */
export function hasAnyPermission(
  permSet: ReadonlySet<string>,
  required: PermissionCode
): boolean {
  return permSet.has(required);
}

/**
 * DB-driven RBAC check inside tenant RLS context.
 */
export async function hasPermission(
  tenantId: string,
  roleId: string,
  permissionCode: PermissionCode
): Promise<boolean> {
  const perms = await getRolePermissionSet(tenantId, roleId);
  return perms.has(permissionCode);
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

/**
 * Page-level RBAC check for Server Components.
 * Returns `{ allowed, session }` without throwing so pages can render a clean 403 card.
 */
export async function checkPagePermission(
  session: SessionContext,
  permissionCode: PermissionCode
): Promise<boolean> {
  return hasPermission(session.tenantId, session.roleId, permissionCode);
}
