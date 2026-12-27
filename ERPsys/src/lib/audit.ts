import { Prisma } from "@prisma/client";

export interface AuditEntryInput {
  tenantId: string;
  userId?: string | null;
  action: "CREATE" | "UPDATE" | "DELETE" | "APPROVE" | "LOGIN" | "IMPORT";
  entity: string;
  entityId: string;
  diffJson?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export async function recordAuditLog(
  tx: Prisma.TransactionClient,
  entry: AuditEntryInput
) {
  return tx.auditLog.create({
    data: {
      tenantId: entry.tenantId,
      userId: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      diffJson: entry.diffJson ?? Prisma.JsonNull,
      ipAddress: entry.ipAddress ?? null,
    },
  });
}
