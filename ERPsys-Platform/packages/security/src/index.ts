import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  scryptSync,
  sign,
  timingSafeEqual,
  verify,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import type {
  EncryptedBlobEnvelope,
  WrappedKeyEnvelope,
} from "../../shared-contracts/src/index.ts";

/**
 * Produces deterministic canonical JSON (sorted object keys recursively)
 * so cryptographic signatures never break due to property reordering.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export function computeSha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

// ==================================================
// Asymmetric Signing (Ed25519) — Vendor signs, Customer verifies
// ==================================================

export function generateEd25519KeyPair(): {
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
} {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const keyId = `ed25519-${computeSha256Hex(publicKeyPem).slice(0, 12)}`;
  return { keyId, publicKeyPem, privateKeyPem };
}

export function signCanonicalJson(payload: unknown, privateKeyPem: string): string {
  const keyObj = createPrivateKey(privateKeyPem);
  const data = Buffer.from(canonicalJson(payload), "utf8");
  return sign(null, data, keyObj).toString("base64");
}

export function verifyCanonicalJson(
  payload: unknown,
  signatureBase64: string,
  publicKeyPem: string
): boolean {
  try {
    const keyObj = createPublicKey(publicKeyPem);
    const data = Buffer.from(canonicalJson(payload), "utf8");
    const sigBuf = Buffer.from(signatureBase64, "base64");
    return verify(null, data, keyObj, sigBuf);
  } catch {
    return false;
  }
}

// ==================================================
// Authenticated Encryption (AES-256-GCM) & Envelope Encryption
// ==================================================

export function generateAes256Key(): Buffer {
  return randomBytes(32);
}

export function encryptAes256Gcm(
  plaintext: string | Buffer,
  key32: Buffer
): EncryptedBlobEnvelope {
  if (key32.length !== 32) {
    throw new Error("AES-256-GCM requires a 32-byte key");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key32, iv);
  const buf = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(plaintext, "utf8");
  const ciphertext = Buffer.concat([cipher.update(buf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    algorithm: "AES-256-GCM",
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptAes256Gcm(
  envelope: EncryptedBlobEnvelope,
  key32: Buffer
): Buffer {
  if (envelope.algorithm !== "AES-256-GCM") {
    throw new Error("Unsupported encryption algorithm");
  }
  if (key32.length !== 32) {
    throw new Error("AES-256-GCM requires a 32-byte key");
  }
  const iv = Buffer.from(envelope.iv, "base64");
  const authTag = Buffer.from(envelope.authTag, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key32, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function wrapDataKey(
  dek32: Buffer,
  kek32: Buffer,
  keyId: string,
  kmsProvider: WrappedKeyEnvelope["kmsProvider"] = "CUSTOMER_LOCAL_KEK"
): WrappedKeyEnvelope {
  return {
    kmsProvider,
    keyId,
    encryptedDek: encryptAes256Gcm(dek32, kek32),
  };
}

export function unwrapDataKey(
  wrapped: WrappedKeyEnvelope,
  kek32: Buffer
): Buffer {
  return decryptAes256Gcm(wrapped.encryptedDek, kek32);
}

// ==================================================
// Password Hashing (scrypt, 32-byte salt, timing-safe)
// ==================================================

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPasswordScrypt(password: string): string {
  const salt = randomBytes(32).toString("hex");
  const derived = scryptSync(password, salt, 64, SCRYPT_PARAMS).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = scryptSync(password, salt, 64, SCRYPT_PARAMS);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

// ==================================================
// RFC 6238 TOTP MFA (Base32 secret + 6-digit code)
// ==================================================

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function computeTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  stepSeconds = 30
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(
  secretBase32: string,
  token: string,
  options?: { timestampMs?: number; windowSteps?: number }
): boolean {
  const normalized = String(token ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  const now = options?.timestampMs ?? Date.now();
  const win = options?.windowSteps ?? 1;
  for (let delta = -win; delta <= win; delta++) {
    const candidate = computeTotpCode(secretBase32, now + delta * 30_000);
    if (timingSafeEqual(Buffer.from(candidate), Buffer.from(normalized))) {
      return true;
    }
  }
  return false;
}

// ==================================================
// Separate Vendor & Service Token Signing (HS256 + strict iss/aud)
// ==================================================

export interface VendorTokenClaims {
  sub: string;
  email: string;
  role: string;
  mfaVerified: boolean;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export function signVendorToken(
  claims: Omit<VendorTokenClaims, "iat" | "exp" | "iss" | "aud">,
  secret: string,
  options?: { ttlSeconds?: number; issuer?: string; audience?: string }
): string {
  if (!secret || secret.length < 32) {
    throw new Error("Vendor signing secret must be at least 32 characters");
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = options?.ttlSeconds ?? 4 * 3600;
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payloadObj: VendorTokenClaims = {
    ...claims,
    iss: options?.issuer ?? "erpsys-vendor-platform",
    aud: options?.audience ?? "erpsys-vendor-admin",
    iat: nowSec,
    exp: nowSec + ttl,
  };
  const body = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyVendorToken(
  token: string,
  secret: string,
  options?: { issuer?: string; audience?: string }
): VendorTokenClaims {
  if (!secret || secret.length < 32) {
    throw new Error("Vendor signing secret must be at least 32 characters");
  }
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) throw new Error("Malformed token");
  const [header, body, sig] = parts;
  const expectedSig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new Error("Invalid token signature");
  }
  const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as VendorTokenClaims;
  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.exp <= nowSec) throw new Error("Token expired");
  const expectedIss = options?.issuer ?? "erpsys-vendor-platform";
  const expectedAud = options?.audience ?? "erpsys-vendor-admin";
  if (claims.iss !== expectedIss || claims.aud !== expectedAud) {
    throw new Error("Token issuer/audience mismatch");
  }
  return claims;
}

export function signHmacWebhook(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

export function verifyHmacWebhook(body: string, signatureHex: string, secret: string): boolean {
  if (!signatureHex || !/^[0-9a-f]{64}$/i.test(signatureHex)) return false;
  const expected = Buffer.from(signHmacWebhook(body, secret), "hex");
  const actual = Buffer.from(signatureHex, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
