-- Additive Non-Destructive Migration: Transactional Outbox Pattern (`OutboxEvent`)
-- Enables reliable async delivery for ZATCA Phase 2, Egypt ETA, notifications, webhooks, and RAG indexing.

CREATE TABLE IF NOT EXISTS "OutboxEvent" (
  "id"             UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenantId"       UUID NOT NULL,
  "eventType"      TEXT NOT NULL,
  "aggregateType"  TEXT,
  "aggregateId"    TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "payloadJson"    JSONB NOT NULL,
  "status"         TEXT NOT NULL DEFAULT 'PENDING',
  "attempts"       INTEGER NOT NULL DEFAULT 0,
  "maxAttempts"    INTEGER NOT NULL DEFAULT 5,
  "nextRunAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt"       TIMESTAMP(3),
  "lockedBy"       TEXT,
  "lastError"      TEXT,
  "processedAt"    TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OutboxEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OutboxEvent_tenantId_idempotencyKey_key" ON "OutboxEvent"("tenantId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "OutboxEvent_tenantId_status_nextRunAt_idx" ON "OutboxEvent"("tenantId", "status", "nextRunAt");
CREATE INDEX IF NOT EXISTS "OutboxEvent_tenantId_eventType_status_idx" ON "OutboxEvent"("tenantId", "eventType", "status");
CREATE INDEX IF NOT EXISTS "OutboxEvent_tenantId_createdAt_id_idx" ON "OutboxEvent"("tenantId", "createdAt" DESC, "id" DESC);

ALTER TABLE "OutboxEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OutboxEvent" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON "OutboxEvent";
CREATE POLICY tenant_isolation_policy ON "OutboxEvent"
  USING ("tenantId"::text = current_setting('app.current_tenant_id', true))
  WITH CHECK ("tenantId"::text = current_setting('app.current_tenant_id', true));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erpsys_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "OutboxEvent" TO erpsys_app;
  END IF;
END $$;
