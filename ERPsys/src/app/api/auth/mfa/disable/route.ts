import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/tenant";
import { handleApiError } from "@/lib/api-error";
import { disableUserMfa } from "@/lib/auth/mfa";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionContext();
    const body = (await req.json()) as {
      currentPassword?: string;
      totpCode?: string;
      recoveryCode?: string;
    };
    if (!body.currentPassword) {
      return NextResponse.json({ error: "كلمة المرور الحالية مطلوبة." }, { status: 400 });
    }
    const result = await disableUserMfa(session.tenantId, session.userId, body.currentPassword, {
      totpCode: body.totpCode,
      recoveryCode: body.recoveryCode,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_PASSWORD") {
      return NextResponse.json({ error: "كلمة المرور الحالية غير صحيحة." }, { status: 401 });
    }
    if (error instanceof Error && error.message === "MFA_NOT_ENABLED") {
      return NextResponse.json({ error: "التحقق الثنائي غير مفعّل." }, { status: 400 });
    }
    if (error instanceof Error && ["MFA_INVALID_CODE", "MFA_REPLAY_DETECTED", "RECOVERY_CODE_INVALID_OR_USED", "CODE_REQUIRED"].includes(error.message)) {
      return NextResponse.json({ error: "فشل إثبات التحقق الثنائي لإلغاء التفعيل." }, { status: 401 });
    }
    return handleApiError(error, "تعذر إلغاء التحقق الثنائي", "POST /api/auth/mfa/disable");
  }
}
