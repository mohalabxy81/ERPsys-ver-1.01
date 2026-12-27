import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const list = await withTenant(tenantId, (tx) =>
      tx.customerSupportTicket.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      })
    );
    return NextResponse.json(list);
  } catch (error) {
    return handleApiError(error, "تعذر جلب تذاكر الدعم", "GET /api/support/tickets");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:read");
    const body = (await req.json()) as Record<string, unknown>;
    const subject = sanitizeString(String(body.subject ?? ""), 200);
    const description = sanitizeString(String(body.description ?? ""), 2000);
    const category = sanitizeString(String(body.category ?? "GENERAL"), 40).toUpperCase();
    const priorityRaw = String(body.priority ?? "NORMAL").toUpperCase();
    const priority = ["LOW", "NORMAL", "HIGH", "URGENT"].includes(priorityRaw) ? priorityRaw : "NORMAL";

    if (subject.length < 3 || description.length < 5) {
      return NextResponse.json({ error: "العنوان ووصف المشكلة مطلوبان" }, { status: 400 });
    }

    const ticketNo = `SUP-${Date.now().toString(36).toUpperCase()}`;
    const created = await withTenant(tenantId, async (tx) => {
      const row = await tx.customerSupportTicket.create({
        data: { tenantId, ticketNo, category, subject, description, priority, status: "OPEN", createdBy: userId },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "SupportTicket",
        entityId: row.id,
        diffJson: { ticketNo, category, priority },
      });
      return row;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء تذكرة الدعم", "POST /api/support/tickets");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as Record<string, unknown>;
    const id = sanitizeString(String(body.id ?? ""), 64);
    const status = String(body.status ?? "").toUpperCase();
    if (!id || !["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(status)) {
      return NextResponse.json({ error: "معرف التذكرة أو الحالة غير صالحة" }, { status: 400 });
    }
    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.customerSupportTicket.findFirst({ where: { id, tenantId } });
      if (!existing) return null;
      const next = await tx.customerSupportTicket.update({ where: { id }, data: { status } });
      await recordAuditLog(tx, { tenantId, userId, action: "UPDATE", entity: "SupportTicket", entityId: id, diffJson: { status } });
      return next;
    });
    if (!updated) return NextResponse.json({ error: "التذكرة غير موجودة" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, "تعذر تحديث التذكرة", "PATCH /api/support/tickets");
  }
}
