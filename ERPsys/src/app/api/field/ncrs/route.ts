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
      tx.ncr.findMany({
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        ...buildCursorArgs(pagination),
        include: { project: { select: { code: true, name: true } } },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب تقارير عدم المطابقة (NCR)", "GET /api/field/ncrs error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, description, severity, status, dueDate } = await req.json();

    if (!projectId || !description || !dueDate) {
      return NextResponse.json({ error: "جميع بيانات تقرير عدم المطابقة مطلوبة" }, { status: 400 });
    }

    const ncr = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.ncr.create({
        data: {
          tenantId,
          projectId,
          description: String(description).trim(),
          severity: severity || "MEDIUM",
          status: status || "OPEN",
          dueDate: new Date(dueDate),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Ncr",
        entityId: created.id,
        diffJson: { projectId, severity: created.severity },
      });

      return created;
    });

    return NextResponse.json(ncr, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تسجيل تقرير عدم المطابقة", "POST /api/field/ncrs error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { ncrId, description, severity, status, dueDate } = await req.json();
    if (!ncrId) return NextResponse.json({ error: "ncrId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.ncr.findFirst({ where: { id: ncrId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.ncr.update({
        where: { id: existing.id },
        data: {
          description: description !== undefined ? String(description).trim() : existing.description,
          severity: severity !== undefined ? String(severity).trim().toUpperCase() : existing.severity,
          status: status !== undefined ? String(status).trim().toUpperCase() : existing.status,
          dueDate: dueDate !== undefined ? new Date(dueDate) : existing.dueDate,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Ncr",
        entityId: existing.id,
        diffJson: { status: next.status, severity: next.severity },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "تقرير عدم المطابقة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث تقرير عدم المطابقة", "PATCH /api/field/ncrs error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const ncrId = req.nextUrl.searchParams.get("ncrId");
    if (!ncrId) return NextResponse.json({ error: "ncrId مطلوب" }, { status: 400 });
    await withTenant(tenantId, async (tx) => {
      const existing = await tx.ncr.findFirst({ where: { id: ncrId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.ncr.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Ncr",
        entityId: existing.id,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "تقرير عدم المطابقة غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف تقرير عدم المطابقة", "DELETE /api/field/ncrs error");
  }
}

