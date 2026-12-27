import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

const ALLOWED_PROJECT_STATUSES = new Set([
  "PLANNING",
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
]);

function parseOptionalDate(raw: unknown): Date | null | "INVALID" {
  if (raw === null || raw === undefined || raw === "") return null;
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? "INVALID" : d;
}

export async function GET() {
  try {
    const { tenantId } = await requirePermission("projects:read");
    const projects = await withTenant(tenantId, (tx) =>
      tx.project.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: {
          client: { select: { name: true } },
          _count: {
            select: { boqItems: true, contracts: true, pos: true },
          },
        },
      })
    );
    return NextResponse.json(projects);
  } catch (error) {
    return handleApiError(error, "تعذر جلب المشاريع", "GET /api/projects error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();
    const { code, name, clientName, location, budget, startDate, endDate, description, status } = body;

    if (!code || !name || !clientName || !location || budget === undefined || !startDate) {
      return NextResponse.json(
        { error: "جميع الحقول الأساسية مطلوبة (الكود، الاسم، العميل، الموقع، الميزانية، تاريخ البدء)" },
        { status: 400 }
      );
    }
    if (Number(budget) < 0 || !Number.isFinite(Number(budget))) {
      return NextResponse.json({ error: "الميزانية يجب أن تكون رقماً غير سالب" }, { status: 400 });
    }
    const nextStatus = status ? String(status).trim().toUpperCase() : "ACTIVE";
    if (!ALLOWED_PROJECT_STATUSES.has(nextStatus)) {
      return NextResponse.json({ error: "حالة المشروع غير صالحة" }, { status: 400 });
    }
    const parsedStart = parseOptionalDate(startDate);
    const parsedEnd = parseOptionalDate(endDate);
    if (!parsedStart || parsedStart === "INVALID") {
      return NextResponse.json({ error: "تاريخ البدء غير صالح" }, { status: 400 });
    }
    if (parsedEnd === "INVALID") {
      return NextResponse.json({ error: "تاريخ الانتهاء غير صالح" }, { status: 400 });
    }
    if (parsedEnd && parsedEnd < parsedStart) {
      return NextResponse.json(
        { error: "تاريخ الانتهاء لا يمكن أن يكون قبل تاريخ البدء" },
        { status: 400 }
      );
    }

    const project = await withTenant(tenantId, async (tx) => {
      let client = await tx.party.findFirst({
        where: { type: "CLIENT", name: String(clientName).trim(), deletedAt: null },
      });

      if (!client) {
        client = await tx.party.create({
          data: {
            tenantId,
            type: "CLIENT",
            name: String(clientName).trim(),
            createdBy: userId,
            updatedBy: userId,
          },
        });
      }

      const created = await tx.project.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          clientId: client.id,
          location: String(location).trim(),
          status: nextStatus,
          contractValue: Number(budget),
          startDate: parsedStart,
          endDate: parsedEnd,
          description: description ? String(description).trim() : null,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Project",
        entityId: created.id,
        diffJson: { code: created.code, name: created.name },
      });

      return created;
    });

    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "كود المشروع مستخدم مسبقاً" }, { status: 409 });
    }
    return handleApiError(error, "تعذر إنشاء المشروع، تأكد من عدم تكرار الكود", "POST /api/projects error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, name, location, budget, status, startDate, endDate, description, progress, version } =
      await req.json();

    if (!projectId) {
      return NextResponse.json({ error: "projectId مطلوب" }, { status: 400 });
    }
    if (budget !== undefined && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) {
      return NextResponse.json({ error: "الميزانية يجب أن تكون رقماً غير سالب" }, { status: 400 });
    }
    if (progress !== undefined && (!Number.isInteger(Number(progress)) || Number(progress) < 0 || Number(progress) > 100)) {
      return NextResponse.json({ error: "نسبة التقدم يجب أن تكون بين 0 و 100" }, { status: 400 });
    }
    if (status !== undefined && !ALLOWED_PROJECT_STATUSES.has(String(status).trim().toUpperCase())) {
      return NextResponse.json({ error: "حالة المشروع غير صالحة" }, { status: 400 });
    }
    const parsedStart = startDate !== undefined ? parseOptionalDate(startDate) : undefined;
    const parsedEnd = endDate !== undefined ? parseOptionalDate(endDate) : undefined;
    if (parsedStart === "INVALID" || parsedEnd === "INVALID") {
      return NextResponse.json({ error: "تنسيق التاريخ غير صالح" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!existing) throw new Error("PROJECT_NOT_FOUND");
      if (version !== undefined && Number(version) !== existing.version) {
        throw new Error("VERSION_CONFLICT");
      }

      const nextStart = parsedStart !== undefined ? parsedStart : existing.startDate;
      const nextEnd = parsedEnd !== undefined ? parsedEnd : existing.endDate;
      if (nextStart && nextEnd && nextEnd < nextStart) {
        throw new Error("INVALID_DATE_RANGE");
      }

      const next = await tx.project.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          location: location !== undefined ? String(location).trim() : existing.location,
          contractValue: budget !== undefined ? Number(budget) : existing.contractValue,
          status: status !== undefined ? String(status).trim().toUpperCase() : existing.status,
          progress: progress !== undefined ? Number(progress) : existing.progress,
          startDate: nextStart,
          endDate: nextEnd,
          description: description !== undefined ? (description ? String(description).trim() : null) : existing.description,
          version: existing.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Project",
        entityId: existing.id,
        diffJson: { name: next.name, status: next.status, contractValue: Number(next.contractValue) },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "VERSION_CONFLICT") {
      return NextResponse.json(
        { error: "تم تعديل المشروع من مستخدم آخر؛ يرجى التحديث وإعادة المحاولة" },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message === "INVALID_DATE_RANGE") {
      return NextResponse.json(
        { error: "تاريخ الانتهاء لا يمكن أن يكون قبل تاريخ البدء" },
        { status: 400 }
      );
    }
    return handleApiError(error, "تعذر تحديث المشروع", "PATCH /api/projects error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!existing) throw new Error("PROJECT_NOT_FOUND");

      await tx.project.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), updatedBy: userId },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Project",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف المشروع", "DELETE /api/projects error");
  }
}
