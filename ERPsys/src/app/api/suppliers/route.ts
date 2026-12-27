import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("parties:read");
    const parties = await withTenant(tenantId, (tx) =>
      tx.party.findMany({
        where: {
          deletedAt: null,
          type: { in: ["MATERIAL_SUPPLIER", "SUBCONTRACTOR", "EQUIPMENT_RENTAL"] },
        },
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { pos: true, contracts: true, invoices: true },
          },
        },
      })
    );
    return NextResponse.json(parties);
  } catch (error) {
    return handleApiError(error, "تعذر جلب الموردين", "GET /api/suppliers error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();
    const { code, name, type, taxNumber, phone, email, address } = body;

    if (!code || !name) {
      return NextResponse.json(
        { error: "كود المورد واسمه مطلوبان" },
        { status: 400 }
      );
    }

    const party = await withTenant(tenantId, async (tx) => {
      const created = await tx.party.create({
        data: {
          tenantId,
          code: String(code).trim(),
          name: String(name).trim(),
          type: type || "MATERIAL_SUPPLIER",
          taxNumber: taxNumber ? String(taxNumber).trim() : null,
          phone: phone ? String(phone).trim() : null,
          email: email ? String(email).trim() : null,
          address: address ? String(address).trim() : null,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "Party",
        entityId: created.id,
        diffJson: { code: created.code, name: created.name, type: created.type },
      });

      return created;
    });

    return NextResponse.json(party, { status: 201 });
  } catch (error) {
    return handleApiError(error, "تعذر إضافة المورد، تأكد من عدم تكرار الكود", "POST /api/suppliers error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const { partyId, name, type, taxNumber, phone, email, address, specialty } =
      await req.json();

    if (!partyId) {
      return NextResponse.json({ error: "partyId مطلوب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.party.findFirst({ where: { id: partyId, deletedAt: null } });
      if (!existing) throw new Error("PARTY_NOT_FOUND");

      const next = await tx.party.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          type: type !== undefined ? String(type).trim() : existing.type,
          taxNumber: taxNumber !== undefined ? (taxNumber ? String(taxNumber).trim() : null) : existing.taxNumber,
          phone: phone !== undefined ? (phone ? String(phone).trim() : null) : existing.phone,
          email: email !== undefined ? (email ? String(email).trim() : null) : existing.email,
          address: address !== undefined ? (address ? String(address).trim() : null) : existing.address,
          specialty: specialty !== undefined ? (specialty ? String(specialty).trim() : null) : existing.specialty,
          version: existing.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "Party",
        entityId: existing.id,
        diffJson: { name: next.name, type: next.type },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "PARTY_NOT_FOUND") {
      return NextResponse.json({ error: "المورد أو المقاول غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر تحديث بيانات المورد", "PATCH /api/suppliers error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("parties:write");
    await assertTenantLicenseWritable(tenantId);
    const partyId = req.nextUrl.searchParams.get("partyId");
    if (!partyId) {
      return NextResponse.json({ error: "partyId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.party.findFirst({ where: { id: partyId, deletedAt: null } });
      if (!existing) throw new Error("PARTY_NOT_FOUND");

      await tx.party.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), updatedBy: userId },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Party",
        entityId: existing.id,
        diffJson: { code: existing.code, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "PARTY_NOT_FOUND") {
      return NextResponse.json({ error: "المورد أو المقاول غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف المورد", "DELETE /api/suppliers error");
  }
}
