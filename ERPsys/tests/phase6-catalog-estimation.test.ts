import test from "node:test";
import assert from "node:assert/strict";
import { compareOffersForSpec, evaluateSupplierOffer } from "../src/lib/math/offers";
import {
  calculateSpaceGeometry,
  createMepPreliminaryEstimate,
  estimateMaterialFromSurface,
} from "../src/lib/math/estimation";
import { prisma, withTenant } from "../src/lib/prisma";

test("Catalog Offers: multi-supplier, pack-to-base conversion, and expiration exclusion", () => {
  const refDate = new Date("2026-12-05T12:00:00Z");
  const comparison = compareOffersForSpec(
    [
      {
        id: "off-1",
        partyId: "sup-1",
        partyName: "مورد 1",
        productId: "prod-jotun",
        productName: "جوتن 18 لتر",
        brandName: "جوتن",
        currency: "SAR",
        unitPrice: 360,
        saleUnit: "برميل",
        baseUnit: "لتر",
        packContentQty: 18,
        discountPct: 0.05,
        taxRatePct: 0.15,
        deliveryFee: 50,
        validFrom: "2026-10-01",
        validTo: "2027-01-01",
        isSpecCompliant: true,
        isApproved: true,
      },
      {
        id: "off-2",
        partyId: "sup-2",
        partyName: "مورد 2",
        productId: "prod-jazeera",
        productName: "الجزيرة 18 لتر",
        brandName: "الجزيرة",
        currency: "SAR",
        unitPrice: 324,
        saleUnit: "برميل",
        baseUnit: "لتر",
        packContentQty: 18,
        discountPct: 0,
        taxRatePct: 0.15,
        deliveryFee: 0,
        validFrom: "2026-10-01",
        validTo: "2027-01-01",
        isSpecCompliant: true,
        isApproved: true,
      },
      {
        id: "off-3",
        partyId: "sup-3",
        partyName: "مورد 3 (منتهي)",
        productId: "prod-jotun",
        productName: "جوتن 18 لتر",
        brandName: "جوتن",
        currency: "SAR",
        unitPrice: 280,
        saleUnit: "برميل",
        baseUnit: "لتر",
        packContentQty: 18,
        validFrom: "2026-01-01",
        validTo: "2026-11-01",
        isSpecCompliant: true,
        isApproved: true,
      },
    ],
    { referenceDate: refDate, targetProductId: "prod-jotun" }
  );

  // off-1: 360 * 0.95 = 342 / 18 = 19.0000 SAR/L
  const off1 = comparison.offers.find((o) => o.offerId === "off-1")!;
  assert.equal(off1.packNetPreTax, 342);
  assert.equal(off1.baseUnitPricePreTax, 19);
  assert.equal(off1.isExactProduct, true);

  // off-2: 324 / 18 = 18.0000 SAR/L (alternative brand, lowest valid)
  const off2 = comparison.offers.find((o) => o.offerId === "off-2")!;
  assert.equal(off2.baseUnitPricePreTax, 18);
  assert.equal(off2.isAlternative, true);
  assert.equal(comparison.lowestValidOfferId, "off-2");
  assert.equal(comparison.lowestExactOfferId, "off-1");

  // off-3: expired, excluded even though price is 280
  const off3 = comparison.offers.find((o) => o.offerId === "off-3")!;
  assert.equal(off3.validityStatus, "EXPIRED");
  assert.equal(off3.isEligibleForAward, false);
  assert.ok(off3.exclusionReasons.includes("السعر منتهي الصلاحية"));

  // Document requirement check
  const unapprovedDoc = evaluateSupplierOffer(
    {
      id: "off-4",
      partyId: "sup-1",
      partyName: "مورد 1",
      productId: "prod-1",
      productName: "منتج",
      brandName: "علامة",
      currency: "SAR",
      unitPrice: 100,
      saleUnit: "عبوة",
      baseUnit: "لتر",
      packContentQty: 10,
      validFrom: "2026-10-01",
      validTo: "2027-01-01",
      documentStatus: "PENDING",
      isSpecCompliant: true,
      isApproved: true,
    },
    { referenceDate: refDate, requireApprovedDocument: true }
  );
  assert.equal(unapprovedDoc.isEligibleForAward, false);
});

