# ERPSYS ENTERPRISE — REMAINING RISKS & ACTION PLAN

**Report Date:** 2026-12-27  
**Current Classification:** **`CONDITIONALLY READY`**

---

## 1. External Infrastructure & Operational Gaps

| ID | Risk / Gap | Severity | Mitigation Already In Code | Required Action Before Commercial GA |
|---|---|---|---|---|
| **RSK-01** | No live S3/MinIO object store connected in local dev | `HIGH` | Full SigV4 `S3CompatibleStorageAdapter` + retries + round-trip verification implemented and mock-tested | Provision S3/MinIO bucket with Object Lock & versioning; run live DR restore drill |
| **RSK-02** | No live external KMS/HSM connected in local dev | `HIGH` | `kms.ts` abstraction for Vault Transit, AWS KMS, Azure Key Vault + key revocation + rotation history | Provision Vault/AWS KMS/Azure KV; enforce IAM separation (`LICENSE_ADMIN` vs `BACKUP_RECOVERY_OFFICER`) |
| **RSK-03** | `docker build` not executed locally (`node:24-alpine` uncached) | `HIGH` | Multi-stage non-root Dockerfiles, `.dockerignore`, Compose stacks validated `exit 0`, CI build checks ready | Run `docker build` + full multi-container staging smoke test with TLS certificates |
| **RSK-04** | `ERPsys-Platform` not yet a private Git repository | `HIGH` | Clean `.gitignore`, zero committed secrets, `.github/workflows/ci.yml` ready | `git init` inside `D:\code\ERPSYSTEM\ERPsys-Platform` and push to a separate **private** remote repo |
| **RSK-05** | `MFA_REQUIRED_FOR_HIGH_RISK` defaults to `false` for backward compatibility | `MEDIUM` | Full TOTP MFA enrollment, recovery codes, login challenge, step-up enforcement, and UI complete | Enroll all admin users and set `MFA_REQUIRED_FOR_HIGH_RISK=true` in production Cloud SaaS |
| **RSK-06** | No live ClamAV daemon configured in local dev | `MEDIUM` | Real TCP `INSTREAM` scanner implemented (`CLEAN`/`INFECTED`/`SKIPPED_SCANNER_UNAVAILABLE`) | Deploy ClamAV sidecar in SaaS/enterprise stacks and set `MALWARE_SCAN_REQUIRED=true` |
| **RSK-07** | 7 indirect `npm audit --omit=dev` advisories in `ERPsys` (`0` critical, `6` high, `1` moderate) | `MEDIUM` | `ERPsys-Platform` has `0` vulnerabilities; no `--force` breaking upgrade performed | Schedule controlled upgrade of `prisma`/`exceljs` transitive deps with full regression run |
| **RSK-08** | Self-hosted VM snapshot clock rollback & offline revocation delay | `LOW` (Inherent) | Ed25519 signatures + monotonic clock watermark + periodic online check-in | Document in SLA/licensing agreement; use online attestation where required |
| **RSK-09** | `Document` binary attachments backup embedded as Base64 JSON inside V2 archives | `MEDIUM` (Scale) | Verified intact for moderate files with SHA-256 checks | For multi-GB attachment sets in SaaS, replicate S3 attachment bucket directly alongside DB backup |
| **RSK-10** | 14 non-blocking Turbopack dynamic-fs build warnings (`primavera/launch`, `backup/engine`, `backup/storage`) | `LOW` | Production build succeeds (`EXIT 0`, `87/87` routes) | Optionally add `/*turbopackIgnore: true*/` comments where intentional to shrink standalone traces |
| **RSK-11** | Manual browser UI walkthrough of MFA & Settings studio pending | `LOW` | Build, lint, TypeScript, and API lifecycle tests pass | Execute staging browser QA checklist (AR/RTL, EN/LTR, mobile, dark mode, MFA enroll + login) |

---

## 2. Recommended Path to `READY`
1. Push `ERPsys` changes and initialize `ERPsys-Platform` as a separate private repository.
2. Enable GitHub Actions CI (`ci.yml`) on both repositories so `docker build` + container separation checks run automatically.
3. Provision staging S3/MinIO, Vault/KMS, ClamAV, PostgreSQL (`erpsys_db` + separate `erpsys_platform_db`), Redis, and TLS certificates.
4. Execute live staging acceptance drills: server-loss backup restore (DB + attachments), lost-server license recovery (dual approval), signed update install & rollback, and `MFA_REQUIRED_FOR_HIGH_RISK=true`.
5. Promote status from `CONDITIONALLY READY` to **`READY`** only after those live staging drills succeed.
