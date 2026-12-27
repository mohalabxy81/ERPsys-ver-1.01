# Testing Procedures

## Vendor Platform (`D:\code\ERPSYSTEM\ERPsys-Platform`)
```powershell
npm test
```
Verifies Ed25519 license & update signatures, tamper/wrong-key rejection, grace period, read-only expiration preserving export/backup, perpetual offline mode, clock rollback watermark, revoked/superseded activations, AES-256-GCM envelope encryption, RFC 6238 TOTP MFA, login rate limiting, MFA step-up enforcement, dual-approval lost-server recovery without old server, migration export/transfer separation, and Vendor Admin CSP/CSRF/auth isolation.

## Customer ERP (`D:\code\ERPSYSTEM\ERPsys`)
```powershell
npm run lint
npx tsc --noEmit
npm test
npm run build
```
Verifies zero vendor routes/private keys inside `src/`, vault AES-256-GCM secret masking, public-key-only licensing guard, atomic 1-weekly encrypted backup promotion (preserving previous valid backup when verification fails), upload size/extension validation, and multi-tenant RLS isolation.
