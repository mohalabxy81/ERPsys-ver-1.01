# ERPsys Enterprise Platform — Architecture Assessment & Master Plan

**Date:** 2026-12-26  
**Baseline Commit:** `0e10e54` (`main`) → **Development Branch:** `feat/enterprise-platform`  
**Customer ERP Repository:** `D:\code\ERPsys` (`https://github.com/mohalabxy81/ERPsys`)  
**Separate Vendor Platform:** `D:\code\ERPsys-Platform` (independently deployable, never bundled into customer installations)

---

## 1. Current Architecture Report

- **Framework & Runtime:** Next.js `16.5.0` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`, `src/proxy.ts`), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, Node.js `v24.18.0`.
- **Database & ORM:** PostgreSQL `16` (`docker-compose.yml`, port `5433`, Adminer on `8080`), Prisma ORM `6.19.3`, `50` models in `prisma/schema.prisma`.
- **Tenant Isolation:** Transaction-local `set_config('app.current_tenant_id', $1, true)` via `withTenant(tenantId, fn)` (`src/lib/prisma.ts`) backed by `FORCE ROW LEVEL SECURITY` (`prisma/rls_policies.sql`) and restricted DB role `erpsys_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`).
- **Authentication:** `HS256` JWT via `jose` (`8h` expiration), `HttpOnly` + `SameSite=Lax` + production `Secure` cookie `erpsys_token` (also accepts `Authorization: Bearer`), passwords hashed with `scrypt` (32-byte random salt, `N=16384, r=8, p=1`) + `timingSafeEqual`.
- **Authorization:** Database-driven RBAC (`Role`, `Permission`, `RolePermission`) via `requirePermission(...)`. Five roles: `SystemAdmin`, `ProjectManager`, `SiteEngineer`, `Procurement`, `Accountant`.
- **Network / Proxy Controls:** `src/proxy.ts` enforces same-origin CSRF/CORS checking (`Origin` vs `Host` or `ALLOWED_ORIGINS`), per-IP rate limiting (`5/15min` login, `180/min` API), `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store, private`. `next.config.ts` sets `CSP`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` (production), and `poweredByHeader: false`.
- **Precision Math:** `decimal.js` (`ROUND_HALF_UP`) across BOQ, Rate Analysis, Commercial IPC, ZATCA VAT, 3-Way Match, Takeoff, Pricing, BBS, and EVM (`NO_DATA` guard).
- **Existing Baseline Tests:** `npm test` executed on `2026-12-26`: **51/52 passed**. The single failure (`tests/phase1.test.ts:70`) asserts `tenantAProjects.length >= 2`, which fails on a cleaned database with 0 demo projects. This test must be made self-contained without re-seeding demo data.

---

## 2. Existing Features Inventory & Classification

