-- Create non-superuser application role so PostgreSQL RLS is strictly enforced
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
    CREATE ROLE erpsys_app LOGIN PASSWORD 'erpsys_app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO erpsys_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO erpsys_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO erpsys_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO erpsys_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO erpsys_app;

-- PostgreSQL Row-Level Security (RLS) for Multi-Tenant Isolation
-- Every tenant-scoped table enforces tenantId = current_setting('app.current_tenant_id', true)
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'OrganizationUnit', 'Role', 'User', 'AuditLog', 'Notification',
    'UsageMetric', 'Party', 'Project', 'WbsNode', 'BoqItem', 'BoqRevision',
    'BoqRevisionLine', 'BoqTemplate', 'BoqTemplateItem', 'MeasurementSheet', 'RateAnalysis',
    'Material', 'Contract', 'VariationOrder', 'Ipc', 'IpcLine', 'PurchaseOrder', 'PoLine',
    'GoodsReceipt', 'StockMove', 'ApInvoice', 'ApInvoiceLine', 'CostLedger', 'Cashflow',
    'DailyReport', 'Rfi', 'Ncr', 'HseIncident', 'Document',
    'Brand', 'MaterialCategory', 'PartyCategoryLink', 'MaterialSpec',
    'CommercialProduct', 'SupplierOffer', 'ContractorWorkRate', 'ProjectSpace', 'SpaceOpening',
    'FinishSystem', 'FinishSystemLayer', 'QuantityEstimateLine', 'ScheduleActivity',
    'CustomerLicenseState', 'CustomerBackupRecord', 'CustomerUpdateRequest',
    'CustomerMigrationRequest', 'CustomerRecoveryRequest', 'CustomerSupportTicket',
    'DocumentAttachment', 'OutboxEvent'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING ("tenantId"::text = current_setting(''app.current_tenant_id'', true)) WITH CHECK ("tenantId"::text = current_setting(''app.current_tenant_id'', true));',
      tbl
    );
  END LOOP;
END $$;

-- RLS for RefreshToken scoped via owning User.tenantId
ALTER TABLE "RefreshToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RefreshToken" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS refresh_token_tenant_policy ON "RefreshToken";
CREATE POLICY refresh_token_tenant_policy ON "RefreshToken"
  USING (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "RefreshToken"."userId"
        AND u."tenantId"::text = current_setting('app.current_tenant_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "RefreshToken"."userId"
        AND u."tenantId"::text = current_setting('app.current_tenant_id', true)
    )
  );

-- RLS for RolePermission scoped via owning Role.tenantId
ALTER TABLE "RolePermission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RolePermission" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS role_permission_tenant_policy ON "RolePermission";
CREATE POLICY role_permission_tenant_policy ON "RolePermission"
  USING (
    EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "RolePermission"."roleId"
        AND r."tenantId"::text = current_setting('app.current_tenant_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "RolePermission"."roleId"
        AND r."tenantId"::text = current_setting('app.current_tenant_id', true)
    )
  );
