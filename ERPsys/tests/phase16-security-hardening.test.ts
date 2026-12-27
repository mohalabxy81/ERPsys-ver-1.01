import test from "node:test";
import assert from "node:assert/strict";
import {
  isAllowedOrigin,
  isSafeUrl,
  sanitizeSingleLine,
  sanitizeText,
  stripHtmlTags,
} from "../src/lib/security/sanitize";
import { checkRateLimit } from "../src/lib/auth/rate-limit";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";

test("Sanitize: strips control chars, line breaks, and enforces maxLength", () => {
  assert.equal(sanitizeText("hello\u0000\u0007world  "), "helloworld");
  assert.equal(sanitizeSingleLine("line1\r\nline2\tline3"), "line1 line2 line3");
  assert.equal(sanitizeText("a".repeat(100), 10).length, 10);
});

test("XSS helpers: stripHtmlTags & isSafeUrl reject dangerous payloads", () => {
  assert.equal(stripHtmlTags("<script>alert(1)</script><b>مرحبا</b>"), "alert(1)مرحبا");
  assert.equal(isSafeUrl("https://example.com/file.pdf"), true);
  assert.equal(isSafeUrl("/projects/123"), true);
  assert.equal(isSafeUrl("//evil.com/x"), false);
  assert.equal(isSafeUrl("javascript:alert(1)"), false);
  assert.equal(isSafeUrl("data:text/html,<script>alert(1)</script>"), false);
});

test("CORS/CSRF Origin check: allows same host & non-browser, blocks cross-origin", () => {
  assert.equal(isAllowedOrigin(null, "localhost:3000"), true);
  assert.equal(isAllowedOrigin("http://localhost:3000", "localhost:3000"), true);
  assert.equal(isAllowedOrigin("https://evil.example.com", "localhost:3000"), false);
  assert.equal(isAllowedOrigin("not-a-url", "localhost:3000"), false);
});

test("API rate limiter: blocks after maxRequests and resets after window", () => {
  const key = `test-ip-${Date.now()}`;
  const t0 = 1_000_000;
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 }).allowed, true);
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 }).allowed, true);
  const blocked = checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 + 1001 }).allowed, true);
});

test("Password hashing: 32-byte random salt + explicit scrypt verifies correctly", () => {
  const hash1 = hashPassword("Strong#Pass!2026");
  const hash2 = hashPassword("Strong#Pass!2026");
  assert.notEqual(hash1, hash2);
  assert.equal(hash1.split(":")[0].length, 64); // 32 bytes hex
  assert.equal(verifyPassword("Strong#Pass!2026", hash1), true);
  assert.equal(verifyPassword("WrongPass", hash1), false);
});
