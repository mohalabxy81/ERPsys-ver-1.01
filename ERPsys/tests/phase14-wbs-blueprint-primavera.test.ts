import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_DISCIPLINES,
  VILLA_ACTIVITY_TEMPLATES,
  VILLA_WBS_PACKAGES,
  calculateSpaceMetricsSummary,
  generateCustomSchedulePlan,
} from "../src/lib/schedule/villa-blueprint";
import {
  buildPrimaveraExcelBuffer,
  buildPrimaveraXer,
  parsePrimaveraExcelBuffer,
  parsePrimaveraXer,
} from "../src/lib/schedule/primavera";
import { calculateCpmSchedule } from "../src/lib/math/cpm";

test("23 WBS packages: full villa plan has all 4 relation types (FS/SS/FF/SF), zero cycles, exact 100% weight & budget", () => {
  assert.equal(VILLA_WBS_PACKAGES.length, 23);

  const budget = 2400000;
  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.23",
    floors: { basement: true, ground: true, repeatedCount: 1, roof: true, annex: true },
    disciplines: [...ALL_DISCIPLINES],
    totalBudget: budget,
  });

  assert.equal(plan.wbsNodes.length, 23);
  assert.equal(plan.totalWeightPct, 100);
  assert.equal(plan.totalPlannedCost, budget);
  assert.ok(plan.cpm.projectDuration > 0);
  assert.ok(plan.integrity.dependencyCounts.FS > 0, "Expected FS relations");
  assert.ok(plan.integrity.dependencyCounts.SS > 0, "Expected SS relations");
  assert.ok(plan.integrity.dependencyCounts.FF > 0, "Expected FF relations");
  assert.ok(plan.integrity.dependencyCounts.SF > 0, "Expected SF relations");
  assert.ok(plan.integrity.parallelPairsCount > 0, "Expected parallel overlapping pairs");
  assert.equal(plan.integrity.openStartWarnings.length, 0, "Should have single start milestone");
  assert.equal(plan.integrity.openEndWarnings.length, 0, "Should have single end milestone");

  // Verify every CPM node has ES <= LS, EF <= LF, EF = ES + dur, LF = LS + dur, TF = LS - ES
  for (const act of plan.cpm.activities) {
    assert.ok(act.es >= 0, `${act.id} ES must be >= 0`);
    assert.equal(act.ef, act.es + act.durationDays);
    assert.equal(act.lf, act.ls + act.durationDays);
    assert.equal(act.totalFloat, act.ls - act.es);
    assert.ok(act.totalFloat >= 0, `${act.id} totalFloat must be >= 0`);
    assert.equal(act.isCritical, act.totalFloat === 0);
  }
});

test("Repeated floors: structural floor 2 columns wait for floor 1 slab pour (FS)", () => {
  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.08",
    floors: { basement: false, ground: true, repeatedCount: 3, roof: true, annex: false },
    disciplines: ["مشترك", "مدني", "معماري"],
    totalBudget: 1000000,
  });

  // Foundations must still be included even without basement!
  assert.ok(plan.activities.some((a) => a.activityCode === "P03-004"), "Foundations required without basement");
  assert.ok(!plan.activities.some((a) => a.wbsCode === "VIL.04"), "Basement frame should be excluded");

  const slabR1 = plan.cpm.activities.find((a) => a.id === "P06-010-R1")!;
  const colR2 = plan.cpm.activities.find((a) => a.id === "P06-002-R2")!;
  const slabR2 = plan.cpm.activities.find((a) => a.id === "P06-010-R2")!;
  const colR3 = plan.cpm.activities.find((a) => a.id === "P06-002-R3")!;

  assert.ok(slabR1 && colR2 && slabR2 && colR3, "All 3 repeated floors should be generated");
  assert.ok(colR2.es >= slabR1.ef, `Floor 2 columns (${colR2.es}) must wait for Floor 1 slab (${slabR1.ef})`);
  assert.ok(colR3.es >= slabR2.ef, `Floor 3 columns (${colR3.es}) must wait for Floor 2 slab (${slabR2.ef})`);
  assert.equal(plan.totalWeightPct, 100);
});

test("Start/End activity range selection includes every activity in between automatically", () => {
  const startCode = "P08-003";
  const endCode = "P12-010";
  const sIdx = VILLA_ACTIVITY_TEMPLATES.findIndex((t) => t.code === startCode);
  const eIdx = VILLA_ACTIVITY_TEMPLATES.findIndex((t) => t.code === endCode);

  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.23",
    startActivityCode: startCode,
    endActivityCode: endCode,
    floors: { basement: true, ground: true, repeatedCount: 1, roof: true, annex: true },
    disciplines: [...ALL_DISCIPLINES],
    totalBudget: 500000,
  });

  assert.equal(plan.activities[0].templateCode, startCode);
  assert.equal(plan.activities[plan.activities.length - 1].templateCode, endCode);
  assert.equal(plan.activities.length, eIdx - sIdx + 1);
  assert.equal(plan.totalWeightPct, 100);
  assert.equal(plan.totalPlannedCost, 500000);
});

