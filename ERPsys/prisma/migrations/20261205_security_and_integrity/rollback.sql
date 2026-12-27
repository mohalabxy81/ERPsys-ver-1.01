-- Rollback for 20261205_security_and_integrity
-- WARNING: Dropping ApInvoiceLine removes persisted invoice line items. Back up before running.

BEGIN;

ALTER TABLE "ApInvoice" DROP CONSTRAINT IF EXISTS "ApInvoice_tenantId_partyId_vendorInvoiceNo_key";
ALTER TABLE "Ipc" DROP CONSTRAINT IF EXISTS "Ipc_tenantId_contractId_ipcNo_key";
ALTER TABLE "VariationOrder" DROP CONSTRAINT IF EXISTS "VariationOrder_tenantId_contractId_voNumber_key";

DROP POLICY IF EXISTS tenant_isolation_policy ON "ApInvoiceLine";
DROP TABLE IF EXISTS "ApInvoiceLine";

ALTER TABLE "ApInvoice" DROP COLUMN IF EXISTS "createdBy";

ALTER TABLE "Ipc"
  DROP COLUMN IF EXISTS "createdBy",
  DROP COLUMN IF EXISTS "reviewedBy",
  DROP COLUMN IF EXISTS "reviewedAt",
  DROP COLUMN IF EXISTS "approvedBy",
  DROP COLUMN IF EXISTS "approvedAt";

ALTER TABLE "VariationOrder"
  DROP COLUMN IF EXISTS "createdBy",
  DROP COLUMN IF EXISTS "reviewedBy",
  DROP COLUMN IF EXISTS "reviewedAt",
  DROP COLUMN IF EXISTS "approvedBy",
  DROP COLUMN IF EXISTS "approvedAt";

COMMIT;
