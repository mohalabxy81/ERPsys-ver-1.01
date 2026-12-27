import test from "node:test";
import assert from "node:assert/strict";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "../src/lib/auth/rate-limit";

test("Security: login rate limiter blocks after max failures and resets on clear/window expiry", () => {
  const key = `127.0.0.1:mimar-default:test-${Date.now()}@erpsys.local`;
  const t0 = 1_700_000_000_000;

  assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 }).allowed, true);
  recordLoginFailure(key, { windowMs: 60_000, now: t0 });
  recordLoginFailure(key, { windowMs: 60_000, now: t0 + 100 });
  assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 200 }).allowed, true);

  recordLoginFailure(key, { windowMs: 60_000, now: t0 + 300 });
  const blocked = checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 400 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Window expiry unblocks
  assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 61_000 }).allowed, true);

  // Clear unblocks immediately
  recordLoginFailure(key, { windowMs: 60_000, now: t0 + 70_000 });
  clearLoginFailures(key);
  assert.equal(checkLoginRateLimit(key, { maxAttempts: 1, now: t0 + 70_100 }).allowed, true);
});
