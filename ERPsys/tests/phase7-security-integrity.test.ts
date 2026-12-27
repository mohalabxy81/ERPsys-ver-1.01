import test from "node:test";
import assert from "node:assert/strict";
import { verifyAccessToken } from "../src/lib/auth/jwt";
import { ROLE_PERMISSIONS_MAP, hasPermission } from "../src/lib/auth/rbac";
import {
  calculateIpcFinancials,
  isValidApprovalTransition,
} from "../src/lib/math/commercial";
import { evaluateThreeWayMatch } from "../src/lib/math/procurement";
import {
  calculateSpaceGeometry,
  createMepPreliminaryEstimate,
  estimateMaterialFromSurface,
} from "../src/lib/math/estimation";
import { compareOffersForSpec, evaluateSupplierOffer } from "../src/lib/math/offers";
import { summarizeBoqPackage } from "../src/lib/math/boq";

test("Security: invalid JWT fails and empty roleId is denied", async () => {
  await assert.rejects(() => verifyAccessToken("invalid.jwt.token"));
  const allowed = await hasPermission(
    "00000000-0000-0000-0000-000000000000",
    "",
    "projects:read"
  );
  assert.equal(allowed, false);
  assert.ok(ROLE_PERMISSIONS_MAP.Accountant.includes("finance:write"));
  assert.ok(!ROLE_PERMISSIONS_MAP.SiteEngineer.includes("commercial:approve"));
});

test("Commercial: approval state machine blocks direct DRAFT -> APPROVED", () => {
  assert.equal(isValidApprovalTransition("DRAFT", "APPROVED"), false);
  assert.equal(isValidApprovalTransition("DRAFT", "SUBMITTED"), true);
  assert.equal(isValidApprovalTransition("SUBMITTED", "REVIEWED"), true);
  assert.equal(isValidApprovalTransition("REVIEWED", "APPROVED"), true);
  assert.equal(isValidApprovalTransition("APPROVED", "PAID"), true);
  assert.equal(isValidApprovalTransition("PAID", "DRAFT"), false);

  assert.throws(
    () =>
      calculateIpcFinancials({
        grossAmount: 1000,
        ldAmount: -50,
      }),
    /cannot be negative/
  );
});

test("3-Way Match: supports partial invoicing and blocks over-invoicing remaining GRN", () => {
  const partialOk = evaluateThreeWayMatch(
    [
      {
        lineNo: "حديد 16مم",
        poQty: 100,
        poUnitPrice: 2850,
        grnQty: 80,
        previouslyInvoicedQty: 30,
        invoiceQty: 40,
        invoiceUnitPrice: 2850,
      },
    ],
    { allowPartial: true }
  );
  assert.equal(partialOk.matchStatus, "MATCHED");

  const overRemaining = evaluateThreeWayMatch(
    [
      {
        lineNo: "حديد 16مم",
        poQty: 100,
        poUnitPrice: 2850,
        grnQty: 80,
        previouslyInvoicedQty: 50,
        invoiceQty: 40,
        invoiceUnitPrice: 2850,
      },
    ],
    { allowPartial: true }
  );
  assert.equal(overRemaining.matchStatus, "MISMATCH");
});

test("Estimation: rejects negative inputs and flags geometric conflicts explicitly", () => {
  assert.throws(
    () =>
      calculateSpaceGeometry({
        lengthM: 4,
        widthM: 5,
        heightM: 3,
        openings: [
          { openingType: "DOOR", label: "باب", widthM: 1, heightM: 2, count: -1 },
        ],
      }),
    /non-negative integer/
  );

  const conflict = calculateSpaceGeometry({
    lengthM: 2,
    widthM: 2,
    heightM: 2,
    openings: [
      { openingType: "WINDOW", label: "فتحة كبيرة", widthM: 5, heightM: 5, count: 1 },
    ],
  });
  assert.equal(conflict.hasGeometryConflict, true);
  assert.ok(conflict.geometryWarnings.length > 0);
  assert.ok(conflict.calculatedNetWallArea < 0);

  assert.throws(
    () =>
      estimateMaterialFromSurface({
        surfaceArea: -10,
        coatsCount: 2,
        coverageRatePerUnit: 10,
        wastePct: 0.1,
        packContentQty: 18,
      }),
    /cannot be negative/
  );

  assert.throws(
    () =>
      estimateMaterialFromSurface({
        surfaceArea: 10,
        coatsCount: 0,
        coverageRatePerUnit: 10,
        wastePct: 0.1,
        packContentQty: 18,
      }),
    /positive integer/
  );

  assert.throws(
    () =>
      createMepPreliminaryEstimate({
        discipline: "HVAC",
        basis: "UNITS",
        measuredValue: 2,
        wastePct: -0.05,
      }),
    /cannot be negative/
  );
});

