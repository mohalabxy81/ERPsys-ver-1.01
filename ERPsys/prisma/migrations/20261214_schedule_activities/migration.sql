-- Migration: 20261214_schedule_activities
-- Non-destructive migration adding ScheduleActivity for CPM scheduling & EVM tracking.

BEGIN;

CREATE TABLE IF NOT EXISTS "ScheduleActivity" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId" UUID NOT NULL,
  "projectId" UUID NOT NULL,
  "wbsId" UUID,
  "activityCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "durationDays" INTEGER NOT NULL DEFAULT 0,
  "progressPct" INTEGER NOT NULL DEFAULT 0,
  "plannedCost" DECIMAL(18, 2) NOT NULL DEFAULT 0,
  "leadTimeAlertDays" INTEGER NOT NULL DEFAULT 0,
  "dependenciesJson" JSONB,
  "createdBy" TEXT NOT NULL DEFAULT 'system',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScheduleActivity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ScheduleActivity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ScheduleActivity_wbsId_fkey" FOREIGN KEY ("wbsId") REFERENCES "WbsNode"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ScheduleActivity_tenantId_projectId_activityCode_key"
  ON "ScheduleActivity"("tenantId", "projectId", "activityCode");
CREATE INDEX IF NOT EXISTS "ScheduleActivity_tenantId_projectId_idx"
  ON "ScheduleActivity"("tenantId", "projectId");

ALTER TABLE "ScheduleActivity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ScheduleActivity" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON "ScheduleActivity";
CREATE POLICY tenant_isolation_policy ON "ScheduleActivity"
  USING ("tenantId"::text = current_setting('app.current_tenant_id', true))
  WITH CHECK ("tenantId"::text = current_setting('app.current_tenant_id', true));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "ScheduleActivity" TO erpsys_app;
  END IF;
END $$;

COMMIT;
