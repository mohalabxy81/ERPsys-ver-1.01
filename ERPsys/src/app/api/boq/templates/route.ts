import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const templates = await withTenant(tenantId, (tx) =>
      tx.boqTemplate.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          items: { orderBy: { itemNo: "asc" } },
          _count: { select: { items: true } },
        },
      })
    );
    return NextResponse.json(templates);
  } catch (error) {
    return handleApiError(error, "تعذر جلب قوالب البنود", "GET /api/boq/templates error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { code, name, nameEn, standard, sourceProjectId, items } = await req.json();

    if (!code || !name) {
      return NextResponse.json(
        { error: "كود القالب واسمه مطلوبان" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      let templateItems: Array<{
        tenantId: string;
        itemNo: string;
        isGroup: boolean;
        description: string;
        descriptionEn: string | null;
        unit: string;
        defaultQty: number;
        defaultRate: number;
        costCode: string;
      }> = [];

      if (sourceProjectId) {
        const project = await tx.project.findFirst({
          where: { id: sourceProjectId, deletedAt: null },
        });
        if (!project) throw new Error("PROJECT_NOT_FOUND");

        const boqItems = await tx.boqItem.findMany({
          where: { projectId: sourceProjectId, deletedAt: null },
          orderBy: { itemNo: "asc" },
        });
        if (boqItems.length === 0) throw new Error("EMPTY_SOURCE_BOQ");

        templateItems = boqItems.map((b) => ({
          tenantId,
          itemNo: b.itemNo,
          isGroup: b.isGroup,
          description: b.description,
          descriptionEn: b.descriptionEn,
          unit: b.unit,
          defaultQty: Number(b.qty),
          defaultRate: Number(b.unitRate),
          costCode: b.costCode,
        }));
      } else if (Array.isArray(items) && items.length > 0) {
        for (const it of items as Array<{
          itemNo?: string;
          description?: string;
          unit?: string;
          defaultQty?: number;
          defaultRate?: number;
        }>) {
          if (!it.itemNo || !it.description || !it.unit) {
            throw new Error("INVALID_TEMPLATE_ITEM");
          }
          if (Number(it.defaultQty ?? 0) < 0 || Number(it.defaultRate ?? 0) < 0) {
            throw new Error("NEGATIVE_TEMPLATE_VALUE");
          }
        }
        templateItems = (
          items as Array<{
            itemNo: string;
            isGroup?: boolean;
            description: string;
            descriptionEn?: string;
            unit: string;
            defaultQty?: number;
            defaultRate?: number;
            costCode?: string;
          }>
        ).map((it) => ({
          tenantId,
          itemNo: String(it.itemNo).trim(),
          isGroup: Boolean(it.isGroup),
          description: String(it.description).trim(),
          descriptionEn: it.descriptionEn ? String(it.descriptionEn).trim() : null,
          unit: String(it.unit).trim(),
          defaultQty: Number(it.defaultQty ?? 0),
          defaultRate: Number(it.defaultRate ?? 0),
          costCode: String(it.costCode || "CC-GEN-01").trim(),
        }));
      } else {
        throw new Error("MISSING_ITEMS");
      }

      const tpl = await tx.boqTemplate.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          standard: standard || "CSI_MASTERFORMAT",
          createdBy: userId,
          items: { create: templateItems },
        },
        include: { items: true },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "BoqTemplate",
        entityId: tpl.id,
        diffJson: { code: tpl.code, name: tpl.name, itemCount: tpl.items.length },
      });

      return tpl;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع المصدر غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "EMPTY_SOURCE_BOQ") {
      return NextResponse.json({ error: "لا توجد بنود في المشروع المصدر" }, { status: 400 });
    }
    if (
      error instanceof Error &&
      (error.message === "INVALID_TEMPLATE_ITEM" ||
        error.message === "NEGATIVE_TEMPLATE_VALUE" ||
        error.message === "MISSING_ITEMS")
    ) {
      return NextResponse.json(
        { error: "يجب إدخال بنود صالحة غير سالبة أو اختيار مشروع مصدر" },
        { status: 400 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "كود القالب مستخدم مسبقاً" }, { status: 409 });
    }
    return handleApiError(error, "تعذر إنشاء قالب البنود", "POST /api/boq/templates error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { templateId, code, name, nameEn, standard } = await req.json();
    if (!templateId) {
      return NextResponse.json({ error: "templateId مطلوب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqTemplate.findFirst({ where: { id: templateId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.boqTemplate.update({
        where: { id: existing.id },
        data: {
          code: code !== undefined ? String(code).trim() : existing.code,
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          standard: standard !== undefined ? String(standard).trim() : existing.standard,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "BoqTemplate",
        entityId: existing.id,
        diffJson: { code: next.code, name: next.name },
      });
      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "القالب غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث القالب", "PATCH /api/boq/templates error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const templateId = req.nextUrl.searchParams.get("templateId");
    if (!templateId) {
      return NextResponse.json({ error: "templateId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.boqTemplate.findFirst({ where: { id: templateId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.boqTemplateItem.deleteMany({ where: { templateId: existing.id } });
      await tx.boqTemplate.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "BoqTemplate",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "القالب غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف القالب", "DELETE /api/boq/templates error");
  }
}
