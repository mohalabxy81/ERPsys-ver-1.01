import { NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant";
import { handleApiError } from "@/lib/api-error";

export async function GET() {
  try {
    const session = await getSessionContext();
    const profile = await withTenant(session.tenantId, (tx) =>
      tx.user.findFirst({
        where: { id: session.userId, tenantId: session.tenantId, deletedAt: null },
        select: {
          fullName: true,
          email: true,
          tenant: { select: { name: true, slug: true, currency: true } },
        },
      })
    );
    return NextResponse.json({
      ...session,
      fullName: profile?.fullName ?? null,
      email: profile?.email ?? null,
      tenantName: profile?.tenant.name ?? null,
      tenantSlug: profile?.tenant.slug ?? null,
      currency: profile?.tenant.currency ?? "SAR",
    });
  } catch (error) {
    return handleApiError(error, "تعذر قراءة الجلسة", "GET /api/auth/me error");
  }
}
