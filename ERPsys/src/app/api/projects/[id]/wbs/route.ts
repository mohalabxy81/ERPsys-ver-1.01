import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { VILLA_WBS_PACKAGES } from "@/lib/schedule/villa-blueprint";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("projects:read");

    const nodes = await withTenant(tenantId, (tx) =>
      tx.wbsNode.findMany({
        where: { projectId, deletedAt: null },
        orderBy: { code: "asc" },
        include: { _count: { select: { boqItems: true } } },
      })
    );

    return NextResponse.json(nodes);
  } catch (error) {
    return handleApiError(error, "تعذر جلب هيكل تجزئة العمل (WBS)", "GET /api/projects/[id]/wbs error");
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();

    // Bulk idempotent creation of the 23 standard WBS packages (VIL + VIL.01..VIL.23)
    if (body?.applyStandard23 === true) {
      const createdNodes = await withTenant(tenantId, async (tx) => {
        const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
        if (!project) throw new Error("PROJECT_NOT_FOUND");

        const existing = await tx.wbsNode.findMany({
          where: { projectId, deletedAt: null },
        });
        const codeToId = new Map(existing.map((n) => [n.code, n.id]));

        let rootId = codeToId.get("VIL");
        if (!rootId) {
          const root = await tx.wbsNode.create({
            data: {
              tenantId,
              projectId,
              parentId: null,
              code: "VIL",
              name: "هيكل المشروع القياسي (23 حزمة)",
              level: 1,
            },
          });
          rootId = root.id;
          codeToId.set("VIL", rootId);
        }

        let createdCount = 0;
        for (const pkg of VILLA_WBS_PACKAGES) {
          if (codeToId.has(pkg.code)) continue;
          const node = await tx.wbsNode.create({
            data: {
              tenantId,
              projectId,
              parentId: rootId,
              code: pkg.code,
              name: pkg.name,
              level: 2,
            },
          });
          codeToId.set(pkg.code, node.id);
          createdCount += 1;
        }

        await recordAuditLog(tx, {
          tenantId,
          userId: userId === "system" ? null : userId,
          action: "IMPORT",
          entity: "WbsNode",
          entityId: projectId,
          diffJson: { packageCount: VILLA_WBS_PACKAGES.length, createdCount },
        });

        return { totalPackages: VILLA_WBS_PACKAGES.length, createdCount };
      });

      return NextResponse.json(createdNodes, { status: 201 });
    }

    const { code, name, level, parentId } = body;

    if (!code || !name) {
      return NextResponse.json({ error: "كود واسم عنصر WBS مطلوبان" }, { status: 400 });
    }

    const node = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const created = await tx.wbsNode.create({
        data: {
          tenantId,
          projectId,
          parentId: parentId || null,
          code: String(code).trim(),
          name: String(name).trim(),
          level: level ? Number(level) : 1,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "WbsNode",
        entityId: created.id,
        diffJson: { projectId, code: created.code, name: created.name },
      });

      return created;
    });

    return NextResponse.json(node, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة عنصر WBS", "POST /api/projects/[id]/wbs error");
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const { wbsId, code, name, level, parentId } = await req.json();

    if (!wbsId) {
      return NextResponse.json({ error: "wbsId مطلوب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.wbsNode.findFirst({
        where: { id: wbsId, projectId, deletedAt: null },
      });
      if (!existing) throw new Error("WBS_NOT_FOUND");

      const next = await tx.wbsNode.update({
        where: { id: existing.id },
        data: {
          code: code !== undefined ? String(code).trim() : existing.code,
          name: name !== undefined ? String(name).trim() : existing.name,
          level: level !== undefined ? Number(level) : existing.level,
          parentId: parentId !== undefined ? parentId || null : existing.parentId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "WbsNode",
        entityId: existing.id,
        diffJson: { code: next.code, name: next.name },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "WBS_NOT_FOUND") {
      return NextResponse.json({ error: "عنصر WBS غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث عنصر WBS", "PATCH /api/projects/[id]/wbs error");
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const wbsId = req.nextUrl.searchParams.get("wbsId");
    if (!wbsId) {
      return NextResponse.json({ error: "wbsId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.wbsNode.findFirst({
        where: { id: wbsId, projectId, deletedAt: null },
      });
      if (!existing) throw new Error("WBS_NOT_FOUND");

      await tx.wbsNode.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "WbsNode",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "WBS_NOT_FOUND") {
      return NextResponse.json({ error: "عنصر WBS غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف عنصر WBS", "DELETE /api/projects/[id]/wbs error");
  }
}
