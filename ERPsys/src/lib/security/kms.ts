/**
 * Enterprise KMS Provider Abstraction (Phase 3).
 *
 * Supports:
 * - CUSTOMER_LOCAL_KEK: Customer-controlled AES-256-GCM KEK with rotation history.
 * - HASHICORP_VAULT: Transit secrets engine (/v1/<mount>/encrypt|decrypt/<key>).
 * - AWS_KMS: AWS KMS SigV4 Encrypt/Decrypt API.
 * - AZURE_KEYVAULT: Azure Key Vault REST wrapkey/unwrapkey API.
 *
 * SECURITY RULE:
 * - Key revocation policies (`BACKUP_REVOKED_KEY_IDS`) are checked on wrap.
 * - Unwrap still honors archived rotated keys unless explicitly blocked via hard policy,
 *   ensuring legitimate customer recovery after rotation while preventing new wraps under revoked keys.
 * - Vendor License Administrators NEVER receive plaintext DEKs or backup contents.
 */

import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  getBackupKek32,
  type EncryptedSecretBlob,
  type WrappedDekEnvelope,
} from "./vault";
import { signAwsSigV4Request } from "@/lib/backup/storage";

export type KmsBackendType =
  | "CUSTOMER_LOCAL_KEK"
  | "HASHICORP_VAULT"
  | "AWS_KMS"
  | "AZURE_KEYVAULT";

export interface ExtendedWrappedDekEnvelope extends WrappedDekEnvelope {
  kmsBackend?: KmsBackendType;
  externalCiphertext?: string;
}

export interface KmsAccessAuditEvent {
  operation: "WRAP_DEK" | "UNWRAP_DEK";
  backend: KmsBackendType;
  keyId: string;
  kekVersion: number;
  success: boolean;
  reason?: string;
  timestamp: string;
}

export interface AsyncKmsProvider {
  readonly backend: KmsBackendType;
  readonly keyId: string;
  readonly kekVersion: number;
  wrapDataKey(dek32: Buffer): Promise<ExtendedWrappedDekEnvelope>;
  unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope): Promise<Buffer>;
}

function getRevokedKeyIds(): Set<string> {
  const raw = process.env.BACKUP_REVOKED_KEY_IDS?.trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function assertKeyNotRevokedForWrap(keyId: string): void {
  if (getRevokedKeyIds().has(keyId)) {
    throw new Error(`KMS key "${keyId}" is revoked and cannot be used for new encryptions.`);
  }
}

export function createLocalKekAsyncProvider(): AsyncKmsProvider {
  const active = getBackupKek32();
  const previousKeys = new Map<string, Buffer>();
  const rawPrev = process.env.BACKUP_PREVIOUS_KEKS_JSON?.trim();
  if (rawPrev) {
    const parsed = JSON.parse(rawPrev) as Record<string, string>;
    for (const [id, hex] of Object.entries(parsed)) {
      if (/^[0-9a-f]{64}$/i.test(hex)) previousKeys.set(id, Buffer.from(hex, "hex"));
    }
  }

  return {
    backend: "CUSTOMER_LOCAL_KEK",
    keyId: active.keyId,
    kekVersion: active.kekVersion,
    async wrapDataKey(dek32: Buffer): Promise<ExtendedWrappedDekEnvelope> {
      assertKeyNotRevokedForWrap(active.keyId);
      return {
        kmsProvider: active.kmsProvider,
        kmsBackend: "CUSTOMER_LOCAL_KEK",
        keyId: active.keyId,
        kekVersion: active.kekVersion,
        encryptedDek: encryptAes256Gcm(dek32, active.key),
      };
    },
    async unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope): Promise<Buffer> {
      const candidateKey =
        wrapped.keyId === active.keyId
          ? active.key
          : previousKeys.get(wrapped.keyId) ?? active.key;
      return decryptAes256Gcm(wrapped.encryptedDek, candidateKey);
    },
  };
}