test("Discipline checkbox filtering + transitive gap-closing keeps schedule valid with zero cycles", () => {
  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.23",
    floors: { basement: true, ground: true, repeatedCount: 1, roof: true, annex: false },
    disciplines: ["كهرباء", "سباكة"],
    totalBudget: 300000,
  });

  assert.ok(plan.activities.length > 0);
  assert.ok(plan.activities.every((a) => a.discipline === "كهرباء" || a.discipline === "سباكة"));
  // Final electrical inspection should wait on first-fix electrical even though masonry was filtered out
  const eFinal = plan.cpm.activities.find((a) => a.id === "P18-001")!;
  const eRough = plan.cpm.activities.find((a) => a.id === "P09-010")!;
  assert.ok(eFinal.es >= eRough.ef, "Transitive bridging must link electrical rough-in to final fix");
  assert.equal(plan.totalWeightPct, 100);
});

test("Identical spaces + doors/windows openings calculation scales architectural weights cleanly", () => {
  const metrics = calculateSpaceMetricsSummary([
    {
      id: "1",
      floorLabel: "الدور المتكرر",
      spaceType: "BEDROOM",
      spaceName: "غرفة نوم",
      identicalCount: 4,
      lengthM: 4,
      widthM: 5,
      heightM: 3,
      doorCount: 1,
      doorWidthM: 0.9,
      doorHeightM: 2.1,
      windowCount: 1,
      windowWidthM: 1.5,
      windowHeightM: 1.4,
    },
    {
      id: "2",
      floorLabel: "الدور المتكرر",
      spaceType: "BATHROOM",
      spaceName: "حمام",
      identicalCount: 2,
      lengthM: 2.5,
      widthM: 2,
      heightM: 3,
      doorCount: 1,
      doorWidthM: 0.8,
      doorHeightM: 2.1,
      windowCount: 1,
      windowWidthM: 0.6,
      windowHeightM: 0.8,
    },
  ]);

  assert.equal(metrics.totalSpacesCount, 6);
  assert.equal(metrics.totalFloorAreaM2, 90); // 4*20 + 2*5
  assert.equal(metrics.wetAreaM2, 10); // 2*5
  assert.equal(metrics.totalDoorsCount, 6);
  assert.equal(metrics.totalWindowsCount, 6);
  assert.equal(metrics.hasGeometryConflict, false);

  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.23",
    floors: { basement: true, ground: true, repeatedCount: 1, roof: true, annex: true },
    disciplines: [...ALL_DISCIPLINES],
    totalBudget: 1200000,
    spaceMetrics: metrics,
  });
  assert.equal(plan.totalWeightPct, 100);
  assert.equal(plan.totalPlannedCost, 1200000);
});

test("Primavera XER & ExcelJS (.xlsx) round-trip preserves WBS, activities, durations & FS/SS/FF/SF relations", async () => {
  const plan = generateCustomSchedulePlan({
    startWbsCode: "VIL.01",
    endWbsCode: "VIL.23",
    floors: { basement: true, ground: true, repeatedCount: 1, roof: true, annex: true },
    disciplines: [...ALL_DISCIPLINES],
    totalBudget: 1800000,
  });

  const payload = {
    projectCode: "PRJ-TEST",
    projectName: "فيلا نموذجية",
    startDateIso: "2026-01-10",
    wbsNodes: [
      { code: plan.rootWbs.code, name: plan.rootWbs.name, level: 1 },
      ...plan.wbsNodes.map((w) => ({
        code: w.code,
        name: w.name,
        level: w.level,
        parentCode: w.parentCode,
      })),
    ],
    activities: plan.activities.map((a) => ({
      activityCode: a.activityCode,
      name: a.name,
      wbsCode: a.wbsCode,
      durationDays: a.durationDays,
      plannedCost: a.plannedCost,
      leadTimeAlertDays: a.leadTimeAlertDays,
      progressPct: 0,
      dependencies: a.dependencies,
    })),
  };

  // XER round-trip
  const xer = buildPrimaveraXer(payload);
  const parsedXer = parsePrimaveraXer(xer);
  assert.equal(parsedXer.wbsNodes.length, payload.wbsNodes.length);
  assert.equal(parsedXer.activities.length, payload.activities.length);
  const cpmXer = calculateCpmSchedule(
    parsedXer.activities.map((a) => ({
      id: a.activityCode,
      name: a.name,
      durationDays: a.durationDays,
      dependencies: a.dependencies.map((d) => ({
        predecessorId: d.predecessorCode,
        type: d.type,
        lagDays: d.lagDays,
      })),
    }))
  );
  assert.equal(cpmXer.projectDuration, plan.cpm.projectDuration);

  // ExcelJS (.xlsx) round-trip
  const xlsxBuf = await buildPrimaveraExcelBuffer(payload);
  const parsedXlsx = await parsePrimaveraExcelBuffer(xlsxBuf);
  assert.equal(parsedXlsx.wbsNodes.length, payload.wbsNodes.length);
  assert.equal(parsedXlsx.activities.length, payload.activities.length);
  const cpmXlsx = calculateCpmSchedule(
    parsedXlsx.activities.map((a) => ({
      id: a.activityCode,
      name: a.name,
      durationDays: a.durationDays,
      dependencies: a.dependencies.map((d) => ({
        predecessorId: d.predecessorCode,
        type: d.type,
        lagDays: d.lagDays,
      })),
    }))
  );
  assert.equal(cpmXlsx.projectDuration, plan.cpm.projectDuration);
});