| Area / Module | Classification | Current Status & Location |
|---|---|---|
| Executive Dashboard & Smart Insights | `EXISTING` | `/`, `/api/insights`, `src/lib/insights/engine.ts` |
| Projects & WBS (23-package standard) | `EXISTING` | `/projects`, `/projects/[id]`, `/api/projects/**`, `/api/projects/[id]/wbs` |
| CPM Scheduling, Gantt & Primavera P6 (.xer/.xlsx) | `EXISTING` | `/schedule`, `/api/projects/[id]/schedule/**`, `src/lib/schedule/**` |
| BOQ, Revisions, Templates & JMS | `EXISTING` | `/boq`, `/api/boq/**`, `/api/projects/[id]/boq/**` |
| Pricing, Rate Analysis & BBS | `EXISTING` | `/pricing`, `/api/projects/[id]/rate-analysis` |
| Space Estimation, Openings & Reconciliation | `EXISTING` | `/estimation`, `/api/estimation/**` |
| Construction Lifecycle (8 Stages) | `EXISTING` | `/lifecycle`, `/api/projects/[id]/lifecycle` |
| Commercial Catalog, Brands, Specs & Offers | `EXISTING` | `/catalog`, `/api/catalog/**` |
| Suppliers, Subcontractors & Work Rates | `EXISTING` | `/suppliers`, `/api/suppliers`, `/api/contractors/work-rates` |
| Subcontracts, VOs, IPCs, ZATCA TLV/UBL & Print | `EXISTING` | `/subcontracts`, `/subcontracts/ipcs/[id]/print`, `/api/commercial/**` |
| Procurement, PO, GRN, 3-Way Match, Inventory & Print | `EXISTING` | `/procurement`, `/procurement/invoices/[id]/print`, `/api/procurement/**` |
| Finance, Cost Ledger, Cashflow & Audit Log | `EXISTING` | `/finance`, `/api/finance/cost-ledger`, `/api/audit` |
| Field Ops (Daily Reports, RFI, NCR, HSE, CDE) | `EXISTING` | `/field`, `/api/field/**` |
| Civil Engineer Guide & Glossary | `EXISTING` | `/guide`, `src/components/GuideClient.tsx` |
| Global Search (`Ctrl+K`) | `EXISTING` | `/api/search`, `src/components/GlobalSearchBar.tsx` |
| Multi-Tenant RLS & RBAC Foundation | `PARTIALLY IMPLEMENTED` | Has tenant/role/permission checks; lacks branch/project-scoped RBAC, MFA/TOTP, and session management UI |
| Enterprise Customer Settings (`/settings`, 17 modules) | `MISSING` | `Tenant.settingsJson` and `OrganizationUnit` exist, no UI or APIs |
| Application Separation (Customer vs Vendor vs Services) | `MISSING` | Only Customer ERP exists today |
| Cryptographic Software Licensing (Ed25519, Offline) | `MISSING` | Not implemented |
| License Recovery (Lost Server, Superseded Activation) | `MISSING` | Not implemented |
| Data Migration Workflows & Portable Export | `MISSING` | Not implemented |
| Encrypted Automated Backups (AES-256-GCM, 1 Weekly) | `MISSING` | Not implemented |
| KMS / Envelope Encryption & Privacy Separation | `MISSING` | Not implemented |
| Signed Software Update Distribution & Safe Install | `MISSING` | Not implemented |
| Vendor Control Center & Platform Services | `MISSING` | Must live outside `D:\code\ERPsys` in `D:\code\ERPsys-Platform` |
| Commercial Deployment Packs (SaaS / Self-Hosted / Vendor) | `PARTIALLY IMPLEMENTED` | Only single dev `docker-compose.yml` exists |

---

## 3. Security Assessment (Baseline)

**Strengths:** Strong scrypt hashing (32B salt), uniform login error messages, `5/15min` rate limiting, `HttpOnly`/`SameSite=Lax`/prod-`Secure` JWT cookies, parameterized Prisma queries (`$executeRaw` only for `set_config`), `FORCE ROW LEVEL SECURITY` on all tenant tables + `RefreshToken`, CSP + security headers, CSRF Origin/Host check, formula injection neutralization in CSV/Excel, audit logging for mutations.

**Open Baseline Risks to Address:**
1. **No MFA/TOTP** for high-privilege customer actions or vendor administration.
2. **In-memory rate limiting** (single-instance only; Redis adapter needed for horizontal SaaS scaling).
3. **File upload size/extension validation** in `boq/import` and `schedule/primavera` routes needs explicit byte caps (`10MB`) and MIME/extension checks before buffering.
4. **No centralized secret encryption helper** for integration credentials stored inside `Tenant.settingsJson` (must use AES-256-GCM and never return plaintext credentials to browsers).
5. **No cryptographic licensing/update signing** yet (requires Ed25519 asymmetric signing with private key strictly isolated in Vendor Platform).
6. **Dependency advisories (`npm audit --omit=dev`):** 7 indirect advisories (`deepmerge-ts`/`effect` via `prisma`, `unzipper`/`uuid` via `exceljs`); do NOT run `npm audit fix --force` (breaking downgrades/major bumps).

---

## 4. Gap Analysis Summary

| Requirement | Status | Implementation Target |
|---|---|---|
| 17-module `/settings` hub (AR/EN, RTL/LTR, Light/Dark, searchable) | `MISSING` | `D:\code\ERPsys\src\app\settings\page.tsx` + `/api/settings/**` |
| Strict 3-app separation | `MISSING` | Customer: `D:\code\ERPsys`; Platform: `D:\code\ERPsys-Platform` |
| Ed25519 signed licenses (Monthly/Annual/Perpetual, Cloud/Self-Hosted) | `MISSING` | `ERPsys-Platform/packages/security`, `licensing-sdk`, `apps/licensing-api` |
| Offline verification + 7-day configurable grace + clock rollback guard | `MISSING` | `licensing-sdk` + `ERPsys/src/lib/licensing/**` |
| Read-only expiration policy (never delete/encrypt customer data) | `MISSING` | `ERPsys/src/lib/licensing/guard.ts` |
| Lost-server license recovery + superseded old activations | `MISSING` | `apps/licensing-api` + `apps/vendor-admin` + `/api/license/recovery` |
| Data migration separating export auth from license transfer auth | `MISSING` | `apps/licensing-api` + `/api/migration/**` |
| AES-256-GCM encrypted backups + atomic 1-weekly retention | `MISSING` | `ERPsys/src/lib/backup/engine.ts` + `/api/backups/status` |
| Envelope encryption / KMS interface (vendor cannot read backups) | `MISSING` | `ERPsys-Platform/packages/security` + KMS adapter interface |
| Ed25519-signed updates + mandatory backup + explicit admin approval | `MISSING` | `apps/update-service` + `/api/updates/**` |
| Separate Vendor Control Center (independent auth, MFA, dual approval) | `MISSING` | `D:\code\ERPsys-Platform\apps\vendor-admin` |
| All 15 critical security tests | `MISSING` | Automated tests in both repos |

