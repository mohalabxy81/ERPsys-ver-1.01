import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export interface EncryptedSecretBlob {
  algorithm: "AES-256-GCM";
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface WrappedDekEnvelope {
  kmsProvider: "CUSTOMER_LOCAL_KEK" | "EXTERNAL_KMS";
  keyId: string;
  kekVersion: number;
  encryptedDek: EncryptedSecretBlob;
}

export interface KmsProvider {
  readonly providerName: "CUSTOMER_LOCAL_KEK" | "EXTERNAL_KMS";
  readonly keyId: string;
  readonly kekVersion: number;
  wrapDataKey(dek32: Buffer): WrappedDekEnvelope;
  unwrapDataKey(wrapped: WrappedDekEnvelope): Buffer;
}

function resolveKey32(envName: string, purpose: string): Buffer {
  const raw = process.env[envName]?.trim();
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, "hex");
    }
    if (raw.length >= 32) {
      return createHash("sha256").update(raw, "utf8").digest();
    }
    throw new Error(`${envName} must be 64 hex chars or at least 32 characters.`);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(`FATAL: ${envName} must be configured in production for ${purpose}.`);
  }
  const devSeed = process.env.JWT_ACCESS_SECRET || "erpsys-local-dev-only-vault-seed";
  return createHash("sha256").update(`${purpose}:${devSeed}`, "utf8").digest();
}

export function getVaultKey32(): Buffer {
  return resolveKey32("APP_ENCRYPTION_KEY", "integration-vault");
}

export function getBackupKek32(): {
  key: Buffer;
  keyId: string;
  kekVersion: number;
  kmsProvider: "CUSTOMER_LOCAL_KEK" | "EXTERNAL_KMS";
} {
  const externalKeyId = process.env.BACKUP_KMS_KEY_ID?.trim();
  const key = resolveKey32("BACKUP_KEK_HEX", "backup-envelope-kek");
  const kekVersion = Math.max(1, Number(process.env.BACKUP_KEK_VERSION || 1) || 1);
  const keyId =
    externalKeyId ||
    `local-kek-v${kekVersion}-${createHash("sha256").update(key).digest("hex").slice(0, 10)}`;
  return {
    key,
    keyId,
    kekVersion,
    kmsProvider: externalKeyId ? "EXTERNAL_KMS" : "CUSTOMER_LOCAL_KEK",
  };
}

/**
 * Resolves the active KmsProvider.
 * Supports key rotation history via `BACKUP_PREVIOUS_KEKS_JSON` (map of keyId -> 64-hex KEK)
 * so previously encrypted archives remain recoverable after KEK rotation.
 */
