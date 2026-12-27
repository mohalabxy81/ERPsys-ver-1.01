import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { withTenant } from "@/lib/prisma";
import { verifyAccessToken } from "@/lib/auth/jwt";

export interface SessionContext {
  tenantId: string;
  userId: string;
  roleId: string;
  roleName: string;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "غير مصرح: يرجى تسجيل الدخول") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "ممنوع: ليس لديك صلاحية لتنفيذ هذا الإجراء") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Resolves the current tenant & user from JWT (Bearer header or `erpsys_token` cookie)
 * and verifies that the user is still active in the database.
 * Returns `null` when no token is present or the token is invalid/expired.
 */
export async function getOptionalSession(): Promise<SessionContext | null> {
  try {
    const hdrs = await headers();
    const authHeader = hdrs.get("authorization");
    let token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

    if (!token) {
      const cookieStore = await cookies();
      token = cookieStore.get("erpsys_token")?.value ?? null;
    }

    if (!token) {
      return null;
    }

    const payload = await verifyAccessToken(token);

    const user = await withTenant(payload.tenantId, (tx) =>
      tx.user.findFirst({
        where: {
          id: payload.sub,
          tenantId: payload.tenantId,
          isActive: true,
          deletedAt: null,
        },
        include: { role: { select: { id: true, name: true } } },
      })
    );

    if (!user) {
      return null;
    }

    return {
      tenantId: user.tenantId,
      userId: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
    };
  } catch {
    return null;
  }
}

/**
 * Strict session resolver for API routes.
 * Rejects unauthenticated, expired, or invalid tokens by throwing `UnauthorizedError` (401).
 */
export async function getSessionContext(): Promise<SessionContext> {
  const session = await getOptionalSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

/**
 * Strict session resolver for Server Components.
 * Redirects unauthenticated visitors to `/login`.
 */
export async function requirePageSession(): Promise<SessionContext> {
  const session = await getOptionalSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
