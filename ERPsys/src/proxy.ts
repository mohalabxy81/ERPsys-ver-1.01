import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitDistributed, resolveClientIp } from "@/lib/auth/rate-limit";
import { isAllowedOrigin } from "@/lib/security/sanitize";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Next.js 16 Proxy:
 * - Enforces same-origin CSRF/CORS protection on mutating API requests.
 * - Applies distributed Redis-backed (with memory fallback) per-IP rate limiting.
 * - Respects `TRUSTED_PROXY_COUNT` when extracting client IP.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (!pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (MUTATING_METHODS.has(req.method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!isAllowedOrigin(origin, host)) {
      return NextResponse.json(
        { error: "مرفوض: طلب غير مصرح به من مصدر خارجي (CORS/CSRF)" },
        { status: 403 }
      );
    }
  }

  const ip = resolveClientIp(req.headers);
  const isAuthRoute = pathname.startsWith("/api/auth/login");
  const limit = await checkRateLimitDistributed(
    isAuthRoute ? `auth:${ip}` : `api:${ip}`,
    {
      maxRequests: isAuthRoute ? 5 : 180,
      windowMs: isAuthRoute ? 15 * 60 * 1000 : 60 * 1000,
    }
  );

  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `تم تجاوز الحد المسموح للطلبات مؤقتاً. حاول بعد ${limit.retryAfterSeconds} ثانية.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
          "X-RateLimit-Backend": limit.backend,
        },
      }
    );
  }

  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-RateLimit-Backend", limit.backend);
  const isAttachmentDownload =
    req.method === "GET" &&
    /^\/api\/field\/documents\/[^/]+\/attachments\/[^/]+\/download$/.test(pathname);
  if (pathname !== "/api/health" && !isAttachmentDownload) {
    res.headers.set("Cache-Control", "no-store, private");
  }
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
