import net from "node:net";

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, AttemptRecord>();
const apiBuckets = new Map<string, AttemptRecord>();

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 5;
const MAX_TRACKED_KEYS = 5000;

function pruneMap(map: Map<string, AttemptRecord>, now: number): void {
  if (map.size < MAX_TRACKED_KEYS) return;
  for (const [k, record] of map.entries()) {
    if (now >= record.resetAt) map.delete(k);
  }
}

/**
 * Extracts client IP respecting `TRUSTED_PROXY_COUNT` to avoid spoofed `X-Forwarded-For` bypasses.
 */
export function resolveClientIp(headers: { get(name: string): string | null }): string {
  const trustedProxyCount = Math.max(0, Number(process.env.TRUSTED_PROXY_COUNT || 1) || 0);
  const xff = headers.get("x-forwarded-for");
  if (xff && trustedProxyCount > 0) {
    const hops = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      const idx = Math.max(0, hops.length - trustedProxyCount);
      return hops[idx] || "local";
    }
  }
  return headers.get("x-real-ip")?.trim() || "local";
}

// ==================================================
// Pure Node.js RESP2 Redis Distributed Rate-Limit Client (Zero extra dependencies!)
// ==================================================

function encodeRespCommand(args: string[]): Buffer {
  const parts: string[] = [`*${args.length}\r\n`];
  for (const arg of args) {
    parts.push(`$${Buffer.byteLength(arg, "utf8")}\r\n${arg}\r\n`);
  }
  return Buffer.from(parts.join(""), "utf8");
}

function parseRespReplies(buf: Buffer): Array<string | number | null> {
  const text = buf.toString("utf8");
  const lines = text.split("\r\n");
  const out: Array<string | number | null> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const prefix = line[0];
    if (prefix === "+") out.push(line.slice(1));
    else if (prefix === ":") out.push(Number(line.slice(1)));
    else if (prefix === "-") throw new Error(`Redis error: ${line.slice(1)}`);
    else if (prefix === "$") {
      const len = Number(line.slice(1));
      if (len === -1) out.push(null);
      else {
        out.push(lines[i + 1] ?? "");
        i += 1;
      }
    }
  }
  return out;
}

async function execRedisPipeline(
  redisUrl: string,
  commands: string[][],
  timeoutMs = 1500
): Promise<Array<string | number | null>> {
  const parsed = new URL(redisUrl);
  const host = parsed.hostname || "127.0.0.1";
  const port = Number(parsed.port || 6379);
  const password = parsed.password ? decodeURIComponent(parsed.password) : null;
  const dbIndex = parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0;

  const allCmds: string[][] = [];
  if (password) allCmds.push(["AUTH", password]);
  if (Number.isInteger(dbIndex) && dbIndex > 0) allCmds.push(["SELECT", String(dbIndex)]);
  const skipCount = allCmds.length;
  allCmds.push(...commands);

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const chunks: Buffer[] = [];
    let settled = false;

    const done = (err?: Error, replies?: Array<string | number | null>) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(replies ?? []);
    };

    socket.setTimeout(timeoutMs, () => done(new Error("Redis timeout")));
    socket.on("error", (err) => done(err));
    socket.on("connect", () => {
      socket.write(Buffer.concat(allCmds.map(encodeRespCommand)));
    });
    socket.on("data", (chunk) => {
      chunks.push(chunk);
      try {
        const replies = parseRespReplies(Buffer.concat(chunks));
        if (replies.length >= allCmds.length) {
          done(undefined, replies.slice(skipCount));
        }
      } catch (err) {
        done(err instanceof Error ? err : new Error("Redis parse error"));
      }
    });
  });
}

export async function checkRateLimitDistributed(
  key: string,
  options?: { maxRequests?: number; windowMs?: number; redisUrl?: string }
): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  backend: "redis" | "memory" | "fail-closed";
}> {
  const maxRequests = options?.maxRequests ?? 120;
  const windowMs = options?.windowMs ?? 60 * 1000;
  const redisUrl = options?.redisUrl ?? process.env.REDIS_URL?.trim();

  if (redisUrl) {
    try {
      const redisKey = `erpsys:rl:${key}`;
      const replies = await execRedisPipeline(redisUrl, [
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, String(windowMs), "NX"],
        ["PTTL", redisKey],
      ]);
      const count = Number(replies[0] ?? 1);
      const pttl = Number(replies[2] ?? windowMs);
      const retryAfterSeconds = Math.max(1, Math.ceil((pttl > 0 ? pttl : windowMs) / 1000));
      if (count > maxRequests) {
        return { allowed: false, remaining: 0, retryAfterSeconds, backend: "redis" };
      }
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - count),
        retryAfterSeconds: 0,
        backend: "redis",
      };
    } catch {
      const failMode = process.env.RATE_LIMIT_FAIL_MODE?.toLowerCase() === "closed" ? "closed" : "open";
      if (failMode === "closed") {
        return { allowed: false, remaining: 0, retryAfterSeconds: 30, backend: "fail-closed" };
      }
    }
  }

  return {
    ...checkRateLimit(key, { maxRequests, windowMs }),
    backend: "memory",
  };
}

export async function clearDistributedRateLimit(key: string, redisUrl?: string): Promise<void> {
  const target = redisUrl ?? process.env.REDIS_URL?.trim();
  attempts.delete(key);
  apiBuckets.delete(key);
  if (target) {
    await execRedisPipeline(target, [["DEL", `erpsys:rl:${key}`]]).catch(() => {});
  }
}

// ==================================================
// In-Memory Fallback Limiters (Single-Instance Dev / Unit Tests)
// ==================================================

export function checkRateLimit(
  key: string,
  options?: { maxRequests?: number; windowMs?: number; now?: number }
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = options?.now ?? Date.now();
  const maxRequests = options?.maxRequests ?? 120;
  const windowMs = options?.windowMs ?? 60 * 1000;

  pruneMap(apiBuckets, now);
  const existing = apiBuckets.get(key);
  if (!existing || now >= existing.resetAt) {
    apiBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: 0,
  };
}

export function checkLoginRateLimit(
  key: string,
  options?: { maxAttempts?: number; windowMs?: number; now?: number }
): { allowed: boolean; retryAfterSeconds: number } {
  const now = options?.now ?? Date.now();
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const existing = attempts.get(key);
  if (!existing || now >= existing.resetAt) {
    if (existing) attempts.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(
  key: string,
  options?: { windowMs?: number; now?: number }
): void {
  const now = options?.now ?? Date.now();
  const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
  pruneMap(attempts, now);
  const existing = attempts.get(key);

  if (!existing || now >= existing.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  existing.count += 1;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
