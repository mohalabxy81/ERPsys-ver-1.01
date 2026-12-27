# ERPSYS ENTERPRISE — LICENSING VERIFICATION REPORT

**Report Date:** 2026-12-27

---

## 1. Architecture Verified
- **Asymmetric Ed25519 Signing:** Private signing keys reside exclusively in `ERPsys-Platform` (gitignored `keys/` or KMS env). Customer ERP possesses **only** `LICENSE_PUBLIC_KEY` and `UPDATE_PUBLIC_KEY`.
- **Supported Modes:** `MONTHLY`, `ANNUAL`, `PERPETUAL`, `CLOUD`, `SELF_HOSTED`, offline activation, configurable grace periods, monotonic clock rollback watermark.
- **Customer Data Ownership Guarantee:** Expired, revoked, or unlicensed installations become read-only (`HTTP 402 LicenseReadOnlyError`) in `LICENSE_ENFORCEMENT=strict` mode — customer data is **never** deleted or encrypted, and `GET`, `backups`, `migration/export`, `license`, `support`, `updates`, `settings`, `auth`, and `health` routes remain exempt.

---

## 2. Full Route Enforcement Coverage
- **All `40/40` mutating non-exempt business API route files** now invoke `assertTenantLicenseWritable(tenantId)`:
  - Projects, WBS, BOQ (items, import, copy, revisions, templates, apply, measurement sheets, import-preview), Rate Analysis, Schedule & Primavera (export/launch)
  - Estimation (spaces, finish systems, estimates)
  - Catalog (brands, categories, offers, products, specs, import-preview) & Materials
  - Suppliers, Contractor Work Rates, Subcontracts, Contracts/Variation Orders, IPCs
  - Procurement (purchase orders, GRN, invoices, stock moves)
  - Field Operations (daily reports, RFI, NCR, HSE, documents, document attachments upload/delete)
- Verified automatically by static filesystem assertion in `tests/phase19-commercial-readiness.test.ts`.

---

## 3. Vendor Platform Persistence (`erpsys_platform_db`)
- Replaced production reliance on JSON-only storage with `PgPlatformStore` (`ERPsys-Platform/apps/licensing-api/src/pg-store.ts`) backed by `VENDOR_DATABASE_URL`.
- Schema (`20261226_init_vendor_platform/migration.sql`) verified on isolated live PostgreSQL 16 (**24 tables** including `VendorRole`, `VendorPermission`, `VendorRolePermission`, `VendorUser`, `CustomerAccount`, `CommercialPlan`, `Subscription`, `License`, `ServerRegistration`, `LicenseActivation`, `LicenseRecoveryRequest`, `RecoveryAuthorization`, `MigrationRequest`, `MigrationApproval`, `SoftwareRelease`, `UpdatePackage`, `UpdateInstallation`, `BackupPolicy`, `BillingInvoice`, `PaymentRecord`, `VendorSupportTicket`, `SecurityEvent`, `PlatformAuditLog`, `PlatformConfigKV`).
- Safe non-destructive JSON→PG migration preserves the legacy `platform-store.json` file untouched.
- Advisory transaction lock (`pg_advisory_xact_lock`) prevents concurrent update loss.

---

## 4. Tests Executed & Results
- Ed25519 signing/tamper/wrong-key rejection, grace period, perpetual offline, clock rollback, revoked/superseded activations (`platform-security.test.ts` + `phase17`): `PASS`
- End-to-end Licensing API, dual approval lost-server recovery without old server, migration export vs transfer separation (`platform-security.test.ts`): `PASS`
- All 40 business mutation routes guarded + live `strict` mode (`402` expired vs allowed perpetual offline) (`phase19`): `PASS`
- `PgPlatformStore` JSON→PG migration, relational sync (24 tables), concurrent writes, and restart recovery (`platform-production.test.ts`): `PASS`
- Redis distributed rate limiting shared across 2 independent `licensing-api` instances (`platform-production.test.ts`): `PASS`
