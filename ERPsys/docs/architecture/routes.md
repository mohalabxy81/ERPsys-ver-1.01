# ERPsys — Complete Route Mapping (Tenant vs Dev-Only vs Super Admin)

> Generated from actual source code at `2026-12-27T21:47:16.846Z`.

## 1. Tenant & Public Frontend Routes (`ERPsys/src/app`)

| Route | File | Module | Scope | Auth Guard | Loading UX | Incoming Refs | Prisma Models |
|---|---|---|---|---|---|---:|---:|
| `/` | `src/app/page.tsx` | Dashboard & Shell | TENANT | requirePageSession() | `loading.tsx` + Suspense | 6 | 9 |
| `/boq` | `src/app/boq/page.tsx` | BOQ & Takeoff | TENANT | requirePageSession() | Suspense | 5 | 1 |
| `/catalog` | `src/app/catalog/page.tsx` | Catalog | TENANT | requirePageSession() | Suspense | 3 | 5 |
| `/estimation` | `src/app/estimation/page.tsx` | Estimation & Pricing | TENANT | requirePageSession() | Suspense | 2 | 3 |
| `/field` | `src/app/field/page.tsx` | Field & CDE | TENANT | requirePageSession() | `loading.tsx` + Suspense | 4 | 6 |
| `/finance` | `src/app/finance/page.tsx` | Finance & Cost | TENANT | requirePageSession() | `loading.tsx` + Suspense | 3 | 3 |
| `/guide` | `src/app/guide/page.tsx` | Dashboard & Shell | TENANT | requirePageSession() | Suspense | 1 | 0 |
| `/lifecycle` | `src/app/lifecycle/page.tsx` | Projects & WBS | TENANT | requirePageSession() | Suspense | 3 | 1 |
| `/login` | `src/app/login/page.tsx` | Auth & RBAC | PUBLIC | Public | Suspense | 3 | 0 |
| `/pricing` | `src/app/pricing/page.tsx` | Estimation & Pricing | TENANT | requirePageSession() | Suspense | 2 | 1 |
| `/procurement` | `src/app/procurement/page.tsx` | Procurement & Inventory | TENANT | requirePageSession() | `loading.tsx` + Suspense | 5 | 5 |
| `/procurement/invoices/[id]/print` | `src/app/procurement/invoices/[id]/print/page.tsx` | Procurement & Inventory | TENANT | requirePageSession() | Suspense | 1 | 2 |
| `/projects` | `src/app/projects/page.tsx` | Projects & WBS | TENANT | requirePageSession() | Suspense | 6 | 1 |
| `/projects/[id]` | `src/app/projects/[id]/page.tsx` | Projects & WBS | TENANT | requirePageSession() | Suspense | 2 | 1 |
| `/schedule` | `src/app/schedule/page.tsx` | Schedule & EVM | TENANT | requirePageSession() | Suspense | 6 | 1 |
| `/settings` | `src/app/settings/page.tsx` | Platform & Governance | TENANT | requirePageSession() | Suspense | 1 | 0 |
| `/subcontracts` | `src/app/subcontracts/page.tsx` | Subcontracts & IPC | TENANT | requirePageSession() | Suspense | 5 | 1 |
| `/subcontracts/ipcs/[id]/print` | `src/app/subcontracts/ipcs/[id]/print/page.tsx` | Subcontracts & IPC | TENANT | requirePageSession() | Suspense | 1 | 2 |
| `/suppliers` | `src/app/suppliers/page.tsx` | Suppliers & Parties | TENANT | requirePageSession() | Suspense | 4 | 2 |

## 2. Development-Only Routes (404 in Production)

| Route | File | Module | Scope | Access Control |
|---|---|---|---|---|
| `/dev/architecture` | `src/app/dev/architecture/page.tsx` | Dev Tools | `DEV_ONLY` | `NODE_ENV=development` + localhost + `SystemAdmin` |

> `/dev/architecture` and `/api/dev/architecture` unconditionally return **404** when `NODE_ENV !== "development"` or when accessed from a non-localhost host, and block non-`SystemAdmin` tenant users even in development.

## 3. Super Admin / Vendor Control Center Routes (`ERPsys-Platform` — Isolated!)

These routes are **NOT** part of the customer `ERPsys` Next.js application. They run inside `ERPsys-Platform` against `erpsys_platform_db`.

| Service | Method | Path | Source File |
|---|---|---|---|
| `licensing-api` | `GET` | `/health` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/auth/login` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/licensing/activate` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/licensing/recovery-requests` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/migrations/requests` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/public-keys` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/updates/latest` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/overview` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/customers` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/customers` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/licenses` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/licenses` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/licenses/revoke` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/recovery` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/recovery/decide` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/migrations` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/migrations/decide` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/releases` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/releases` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/subscriptions` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/subscriptions` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/licenses/suspend` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/activations` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/billing` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/billing/invoices` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/billing/payments` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/support` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/support` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/security` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/audit` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/staff` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `POST` | `/api/v1/vendor/staff` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `GET` | `/api/v1/vendor/config` | `apps/licensing-api/src/server.ts` |
| `licensing-api` | `PATCH` | `/api/v1/vendor/config` | `apps/licensing-api/src/server.ts` |
| `update-service` | `GET` | `/health` | `apps/update-service/src/server.ts` |
| `update-service` | `GET` | `/api/v1/updates/manifest` | `apps/update-service/src/server.ts` |
| `update-service` | `GET` | `/api/v1/updates/packages/` | `apps/update-service/src/server.ts` |
| `vendor-admin` | `GET` | `/health` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `GET` | `/api/session` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `POST` | `/api/login` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `POST` | `/api/logout` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `GET` | `/api/public-keys` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `GET` | `/assets/styles.css` | `apps/vendor-admin/src/server.ts` |
| `vendor-admin` | `GET` | `/assets/app.js` | `apps/vendor-admin/src/server.ts` |

## 4. Unused & Broken Route Summary

- **Broken Frontend Links:** `0`
- **Broken API Call Targets:** `0`
- **Orphan Pages:** `0`
- **Headless / Uncalled Tenant APIs:** `3` (see [api-map.md](./api-map.md))
