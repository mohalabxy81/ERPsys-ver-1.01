import test from "node:test";
import assert from "node:assert/strict";
import {
  assertNonNegativeStock,
  calculateMovingWeightedAverage,
  evaluateThreeWayMatch,
} from "../src/lib/math/procurement";

test("3-Way Match: exact match and within 2% tolerance", () => {
  const exact = evaluateThreeWayMatch([
    {
      lineNo: "حديد 16مم",
      poQty: 100,
      poUnitPrice: 2850,
      grnQty: 100,
      invoiceQty: 100,
      invoiceUnitPrice: 2850,
    },
  ]);
  assert.equal(exact.matchStatus, "MATCHED");

  const withinTol = evaluateThreeWayMatch([
    {
      lineNo: "حديد 16مم",
      poQty: 100,
      poUnitPrice: 2850,
      grnQty: 100,
      invoiceQty: 101,
      invoiceUnitPrice: 2870,
    },
  ]);
  assert.equal(withinTol.matchStatus, "MATCHED");
});

test("3-Way Match: blocks >2% qty or price variance and catches opposing line variances", () => {
  const qtyMismatch = evaluateThreeWayMatch([
    {
      lineNo: "أسمنت",
      poQty: 100,
      poUnitPrice: 20,
      grnQty: 100,
      invoiceQty: 105,
      invoiceUnitPrice: 20,
    },
  ]);
  assert.equal(qtyMismatch.matchStatus, "MISMATCH");

  const opposingLines = evaluateThreeWayMatch([
    {
      lineNo: "بند 1",
      poQty: 100,
      poUnitPrice: 100,
      grnQty: 100,
      invoiceQty: 110,
      invoiceUnitPrice: 100,
    },
    {
      lineNo: "بند 2",
      poQty: 100,
      poUnitPrice: 100,
      grnQty: 100,
      invoiceQty: 90,
      invoiceUnitPrice: 100,
    },
  ]);
  assert.equal(opposingLines.matchStatus, "MISMATCH");
  assert.equal(opposingLines.reasons.length >= 2, true);
});

test("Inventory: Moving Weighted Average and negative stock prevention", () => {
  const avg = calculateMovingWeightedAverage({
    currentQty: 50,
    currentAvgCost: 100,
    incomingQty: 50,
    incomingUnitCost: 120,
  });
  assert.equal(avg.newQty, 100);
  assert.equal(avg.newAvgCost, 110);

  assert.equal(assertNonNegativeStock(50, 30), 20);
  assert.throws(() => assertNonNegativeStock(50, 60), /NEGATIVE_STOCK/);
});
