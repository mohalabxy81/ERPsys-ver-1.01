/**
 * Input sanitization and origin-validation helpers.
 * Note: React JSX already auto-escapes text nodes; these helpers harden
 * backend boundaries against control characters, oversized payloads,
 * unsafe URL schemes, and cross-origin CSRF mutations.
 */

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LINE_BREAKS_RE = /[\r\n\t]+/g;

export function sanitizeText(value: unknown, maxLength = 2000): string {
  const str = String(value ?? "").replace(CONTROL_CHARS_RE, "").trim();
  return str.length > maxLength ? str.slice(0, maxLength) : str;
}

export function sanitizeSingleLine(value: unknown, maxLength = 300): string {
  return sanitizeText(value, maxLength).replace(LINE_BREAKS_RE, " ").trim();
}

export function isSafeUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function stripHtmlTags(value: unknown, maxLength = 2000): string {
  return sanitizeText(value, maxLength).replace(/<[^>]*>/g, "").trim();
}

/**
 * Checks whether a mutating browser request originates from the same host
 * (or an explicitly allow-listed origin in `ALLOWED_ORIGINS`).
 * Non-browser requests without an `Origin` header are allowed to rely on Bearer/JWT auth.
 */
export function isAllowedOrigin(
  originHeader: string | null,
  hostHeader: string | null
): boolean {
  if (!originHeader) return true;

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return false;
  }

  const configured = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);
  if (configured.includes(originUrl.origin.toLowerCase())) {
    return true;
  }

  if (!hostHeader) return false;
  return originUrl.host.toLowerCase() === hostHeader.toLowerCase();
}
