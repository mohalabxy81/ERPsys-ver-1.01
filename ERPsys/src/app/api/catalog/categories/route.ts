import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const categories = await withTenant(tenantId, (tx) =>
      tx.materialCategory.findMany({
        orderBy: [{ level: "asc" }, { sortOrder: "asc" }, { code: "asc" }],
        include: {
          parent: { select: { id: true, code: true, name: true } },
          _count: { select: { specs: true, children: true } },
        },
      })
    );
    return NextResponse.json(categories);
  } catch (error) {
    return handleApiError(error, "تعذر جلب تصنيفات المواد", "GET /api/catalog/categories error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { code, name, nameEn, parentId, gs1GpcCode, level } = await req.json();

    if (!code || !name) {
      return NextResponse.json({ error: "كود التصنيف واسمه مطلوبان" }, { status: 400 });
    }

    const created = await withTenant(tenantId, async (tx) => {
      const cat = await tx.materialCategory.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          parentId: parentId || null,
          gs1GpcCode: gs1GpcCode ? String(gs1GpcCode).trim() : null,
          level: level ? Number(level) : 1,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "MaterialCategory",
        entityId: cat.id,
        diffJson: { code: cat.code, name: cat.name, gs1GpcCode: cat.gs1GpcCode },
      });

      return cat;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء التصنيف", "POST /api/catalog/categories error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { categoryId, name, nameEn, gs1GpcCode, level } = await req.json();
    if (!categoryId) return NextResponse.json({ error: "categoryId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.materialCategory.findFirst({ where: { id: categoryId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.materialCategory.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          gs1GpcCode: gs1GpcCode !== undefined ? (gs1GpcCode ? String(gs1GpcCode).trim() : null) : existing.gs1GpcCode,
          level: level !== undefined ? Number(level) : existing.level,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "MaterialCategory",
        entityId: existing.id,
        diffJson: { name: next.name },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث التصنيف", "PATCH /api/catalog/categories error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const categoryId = req.nextUrl.searchParams.get("categoryId");
    if (!categoryId) return NextResponse.json({ error: "categoryId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.materialCategory.findFirst({ where: { id: categoryId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.materialCategory.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "MaterialCategory",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف التصنيف (قد يكون مرتبطاً بمواصفات)", "DELETE /api/catalog/categories error");
  }
}
