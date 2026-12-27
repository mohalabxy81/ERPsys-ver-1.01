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
    const pagination = parsePaginationParams(req.nextUrl.searchParams, {
      defaultLimit: 50,
      maxLimit: 100,
    });
    const rows = await withTenant(tenantId, (tx) =>
      tx.dailyReport.findMany({
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
        ...buildCursorArgs(pagination),
        include: { project: { select: { code: true, name: true } } },
      })
    );
    const { items, headers } = slicePaginatedRows(rows, pagination.limit);
    return NextResponse.json(items, { headers });
  } catch (error) {
    return handleApiError(error, "تعذر جلب التقارير اليومية", "GET /api/field/daily-reports error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, reportDate, weather, laborCount, equipmentCount, workExecuted, blockers } =
      await req.json();

    if (!projectId || !reportDate || !weather || !workExecuted) {
      return NextResponse.json({ error: "جميع بيانات التقرير اليومي مطلوبة" }, { status: 400 });
    }
    if (
      Number.isNaN(new Date(reportDate).getTime()) ||
      Number(laborCount ?? 0) < 0 ||
      Number(equipmentCount ?? 0) < 0
    ) {
      return NextResponse.json(
        { error: "تاريخ التقرير أو أعداد العمالة والمعدات غير صالحة" },
        { status: 400 }
      );
    }

    const report = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.dailyReport.create({
        data: {
          tenantId,
          projectId,
          reportDate: new Date(reportDate),
          weather: String(weather).trim(),
          laborCount: Number(laborCount ?? 0),
          equipmentCount: Number(equipmentCount ?? 0),
          workExecuted: String(workExecuted).trim(),
          blockers: blockers ? String(blockers).trim() : null,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "DailyReport",
        entityId: created.id,
        diffJson: { projectId, reportDate },
      });

      return created;
    });

    return NextResponse.json(report, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حفظ التقرير اليومي", "POST /api/field/daily-reports error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { reportId, weather, laborCount, equipmentCount, workExecuted, blockers } =
      await req.json();
    if (!reportId) return NextResponse.json({ error: "reportId مطلوب" }, { status: 400 });
    if ((laborCount !== undefined && Number(laborCount) < 0) || (equipmentCount !== undefined && Number(equipmentCount) < 0)) {
      return NextResponse.json({ error: "أعداد العمالة والمعدات لا يمكن أن تكون سالبة" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.dailyReport.findFirst({ where: { id: reportId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.dailyReport.update({
        where: { id: existing.id },
        data: {
          weather: weather !== undefined ? String(weather).trim() : existing.weather,
          laborCount: laborCount !== undefined ? Number(laborCount) : existing.laborCount,
          equipmentCount: equipmentCount !== undefined ? Number(equipmentCount) : existing.equipmentCount,
          workExecuted: workExecuted !== undefined ? String(workExecuted).trim() : existing.workExecuted,
          blockers: blockers !== undefined ? (blockers ? String(blockers).trim() : null) : existing.blockers,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "DailyReport",
        entityId: existing.id,
        diffJson: { laborCount: next.laborCount, equipmentCount: next.equipmentCount },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "التقرير اليومي غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث التقرير اليومي", "PATCH /api/field/daily-reports error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const reportId = req.nextUrl.searchParams.get("reportId");
    if (!reportId) return NextResponse.json({ error: "reportId مطلوب" }, { status: 400 });
    await withTenant(tenantId, async (tx) => {
      const existing = await tx.dailyReport.findFirst({ where: { id: reportId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.dailyReport.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "DailyReport",
        entityId: existing.id,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "التقرير اليومي غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف التقرير اليومي", "DELETE /api/field/daily-reports error");
  }
}

