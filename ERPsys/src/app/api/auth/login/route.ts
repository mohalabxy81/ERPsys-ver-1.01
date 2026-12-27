import { NextRequest, NextResponse } from "next/server";
import { prisma, withTenant } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signAccessToken, signMfaChallengeToken } from "@/lib/auth/jwt";
import { verifyUserMfaChallenge } from "@/lib/auth/mfa";
import {
  checkLoginRateLimit,
  checkRateLimitDistributed,
  clearDistributedRateLimit,
  clearLoginFailures,
  recordLoginFailure,
  resolveClientIp,
} from "@/lib/auth/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeSingleLine } from "@/lib/security/sanitize";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const tenantSlug = sanitizeSingleLine(body.tenantSlug ?? "mimar-default", 80);
    const email = sanitizeSingleLine(body.email ?? "", 180);
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password || password.length > 256) {
      return NextResponse.json(
        { error: "البريد الإلكتروني وكلمة المرور مطلوبان" },
        { status: 400 }
      );
    }

    const clientIp = resolveClientIp(req.headers);
    const rateKey = `${clientIp}:${String(tenantSlug).trim()}:${String(email).trim().toLowerCase()}`;
    const rateCheck = process.env.REDIS_URL?.trim()
      ? await checkRateLimitDistributed(`login:${rateKey}`, {
          maxRequests: 5,
          windowMs: 15 * 60 * 1000,
        })
      : checkLoginRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `تم تجاوز الحد المسموح لمحاولات الدخول. يرجى المحاولة بعد ${rateCheck.retryAfterSeconds} ثانية.`,
        },
        { status: 429 }
      );
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug: String(tenantSlug).trim() },
    });

    if (!tenant) {
      recordLoginFailure(rateKey);
      return NextResponse.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });
    }

    const user = await withTenant(tenant.id, (tx) =>
      tx.user.findFirst({
        where: {
          tenantId: tenant.id,
          email: { equals: String(email).trim(), mode: "insensitive" },
          isActive: true,
          deletedAt: null,
        },
        include: { role: true },
      })
    );

    if (!user || !verifyPassword(String(password), user.passwordHash)) {
      recordLoginFailure(rateKey);
      return NextResponse.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });
    }

    // Customer MFA enforcement: never issue session token until second factor succeeds
    if (user.mfaEnabled) {
      const totpCode = typeof body.totpCode === "string" ? body.totpCode : undefined;
      const recoveryCode = typeof body.recoveryCode === "string" ? body.recoveryCode : undefined;
      if (!totpCode && !recoveryCode) {
        const mfaChallengeToken = await signMfaChallengeToken(user.id, tenant.id);
        return NextResponse.json({
          mfaRequired: true,
          mfaChallengeToken,
          message: "يرجى إدخال رمز التحقق الثنائي (TOTP) أو كود الاسترداد لإكمال الدخول.",
        });
      }
      const mfaCheck = await verifyUserMfaChallenge(tenant.id, user.id, { totpCode, recoveryCode });
      if (!mfaCheck.verified) {
        recordLoginFailure(rateKey);
        return NextResponse.json(
          { error: mfaCheck.reason === "MFA_REPLAY_DETECTED" ? "تم استخدام هذا الرمز مسبقاً." : "رمز التحقق الثنائي غير صحيح." },
          { status: 401 }
        );
      }
    }

    clearLoginFailures(rateKey);
    if (process.env.REDIS_URL?.trim()) {
      await clearDistributedRateLimit(`login:${rateKey}`);
    }

    const token = await signAccessToken({
      sub: user.id,
      tenantId: tenant.id,
      roleId: user.roleId,
      roleName: user.role.name,
      email: user.email,
    });

    await withTenant(tenant.id, (tx) =>
      recordAuditLog(tx, {
        tenantId: tenant.id,
        userId: user.id,
        action: "LOGIN",
        entity: "User",
        entityId: user.id,
      })
    );

    const res = NextResponse.json({
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role.name,
        tenantId: tenant.id,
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
    console.error(
      "POST /api/auth/login error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json({ error: "تعذر تسجيل الدخول" }, { status: 500 });
  }
}
