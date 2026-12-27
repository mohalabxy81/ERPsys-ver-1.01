import fs from "node:fs";
import path from "node:path";
import { createHash, createHmac, randomUUID } from "node:crypto";

export interface StorageObjectMetadata {
  key: string;
  sizeBytes: number;
  sha256?: string;
  lastModified?: string;
}

export interface StorageHealthResult {
  healthy: boolean;
  provider: "S3_COMPATIBLE" | "LOCAL_EXTERNAL" | "LOCAL_APP_DIR";
  deploymentMode: "CLOUD" | "SELF_HOSTED";
  endpointOrPath: string;
  bucket?: string;
  isExternalToApp: boolean;
  objectStoreConfigured: boolean;
  writable: boolean;
  freeBytes: number | null;
  warnings: string[];
}

export interface BackupStorageAdapter {
  readonly providerName: "S3_COMPATIBLE" | "LOCAL_EXTERNAL" | "LOCAL_APP_DIR";
  putObject(key: string, body: Buffer, options?: { contentType?: string; sha256?: string }): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<StorageObjectMetadata | null>;
  listObjects(prefix: string): Promise<StorageObjectMetadata[]>;
  healthCheck(): Promise<StorageHealthResult>;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 15_000;

export function assertSafeObjectKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\0")) {
    throw new Error(`Unsafe storage object key rejected: ${key}`);
  }
  if (!/^[a-zA-Z0-9._/\-]+$/.test(normalized)) {
    throw new Error(`Invalid characters in storage object key: ${key}`);
  }
  return normalized;
}

export function buildTenantBackupKey(tenantId: string, filename: string): string {
  const safeTenant = tenantId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeFile = path.basename(filename);
  if (!safeTenant) throw new Error("Invalid tenantId for backup storage key");
  return assertSafeObjectKey(`tenants/${safeTenant}/backups/${safeFile}`);
}

export function buildTenantAttachmentKey(
  tenantId: string,
  documentId: string,
  attachmentId: string,
  extension: string
): string {
  const safeTenant = tenantId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeDoc = documentId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeAtt = attachmentId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeExt = extension.toLowerCase().replace(/[^a-z0-9.]/g, "");
  return assertSafeObjectKey(`tenants/${safeTenant}/documents/${safeDoc}/${safeAtt}${safeExt}`);
}

async function withRetries<T>(fn: () => Promise<T>, retries = DEFAULT_MAX_RETRIES): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : "";
      const isNonRetryable = /HTTP 40[01349]/.test(msg) || /Unsafe storage object key/.test(msg);
      if (isNonRetryable || attempt === retries - 1) throw err;
      const delayMs = 150 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

// ==================================================
// AWS Signature Version 4 (SigV4) Signing Helper
// ==================================================

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export interface SigV4SignOptions {
  method: string;
  url: URL;
  region: string;
  service: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  headers?: Record<string, string>;
  body: Buffer | string;
  now?: Date;
}

