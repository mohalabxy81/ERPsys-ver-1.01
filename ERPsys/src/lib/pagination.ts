/**
 * Server-enforced pagination helpers for ERPsys list APIs.
 * Keeps responses bounded without breaking array-based UI consumers:
 * callers read rows from JSON body and pagination metadata from headers
 * (`X-Page-Limit`, `X-Has-More`, `X-Next-Cursor`).
 */

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 100;

export interface ParsedPagination {
  limit: number;
  takePlusOne: number;
  cursor: string | undefined;
  skip: number | undefined;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parsePaginationParams(
  searchParams: URLSearchParams,
  options?: { defaultLimit?: number; maxLimit?: number }
): ParsedPagination {
  const defaultLimit = options?.defaultLimit ?? DEFAULT_PAGE_LIMIT;
  const maxLimit = options?.maxLimit ?? MAX_PAGE_LIMIT;
  const rawLimit = Number(searchParams.get("limit") ?? defaultLimit);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(1, Math.trunc(rawLimit)), maxLimit)
    : defaultLimit;

  const rawCursor = searchParams.get("cursor")?.trim();
  const cursor = rawCursor && UUID_RE.test(rawCursor) ? rawCursor : undefined;

  const rawPage = Number(searchParams.get("page") ?? 0);
  const skip =
    !cursor && Number.isFinite(rawPage) && rawPage > 1
      ? (Math.trunc(rawPage) - 1) * limit
      : undefined;

  return {
    limit,
    takePlusOne: limit + 1,
    cursor,
    skip,
  };
}

export function slicePaginatedRows<T extends { id: string }>(
  rows: T[],
  limit: number
): {
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
  headers: Record<string, string>;
} {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
  const headers: Record<string, string> = {
    "X-Page-Limit": String(limit),
    "X-Has-More": hasMore ? "true" : "false",
  };
  if (nextCursor) headers["X-Next-Cursor"] = nextCursor;
  return { items, hasMore, nextCursor, headers };
}

export function buildCursorArgs(pagination: ParsedPagination): {
  cursor?: { id: string };
  skip?: number;
  take: number;
} {
  if (pagination.cursor) {
    return {
      cursor: { id: pagination.cursor },
      skip: 1,
      take: pagination.takePlusOne,
    };
  }
  return {
    ...(pagination.skip ? { skip: pagination.skip } : {}),
    take: pagination.takePlusOne,
  };
}
