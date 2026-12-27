import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { assertNonNegativeStock } from "@/lib/math/procurement";
import { toDecimal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

const VALID_MOVE_TYPES = new Set(["IN", "OUT"]);

export async function GET() {
  try {
    const { tenantId } = await requirePermission("inventory:read");
    const moves = await withTenant(tenantId, (tx) =>
      tx.stockMove.findMany({
        orderBy: { moveDate: "desc" },
        take: 50,
      })
    );
    return NextResponse.json(moves);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب حركات المخزون",
      "GET /api/procurement/stock-moves error"
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("inventory:write");
    await assertTenantLicenseWritable(tenantId);
    const { projectId, costCode, moveType, qty } = await req.json();

    const normalizedMoveType = String(moveType ?? "").trim().toUpperCase();
    const qtyNum = Number(qty);

    if (
      !projectId ||
      !costCode ||
      !VALID_MOVE_TYPES.has(normalizedMoveType) ||
      !Number.isFinite(qtyNum) ||
      qtyNum <= 0
    ) {
      return NextResponse.json(
        { error: "المشروع وكود التكلفة ونوع الحركة (IN/OUT) والكمية (> 0) مطلوبة" },
        { status: 400 }
      );
    }

    const normalizedCostCode = String(costCode).trim();

    const move = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) {
        throw new Error("PROJECT_NOT_FOUND");
      }

      // Transaction-scoped advisory lock per (tenant, project, costCode) to serialize balance checks
      const lockKey = `${tenantId}:${projectId}:${normalizedCostCode}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      if (normalizedMoveType === "OUT") {
        const existing = await tx.stockMove.findMany({
          where: { projectId, costCode: normalizedCostCode },
        });
        const currentBalance = existing.reduce((sum, m) => {
          const q = toDecimal(m.qty.toString());
          return m.moveType === "IN" ? sum.plus(q) : sum.minus(q);
        }, new Decimal(0));

        assertNonNegativeStock(currentBalance.toString(), qtyNum);
      }

      const created = await tx.stockMove.create({
        data: {
          tenantId,
          projectId,
          costCode: normalizedCostCode,
          moveType: normalizedMoveType,
          qty: toDecimal(qtyNum).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
          moveDate: new Date(),
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "StockMove",
        entityId: created.id,
        diffJson: {
          projectId,
          costCode: normalizedCostCode,
          moveType: normalizedMoveType,
          qty: qtyNum,
        },
      });

      return created;
    });

    return NextResponse.json(move, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "NEGATIVE_STOCK") {
      return NextResponse.json(
        { error: "رفض العملية: الرصيد المتاح في المخزون لا يكفي (منع الرصيد السالب)" },
        { status: 422 }
      );
    }
    return handleApiError(
      error,
      "تعذر تسجيل حركة المخزون",
      "POST /api/procurement/stock-moves error"
    );
  }
}
