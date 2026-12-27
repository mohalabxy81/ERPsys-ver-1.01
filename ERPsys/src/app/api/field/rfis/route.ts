import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";
import {
  buildCursorArgs,
  parsePaginationParams,
  slicePaginatedRows,
} from "@/lib/pagination";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const pagination = parsePaginationParams(req.nextUrl.searchParams);
    const rows = await withTenant(tenantId, (tx) =>
      tx.rfi.findMany({
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        ...buildCursorArgs(pagination),
        include: { project: { select: { code: true, name: true } } },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب طلبات الاستفسار (RFI)", "GET /api/field/rfis error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, subject, status, dueDate, assignedTo } = await req.json();

    if (!projectId || !subject || !dueDate || !assignedTo) {
      return NextResponse.json({ error: "جميع بيانات طلب الاستفسار مطلوبة" }, { status: 400 });
    }

    const rfi = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.rfi.create({
        data: {
          tenantId,
          projectId,
          subject: String(subject).trim(),
          status: status || "OPEN",
          dueDate: new Date(dueDate),
          assignedTo: String(assignedTo).trim(),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Rfi",
        entityId: created.id,
        diffJson: { projectId, subject: created.subject },
      });

      return created;
    });

    return NextResponse.json(rfi, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إنشاء طلب الاستفسار", "POST /api/field/rfis error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { rfiId, subject, status, dueDate, assignedTo } = await req.json();
    if (!rfiId) return NextResponse.json({ error: "rfiId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.rfi.findFirst({ where: { id: rfiId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.rfi.update({
        where: { id: existing.id },
        data: {
          subject: subject !== undefined ? String(subject).trim() : existing.subject,
          status: status !== undefined ? String(status).trim().toUpperCase() : existing.status,
          dueDate: dueDate !== undefined ? new Date(dueDate) : existing.dueDate,
          assignedTo: assignedTo !== undefined ? String(assignedTo).trim() : existing.assignedTo,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Rfi",
        entityId: existing.id,
        diffJson: { status: next.status, subject: next.subject },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "طلب الاستفسار غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث طلب الاستفسار", "PATCH /api/field/rfis error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const rfiId = req.nextUrl.searchParams.get("rfiId");
    if (!rfiId) return NextResponse.json({ error: "rfiId مطلوب" }, { status: 400 });
    await withTenant(tenantId, async (tx) => {
      const existing = await tx.rfi.findFirst({ where: { id: rfiId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.rfi.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Rfi",
        entityId: existing.id,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "طلب الاستفسار غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف طلب الاستفسار", "DELETE /api/field/rfis error");
  }
}

