import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateBoqLineAmounts, normalizeBoqUnit } from "@/lib/math/boq";
import { roundMoney, toDecimal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

interface ImportRowInput {
  itemNo: string;
  description: string;
  descriptionEn?: string;
  unit: string;
  qty: number;
  unitRate: number;
  costCode?: string;
  wbsCode?: string;
  locationZone?: string;
}

export async function POST(req: NextRequest) {
  try {
    const { projectId, rows, mode = "preview" } = await req.json();
    const { tenantId, userId } = await requirePermission(
      mode === "commit" ? "boq:write" : "boq:read"
    );
    await assertTenantLicenseWritable(tenantId);

    if (!projectId || !Array.isArray(rows)) {
      return NextResponse.json(
        { error: "projectId ومصفوفة rows مطلوبان" },
        { status: 400 }
      );
    }

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) throw new Error("PROJECT_NOT_FOUND");

      const [existingItems, wbsNodes] = await Promise.all([
        tx.boqItem.findMany({
          where: { projectId, deletedAt: null },
          select: { itemNo: true },
        }),
        tx.wbsNode.findMany({
          where: { projectId, deletedAt: null },
          select: { id: true, code: true },
        }),
      ]);

      const existingNos = new Set(existingItems.map((i) => i.itemNo.trim().toLowerCase()));
      const wbsMap = new Map(wbsNodes.map((w) => [w.code.trim().toLowerCase(), w.id]));
      const seenInFile = new Set<string>();

      const errors: Array<{ rowNumber: number; itemNo: string; message: string }> = [];
      const validRows: Array<
        ImportRowInput & { totalAmount: number; normalizedUnit: string; wbsId?: string }
      > = [];

      (rows as ImportRowInput[]).forEach((row, idx) => {
        const rowNumber = idx + 1;
        const itemNo = String(row.itemNo ?? "").trim();
        const description = String(row.description ?? "").trim();
        const unit = String(row.unit ?? "").trim();

        if (!itemNo) {
          errors.push({ rowNumber, itemNo: "", message: "كود البند مفقود" });
          return;
        }
        if (!description) {
          errors.push({ rowNumber, itemNo, message: "وصف البند مفقود" });
          return;
        }
        if (!unit) {
          errors.push({ rowNumber, itemNo, message: "وحدة القياس مفقودة" });
          return;
        }
        if (!Number.isFinite(Number(row.qty)) || Number(row.qty) < 0) {
          errors.push({ rowNumber, itemNo, message: "الكمية سالبة أو غير صالحة" });
          return;
        }
        if (!Number.isFinite(Number(row.unitRate)) || Number(row.unitRate) < 0) {
          errors.push({ rowNumber, itemNo, message: "سعر الوحدة سالب أو غير صالح" });
          return;
        }

        const key = itemNo.toLowerCase();
        if (seenInFile.has(key)) {
          errors.push({ rowNumber, itemNo, message: "كود البند مكرر داخل الملف" });
          return;
        }
        if (existingNos.has(key)) {
          errors.push({ rowNumber, itemNo, message: "كود البند موجود مسبقاً في المشروع" });
          return;
        }
        seenInFile.add(key);

        let wbsId: string | undefined;
        if (row.wbsCode) {
          const found = wbsMap.get(row.wbsCode.trim().toLowerCase());
          if (!found) {
            errors.push({
              rowNumber,
              itemNo,
              message: `كود WBS غير موجود: ${row.wbsCode}`,
            });
            return;
          }
          wbsId = found;
        }

        const calc = calculateBoqLineAmounts({
          qty: Number(row.qty),
          unitRate: Number(row.unitRate),
        });

        validRows.push({
          ...row,
          itemNo,
          description,
          unit,
          qty: Number(row.qty),
          unitRate: Number(row.unitRate),
          normalizedUnit: normalizeBoqUnit(unit),
          totalAmount: calc.effectiveTotal,
          wbsId,
        });
      });

      const totalDec = validRows.reduce(
        (s, r) => s.plus(toDecimal(r.totalAmount)),
        new Decimal(0)
      );
      const totalAmount = roundMoney(totalDec);
      const canCommit = errors.length === 0 && validRows.length > 0;

      if (mode === "commit") {
        if (!canCommit) {
          return {
            committed: false,
            canCommit: false,
            validCount: validRows.length,
            errorCount: errors.length,
            errors,
            totalAmount,
          };
        }

        for (const r of validRows) {
          await tx.boqItem.create({
            data: {
              tenantId,
              projectId,
              wbsId: r.wbsId,
              itemNo: r.itemNo,
              description: r.description,
              descriptionEn: r.descriptionEn,
              unit: r.unit,
              qty: r.qty,
              unitRate: r.unitRate,
              totalAmount: r.totalAmount,
              costCode: r.costCode || "CC-IMP-01",
              locationZone: r.locationZone,
              sourceType: "EXCEL_IMPORT",
              status: "DRAFT",
              createdBy: userId,
              updatedBy: userId,
            },
          });
        }

        await recordAuditLog(tx, {
          tenantId,
          userId: userId === "system" ? null : userId,
          action: "CREATE",
          entity: "BoqImportCommit",
          entityId: projectId,
          diffJson: { importedCount: validRows.length, totalAmount },
        });

        return {
          committed: true,
          importedCount: validRows.length,
          totalAmount,
        };
      }

      return {
        canCommit,
        totalRows: rows.length,
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
        previewRows: validRows,
        totalAmount,
      };
    });

    if (mode === "commit" && "committed" in result && !result.committed) {
      return NextResponse.json(
        { error: "يحتوي الاستيراد على أخطاء؛ لن يتم الحفظ الجزئي", ...result },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر معالجة الاستيراد", "POST /api/boq/import-preview error");
  }
}
