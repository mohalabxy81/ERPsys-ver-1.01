import { execFileSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { withTenant } from "../src/lib/prisma";
import { recordAuditLog } from "../src/lib/audit";

const prisma = new PrismaClient();

interface ExtractedData {
  taxonomy: Array<{ l1Code: string; l1Name: string; l2Code: string; l2Name: string; notes: string }>;
  suppliers: Array<{
    code: string;
    name: string;
    tradeName: string;
    category: string;
    subCategory: string;
    city: string;
    region: string;
    contactPerson: string;
  }>;
  supplierItems: Array<{
    recordId: string;
    supplierCode: string;
    itemCode: string;
    itemName: string;
    category: string;
    subCategory: string;
    brand: string;
    model: string;
    unit: string;
    unitPrice: number;
  }>;
  contractors: Array<{
    code: string;
    name: string;
    tradeName: string;
    specialty: string;
    laborCount: number;
    techCount: number;
    supervisorCount: number;
  }>;
  contractorRates: Array<{
    rateCode: string;
    contractorCode: string;
    contractorName: string;
    specialty: string;
    activityDescription: string;
    unit: string;
    unitRate: number;
    dailyProductionRate: string;
  }>;
}

async function main() {
  const sourceDir = process.env.EXCEL_SOURCE_DIR || "D:\\ERP sys";
  const scriptPath = path.resolve(process.cwd(), "prisma", "extract_master_excel.py");

  const rawJson = execFileSync("python", [scriptPath, sourceDir], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });

  const data: ExtractedData = JSON.parse(rawJson);

  const tenant = await prisma.tenant.findUnique({ where: { slug: "mimar-default" } });
  if (!tenant) {
    throw new Error("Default tenant `mimar-default` not found. Run `npm run db:seed` first.");
  }

  const stats = {
    categories: 0,
    suppliers: 0,
    contractors: 0,
    brands: 0,
    specs: 0,
    products: 0,
    offers: 0,
    workRates: 0,
  };

  await withTenant(tenant.id, async (tx) => {
    // 1. Hierarchical Taxonomy
    const l1Map = new Map<string, string>();
    const l2Map = new Map<string, string>();

    for (const row of data.taxonomy) {
      if (!l1Map.has(row.l1Code)) {
        const cat1 = await tx.materialCategory.upsert({
          where: { tenantId_code: { tenantId: tenant.id, code: row.l1Code } },
          update: { name: row.l1Name },
          create: {
            tenantId: tenant.id,
            code: row.l1Code,
            name: row.l1Name,
            level: 1,
          },
        });
        l1Map.set(row.l1Code, cat1.id);
        stats.categories++;
      }

      if (row.l2Code && !l2Map.has(row.l2Code)) {
        const cat2 = await tx.materialCategory.upsert({
          where: { tenantId_code: { tenantId: tenant.id, code: row.l2Code } },
          update: { name: row.l2Name },
          create: {
            tenantId: tenant.id,
            parentId: l1Map.get(row.l1Code) ?? null,
            code: row.l2Code,
            name: row.l2Name,
            level: 2,
          },
        });
        l2Map.set(row.l2Code, cat2.id);
        stats.categories++;
      }
    }

    const fallbackCatId = Array.from(l1Map.values())[0];

    // 2. Suppliers
    const partyByCode = new Map<string, string>();
    for (const sup of data.suppliers) {
      const existing = await tx.party.findFirst({
        where: { code: sup.code, deletedAt: null },
      });
      if (existing) {
        await tx.party.update({
          where: { id: existing.id },
          data: {
            tradeName: sup.tradeName || existing.tradeName,
            specialty: sup.subCategory || sup.category || existing.specialty,
            city: sup.city || existing.city,
            region: sup.region || existing.region,
            contactPerson: sup.contactPerson || existing.contactPerson,
          },
        });
        partyByCode.set(sup.code, existing.id);
      } else {
        const created = await tx.party.create({
          data: {
            tenantId: tenant.id,
            code: sup.code,
            type: "MATERIAL_SUPPLIER",
            name: sup.name,
            tradeName: sup.tradeName || null,
            specialty: sup.subCategory || sup.category || null,
            city: sup.city || null,
            region: sup.region || null,
            contactPerson: sup.contactPerson || null,
            createdBy: "master-importer",
            updatedBy: "master-importer",
          },
        });
        partyByCode.set(sup.code, created.id);
        stats.suppliers++;
      }
    }

    // 3. Contractors
    for (const con of data.contractors) {
      const existing = await tx.party.findFirst({
        where: { code: con.code, deletedAt: null },
      });
      if (existing) {
        await tx.party.update({
          where: { id: existing.id },
          data: {
            tradeName: con.tradeName || existing.tradeName,
            specialty: con.specialty || existing.specialty,
            laborCount: con.laborCount,
            techCount: con.techCount,
            supervisorCount: con.supervisorCount,
          },
        });
        partyByCode.set(con.code, existing.id);
      } else {
        const created = await tx.party.create({
          data: {
            tenantId: tenant.id,
            code: con.code,
            type: "SUBCONTRACTOR",
            name: con.name,
            tradeName: con.tradeName || null,
            specialty: con.specialty || null,
            laborCount: con.laborCount,
            techCount: con.techCount,
            supervisorCount: con.supervisorCount,
            createdBy: "master-importer",
            updatedBy: "master-importer",
          },
        });
        partyByCode.set(con.code, created.id);
        stats.contractors++;
      }
    }

    // 4. Brands, Specs, Products, Offers from 02_Supplier_Items
    const now = new Date();
    const validTo = new Date(now.getTime() + 90 * 86400000);

    for (const item of data.supplierItems) {
      const partyId = partyByCode.get(item.supplierCode);
      if (!partyId || !fallbackCatId) continue;

      const brandCode = `BRD-${item.brand.slice(0, 12).replace(/\s+/g, "-")}`;
      const brand = await tx.brand.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code: brandCode } },
        update: {},
        create: {
          tenantId: tenant.id,
          code: brandCode,
          name: item.brand,
          manufacturer: item.brand,
        },
      });
      stats.brands++;

      const spec = await tx.materialSpec.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code: item.itemCode } },
        update: {},
        create: {
          tenantId: tenant.id,
          categoryId: fallbackCatId,
          code: item.itemCode,
          name: item.itemName,
          baseUnit: item.unit,
        },
      });
      stats.specs++;

      const sku = `${item.itemCode}-${brandCode}`;
      const product = await tx.commercialProduct.upsert({
        where: {
          tenantId_brandId_manufacturerSku: {
            tenantId: tenant.id,
            brandId: brand.id,
            manufacturerSku: sku,
          },
        },
        update: {},
        create: {
          tenantId: tenant.id,
          specId: spec.id,
          brandId: brand.id,
          manufacturerSku: sku,
          name: `${item.itemName} (${item.brand})`,
          baseUnit: item.unit,
          packUnit: item.unit,
          packContentQty: 1,
        },
      });
      stats.products++;

      if (item.unitPrice > 0) {
        const existingOffer = await tx.supplierOffer.findFirst({
          where: { partyId, productId: product.id, supplierSku: item.recordId },
        });
        if (!existingOffer) {
          await tx.supplierOffer.create({
            data: {
              tenantId: tenant.id,
              partyId,
              productId: product.id,
              specId: spec.id,
              supplierSku: item.recordId,
              unitPrice: item.unitPrice,
              saleUnit: item.unit,
              packContentQty: 1,
              taxRatePct: 0.15,
              validFrom: now,
              validTo,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "master-importer",
              updatedBy: "master-importer",
            },
          });
          stats.offers++;
        }
      }
    }

    // 5. Contractor Work Rates from 02_Contractor_Rates
    for (const rate of data.contractorRates) {
      const partyId = partyByCode.get(rate.contractorCode);
      if (!partyId) continue;

      await tx.contractorWorkRate.upsert({
        where: { tenantId_rateCode: { tenantId: tenant.id, rateCode: rate.rateCode } },
        update: {
          unitRate: rate.unitRate,
          dailyProductionRate: rate.dailyProductionRate || null,
        },
        create: {
          tenantId: tenant.id,
          partyId,
          rateCode: rate.rateCode,
          specialty: rate.specialty,
          activityDescription: rate.activityDescription,
          unit: rate.unit,
          unitRate: rate.unitRate,
          dailyProductionRate: rate.dailyProductionRate || null,
          isApproved: true,
        },
      });
      stats.workRates++;
    }

    await recordAuditLog(tx, {
      tenantId: tenant.id,
      action: "CREATE",
      entity: "MasterExcelImport",
      entityId: tenant.id,
      diffJson: stats,
    });
  });

  console.log("Master Excel Import Summary:", JSON.stringify(stats, null, 2));
}

main()
  .catch((err) => {
    console.error("Import error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
