import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const brands = await withTenant(tenantId, (tx) =>
      tx.brand.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { products: true } } },
      })
    );
    return NextResponse.json(brands);
  } catch (error) {
    return handleApiError(error, "تعذر جلب العلامات التجارية", "GET /api/catalog/brands error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { code, name, nameEn, manufacturer, country } = await req.json();

    if (!code || !name || !manufacturer) {
      return NextResponse.json(
        { error: "كود العلامة واسمها واسم المصنّع مطلوبة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const brand = await tx.brand.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          manufacturer: String(manufacturer).trim(),
          country: country ? String(country).trim() : null,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Brand",
        entityId: brand.id,
        diffJson: { code: brand.code, name: brand.name, manufacturer: brand.manufacturer },
      });

      return brand;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إضافة العلامة التجارية", "POST /api/catalog/brands error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const { brandId, name, nameEn, manufacturer, country, isActive } = await req.json();
    if (!brandId) return NextResponse.json({ error: "brandId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.brand.findFirst({ where: { id: brandId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.brand.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          manufacturer: manufacturer !== undefined ? String(manufacturer).trim() : existing.manufacturer,
          country: country !== undefined ? (country ? String(country).trim() : null) : existing.country,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Brand",
        entityId: existing.id,
        diffJson: { name: next.name, isActive: next.isActive },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "العلامة التجارية غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث العلامة التجارية", "PATCH /api/catalog/brands error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const brandId = req.nextUrl.searchParams.get("brandId");
    if (!brandId) return NextResponse.json({ error: "brandId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.brand.findFirst({ where: { id: brandId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.brand.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Brand",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "العلامة التجارية غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف العلامة التجارية (قد تكون مرتبطة بمنتجات)", "DELETE /api/catalog/brands error");
  }
}
