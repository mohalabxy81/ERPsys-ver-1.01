import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { toDecimal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("inventory:write");
    await assertTenantLicenseWritable(tenantId);
    const { poLineId, receivedQty } = await req.json();

    const qtyNum = Number(receivedQty);
    if (!poLineId || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      return NextResponse.json(
        { error: "معرف بند أمر الشراء والكمية المستلمة (> 0) مطلوبان" },
        { status: 400 }
      );
    }

    const result = await withTenant(tenantId, async (tx) => {
      // Lock the PO line row to prevent concurrent over-receipts
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "PoLine"
        WHERE id = ${poLineId}::uuid AND "tenantId" = ${tenantId}::uuid
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new Error("PO_LINE_NOT_FOUND");
      }

      const poLine = await tx.poLine.findFirst({
        where: { id: poLineId },
        include: { po: true, grns: true },
      });

      if (!poLine) {
        throw new Error("PO_LINE_NOT_FOUND");
      }

      if (poLine.po.approvalStatus === "DRAFT" || poLine.po.approvalStatus === "CANCELLED") {
        throw new Error("PO_NOT_RECEIVABLE");
      }

      const orderedQty = toDecimal(poLine.qty.toString());
      const alreadyReceived = poLine.grns.reduce(
        (sum, g) => sum.plus(toDecimal(g.receivedQty.toString())),
        new Decimal(0)
      );
      const remainingQty = orderedQty.minus(alreadyReceived);
      const incomingQty = toDecimal(qtyNum);

      if (incomingQty.gt(remainingQty)) {
        throw new Error(
          `OVER_RECEIPT:${remainingQty.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()}`
        );
      }

      const grn = await tx.goodsReceipt.create({
        data: {
          tenantId,
          poLineId,
          receivedQty: incomingQty.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
          receivedDate: new Date(),
          receivedBy: userId,
        },
      });

      await tx.stockMove.create({
        data: {
          tenantId,
          projectId: poLine.po.projectId,
          grnId: grn.id,
          costCode: poLine.costCode,
          moveType: "IN",
          qty: incomingQty.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
          moveDate: new Date(),
        },
      });

      // Recompute PO receipt status across all lines
      const allLines = await tx.poLine.findMany({
        where: { poId: poLine.poId },
        include: { grns: true },
      });

      const allReceived = allLines.every((l) => {
        const sumGrn = l.grns.reduce(
          (s, g) => s.plus(toDecimal(g.receivedQty.toString())),
          new Decimal(0)
        );
        return sumGrn.gte(toDecimal(l.qty.toString()));
      });

      await tx.purchaseOrder.update({
        where: { id: poLine.poId },
        data: { approvalStatus: allReceived ? "RECEIVED" : "PARTIAL" },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "GoodsReceipt",
        entityId: grn.id,
        diffJson: { poLineId, receivedQty: qtyNum },
      });

      return grn;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PO_LINE_NOT_FOUND") {
      return NextResponse.json({ error: "بند أمر الشراء غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "PO_NOT_RECEIVABLE") {
      return NextResponse.json(
        { error: "لا يمكن الاستلام على أمر شراء مسودة أو ملغى" },
        { status: 422 }
      );
    }
    if (error instanceof Error && error.message.startsWith("OVER_RECEIPT:")) {
      const rem = error.message.split(":")[1];
      return NextResponse.json(
        { error: `الكمية المستلمة تتجاوز المتبقي في أمر الشراء (المتبقي: ${rem})` },
        { status: 422 }
      );
    }
    return handleApiError(
      error,
      "تعذر تسجيل سند الاستلام",
      "POST /api/procurement/grn error"
    );
  }
}