---

## 5. Proposed Target Architecture

```
D:\code\ERPsys\                         # Application A: Customer ERP (deployable standalone)
  src/app/settings/                     # 17-module Enterprise Settings Hub
  src/app/api/settings/**               # Company, Branches, Users, Roles, Modules, Integrations
  src/app/api/license/**                # Read-only status, offline activation, recovery request
  src/app/api/updates/**                # Check signed manifest, approve, mandatory backup, status
  src/app/api/backups/**                # Encrypted backup status, create, verify, restore request
  src/app/api/migration/**              # Portable export & migration request
  src/app/api/support/**                # Support tickets
  src/lib/licensing/                    # Public-key-ONLY Ed25519 verifier & enforcement guard
  src/lib/backup/                       # AES-256-GCM backup engine + envelope KMS adapter
  src/lib/security/                     # Sanitization, secret vault (AES-256-GCM), TOTP MFA
  src/lib/updates/                      # Signed manifest verifier & safe update coordinator
  prisma/migrations/20261226_.../       # Additive, non-destructive customer tables + RLS

D:\code\ERPsys-Platform\                # Applications B & C (NEVER bundled into customer ERP)
  packages/
    shared-contracts/                   # Public TypeScript types & schemas (NO secrets)
    security/                           # Ed25519, AES-256-GCM, envelope KMS, scrypt, TOTP, HMAC
    validation/                         # Strict runtime input validators
    licensing-sdk/                      # Public verification SDK (NO private keys)
  apps/
    licensing-api/                      # App C1: Licensing, Activations, Recovery, Migrations, Billing, Audit
    update-service/                     # App C2: Signed software release catalog & manifest signing
    vendor-admin/                       # App B: Separate Vendor Control Center (independent auth, MFA, RBAC)
  prisma/schema.prisma                  # Separate vendor DB schema (never shared with customer DB)
  infrastructure/                       # docker-compose.{saas,selfhosted,vendor}.yml, nginx, env templates
  docs/                                 # Architecture, security, licensing, recovery, ops, API contracts
```

---

## 6. Database Migration Plan (Non-Destructive & Additive)