export function signAwsSigV4Request(opts: SigV4SignOptions): Record<string, string> {
  const now = opts.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(opts.body);

  const canonicalHeadersMap: Record<string, string> = {
    host: opts.url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (opts.sessionToken) {
    canonicalHeadersMap["x-amz-security-token"] = opts.sessionToken;
  }
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    canonicalHeadersMap[k.toLowerCase()] = v.trim().replace(/\s+/g, " ");
  }

  const sortedKeys = Object.keys(canonicalHeadersMap).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${canonicalHeadersMap[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalUri = opts.url.pathname
    .split("/")
    .map((seg) => encodeRfc3986(decodeURIComponent(seg)))
    .join("/") || "/";

  const queryEntries = [...opts.url.searchParams.entries()].sort(([a, av], [b, bv]) =>
    a === b ? (av < bv ? -1 : av > bv ? 1 : 0) : a < b ? -1 : 1
  );
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalRequest = [
    opts.method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${opts.region}/${opts.service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${opts.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, opts.region);
  const kService = hmacSha256(kRegion, opts.service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authHeader = `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(canonicalHeadersMap)) {
    if (k !== "host") out[k] = v;
  }
  out.authorization = authHeader;
  return out;
}

// ==================================================
// S3-Compatible Storage Adapter (Amazon S3, MinIO, R2, B2, Spaces)
// ==================================================

export interface S3StorageConfig {
  endpointUrl: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  forcePathStyle?: boolean;
  prefix?: string;
  maxRetries?: number;
  timeoutMs?: number;
}

export class S3CompatibleStorageAdapter implements BackupStorageAdapter {
  public readonly providerName = "S3_COMPATIBLE" as const;
  private readonly cfg: S3StorageConfig;

  constructor(cfg: S3StorageConfig) {
    this.cfg = {
      ...cfg,
      endpointUrl: cfg.endpointUrl.replace(/\/+$/, ""),
      forcePathStyle: cfg.forcePathStyle !== false,
      prefix: (cfg.prefix ?? "").replace(/^\/+|\/+$/g, ""),
    };
  }

  private fullKey(key: string): string {
    const safe = assertSafeObjectKey(key);
    return this.cfg.prefix ? `${this.cfg.prefix}/${safe}` : safe;
  }

  private objectUrl(key: string): URL {
    const base = new URL(this.cfg.endpointUrl);
    const k = this.fullKey(key);
    if (this.cfg.forcePathStyle) {
      return new URL(`${base.origin}/${encodeURIComponent(this.cfg.bucket)}/${k}`);
    }
    return new URL(`${base.protocol}//${this.cfg.bucket}.${base.host}/${k}`);
  }

  private bucketUrl(query: Record<string, string>): URL {
    const base = new URL(this.cfg.endpointUrl);
    const u = this.cfg.forcePathStyle
      ? new URL(`${base.origin}/${encodeURIComponent(this.cfg.bucket)}`)
      : new URL(`${base.protocol}//${this.cfg.bucket}.${base.host}/`);
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    return u;
  }

  private async sendSigned(
    method: string,
    url: URL,
    body: Buffer,
    extraHeaders: Record<string, string> = {}
  ): Promise<Response> {
    const signed = signAwsSigV4Request({
      method,
      url,
      region: this.cfg.region,
      service: "s3",
      accessKeyId: this.cfg.accessKeyId,
      secretAccessKey: this.cfg.secretAccessKey,
      sessionToken: this.cfg.sessionToken,
      headers: extraHeaders,
      body,
    });
    return fetch(url, {
      method,
      headers: signed,
      body: method === "GET" || method === "HEAD" || method === "DELETE" ? undefined : new Uint8Array(body),
      signal: AbortSignal.timeout(this.cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  }

  async putObject(key: string, body: Buffer, options?: { contentType?: string; sha256?: string }): Promise<void> {
    const url = this.objectUrl(key);
    const headers: Record<string, string> = {
      "content-type": options?.contentType ?? "application/octet-stream",
    };
    if (options?.sha256) headers["x-amz-meta-sha256"] = options.sha256;
    await withRetries(async () => {
      const res = await this.sendSigned("PUT", url, body, headers);
      if (!res.ok) throw new Error(`S3 PUT failed: HTTP ${res.status}`);
    }, this.cfg.maxRetries ?? DEFAULT_MAX_RETRIES);
  }

  async getObject(key: string): Promise<Buffer> {
    const url = this.objectUrl(key);
    return withRetries(async () => {
      const res = await this.sendSigned("GET", url, Buffer.alloc(0));
      if (!res.ok) throw new Error(`S3 GET failed: HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }, this.cfg.maxRetries ?? DEFAULT_MAX_RETRIES);
  }

  async deleteObject(key: string): Promise<void> {
    const url = this.objectUrl(key);
    await withRetries(async () => {
      const res = await this.sendSigned("DELETE", url, Buffer.alloc(0));
      if (!res.ok && res.status !== 404) throw new Error(`S3 DELETE failed: HTTP ${res.status}`);
    }, this.cfg.maxRetries ?? DEFAULT_MAX_RETRIES);
  }

  async headObject(key: string): Promise<StorageObjectMetadata | null> {
    const url = this.objectUrl(key);
    const res = await this.sendSigned("HEAD", url, Buffer.alloc(0));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3 HEAD failed: HTTP ${res.status}`);
    return {
      key,
      sizeBytes: Number(res.headers.get("content-length") || 0),
      sha256: res.headers.get("x-amz-meta-sha256") ?? undefined,
      lastModified: res.headers.get("last-modified") ?? undefined,
    };
  }

  async listObjects(prefix: string): Promise<StorageObjectMetadata[]> {
    const fullPrefix = this.fullKey(prefix);
    const url = this.bucketUrl({ "list-type": "2", prefix: fullPrefix });
    const res = await this.sendSigned("GET", url, Buffer.alloc(0));
    if (!res.ok) throw new Error(`S3 LIST failed: HTTP ${res.status}`);
    const xml = await res.text();
    const out: StorageObjectMetadata[] = [];
    const blocks = xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g);
    for (const m of blocks) {
      const block = m[1];
      const keyMatch = block.match(/<Key>([^<]+)<\/Key>/);
      const sizeMatch = block.match(/<Size>(\d+)<\/Size>/);
      const modMatch = block.match(/<LastModified>([^<]+)<\/LastModified>/);
      if (keyMatch) {
        let objKey = keyMatch[1];
        if (this.cfg.prefix && objKey.startsWith(`${this.cfg.prefix}/`)) {
          objKey = objKey.slice(this.cfg.prefix.length + 1);
        }
        out.push({
          key: objKey,
          sizeBytes: Number(sizeMatch?.[1] || 0),
          lastModified: modMatch?.[1],
        });
      }
    }
    return out;
  }

  async healthCheck(): Promise<StorageHealthResult> {
    const deploymentMode =
      process.env.DEPLOYMENT_MODE?.toUpperCase() === "CLOUD" ? "CLOUD" : "SELF_HOSTED";
    const probeKey = `.health/probe-${randomUUID()}.txt`;
    const warnings: string[] = [];
    let writable = false;
    try {
      await this.putObject(probeKey, Buffer.from("ok", "utf8"), { contentType: "text/plain" });
      const back = await this.getObject(probeKey);
      writable = back.toString("utf8") === "ok";
      await this.deleteObject(probeKey);
    } catch (err) {
      warnings.push(
        `فشل الاتصال بتخزين الكائنات S3/MinIO: ${err instanceof Error ? err.message : "unknown"}`
      );
    }
    return {
      healthy: writable,
      provider: "S3_COMPATIBLE",
      deploymentMode,
      endpointOrPath: this.cfg.endpointUrl,
      bucket: this.cfg.bucket,
      isExternalToApp: true,
      objectStoreConfigured: true,
      writable,
      freeBytes: null,
      warnings,
    };
  }
}

// ==================================================
// Local / External Mount Storage Adapter (Self-Hosted)
// ==================================================

export class LocalExternalStorageAdapter implements BackupStorageAdapter {
  public readonly rootDir: string;
  public readonly isExternalToApp: boolean;
  public readonly providerName: "LOCAL_EXTERNAL" | "LOCAL_APP_DIR";

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    const appRoot = path.resolve(process.cwd());
    const rel = path.relative(appRoot, this.rootDir);
    this.isExternalToApp = rel.startsWith("..") || path.isAbsolute(rel);
    this.providerName = this.isExternalToApp ? "LOCAL_EXTERNAL" : "LOCAL_APP_DIR";
  }

  private resolvePath(key: string): string {
    const safe = assertSafeObjectKey(key);
    const full = path.resolve(this.rootDir, safe);
    if (!full.startsWith(this.rootDir + path.sep) && full !== this.rootDir) {
      throw new Error("Path traversal blocked in local storage adapter");
    }
    return full;
  }

  async putObject(key: string, body: Buffer): Promise<void> {
    const target = this.resolvePath(key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${randomUUID()}.tmp`;
    fs.writeFileSync(tmp, body, { mode: 0o600 });
    fs.renameSync(tmp, target);
  }

  async getObject(key: string): Promise<Buffer> {
    const target = this.resolvePath(key);
    if (!fs.existsSync(target)) throw new Error(`Object not found: ${key}`);
    return fs.readFileSync(target);
  }

  async deleteObject(key: string): Promise<void> {
    const target = this.resolvePath(key);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  }

  async headObject(key: string): Promise<StorageObjectMetadata | null> {
    const target = this.resolvePath(key);
    if (!fs.existsSync(target)) return null;
    const st = fs.statSync(target);
    return {
      key,
      sizeBytes: st.size,
      lastModified: st.mtime.toISOString(),
    };
  }

  async listObjects(prefix: string): Promise<StorageObjectMetadata[]> {
    const baseDir = this.resolvePath(prefix);
    if (!fs.existsSync(baseDir)) return [];
    const results: StorageObjectMetadata[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          const st = fs.statSync(full);
          results.push({
            key: path.relative(this.rootDir, full).replace(/\\/g, "/"),
            sizeBytes: st.size,
            lastModified: st.mtime.toISOString(),
          });
        }
      }
    };
    walk(baseDir);
    return results;
  }

  async healthCheck(): Promise<StorageHealthResult> {
    const deploymentMode =
      process.env.DEPLOYMENT_MODE?.toUpperCase() === "CLOUD" ? "CLOUD" : "SELF_HOSTED";
    const warnings: string[] = [];
    let writable = false;
    let freeBytes: number | null = null;
    try {
      fs.mkdirSync(this.rootDir, { recursive: true });
      const probe = path.join(this.rootDir, `.health-probe-${randomUUID()}`);
      fs.writeFileSync(probe, "ok", { encoding: "utf8", mode: 0o600 });
      writable = fs.readFileSync(probe, "utf8") === "ok";
      fs.unlinkSync(probe);
      const st = fs.statfsSync(this.rootDir);
      freeBytes = Number(st.bavail) * Number(st.bsize);
    } catch (err) {
      warnings.push(
        `فشل فحص الكتابة في مسار النسخ الاحتياطي: ${err instanceof Error ? err.message : "unknown"}`
      );
    }

    const minFreeBytes = Number(process.env.BACKUP_MIN_FREE_BYTES || 50 * 1024 * 1024);
    if (freeBytes !== null && freeBytes < minFreeBytes) {
      warnings.push(`المساحة الحرة (${Math.round(freeBytes / (1024 * 1024))}MB) أقل من الحد الأدنى المطلوب.`);
    }

    const allowLocalFallback =
      process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_DEV_BACKUP === "true";

    if (!this.isExternalToApp) {
      warnings.push(
        "مسار التخزين داخل مجلد التطبيق نفسه (.backups). في الإنتاج يجب تحديد BACKUP_STORAGE_DIR خارج الخادم أو ربط S3/MinIO."
      );
    }
    if (deploymentMode === "CLOUD") {
      warnings.push("بيئة السحابة (CLOUD) تتطلب ربط BACKUP_OBJECT_STORE_URL لحماية النسخ عند فقدان الحاوية.");
    }

    const healthy =
      writable &&
      (freeBytes === null || freeBytes >= minFreeBytes) &&
      (allowLocalFallback || this.isExternalToApp);

    return {
      healthy,
      provider: this.providerName,
      deploymentMode,
      endpointOrPath: this.rootDir,
      isExternalToApp: this.isExternalToApp,
      objectStoreConfigured: false,
      writable,
      freeBytes,
      warnings,
    };
  }
}

export function getS3ConfigFromEnv(prefix = "BACKUP_OBJECT_STORE"): S3StorageConfig | null {
  const endpointUrl = process.env[`${prefix}_URL`]?.trim();
  const bucket = process.env[`${prefix}_BUCKET`]?.trim();
  const accessKeyId = process.env[`${prefix}_ACCESS_KEY`]?.trim();
  const secretAccessKey = process.env[`${prefix}_SECRET_KEY`]?.trim();
  if (!endpointUrl || !bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    endpointUrl,
    bucket,
    region: process.env[`${prefix}_REGION`]?.trim() || "us-east-1",
    accessKeyId,
    secretAccessKey,
    sessionToken: process.env[`${prefix}_SESSION_TOKEN`]?.trim() || undefined,
    forcePathStyle: process.env[`${prefix}_FORCE_PATH_STYLE`]?.toLowerCase() !== "false",
    prefix: process.env[`${prefix}_PREFIX`]?.trim() || undefined,
  };
}

export function getActiveBackupStorageAdapter(): BackupStorageAdapter {
  const s3Cfg = getS3ConfigFromEnv("BACKUP_OBJECT_STORE");
  if (s3Cfg) return new S3CompatibleStorageAdapter(s3Cfg);
  const configured = process.env.BACKUP_STORAGE_DIR?.trim();
  const rootDir = configured ? path.resolve(configured) : path.resolve(process.cwd(), ".backups");
  return new LocalExternalStorageAdapter(rootDir);
}

export function getActiveAttachmentStorageAdapter(): BackupStorageAdapter {
  const s3Cfg =
    getS3ConfigFromEnv("ATTACHMENTS_OBJECT_STORE") ?? getS3ConfigFromEnv("BACKUP_OBJECT_STORE");
  if (s3Cfg) return new S3CompatibleStorageAdapter({ ...s3Cfg, prefix: s3Cfg.prefix || "attachments" });
  const configured = process.env.ATTACHMENTS_STORAGE_DIR?.trim() || process.env.BACKUP_STORAGE_DIR?.trim();
  const rootDir = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), ".backups", "attachments");
  return new LocalExternalStorageAdapter(rootDir);
}