export interface VaultTransitConfig {
  addr: string;
  token: string;
  keyName: string;
  mount?: string;
  namespace?: string;
  kekVersion?: number;
}

export function createVaultTransitProvider(cfg: VaultTransitConfig): AsyncKmsProvider {
  const baseUrl = cfg.addr.replace(/\/+$/, "");
  const mount = (cfg.mount || "transit").replace(/^\/+|\/+$/g, "");
  const kekVersion = cfg.kekVersion ?? 1;
  const keyId = `vault:${mount}:${cfg.keyName}:v${kekVersion}`;

  const headers = (): Record<string, string> => ({
    "Content-Type": "application/json",
    "X-Vault-Token": cfg.token,
    ...(cfg.namespace ? { "X-Vault-Namespace": cfg.namespace } : {}),
  });

  return {
    backend: "HASHICORP_VAULT",
    keyId,
    kekVersion,
    async wrapDataKey(dek32: Buffer): Promise<ExtendedWrappedDekEnvelope> {
      assertKeyNotRevokedForWrap(keyId);
      const res = await fetch(`${baseUrl}/v1/${mount}/encrypt/${encodeURIComponent(cfg.keyName)}`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ plaintext: dek32.toString("base64") }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HashiCorp Vault encrypt failed: HTTP ${res.status}`);
      const json = (await res.json()) as { data?: { ciphertext?: string; key_version?: number } };
      const ct = json.data?.ciphertext;
      if (!ct) throw new Error("HashiCorp Vault did not return ciphertext");
      const placeholderBlob: EncryptedSecretBlob = {
        algorithm: "AES-256-GCM",
        iv: "",
        authTag: "",
        ciphertext: ct,
      };
      return {
        kmsProvider: "EXTERNAL_KMS",
        kmsBackend: "HASHICORP_VAULT",
        keyId: `vault:${mount}:${cfg.keyName}:v${json.data?.key_version ?? kekVersion}`,
        kekVersion: json.data?.key_version ?? kekVersion,
        encryptedDek: placeholderBlob,
        externalCiphertext: ct,
      };
    },
    async unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope): Promise<Buffer> {
      const ciphertext = wrapped.externalCiphertext || wrapped.encryptedDek?.ciphertext;
      if (!ciphertext) throw new Error("Missing Vault transit ciphertext");
      const res = await fetch(`${baseUrl}/v1/${mount}/decrypt/${encodeURIComponent(cfg.keyName)}`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ciphertext }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HashiCorp Vault decrypt failed: HTTP ${res.status}`);
      const json = (await res.json()) as { data?: { plaintext?: string } };
      if (!json.data?.plaintext) throw new Error("HashiCorp Vault did not return plaintext DEK");
      return Buffer.from(json.data.plaintext, "base64");
    },
  };
}

export interface AwsKmsConfig {
  keyId: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  endpointUrl?: string;
  kekVersion?: number;
}

