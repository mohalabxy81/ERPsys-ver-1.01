import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("inventory:read");
    const materials = await withTenant(tenantId, (tx) =>
      tx.material.findMany({
        orderBy: [{ category: "asc" }, { name: "asc" }],
      })
    );
    return NextResponse.json(materials);
  } catch (error) {
    return handleApiError(error, "تعذر جلب دليل المواد", "GET /api/materials error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("inventory:write");
    await assertTenantLicenseWritable(tenantId);
    const { sku, name, category, unit, unitCost, stockQty, minStock } = await req.json();

    if (!sku || !name || !category || !unit || unitCost === undefined) {
      return NextResponse.json(
        { error: "رمز المادة والاسم والتصنيف والوحدة وتكلفة الوحدة مطلوبة" },
        { status: 400 }
      );
    }

    const costNum = Number(unitCost);
    const stockNum = Number(stockQty ?? 0);
    const minNum = Number(minStock ?? 0);

    if (
      !Number.isFinite(costNum) ||
      costNum < 0 ||
      !Number.isFinite(stockNum) ||
      stockNum < 0 ||
      !Number.isFinite(minNum) ||
      minNum < 0
    ) {
      return NextResponse.json(
        { error: "التكلفة والرصيد والحد الأدنى يجب أن تكون أرقاماً غير سالبة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const material = await tx.material.create({
        data: {
          tenantId,
          sku: String(sku).trim(),
          name: String(name).trim(),
          category: String(category).trim(),
          unit: String(unit).trim(),
          unitCost: costNum,
          stockQty: stockNum,
          minStock: minNum,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "Material",
        entityId: material.id,
        diffJson: { sku: material.sku, name: material.name, stockQty: stockNum },
      });

      return material;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "رمز المادة (SKU) مسجل مسبقاً" },
        { status: 409 }
      );
    }
    return handleApiError(error, "تعذر إضافة المادة", "POST /api/materials error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("inventory:write");
    await assertTenantLicenseWritable(tenantId);
    const { materialId, name, category, unit, unitCost, stockQty, minStock } =
      await req.json();

    if (!materialId) {
      return NextResponse.json({ error: "materialId مطلوب" }, { status: 400 });
    }
    if (
      (unitCost !== undefined && (!Number.isFinite(Number(unitCost)) || Number(unitCost) < 0)) ||
      (stockQty !== undefined && (!Number.isFinite(Number(stockQty)) || Number(stockQty) < 0)) ||
      (minStock !== undefined && (!Number.isFinite(Number(minStock)) || Number(minStock) < 0))
    ) {
      return NextResponse.json(
        { error: "التكلفة والرصيد والحد الأدنى يجب أن تكون أرقاماً غير سالبة" },
        { status: 400 }
      );
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.material.findFirst({ where: { id: materialId } });
      if (!existing) throw new Error("NOT_FOUND");

      const next = await tx.material.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          category: category !== undefined ? String(category).trim() : existing.category,
          unit: unit !== undefined ? String(unit).trim() : existing.unit,
          unitCost: unitCost !== undefined ? Number(unitCost) : existing.unitCost,
          stockQty: stockQty !== undefined ? Number(stockQty) : existing.stockQty,
          minStock: minStock !== undefined ? Number(minStock) : existing.minStock,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Material",
        entityId: existing.id,
        diffJson: {
          name: next.name,
          unitCost: Number(next.unitCost),
          stockQty: Number(next.stockQty),
          minStock: Number(next.minStock),
        },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المادة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث المادة", "PATCH /api/materials error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("inventory:write");
    await assertTenantLicenseWritable(tenantId);
    const materialId = req.nextUrl.searchParams.get("materialId");
    if (!materialId) {
      return NextResponse.json({ error: "materialId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.material.findFirst({ where: { id: materialId } });
      if (!existing) throw new Error("NOT_FOUND");

      await tx.material.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Material",
        entityId: existing.id,
        diffJson: { sku: existing.sku, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "المادة غير موجودة" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف المادة", "DELETE /api/materials error");
  }
}
