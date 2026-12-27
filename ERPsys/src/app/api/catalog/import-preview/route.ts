import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

interface OfferImportRow {
  supplierCode: string;
  brandCode: string;
  manufacturerSku: string;
  unitPrice: number;
  saleUnit: string;
  packContentQty: number;
  validFrom: string;
  validTo: string;
  discountPct?: number;
  taxRatePct?: number;
  deliveryFee?: number;
}

export async function POST(req: NextRequest) {
  try {
    const { rows, mode = "preview" } = await req.json();
    const { tenantId, userId } = await requirePermission(
      mode === "commit" ? "procurement:write" : "procurement:read"
    );
    await assertTenantLicenseWritable(tenantId);

    if (!Array.isArray(rows)) {
      return NextResponse.json({ error: "مصفوفة rows مطلوبة" }, { status: 400 });
    }

    const result = await withTenant(tenantId, async (tx) => {
      const [parties, products] = await Promise.all([
        tx.party.findMany({ where: { deletedAt: null }, select: { id: true, code: true, name: true } }),
        tx.commercialProduct.findMany({
          include: { brand: { select: { code: true } } },
        }),
      ]);

      const partyByCode = new Map(
        parties.filter((p) => p.code).map((p) => [p.code!.trim().toLowerCase(), p])
      );
      const productByKey = new Map(
        products.map((p) => [
          `${p.brand.code.trim().toLowerCase()}::${p.manufacturerSku.trim().toLowerCase()}`,
          p,
        ])
      );

      const errors: Array<{ rowNumber: number; ref: string; message: string }> = [];
      const validRows: Array<{
        row: OfferImportRow;
        partyId: string;
        productId: string;
        specId: string;
      }> = [];

      const seen = new Set<string>();

      (rows as OfferImportRow[]).forEach((row, idx) => {
        const rowNumber = idx + 1;
        const supCode = String(row.supplierCode ?? "").trim().toLowerCase();
        const brandCode = String(row.brandCode ?? "").trim().toLowerCase();
        const sku = String(row.manufacturerSku ?? "").trim().toLowerCase();
        const ref = `${row.supplierCode || "?"}/${row.manufacturerSku || "?"}`;

        const party = partyByCode.get(supCode);
        if (!party) {
          errors.push({ rowNumber, ref, message: `كود المورد غير موجود: ${row.supplierCode}` });
          return;
        }

        const product = productByKey.get(`${brandCode}::${sku}`);
        if (!product) {
          errors.push({
            rowNumber,
            ref,
            message: `المنتج غير موجود (${row.brandCode} / ${row.manufacturerSku})`,
          });
          return;
        }

        if (!Number.isFinite(Number(row.unitPrice)) || Number(row.unitPrice) < 0) {
          errors.push({ rowNumber, ref, message: "السعر غير صالح" });
          return;
        }

        if (!Number.isFinite(Number(row.packContentQty)) || Number(row.packContentQty) <= 0) {
          errors.push({ rowNumber, ref, message: "محتوى العبوة يجب أن يكون أكبر من صفر" });
          return;
        }

        const fromDate = new Date(row.validFrom);
        const toDate = new Date(row.validTo);
        if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || toDate < fromDate) {
          errors.push({ rowNumber, ref, message: "تواريخ صلاحية العرض غير صالحة" });
          return;
        }

        const dupKey = `${supCode}::${brandCode}::${sku}`;
        if (seen.has(dupKey)) {
          errors.push({ rowNumber, ref, message: "صف مكرر لنفس المورد والمنتج" });
          return;
        }
        seen.add(dupKey);

        validRows.push({
          row,
          partyId: party.id,
          productId: product.id,
          specId: product.specId,
        });
      });

      const canCommit = errors.length === 0 && validRows.length > 0;

      if (mode === "commit") {
        if (!canCommit) {
          return { committed: false, canCommit: false, validCount: validRows.length, errorCount: errors.length, errors };
        }

        for (const v of validRows) {
          await tx.supplierOffer.create({
            data: {
              tenantId,
              partyId: v.partyId,
              productId: v.productId,
              specId: v.specId,
              unitPrice: Number(v.row.unitPrice),
              saleUnit: String(v.row.saleUnit).trim(),
              packContentQty: Number(v.row.packContentQty),
              discountPct: Number(v.row.discountPct ?? 0),
              taxRatePct: Number(v.row.taxRatePct ?? 0.15),
              deliveryFee: Number(v.row.deliveryFee ?? 0),
              validFrom: new Date(v.row.validFrom),
              validTo: new Date(v.row.validTo),
              isSpecCompliant: true,
              isApproved: false,
              createdBy: userId,
              updatedBy: userId,
            },
          });
        }

        await recordAuditLog(tx, {
          tenantId,
          userId: userId === "system" ? null : userId,
          action: "CREATE",
          entity: "OfferImportCommit",
          entityId: tenantId,
          diffJson: { importedCount: validRows.length },
        });

        return { committed: true, importedCount: validRows.length };
      }

      return {
        canCommit,
        totalRows: rows.length,
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
      };
    });

    if (mode === "commit" && "committed" in result && !result.committed) {
      return NextResponse.json(
        { error: "فشل الاستيراد لوجود أخطاء؛ لن يتم الحفظ الجزئي", ...result },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "تعذر معالجة استيراد العروض", "POST /api/catalog/import-preview error");
  }
}
