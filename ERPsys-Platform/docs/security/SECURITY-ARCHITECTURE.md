# Security Architecture

- **Asymmetric Signatures:** Ed25519 with canonical recursive-sorted JSON (`packages/security/src/index.ts`). Private keys never leave Vendor Platform Services.
- **Vendor Authentication:** `scrypt` (`N=16384`, 32-byte salt, timing-safe comparison), 5 attempts / 15 min lockout, RFC 6238 TOTP MFA required for high-risk actions (`licenses:revoke`, `recovery:approve`, `migrations:approve`, `releases:publish`, `staff:manage`, `config:manage`).
- **Dual Approval:** High-risk license recovery (`SERVER_LOSS` or repeated recoveries in 30 days) requires approval from **two distinct vendor admins**.
- **Token Separation:** Customer ERP tokens and Vendor Platform tokens use separate secrets, issuers (`erpsys-vendor-platform`), and audiences (`erpsys-vendor-admin`).
- **Backup Confidentiality:** `AES-256-GCM` authenticated encryption + KEK/DEK envelope encryption. Vendor License Admins receive only opaque `kmsRewrapReference` strings and can never decrypt customer backups.
- **Web Hardening:** Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `SameSite=Strict` + `HttpOnly` cookie, Origin CSRF checks, DOM `textContent` construction (no raw HTML injection).
- **Honest Limitations:**
  - Offline self-hosted systems running on customer-controlled hardware cannot be mathematically prevented from reverse engineering or VM snapshot clock rollbacks.
  - Offline revocation propagates only when the customer installation checks in or receives a revocation list update.
