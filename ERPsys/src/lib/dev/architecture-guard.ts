import fs from "node:fs";
import path from "node:path";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isDevelopmentRuntime(): boolean {
  return process.env.NODE_ENV === "development";
}

export function isLocalhostHeader(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith("[::1]")) return true;
  const hostname = trimmed.split(":")[0];
  return LOCAL_HOSTS.has(hostname);
}

/**
 * Loads the pre-generated architecture snapshot strictly from docs/architecture/.
 * Only invoked behind development + localhost + SystemAdmin guards.
 */
export function readArchitectureSnapshot(): Record<string, unknown> | null {
  const filePath = path.join(
    process.cwd(),
    "docs",
    "architecture",
    "architecture-graph.json"
  );
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw) as Record<string, unknown>;
}
