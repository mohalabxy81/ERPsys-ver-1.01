import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkPlatformRateLimit,
  resolveClientIp,
} from "../../../packages/security/src/redis-rate-limit.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const LICENSING_API_URL = process.env.LICENSING_API_URL || "http://127.0.0.1:4200";
const PORT = Number(process.env.VENDOR_ADMIN_PORT || 4100);
const COOKIE_NAME = "erpsys_vendor_session";

const ALLOWED_PROXY_ROUTES = new Map<string, string[]>([
  ["overview", ["GET"]],
  ["customers", ["GET", "POST"]],
  ["licenses", ["GET", "POST"]],
  ["licenses/revoke", ["POST"]],
  ["licenses/suspend", ["POST"]],
  ["subscriptions", ["GET", "POST"]],
  ["activations", ["GET"]],
  ["recovery", ["GET"]],
  ["recovery/decide", ["POST"]],
  ["migrations", ["GET"]],
  ["migrations/decide", ["POST"]],
  ["releases", ["GET", "POST"]],
  ["billing", ["GET"]],
  ["billing/invoices", ["POST"]],
  ["billing/payments", ["POST"]],
  ["support", ["GET", "POST"]],
  ["security", ["GET"]],
  ["audit", ["GET"]],
  ["staff", ["GET", "POST"]],
  ["config", ["GET", "PATCH"]],
]);

function setSecurityHeaders(res: http.ServerResponse, isHtml = false): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (isHtml) {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
  }
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  setSecurityHeaders(res, false);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
  });
  res.end(JSON.stringify(body));
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const pair of header.split(";")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    const val = decodeURIComponent(pair.slice(eq + 1).trim());
    out[key] = val;
  }
  return out;
}

function sameOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === req.headers.host;
  } catch {
    return false;
  }
}

async function readBodyRaw(req: http.IncomingMessage, maxBytes = 256 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function buildCookieHeader(token: string, maxAgeSec: number): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${maxAgeSec}`,
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

function decodeClaimsPreview(token: string | undefined): {
  email: string;
  role: string;
  mfaVerified: boolean;
  exp: number;
} | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      email?: string;
      role?: string;
      mfaVerified?: boolean;
      exp?: number;
    };
    if (!claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      email: String(claims.email ?? ""),
      role: String(claims.role ?? ""),
      mfaVerified: Boolean(claims.mfaVerified),
      exp: claims.exp,
    };
  } catch {
    return null;
  }
}

export function createVendorAdminServer(licensingApiUrl = LICENSING_API_URL) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const method = (req.method ?? "GET").toUpperCase();

    try {
      if (method === "GET" && pathname === "/health") {
        return sendJson(res, 200, { status: "ok", service: "erpsys-vendor-admin" });
      }

      if (["POST", "PATCH", "PUT", "DELETE"].includes(method) && !sameOriginAllowed(req)) {
        return sendJson(res, 403, { error: "Cross-origin request rejected" });
      }

      if (pathname === "/api/login" || pathname.startsWith("/proxy/")) {
        const ip = resolveClientIp(req.headers) !== "local"
          ? resolveClientIp(req.headers)
          : (req.socket.remoteAddress ?? "unknown");
        const rl = await checkPlatformRateLimit(
          pathname === "/api/login" ? `vendor-admin-login:${ip}` : `vendor-admin-proxy:${ip}`,
          {
            maxRequests: pathname === "/api/login" ? 20 : 120,
            windowMs: pathname === "/api/login" ? 15 * 60 * 1000 : 60 * 1000,
          }
        );
        res.setHeader("X-RateLimit-Backend", rl.backend);
        if (!rl.allowed) {
          res.setHeader("Retry-After", String(rl.retryAfterSeconds));
          return sendJson(res, 429, { error: "Too many requests" });
        }
      }

      // Vendor session check (does NOT expose raw JWT to browser JS!)
      if (method === "GET" && pathname === "/api/session") {
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies[COOKIE_NAME];
        const preview = decodeClaimsPreview(token);
        if (!preview) return sendJson(res, 401, { authenticated: false });
        return sendJson(res, 200, { authenticated: true, user: preview });
      }

      if (method === "POST" && pathname === "/api/login") {
        const raw = await readBodyRaw(req);
        const upstream = await fetch(`${licensingApiUrl}/api/v1/vendor/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: raw,
        });
        const data = (await upstream.json()) as {
          accessToken?: string;
          user?: unknown;
          error?: string;
          mfaRequired?: boolean;
        };
        if (!upstream.ok || !data.accessToken) {
          return sendJson(res, upstream.status, {
            error: data.error || "Login failed",
            mfaRequired: Boolean(data.mfaRequired),
          });
        }
        res.setHeader("Set-Cookie", buildCookieHeader(data.accessToken, 4 * 3600));
        return sendJson(res, 200, { ok: true, user: data.user });
      }

      if (method === "POST" && pathname === "/api/logout") {
        res.setHeader("Set-Cookie", buildCookieHeader("", 0));
        return sendJson(res, 200, { ok: true });
      }

      if (method === "GET" && pathname === "/api/public-keys") {
        const upstream = await fetch(`${licensingApiUrl}/api/v1/public-keys`);
        const data = await upstream.json();
        return sendJson(res, upstream.status, data);
      }

      // Authenticated allowlisted proxy to licensing-api
      if (pathname.startsWith("/proxy/")) {
        const subPath = pathname.slice("/proxy/".length);
        const allowedMethods = ALLOWED_PROXY_ROUTES.get(subPath);
        if (!allowedMethods || !allowedMethods.includes(method)) {
          return sendJson(res, 404, { error: "Proxy route not permitted" });
        }
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies[COOKIE_NAME];
        if (!token) return sendJson(res, 401, { error: "Vendor authentication required" });

        const raw = ["POST", "PATCH", "PUT"].includes(method) ? await readBodyRaw(req) : undefined;
        const upstream = await fetch(`${licensingApiUrl}/api/v1/vendor/${subPath}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(raw !== undefined ? { "Content-Type": "application/json" } : {}),
          },
          body: raw,
        });
        const text = await upstream.text();
        setSecurityHeaders(res, false);
        res.writeHead(upstream.status, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store, private",
        });
        res.end(text);
        return;
      }

      // Static assets & SPA shell
      if (method === "GET" && pathname === "/assets/styles.css") {
        setSecurityHeaders(res, false);
        res.writeHead(200, { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-cache" });
        res.end(fs.readFileSync(path.join(PUBLIC_DIR, "styles.css")));
        return;
      }
      if (method === "GET" && pathname === "/assets/app.js") {
        setSecurityHeaders(res, false);
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache" });
        res.end(fs.readFileSync(path.join(PUBLIC_DIR, "app.js")));
        return;
      }
      if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
        setSecurityHeaders(res, true);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(fs.readFileSync(path.join(PUBLIC_DIR, "index.html")));
        return;
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "INTERNAL_ERROR";
      if (msg === "PAYLOAD_TOO_LARGE") return sendJson(res, 413, { error: "Payload too large" });
      console.error("[vendor-admin error]", msg);
      return sendJson(res, 502, { error: "Licensing platform service unreachable" });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createVendorAdminServer();
  server.listen(PORT, process.env.VENDOR_ADMIN_HOST || "127.0.0.1", () => {
    console.log(`[ERPsys Vendor Control Center] Listening on http://127.0.0.1:${PORT}`);
  });
}
