import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { signAccessToken, verifyMfaChallengeToken } from "@/lib/auth/jwt";
import { verifyUserMfaChallenge } from "@/lib/auth/mfa";
import { recordAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mfaChallengeToken?: string;
      totpCode?: string;
      recoveryCode?: string;
    };
    if (!body.mfaChallengeToken) {
      return NextResponse.json({ error: "رمز تحدي التحقق الثنائي مطلوب." }, { status: 400 });
    }

    let challenge: { sub: string; tenantId: string };
    try {
      challenge = await verifyMfaChallengeToken(body.mfaChallengeToken);
    } catch {
      return NextResponse.json({ error: "انتهت صلاحية جلسة التحقق الثنائي. أعد تسجيل الدخول." }, { status: 401 });
    }

    const mfaCheck = await verifyUserMfaChallenge(challenge.tenantId, challenge.sub, {
      totpCode: typeof body.totpCode === "string" ? body.totpCode : undefined,
      recoveryCode: typeof body.recoveryCode === "string" ? body.recoveryCode : undefined,
    });
    if (!mfaCheck.verified) {
      return NextResponse.json(
        { error: mfaCheck.reason === "MFA_REPLAY_DETECTED" ? "تم استخدام هذا الرمز مسبقاً." : "رمز التحقق أو كود الاسترداد غير صحيح." },
        { status: 401 }
      );
    }

    const user = await withTenant(challenge.tenantId, (tx) =>
      tx.user.findFirst({
        where: { id: challenge.sub, tenantId: challenge.tenantId, isActive: true, deletedAt: null },
        include: { role: true },
      })
    );
    if (!user) {
      return NextResponse.json({ error: "المستخدم غير نشط." }, { status: 401 });
    }

    const token = await signAccessToken({
      sub: user.id,
      tenantId: user.tenantId,
      roleId: user.roleId,
      roleName: user.role.name,
      email: user.email,
    });

    await withTenant(user.tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId: user.tenantId,
        userId: user.id,
        action: "LOGIN",
        entity: "User",
        entityId: user.id,
        diffJson: { mfaMethod: mfaCheck.method },
      })
    );

    const res = NextResponse.json({
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role.name,
        tenantId: user.tenantId,
      },
    });
    res.cookies.set("erpsys_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    return res;
  } catch (error) {
    return handleApiError(error, "تعذر إكمال التحقق الثنائي", "POST /api/auth/mfa/login-complete");
  }
}
