import test from "node:test";
import assert from "node:assert/strict";
import {
  areUnitsCompatible,
  calculateBoqLineAmounts,
  diffBoqRevisions,
  summarizeBoqPackage,
} from "../src/lib/math/boq";
import {
  CONSTRUCTION_LIFECYCLE_STAGES,
  evaluateProjectLifecycleReadiness,
} from "../src/lib/math/lifecycle";

test("BOQ: exact Decimal calculation, zero/negative/group/cancelled edge cases", () => {
  const res = calculateBoqLineAmounts({
    qty: 3.335,
    unitRate: 10,
    discountPct: 0.1,
    vatRate: 0.15,
    discountMode: "BEFORE_VAT",
  });
  assert.equal(res.subtotal, 33.35);
  assert.equal(res.discountAmount, 3.34);
  assert.equal(res.netAmount, 30.01);
  assert.equal(res.vatAmount, 4.5);
  assert.equal(res.grossAmount, 34.51);

  assert.equal(calculateBoqLineAmounts({ qty: 0, unitRate: 500 }).effectiveTotal, 0);
  assert.equal(
    calculateBoqLineAmounts({ qty: 10, unitRate: 100, status: "CANCELLED" }).effectiveTotal,
    0
  );
  assert.equal(
    calculateBoqLineAmounts({ qty: 10, unitRate: 100, isGroup: true }).effectiveTotal,
    0
  );
  assert.throws(() => calculateBoqLineAmounts({ qty: -1, unitRate: 100 }));
  assert.throws(() => calculateBoqLineAmounts({ qty: 10, unitRate: -5 }));
});

test("BOQ: summary separates approved vs pending variations and diffs revisions", () => {
  const summary = summarizeBoqPackage([
    { qty: 100, unitRate: 500, isGroup: true, costCode: "GRP" },
    {
      qty: 10,
      unitRate: 100,
      approvedVariationQty: 2,
      pendingVariationQty: 5,
      costCode: "CC-01",
    },
    { qty: 50, unitRate: 200, status: "CANCELLED", costCode: "CC-01" },
  ]);

  assert.equal(summary.activeItemCount, 1);
  assert.equal(summary.cancelledItemCount, 1);
  assert.equal(summary.contractTotal, 1000);
  assert.equal(summary.approvedVariationTotal, 200);
  assert.equal(summary.pendingVariationTotal, 500);
  assert.equal(summary.revisedTotal, 1200);

  assert.equal(areUnitsCompatible("م3", "m3"), true);
  assert.equal(areUnitsCompatible("طن", "ton"), true);
  assert.equal(areUnitsCompatible("م2", "m3"), false);

  const diff = diffBoqRevisions(
    [{ itemNo: "1.01", description: "حفر", unit: "م3", qty: 100, unitRate: 50, totalAmount: 5000 }],
    [
      { itemNo: "1.01", description: "حفر", unit: "م3", qty: 120, unitRate: 50, totalAmount: 6000 },
      { itemNo: "1.02", description: "خرسانة", unit: "م3", qty: 10, unitRate: 400, totalAmount: 4000 },
    ]
  );
  assert.equal(diff.netDelta, 5000);
  assert.equal(diff.items.find((i) => i.itemNo === "1.01")?.changeType, "MODIFIED");
  assert.equal(diff.items.find((i) => i.itemNo === "1.02")?.changeType, "ADDED");
});

test("Lifecycle: 8 stages and open NCR gate blocker", () => {
  assert.equal(CONSTRUCTION_LIFECYCLE_STAGES.length, 8);

  const blocked = evaluateProjectLifecycleReadiness({
    projectExists: true,
    projectStatus: "ACTIVE",
    wbsCount: 2,
    boqItemCount: 5,
    approvedBoqRevisionCount: 1,
    contractCount: 1,
    poCount: 2,
    dailyReportCount: 4,
    openNcrCount: 1,
    ipcCount: 1,
    documentCount: 3,
  });

  assert.equal(blocked.stages.find((s) => s.order === 3)?.status, "COMPLETED");
  assert.equal(blocked.stages.find((s) => s.order === 6)?.status, "BLOCKED");
  assert.equal(blocked.stages.find((s) => s.order === 8)?.status, "BLOCKED");
});
