-- Rollback for 20261214_schedule_activities
BEGIN;
DROP POLICY IF EXISTS tenant_isolation_policy ON "ScheduleActivity";
DROP TABLE IF EXISTS "ScheduleActivity";
COMMIT;
