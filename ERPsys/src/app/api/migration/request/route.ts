import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

const VALID_DIRECTIONS = new Set([
  "CLOUD_TO_SELF_HOSTED",
  "SELF_HOSTED_TO_CLOUD",
  "SELF_HOSTED_TO_SELF_HOSTED",
  "CLOUD_TO_CLOUD",
]);

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const list = await withTenant(tenantId, (tx) =>
      tx.customerMigrationRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      })
    );
    return NextResponse.json(list);
  } catch (error) {
    return handleApiError(error, "تعذر جلب طلبات النقل", "GET /api/migration/request");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as Record<string, unknown>;
    const direction = String(body.direction ?? "").toUpperCase();
    const destinationDesc = sanitizeString(String(body.destinationDesc ?? ""), 400);
    const notes = sanitizeString(String(body.notes ?? ""), 500);

    if (!VALID_DIRECTIONS.has(direction) || destinationDesc.length < 3) {
      return NextResponse.json({ error: "اتجاه النقل ووصف الوجهة مطلوبان" }, { status: 400 });
    }

    const trackingNo = `MIG-${Date.now().toString(36).toUpperCase()}`;
    const created = await withTenant(tenantId, async (tx) => {
      const row = await tx.customerMigrationRequest.create({
        data: {
          tenantId,
          trackingNo,
          direction,
          destinationDesc,
          // Data export right is ALWAYS independent from license transfer authorization!
          dataExportAuthorized: true,
          licenseTransferAuthorized: false,
          status: "PENDING",
          notes: notes || null,
          requestedBy: userId,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "MigrationRequest",
        entityId: row.id,
        diffJson: { trackingNo, direction },
      });
      return row;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء طلب النقل", "POST /api/migration/request");
  }
}
