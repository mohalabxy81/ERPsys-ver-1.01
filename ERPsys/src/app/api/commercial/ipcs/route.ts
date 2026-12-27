import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import {
  calculateIpcFinancials,
  isValidApprovalTransition,
} from "@/lib/math/commercial";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("commercial:read");
    const ipcs = await withTenant(tenantId, (tx) =>
      tx.ipc.findMany({
        orderBy: { periodTo: "desc" },
        include: {
          contract: {
            include: {
              project: { select: { code: true, name: true } },
              party: { select: { name: true, taxNumber: true } },
            },
          },
        },
      })
    );
    return NextResponse.json(ipcs);
  } catch (error) {
    return handleApiError(error, "تعذر جلب المستخلصات", "GET /api/commercial/ipcs error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      contractId,
      ipcNo,
      periodFrom,
      periodTo,
      grossAmount,
      ldAmount,
      otherDeductions,
    } = await req.json();

    if (!contractId || !ipcNo || !periodFrom || !periodTo || grossAmount === undefined) {
      return NextResponse.json(
        { error: "العقد ورقم المستخلص والفترة وقيمة الأعمال المنجزة مطلوبة" },
        { status: 400 }
      );
    }

    const fromDate = new Date(periodFrom);
    const toDate = new Date(periodTo);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || fromDate > toDate) {
      return NextResponse.json({ error: "فترة المستخلص غير صالحة" }, { status: 400 });
    }

    if (
      Number(grossAmount) <= 0 ||
      Number(ldAmount ?? 0) < 0 ||
      Number(otherDeductions ?? 0) < 0
    ) {
      return NextResponse.json(
        { error: "قيمة الأعمال المنجزة يجب أن تكون أكبر من صفر والخصومات غير سالبة" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const [contract, tenant] = await Promise.all([
        tx.contract.findFirst({
          where: { id: contractId, deletedAt: null },
        }),
        tx.tenant.findUnique({
          where: { id: tenantId },
          select: { vatRate: true },
        }),
      ]);

      if (!contract) {
        throw new Error("CONTRACT_NOT_FOUND");
      }
      if (contract.approvalStatus !== "APPROVED") {
        throw new Error("CONTRACT_NOT_APPROVED");
      }

      const calc = calculateIpcFinancials({
        grossAmount,
        advancePct: Number(contract.advancePct),
        retentionPct: Number(contract.retentionPct),
        ldAmount: ldAmount ?? 0,
        otherDeductions: otherDeductions ?? 0,
        vatRate: Number(tenant?.vatRate ?? 0.15),
      });

      const ipc = await tx.ipc.create({
        data: {
          tenantId,
          contractId,
          ipcNo: String(ipcNo).trim(),
          periodFrom: fromDate,
          periodTo: toDate,
          grossAmount: calc.grossAmount,
          advanceRecovery: calc.advanceRecovery,
          retentionAmount: calc.retentionAmount,
          ldAmount: calc.ldAmount,
          otherDeductions: calc.otherDeductions,
          vatAmount: calc.vatAmount,
          netAmount: calc.netAmount,
          approvalStatus: "SUBMITTED",
          createdBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "Ipc",
        entityId: ipc.id,
        diffJson: {
          ipcNo: ipc.ipcNo,
          approvalStatus: "SUBMITTED",
          netAmount: calc.netAmount,
          vatAmount: calc.vatAmount,
        },
      });

      return ipc;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "CONTRACT_NOT_FOUND") {
      return NextResponse.json({ error: "العقد غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "CONTRACT_NOT_APPROVED") {
      return NextResponse.json(
        { error: "لا يمكن إصدار مستخلص لعقد غير معتمد" },
        { status: 422 }
      );
    }
    return handleApiError(error, "تعذر إصدار المستخلص", "POST /api/commercial/ipcs error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const {
      ipcId,
      ipcNo,
      periodFrom,
      periodTo,
      grossAmount,
      ldAmount,
      otherDeductions,
      approvalStatus,
    } = await req.json();
    if (!ipcId) {
      return NextResponse.json(
        { error: "معرف المستخلص مطلوب" },
        { status: 400 }
      );
    }

    const nextStatus = approvalStatus ? String(approvalStatus).toUpperCase() : undefined;
    const requiredPerm =
      nextStatus === "PAID"
        ? "finance:write"
        : nextStatus === "APPROVED" || nextStatus === "REJECTED"
          ? "commercial:approve"
          : "commercial:write";

    const { tenantId, userId } = await requirePermission(requiredPerm);
    await assertTenantLicenseWritable(tenantId);

    const updated = await withTenant(tenantId, async (tx) => {
      const [existing, tenant] = await Promise.all([
        tx.ipc.findFirst({
          where: { id: ipcId },
          include: { contract: true },
        }),
        tx.tenant.findUnique({
          where: { id: tenantId },
          select: { vatRate: true },
        }),
      ]);
      if (!existing) throw new Error("IPC_NOT_FOUND");

      if (nextStatus && nextStatus !== existing.approvalStatus) {
        if (!isValidApprovalTransition(existing.approvalStatus, nextStatus)) {
          throw new Error("INVALID_TRANSITION");
        }
      }

      const editingAmounts =
        ipcNo !== undefined ||
        periodFrom !== undefined ||
        periodTo !== undefined ||
        grossAmount !== undefined ||
        ldAmount !== undefined ||
        otherDeductions !== undefined;

      if (
        editingAmounts &&
        (existing.approvalStatus === "APPROVED" || existing.approvalStatus === "PAID")
      ) {
        throw new Error("LOCKED_AFTER_APPROVAL");
      }

      const nextFrom = periodFrom !== undefined ? new Date(periodFrom) : existing.periodFrom;
      const nextTo = periodTo !== undefined ? new Date(periodTo) : existing.periodTo;
      if (Number.isNaN(nextFrom.getTime()) || Number.isNaN(nextTo.getTime()) || nextFrom > nextTo) {
        throw new Error("INVALID_PERIOD");
      }

      const nextGross = grossAmount !== undefined ? Number(grossAmount) : Number(existing.grossAmount);
      const nextLd = ldAmount !== undefined ? Number(ldAmount) : Number(existing.ldAmount);
      const nextOther =
        otherDeductions !== undefined ? Number(otherDeductions) : Number(existing.otherDeductions);

      if (
        !Number.isFinite(nextGross) ||
        nextGross <= 0 ||
        !Number.isFinite(nextLd) ||
        nextLd < 0 ||
        !Number.isFinite(nextOther) ||
        nextOther < 0
      ) {
        throw new Error("INVALID_AMOUNTS");
      }

      const calc = editingAmounts
        ? calculateIpcFinancials({
            grossAmount: nextGross,
            advancePct: Number(existing.contract.advancePct),
            retentionPct: Number(existing.contract.retentionPct),
            ldAmount: nextLd,
            otherDeductions: nextOther,
            vatRate: Number(tenant?.vatRate ?? 0.15),
          })
        : null;

      const now = new Date();
      const targetStatus = nextStatus ?? existing.approvalStatus;
      const ipc = await tx.ipc.update({
        where: { id: existing.id },
        data: {
          ipcNo: ipcNo !== undefined ? String(ipcNo).trim() : existing.ipcNo,
          periodFrom: nextFrom,
          periodTo: nextTo,
          grossAmount: calc ? calc.grossAmount : existing.grossAmount,
          advanceRecovery: calc ? calc.advanceRecovery : existing.advanceRecovery,
          retentionAmount: calc ? calc.retentionAmount : existing.retentionAmount,
          ldAmount: calc ? calc.ldAmount : existing.ldAmount,
          otherDeductions: calc ? calc.otherDeductions : existing.otherDeductions,
          vatAmount: calc ? calc.vatAmount : existing.vatAmount,
          netAmount: calc ? calc.netAmount : existing.netAmount,
          approvalStatus: targetStatus,
          version: existing.version + 1,
          reviewedBy: targetStatus === "REVIEWED" && existing.approvalStatus !== "REVIEWED" ? userId : existing.reviewedBy,
          reviewedAt: targetStatus === "REVIEWED" && existing.approvalStatus !== "REVIEWED" ? now : existing.reviewedAt,
          approvedBy: targetStatus === "APPROVED" && existing.approvalStatus !== "APPROVED" ? userId : existing.approvedBy,
          approvedAt: targetStatus === "APPROVED" && existing.approvalStatus !== "APPROVED" ? now : existing.approvedAt,
        },
      });

      // Post accrued cost and planned cashflow ONLY upon approval
      if (nextStatus === "APPROVED" && existing.approvalStatus !== "APPROVED") {
        await tx.costLedger.create({
          data: {
            tenantId,
            projectId: existing.contract.projectId,
            costCode: "CC-SUB-01",
            sourceType: "IPC",
            sourceId: ipc.id,
            entryType: "ACTUAL",
            amount: ipc.netAmount,
            entryDate: ipc.periodTo,
          },
        });

        await tx.cashflow.create({
          data: {
            tenantId,
            projectId: existing.contract.projectId,
            flowDate: ipc.periodTo,
            direction: "OUT",
            plannedAmount: ipc.netAmount,
            actualAmount: 0,
            category: "SUBCONTRACT_IPC",
          },
        });
      }

      // Record actual cash outflow ONLY when paid
      if (nextStatus === "PAID" && existing.approvalStatus !== "PAID") {
        await tx.cashflow.create({
          data: {
            tenantId,
            projectId: existing.contract.projectId,
            flowDate: now,
            direction: "OUT",
            plannedAmount: 0,
            actualAmount: ipc.netAmount,
            category: "SUBCONTRACT_IPC_PAYMENT",
          },
        });
      }

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: nextStatus === "APPROVED" ? "APPROVE" : "UPDATE",
        entity: "Ipc",
        entityId: ipc.id,
        diffJson: {
          fromStatus: existing.approvalStatus,
          toStatus: targetStatus,
          ipcNo: ipc.ipcNo,
          netAmount: Number(ipc.netAmount),
        },
      });

      return ipc;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "IPC_NOT_FOUND") {
      return NextResponse.json({ error: "المستخلص غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_TRANSITION") {
      return NextResponse.json(
        { error: "انتقال الحالة غير مسموح به لهذا المستخلص" },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message === "LOCKED_AFTER_APPROVAL") {
      return NextResponse.json(
        { error: "لا يمكن تعديل مبالغ مستخلص معتمد أو مصروف" },
        { status: 422 }
      );
    }
    if (error instanceof Error && (error.message === "INVALID_PERIOD" || error.message === "INVALID_AMOUNTS")) {
      return NextResponse.json({ error: "فترة أو مبالغ المستخلص غير صالحة" }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث حالة المستخلص", "PATCH /api/commercial/ipcs error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:approve");
    await assertTenantLicenseWritable(tenantId);
    const ipcId = req.nextUrl.searchParams.get("ipcId");
    if (!ipcId) {
      return NextResponse.json({ error: "ipcId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.ipc.findFirst({ where: { id: ipcId } });
      if (!existing) throw new Error("IPC_NOT_FOUND");
      if (existing.approvalStatus === "PAID") {
        throw new Error("CANNOT_DELETE_PAID");
      }

      // Reverse any posted cost ledger entries tied to this IPC
      await tx.costLedger.deleteMany({
        where: { sourceType: "IPC", sourceId: existing.id },
      });
      await tx.ipcLine.deleteMany({ where: { ipcId: existing.id } });
      await tx.ipc.delete({ where: { id: existing.id } });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "Ipc",
        entityId: existing.id,
        diffJson: { ipcNo: existing.ipcNo, status: existing.approvalStatus, netAmount: Number(existing.netAmount) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "IPC_NOT_FOUND") {
      return NextResponse.json({ error: "المستخلص غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "CANNOT_DELETE_PAID") {
      return NextResponse.json({ error: "لا يمكن حذف مستخلص تم صرفه فعلياً" }, { status: 422 });
    }
    return handleApiError(error, "تعذر حذف المستخلص", "DELETE /api/commercial/ipcs error");
  }
}