test("Offers: rejects invalid dates, includes full end date, and compares landed cost", () => {
  const invalidDate = evaluateSupplierOffer({
    id: "off-bad-date",
    partyId: "p1",
    partyName: "مورد",
    productId: "pr1",
    productName: "منتج",
    brandName: "علامة",
    currency: "SAR",
    unitPrice: 100,
    saleUnit: "عبوة",
    baseUnit: "لتر",
    packContentQty: 10,
    validFrom: "not-a-date",
    validTo: "2026-12-31",
    isSpecCompliant: true,
    isApproved: true,
  });
  assert.equal(invalidDate.validityStatus, "INVALID_DATE");
  assert.equal(invalidDate.isEligibleForAward, false);

  const endOfDayValid = evaluateSupplierOffer(
    {
      id: "off-eod",
      partyId: "p1",
      partyName: "مورد",
      productId: "pr1",
      productName: "منتج",
      brandName: "علامة",
      currency: "SAR",
      unitPrice: 100,
      saleUnit: "عبوة",
      baseUnit: "لتر",
      packContentQty: 10,
      validFrom: "2026-12-01",
      validTo: "2026-12-31",
      isSpecCompliant: true,
      isApproved: true,
    },
    { referenceDate: new Date("2026-12-31T20:00:00+03:00") }
  );
  assert.equal(endOfDayValid.validityStatus, "VALID");

  const landed = compareOffersForSpec(
    [
      {
        id: "cheap-unit-high-delivery",
        partyId: "p1",
        partyName: "مورد 1",
        productId: "pr1",
        productName: "منتج",
        brandName: "علامة",
        currency: "SAR",
        unitPrice: 100,
        saleUnit: "عبوة",
        baseUnit: "لتر",
        packContentQty: 10,
        deliveryFee: 100,
        validFrom: "2026-12-01",
        validTo: "2026-12-31",
        isSpecCompliant: true,
        isApproved: true,
      },
      {
        id: "higher-unit-free-delivery",
        partyId: "p2",
        partyName: "مورد 2",
        productId: "pr1",
        productName: "منتج",
        brandName: "علامة",
        currency: "SAR",
        unitPrice: 120,
        saleUnit: "عبوة",
        baseUnit: "لتر",
        packContentQty: 10,
        deliveryFee: 0,
        validFrom: "2026-12-01",
        validTo: "2026-12-31",
        isSpecCompliant: true,
        isApproved: true,
      },
    ],
    {
      referenceDate: new Date("2026-12-10T12:00:00+03:00"),
      compareBy: "LANDED_COST",
      orderPackQty: 1,
    }
  );
  assert.equal(landed.lowestValidOfferId, "higher-unit-free-delivery");
});

test("BOQ Summary: includes VAT on approved variations", () => {
  const summary = summarizeBoqPackage([
    {
      qty: 10,
      unitRate: 100,
      approvedVariationQty: 2,
      vatRate: 0.15,
      status: "APPROVED",
    },
  ]);
  assert.equal(summary.contractTotal, 1000);
  assert.equal(summary.approvedVariationTotal, 200);
  assert.equal(summary.revisedTotal, 1200);
  assert.equal(summary.vatTotal, 180);
  assert.equal(summary.grossRevisedTotal, 1380);
});
