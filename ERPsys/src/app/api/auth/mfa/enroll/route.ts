import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/tenant";
import { withTenant } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-error";
import { startMfaEnrollment } from "@/lib/auth/mfa";

export async function POST() {
  try {
    const session = await getSessionContext();
    const user = await withTenant(session.tenantId, (tx) =>
      tx.user.findFirst({ where: { id: session.userId, tenantId: session.tenantId }, select: { email: true } })
    );
    if (!user) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
    const result = await startMfaEnrollment(session.tenantId, session.userId, user.email);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "MFA_ALREADY_ENABLED") {
      return NextResponse.json({ error: "التحقق الثنائي مفعّل مسبقاً." }, { status: 409 });
    }
    return handleApiError(error, "تعذر بدء تفعيل التحقق الثنائي", "POST /api/auth/mfa/enroll");
  }
}
