import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBoqLineTotal,
  calculateEvm,
  calculateRateAnalysisNetCost,
  rebarWeightPerMeter,
} from "../src/lib/math/calculations";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { signAccessToken, verifyAccessToken } from "../src/lib/auth/jwt";
import { prisma, withTenant } from "../src/lib/prisma";

test("Golden Math: rebar weight per meter (d^2 / 162)", () => {
  assert.equal(rebarWeightPerMeter(16), 1.5802);
  assert.throws(() => rebarWeightPerMeter(0));
  assert.throws(() => rebarWeightPerMeter(-12));
});

test("Golden Math: RateAnalysis net cost with waste applied once", () => {
  assert.equal(calculateRateAnalysisNetCost(1.05, 200, 0.05), 220.5);
  assert.equal(calculateBoqLineTotal("3.335", "10"), 33.35);
});

test("Golden Math: EVM calculations and NO_DATA guard", () => {
  const res = calculateEvm({ bac: 1000, pv: 500, ev: 400, ac: 450 });
  assert.equal(res.status, "OK");
  assert.equal(res.cv, -50);
  assert.equal(res.sv, -100);
  assert.equal(res.cpi, 0.8889);
  assert.equal(res.spi, 0.8);
  assert.equal(res.eac, 1125);
  assert.equal(res.vac, -125);

  const empty = calculateEvm({ bac: 1000, pv: 0, ev: 0, ac: 0 });
  assert.equal(empty.status, "NO_DATA");
  assert.equal(empty.cpi, null);
  assert.equal(empty.spi, null);
});

test("Security: scrypt password hashing and verification", () => {
  const hash = hashPassword("Admin@1234");
  assert.equal(verifyPassword("Admin@1234", hash), true);
  assert.equal(verifyPassword("WrongPass", hash), false);
});

test("Security: JWT sign and verify round-trip", async () => {
  const token = await signAccessToken({
    sub: "user-123",
    tenantId: "11111111-1111-1111-1111-111111111111",
    roleId: "role-1",
    roleName: "SystemAdmin",
    email: "admin@erpsys.local",
  });
  const decoded = await verifyAccessToken(token);
  assert.equal(decoded.sub, "user-123");
  assert.equal(decoded.tenantId, "11111111-1111-1111-1111-111111111111");
  assert.equal(decoded.roleName, "SystemAdmin");
});

test("PostgreSQL RLS: strict multi-tenant isolation on Project table", async () => {
  const tenantA = await prisma.tenant.findUnique({ where: { slug: "mimar-default" } });
  assert.ok(tenantA, "Default tenant must exist");

  // Querying without tenant context must return 0 rows due to FORCE ROW LEVEL SECURITY
  const noTenantProjects = await prisma.project.findMany();
  assert.equal(noTenantProjects.length, 0);

  // Create isolated temporary Party + Project for Tenant A (safe even on a freshly cleaned DB)
  const tempSuffix = Date.now().toString(36);
  const { tempParty, tempProject } = await withTenant(tenantA.id, async (tx) => {
    const pty = await tx.party.create({
      data: {
        tenantId: tenantA.id,
        type: "CLIENT",
        code: `RLS-C-${tempSuffix}`,
        name: "عميل اختبار العزل المؤقت",
        createdBy: "rls-test",
        updatedBy: "rls-test",
      },
    });
    const prj = await tx.project.create({
      data: {
        tenantId: tenantA.id,
        clientId: pty.id,
        code: `RLS-P-${tempSuffix}`,
        name: "مشروع اختبار العزل المؤقت",
        contractValue: 0,
        createdBy: "rls-test",
        updatedBy: "rls-test",
      },
    });
    return { tempParty: pty, tempProject: prj };
  });

  // Create isolated Tenant B and verify 0 cross-tenant visibility
  const tenantB = await prisma.tenant.create({
    data: {
      slug: `rls-test-${Date.now()}`,
      name: "شركة اختبار العزل",
    },
  });

  try {
    // Tenant A sees its own project
    const tenantAProjects = await withTenant(tenantA.id, (tx) =>
      tx.project.findMany({ where: { id: tempProject.id } })
    );
    assert.equal(tenantAProjects.length, 1);

    // Querying without tenant context must return 0 rows due to FORCE ROW LEVEL SECURITY
    const noTenantCheck = await prisma.project.findMany({ where: { id: tempProject.id } });
    assert.equal(noTenantCheck.length, 0);

    // Tenant B sees 0 of Tenant A's projects
    const tenantBProjects = await withTenant(tenantB.id, (tx) =>
      tx.project.findMany({ where: { id: tempProject.id } })
    );
    assert.equal(tenantBProjects.length, 0);
  } finally {
    await withTenant(tenantA.id, async (tx) => {
      await tx.project.deleteMany({ where: { id: tempProject.id } });
      await tx.party.deleteMany({ where: { id: tempParty.id } });
    });
    await prisma.tenant.delete({ where: { id: tenantB.id } });
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
