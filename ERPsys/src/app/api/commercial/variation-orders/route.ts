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
    const vos = await withTenant(tenantId, (tx) =>
      tx.variationOrder.findMany({
        include: {
          contract: {
            select: { contractNo: true, title: true },
          },
        },
      })
    );
    return NextResponse.json(vos);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب أوامر التغيير",
      "GET /api/commercial/variation-orders error"
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:write");
    await assertTenantLicenseWritable(tenantId);
    const { contractId, voNumber, description, amount } = await req.json();

    if (!contractId || !voNumber || !description || amount === undefined) {
      return NextResponse.json(
        { error: "العقد ورقم أمر التغيير والوصف والقيمة مطلوبة" },
        { status: 400 }
      );
    }

    if (!Number.isFinite(Number(amount))) {
      return NextResponse.json({ error: "قيمة أمر التغيير غير صالحة" }, { status: 400 });
    }

    const vo = await withTenant(tenantId, async (tx) => {
      const contract = await tx.contract.findFirst({
        where: { id: contractId, deletedAt: null },
      });
      if (!contract) {
        throw new Error("CONTRACT_NOT_FOUND");
      }

      // Always start in DRAFT; client cannot bypass approval workflow
      const created = await tx.variationOrder.create({
        data: {
          tenantId,
          contractId,
          voNumber: String(voNumber).trim(),
          description: String(description).trim(),
          amount: Number(amount),
          approvalStatus: "DRAFT",
          createdBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "VariationOrder",
        entityId: created.id,
        diffJson: {
          contractId,
          voNumber: created.voNumber,
          amount: Number(amount),
          approvalStatus: "DRAFT",
        },
      });

      return created;
    });

    return NextResponse.json(vo, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "CONTRACT_NOT_FOUND") {
      return NextResponse.json({ error: "العقد غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر إنشاء أمر التغيير",
      "POST /api/commercial/variation-orders error"
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { voId, voNumber, description, amount, approvalStatus } = await req.json();
    if (!voId) {
      return NextResponse.json(
        { error: "معرف أمر التغيير مطلوب" },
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
      const existing = await tx.variationOrder.findFirst({ where: { id: voId } });
      if (!existing) throw new Error("VO_NOT_FOUND");

      if (nextStatus && nextStatus !== existing.approvalStatus) {
        if (!isValidApprovalTransition(existing.approvalStatus, nextStatus)) {
          throw new Error("INVALID_TRANSITION");
        }
      }

      const editingFields =
        voNumber !== undefined || description !== undefined || amount !== undefined;
      if (editingFields && existing.approvalStatus === "APPROVED") {
        throw new Error("LOCKED_AFTER_APPROVAL");
      }
      if (amount !== undefined && !Number.isFinite(Number(amount))) {
        throw new Error("INVALID_AMOUNT");
      }

      const now = new Date();
      const targetStatus = nextStatus ?? existing.approvalStatus;
      const vo = await tx.variationOrder.update({
        where: { id: existing.id },
        data: {
          voNumber: voNumber !== undefined ? String(voNumber).trim() : existing.voNumber,
          description: description !== undefined ? String(description).trim() : existing.description,
          amount: amount !== undefined ? Number(amount) : existing.amount,
          approvalStatus: targetStatus,
          reviewedBy: targetStatus === "REVIEWED" && existing.approvalStatus !== "REVIEWED" ? userId : existing.reviewedBy,
          reviewedAt: targetStatus === "REVIEWED" && existing.approvalStatus !== "REVIEWED" ? now : existing.reviewedAt,
          approvedBy: targetStatus === "APPROVED" && existing.approvalStatus !== "APPROVED" ? userId : existing.approvedBy,
          approvedAt: targetStatus === "APPROVED" && existing.approvalStatus !== "APPROVED" ? now : existing.approvedAt,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: nextStatus === "APPROVED" ? "APPROVE" : "UPDATE",
        entity: "VariationOrder",
        entityId: vo.id,
        diffJson: {
          fromStatus: existing.approvalStatus,
          toStatus: targetStatus,
          voNumber: vo.voNumber,
          amount: Number(vo.amount),
        },
      });

      return vo;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "VO_NOT_FOUND") {
      return NextResponse.json({ error: "أمر التغيير غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "INVALID_TRANSITION") {
      return NextResponse.json(
        { error: "انتقال الحالة غير مسموح به لأمر التغيير" },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message === "LOCKED_AFTER_APPROVAL") {
      return NextResponse.json({ error: "لا يمكن تعديل أمر تغيير معتمد" }, { status: 422 });
    }
    if (error instanceof Error && error.message === "INVALID_AMOUNT") {
      return NextResponse.json({ error: "قيمة أمر التغيير غير صالحة" }, { status: 400 });
    }
    return handleApiError(
      error,
      "تعذر تحديث أمر التغيير",
      "PATCH /api/commercial/variation-orders error"
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("commercial:write");
    await assertTenantLicenseWritable(tenantId);
    const voId = req.nextUrl.searchParams.get("voId");
    if (!voId) {
      return NextResponse.json({ error: "voId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.variationOrder.findFirst({ where: { id: voId } });
      if (!existing) throw new Error("VO_NOT_FOUND");
      if (existing.approvalStatus === "APPROVED") {
        throw new Error("LOCKED_AFTER_APPROVAL");
      }

      await tx.variationOrder.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "VariationOrder",
        entityId: existing.id,
        diffJson: { voNumber: existing.voNumber, amount: Number(existing.amount) },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "VO_NOT_FOUND") {
      return NextResponse.json({ error: "أمر التغيير غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "LOCKED_AFTER_APPROVAL") {
      return NextResponse.json({ error: "لا يمكن حذف أمر تغيير معتمد" }, { status: 422 });
    }
    return handleApiError(
      error,
      "تعذر حذف أمر التغيير",
      "DELETE /api/commercial/variation-orders error"
    );
  }
}
