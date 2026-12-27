# API Contracts

## Licensing & Update Public Endpoints (`licensing-api:4200` / `update-service:4300`)
- `GET /health` — Service liveness.
- `GET /api/v1/public-keys` — Ed25519 public verification keys only.
- `POST /api/v1/licensing/activate` — Bind license to installation (respects `maxInstallations`).
- `POST /api/v1/licensing/recovery-requests` — Submit lost-server/replacement recovery request.
- `POST /api/v1/migrations/requests` — Submit migration request (`dataExportAuthorized: true` always).
- `GET /api/v1/updates/latest` — Latest Ed25519-signed release manifest.

## Vendor-Only Endpoints (`/api/v1/vendor/*`, Bearer Vendor JWT + RBAC + MFA Step-Up)
- `POST /api/v1/vendor/auth/login` (5/15m rate limit + TOTP MFA)
- `GET /api/v1/vendor/overview`
- `GET|POST /api/v1/vendor/customers`
- `GET|POST /api/v1/vendor/licenses`, `POST /api/v1/vendor/licenses/suspend`, `POST /api/v1/vendor/licenses/revoke`
- `GET|POST /api/v1/vendor/subscriptions`
- `GET /api/v1/vendor/activations`
- `GET /api/v1/vendor/recovery`, `POST /api/v1/vendor/recovery/decide` (dual approval for high-risk)
- `GET /api/v1/vendor/migrations`, `POST /api/v1/vendor/migrations/decide`
- `GET|POST /api/v1/vendor/releases`
- `GET /api/v1/vendor/billing`, `POST /api/v1/vendor/billing/invoices`, `POST /api/v1/vendor/billing/payments`
- `GET|POST /api/v1/vendor/support`
- `GET /api/v1/vendor/security`, `GET /api/v1/vendor/audit`
- `GET|POST /api/v1/vendor/staff`, `GET|PATCH /api/v1/vendor/config`
