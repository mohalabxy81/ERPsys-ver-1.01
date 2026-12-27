import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const specs = await withTenant(tenantId, (tx) =>
      tx.materialSpec.findMany({
        orderBy: { code: "asc" },
        include: {
          category: { select: { id: true, code: true, name: true } },
          _count: { select: { products: true, offers: true } },
        },
      })
    );
    return NextResponse.json(specs);
  } catch (error) {
    return handleApiError(error, "تعذر جلب المواصفات العامة", "GET /api/catalog/specs error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { categoryId, code, name, nameEn, baseUnit, technicalNotes } = await req.json();

    if (!categoryId || !code || !name || !baseUnit) {
      return NextResponse.json(
        { error: "التصنيف والكود والاسم والوحدة الأساسية مطلوبة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const cat = await tx.materialCategory.findFirst({ where: { id: categoryId } });
      if (!cat) throw new Error("CATEGORY_NOT_FOUND");
      const spec = await tx.materialSpec.create({
        data: {
          tenantId,
          categoryId,
          code: String(code).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          baseUnit: String(baseUnit).trim(),
          technicalNotes: technicalNotes ? String(technicalNotes).trim() : null,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "MaterialSpec",
        entityId: spec.id,
        diffJson: { code: spec.code, name: spec.name, baseUnit: spec.baseUnit },
      });

      return spec;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "CATEGORY_NOT_FOUND") {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة المواصفة العامة", "POST /api/catalog/specs error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { specId, name, nameEn, baseUnit, technicalNotes, isActive } = await req.json();
    if (!specId) return NextResponse.json({ error: "specId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.materialSpec.findFirst({ where: { id: specId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.materialSpec.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          baseUnit: baseUnit !== undefined ? String(baseUnit).trim() : existing.baseUnit,
          technicalNotes: technicalNotes !== undefined ? (technicalNotes ? String(technicalNotes).trim() : null) : existing.technicalNotes,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "MaterialSpec",
        entityId: existing.id,
        diffJson: { name: next.name, baseUnit: next.baseUnit },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المواصفة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث المواصفة", "PATCH /api/catalog/specs error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const specId = req.nextUrl.searchParams.get("specId");
    if (!specId) return NextResponse.json({ error: "specId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.materialSpec.findFirst({ where: { id: specId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.materialSpec.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "MaterialSpec",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المواصفة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف المواصفة (قد تكون مرتبطة بمنتجات)", "DELETE /api/catalog/specs error");
  }
}