test("Estimation Geometry: exact 4x5x3 room with 1 door (0.9x2.1) and 2 windows (1.2x1.5)", () => {
  const geo = calculateSpaceGeometry({
    lengthM: 4,
    widthM: 5,
    heightM: 3,
    openings: [
      { openingType: "DOOR", label: "باب", widthM: 0.9, heightM: 2.1, count: 1 },
      { openingType: "WINDOW", label: "نافذة", widthM: 1.2, heightM: 1.5, count: 2 },
    ],
  });

  assert.equal(geo.calculatedFloorArea, 20);
  assert.equal(geo.calculatedCeilingArea, 20);
  assert.equal(geo.grossWallArea, 54);
  assert.equal(geo.openingsDeductionArea, 5.49);
  assert.equal(geo.calculatedNetWallArea, 48.51);
  assert.equal(geo.isManuallyAdjusted, false);

  // Manual override preserves calculated values separately
  const overridden = calculateSpaceGeometry({
    lengthM: 4,
    widthM: 5,
    heightM: 3,
    manualWallArea: 46,
    areaAdjustmentReason: "عمود خرساني بارز",
  });
  assert.equal(overridden.calculatedNetWallArea, 54);
  assert.equal(overridden.effectiveWallArea, 46);
  assert.equal(overridden.isManuallyAdjusted, true);
});

test("Estimation Materials: coats, waste, ceil pack rounding & missing technical data guard", () => {
  const est = estimateMaterialFromSurface({
    surfaceArea: 48.51,
    coatsCount: 2,
    coverageRatePerUnit: 10,
    wastePct: 0.1,
    packContentQty: 18,
    isTechnicalVerified: true,
  });

  assert.equal(est.status, "OK");
  assert.equal(est.theoreticalQty, 9.702);
  assert.equal(est.wasteQty, 0.9702);
  assert.equal(est.totalWithWasteQty, 10.6722);
  assert.equal(est.commercialPackCount, 1);

  // Missing coverageRatePerUnit & wastePct must NOT be fabricated
  const incomplete = estimateMaterialFromSurface({
    surfaceArea: 48.51,
    coatsCount: 2,
    coverageRatePerUnit: null,
    wastePct: null,
    packContentQty: 18,
  });
  assert.equal(incomplete.status, "INCOMPLETE_TECHNICAL_DATA");
  assert.equal(incomplete.theoreticalQty, null);
  assert.equal(incomplete.commercialPackCount, null);
  assert.equal(incomplete.missingFields.length, 2);

  // MEP preliminary guard
  const hvac = createMepPreliminaryEstimate({
    discipline: "HVAC",
    basis: "UNITS",
    measuredValue: 2,
    engineerApproved: false,
  });
  assert.equal(hvac.isPreliminary, true);
  assert.equal(hvac.requiresEngineerSignoff, true);
});

test("PostgreSQL RLS: strict multi-tenant isolation on SupplierOffer and ProjectSpace", async () => {
  const tenantA = await prisma.tenant.findUnique({ where: { slug: "mimar-default" } });
  assert.ok(tenantA);

  const tenantAOfferCount = await withTenant(tenantA.id, (tx) => tx.supplierOffer.count());
  assert.ok(tenantAOfferCount >= 3);

  const tenantB = await prisma.tenant.create({
    data: { slug: `rls-cat-${Date.now()}`, name: "شركة عزل الدليل" },
  });

  try {
    const [bOffers, bSpaces] = await withTenant(tenantB.id, (tx) =>
      Promise.all([tx.supplierOffer.count(), tx.projectSpace.count()])
    );
    assert.equal(bOffers, 0);
    assert.equal(bSpaces, 0);
  } finally {
    await prisma.tenant.delete({ where: { id: tenantB.id } });
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
