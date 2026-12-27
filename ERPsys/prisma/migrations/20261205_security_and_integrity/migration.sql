-- Migration: 20261205_security_and_integrity
-- Non-destructive, data-preserving migration:
-- 1. Adds approval/audit tracking columns to VariationOrder, Ipc, and ApInvoice.
-- 2. Adds ApInvoiceLine table for line-item AP invoice persistence & 3-way match tracking.
-- 3. Adds unique constraints for VO numbers, IPC numbers, and vendor invoice numbers per supplier/tenant.
--
-- Pre-check before applying unique constraints on existing data:
--   SELECT "tenantId", "partyId", "vendorInvoiceNo", COUNT(*) FROM "ApInvoice" GROUP BY 1,2,3 HAVING COUNT(*) > 1;
--   SELECT "tenantId", "contractId", "ipcNo", COUNT(*) FROM "Ipc" GROUP BY 1,2,3 HAVING COUNT(*) > 1;
--   SELECT "tenantId", "contractId", "voNumber", COUNT(*) FROM "VariationOrder" GROUP BY 1,2,3 HAVING COUNT(*) > 1;

BEGIN;

ALTER TABLE "VariationOrder"
  ADD COLUMN IF NOT EXISTS "createdBy" TEXT NOT NULL DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS "reviewedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "approvedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);

ALTER TABLE "Ipc"
  ADD COLUMN IF NOT EXISTS "createdBy" TEXT NOT NULL DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS "reviewedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "approvedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);

ALTER TABLE "ApInvoice"
  ADD COLUMN IF NOT EXISTS "createdBy" TEXT NOT NULL DEFAULT 'system';

CREATE TABLE IF NOT EXISTS "ApInvoiceLine" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "apInvoiceId" UUID NOT NULL,
  "poLineId" UUID NOT NULL,
  "qty" DECIMAL(18, 4) NOT NULL,
  "unitPrice" DECIMAL(18, 2) NOT NULL,
  "lineTotal" DECIMAL(18, 2) NOT NULL,
  CONSTRAINT "ApInvoiceLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApInvoiceLine_apInvoiceId_fkey" FOREIGN KEY ("apInvoiceId") REFERENCES "ApInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ApInvoiceLine_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "PoLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApInvoiceLine_tenantId_apInvoiceId_idx" ON "ApInvoiceLine"("tenantId", "apInvoiceId");
CREATE INDEX IF NOT EXISTS "ApInvoiceLine_tenantId_poLineId_idx" ON "ApInvoiceLine"("tenantId", "poLineId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VariationOrder_tenantId_contractId_voNumber_key')
     AND NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'VariationOrder_tenantId_contractId_voNumber_key') THEN
    ALTER TABLE "VariationOrder" ADD CONSTRAINT "VariationOrder_tenantId_contractId_voNumber_key" UNIQUE ("tenantId", "contractId", "voNumber");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Ipc_tenantId_contractId_ipcNo_key')
     AND NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'Ipc_tenantId_contractId_ipcNo_key') THEN
    ALTER TABLE "Ipc" ADD CONSTRAINT "Ipc_tenantId_contractId_ipcNo_key" UNIQUE ("tenantId", "contractId", "ipcNo");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApInvoice_tenantId_partyId_vendorInvoiceNo_key')
     AND NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'ApInvoice_tenantId_partyId_vendorInvoiceNo_key') THEN
    ALTER TABLE "ApInvoice" ADD CONSTRAINT "ApInvoice_tenantId_partyId_vendorInvoiceNo_key" UNIQUE ("tenantId", "partyId", "vendorInvoiceNo");
  END IF;
END $$;

-- Re-apply RLS policy for new ApInvoiceLine table
ALTER TABLE "ApInvoiceLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApInvoiceLine" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON "ApInvoiceLine";
CREATE POLICY tenant_isolation_policy ON "ApInvoiceLine"
  USING ("tenantId"::text = current_setting('app.current_tenant_id', true))
  WITH CHECK ("tenantId"::text = current_setting('app.current_tenant_id', true));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "ApInvoiceLine" TO erpsys_app;
  END IF;
END $$;

COMMIT;
