import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { adminResetUserMfa, requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { sanitizeText } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const session = await requirePermission("admin:manage");
    await requireRecentMfaStepUp(session.tenantId, session.userId);
    const body = (await req.json()) as { targetUserId?: string; reason?: string };
    const targetUserId = sanitizeText(String(body.targetUserId ?? ""), 64);
    const reason = sanitizeText(String(body.reason ?? ""), 300);
    if (!targetUserId || reason.length < 5) {
      return NextResponse.json({ error: "معرف المستخدم وسبب واضح مطلوبان." }, { status: 400 });
    }
    const result = await adminResetUserMfa(session.tenantId, session.userId, targetUserId, reason);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "USER_NOT_FOUND") {
      return NextResponse.json({ error: "المستخدم غير موجود." }, { status: 404 });
    }
    return handleApiError(error, "تعذر إعادة ضبط التحقق الثنائي", "POST /api/auth/mfa/reset");
  }
}
