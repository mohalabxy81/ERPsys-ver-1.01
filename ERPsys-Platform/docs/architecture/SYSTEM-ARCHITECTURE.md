# System Architecture — ERPsys Enterprise Platform

## Strict Three-Application Separation
1. **App A — Customer ERP (`D:\code\ERPSYSTEM\ERPsys`)**
   - Construction ERP modules, multi-tenant PostgreSQL RLS, `/settings` (17 modules), read-only license viewer, encrypted backup & export, approved update installer.
   - Contains **ZERO** vendor admin routes, **ZERO** vendor nav links, **ZERO** vendor tables, and **ZERO** private signing keys.
2. **App B — Vendor Control Center (`D:\code\ERPSYSTEM\ERPsys-Platform\apps\vendor-admin`)**
   - Separate web app (`127.0.0.1:4100`), isolated cookie/session (`erpsys_vendor_session`, `HttpOnly; SameSite=Strict`), strict CSP (`script-src 'self'`), same-origin allowlisted proxy, 18 management sections.
3. **App C — Platform Services (`apps/licensing-api` on `4200` + `apps/update-service` on `4300`)**
   - Owns Ed25519 private signing keys (loaded from KMS or gitignored `keys/`), customer/license/subscription/activation/recovery/migration/billing/audit/security state.
   - Separate PostgreSQL schema (`prisma/schema.prisma` targeting `erpsys_platform_db`).

## Data & Trust Boundaries
- Customer ERP → Licensing API: sends minimal activation/recovery/migration metadata (`licenseId`, `installationId`, hashed server fingerprint, app version, nonce). **Never** sends projects, BOQs, contracts, invoices, passwords, or backup keys.
- Customer ERP ← Licensing API: receives Ed25519-signed license envelopes & release manifests verified offline using the public key only.
- Vendor Control Center → Licensing API: Bearer JWT (`iss: erpsys-vendor-platform`, `aud: erpsys-vendor-admin`, `mfaVerified`) with RBAC + MFA step-up.
