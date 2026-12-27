# ERPsys — Authentication, Authorization, RBAC & Cross-Tenant Risk Audit

> Generated from actual source code at `2026-12-27T21:47:16.846Z`.

## 1. Authentication & Authorization Sequence Flow

```mermaid
sequenceDiagram
  autonumber
  actor U as User (Browser)
  participant P as proxy.ts (Next.js 16)
  participant A as API Route Handler
  participant R as rbac.ts / tenant.ts
  participant L as licensing/guard.ts
  participant DB as PostgreSQL 16 (erpsys_app + FORCE RLS)

  U->>P: Request /api/* (Cookie: erpsys_token)
  P->>P: Same-Origin CSRF check (mutating methods)
  P->>P: Redis/Memory distributed rate limit
  P->>A: Forward request
  A->>R: requirePermission(code)
  R->>R: Verify JWT signature & claims
  R->>DB: BEGIN + SELECT set_config('app.current_tenant_id', tenantId, true)
  R->>DB: Confirm User active + RolePermission contains code
  DB-->>R: Allowed (401/403 otherwise)
  opt Business Mutating Route
    A->>L: assertTenantLicenseWritable(tenantId)
    L->>DB: Check CustomerLicenseState (ACTIVE / GRACE / READ_ONLY)
  end
  A->>DB: Execute query inside withTenant() transaction (FORCE RLS)
  DB-->>A: Tenant-isolated rows only
  A-->>U: JSON Response + X-Content-Type-Options: nosniff
```

## 2. RBAC Permission Matrix (5 Roles × 19 Permissions)

| Permission | SystemAdmin | ProjectManager | SiteEngineer | Procurement | Accountant |
|---|:---:|:---:|:---:|:---:|:---:|
| `projects:read` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `projects:write` | ✅ | ✅ | — | — | — |
| `boq:read` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `boq:write` | ✅ | ✅ | ✅ | — | — |
| `boq:review` | ✅ | ✅ | — | — | — |
| `boq:approve` | ✅ | ✅ | — | — | — |
| `parties:read` | ✅ | ✅ | — | ✅ | ✅ |
| `parties:write` | ✅ | — | — | ✅ | — |
| `procurement:read` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `procurement:write` | ✅ | — | — | ✅ | — |
| `inventory:read` | ✅ | ✅ | ✅ | ✅ | — |
| `inventory:write` | ✅ | — | ✅ | ✅ | — |
| `commercial:read` | ✅ | ✅ | — | ✅ | ✅ |
| `commercial:write` | ✅ | ✅ | — | — | — |
| `commercial:approve` | ✅ | ✅ | — | — | ✅ |
| `finance:read` | ✅ | ✅ | — | — | ✅ |
| `finance:write` | ✅ | — | — | — | ✅ |
| `audit:read` | ✅ | ✅ | — | — | ✅ |
| `admin:manage` | ✅ | — | — | — | — |

## 3. Routes Accessible per Role

| Role | Permissions | Accessible Tenant API Routes | Pages Accessible |
|---|---:|---:|---|
| `SystemAdmin` | 19 / 19 | 77 / 77 | All 18 Tenant Pages (mutating actions gated by API RBAC) |
| `ProjectManager` | 14 / 19 | 60 / 77 | All 18 Tenant Pages (mutating actions gated by API RBAC) |
| `SiteEngineer` | 6 / 19 | 52 / 77 | All 18 Tenant Pages (mutating actions gated by API RBAC) |
| `Procurement` | 9 / 19 | 55 / 77 | All 18 Tenant Pages (mutating actions gated by API RBAC) |
| `Accountant` | 9 / 19 | 54 / 77 | All 18 Tenant Pages (mutating actions gated by API RBAC) |
| `Vendor Super Admin` | Isolated (`ERPsys-Platform`) | 44 platform endpoints | `vendor-admin` only (separate DB) |

## 4. Non-RBAC API Routes (Audited)

- `/api/auth/login` [POST] — `PUBLIC_OR_CUSTOM` (mutating)
- `/api/auth/logout` [POST] — `PUBLIC_OR_CUSTOM` (mutating)
- `/api/auth/me` [GET] — `SESSION_ONLY` (read-only)
- `/api/auth/mfa/confirm` [POST] — `SESSION_ONLY` (mutating)
- `/api/auth/mfa/disable` [POST] — `SESSION_ONLY` (mutating)
- `/api/auth/mfa/enroll` [POST] — `SESSION_ONLY` (mutating)
- `/api/auth/mfa/login-complete` [POST] — `PUBLIC_OR_CUSTOM` (mutating)
- `/api/auth/mfa/status` [GET] — `SESSION_ONLY` (read-only)
- `/api/auth/mfa/verify` [POST] — `SESSION_ONLY` (mutating)
- `/api/health` [GET] — `PUBLIC_OR_CUSTOM` (read-only)
- `/api/search` [GET] — `SESSION_ONLY` (read-only)

## 5. Missing Permissions & Cross-Tenant Risk Audit

### Clean Checks (PASS)
- **Tenant Models Missing RLS:** `0` (57 tables protected with `ENABLE + FORCE ROW LEVEL SECURITY`).
- **Unsafe Raw SQL (`$queryRawUnsafe` / `$executeRawUnsafe`):** `0`.
- **Pages Missing Authentication:** `0` (all non-public pages call `requirePageSession()`).
- **Direct `prisma.*` Outside `withTenant()`:** `2` — both intentional:
  - `src/app/api/auth/login/route.ts` → `Tenant`
  - `src/lib/backup/engine.ts` → `Permission`

### Real Findings & Recommendations
1. **`GET /api/search` — Session-Only Multi-Entity Read:** Isolated per tenant via `withTenant(tenantId)`, so **no cross-tenant leak**. However, it queries 14 entities (including `contracts`, `ipcs`, `purchaseOrders`, `parties`) without checking entity-specific RBAC read permissions — a `SiteEngineer` without `commercial:read` could see matching contract/IPC titles in global search.
2. **Page-Level RBAC Enforcement:** Every tenant Server Component enforces authentication (`requirePageSession()`), but does **not** enforce role checks before rendering read views (e.g., `/finance` or `/settings`). Mutating APIs correctly return `403`.
3. **Database Role Invariant (Deployment Risk):** RLS policies only block cross-tenant queries when `DATABASE_URL` connects as the non-superuser `erpsys_app` role (`NOBYPASSRLS`). Never point runtime traffic at the superuser `erpsys` role.
4. **Mutating Routes Without `assertTenantLicenseWritable()`:** 22 routes intentionally bypass write-lock so expired/read-only tenants can still authenticate, manage MFA, activate/recover licenses, export backups, request migration, file support tickets, and install security updates. Review whether `/api/settings/*` mutations should lock when expired.
