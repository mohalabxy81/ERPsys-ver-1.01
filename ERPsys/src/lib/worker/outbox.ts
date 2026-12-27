/**
 * Transactional Outbox Pattern & Tenant-Scoped Background Worker.
 *
 * Designed as the reliable async backbone for:
 * - ZATCA Phase 2 clearance/reporting queues
 * - Egypt ETA e-invoice/e-receipt submissions
 * - Outbound signed webhooks & notifications (Email / SMS / WhatsApp)
 * - Heavy imports & RAG/pgvector re-indexing
 *
 * Guarantees:
 * - Atomic enqueue inside the caller's `withTenant()` transaction.
 * - Idempotency per `(tenantId, idempotencyKey)`.
 * - Concurrent-safe claiming via PostgreSQL `FOR UPDATE SKIP LOCKED`.
 * - Exponential retry backoff transitioning to `DEAD_LETTER` after `maxAttempts`.
 */

import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";

export type OutboxStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "DEAD_LETTER";

export interface EnqueueOutboxInput {
  tenantId: string;
  eventType: string;
  idempotencyKey: string;
  payload: Prisma.InputJsonValue;
  aggregateType?: string;
  aggregateId?: string;
  maxAttempts?: number;
  nextRunAt?: Date;
}

export interface ClaimedOutboxEvent {
  id: string;
  tenantId: string;
  eventType: string;
  aggregateType: string | null;
  aggregateId: string | null;
  idempotencyKey: string;
  payloadJson: Prisma.JsonValue;
  attempts: number;
  maxAttempts: number;
}

export type OutboxHandler = (event: ClaimedOutboxEvent) => Promise<void>;

export interface OutboxBatchSummary {
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
}

const DEFAULT_BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60 * 60 * 1_000; // 1 hour

export function computeOutboxBackoffMs(
  attempt: number,
  baseMs = DEFAULT_BASE_BACKOFF_MS
): number {
  const safeAttempt = Math.max(1, Math.trunc(attempt));
  return Math.min(MAX_BACKOFF_MS, baseMs * 2 ** (safeAttempt - 1));
}

function truncateError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  return raw.slice(0, 500);
}

/**
 * Enqueues an event inside the caller's tenant RLS transaction.
 * Duplicate `(tenantId, idempotencyKey)` calls return the existing row safely.
 */
export async function enqueueOutboxEvent(
  tx: Prisma.TransactionClient,
  input: EnqueueOutboxInput
) {
  const existing = await tx.outboxEvent.findUnique({
    where: {
      tenantId_idempotencyKey: {
        tenantId: input.tenantId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    return { event: existing, duplicate: true as const };
  }

  const maxAttempts = Math.min(Math.max(1, Math.trunc(input.maxAttempts ?? 5)), 20);
  const created = await tx.outboxEvent.create({
    data: {
      tenantId: input.tenantId,
      eventType: input.eventType.trim(),
      aggregateType: input.aggregateType ?? null,
      aggregateId: input.aggregateId ?? null,
      idempotencyKey: input.idempotencyKey.trim(),
      payloadJson: input.payload,
      status: "PENDING",
      attempts: 0,
      maxAttempts,
      nextRunAt: input.nextRunAt ?? new Date(),
    },
  });
  return { event: created, duplicate: false as const };
}

/**
 * Claims up to `batchSize` due events for a single tenant using `FOR UPDATE SKIP LOCKED`.
 * All reads and status updates remain strictly bound to `tenantId` via FORCE RLS.
 */
async function claimDueTenantEvents(
  tenantId: string,
  workerId: string,
  batchSize: number
): Promise<ClaimedOutboxEvent[]> {
  return withTenant(tenantId, async (tx) => {
    const due = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "OutboxEvent"
      WHERE "tenantId" = ${tenantId}::uuid
        AND "status" IN ('PENDING', 'FAILED')
        AND "nextRunAt" <= NOW()
      ORDER BY "nextRunAt" ASC, "createdAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;
    if (due.length === 0) return [];

    const ids = due.map((r) => r.id);
    const now = new Date();
    await tx.outboxEvent.updateMany({
      where: { tenantId, id: { in: ids } },
      data: {
        status: "PROCESSING",
        lockedAt: now,
        lockedBy: workerId,
        attempts: { increment: 1 },
      },
    });

    return tx.outboxEvent.findMany({
      where: { tenantId, id: { in: ids } },
      orderBy: [{ nextRunAt: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        tenantId: true,
        eventType: true,
        aggregateType: true,
        aggregateId: true,
        idempotencyKey: true,
        payloadJson: true,
        attempts: true,
        maxAttempts: true,
      },
    });
  });
}

/**
 * Processes one batch of due outbox events for `tenantId`.
 * Each event is finalized inside its own `withTenant` transaction so one failure
 * never rolls back sibling events.
 */
export async function processTenantOutboxBatch(
  tenantId: string,
  handlers: Readonly<Record<string, OutboxHandler>>,
  options?: {
    workerId?: string;
    batchSize?: number;
    baseBackoffMs?: number;
  }
): Promise<OutboxBatchSummary> {
  const workerId = options?.workerId ?? `worker-${process.pid}`;
  const batchSize = Math.min(Math.max(1, Math.trunc(options?.batchSize ?? 20)), 100);
  const baseBackoffMs = options?.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;

  const claimed = await claimDueTenantEvents(tenantId, workerId, batchSize);
  const summary: OutboxBatchSummary = {
    claimed: claimed.length,
    completed: 0,
    retried: 0,
    deadLettered: 0,
  };

  for (const event of claimed) {
    const handler = handlers[event.eventType];
    try {
      if (!handler) {
        throw new Error(`No outbox handler registered for eventType: ${event.eventType}`);
      }
      await handler(event);
      await withTenant(tenantId, (tx) =>
        tx.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: "COMPLETED",
            processedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            lastError: null,
          },
        })
      );
      summary.completed += 1;
    } catch (err) {
      const exhaust = event.attempts >= event.maxAttempts;
      const delayMs = computeOutboxBackoffMs(event.attempts, baseBackoffMs);
      await withTenant(tenantId, (tx) =>
        tx.outboxEvent.update({
          where: { id: event.id },
          data: {
            status: exhaust ? "DEAD_LETTER" : "FAILED",
            nextRunAt: exhaust ? new Date() : new Date(Date.now() + delayMs),
            lockedAt: null,
            lockedBy: null,
            lastError: truncateError(err),
          },
        })
      );
      if (exhaust) summary.deadLettered += 1;
      else summary.retried += 1;
    }
  }

  return summary;
}
