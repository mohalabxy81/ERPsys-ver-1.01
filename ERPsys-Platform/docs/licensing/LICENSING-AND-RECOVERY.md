# Licensing & Lost-Server Recovery

## License Types & Lifecycle
- **`MONTHLY` / `ANNUAL`**: time-bounded with configurable `gracePeriodDays` (default `7`).
  - `ACTIVE` → `GRACE_PERIOD` (writes allowed with warning) → `EXPIRED_READ_ONLY` (new writes blocked when `LICENSE_ENFORCEMENT=strict`, while **read, backup, and export remain 100% enabled**).
- **`PERPETUAL`**: `expiresAt: null`; operates offline indefinitely. `maintenanceExpiresAt` governs update entitlement without locking core ERP usage.
- **Deployments:** `CLOUD` and `SELF_HOSTED`.

## Clock Rollback Detection
- Customer ERP persists a monotonic `lastClockWatermarkAt` timestamp.
- If the OS clock jumps backward beyond `60` minutes, `clockRollbackDetected = true` transitions subscription licenses to `EXPIRED_READ_ONLY`.
- Limitation: root-level VM snapshot rollback of both OS clock and DB requires periodic online attestation for stronger guarantees.

## Lost-Server Recovery (No Old Server Required)
1. Admin installs ERPsys on a replacement server and submits `POST /api/v1/licensing/recovery-requests` (`SERVER_LOSS`, `HARDWARE_FAILURE`, `HOSTING_EXPIRED`, `SERVER_REPLACEMENT`, `OS_FAILURE`, `DISASTER_RECOVERY`).
2. High-risk requests require dual approval by two distinct vendor admins.
3. Upon final approval: old activations are marked `SUPERSEDED`, old server is marked `LOST`/`DECOMMISSIONED`, a new Ed25519-signed license envelope bound to the new `installationId` is issued, and an opaque `kmsRewrapReference` is attached (zero plaintext backup key exposure).
