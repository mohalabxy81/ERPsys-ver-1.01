import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateMaterialReconciliation,
  calculateStructuralElement,
  summarizeStructuralTakeoff,
} from "../src/lib/math/takeoff";

test("Structural Takeoff: footing, beam, slab with deduction, and error guards", () => {
  const footing = calculateStructuralElement({
    elementName: "F1",
    elementType: "FOOTING",
    lengthM: 2,
    widthM: 1.5,
    heightOrThicknessM: 0.5,
    count: 4,
  });
  // Volume = 2 * 1.5 * 0.5 * 4 = 6 m3
  // Formwork = 2 * (2 + 1.5) * 0.5 * 4 = 14 m2
  assert.equal(footing.concreteVolumeM3, 6);
  assert.equal(footing.formworkAreaM2, 14);

  const slab = calculateStructuralElement({
    elementName: "S1",
    elementType: "SLAB",
    lengthM: 10,
    widthM: 8,
    heightOrThicknessM: 0.2,
    count: 1,
    deductionAreaM2: 4,
  });
  // Net area = 80 - 4 = 76 m2 -> Volume = 76 * 0.2 = 15.2 m3, Formwork = 76 m2
  assert.equal(slab.concreteVolumeM3, 15.2);
  assert.equal(slab.formworkAreaM2, 76);

  const summary = summarizeStructuralTakeoff([
    {
      elementName: "F1",
      elementType: "FOOTING",
      lengthM: 2,
      widthM: 1.5,
      heightOrThicknessM: 0.5,
      count: 4,
    },
    {
      elementName: "B1",
      elementType: "BEAM",
      lengthM: 5,
      widthM: 0.25,
      heightOrThicknessM: 0.6,
      count: 2,
      includeBeamSoffit: false,
    },
  ]);
  // Beam volume = 5 * 0.25 * 0.6 * 2 = 1.5 m3; Formwork = 2 * 0.6 * 5 * 2 = 12 m2
  assert.equal(summary.totalConcreteM3, 7.5);
  assert.equal(summary.totalFormworkM2, 26);

  assert.throws(
    () =>
      calculateStructuralElement({
        elementName: "BAD",
        elementType: "SLAB",
        lengthM: 2,
        widthM: 2,
        heightOrThicknessM: 0.2,
        count: 1,
        deductionAreaM2: 10,
      }),
    /تتجاوز مساحة البلاطة/
  );
});

test("Material Reconciliation: detects over-consumption, within allowance, and no-estimate", () => {
  const ok = calculateMaterialReconciliation({
    costCode: "CC-PNT-01",
    label: "دهانات",
    theoreticalWithWasteQty: 100,
    actualIssuedQty: 103,
    tolerancePct: 0.05,
  });
  assert.equal(ok.status, "WITHIN_ALLOWANCE");
  assert.equal(ok.varianceQty, 3);
  assert.equal(ok.variancePct, 3);

  const over = calculateMaterialReconciliation({
    costCode: "CC-CEM-01",
    label: "أسمنت",
    theoreticalWithWasteQty: 100,
    actualIssuedQty: 118,
    tolerancePct: 0.05,
  });
  assert.equal(over.status, "OVER_CONSUMPTION");
  assert.equal(over.varianceQty, 18);
  assert.equal(over.variancePct, 18);

  const noEst = calculateMaterialReconciliation({
    costCode: "CC-MISC",
    label: "متنوع",
    theoreticalWithWasteQty: 0,
    actualIssuedQty: 12,
  });
  assert.equal(noEst.status, "NO_ESTIMATE_DATA");
  assert.equal(noEst.variancePct, null);
});
