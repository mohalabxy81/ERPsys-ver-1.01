import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/tenant";
import { handleApiError } from "@/lib/api-error";
import { confirmMfaEnrollment } from "@/lib/auth/mfa";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionContext();
    const body = (await req.json()) as { totpCode?: string };
    const code = String(body.totpCode ?? "").trim();
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: "أدخل رمز تحقق صحيح مكوّن من 6 أرقام." }, { status: 400 });
    }
    const result = await confirmMfaEnrollment(session.tenantId, session.userId, code);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "MFA_INVALID_CODE") {
      return NextResponse.json({ error: "رمز التحقق غير صحيح أو منتهي الصلاحية." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "MFA_REPLAY_DETECTED") {
      return NextResponse.json({ error: "تم استخدام هذا الرمز مسبقاً. انتظر الرمز التالي." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "MFA_ENROLLMENT_NOT_STARTED") {
      return NextResponse.json({ error: "يرجى بدء إعداد التحقق الثنائي أولاً." }, { status: 400 });
    }
    return handleApiError(error, "تعذر تأكيد تفعيل التحقق الثنائي", "POST /api/auth/mfa/confirm");
  }
}
