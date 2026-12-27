import test from "node:test";
import assert from "node:assert/strict";
import { calculateCpmSchedule } from "../src/lib/math/cpm";
import {
  exportBoqToExcelBuffer,
  parseBoqFromExcelBuffer,
  sanitizeExcelCell,
} from "../src/lib/excel/safe-excel";

test("CPM: standard FS schedule and critical path", () => {
  const res = calculateCpmSchedule([
    { id: "A", name: "Task A", durationDays: 5 },
    { id: "B", name: "Task B", durationDays: 3, dependencies: [{ predecessorId: "A" }] },
    { id: "C", name: "Task C", durationDays: 4, dependencies: [{ predecessorId: "A" }] },
    {
      id: "D",
      name: "Task D",
      durationDays: 2,
      dependencies: [{ predecessorId: "B" }, { predecessorId: "C" }],
    },
  ]);

  assert.equal(res.projectDuration, 11);
  assert.deepEqual(res.criticalPath, ["A", "C", "D"]);
  const b = res.activities.find((a) => a.id === "B")!;
  assert.equal(b.totalFloat, 1);
  assert.equal(b.freeFloat, 1);
});

test("CPM: preserves 0-day milestones and supports SS + lag", () => {
  const res = calculateCpmSchedule([
    { id: "M0", name: "Start Milestone", durationDays: 0 },
    { id: "A", name: "Foundation", durationDays: 10, dependencies: [{ predecessorId: "M0" }] },
    {
      id: "B",
      name: "MEP Rough-in",
      durationDays: 5,
      dependencies: [{ predecessorId: "A", type: "SS", lagDays: 3 }],
    },
    {
      id: "M1",
      name: "Handover Milestone",
      durationDays: 0,
      dependencies: [{ predecessorId: "A" }, { predecessorId: "B" }],
    },
  ]);

  assert.equal(res.projectDuration, 10);
  const m0 = res.activities.find((a) => a.id === "M0")!;
  const m1 = res.activities.find((a) => a.id === "M1")!;
  const b = res.activities.find((a) => a.id === "B")!;
  assert.equal(m0.durationDays, 0);
  assert.equal(m0.isMilestone, true);
  assert.equal(m1.durationDays, 0);
  assert.equal(m1.isMilestone, true);
  assert.equal(b.es, 3);
  assert.equal(b.ef, 8);
});

test("CPM: detects circular dependencies explicitly", () => {
  assert.throws(
    () =>
      calculateCpmSchedule([
        { id: "A", name: "A", durationDays: 3, dependencies: [{ predecessorId: "B" }] },
        { id: "B", name: "B", durationDays: 2, dependencies: [{ predecessorId: "A" }] },
      ]),
    /Circular dependency/
  );
});

test("Safe Excel: neutralizes formula injection and round-trips BOQ", async () => {
  assert.equal(sanitizeExcelCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.equal(sanitizeExcelCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(sanitizeExcelCell("@SUM(1,2)"), "'@SUM(1,2)");
  assert.equal(sanitizeExcelCell("خرسانة مسلحة"), "خرسانة مسلحة");

  const buffer = await exportBoqToExcelBuffer("PRJ-1", "برج النخيل", [
    {
      itemNo: "BOQ-10",
      description: "أعمال خرسانة",
      unit: "م3",
      qty: 120.5,
      executedQty: 50,
      unitRate: 450.25,
      totalAmount: 54255.13,
      costCode: "CC-CON-01",
    },
  ]);

  const parsed = await parseBoqFromExcelBuffer(buffer);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].itemNo, "BOQ-10");
  assert.equal(parsed[0].qty, 120.5);
  assert.equal(parsed[0].unitRate, 450.25);
  assert.equal(parsed[0].totalAmount, 54255.13);
});
