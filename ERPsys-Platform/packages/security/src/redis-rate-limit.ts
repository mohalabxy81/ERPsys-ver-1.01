/**
 * Pure Node.js RESP2 Redis Distributed Rate Limiter for ERPsys-Platform.
 * Zero external dependencies. Supports multi-instance deployments,
 * `TRUSTED_PROXY_COUNT`, and `RATE_LIMIT_FAIL_MODE=closed|open`.
 */

import net from "node:net";

interface LocalBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, LocalBucket>();

export function resolveClientIp(headers: Record<string, string | string[] | undefined>): string {
  const trustedProxyCount = Math.max(0, Number(process.env.TRUSTED_PROXY_COUNT || 1) || 0);
  const rawXff = headers["x-forwarded-for"];
  const xff = Array.isArray(rawXff) ? rawXff.join(",") : rawXff;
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
  const realIp = headers["x-real-ip"];
  return (Array.isArray(realIp) ? realIp[0] : realIp)?.trim() || "local";
}

function encodeResp(args: string[]): Buffer {
  const parts: string[] = [`*${args.length}\r\n`];
  for (const arg of args) {
    parts.push(`$${Buffer.byteLength(arg, "utf8")}\r\n${arg}\r\n`);
  }
  return Buffer.from(parts.join(""), "utf8");
}

function parseRespReplies(buf: Buffer): Array<string | number | null> {
  const lines = buf.toString("utf8").split("\r\n");
  const out: Array<string | number | null> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (line[0] === "+") out.push(line.slice(1));
    else if (line[0] === ":") out.push(Number(line.slice(1)));
    else if (line[0] === "-") throw new Error(`Redis error: ${line.slice(1)}`);
    else if (line[0] === "$") {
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
  const skip = allCmds.length;
  allCmds.push(...commands);

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (err?: Error, replies?: Array<string | number | null>) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(replies ?? []);
    };
    socket.setTimeout(timeoutMs, () => finish(new Error("Redis timeout")));
    socket.on("error", (err) => finish(err));
    socket.on("connect", () => socket.write(Buffer.concat(allCmds.map(encodeResp))));
    socket.on("data", (d) => {
      chunks.push(d);
      try {
        const parsedReplies = parseRespReplies(Buffer.concat(chunks));
        if (parsedReplies.length >= allCmds.length) {
          finish(undefined, parsedReplies.slice(skip));
        }
      } catch (err) {
        finish(err instanceof Error ? err : new Error("Redis parse error"));
      }
    });
  });
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  backend: "redis" | "memory" | "fail-closed";
}

export async function checkPlatformRateLimit(
  key: string,
  options?: { maxRequests?: number; windowMs?: number; redisUrl?: string }
): Promise<RateLimitResult> {
  const maxRequests = options?.maxRequests ?? 120;
  const windowMs = options?.windowMs ?? 60_000;
  const redisUrl = options?.redisUrl ?? process.env.REDIS_URL?.trim();

  if (redisUrl) {
    try {
      const redisKey = `erpsys-platform:rl:${key}`;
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
      if (process.env.RATE_LIMIT_FAIL_MODE?.toLowerCase() === "closed") {
        return { allowed: false, remaining: 0, retryAfterSeconds: 30, backend: "fail-closed" };
      }
    }
  }

  const now = Date.now();
  const existing = memoryBuckets.get(key);
  if (!existing || now >= existing.resetAt) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSeconds: 0, backend: "memory" };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      backend: "memory",
    };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: 0,
    backend: "memory",
  };
}

export async function clearPlatformRateLimit(key: string, redisUrl?: string): Promise<void> {
  memoryBuckets.delete(key);
  const target = redisUrl ?? process.env.REDIS_URL?.trim();
  if (target) {
    await execRedisPipeline(target, [["DEL", `erpsys-platform:rl:${key}`]]).catch(() => {});
  }
}
