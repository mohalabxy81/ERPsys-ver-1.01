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
      tx.hseIncident.findMany({
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: { project: { select: { code: true, name: true } } },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب حوادث السلامة (HSE)", "GET /api/field/hse error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, title, severity, occurredAt, actionTaken } = await req.json();

    if (!projectId || !title || !occurredAt || !actionTaken) {
      return NextResponse.json({ error: "جميع بيانات حادث السلامة مطلوبة" }, { status: 400 });
    }

    const incident = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.hseIncident.create({
        data: {
          tenantId,
          projectId,
          title: String(title).trim(),
          severity: severity || "LOW",
          occurredAt: new Date(occurredAt),
          actionTaken: String(actionTaken).trim(),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "HseIncident",
        entityId: created.id,
        diffJson: { projectId, title: created.title, severity: created.severity },
      });

      return created;
    });

    return NextResponse.json(incident, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تسجيل حادث السلامة", "POST /api/field/hse error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { incidentId, title, severity, occurredAt, actionTaken } = await req.json();
    if (!incidentId) return NextResponse.json({ error: "incidentId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.hseIncident.findFirst({ where: { id: incidentId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.hseIncident.update({
        where: { id: existing.id },
        data: {
          title: title !== undefined ? String(title).trim() : existing.title,
          severity: severity !== undefined ? String(severity).trim().toUpperCase() : existing.severity,
          occurredAt: occurredAt !== undefined ? new Date(occurredAt) : existing.occurredAt,
          actionTaken: actionTaken !== undefined ? String(actionTaken).trim() : existing.actionTaken,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "HseIncident",
        entityId: existing.id,
        diffJson: { title: next.title, severity: next.severity },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "حادث السلامة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث حادث السلامة", "PATCH /api/field/hse error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const incidentId = req.nextUrl.searchParams.get("incidentId");
    if (!incidentId) return NextResponse.json({ error: "incidentId مطلوب" }, { status: 400 });
    await withTenant(tenantId, async (tx) => {
      const existing = await tx.hseIncident.findFirst({ where: { id: incidentId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.hseIncident.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "HseIncident",
        entityId: existing.id,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "حادث السلامة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف حادث السلامة", "DELETE /api/field/hse error");
  }
}

