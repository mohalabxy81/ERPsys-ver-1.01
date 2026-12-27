import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { isValidApprovalTransition } from "@/lib/math/commercial";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("commercial:read");
    const contracts = await withTenant(tenantId, (tx) =>
      tx.contract.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: {
          project: { select: { code: true, name: true } },
          party: { select: { code: true, name: true } },
          ipcs: { orderBy: { periodTo: "desc" } },
        },
      })
    );
    return NextResponse.json(contracts);
  } catch (error) {
    return handleApiError(error, "تعذر جلب عقود الباطن", "GET /api/subcontracts error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:write");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json();
    const { contractNo, projectId, supplierId, title, totalValue, retentionPct } = body;

    if (!contractNo || !projectId || !supplierId || !title || totalValue === undefined) {
      return NextResponse.json({ error: "جميع بيانات العقد مطلوبة" }, { status: 400 });
    }

    const val = Number(totalValue);
    const ret = retentionPct !== undefined ? Number(retentionPct) : 10;
    if (!Number.isFinite(val) || val <= 0 || !Number.isFinite(ret) || ret < 0 || ret > 100) {
      return NextResponse.json(
        { error: "قيمة العقد يجب أن تكون أكبر من صفر ونسبة الضمان بين 0 و 100" },
        { status: 400 }
      );
    }

    const contract = await withTenant(tenantId, async (tx) => {
      const [project, party] = await Promise.all([
        tx.project.findFirst({ where: { id: projectId, deletedAt: null } }),
        tx.party.findFirst({ where: { id: supplierId, deletedAt: null } }),
      ]);
      if (!project || !party) {
        throw new Error("REF_NOT_FOUND");
      }

      const created = await tx.contract.create({
        data: {
          tenantId,
          contractNo: String(contractNo).trim(),
          projectId,
          partyId: supplierId,
          contractType: "SUBCONTRACT",
          title: String(title).trim(),
          contractValue: val,
          retentionPct: ret / 100,
          approvalStatus: "DRAFT",
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "Contract",
        entityId: created.id,
        diffJson: { contractNo: created.contractNo, title: created.title, approvalStatus: "DRAFT" },
      });

      return created;
    });

    return NextResponse.json(contract, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "REF_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع أو المقاول غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إنشاء عقد الباطن", "POST /api/subcontracts error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const {
      contractId,
      contractNo,
      title,
      totalValue,
      retentionPct,
      advancePct,
      approvalStatus,
    } = await req.json();
    if (!contractId) {
      return NextResponse.json(
        { error: "معرف العقد مطلوب" },
        { status: 400 }
      );
    }

    const nextStatus = approvalStatus ? String(approvalStatus).toUpperCase() : undefined;
    const requiredPerm =
      nextStatus === "APPROVED" || nextStatus === "REJECTED"
        ? "commercial:approve"
        : "commercial:write";

    const { tenantId, userId } = await requirePermission(requiredPerm);
    await assertTenantLicenseWritable(tenantId);

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.contract.findFirst({
        where: { id: contractId, deletedAt: null },
      });
      if (!existing) throw new Error("CONTRACT_NOT_FOUND");

      if (nextStatus && nextStatus !== existing.approvalStatus) {
        if (!isValidApprovalTransition(existing.approvalStatus, nextStatus)) {
          throw new Error("INVALID_TRANSITION");
        }
      }

      if (totalValue !== undefined && (!Number.isFinite(Number(totalValue)) || Number(totalValue) <= 0)) {
        throw new Error("INVALID_VALUE");
      }
      if (retentionPct !== undefined && (!Number.isFinite(Number(retentionPct)) || Number(retentionPct) < 0 || Number(retentionPct) > 100)) {
        throw new Error("INVALID_VALUE");
      }
      if (advancePct !== undefined && (!Number.isFinite(Number(advancePct)) || Number(advancePct) < 0 || Number(advancePct) > 100)) {
        throw new Error("INVALID_VALUE");
      }

      const targetStatus = nextStatus ?? existing.approvalStatus;
      const contract = await tx.contract.update({
        where: { id: existing.id },
        data: {
          contractNo: contractNo !== undefined ? String(contractNo).trim() : existing.contractNo,
          title: title !== undefined ? String(title).trim() : existing.title,
          contractValue: totalValue !== undefined ? Number(totalValue) : existing.contractValue,
          retentionPct: retentionPct !== undefined ? Number(retentionPct) / 100 : existing.retentionPct,
          advancePct: advancePct !== undefined ? Number(advancePct) / 100 : existing.advancePct,
          approvalStatus: targetStatus,
          version: existing.version + 1,
          updatedBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: nextStatus === "APPROVED" ? "APPROVE" : "UPDATE",
        entity: "Contract",
        entityId: contract.id,
        diffJson: { fromStatus: existing.approvalStatus, toStatus: targetStatus, title: contract.title },
      });

      return contract;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "CONTRACT_NOT_FOUND") {
      return NextResponse.json({ error: "العقد غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_TRANSITION") {
      return NextResponse.json(
        { error: "انتقال الحالة غير مسموح به لهذا العقد" },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message === "INVALID_VALUE") {
      return NextResponse.json({ error: "قيمة العقد أو نسب الاستقطاع غير صالحة" }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث العقد", "PATCH /api/subcontracts error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:approve");
    await assertTenantLicenseWritable(tenantId);
    const contractId = req.nextUrl.searchParams.get("contractId");
    if (!contractId) {
      return NextResponse.json({ error: "contractId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.contract.findFirst({
        where: { id: contractId, deletedAt: null },
        include: { ipcs: { where: { approvalStatus: "PAID" }, select: { id: true } } },
      });
      if (!existing) throw new Error("CONTRACT_NOT_FOUND");
      if (existing.ipcs.length > 0) {
        throw new Error("HAS_PAID_IPCS");
      }

      await tx.contract.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), updatedBy: userId },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Contract",
        entityId: existing.id,
        diffJson: { contractNo: existing.contractNo, title: existing.title },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "CONTRACT_NOT_FOUND") {
      return NextResponse.json({ error: "العقد غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "HAS_PAID_IPCS") {
      return NextResponse.json(
        { error: "لا يمكن حذف عقد يحتوي على مستخلصات مصروفة فعلياً" },
        { status: 422 }
      );
    }
    return handleApiError(error, "تعذر حذف العقد", "DELETE /api/subcontracts error");
  }
}
