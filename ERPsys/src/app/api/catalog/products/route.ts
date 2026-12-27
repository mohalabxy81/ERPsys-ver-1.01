import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("procurement:read");
    const products = await withTenant(tenantId, (tx) =>
      tx.commercialProduct.findMany({
        orderBy: { name: "asc" },
        include: {
          brand: { select: { id: true, name: true, manufacturer: true } },
          spec: { select: { id: true, code: true, name: true, baseUnit: true } },
          _count: { select: { offers: true } },
        },
      })
    );
    return NextResponse.json(products);
  } catch (error) {
    return handleApiError(error, "تعذر جلب المنتجات التجارية", "GET /api/catalog/products error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      specId,
      brandId,
      manufacturerSku,
      name,
      nameEn,
      baseUnit,
      packUnit,
      packContentQty,
      datasheetUrl,
      approvalsText,
    } = await req.json();

    if (!specId || !brandId || !manufacturerSku || !name || !baseUnit || !packUnit || !packContentQty) {
      return NextResponse.json(
        { error: "جميع بيانات المنتج التجاري والعبوة مطلوبة" },
        { status: 400 }
      );
    }

    if (Number(packContentQty) <= 0 || !Number.isFinite(Number(packContentQty))) {
      return NextResponse.json({ error: "محتوى العبوة يجب أن يكون أكبر من صفر" }, { status: 400 });
    }

    const created = await withTenant(tenantId, async (tx) => {
      const [spec, brand] = await Promise.all([
        tx.materialSpec.findFirst({ where: { id: specId } }),
        tx.brand.findFirst({ where: { id: brandId } }),
      ]);
      if (!spec || !brand) throw new Error("SPEC_OR_BRAND_NOT_FOUND");
      const product = await tx.commercialProduct.create({
        data: {
          tenantId,
          specId,
          brandId,
          manufacturerSku: String(manufacturerSku).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          baseUnit: String(baseUnit).trim(),
          packUnit: String(packUnit).trim(),
          packContentQty: Number(packContentQty),
          datasheetUrl: datasheetUrl ? String(datasheetUrl).trim() : null,
          approvalsText: approvalsText ? String(approvalsText).trim() : null,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "CommercialProduct",
        entityId: product.id,
        diffJson: { manufacturerSku: product.manufacturerSku, name: product.name },
      });

      return product;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "SPEC_OR_BRAND_NOT_FOUND") {
      return NextResponse.json({ error: "المواصفة أو العلامة التجارية غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة المنتج التجاري", "POST /api/catalog/products error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      productId,
      name,
      nameEn,
      baseUnit,
      packUnit,
      packContentQty,
      datasheetUrl,
      approvalsText,
      isActive,
    } = await req.json();

    if (!productId) return NextResponse.json({ error: "productId مطلوب" }, { status: 400 });
    if (packContentQty !== undefined && (!Number.isFinite(Number(packContentQty)) || Number(packContentQty) <= 0)) {
      return NextResponse.json({ error: "محتوى العبوة يجب أن يكون أكبر من صفر" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.commercialProduct.findFirst({ where: { id: productId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.commercialProduct.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          baseUnit: baseUnit !== undefined ? String(baseUnit).trim() : existing.baseUnit,
          packUnit: packUnit !== undefined ? String(packUnit).trim() : existing.packUnit,
          packContentQty: packContentQty !== undefined ? Number(packContentQty) : existing.packContentQty,
          datasheetUrl: datasheetUrl !== undefined ? (datasheetUrl ? String(datasheetUrl).trim() : null) : existing.datasheetUrl,
          approvalsText: approvalsText !== undefined ? (approvalsText ? String(approvalsText).trim() : null) : existing.approvalsText,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "CommercialProduct",
        entityId: existing.id,
        diffJson: { name: next.name, packContentQty: Number(next.packContentQty) },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المنتج التجاري غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث المنتج التجاري", "PATCH /api/catalog/products error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("procurement:write");
    await assertTenantLicenseWritable(tenantId);
    const productId = req.nextUrl.searchParams.get("productId");
    if (!productId) return NextResponse.json({ error: "productId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.commercialProduct.findFirst({ where: { id: productId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.commercialProduct.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "CommercialProduct",
        entityId: existing.id,
        diffJson: { manufacturerSku: existing.manufacturerSku, name: existing.name },
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المنتج التجاري غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف المنتج (قد يكون مرتبطاً بعروض)", "DELETE /api/catalog/products error");
  }
}