export function createAwsKmsProvider(cfg: AwsKmsConfig): AsyncKmsProvider {
  const endpoint = (cfg.endpointUrl || `https://kms.${cfg.region}.amazonaws.com`).replace(/\/+$/, "");
  const kekVersion = cfg.kekVersion ?? 1;

  const callKms = async (target: "TrentService.Encrypt" | "TrentService.Decrypt", payload: Record<string, unknown>) => {
    const url = new URL(`${endpoint}/`);
    const body = Buffer.from(JSON.stringify(payload), "utf8");
    const signed = signAwsSigV4Request({
      method: "POST",
      url,
      region: cfg.region,
      service: "kms",
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      sessionToken: cfg.sessionToken,
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": target,
      },
      body,
    });
    const res = await fetch(url, {
      method: "POST",
      headers: signed,
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`AWS KMS ${target} failed: HTTP ${res.status}`);
    return (await res.json()) as { CiphertextBlob?: string; Plaintext?: string; KeyId?: string };
  };

  return {
    backend: "AWS_KMS",
    keyId: cfg.keyId,
    kekVersion,
    async wrapDataKey(dek32: Buffer): Promise<ExtendedWrappedDekEnvelope> {
      assertKeyNotRevokedForWrap(cfg.keyId);
      const res = await callKms("TrentService.Encrypt", {
        KeyId: cfg.keyId,
        Plaintext: dek32.toString("base64"),
      });
      if (!res.CiphertextBlob) throw new Error("AWS KMS Encrypt returned no CiphertextBlob");
      return {
        kmsProvider: "EXTERNAL_KMS",
        kmsBackend: "AWS_KMS",
        keyId: res.KeyId || cfg.keyId,
        kekVersion,
        encryptedDek: {
          algorithm: "AES-256-GCM",
          iv: "",
          authTag: "",
          ciphertext: res.CiphertextBlob,
        },
        externalCiphertext: res.CiphertextBlob,
      };
    },
    async unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope): Promise<Buffer> {
      const blob = wrapped.externalCiphertext || wrapped.encryptedDek?.ciphertext;
      if (!blob) throw new Error("Missing AWS KMS CiphertextBlob");
      const res = await callKms("TrentService.Decrypt", {
        KeyId: wrapped.keyId || cfg.keyId,
        CiphertextBlob: blob,
      });
      if (!res.Plaintext) throw new Error("AWS KMS Decrypt returned no Plaintext");
      return Buffer.from(res.Plaintext, "base64");
    },
  };
}

export interface AzureKeyVaultConfig {
  vaultUrl: string;
  keyName: string;
  keyVersion?: string;
  bearerToken: string;
  kekVersion?: number;
}

export function createAzureKeyVaultProvider(cfg: AzureKeyVaultConfig): AsyncKmsProvider {
  const baseUrl = cfg.vaultUrl.replace(/\/+$/, "");
  const versionPart = cfg.keyVersion ? `/${encodeURIComponent(cfg.keyVersion)}` : "";
  const keyId = `${baseUrl}/keys/${encodeURIComponent(cfg.keyName)}${versionPart}`;
  const kekVersion = cfg.kekVersion ?? 1;

  return {
    backend: "AZURE_KEYVAULT",
    keyId,
    kekVersion,
    async wrapDataKey(dek32: Buffer): Promise<ExtendedWrappedDekEnvelope> {
      assertKeyNotRevokedForWrap(keyId);
      const res = await fetch(`${keyId}/wrapkey?api-version=7.4`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.bearerToken}`,
        },
        body: JSON.stringify({ alg: "RSA-OAEP-256", value: dek32.toString("base64url") }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Azure Key Vault wrapkey failed: HTTP ${res.status}`);
      const json = (await res.json()) as { value?: string; kid?: string };
      if (!json.value) throw new Error("Azure Key Vault wrapkey returned no value");
      return {
        kmsProvider: "EXTERNAL_KMS",
        kmsBackend: "AZURE_KEYVAULT",
        keyId: json.kid || keyId,
        kekVersion,
        encryptedDek: {
          algorithm: "AES-256-GCM",
          iv: "",
          authTag: "",
          ciphertext: json.value,
        },
        externalCiphertext: json.value,
      };
    },
    async unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope): Promise<Buffer> {
      const value = wrapped.externalCiphertext || wrapped.encryptedDek?.ciphertext;
      if (!value) throw new Error("Missing Azure Key Vault wrapped key value");
      const targetKid = wrapped.keyId.startsWith("https://") || wrapped.keyId.startsWith("http://")
        ? wrapped.keyId
        : keyId;
      const res = await fetch(`${targetKid}/unwrapkey?api-version=7.4`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.bearerToken}`,
        },
        body: JSON.stringify({ alg: "RSA-OAEP-256", value }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Azure Key Vault unwrapkey failed: HTTP ${res.status}`);
      const json = (await res.json()) as { value?: string };
      if (!json.value) throw new Error("Azure Key Vault unwrapkey returned no value");
      return Buffer.from(json.value, "base64url");
    },
  };
}

