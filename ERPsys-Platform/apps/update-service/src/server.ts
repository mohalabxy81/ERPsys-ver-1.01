import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const LICENSING_API_URL = process.env.LICENSING_API_URL || "http://127.0.0.1:4200";
const PORT = Number(process.env.UPDATE_SERVICE_PORT || 4300);

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

export function isSafeVersion(version: string): boolean {
  return /^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$/.test(version);
}

export function isSafeArtifactFilename(name: string): boolean {
  if (!name || name.length > 120) return false;
  if (name.includes("..") || name.includes("/") || name.includes("\\")) return false;
  return /^[a-zA-Z0-9._-]+$/.test(name);
}

export interface UpdateServiceOptions {
  artifactsDir?: string;
  licensingApiUrl?: string;
}

export function createUpdateServiceServer(options?: UpdateServiceOptions) {
  const licensingApiUrl = (options?.licensingApiUrl || LICENSING_API_URL).replace(/\/+$/, "");

  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/health") {
      const dir = options?.artifactsDir ?? process.env.UPDATE_ARTIFACTS_DIR?.trim();
      return sendJson(res, 200, {
        status: "ok",
        service: "erpsys-update-service",
        artifactStorageConfigured: Boolean(dir),
      });
    }

    if (req.method === "GET" && url.pathname === "/api/v1/updates/manifest") {
      try {
        const upstream = await fetch(`${licensingApiUrl}/api/v1/updates/latest`, {
          signal: AbortSignal.timeout(5000),
        });
        const json = await upstream.json();
        return sendJson(res, upstream.status, json);
      } catch {
        return sendJson(res, 502, { error: "Upstream licensing service unreachable" });
      }
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/v1/updates/packages/")) {
      const rawVersion = decodeURIComponent(url.pathname.slice("/api/v1/updates/packages/".length));
      if (!isSafeVersion(rawVersion)) {
        return sendJson(res, 400, { error: "Invalid release version identifier" });
      }

      const artifactsDir = options?.artifactsDir ?? process.env.UPDATE_ARTIFACTS_DIR?.trim();
      if (!artifactsDir) {
        return sendJson(res, 503, {
          error: "Update artifact repository is not configured (set UPDATE_ARTIFACTS_DIR or external S3/MinIO).",
          version: rawVersion,
        });
      }

      // Resolve trusted filename either from signed manifest or safe canonical bundle name
      let candidateNames = [`erpsys-${rawVersion}-bundle.tar.gz`, `erpsys-${rawVersion}.tar.gz`];
      let expectedSha256: string | null = null;
      let expectedSig: string | null = null;
      try {
        const upstream = await fetch(`${licensingApiUrl}/api/v1/updates/latest`, {
          signal: AbortSignal.timeout(4000),
        });
        if (upstream.ok) {
          const j = (await upstream.json()) as {
            release?: {
              version?: string;
              signedManifest?: {
                payload?: {
                  packageFilename?: string;
                  packageSha256?: string;
                  packageSignatureBase64?: string;
                };
              };
            };
          };
          if (j.release?.version === rawVersion) {
            const p = j.release.signedManifest?.payload;
            if (p?.packageFilename && isSafeArtifactFilename(p.packageFilename)) {
              candidateNames = [p.packageFilename, ...candidateNames];
            }
            if (p?.packageSha256) expectedSha256 = p.packageSha256;
            if (p?.packageSignatureBase64) expectedSig = p.packageSignatureBase64;
          }
        }
      } catch {
        // Proceed with allowlisted local filename lookup if manifest feed is temporarily unreachable
      }

      const rootResolved = path.resolve(artifactsDir);
      let filePath: string | null = null;
      for (const name of candidateNames) {
        if (!isSafeArtifactFilename(name)) continue;
        const full = path.resolve(rootResolved, name);
        if (!full.startsWith(rootResolved + path.sep)) continue;
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          filePath = full;
          break;
        }
      }

      if (!filePath) {
        return sendJson(res, 404, { error: "Update package artifact not found", version: rawVersion });
      }

      const bytes = fs.readFileSync(filePath);
      const actualSha256 = createHash("sha256").update(bytes).digest("hex");
      if (expectedSha256 && expectedSha256 !== "0".repeat(64) && actualSha256 !== expectedSha256.toLowerCase()) {
        return sendJson(res, 500, { error: "Artifact SHA-256 mismatch on update server" });
      }

      const baseHeaders: Record<string, string | number> = {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${path.basename(filePath)}"`,
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
        "X-Artifact-SHA256": actualSha256,
        "Cache-Control": "no-store",
      };
      if (expectedSig) baseHeaders["X-Artifact-Signature"] = expectedSig;

      // Support resumable HTTP Range downloads
      const rangeHeader = req.headers.range;
      if (rangeHeader && rangeHeader.startsWith("bytes=")) {
        const match = rangeHeader.match(/^bytes=(\d+)-(\d*)$/);
        if (!match) {
          res.writeHead(416, { "Content-Range": `bytes */${bytes.length}` });
          return res.end();
        }
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
        if (start >= bytes.length || start > end) {
          res.writeHead(416, { "Content-Range": `bytes */${bytes.length}` });
          return res.end();
        }
        const slice = bytes.subarray(start, end + 1);
        res.writeHead(206, {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
          "Content-Length": slice.length,
        });
        return res.end(slice);
      }

      res.writeHead(200, { ...baseHeaders, "Content-Length": bytes.length });
      return res.end(bytes);
    }

    return sendJson(res, 404, { error: "Not found" });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createUpdateServiceServer().listen(PORT, process.env.UPDATE_SERVICE_HOST || "127.0.0.1", () => {
    console.log(`[ERPsys Update Service] Listening on http://${process.env.UPDATE_SERVICE_HOST || "127.0.0.1"}:${PORT}`);
  });
}
