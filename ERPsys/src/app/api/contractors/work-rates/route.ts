import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("parties:read");
    const specialty = req.nextUrl.searchParams.get("specialty");

    const rates = await withTenant(tenantId, (tx) =>
      tx.contractorWorkRate.findMany({
        where: specialty ? { specialty } : undefined,
        orderBy: [{ specialty: "asc" }, { unitRate: "asc" }],
        include: {
          party: {
            select: {
              id: true,
              code: true,
              name: true,
              tradeName: true,
              laborCount: true,
              techCount: true,
              supervisorCount: true,
            },
          },
        },
      })
    );

    return NextResponse.json(rates);
  } catch (error) {
    return handleApiError(error, "تعذر جلب أسعار المصنعيات", "GET /api/contractors/work-rates error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      partyId,
      rateCode,
      specialty,
      activityDescription,
      unit,
      unitRate,
      dailyProductionRate,
      includesMaterial,
    } = await req.json();

    if (!partyId || !rateCode || !specialty || !activityDescription || !unit || unitRate === undefined) {
      return NextResponse.json({ error: "جميع بيانات سعر المصنعية مطلوبة" }, { status: 400 });
    }

    if (Number(unitRate) < 0 || !Number.isFinite(Number(unitRate))) {
      return NextResponse.json({ error: "سعر الوحدة يجب أن يكون رقماً غير سالب" }, { status: 400 });
    }

    const created = await withTenant(tenantId, async (tx) => {
      const party = await tx.party.findFirst({ where: { id: partyId, deletedAt: null } });
      if (!party) throw new Error("PARTY_NOT_FOUND");
      const rate = await tx.contractorWorkRate.create({
        data: {
          tenantId,
          partyId,
          rateCode: String(rateCode).trim(),
          specialty: String(specialty).trim(),
          activityDescription: String(activityDescription).trim(),
          unit: String(unit).trim(),
          unitRate: Number(unitRate),
          dailyProductionRate: dailyProductionRate ? String(dailyProductionRate).trim() : null,
          includesMaterial: Boolean(includesMaterial),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "ContractorWorkRate",
        entityId: rate.id,
        diffJson: { rateCode: rate.rateCode, specialty: rate.specialty, unitRate: Number(unitRate) },
      });

      return rate;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PARTY_NOT_FOUND") {
      return NextResponse.json({ error: "المقاول غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة سعر المصنعية", "POST /api/contractors/work-rates error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      rateId,
      specialty,
      activityDescription,
      unit,
      unitRate,
      dailyProductionRate,
      includesMaterial,
      isApproved,
    } = await req.json();

    if (!rateId) {
      return NextResponse.json({ error: "rateId مطلوب" }, { status: 400 });
    }
    if (unitRate !== undefined && (!Number.isFinite(Number(unitRate)) || Number(unitRate) < 0)) {
      return NextResponse.json({ error: "سعر الوحدة يجب أن يكون رقماً غير سالب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.contractorWorkRate.findFirst({ where: { id: rateId } });
      if (!existing) throw new Error("RATE_NOT_FOUND");

      const next = await tx.contractorWorkRate.update({
        where: { id: existing.id },
        data: {
          specialty: specialty !== undefined ? String(specialty).trim() : existing.specialty,
          activityDescription:
            activityDescription !== undefined
              ? String(activityDescription).trim()
              : existing.activityDescription,
          unit: unit !== undefined ? String(unit).trim() : existing.unit,
          unitRate: unitRate !== undefined ? Number(unitRate) : existing.unitRate,
          dailyProductionRate:
            dailyProductionRate !== undefined
              ? dailyProductionRate
                ? String(dailyProductionRate).trim()
                : null
              : existing.dailyProductionRate,
          includesMaterial:
            includesMaterial !== undefined ? Boolean(includesMaterial) : existing.includesMaterial,
          isApproved: isApproved !== undefined ? Boolean(isApproved) : existing.isApproved,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "ContractorWorkRate",
        entityId: existing.id,
        diffJson: { unitRate: Number(next.unitRate), activityDescription: next.activityDescription },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_NOT_FOUND") {
      return NextResponse.json({ error: "سعر المصنعية غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث سعر المصنعية", "PATCH /api/contractors/work-rates error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const rateId = req.nextUrl.searchParams.get("rateId");
    if (!rateId) {
      return NextResponse.json({ error: "rateId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.contractorWorkRate.findFirst({ where: { id: rateId } });
      if (!existing) throw new Error("RATE_NOT_FOUND");

      await tx.contractorWorkRate.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "ContractorWorkRate",
        entityId: existing.id,
        diffJson: { rateCode: existing.rateCode },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_NOT_FOUND") {
      return NextResponse.json({ error: "سعر المصنعية غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف سعر المصنعية", "DELETE /api/contractors/work-rates error");
  }
}