export function getActiveAsyncKmsProvider(
  onAudit?: (event: KmsAccessAuditEvent) => void
): AsyncKmsProvider {
  const providerType = (process.env.BACKUP_KMS_PROVIDER || "").trim().toUpperCase();
  let base: AsyncKmsProvider;

  if (providerType === "HASHICORP_VAULT" && process.env.VAULT_ADDR && process.env.VAULT_TOKEN && process.env.VAULT_TRANSIT_KEY) {
    base = createVaultTransitProvider({
      addr: process.env.VAULT_ADDR,
      token: process.env.VAULT_TOKEN,
      keyName: process.env.VAULT_TRANSIT_KEY,
      mount: process.env.VAULT_TRANSIT_MOUNT || "transit",
      namespace: process.env.VAULT_NAMESPACE || undefined,
      kekVersion: Number(process.env.BACKUP_KEK_VERSION || 1) || 1,
    });
  } else if (providerType === "AWS_KMS" && process.env.AWS_KMS_KEY_ID && process.env.AWS_REGION && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    base = createAwsKmsProvider({
      keyId: process.env.AWS_KMS_KEY_ID,
      region: process.env.AWS_REGION,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      sessionToken: process.env.AWS_SESSION_TOKEN || undefined,
      endpointUrl: process.env.AWS_KMS_ENDPOINT_URL || undefined,
      kekVersion: Number(process.env.BACKUP_KEK_VERSION || 1) || 1,
    });
  } else if (providerType === "AZURE_KEYVAULT" && process.env.AZURE_KEYVAULT_URL && process.env.AZURE_KEYVAULT_KEY_NAME && process.env.AZURE_KEYVAULT_TOKEN) {
    base = createAzureKeyVaultProvider({
      vaultUrl: process.env.AZURE_KEYVAULT_URL,
      keyName: process.env.AZURE_KEYVAULT_KEY_NAME,
      keyVersion: process.env.AZURE_KEYVAULT_KEY_VERSION || undefined,
      bearerToken: process.env.AZURE_KEYVAULT_TOKEN,
      kekVersion: Number(process.env.BACKUP_KEK_VERSION || 1) || 1,
    });
  } else {
    base = createLocalKekAsyncProvider();
  }

  if (!onAudit) return base;

  return {
    backend: base.backend,
    keyId: base.keyId,
    kekVersion: base.kekVersion,
    async wrapDataKey(dek32: Buffer) {
      try {
        const res = await base.wrapDataKey(dek32);
        onAudit({
          operation: "WRAP_DEK",
          backend: base.backend,
          keyId: res.keyId,
          kekVersion: res.kekVersion,
          success: true,
          timestamp: new Date().toISOString(),
        });
        return res;
      } catch (err) {
        onAudit({
          operation: "WRAP_DEK",
          backend: base.backend,
          keyId: base.keyId,
          kekVersion: base.kekVersion,
          success: false,
          reason: err instanceof Error ? err.message : "unknown",
          timestamp: new Date().toISOString(),
        });
        throw err;
      }
    },
    async unwrapDataKey(wrapped: ExtendedWrappedDekEnvelope) {
      try {
        const res = await base.unwrapDataKey(wrapped);
        onAudit({
          operation: "UNWRAP_DEK",
          backend: base.backend,
          keyId: wrapped.keyId,
          kekVersion: wrapped.kekVersion,
          success: true,
          timestamp: new Date().toISOString(),
        });
        return res;
      } catch (err) {
        onAudit({
          operation: "UNWRAP_DEK",
          backend: base.backend,
          keyId: wrapped.keyId,
          kekVersion: wrapped.kekVersion,
          success: false,
          reason: err instanceof Error ? err.message : "unknown",
          timestamp: new Date().toISOString(),
        });
        throw err;
      }
    },
  };
}
