import { NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { exportTenantPortableData } from "@/lib/backup/engine";

// Customer Data Ownership Guarantee: export is ALWAYS permitted regardless of license status!
export async function GET() {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const portable = await exportTenantPortableData(tenantId, { includePasswordHashes: false });

    await withTenant(tenantId, (tx) =>
      recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "PortableDataExport",
        entityId: tenantId,
        diffJson: { recordCounts: portable.recordCounts },
      })
    );

    const fileName = `erpsys-export-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(portable, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error, "تعذر تصدير بيانات الشركة", "GET /api/migration/export");
  }
}
