# ERPSYS ENTERPRISE — BACKUP & DISASTER RECOVERY REPORT

**Report Date:** 2026-12-27

---

## 1. Architecture & Policy Implemented
- **Format:** `ERPSYS-PORTABLE-EXPORT-V2` (`schemaVersion: 2.0.0`), covering **all 58 Prisma models**:
  - `56` models `INCLUDED` (including `Document` and binary `DocumentAttachment` payloads embedded with SHA-256 verification).
  - `1` model `GLOBAL_REFERENCE` (`Permission`).
  - `1` model `EXCLUDED_SESSION_SECRET` (`RefreshToken` — intentionally excluded for session safety).
- **Encryption:** AES-256-GCM envelope encryption with per-backup random 256-bit DEKs wrapped via pluggable KMS abstraction (`src/lib/security/kms.ts`: `CUSTOMER_LOCAL_KEK`, `HASHICORP_VAULT`, `AWS_KMS`, `AZURE_KEYVAULT`).
- **Key Rotation & Revocation:** `BACKUP_PREVIOUS_KEKS_JSON` preserves decryptability of rotated v1 archives under v2 active keys; `BACKUP_REVOKED_KEY_IDS` blocks new wraps under revoked keys.
- **Crash-Consistent Weekly Retention (Strictly 1 Active Recovery Backup):**
  1. Write encrypted archive to `.staging.enc.json`.
  2. Round-trip decrypt + SHA-256 + schema compatibility check before promotion.
  3. Rename to immutable `weekly-<backupId>.enc.json` (never overwrites prior valid file).
  4. Commit DB promotion (`isActiveRecovery: true`) first.
  5. Replicate and round-trip verify on S3/MinIO when `BACKUP_OBJECT_STORE_*` is configured.
  6. Remove old weekly file (local & S3) **only after** verification and DB commit succeed.
  7. Admin notification (`Notification` row) automatically dispatched on any failure (`notifyBackupFailureAdmins`).
- **External Storage Adapter (`src/lib/backup/storage.ts`):** Pure-Node AWS SigV4 S3-compatible client (Amazon S3, MinIO, R2, B2, Spaces) with transient-error retries, `PUT`/`GET`/`HEAD`/`LIST`/`DELETE`, key-path traversal guards, and health/capacity checks (`checkBackupStorageHealthAsync`).

---

## 2. Affected Files
- `src/lib/backup/storage.ts`
- `src/lib/backup/engine.ts`
- `src/lib/security/kms.ts`
- `src/lib/security/vault.ts`
- `src/lib/documents/storage.ts`
- `src/app/api/backups/status/route.ts`
- `src/app/api/backups/restore/route.ts`

---

## 3. Tests Executed & Results
- **58/58 Model Coverage Matrix (`phase18`):** `PASS`
- **Full Encrypted V2 Backup → KEK Rotation → Clean Isolated Tenant Restore (`phase18`):** `PASS` (exact record counts & financial totals `1500000`/`500000`/`100000`/`25000` reconciled)
- **Simulated Verification Failure & DB Commit Failure (`phase17` & `phase18`):** `PASS` (previous valid weekly backup preserved; failure notification row confirmed created!)
- **S3-Compatible Storage Adapter (`phase19`):** `PASS` (SigV4 headers verified, retry recovery after transient `503`, `PUT`/`GET`/`HEAD`/`LIST`/`DELETE`, health probe)
- **Enterprise KMS Providers (`phase19`):** `PASS` (mock Vault Transit, AWS KMS, Azure Key Vault, revocation policy, audit event schema)
- **Binary Attachment Backup & Restore (`phase19`):** `PASS` (PDF uploaded to Tenant 1, encrypted backup created, restored into isolated Tenant 2, binary bytes and SHA-256 verified identical)

---

## 4. External Infrastructure Still Required
- Live Amazon S3 / MinIO bucket with Object Lock/versioning and cross-region replication.
- Live HashiCorp Vault / AWS KMS / Azure Key Vault instance with customer-controlled IAM policy separating license admins from recovery officers.
- Scheduled cron/worker invoking daily and weekly backup jobs with off-host monitoring alerts.
