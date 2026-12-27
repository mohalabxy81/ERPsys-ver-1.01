import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBbsLine,
  calculateRateMarkup,
  summarizeBbsSchedule,
} from "../src/lib/math/pricing";

test("Pricing Markup: direct cost + overhead % + profit % and variance", () => {
  const res = calculateRateMarkup({
    directCostPerUnit: 100,
    overheadPct: 0.1,
    profitPct: 0.15,
    currentUnitRate: 130,
  });

  // 100 * 1.10 = 110; 110 * 1.15 = 126.50
  assert.equal(res.overheadAmount, 10);
  assert.equal(res.costWithOverhead, 110);
  assert.equal(res.profitAmount, 16.5);
  assert.equal(res.recommendedUnitRate, 126.5);
  assert.equal(res.varianceVsCurrent, 3.5);
  assert.equal(res.effectiveMarginPct, 23.08);

  assert.throws(
    () => calculateRateMarkup({ directCostPerUnit: -10 }),
    /cannot be negative/
  );
  assert.throws(
    () => calculateRateMarkup({ directCostPerUnit: 100, profitPct: 1.5 }),
    /between 0 and 1/
  );
});

test("BBS Rebar Schedule: calculates d^2/162, waste, and summary by diameter", () => {
  const line = calculateBbsLine({
    barMark: "B1",
    elementName: "عمود C1",
    diameterMm: 16,
    lengthM: 4,
    countPerMember: 8,
    membersCount: 5,
    wastePct: 0.05,
  });

  // weight/m for 16mm = 256/162 = 1.5802 kg/m
  // totalLength = 4 * 8 * 5 = 160 m
  // theoretical = 160 * 1.5802 = 252.832 -> 252.83 kg
  // with 5% waste = 265.4736 -> 265.47 kg (0.2655 ton)
  assert.equal(line.weightPerMeterKg, 1.5802);
  assert.equal(line.totalLengthM, 160);
  assert.equal(line.theoreticalWeightKg, 252.83);
  assert.equal(line.totalWeightKg, 265.47);
  assert.equal(line.totalWeightTon, 0.2655);

  const summary = summarizeBbsSchedule([
    {
      barMark: "B1",
      elementName: "عمود C1",
      diameterMm: 16,
      lengthM: 4,
      countPerMember: 8,
      membersCount: 5,
      wastePct: 0.05,
    },
    {
      barMark: "S1",
      elementName: "كانات",
      diameterMm: 8,
      lengthM: 1.2,
      countPerMember: 20,
      membersCount: 5,
      wastePct: 0,
    },
  ]);

  assert.equal(summary.lines.length, 2);
  assert.equal(summary.byDiameter.length, 2);
  assert.equal(summary.byDiameter[0].diameterMm, 8);
  assert.equal(summary.byDiameter[1].diameterMm, 16);

  assert.throws(
    () =>
      calculateBbsLine({
        barMark: "BAD",
        elementName: "خطأ",
        diameterMm: 16,
        lengthM: 0,
        countPerMember: 4,
      }),
    /must be positive/
  );
});