1. **Zero drops, zero deletes, zero resets.** All existing 50 models remain intact.
2. **Customer ERP (`D:\code\ERPsys`):** Add migration `20261226_enterprise_platform_customer` containing:
   - `CustomerLicenseState` (tenant-scoped; stores signed license blob, public metadata, watermark, status — NO private keys)
   - `CustomerBackupRecord` (backup type, SHA-256, AES-256-GCM metadata, wrapped DEK, verification status, weekly promotion)
   - `CustomerUpdateRequest` (release version, manifest verification, pre-update backup ref, approval audit)
   - `CustomerMigrationRequest` (tracking no, direction, separated `dataExportAuthorized` & `licenseTransferAuthorized` flags)
   - `CustomerRecoveryRequest` (tracking no, scenario, new installation ID, superseded activation tracking)
   - `CustomerSupportTicket` (ticket no, category, priority, status)
   - Apply `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, tenant policy, and `GRANT` to `erpsys_app`.
   - Include `rollback.sql` for non-production reversal.
3. **Vendor Platform (`D:\code\ERPsys-Platform`):** Separate PostgreSQL schema (`erpsys_platform_db`) in `ERPsys-Platform/prisma/schema.prisma` with `VendorUser`, `VendorRole`, `VendorPermission`, `CustomerAccount`, `CommercialPlan`, `Subscription`, `License`, `LicenseActivation`, `LicenseRecoveryRequest`, `ServerRegistration`, `MigrationRequest`, `MigrationApproval`, `SoftwareRelease`, `UpdatePackage`, `UpdateInstallation`, `BackupPolicy`, `RecoveryAuthorization`, `BillingInvoice`, `PaymentRecord`, `SecurityEvent`, `PlatformAuditLog`. Zero customer project/financial/document tables exist here.

---

## 7. Application Separation Plan

- **Physical:** `D:\code\ERPsys` and `D:\code\ERPsys-Platform` are separate directories with separate `package.json` files and deployment artifacts.
- **Route Boundary:** Customer ERP has zero `/vendor/*` or `/admin/*` global platform routes; Vendor Control Center runs on a separate host/port (`4100` dev, `admin.<vendor-domain>` prod).
- **Identity Boundary:** Customer JWTs (`HS256`, `JWT_ACCESS_SECRET`) cannot authenticate to `vendor-admin` or `licensing-api` (`VENDOR_JWT_SECRET`, separate `issuer`/`audience`, mandatory MFA step-up for high-risk ops).
- **Key Boundary:** `LICENSE_PRIVATE_KEY` (Ed25519) lives ONLY in Vendor Platform KMS/env. Customer ERP receives ONLY `LICENSE_PUBLIC_KEY`. Customer backup keys use envelope encryption (KEK stays customer-controlled or KMS-wrapped); vendor License Administrators have zero permission or key material to decrypt backups.

---

## 8. Implementation Roadmap

1. **Phase 1 (Complete):** Repo audit, branch `feat/enterprise-platform`, baseline tests, this assessment doc.
2. **Phase 2:** Separate `ERPsys-Platform` foundation (`packages/shared-contracts`, `security`, `validation`, `licensing-sdk`) + real Ed25519 licensing, AES-256-GCM envelope backup, TOTP MFA.
3. **Phase 3:** `apps/licensing-api` & `apps/update-service` + separate `prisma/schema.prisma`.
4. **Phase 4:** `apps/vendor-admin` (independent Vendor Control Center covering all 18 navigation sections, MFA, dual approval, live metrics, approval queues).
5. **Phase 5:** Customer ERP additive Prisma schema + migration + RLS + `src/lib/{licensing,backup,updates,security}`.
6. **Phase 6:** Customer ERP `/settings` (17 modules, AR/EN, RTL/LTR, Light/Dark, searchable) + all Customer APIs (`/api/settings/**`, `/api/license/**`, `/api/updates/**`, `/api/backups/**`, `/api/migration/**`, `/api/support/**`) + sidebar entry.
7. **Phase 7:** Fix upload size/extension guards & self-contained `tests/phase1.test.ts`; add comprehensive test suites covering all 15 critical security scenarios.
8. **Phase 8:** Commercial deployment configs (Cloud SaaS, Self-Hosted, Vendor Platform) & full documentation suite.
9. **Phase 9:** Full end-to-end verification (`lint`, `tsc`, `npm test`, `npm run build` in `ERPsys` + `node --test` in `ERPsys-Platform` + live RLS migration check).

---

## 9. Testing Strategy

- **Unit & Crypto:** Ed25519 sign/verify, tamper rejection, perpetual offline, expired grace → read-only, clock rollback detection, AES-256-GCM encryption/decryption, envelope wrapping separation of duties, TOTP MFA.
- **Workflow:** Lost-server recovery without old server, dual-approval escalation, separated export vs license migration auth, atomic weekly backup promotion preserving old valid backup on failure, signed update approval & pre-update backup gating.
- **Security & Isolation:** All 15 critical security tests from Section 20 executed directly with Node test runner.
- **Regression:** All existing 52 ERPsys tests + ESLint + TypeScript + Next.js production build.

---

## 10. Risk Register

| Risk | Severity | Mitigation & Honest Limitation |
|---|---|---|
| Local OS clock manipulation on permanently offline servers | Medium | Watermark last-seen UTC time and flag rollback; **limitation:** cannot fully prevent root-level VM snapshot rollback offline. |
| Reverse engineering of self-hosted software | Medium | Distribute compiled builds without vendor code/keys, signed manifests, legal license terms; **limitation:** customer-controlled hardware cannot be mathematically un-modifiable. |
| Permanently offline revocation latency | Medium | Policy-based short renewal cycles for subscriptions; perpetual licenses retain signed rights until explicitly migrated/superseded on next check-in. |
| Indirect `npm audit` findings (`prisma`, `exceljs`) | High (latent) | Avoid writing uploaded archives to disk; enforce strict `10MB` caps & extension checks; monitor upstream non-breaking patches. |
| In-memory rate limiting in multi-node SaaS | Medium | Production SaaS compose includes Redis hook; replace in-memory map with Redis store before running >1 replica. |
| Non-reversible DB migrations during failed updates | High | Mandatory verified `AES-256-GCM` pre-update backup before any update enters maintenance mode. |