export function getActiveKmsProvider(): KmsProvider {
  const active = getBackupKek32();
  const previousKeys = new Map<string, Buffer>();
  const rawPrev = process.env.BACKUP_PREVIOUS_KEKS_JSON?.trim();
  if (rawPrev) {
    try {
      const parsed = JSON.parse(rawPrev) as Record<string, string>;
      for (const [id, hex] of Object.entries(parsed)) {
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          previousKeys.set(id, Buffer.from(hex, "hex"));
        }
      }
    } catch {
      throw new Error("BACKUP_PREVIOUS_KEKS_JSON must be valid JSON mapping keyId to 64-hex key.");
    }
  }

  return {
    providerName: active.kmsProvider,
    keyId: active.keyId,
    kekVersion: active.kekVersion,
    wrapDataKey(dek32: Buffer): WrappedDekEnvelope {
      const revoked = new Set(
        (process.env.BACKUP_REVOKED_KEY_IDS || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
      if (revoked.has(active.keyId)) {
        throw new Error(`KMS key "${active.keyId}" is revoked and cannot be used for new encryptions.`);
      }
      return {
        kmsProvider: active.kmsProvider,
        keyId: active.keyId,
        kekVersion: active.kekVersion,
        encryptedDek: encryptAes256Gcm(dek32, active.key),
      };
    },
    unwrapDataKey(wrapped: WrappedDekEnvelope): Buffer {
      const candidateKey =
        wrapped.keyId === active.keyId
          ? active.key
          : previousKeys.get(wrapped.keyId) ?? active.key;
      return decryptAes256Gcm(wrapped.encryptedDek, candidateKey);
    },
  };
}

export function encryptAes256Gcm(plaintext: string | Buffer, key32: Buffer): EncryptedSecretBlob {
  if (key32.length !== 32) throw new Error("AES-256-GCM requires a 32-byte key");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key32, iv);
  const buf = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(plaintext, "utf8");
  const ciphertext = Buffer.concat([cipher.update(buf), cipher.final()]);
  return {
    algorithm: "AES-256-GCM",
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptAes256Gcm(blob: EncryptedSecretBlob, key32: Buffer): Buffer {
  if (blob.algorithm !== "AES-256-GCM") {
    throw new Error("Unsupported encryption algorithm");
  }
  if (key32.length !== 32) throw new Error("AES-256-GCM requires a 32-byte key");
  const decipher = createDecipheriv("aes-256-gcm", key32, Buffer.from(blob.iv, "base64"));
  decipher.setAuthTag(Buffer.from(blob.authTag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(blob.ciphertext, "base64")), decipher.final()]);
}

export function encryptSecretString(plaintext: string): EncryptedSecretBlob {
  return encryptAes256Gcm(plaintext, getVaultKey32());
}

export function decryptSecretString(blob: EncryptedSecretBlob): string {
  return decryptAes256Gcm(blob, getVaultKey32()).toString("utf8");
}

export function isEncryptedSecretBlob(val: unknown): val is EncryptedSecretBlob {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    obj.algorithm === "AES-256-GCM" &&
    typeof obj.iv === "string" &&
    typeof obj.authTag === "string" &&
    typeof obj.ciphertext === "string"
  );
}

export function maskSecret(value: unknown): string {
  if (!value) return "";
  if (isEncryptedSecretBlob(value)) return "•••••••• (مشفّر)";
  const str = String(value);
  if (str.length <= 4) return "••••";
  return `••••${str.slice(-4)}`;
}

const SENSITIVE_SETTING_KEYS = new Set([
  "apiKey",
  "apiSecret",
  "smtpPassword",
  "webhookSecret",
  "zatcaCsidSecret",
  "zatcaPrivateKey",
  "whatsappToken",
  "s3SecretKey",
  "smsApiKey",
  "totpSecret",
]);

export function encryptSensitiveFieldsDeep(input: unknown): unknown {
  if (Array.isArray(input)) return input.map((i) => encryptSensitiveFieldsDeep(i));
  if (!input || typeof input !== "object") return input;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_SETTING_KEYS.has(k) && typeof v === "string") {
      if (!v || v.startsWith("••••")) continue;
      out[k] = encryptSecretString(v);
    } else if (isEncryptedSecretBlob(v)) {
      out[k] = v;
    } else {
      out[k] = encryptSensitiveFieldsDeep(v);
    }
  }
  return out;
}

export function maskSensitiveFieldsDeep(input: unknown): unknown {
  if (Array.isArray(input)) return input.map((i) => maskSensitiveFieldsDeep(i));
  if (!input || typeof input !== "object") return input;
  if (isEncryptedSecretBlob(input)) return "•••••••• (مشفّر)";
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_SETTING_KEYS.has(k) && v) {
      out[k] = isEncryptedSecretBlob(v) ? "•••••••• (مشفّر)" : maskSecret(v);
    } else {
      out[k] = maskSensitiveFieldsDeep(v);
    }
  }
  return out;
}

// ==================================================
// RFC 6238 TOTP MFA Helpers (Customer Admin & Step-Up Auth)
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
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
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

export function computeTotpCode(secretBase32: string, timestampMs = Date.now()): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / 30);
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
