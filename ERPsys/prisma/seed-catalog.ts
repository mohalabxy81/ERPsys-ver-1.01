import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const tenant = await prisma.tenant.findUnique({ where: { slug: "mimar-default" } });
  if (!tenant) {
    throw new Error("Run `npm run db:seed` first.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenant.id}, true)`;

    // 1. Hierarchical Categories (Idempotent Upsert)
    const catStructural = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-STR" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-STR", name: "الأعمال الإنشائية والهيكل", nameEn: "Structural & Civil", level: 1 },
    });
    const catSteel = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-STR-STL" } },
      update: {},
      create: { tenantId: tenant.id, parentId: catStructural.id, code: "CAT-STR-STL", name: "حديد التسليح والصلب", nameEn: "Rebar & Steel", gs1GpcCode: "10003101", level: 2 },
    });
    const catAgg = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-CIV-AGG" } },
      update: {},
      create: { tenantId: tenant.id, parentId: catStructural.id, code: "CAT-CIV-AGG", name: "الأسمنت والخرسانة والرمل والبلوك", nameEn: "Cement, Concrete & Masonry", gs1GpcCode: "10003102", level: 2 },
    });

    const catFinish = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-FIN" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-FIN", name: "أعمال التشطيب", nameEn: "Finishes", level: 1 },
    });
    const catPaint = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-FIN-PNT" } },
      update: {},
      create: { tenantId: tenant.id, parentId: catFinish.id, code: "CAT-FIN-PNT", name: "الدهانات والمعاجين", nameEn: "Paints & Coatings", gs1GpcCode: "10002450", level: 2 },
    });
    const catTiles = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-FIN-TIL" } },
      update: {},
      create: { tenantId: tenant.id, parentId: catFinish.id, code: "CAT-FIN-TIL", name: "السيراميك والرخام والغراء", nameEn: "Ceramics, Marble & Adhesives", gs1GpcCode: "10002460", level: 2 },
    });
    const catGypsum = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-FIN-GYP" } },
      update: {},
      create: { tenantId: tenant.id, parentId: catFinish.id, code: "CAT-FIN-GYP", name: "الجبس والأسقف المستعارة", nameEn: "Gypsum & Ceilings", level: 2 },
    });

    const catPlm = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-PLM" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-PLM", name: "السباكة والتغذية والصرف", nameEn: "Plumbing & Sanitary", level: 1 },
    });
    const catElc = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-ELC" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-ELC", name: "الكهرباء والإنارة والكابلات", nameEn: "Electrical & Lighting", level: 1 },
    });
    const catHvac = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-HVAC" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-HVAC", name: "التكييف والتهوية", nameEn: "HVAC", level: 1 },
    });
    const catIns = await tx.materialCategory.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "CAT-INS" } },
      update: {},
      create: { tenantId: tenant.id, code: "CAT-INS", name: "العزل المائي والحراري", nameEn: "Waterproofing & Insulation", level: 1 },
    });

    // 2. Brands
    const upsertBrand = (code: string, name: string, nameEn: string, manufacturer: string, country: string) =>
      tx.brand.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code } },
        update: {},
        create: { tenantId: tenant.id, code, name, nameEn, manufacturer, country },
      });

    const brandJotun = await upsertBrand("JOTUN", "جوتن", "Jotun", "Jotun Paints", "SA");
    const brandJazeera = await upsertBrand("JAZEERA", "دهانات الجزيرة", "Al-Jazeera Paints", "Al-Jazeera Factory", "SA");
    const brandRak = await upsertBrand("RAK", "سيراميك رأس الخيمة", "RAK Ceramics", "RAK Ceramics", "AE");
    const brandSabic = await upsertBrand("SABIC", "حديد سابك", "SABIC Hadeed", "SABIC", "SA");
    const brandYamama = await upsertBrand("YAMAMA", "أسمنت اليمامة", "Yamama Cement", "Yamama Cement Co.", "SA");
    const brandRiyadhCables = await upsertBrand("RIYADH-CAB", "كابلات الرياض", "Riyadh Cables", "Riyadh Cables Group", "SA");
    const brandSchneider = await upsertBrand("SCHNEIDER", "شنايدر إلكتريك", "Schneider Electric", "Schneider", "FR");
    const brandAlMunif = await upsertBrand("ALMUNIF", "أنابيب المنيف", "Al-Munif Pipes", "Al-Munif", "SA");
    const brandSika = await upsertBrand("SIKA", "سيكا", "Sika", "Sika Saudi", "SA");
    const brandKnauf = await upsertBrand("KNAUF", "كنوف", "Knauf", "Knauf", "DE");
    const brandCarrier = await upsertBrand("CARRIER", "كارير", "Carrier", "Carrier HVAC", "US");

    // 3. Material Specs
    const upsertSpec = (categoryId: string, code: string, name: string, nameEn: string, baseUnit: string) =>
      tx.materialSpec.upsert({
        where: { tenantId_code: { tenantId: tenant.id, code } },
        update: {},
        create: { tenantId: tenant.id, categoryId, code, name, nameEn, baseUnit },
      });

    // Structural & Civil Specs
    const specRebar16 = await upsertSpec(catSteel.id, "SPEC-STL-16", "حديد تسليح مشرشر قطر 16 مم (SASO)", "Deformed Rebar 16mm", "طن");
    const specRebar12 = await upsertSpec(catSteel.id, "SPEC-STL-12", "حديد تسليح مشرشر قطر 12 مم (SASO)", "Deformed Rebar 12mm", "طن");
    const specRebar8 = await upsertSpec(catSteel.id, "SPEC-STL-08", "حديد كانات أملس/مشرشر قطر 8 مم", "Stirrups Rebar 8mm", "طن");
    const specCement = await upsertSpec(catAgg.id, "SPEC-CEM-OPC", "أسمنت بورتلاندي عادي/مقاوم 50 كجم", "Portland Cement", "كيس");
    const specConcrete = await upsertSpec(catAgg.id, "SPEC-CON-C35", "خرسانة جاهزة إجهاد C35 مقاوم", "Ready-Mix Concrete C35", "م3");
    const specBlock = await upsertSpec(catAgg.id, "SPEC-BLK-20", "بلوك أسمنتي مفرغ معزول 20×20×40 سم", "Insulated Concrete Block 20cm", "حبة");
    const specSand = await upsertSpec(catAgg.id, "SPEC-AGG-SND", "رمل أبيض مغسول لأعمال البناء واللياسة", "Washed Building Sand", "م3");

    // Finishes Specs
    const specPutty = await upsertSpec(catPaint.id, "SPEC-PNT-PUTTY", "معجون داخلي قابل للدهان", "Interior Putty", "كجم");
    const specPrimer = await upsertSpec(catPaint.id, "SPEC-PNT-PRIMER", "برايمر أساس مائي داخلي", "Water-Based Primer", "لتر");
    const specPaint = await upsertSpec(catPaint.id, "SPEC-PNT-TOP", "دهان بلاستيك داخلي مطفي", "Interior Matte Emulsion", "لتر");
    const specPorcelain = await upsertSpec(catTiles.id, "SPEC-TIL-PRC60", "بورسلين أرضيات مقاس 60×60 سم", "Porcelain Floor Tile 60x60", "م2");
    const specTileGlue = await upsertSpec(catTiles.id, "SPEC-TIL-GLUE", "غراء بلاط أسمنتي مرن C2TE", "Flexible Tile Adhesive", "كيس");
    const specGypsum = await upsertSpec(catGypsum.id, "SPEC-GYP-12", "ألواح جبس بورد 12.5 مم (1.2×2.4 م)", "Gypsum Board 12.5mm", "لوح");

    // Plumbing Specs
    const specPpr25 = await upsertSpec(catPlm.id, "SPEC-PLM-PPR25", "مواسير تغذية مياه PPR قطر 25 مم PN20", "PPR Pipe 25mm PN20", "متر");
    const specPvc110 = await upsertSpec(catPlm.id, "SPEC-PLM-PVC110", "مواسير صرف صحي UPVC قطر 110 مم (4 بوصة)", "UPVC Drainage Pipe 110mm", "متر");

    // Electrical Specs
    const specCable16 = await upsertSpec(catElc.id, "SPEC-ELC-CAB16", "كابل كهرباء نحاس مسلح/مرن 16 مم²", "Copper Cable 16mm2", "متر");
    const specWire4 = await upsertSpec(catElc.id, "SPEC-ELC-WIR4", "سلك كهرباء نحاس 4 مم² للتمديدات", "Copper Wire 4mm2", "متر");
    const specBreaker = await upsertSpec(catElc.id, "SPEC-ELC-MCB32", "قاطع كهربائي فرعي MCB 32 أمبير", "MCB Breaker 32A", "حبة");

    // Insulation & HVAC Specs
    const specBitumen = await upsertSpec(catIns.id, "SPEC-INS-BIT4", "لفائف عزل مائي بيتومين 4 مم (1×10 م)", "Bitumen Membrane 4mm", "م2");
    const specCementWp = await upsertSpec(catIns.id, "SPEC-INS-CWP", "عزل مائي أسمنتي مرن للخزانات والحمامات", "Cementitious Waterproofing", "كجم");
    const specAc24 = await upsertSpec(catHvac.id, "SPEC-HVAC-SPL24", "وحدة تكييف سبليت إنفرتر 24000 وحدة", "Split AC 24000 BTU Inverter", "وحدة");

    // 4. Commercial Products
    const upsertProduct = (params: {
      specId: string;
      brandId: string;
      manufacturerSku: string;
      name: string;
      nameEn?: string;
      baseUnit: string;
      packUnit: string;
      packContentQty: number;
      approvalsText?: string;
    }) =>
      tx.commercialProduct.upsert({
        where: {
          tenantId_brandId_manufacturerSku: {
            tenantId: tenant.id,
            brandId: params.brandId,
            manufacturerSku: params.manufacturerSku,
          },
        },
        update: {},
        create: {
          tenantId: tenant.id,
          specId: params.specId,
          brandId: params.brandId,
          manufacturerSku: params.manufacturerSku,
          name: params.name,
          nameEn: params.nameEn,
          baseUnit: params.baseUnit,
          packUnit: params.packUnit,
          packContentQty: params.packContentQty,
          approvalsText: params.approvalsText ?? "SASO / SBC Compliant",
        },
      });

    const prodJotunPaint = await upsertProduct({
      specId: specPaint.id,
      brandId: brandJotun.id,
      manufacturerSku: "JOT-FEN-18L",
      name: "جوتن فينوماستيك مطفي 18 لتر",
      baseUnit: "لتر",
      packUnit: "برميل",
      packContentQty: 18,
    });
    const prodJazeeraPaint = await upsertProduct({
      specId: specPaint.id,
      brandId: brandJazeera.id,
      manufacturerSku: "JAZ-GRN-18L",
      name: "الجزيرة جرين مطفي 18 لتر",
      baseUnit: "لتر",
      packUnit: "برميل",
      packContentQty: 18,
    });
    const prodPutty = await upsertProduct({
      specId: specPutty.id,
      brandId: brandJotun.id,
      manufacturerSku: "JOT-PUT-20K",
      name: "معجون جوتن داخلي 20 كجم",
      baseUnit: "كجم",
      packUnit: "كيس/دلو",
      packContentQty: 20,
    });
    const prodPrimer = await upsertProduct({
      specId: specPrimer.id,
      brandId: brandJotun.id,
      manufacturerSku: "JOT-PRM-18L",
      name: "برايمر جوتن 18 لتر",
      baseUnit: "لتر",
      packUnit: "برميل",
      packContentQty: 18,
    });

    const prodSabic16 = await upsertProduct({
      specId: specRebar16.id,
      brandId: brandSabic.id,
      manufacturerSku: "SAB-REB-16",
      name: "حديد تسليح سابك 16 مم (ربطة 2 طن)",
      baseUnit: "طن",
      packUnit: "ربطة",
      packContentQty: 2,
    });
    const prodSabic12 = await upsertProduct({
      specId: specRebar12.id,
      brandId: brandSabic.id,
      manufacturerSku: "SAB-REB-12",
      name: "حديد تسليح سابك 12 مم (ربطة 2 طن)",
      baseUnit: "طن",
      packUnit: "ربطة",
      packContentQty: 2,
    });
    await upsertProduct({
      specId: specRebar8.id,
      brandId: brandSabic.id,
      manufacturerSku: "SAB-REB-08",
      name: "حديد كانات سابك 8 مم (لفة 1 طن)",
      baseUnit: "طن",
      packUnit: "لفة",
      packContentQty: 1,
    });
    const prodYamamaCement = await upsertProduct({
      specId: specCement.id,
      brandId: brandYamama.id,
      manufacturerSku: "YAM-OPC-50K",
      name: "أسمنت اليمامة بورتلاندي 50 كجم",
      baseUnit: "كيس",
      packUnit: "كيس",
      packContentQty: 1,
    });
    await upsertProduct({
      specId: specConcrete.id,
      brandId: brandYamama.id,
      manufacturerSku: "CON-RMC-C35",
      name: "خرسانة جاهزة مضخوخة C35",
      baseUnit: "م3",
      packUnit: "م3",
      packContentQty: 1,
    });
    await upsertProduct({
      specId: specBlock.id,
      brandId: brandYamama.id,
      manufacturerSku: "BLK-INS-20",
      name: "بلوك أسمنتي معزول 20 سم (طبلية 90 حبة)",
      baseUnit: "حبة",
      packUnit: "طبلية",
      packContentQty: 90,
    });
    await upsertProduct({
      specId: specSand.id,
      brandId: brandYamama.id,
      manufacturerSku: "AGG-SND-18",
      name: "رمل أبيض مغسول (تريلا 18 م3)",
      baseUnit: "م3",
      packUnit: "رد",
      packContentQty: 18,
    });

    const prodRakTile = await upsertProduct({
      specId: specPorcelain.id,
      brandId: brandRak.id,
      manufacturerSku: "RAK-PRC-60",
      name: "بورسلين رأس الخيمة 60×60 (كرتون 1.44 م2)",
      baseUnit: "م2",
      packUnit: "كرتون",
      packContentQty: 1.44,
    });
    await upsertProduct({
      specId: specTileGlue.id,
      brandId: brandSika.id,
      manufacturerSku: "SIKA-CER-25K",
      name: "غراء بلاط سيكا سيرام 25 كجم",
      baseUnit: "كيس",
      packUnit: "كيس",
      packContentQty: 1,
    });
    await upsertProduct({
      specId: specGypsum.id,
      brandId: brandKnauf.id,
      manufacturerSku: "KNU-GYP-12",
      name: "لوح جبس بورد كنوف عادي 12.5 مم",
      baseUnit: "لوح",
      packUnit: "لوح",
      packContentQty: 1,
    });

    await upsertProduct({
      specId: specPpr25.id,
      brandId: brandAlMunif.id,
      manufacturerSku: "MNF-PPR-25",
      name: "ماسورة المنيف PPR 25 مم (طول 4 م)",
      baseUnit: "متر",
      packUnit: "ماسورة",
      packContentQty: 4,
    });
    await upsertProduct({
      specId: specPvc110.id,
      brandId: brandAlMunif.id,
      manufacturerSku: "MNF-PVC-110",
      name: "ماسورة صرف المنيف UPVC 110 مم (طول 6 م)",
      baseUnit: "متر",
      packUnit: "ماسورة",
      packContentQty: 6,
    });

    await upsertProduct({
      specId: specCable16.id,
      brandId: brandRiyadhCables.id,
      manufacturerSku: "RYD-CAB-16",
      name: "كابل كابلات الرياض 16 مم² (بكرة 500 م)",
      baseUnit: "متر",
      packUnit: "بكرة",
      packContentQty: 500,
    });
    await upsertProduct({
      specId: specWire4.id,
      brandId: brandRiyadhCables.id,
      manufacturerSku: "RYD-WIR-04",
      name: "سلك كابلات الرياض 4 مم² (لفة 91.4 م)",
      baseUnit: "متر",
      packUnit: "لفة",
      packContentQty: 91.4,
    });
    await upsertProduct({
      specId: specBreaker.id,
      brandId: brandSchneider.id,
      manufacturerSku: "SCH-MCB-32",
      name: "قاطع شنايدر Acti9 32A",
      baseUnit: "حبة",
      packUnit: "حبة",
      packContentQty: 1,
    });

    await upsertProduct({
      specId: specBitumen.id,
      brandId: brandSika.id,
      manufacturerSku: "SIK-BIT-4M",
      name: "رول عزل بيتومين سيكا 4 مم (10 م2)",
      baseUnit: "م2",
      packUnit: "رول",
      packContentQty: 10,
    });
    await upsertProduct({
      specId: specCementWp.id,
      brandId: brandSika.id,
      manufacturerSku: "SIK-TOP-107",
      name: "سيكا توب سيل 107 عازل أسمنتي (25 كجم)",
      baseUnit: "كجم",
      packUnit: "طقم",
      packContentQty: 25,
    });
    await upsertProduct({
      specId: specAc24.id,
      brandId: brandCarrier.id,
      manufacturerSku: "CAR-SPL-24K",
      name: "مكيف كارير سبليت إنفرتر 24000 وحدة",
      baseUnit: "وحدة",
      packUnit: "جهاز",
      packContentQty: 1,
    });

    // 5. Site Inventory Materials (Material table)
    const siteMaterials = [
      { sku: "MAT-STL-16", name: "حديد تسليح سابك 16 مم", category: "حديد وتسليح", unit: "طن", unitCost: 2850, stockQty: 42, minStock: 15 },
      { sku: "MAT-STL-12", name: "حديد تسليح سابك 12 مم", category: "حديد وتسليح", unit: "طن", unitCost: 2880, stockQty: 28, minStock: 10 },
      { sku: "MAT-CEM-01", name: "أسمنت بورتلاندي مقاوم", category: "أسمنت وخرسانة", unit: "كيس", unitCost: 18.5, stockQty: 850, minStock: 300 },
      { sku: "MAT-BLK-20", name: "بلوك أسمنتي معزول 20 سم", category: "بناء ومباني", unit: "حبة", unitCost: 4.5, stockQty: 3200, minStock: 1000 },
      { sku: "MAT-ELC-04", name: "كابلات كهربائية نحاس 16 مم", category: "كهرباء", unit: "متر", unitCost: 42, stockQty: 180, minStock: 250 },
      { sku: "MAT-PLM-25", name: "مواسير تغذية PPR 25 مم", category: "سباكة", unit: "متر", unitCost: 12, stockQty: 400, minStock: 100 },
      { sku: "MAT-PNT-18", name: "دهان جوتن فينوماستيك 18 لتر", category: "دهانات وتشطيبات", unit: "برميل", unitCost: 342, stockQty: 35, minStock: 10 },
      { sku: "MAT-INS-04", name: "لفائف عزل بيتومين 4 مم", category: "عزل", unit: "رول", unitCost: 145, stockQty: 60, minStock: 20 },
    ];
    for (const mat of siteMaterials) {
      await tx.material.upsert({
        where: { tenantId_sku: { tenantId: tenant.id, sku: mat.sku } },
        update: {},
        create: { tenantId: tenant.id, ...mat },
      });
    }

    // 6. Supplier Offers (only if none exist yet)
    const existingOffers = await tx.supplierOffer.count();
    if (existingOffers === 0) {
      const suppliers = await tx.party.findMany({
        where: { type: { in: ["MATERIAL_SUPPLIER", "SUBCONTRACTOR", "EQUIPMENT_RENTAL"] }, deletedAt: null },
        take: 3,
      });

      if (suppliers.length >= 3) {
        const now = new Date();
        const nextMonth = new Date(now.getTime() + 30 * 86400000);
        const lastMonth = new Date(now.getTime() - 30 * 86400000);
        const twoMonthsAgo = new Date(now.getTime() - 60 * 86400000);

        await tx.supplierOffer.createMany({
          data: [
            {
              tenantId: tenant.id,
              partyId: suppliers[0].id,
              productId: prodJotunPaint.id,
              specId: specPaint.id,
              unitPrice: 360,
              saleUnit: "برميل",
              packContentQty: 18,
              discountPct: 0.05,
              taxRatePct: 0.15,
              deliveryFee: 50,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[1].id,
              productId: prodJazeeraPaint.id,
              specId: specPaint.id,
              unitPrice: 324,
              saleUnit: "برميل",
              packContentQty: 18,
              discountPct: 0,
              taxRatePct: 0.15,
              deliveryFee: 0,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[2].id,
              productId: prodJotunPaint.id,
              specId: specPaint.id,
              unitPrice: 280,
              saleUnit: "برميل",
              packContentQty: 18,
              validFrom: twoMonthsAgo,
              validTo: lastMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[0].id,
              productId: prodSabic16.id,
              specId: specRebar16.id,
              unitPrice: 5700,
              saleUnit: "ربطة",
              packContentQty: 2,
              taxRatePct: 0.15,
              deliveryFee: 150,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[0].id,
              productId: prodSabic12.id,
              specId: specRebar12.id,
              unitPrice: 5760,
              saleUnit: "ربطة",
              packContentQty: 2,
              taxRatePct: 0.15,
              deliveryFee: 150,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[0].id,
              productId: prodYamamaCement.id,
              specId: specCement.id,
              unitPrice: 18.5,
              saleUnit: "كيس",
              packContentQty: 1,
              taxRatePct: 0.15,
              deliveryFee: 0,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
            {
              tenantId: tenant.id,
              partyId: suppliers[1].id,
              productId: prodRakTile.id,
              specId: specPorcelain.id,
              unitPrice: 79.2,
              saleUnit: "كرتون",
              packContentQty: 1.44,
              taxRatePct: 0.15,
              deliveryFee: 80,
              validFrom: twoMonthsAgo,
              validTo: nextMonth,
              isSpecCompliant: true,
              isApproved: true,
              documentStatus: "APPROVED",
              createdBy: "seed",
              updatedBy: "seed",
            },
          ],
        });
      }
    }

    // 7. Sample Project Space & Finish System (only if none exist yet)
    const existingSpaces = await tx.projectSpace.count();
    if (existingSpaces === 0) {
      const project = await tx.project.findFirst({ where: { deletedAt: null } });
      if (project) {
        await tx.projectSpace.create({
          data: {
            tenantId: tenant.id,
            projectId: project.id,
            buildingName: "البرج الرئيسي",
            floorName: "الدور الأول",
            unitName: "شقة 101",
            spaceName: "غرفة نموذجية (4×5×3)",
            spaceType: "ROOM",
            lengthM: 4,
            widthM: 5,
            heightM: 3,
            openings: {
              create: [
                { tenantId: tenant.id, openingType: "DOOR", label: "باب خشبي", widthM: 0.9, heightM: 2.1, count: 1 },
                { tenantId: tenant.id, openingType: "WINDOW", label: "نافذة ألمنيوم", widthM: 1.2, heightM: 1.5, count: 2 },
              ],
            },
          },
        });
      }
    }

    await tx.finishSystem.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "SYS-PNT-STD" } },
      update: {},
      create: {
        tenantId: tenant.id,
        code: "SYS-PNT-STD",
        name: "نظام دهان داخلي قياسي (معجون + برايمر + دهان)",
        surfaceType: "WALL",
        isApproved: true,
        createdBy: "seed",
        layers: {
          create: [
            {
              tenantId: tenant.id,
              stepOrder: 1,
              specId: specPutty.id,
              productId: prodPutty.id,
              coverageRatePerUnit: 1.5,
              coatsCount: 2,
              wastePct: 0.05,
              technicalSource: "TDS Jotun Putty (راجع مهندس)",
              isTechnicalVerified: true,
            },
            {
              tenantId: tenant.id,
              stepOrder: 2,
              specId: specPrimer.id,
              productId: prodPrimer.id,
              coverageRatePerUnit: 10,
              coatsCount: 1,
              wastePct: 0.05,
              technicalSource: "TDS Jotun Primer (راجع مهندس)",
              isTechnicalVerified: true,
            },
            {
              tenantId: tenant.id,
              stepOrder: 3,
              specId: specPaint.id,
              productId: prodJotunPaint.id,
              coverageRatePerUnit: 11,
              coatsCount: 2,
              wastePct: 0.08,
              technicalSource: "TDS Jotun Fenomastic (راجع مهندس)",
              isTechnicalVerified: true,
            },
          ],
        },
      },
    });
  });

  console.log("Comprehensive Construction Catalog & Inventory seed completed!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
