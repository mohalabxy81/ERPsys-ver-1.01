# Backup, Key Management & Disaster Recovery

## Encryption & Envelope Model
- Every backup archive is encrypted using **`AES-256-GCM`** with a unique random 256-bit Data Encryption Key (`DEK`) and 96-bit IV.
- The `DEK` is wrapped using the customer's/KMS Key Encryption Key (`KEK`) (`BACKUP_KEK_HEX` or external KMS provider).
- Neither `Vendor License Admin` nor `licensing-api` stores or receives plaintext `DEK` or `KEK`.

## 1 Retained Weekly Recovery Backup (Atomic Replacement)
- Customer ERP keeps **1 verified weekly recovery backup** plus optional daily/pre-update snapshots.
- Replacement follows **strict atomic promotion**:
  1. Generate new encrypted backup archive to a staging file (`*.staging`).
  2. Compute `plaintextSha256` & `ciphertextSha256`.
  3. Perform round-trip decrypt + SHA-256 verification before promoting.
  4. Only after verification passes, atomically rename staging file over the active weekly recovery archive and update `CustomerBackupRecord`.
  5. If generation or verification fails, delete the staging file and **never delete the previous valid weekly backup**.

## Mandatory Pre-Update Backup
- Customer ERP refuses to transition an approved update to `READY_TO_INSTALL` / `APPLIED` unless a verified `PRE_UPDATE` encrypted backup succeeds first.
