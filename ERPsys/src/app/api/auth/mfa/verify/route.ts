import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/tenant";
import { handleApiError } from "@/lib/api-error";
import { verifyUserMfaChallenge } from "@/lib/auth/mfa";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionContext();
    const body = (await req.json()) as { totpCode?: string; recoveryCode?: string };
    const result = await verifyUserMfaChallenge(session.tenantId, session.userId, {
      totpCode: typeof body.totpCode === "string" ? body.totpCode : undefined,
      recoveryCode: typeof body.recoveryCode === "string" ? body.recoveryCode : undefined,
    });
    if (!result.verified) {
      return NextResponse.json(
        { verified: false, error: result.reason === "MFA_REPLAY_DETECTED" ? "تم استخدام هذا الرمز مسبقاً." : "رمز التحقق أو كود الاسترداد غير صالح." },
        { status: 401 }
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "تعذر التحقق الثنائي", "POST /api/auth/mfa/verify");
  }
}
