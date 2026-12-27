# Deployment, Updates & Migration Guide

## Deployment Topologies
- **SaaS Cloud:** `infrastructure/docker/docker-compose.saas.yml` (`LICENSE_ENFORCEMENT=strict`, Redis, RLS).
- **Customer Self-Hosted:** `infrastructure/docker/docker-compose.selfhosted.yml` (`LICENSE_PUBLIC_KEY` and `UPDATE_PUBLIC_KEY` only — zero vendor private keys).
- **Vendor Platform:** `infrastructure/docker/docker-compose.vendor.yml` behind Nginx TLS + VPN/IP allowlist (`location /api/v1/vendor/ { deny all; }` on public licensing domain).

## Signed Update Workflow (No Silent Auto-Update)
1. Vendor publishes release manifest signed with `UPDATE_PRIVATE_KEY` (`Ed25519`) including `packageSha256`.
2. Customer ERP fetches `/api/v1/updates/latest` and verifies the Ed25519 signature offline using `UPDATE_PUBLIC_KEY`.
3. Customer administrator explicitly approves the update inside `/settings` → Updates.
4. Customer ERP creates and verifies a mandatory `PRE_UPDATE` encrypted backup before applying package/migrations.

## Migration & Data Export Independence
- Supports `CLOUD_TO_SELF_HOSTED`, `SELF_HOSTED_TO_CLOUD`, `SELF_HOSTED_TO_SELF_HOSTED`, and `CLOUD_TO_CLOUD`.
- `dataExportAuthorized` is **ALWAYS `true`**, independent of `licenseTransferAuthorized`. Even if a license transfer is rejected, the customer can still export their full tenant data from `/api/migration/export`.
