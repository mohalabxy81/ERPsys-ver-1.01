import test from "node:test";
import assert from "node:assert/strict";
import { computeSmartInsights } from "../src/lib/insights/engine";

test("Smart Insights: healthy empty portfolio returns 100 EXCELLENT with zero alerts", () => {
  const res = computeSmartInsights({
    projects: [],
    materials: [],
    ncrs: [],
    rfis: [],
    pendingIpcs: [],
    pendingVos: [],
  });

  assert.equal(res.data.healthScore, 100);
  assert.equal(res.data.healthGrade, "EXCELLENT");
  assert.equal(res.data.summary.totalInsights, 0);
  assert.equal(res.data.factors.length, 5);
  assert.equal(
    res.data.factors.reduce((s, f) => s + f.weight, 0),
    100
  );
});

test("Smart Insights: detects cost overrun, lead-time risk, low stock, high NCR, overdue RFI, and pending approvals", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const res = computeSmartInsights({
    now,
    projects: [
      {
        id: "p1",
        code: "PRJ-01",
        name: "فيلا النرجس",
        status: "ACTIVE",
        contractValue: 1000000,
        actualCost: 1150000, // 115% -> CRITICAL cost overrun
        wbsCount: 24,
        boqCount: 10,
        activities: [
          {
            id: "a1",
            activityCode: "P19-001",
            name: "تصنيع الأبواب والشبابيك",
            durationDays: 10,
            progressPct: 0,
            leadTimeAlertDays: 21, // ES = 0 < 21 -> WARNING lead-time risk
            dependencies: [],
          },
        ],
      },
      {
        id: "p2",
        code: "PRJ-02",
        name: "برج الروضة",
        status: "ACTIVE",
        contractValue: 5000000,
        actualCost: 1000000,
        wbsCount: 0,
        boqCount: 0,
        activities: [], // INFO missing schedule
      },
    ],
    materials: [
      { id: "m1", sku: "CEM", name: "أسمنت", unit: "كيس", stockQty: 0, minStock: 100 }, // CRITICAL out-of-stock
    ],
    ncrs: [
      { id: "n1", severity: "HIGH", status: "OPEN", description: "تسريب مياه", projectCode: "PRJ-01" },
    ],
    rfis: [
      { id: "r1", status: "OPEN", dueDate: "2026-12-01T00:00:00Z", subject: "مخطط الأعمدة", projectCode: "PRJ-01" },
    ],
    pendingIpcs: [{ id: "i1", ipcNo: "IPC-01", netAmount: 250000 }],
    pendingVos: [{ id: "v1", voNumber: "VO-01", amount: 50000 }],
  });

  assert.equal(res.data.summary.leadTimeRiskCount, 1);
  assert.equal(res.data.summary.lowStockCount, 1);
  assert.equal(res.data.summary.openNcrCount, 1);
  assert.equal(res.data.summary.overdueRfiCount, 1);
  assert.equal(res.data.summary.pendingApprovalCount, 2);
  assert.equal(res.data.summary.pendingApprovalAmount, 300000);
  assert.equal(res.data.summary.projectsMissingSchedule, 1);
  assert.ok(res.data.summary.criticalCount >= 3);
  assert.ok(res.data.healthScore < 70, `Expected degraded health score, got ${res.data.healthScore}`);
  assert.equal(res.data.insights[0].severity, "CRITICAL", "CRITICAL insights must sort first");
});

test("Smart Insights: detects cyclic CPM schedule cleanly without crashing", () => {
  const res = computeSmartInsights({
    projects: [
      {
        id: "p-cyc",
        code: "PRJ-CYC",
        name: "مشروع متعارض",
        status: "ACTIVE",
        contractValue: 500000,
        actualCost: 0,
        wbsCount: 2,
        boqCount: 2,
        activities: [
          { id: "a", activityCode: "A", name: "نشاط أ", durationDays: 5, progressPct: 0, leadTimeAlertDays: 0, dependencies: [{ predecessorId: "b", type: "FS", lagDays: 0 }] },
          { id: "b", activityCode: "B", name: "نشاط ب", durationDays: 5, progressPct: 0, leadTimeAlertDays: 0, dependencies: [{ predecessorId: "a", type: "FS", lagDays: 0 }] },
        ],
      },
    ],
    materials: [],
    ncrs: [],
    rfis: [],
    pendingIpcs: [],
    pendingVos: [],
  });

  assert.ok(res.data.insights.some((i) => i.category === "SCHEDULE" && i.severity === "CRITICAL"));
  assert.ok(res.data.healthScore < 100);
});
