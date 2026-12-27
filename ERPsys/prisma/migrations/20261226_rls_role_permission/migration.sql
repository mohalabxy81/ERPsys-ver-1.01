-- Additive RLS hardening: scope RolePermission junction table via Role.tenantId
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
