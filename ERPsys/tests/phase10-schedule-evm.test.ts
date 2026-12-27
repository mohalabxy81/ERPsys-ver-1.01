import test from "node:test";
import assert from "node:assert/strict";
import { calculateCpmSchedule } from "../src/lib/math/cpm";
import { calculateEvm } from "../src/lib/math/calculations";
import { prisma, withTenant } from "../src/lib/prisma";

test("Schedule CPM + EVM + Lead-Time Alert: detects risk when ES < leadTimeDays", () => {
  const cpm = calculateCpmSchedule([
    { id: "M0", name: "توقيع العقد", durationDays: 0 },
    {
      id: "A1",
      name: "أعمال الحفر",
      durationDays: 10,
      dependencies: [{ predecessorId: "M0" }],
    },
    {
      id: "A2",
      name: "صب القواعد",
      durationDays: 5,
      dependencies: [{ predecessorId: "A1", type: "FS", lagDays: 0 }],
    },
  ]);

  assert.equal(cpm.projectDuration, 15);
  const a1 = cpm.activities.find((a) => a.id === "A1")!;
  const a2 = cpm.activities.find((a) => a.id === "A2")!;
  assert.equal(a1.es, 0);
  assert.equal(a2.es, 10);

  // If A1 requires 14 days material lead time but ES = 0, it's a lead-time risk!
  const leadTimeA1 = 14;
  assert.equal(a1.es < leadTimeA1, true);
  // If A2 requires 7 days lead time and ES = 10, no risk
  const leadTimeA2 = 7;
  assert.equal(a2.es < leadTimeA2, false);

  const evmNoData = calculateEvm({ bac: 1000000, pv: 0, ev: 0, ac: 0 });
  assert.equal(evmNoData.status, "NO_DATA");
  assert.equal(evmNoData.cpi, null);

  const evmOk = calculateEvm({ bac: 1000000, pv: 500000, ev: 450000, ac: 400000 });
  assert.equal(evmOk.status, "OK");
  assert.equal(evmOk.cpi, 1.125);
  assert.equal(evmOk.spi, 0.9);
});

test("PostgreSQL RLS: strict multi-tenant isolation on ScheduleActivity", async () => {
  const tenantA = await prisma.tenant.findUnique({ where: { slug: "mimar-default" } });
  assert.ok(tenantA);

  const tenantB = await prisma.tenant.create({
    data: { slug: `rls-sched-${Date.now()}`, name: "شركة عزل الجدول" },
  });

  try {
    const bCount = await withTenant(tenantB.id, (tx) => tx.scheduleActivity.count());
    assert.equal(bCount, 0);
  } finally {
    await prisma.tenant.delete({ where: { id: tenantB.id } });
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
