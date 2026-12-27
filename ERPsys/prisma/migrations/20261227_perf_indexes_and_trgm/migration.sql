-- Additive Non-Destructive Performance Migration:
-- 1. Leading tenantId indexes on the 6 RLS-enabled tables that lacked them.
-- 2. Missing Foreign Key indexes (25 FK columns) to prevent Seq Scans on JOIN/DELETE.
-- 3. Composite filter+sort indexes for keyset pagination (CostLedger, Cashflow, AuditLog, StockMove, PurchaseOrder, ApInvoice, DailyReport, Rfi, Ncr, HseIncident, Project).
-- 4. pg_trgm GIN indexes for fast ILIKE '%q%' global search across BoqItem, CommercialProduct, MaterialSpec, Material, Party, ScheduleActivity.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- RLS leading tenantId + keyset pagination indexes
CREATE INDEX IF NOT EXISTS "PoLine_tenantId_poId_idx" ON "PoLine"("tenantId", "poId");
CREATE INDEX IF NOT EXISTS "PoLine_poId_idx" ON "PoLine"("poId");
CREATE INDEX IF NOT EXISTS "GoodsReceipt_tenantId_poLineId_idx" ON "GoodsReceipt"("tenantId", "poLineId");
CREATE INDEX IF NOT EXISTS "GoodsReceipt_poLineId_idx" ON "GoodsReceipt"("poLineId");
CREATE INDEX IF NOT EXISTS "DailyReport_tenantId_reportDate_id_idx" ON "DailyReport"("tenantId", "reportDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "DailyReport_tenantId_projectId_idx" ON "DailyReport"("tenantId", "projectId");
CREATE INDEX IF NOT EXISTS "Rfi_tenantId_status_dueDate_idx" ON "Rfi"("tenantId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS "Rfi_tenantId_projectId_idx" ON "Rfi"("tenantId", "projectId");
CREATE INDEX IF NOT EXISTS "Ncr_tenantId_status_dueDate_idx" ON "Ncr"("tenantId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS "Ncr_tenantId_projectId_idx" ON "Ncr"("tenantId", "projectId");
CREATE INDEX IF NOT EXISTS "HseIncident_tenantId_occurredAt_id_idx" ON "HseIncident"("tenantId", "occurredAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "HseIncident_tenantId_projectId_idx" ON "HseIncident"("tenantId", "projectId");

-- Missing FK indexes
CREATE INDEX IF NOT EXISTS "User_roleId_idx" ON "User"("roleId");
CREATE INDEX IF NOT EXISTS "AuditLog_userId_idx" ON "AuditLog"("userId");
CREATE INDEX IF NOT EXISTS "ContractorWorkRate_partyId_idx" ON "ContractorWorkRate"("partyId");
CREATE INDEX IF NOT EXISTS "Project_clientId_idx" ON "Project"("clientId");
CREATE INDEX IF NOT EXISTS "BoqItem_wbsId_idx" ON "BoqItem"("wbsId");
CREATE INDEX IF NOT EXISTS "Contract_partyId_idx" ON "Contract"("partyId");
CREATE INDEX IF NOT EXISTS "IpcLine_boqId_idx" ON "IpcLine"("boqId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_projectId_idx" ON "PurchaseOrder"("projectId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_partyId_idx" ON "PurchaseOrder"("partyId");
CREATE INDEX IF NOT EXISTS "StockMove_grnId_idx" ON "StockMove"("grnId");
CREATE INDEX IF NOT EXISTS "ApInvoice_poId_idx" ON "ApInvoice"("poId");
CREATE INDEX IF NOT EXISTS "Document_tenantId_projectId_idx" ON "Document"("tenantId", "projectId");
CREATE INDEX IF NOT EXISTS "FinishSystemLayer_specId_idx" ON "FinishSystemLayer"("specId");
CREATE INDEX IF NOT EXISTS "FinishSystemLayer_productId_idx" ON "FinishSystemLayer"("productId");
CREATE INDEX IF NOT EXISTS "QuantityEstimateLine_spaceId_idx" ON "QuantityEstimateLine"("spaceId");
CREATE INDEX IF NOT EXISTS "QuantityEstimateLine_specId_idx" ON "QuantityEstimateLine"("specId");
CREATE INDEX IF NOT EXISTS "QuantityEstimateLine_productId_idx" ON "QuantityEstimateLine"("productId");
CREATE INDEX IF NOT EXISTS "QuantityEstimateLine_supplierOfferId_idx" ON "QuantityEstimateLine"("supplierOfferId");
CREATE INDEX IF NOT EXISTS "ScheduleActivity_wbsId_idx" ON "ScheduleActivity"("wbsId");

-- Composite keyset / filter+sort indexes for high-growth tables
CREATE INDEX IF NOT EXISTS "AuditLog_tenantId_createdAt_id_idx" ON "AuditLog"("tenantId", "createdAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "Project_tenantId_createdAt_id_idx" ON "Project"("tenantId", "createdAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "PurchaseOrder_tenantId_orderDate_id_idx" ON "PurchaseOrder"("tenantId", "orderDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "StockMove_tenantId_moveDate_id_idx" ON "StockMove"("tenantId", "moveDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "ApInvoice_tenantId_invoiceDate_id_idx" ON "ApInvoice"("tenantId", "invoiceDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "CostLedger_tenantId_entryDate_id_idx" ON "CostLedger"("tenantId", "entryDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "CostLedger_tenantId_entryType_idx" ON "CostLedger"("tenantId", "entryType");
CREATE INDEX IF NOT EXISTS "Cashflow_tenantId_flowDate_id_idx" ON "Cashflow"("tenantId", "flowDate" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "Cashflow_tenantId_direction_idx" ON "Cashflow"("tenantId", "direction");

-- pg_trgm GIN indexes for fast substring global search (ILIKE '%q%')
CREATE INDEX IF NOT EXISTS "BoqItem_description_trgm_idx" ON "BoqItem" USING gin ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "BoqItem_itemNo_trgm_idx" ON "BoqItem" USING gin ("itemNo" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CommercialProduct_name_trgm_idx" ON "CommercialProduct" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "MaterialSpec_name_trgm_idx" ON "MaterialSpec" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Material_name_trgm_idx" ON "Material" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Material_sku_trgm_idx" ON "Material" USING gin ("sku" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Party_name_trgm_idx" ON "Party" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Project_name_trgm_idx" ON "Project" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "ScheduleActivity_name_trgm_idx" ON "ScheduleActivity" USING gin ("name" gin_trgm_ops);
