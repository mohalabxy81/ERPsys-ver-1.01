import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const systems = await withTenant(tenantId, (tx) =>
      tx.finishSystem.findMany({
        orderBy: { code: "asc" },
        include: {
          layers: {
            orderBy: { stepOrder: "asc" },
            include: {
              spec: { select: { id: true, code: true, name: true, baseUnit: true } },
              product: { select: { id: true, name: true, packUnit: true, packContentQty: true } },
            },
          },
        },
      })
    );
    return NextResponse.json(systems);
  } catch (error) {
    return handleApiError(error, "تعذر جلب أنظمة التشطيب", "GET /api/estimation/finish-systems error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const { code, name, nameEn, surfaceType, isApproved, layers } = await req.json();

    if (!code || !name || !Array.isArray(layers) || layers.length === 0) {
      return NextResponse.json(
        { error: "كود النظام واسمه وطبقة واحدة على الأقل مطلوبة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const sys = await tx.finishSystem.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          nameEn: nameEn ? String(nameEn).trim() : null,
          surfaceType: surfaceType || "WALL",
          isApproved: Boolean(isApproved),
          createdBy: userId,
          layers: {
            create: layers.map(
              (
                l: {
                  stepOrder: number;
                  specId: string;
                  productId?: string;
                  coverageRatePerUnit?: number | null;
                  coatsCount?: number;
                  wastePct?: number | null;
                  thicknessMm?: number | null;
                  applicationMethod?: string;
                  technicalSource?: string;
                  isTechnicalVerified?: boolean;
                },
                idx: number
              ) => ({
                tenantId,
                stepOrder: l.stepOrder ?? idx + 1,
                specId: l.specId,
                productId: l.productId || null,
                coverageRatePerUnit: l.coverageRatePerUnit ?? null,
                coatsCount: l.coatsCount ?? 1,
                wastePct: l.wastePct ?? null,
                thicknessMm: l.thicknessMm ?? null,
                applicationMethod: l.applicationMethod ?? null,
                technicalSource: l.technicalSource ?? null,
                isTechnicalVerified: Boolean(l.isTechnicalVerified),
              })
            ),
          },
        },
        include: { layers: true },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "FinishSystem",
        entityId: sys.id,
        diffJson: { code: sys.code, name: sys.name, layersCount: sys.layers.length },
      });

      return sys;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إنشاء نظام التشطيب", "POST /api/estimation/finish-systems error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { finishSystemId, name, nameEn, surfaceType, isApproved } = await req.json();
    const { tenantId, userId } = await requirePermission(
      isApproved !== undefined ? "boq:approve" : "boq:write"
    );
    await assertTenantLicenseWritable(tenantId);
    if (!finishSystemId) return NextResponse.json({ error: "finishSystemId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.finishSystem.findFirst({ where: { id: finishSystemId } });
      if (!existing) throw new Error("NOT_FOUND");
      const next = await tx.finishSystem.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          nameEn: nameEn !== undefined ? (nameEn ? String(nameEn).trim() : null) : existing.nameEn,
          surfaceType: surfaceType !== undefined ? String(surfaceType).trim() : existing.surfaceType,
          isApproved: isApproved !== undefined ? Boolean(isApproved) : existing.isApproved,
        },
        include: { layers: true },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: isApproved ? "APPROVE" : "UPDATE",
        entity: "FinishSystem",
        entityId: existing.id,
        diffJson: { name: next.name, isApproved: next.isApproved },
      });
      return next;
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "نظام التشطيب غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث نظام التشطيب", "PATCH /api/estimation/finish-systems error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const finishSystemId = req.nextUrl.searchParams.get("finishSystemId");
    if (!finishSystemId) return NextResponse.json({ error: "finishSystemId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.finishSystem.findFirst({ where: { id: finishSystemId } });
      if (!existing) throw new Error("NOT_FOUND");
      await tx.finishSystem.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "FinishSystem",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "نظام التشطيب غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف نظام التشطيب", "DELETE /api/estimation/finish-systems error");
  }
}
