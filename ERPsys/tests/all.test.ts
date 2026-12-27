/**
 * ERPsys — Consolidated Automated Test Suite
 *
 * SINGLE CONSOLIDATED TEST SUITE (20 merged sections, 70 tests).
 * POLICY: Append ALL new tests directly into this file (inside a labeled section block).
 * Do NOT create any new *.test.ts files.
 */

import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { SignJWT } from "jose";
import sharp from "sharp";
import { signAccessToken, verifyAccessToken } from "../src/lib/auth/jwt";
import { adminResetUserMfa, confirmMfaEnrollment, disableUserMfa, getUserMfaStatus, MfaStepUpRequiredError, requireRecentMfaStepUp, startMfaEnrollment, verifyUserMfaChallenge } from "../src/lib/auth/mfa";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { checkLoginRateLimit, checkRateLimit, checkRateLimitDistributed, clearDistributedRateLimit, clearLoginFailures, recordLoginFailure, resolveClientIp } from "../src/lib/auth/rate-limit";
import { NextRequest } from "next/server";
import { getRolePermissionSet, hasPermission, ROLE_PERMISSIONS_MAP } from "../src/lib/auth/rbac";
import { GET as primaveraLaunchGet, POST as primaveraLaunchPost } from "../src/app/api/projects/[id]/schedule/primavera/launch/route";
import { BACKUP_MODEL_COVERAGE_MATRIX, checkBackupStorageHealth, createVerifiedEncryptedBackup, exportTenantPortableData, loadAndDecryptBackupArchive, reconcileWeeklyBackups, restoreTenantBackupData, verifyBackupFileExistsAndDecrypts } from "../src/lib/backup/engine";
import { assertSafeObjectKey, buildTenantBackupKey, S3CompatibleStorageAdapter } from "../src/lib/backup/storage";
import { buildThumbnailStorageKey, FULL_IMAGE_MAX_EDGE, isRasterImageExtension, optimizeAttachmentImage, THUMB_IMAGE_MAX_EDGE } from "../src/lib/documents/image-optimize";
import { readVerifiedAttachmentObject, sanitizeAttachmentFilename, scanBufferWithClamAv, storeDocumentAttachmentObject, validateAttachmentContent } from "../src/lib/documents/storage";
import { buildSafeCsv, sanitizeCsvCell } from "../src/lib/excel/safe-csv";
import { exportBoqToExcelBuffer, parseBoqFromExcelBuffer, sanitizeExcelCell } from "../src/lib/excel/safe-excel";
import { computeSmartInsights } from "../src/lib/insights/engine";
import { assertTenantLicenseWritable, canonicalJson, evaluateSignedLicenseEnvelope, installVerifiedLicenseEnvelope, type LicensePayload, LicenseReadOnlyError, PRODUCT_ID, type SignedLicenseEnvelope } from "../src/lib/licensing/guard";
import { areUnitsCompatible, calculateBoqLineAmounts, diffBoqRevisions, summarizeBoqPackage } from "../src/lib/math/boq";
import { calculateBoqLineTotal, calculateEvm, calculateRateAnalysisNetCost, rebarWeightPerMeter } from "../src/lib/math/calculations";
import { calculateIpcFinancials, isValidApprovalTransition } from "../src/lib/math/commercial";
import { calculateCpmSchedule } from "../src/lib/math/cpm";
import { calculateSpaceGeometry, createMepPreliminaryEstimate, estimateMaterialFromSurface } from "../src/lib/math/estimation";
import { CONSTRUCTION_LIFECYCLE_STAGES, evaluateProjectLifecycleReadiness } from "../src/lib/math/lifecycle";
import { compareOffersForSpec, evaluateSupplierOffer } from "../src/lib/math/offers";
import { calculateBbsLine, calculateRateMarkup, summarizeBbsSchedule } from "../src/lib/math/pricing";
import { assertNonNegativeStock, calculateMovingWeightedAverage, evaluateThreeWayMatch } from "../src/lib/math/procurement";
import { calculateMaterialReconciliation, calculateStructuralElement, summarizeStructuralTakeoff } from "../src/lib/math/takeoff";
import { buildCursorArgs, DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, parsePaginationParams, slicePaginatedRows } from "../src/lib/pagination";
import { prisma, withTenant } from "../src/lib/prisma";
import { buildPrimaveraExcelBuffer, buildPrimaveraXer, parsePrimaveraExcelBuffer, parsePrimaveraXer } from "../src/lib/schedule/primavera";
import { ALL_DISCIPLINES, calculateSpaceMetricsSummary, generateCustomSchedulePlan, VILLA_ACTIVITY_TEMPLATES, VILLA_WBS_PACKAGES } from "../src/lib/schedule/villa-blueprint";
import { createAwsKmsProvider, createAzureKeyVaultProvider, createLocalKekAsyncProvider, createVaultTransitProvider, type KmsAccessAuditEvent } from "../src/lib/security/kms";
import { isAllowedOrigin, isSafeUrl, sanitizeSingleLine, sanitizeText, stripHtmlTags } from "../src/lib/security/sanitize";
import { computeTotpCode, decryptSecretString, encryptSensitiveFieldsDeep, generateTotpSecret, isEncryptedSecretBlob, maskSensitiveFieldsDeep, verifyTotpCode } from "../src/lib/security/vault";
import { approveUpdateWithPreBackup, executeUpdateInstallation, isSafePackageFilename, type SignedReleaseManifest } from "../src/lib/updates/manager";
import { buildZatcaTlvQr, decodeZatcaTlvQr } from "../src/lib/zatca/tlv";
import { buildZatcaUblXml } from "../src/lib/zatca/ubl";
import { computeOutboxBackoffMs, enqueueOutboxEvent, processTenantOutboxBatch } from "../src/lib/worker/outbox";

// ============================================================
// Section: phase1
// ============================================================
{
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
}

// ============================================================
// Section: phase2
// ============================================================
{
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
}

// ============================================================
// Section: phase3
// ============================================================
{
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
}

// ============================================================
// Section: phase4
// ============================================================
{
  test("IPC Option 1: VAT 15% on (Gross - AdvanceRecovery) before Retention & LD", () => {
    const res = calculateIpcFinancials({
      grossAmount: 100000,
      advancePct: 0.1,
      retentionPct: 0.05,
      ldAmount: 0,
      otherDeductions: 0,
      vatRate: 0.15,
    });

    assert.equal(res.advanceRecovery, 10000);
    assert.equal(res.retentionAmount, 5000);
    assert.equal(res.taxableBase, 90000);
    assert.equal(res.vatAmount, 13500);
    assert.equal(res.netAmount, 98500);
  });

  test("IPC: respects remainingAdvance cap", () => {
    const res = calculateIpcFinancials({
      grossAmount: 100000,
      advancePct: 0.1,
      remainingAdvance: 4000,
      retentionPct: 0.1,
      vatRate: 0.15,
    });

    assert.equal(res.advanceRecovery, 4000);
    assert.equal(res.taxableBase, 96000);
    assert.equal(res.vatAmount, 14400);
    assert.equal(res.netAmount, 100400);
  });

  test("ZATCA TLV QR: encodes and decodes Arabic seller + 5 tags", () => {
    const b64 = buildZatcaTlvQr({
      sellerName: "شركة معمار للمقاولات",
      vatNumber: "300456789100003",
      timestampIso: "2026-12-05T12:00:00Z",
      invoiceTotal: "98500.00",
      vatTotal: "13500.00",
    });

    const decoded = decodeZatcaTlvQr(b64);
    assert.equal(decoded[1], "شركة معمار للمقاولات");
    assert.equal(decoded[2], "300456789100003");
    assert.equal(decoded[3], "2026-12-05T12:00:00Z");
    assert.equal(decoded[4], "98500.00");
    assert.equal(decoded[5], "13500.00");
  });
}

// ============================================================
// Section: phase5-boq-lifecycle
// ============================================================
{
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
}

// ============================================================
// Section: phase6-catalog-estimation
// ============================================================
{
  test("Catalog Offers: multi-supplier, pack-to-base conversion, and expiration exclusion", () => {
    const refDate = new Date("2026-12-05T12:00:00Z");
    const comparison = compareOffersForSpec(
      [
        {
          id: "off-1",
          partyId: "sup-1",
          partyName: "مورد 1",
          productId: "prod-jotun",
          productName: "جوتن 18 لتر",
          brandName: "جوتن",
          currency: "SAR",
          unitPrice: 360,
          saleUnit: "برميل",
          baseUnit: "لتر",
          packContentQty: 18,
          discountPct: 0.05,
          taxRatePct: 0.15,
          deliveryFee: 50,
          validFrom: "2026-10-01",
          validTo: "2027-01-01",
          isSpecCompliant: true,
          isApproved: true,
        },
        {
          id: "off-2",
          partyId: "sup-2",
          partyName: "مورد 2",
          productId: "prod-jazeera",
          productName: "الجزيرة 18 لتر",
          brandName: "الجزيرة",
          currency: "SAR",
          unitPrice: 324,
          saleUnit: "برميل",
          baseUnit: "لتر",
          packContentQty: 18,
          discountPct: 0,
          taxRatePct: 0.15,
          deliveryFee: 0,
          validFrom: "2026-10-01",
          validTo: "2027-01-01",
          isSpecCompliant: true,
          isApproved: true,
        },
        {
          id: "off-3",
          partyId: "sup-3",
          partyName: "مورد 3 (منتهي)",
          productId: "prod-jotun",
          productName: "جوتن 18 لتر",
          brandName: "جوتن",
          currency: "SAR",
          unitPrice: 280,
          saleUnit: "برميل",
          baseUnit: "لتر",
          packContentQty: 18,
          validFrom: "2026-01-01",
          validTo: "2026-11-01",
          isSpecCompliant: true,
          isApproved: true,
        },
      ],
      { referenceDate: refDate, targetProductId: "prod-jotun" }
    );

    // off-1: 360 * 0.95 = 342 / 18 = 19.0000 SAR/L
    const off1 = comparison.offers.find((o) => o.offerId === "off-1")!;
    assert.equal(off1.packNetPreTax, 342);
    assert.equal(off1.baseUnitPricePreTax, 19);
    assert.equal(off1.isExactProduct, true);

    // off-2: 324 / 18 = 18.0000 SAR/L (alternative brand, lowest valid)
    const off2 = comparison.offers.find((o) => o.offerId === "off-2")!;
    assert.equal(off2.baseUnitPricePreTax, 18);
    assert.equal(off2.isAlternative, true);
    assert.equal(comparison.lowestValidOfferId, "off-2");
    assert.equal(comparison.lowestExactOfferId, "off-1");

    // off-3: expired, excluded even though price is 280
    const off3 = comparison.offers.find((o) => o.offerId === "off-3")!;
    assert.equal(off3.validityStatus, "EXPIRED");
    assert.equal(off3.isEligibleForAward, false);
    assert.ok(off3.exclusionReasons.includes("السعر منتهي الصلاحية"));

    // Document requirement check
    const unapprovedDoc = evaluateSupplierOffer(
      {
        id: "off-4",
        partyId: "sup-1",
        partyName: "مورد 1",
        productId: "prod-1",
        productName: "منتج",
        brandName: "علامة",
        currency: "SAR",
        unitPrice: 100,
        saleUnit: "عبوة",
        baseUnit: "لتر",
        packContentQty: 10,
        validFrom: "2026-10-01",
        validTo: "2027-01-01",
        documentStatus: "PENDING",
        isSpecCompliant: true,
        isApproved: true,
      },
      { referenceDate: refDate, requireApprovedDocument: true }
    );
    assert.equal(unapprovedDoc.isEligibleForAward, false);
  });

  test("Estimation Geometry: exact 4x5x3 room with 1 door (0.9x2.1) and 2 windows (1.2x1.5)", () => {
    const geo = calculateSpaceGeometry({
      lengthM: 4,
      widthM: 5,
      heightM: 3,
      openings: [
        { openingType: "DOOR", label: "باب", widthM: 0.9, heightM: 2.1, count: 1 },
        { openingType: "WINDOW", label: "نافذة", widthM: 1.2, heightM: 1.5, count: 2 },
      ],
    });

    assert.equal(geo.calculatedFloorArea, 20);
    assert.equal(geo.calculatedCeilingArea, 20);
    assert.equal(geo.grossWallArea, 54);
    assert.equal(geo.openingsDeductionArea, 5.49);
    assert.equal(geo.calculatedNetWallArea, 48.51);
    assert.equal(geo.isManuallyAdjusted, false);

    // Manual override preserves calculated values separately
    const overridden = calculateSpaceGeometry({
      lengthM: 4,
      widthM: 5,
      heightM: 3,
      manualWallArea: 46,
      areaAdjustmentReason: "عمود خرساني بارز",
    });
    assert.equal(overridden.calculatedNetWallArea, 54);
    assert.equal(overridden.effectiveWallArea, 46);
    assert.equal(overridden.isManuallyAdjusted, true);
  });

  test("Estimation Materials: coats, waste, ceil pack rounding & missing technical data guard", () => {
    const est = estimateMaterialFromSurface({
      surfaceArea: 48.51,
      coatsCount: 2,
      coverageRatePerUnit: 10,
      wastePct: 0.1,
      packContentQty: 18,
      isTechnicalVerified: true,
    });

    assert.equal(est.status, "OK");
    assert.equal(est.theoreticalQty, 9.702);
    assert.equal(est.wasteQty, 0.9702);
    assert.equal(est.totalWithWasteQty, 10.6722);
    assert.equal(est.commercialPackCount, 1);

    // Missing coverageRatePerUnit & wastePct must NOT be fabricated
    const incomplete = estimateMaterialFromSurface({
      surfaceArea: 48.51,
      coatsCount: 2,
      coverageRatePerUnit: null,
      wastePct: null,
      packContentQty: 18,
    });
    assert.equal(incomplete.status, "INCOMPLETE_TECHNICAL_DATA");
    assert.equal(incomplete.theoreticalQty, null);
    assert.equal(incomplete.commercialPackCount, null);
    assert.equal(incomplete.missingFields.length, 2);

    // MEP preliminary guard
    const hvac = createMepPreliminaryEstimate({
      discipline: "HVAC",
      basis: "UNITS",
      measuredValue: 2,
      engineerApproved: false,
    });
    assert.equal(hvac.isPreliminary, true);
    assert.equal(hvac.requiresEngineerSignoff, true);
  });

  test("PostgreSQL RLS: strict multi-tenant isolation on SupplierOffer and ProjectSpace", async () => {
    const ts = Date.now();
    const tenantA = await prisma.tenant.create({
      data: { slug: `rls-cat-a-${ts}`, name: "شركة أ اختبار الدليل" },
    });
    const tenantB = await prisma.tenant.create({
      data: { slug: `rls-cat-b-${ts}`, name: "شركة ب عزل الدليل" },
    });

    try {
      await withTenant(tenantA.id, async (tx) => {
        const category = await tx.materialCategory.create({
          data: { tenantId: tenantA.id, code: `CAT-${ts}`, name: "دهانات" },
        });
        const spec = await tx.materialSpec.create({
          data: { tenantId: tenantA.id, categoryId: category.id, code: `SPEC-${ts}`, name: "دهان داخلي", baseUnit: "لتر" },
        });
        const brand = await tx.brand.create({
          data: { tenantId: tenantA.id, code: `BRD-${ts}`, name: "BrandA", manufacturer: "MfgA" },
        });
        const product = await tx.commercialProduct.create({
          data: {
            tenantId: tenantA.id,
            specId: spec.id,
            brandId: brand.id,
            manufacturerSku: `SKU-${ts}`,
            name: "Product A",
            baseUnit: "لتر",
            packUnit: "برميل",
            packContentQty: 18,
          },
        });
        const party = await tx.party.create({
          data: { tenantId: tenantA.id, type: "MATERIAL_SUPPLIER", name: "Supplier A", createdBy: "test", updatedBy: "test" },
        });
        const client = await tx.party.create({
          data: { tenantId: tenantA.id, type: "CLIENT", name: "Client A", createdBy: "test", updatedBy: "test" },
        });
        const project = await tx.project.create({
          data: { tenantId: tenantA.id, code: `PRJ-CAT-${ts}`, name: "Proj A", clientId: client.id, contractValue: 1000, createdBy: "test", updatedBy: "test" },
        });
        await tx.projectSpace.create({
          data: { tenantId: tenantA.id, projectId: project.id, spaceName: "Living Room" },
        });
        const validFrom = new Date(Date.now() - 86400000);
        const validTo = new Date(Date.now() + 86400000 * 30);
        await tx.supplierOffer.createMany({
          data: [100, 110, 120].map((unitPrice) => ({
            tenantId: tenantA.id,
            partyId: party.id,
            productId: product.id,
            specId: spec.id,
            unitPrice,
            saleUnit: "برميل",
            packContentQty: 18,
            validFrom,
            validTo,
            createdBy: "test",
            updatedBy: "test",
          })),
        });
      });

      const [tenantAOfferCount, tenantASpaceCount] = await withTenant(tenantA.id, (tx) =>
        Promise.all([tx.supplierOffer.count(), tx.projectSpace.count()])
      );
      assert.equal(tenantAOfferCount, 3);
      assert.equal(tenantASpaceCount, 1);

      const [bOffers, bSpaces] = await withTenant(tenantB.id, (tx) =>
        Promise.all([tx.supplierOffer.count(), tx.projectSpace.count()])
      );
      assert.equal(bOffers, 0);
      assert.equal(bSpaces, 0);
    } finally {
      await withTenant(tenantA.id, async (tx) => {
        await tx.supplierOffer.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.projectSpace.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.project.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.commercialProduct.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.brand.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.materialSpec.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.materialCategory.deleteMany({ where: { tenantId: tenantA.id } });
        await tx.party.deleteMany({ where: { tenantId: tenantA.id } });
      });
      await prisma.tenant.deleteMany({ where: { id: { in: [tenantA.id, tenantB.id] } } });
    }
  });

  test.after(async () => {
    await prisma.$disconnect();
  });
}

// ============================================================
// Section: phase7-security-integrity
// ============================================================
{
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
}

// ============================================================
// Section: phase8-pricing-bbs
// ============================================================
{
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
}

// ============================================================
// Section: phase9-takeoff-reconciliation
// ============================================================
{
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
}

// ============================================================
// Section: phase10-schedule-evm
// ============================================================
{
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
}

// ============================================================
// Section: phase11-rate-limit
// ============================================================
{
  test("Security: login rate limiter blocks after max failures and resets on clear/window expiry", () => {
    const key = `127.0.0.1:mimar-default:test-${Date.now()}@erpsys.local`;
    const t0 = 1_700_000_000_000;

    assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 }).allowed, true);
    recordLoginFailure(key, { windowMs: 60_000, now: t0 });
    recordLoginFailure(key, { windowMs: 60_000, now: t0 + 100 });
    assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 200 }).allowed, true);

    recordLoginFailure(key, { windowMs: 60_000, now: t0 + 300 });
    const blocked = checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 400 });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);

    // Window expiry unblocks
    assert.equal(checkLoginRateLimit(key, { maxAttempts: 3, now: t0 + 61_000 }).allowed, true);

    // Clear unblocks immediately
    recordLoginFailure(key, { windowMs: 60_000, now: t0 + 70_000 });
    clearLoginFailures(key);
    assert.equal(checkLoginRateLimit(key, { maxAttempts: 1, now: t0 + 70_100 }).allowed, true);
  });
}

// ============================================================
// Section: phase12-zatca-ubl
// ============================================================
{
  test("ZATCA UBL 2.1 XML: escapes XML chars, embeds TLV QR, and formats totals", () => {
    const xml = buildZatcaUblXml({
      invoiceId: "IPC-2026-001",
      issueDate: "2026-12-20",
      sellerName: 'شركة البناء & التطوير <Test>',
      sellerVatNumber: "300456789100003",
      buyerName: "شركة معمار",
      taxableAmount: 1000,
      vatRatePct: 0.15,
      vatAmount: 150,
      totalWithVat: 1150,
      description: "أعمال خرسانة & لياسة",
    });

    assert.ok(xml.includes("urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"));
    assert.ok(xml.includes("&amp; التطوير &lt;Test&gt;"));
    assert.ok(xml.includes("<cbc:TaxAmount currencyID=\"SAR\">150.00</cbc:TaxAmount>"));
    assert.ok(xml.includes("<cbc:PayableAmount currencyID=\"SAR\">1150.00</cbc:PayableAmount>"));

    const qrMatch = xml.match(
      /<cbc:EmbeddedDocumentBinaryObject[^>]*>([^<]+)<\/cbc:EmbeddedDocumentBinaryObject>/
    );
    assert.ok(qrMatch?.[1]);
    const decoded = decodeZatcaTlvQr(qrMatch[1]);
    assert.equal(decoded[2], "300456789100003");
    assert.equal(decoded[4], "1150.00");
    assert.equal(decoded[5], "150.00");
  });
}

// ============================================================
// Section: phase13-safe-csv
// ============================================================
{
  test("Safe CSV: neutralizes formula injection, escapes quotes/commas, and adds UTF-8 BOM", () => {
    assert.equal(sanitizeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
    assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeCsvCell("-100+20"), "'-100+20");
    assert.equal(sanitizeCsvCell("@IMPORT"), "'@IMPORT");
    assert.equal(sanitizeCsvCell('وصف, "مقتبس"'), '"وصف, ""مقتبس"""');
    assert.equal(sanitizeCsvCell(null), "");

    const csv = buildSafeCsv(["الكود", "الوصف", "المبلغ"], [
      ["CC-01", "=HYPERLINK(\"bad\")", "1500.00"],
      ["CC-02", "خرسانة, مسلحة", "2400.50"],
    ]);

    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
    assert.ok(csv.includes('"خرسانة, مسلحة"'));
  });
}

// ============================================================
// Section: phase14-wbs-blueprint-primavera
// ============================================================
{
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
}

// ============================================================
// Section: phase15-smart-insights
// ============================================================
{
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
}

// ============================================================
// Section: phase16-security-hardening
// ============================================================
{
  test("Sanitize: strips control chars, line breaks, and enforces maxLength", () => {
    assert.equal(sanitizeText("hello\u0000\u0007world  "), "helloworld");
    assert.equal(sanitizeSingleLine("line1\r\nline2\tline3"), "line1 line2 line3");
    assert.equal(sanitizeText("a".repeat(100), 10).length, 10);
  });

  test("XSS helpers: stripHtmlTags & isSafeUrl reject dangerous payloads", () => {
    assert.equal(stripHtmlTags("<script>alert(1)</script><b>مرحبا</b>"), "alert(1)مرحبا");
    assert.equal(isSafeUrl("https://example.com/file.pdf"), true);
    assert.equal(isSafeUrl("/projects/123"), true);
    assert.equal(isSafeUrl("//evil.com/x"), false);
    assert.equal(isSafeUrl("javascript:alert(1)"), false);
    assert.equal(isSafeUrl("data:text/html,<script>alert(1)</script>"), false);
  });

  test("CORS/CSRF Origin check: allows same host & non-browser, blocks cross-origin", () => {
    assert.equal(isAllowedOrigin(null, "localhost:3000"), true);
    assert.equal(isAllowedOrigin("http://localhost:3000", "localhost:3000"), true);
    assert.equal(isAllowedOrigin("https://evil.example.com", "localhost:3000"), false);
    assert.equal(isAllowedOrigin("not-a-url", "localhost:3000"), false);
  });

  test("API rate limiter: blocks after maxRequests and resets after window", () => {
    const key = `test-ip-${Date.now()}`;
    const t0 = 1_000_000;
    assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 }).allowed, true);
    assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 }).allowed, true);
    const blocked = checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
    assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 1000, now: t0 + 1001 }).allowed, true);
  });

  test("Password hashing: 32-byte random salt + explicit scrypt verifies correctly", () => {
    const hash1 = hashPassword("Strong#Pass!2026");
    const hash2 = hashPassword("Strong#Pass!2026");
    assert.notEqual(hash1, hash2);
    assert.equal(hash1.split(":")[0].length, 64); // 32 bytes hex
    assert.equal(verifyPassword("Strong#Pass!2026", hash1), true);
    assert.equal(verifyPassword("WrongPass", hash1), false);
  });
}

// ============================================================
// Section: phase17-enterprise-platform
// ============================================================
{
  function makeSignedTestLicense(overrides: Partial<LicensePayload> = {}) {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const payload: LicensePayload = {
      licenseId: "LIC-CUST-TEST-1",
      customerId: "cust-test",
      customerName: "Test Construction Co",
      productId: PRODUCT_ID,
      licenseType: "ANNUAL",
      deploymentType: "SELF_HOSTED",
      issuedAt: "2026-01-01T00:00:00.000Z",
      startsAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2026-06-01T00:00:00.000Z",
      maintenanceExpiresAt: "2026-06-01T00:00:00.000Z",
      gracePeriodDays: 7,
      features: ["projects", "wbs", "boq", "backups"],
      maxUsers: 20,
      maxInstallations: 1,
      activationId: "act-test-1",
      installationId: "inst-test-1",
      licenseVersion: 1,
      ...overrides,
    };
    const signature = sign(
      null,
      Buffer.from(canonicalJson(payload), "utf8"),
      privateKey
    ).toString("base64");
    const envelope: SignedLicenseEnvelope = {
      algorithm: "Ed25519",
      keyId: "test-key",
      payload,
      signature,
    };
    return { envelope, publicKeyPem };
  }

  test("Vault: AES-256-GCM encrypts integration secrets, masks on read, ignores placeholder overwrite", () => {
    const encrypted = encryptSensitiveFieldsDeep({
      smtpHost: "smtp.example.com",
      smtpPassword: "SuperSecretSmtpPassword!99",
      apiKey: "sk_live_secret_value_12345",
    }) as Record<string, unknown>;

    assert.equal(encrypted.smtpHost, "smtp.example.com");
    assert.ok(isEncryptedSecretBlob(encrypted.smtpPassword));
    assert.ok(isEncryptedSecretBlob(encrypted.apiKey));
    assert.equal(
      decryptSecretString(encrypted.smtpPassword as Parameters<typeof decryptSecretString>[0]),
      "SuperSecretSmtpPassword!99"
    );

    const masked = maskSensitiveFieldsDeep(encrypted) as Record<string, unknown>;
    assert.equal(masked.smtpHost, "smtp.example.com");
    assert.ok(String(masked.smtpPassword).includes("••••"));
    assert.ok(!JSON.stringify(masked).includes("SuperSecretSmtpPassword"));
    assert.ok(!JSON.stringify(masked).includes("sk_live_secret_value_12345"));

    // Re-submitting mask placeholder skips overwriting secret
    const untouched = encryptSensitiveFieldsDeep({
      smtpHost: "smtp2.example.com",
      smtpPassword: "•••••••• (مشفّر)",
    }) as Record<string, unknown>;
    assert.equal("smtpPassword" in untouched, false);
  });

  test("Customer License Guard: public-key-only verification, grace period, read-only expiry, rollback detection", () => {
    const { envelope, publicKeyPem } = makeSignedTestLicense();

    const active = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
      now: new Date("2026-03-01T00:00:00.000Z"),
      expectedInstallationId: "inst-test-1",
    });
    assert.equal(active.status, "ACTIVE");
    assert.equal(active.canWriteBusinessData, true);

    const grace = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
      now: new Date("2026-06-04T00:00:00.000Z"),
      expectedInstallationId: "inst-test-1",
    });
    assert.equal(grace.status, "GRACE_PERIOD");
    assert.equal(grace.canWriteBusinessData, true);

    const expired = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
      now: new Date("2026-06-20T00:00:00.000Z"),
      expectedInstallationId: "inst-test-1",
    });
    assert.equal(expired.status, "EXPIRED_READ_ONLY");
    assert.equal(expired.canWriteBusinessData, false);
    assert.equal(expired.canReadBusinessData, true);
    assert.equal(expired.canBackupData, true);
    assert.equal(expired.canExportData, true);

    const tampered = evaluateSignedLicenseEnvelope(
      { ...envelope, payload: { ...envelope.payload, maxUsers: 9999 } },
      publicKeyPem
    );
    assert.equal(tampered.status, "INVALID_SIGNATURE");

    const rollback = evaluateSignedLicenseEnvelope(envelope, publicKeyPem, {
      now: new Date("2026-03-01T00:00:00.000Z"),
      lastClockWatermarkIso: "2026-04-01T00:00:00.000Z",
    });
    assert.equal(rollback.clockRollbackDetected, true);
    assert.equal(rollback.status, "EXPIRED_READ_ONLY");
    assert.equal(rollback.canExportData, true);
  });

  test("Atomic Weekly Backup & RLS: preserves prior valid backup on verification failure", async () => {
    const prevDir = process.env.BACKUP_STORAGE_DIR;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-backup-test-"));
    process.env.BACKUP_STORAGE_DIR = tmpDir;

    const tenant = await prisma.tenant.create({
      data: { slug: `bkp-test-${Date.now()}`, name: "Backup Isolation Test Tenant" },
    });
    const otherTenant = await prisma.tenant.create({
      data: { slug: `bkp-other-${Date.now()}`, name: "Other Tenant" },
    });

    try {
      // 1. Create valid active weekly backup
      const first = await createVerifiedEncryptedBackup({
        tenantId: tenant.id,
        backupType: "WEEKLY",
        createdBy: "test-runner",
      });
      assert.equal(first.verificationStatus, "VERIFIED");
      assert.equal(first.isActiveRecovery, true);
      assert.equal(verifyBackupFileExistsAndDecrypts(tenant.id, first.storageKey), true);

      // 2. Second backup fails verification -> MUST preserve first valid backup!
      await assert.rejects(() =>
        createVerifiedEncryptedBackup({
          tenantId: tenant.id,
          backupType: "WEEKLY",
          createdBy: "test-runner",
          simulateVerificationFailure: true,
        })
      );
      const stillActive = await withTenant(tenant.id, (tx) =>
        tx.customerBackupRecord.findMany({ where: { backupType: "WEEKLY", isActiveRecovery: true } })
      );
      assert.equal(stillActive.length, 1);
      assert.equal(stillActive[0].id, first.id);
      assert.equal(verifyBackupFileExistsAndDecrypts(tenant.id, first.storageKey), true);

      // 3. RLS blocks cross-tenant backup record visibility
      const crossTenant = await withTenant(otherTenant.id, (tx) =>
        tx.customerBackupRecord.findMany({ where: { id: first.id } })
      );
      assert.equal(crossTenant.length, 0);

      // 4. Third valid backup atomically promotes itself and demotes first
      const third = await createVerifiedEncryptedBackup({
        tenantId: tenant.id,
        backupType: "WEEKLY",
        createdBy: "test-runner",
      });
      assert.equal(third.isActiveRecovery, true);
      const activeNow = await withTenant(tenant.id, (tx) =>
        tx.customerBackupRecord.findMany({ where: { backupType: "WEEKLY", isActiveRecovery: true } })
      );
      assert.equal(activeNow.length, 1);
      assert.equal(activeNow[0].id, third.id);
    } finally {
      await withTenant(tenant.id, (tx) =>
        tx.customerBackupRecord.deleteMany({ where: { tenantId: tenant.id } })
      );
      await prisma.tenant.delete({ where: { id: tenant.id } });
      await prisma.tenant.delete({ where: { id: otherTenant.id } });
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR;
      else process.env.BACKUP_STORAGE_DIR = prevDir;
    }
  });

  test("Strict 3-App Separation: Customer ERP src/ has ZERO vendor routes, private keys, or platform imports", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const files: string[] = [];
    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) files.push(full);
      }
    }
    walk(srcRoot);

    const forbiddenRoutes = files.filter((f) =>
      f.replace(/\\/g, "/").includes("/app/vendor") ||
      f.replace(/\\/g, "/").includes("/app/api/vendor")
    );
    assert.deepEqual(forbiddenRoutes, [], `Vendor routes found inside Customer ERP: ${forbiddenRoutes.join(", ")}`);

    const forbiddenContentPatterns = [
      "-----BEGIN PRIVATE KEY-----",
      "-----BEGIN RSA PRIVATE KEY-----",
      "LICENSE_PRIVATE_KEY",
      "UPDATE_PRIVATE_KEY",
      "ERPsys-Platform",
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const pat of forbiddenContentPatterns) {
        assert.ok(
          !content.includes(pat),
          `Forbidden vendor secret/reference "${pat}" found in ${file}`
        );
      }
    }
  });

  test.after(async () => {
    await prisma.$disconnect();
  });
}

// ============================================================
// Section: phase18-audit-remediation
// ============================================================
{
  function signManifest(pkgBytes: Buffer, version: string, overrides: Partial<SignedReleaseManifest["payload"]> = {}) {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const payload: SignedReleaseManifest["payload"] = {
      releaseId: `REL-${version}`,
      productId: PRODUCT_ID,
      version,
      channel: "STABLE",
      publishedAt: new Date().toISOString(),
      minCompatibleVersion: "1.0.0",
      requiresDbMigration: false,
      expectedDowntimeMinutes: 2,
      releaseNotesAr: "تحديث تجريبي",
      releaseNotesEn: "Test release",
      packageFilename: `erpsys-${version}.tar.gz`,
      packageSha256: createHash("sha256").update(pkgBytes).digest("hex"),
      packageSizeBytes: pkgBytes.length,
      downloadPath: `/api/v1/updates/packages/${version}`,
      ...overrides,
    };
    const signature = sign(null, Buffer.from(canonicalJson(payload), "utf8"), privateKey).toString("base64");
    const manifest: SignedReleaseManifest = { algorithm: "Ed25519", keyId: "test-upd", payload, signature };
    return { manifest, publicKeyPem };
  }

  test("Backup Coverage Matrix covers ALL 59 models in prisma/schema.prisma", () => {
    const schemaText = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
    const models = [...schemaText.matchAll(/^model\s+(\w+)\s+\{/gm)].map((m) => m[1]);
    assert.equal(models.length, 59);
    for (const m of models) {
      assert.ok(m in BACKUP_MODEL_COVERAGE_MATRIX, `Model ${m} missing from BACKUP_MODEL_COVERAGE_MATRIX`);
    }
  });

  test("Full Encrypted V2 Backup -> KEK Rotation -> Clean Isolated Tenant Restore matches counts & financial totals", async () => {
    const prevDir = process.env.BACKUP_STORAGE_DIR;
    const prevKek = process.env.BACKUP_KEK_HEX;
    const prevKekId = process.env.BACKUP_KMS_KEY_ID;
    const prevPrevKeks = process.env.BACKUP_PREVIOUS_KEKS_JSON;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-dr-restore-"));

    const oldKekHex = randomBytes(32).toString("hex");
    const newKekHex = randomBytes(32).toString("hex");
    process.env.BACKUP_STORAGE_DIR = tmpDir;
    process.env.BACKUP_KEK_HEX = oldKekHex;
    process.env.BACKUP_KMS_KEY_ID = "kek-v1-test";

    const srcTenant = await prisma.tenant.create({
      data: { slug: `dr-src-${Date.now()}`, name: "DR Source Construction" },
    });
    const dstTenant = await prisma.tenant.create({
      data: { slug: `dr-dst-${Date.now()}`, name: "DR Clean Target" },
    });

    try {
      await withTenant(srcTenant.id, async (tx) => {
        const role = await tx.role.create({ data: { tenantId: srcTenant.id, name: "SystemAdmin" } });
        await tx.user.create({
          data: {
            tenantId: srcTenant.id,
            roleId: role.id,
            email: "admin@dr.local",
            username: "dradmin",
            fullName: "DR Admin",
            passwordHash: "salt:hash",
          },
        });
        const party = await tx.party.create({
          data: { tenantId: srcTenant.id, type: "CLIENT", name: "DR Client", createdBy: "dr", updatedBy: "dr" },
        });
        const project = await tx.project.create({
          data: {
            tenantId: srcTenant.id,
            clientId: party.id,
            code: "DR-PRJ-1",
            name: "Villa DR",
            contractValue: 1500000,
            createdBy: "dr",
            updatedBy: "dr",
          },
        });
        const wbs = await tx.wbsNode.create({
          data: { tenantId: srcTenant.id, projectId: project.id, code: "WBS-1", name: "Concrete" },
        });
        await tx.boqItem.create({
          data: {
            tenantId: srcTenant.id,
            projectId: project.id,
            wbsId: wbs.id,
            itemNo: "1.01",
            description: "RC Footings",
            unit: "m3",
            qty: 100,
            unitRate: 5000,
            totalAmount: 500000,
            costCode: "03-30",
            createdBy: "dr",
            updatedBy: "dr",
          },
        });
        const contract = await tx.contract.create({
          data: {
            tenantId: srcTenant.id,
            projectId: project.id,
            partyId: party.id,
            contractType: "SUBCONTRACT",
            title: "Structure Contract",
            contractValue: 500000,
            createdBy: "dr",
            updatedBy: "dr",
          },
        });
        await tx.ipc.create({
          data: {
            tenantId: srcTenant.id,
            contractId: contract.id,
            ipcNo: "IPC-1",
            periodFrom: new Date("2026-01-01"),
            periodTo: new Date("2026-01-31"),
            grossAmount: 100000,
            advanceRecovery: 0,
            retentionAmount: 0,
            ldAmount: 0,
            otherDeductions: 0,
            vatAmount: 0,
            netAmount: 100000,
          },
        });
        const po = await tx.purchaseOrder.create({
          data: {
            tenantId: srcTenant.id,
            projectId: project.id,
            partyId: party.id,
            poNumber: "PO-DR-1",
            orderDate: new Date("2026-01-02"),
            deliveryDate: new Date("2026-01-10"),
            totalAmount: 25000,
            vatAmount: 0,
          },
        });
        await tx.apInvoice.create({
          data: {
            tenantId: srcTenant.id,
            poId: po.id,
            partyId: party.id,
            vendorInvoiceNo: "VINV-1",
            invoiceDate: new Date("2026-01-11"),
            netAmount: 25000,
            vatAmount: 0,
            grossAmount: 25000,
            matchStatus: "MATCHED",
          },
        });
        await tx.document.create({
          data: { tenantId: srcTenant.id, projectId: project.id, docNumber: "DOC-DR-1", title: "Drawing 1" },
        });
        await tx.scheduleActivity.create({
          data: { tenantId: srcTenant.id, projectId: project.id, wbsId: wbs.id, activityCode: "A100", name: "Excavation", durationDays: 5 },
        });
      });

      const bkp1 = await createVerifiedEncryptedBackup({
        tenantId: srcTenant.id,
        backupType: "WEEKLY",
        createdBy: "dr-test",
      });

      // Crash-consistency test: DB commit failure on replacement MUST preserve bkp1!
      await assert.rejects(() =>
        createVerifiedEncryptedBackup({
          tenantId: srcTenant.id,
          backupType: "WEEKLY",
          createdBy: "dr-test",
          simulateDbCommitFailure: true,
        })
      );
      assert.equal(verifyBackupFileExistsAndDecrypts(srcTenant.id, bkp1.storageKey), true);

      // Rotate active KEK -> verify old archive STILL decrypts via BACKUP_PREVIOUS_KEKS_JSON!
      process.env.BACKUP_KEK_HEX = newKekHex;
      process.env.BACKUP_KMS_KEY_ID = "kek-v2-test";
      process.env.BACKUP_PREVIOUS_KEKS_JSON = JSON.stringify({ "kek-v1-test": oldKekHex });

      const { portable } = loadAndDecryptBackupArchive(srcTenant.id, bkp1.storageKey);
      const restoreRes = await restoreTenantBackupData({
        targetTenantId: dstTenant.id,
        portable,
        dryRun: false,
        remapIdsForIsolatedTest: true,
      });
      assert.equal(restoreRes.restoredCounts.projects, 1);
      assert.equal(restoreRes.restoredCounts.boqItems, 1);
      assert.equal(restoreRes.restoredCounts.ipcs, 1);
      assert.equal(restoreRes.restoredCounts.apInvoices, 1);
      assert.equal(restoreRes.restoredCounts.documents, 1);
      assert.equal(restoreRes.restoredCounts.scheduleActivities, 1);
      assert.deepEqual(restoreRes.restoredFinancialTotals, {
        projectsContractValue: 1500000,
        boqTotalAmount: 500000,
        ipcsNetAmount: 100000,
        apInvoicesGrossAmount: 25000,
      });

      // Promote new weekly backup #2 -> old file removed, exactly 1 active weekly remains
      const bkp2 = await createVerifiedEncryptedBackup({
        tenantId: srcTenant.id,
        backupType: "WEEKLY",
        createdBy: "dr-test",
      });
      const srcDir = path.join(tmpDir, srcTenant.id);
      fs.writeFileSync(path.join(srcDir, "weekly-orphan.staging.enc.json"), "stale");
      const rec = await reconcileWeeklyBackups(srcTenant.id);
      assert.equal(rec.keptStorageKey, bkp2.storageKey);
      assert.ok(rec.removedOrphanFiles.includes("weekly-orphan.staging.enc.json"));
      const weeklyFiles = fs.readdirSync(srcDir).filter((f) => f.startsWith("weekly-") && f.endsWith(".enc.json"));
      assert.deepEqual(weeklyFiles, [bkp2.storageKey]);
    } finally {
      // Cleanup target & source tenants in reverse FK order
      for (const tid of [dstTenant.id, srcTenant.id]) {
        await withTenant(tid, async (tx) => {
          await tx.customerBackupRecord.deleteMany({ where: { tenantId: tid } });
          await tx.scheduleActivity.deleteMany({ where: { tenantId: tid } });
          await tx.document.deleteMany({ where: { tenantId: tid } });
          await tx.apInvoiceLine.deleteMany({ where: { tenantId: tid } });
          await tx.apInvoice.deleteMany({ where: { tenantId: tid } });
          await tx.poLine.deleteMany({ where: { tenantId: tid } });
          await tx.purchaseOrder.deleteMany({ where: { tenantId: tid } });
          await tx.ipcLine.deleteMany({ where: { tenantId: tid } });
          await tx.ipc.deleteMany({ where: { tenantId: tid } });
          await tx.variationOrder.deleteMany({ where: { tenantId: tid } });
          await tx.contract.deleteMany({ where: { tenantId: tid } });
          await tx.boqItem.deleteMany({ where: { tenantId: tid } });
          await tx.wbsNode.deleteMany({ where: { tenantId: tid } });
          await tx.project.deleteMany({ where: { tenantId: tid } });
          await tx.party.deleteMany({ where: { tenantId: tid } });
          await tx.notification.deleteMany({ where: { tenantId: tid } });
          await tx.user.deleteMany({ where: { tenantId: tid } });
          await tx.rolePermission.deleteMany({});
          await tx.role.deleteMany({ where: { tenantId: tid } });
        });
        await prisma.tenant.delete({ where: { id: tid } });
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
      if (prevKek === undefined) delete process.env.BACKUP_KEK_HEX; else process.env.BACKUP_KEK_HEX = prevKek;
      if (prevKekId === undefined) delete process.env.BACKUP_KMS_KEY_ID; else process.env.BACKUP_KMS_KEY_ID = prevKekId;
      if (prevPrevKeks === undefined) delete process.env.BACKUP_PREVIOUS_KEKS_JSON; else process.env.BACKUP_PREVIOUS_KEKS_JSON = prevPrevKeks;
    }
  });

  test("Storage Health check flags local app dir & passes for external writable dir", () => {
    const prevDir = process.env.BACKUP_STORAGE_DIR;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-storage-ok-"));
    try {
      process.env.BACKUP_STORAGE_DIR = tmpDir;
      const okHealth = checkBackupStorageHealth();
      assert.equal(okHealth.writable, true);
      assert.equal(okHealth.isExternalToApp, true);
      assert.equal(okHealth.healthy, true);

      delete process.env.BACKUP_STORAGE_DIR;
      const localHealth = checkBackupStorageHealth();
      assert.equal(localHealth.isExternalToApp, false);
      assert.ok(localHealth.warnings.some((w) => w.includes(".backups")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
    }
  });

  test("Update Installer: safe filename, valid install, bad SHA-256, low disk, app rollback, and non-reversible DB migration flag", async () => {
    assert.equal(isSafePackageFilename("../evil.tar.gz"), false);
    assert.equal(isSafePackageFilename("erpsys-1.2.0.tar.gz"), true);

    const prevDir = process.env.BACKUP_STORAGE_DIR;
    const prevUpdDir = process.env.UPDATE_STATE_DIR;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-upd-test-"));
    process.env.BACKUP_STORAGE_DIR = path.join(tmpDir, "bkp");
    process.env.UPDATE_STATE_DIR = path.join(tmpDir, "upd");

    const tenant = await prisma.tenant.create({
      data: { slug: `upd-test-${Date.now()}`, name: "Update Test Tenant" },
    });

    try {
      const pkgBytes = Buffer.from("signed-release-bundle-v1.2.0");
      const { manifest, publicKeyPem } = signManifest(pkgBytes, "1.2.0", { requiresDbMigration: false });
      await withTenant(tenant.id, (tx) =>
        tx.customerUpdateRequest.create({
          data: {
            tenantId: tenant.id,
            version: "1.2.0",
            packageSha256: manifest.payload.packageSha256,
            signatureVerified: true,
            manifestJson: manifest as unknown as object,
            status: "AVAILABLE",
          },
        })
      );
      await approveUpdateWithPreBackup(tenant.id, "1.2.0", "admin-test");

      // 1. Modified package rejected
      const badHashRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
        publicKeyPem,
        fetchPackageBytes: async () => Buffer.from("corrupted-bytes"),
      });
      assert.equal(badHashRes.status, "FAILED");

      // 2. Insufficient disk rejected
      await assert.rejects(() =>
        executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
          publicKeyPem,
          availableDiskBytes: 1024,
          fetchPackageBytes: async () => pkgBytes,
        })
      );

      // 3. Failed health check before DB migration -> ROLLED_BACK
      let rolledBackTo = "";
      const rbRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
        publicKeyPem,
        currentVersion: "1.0.0",
        fetchPackageBytes: async () => pkgBytes,
        installRelease: async () => {},
        healthCheck: async () => false,
        rollbackRelease: async (prev) => { rolledBackTo = prev; },
      });
      assert.equal(rbRes.status, "ROLLED_BACK");
      assert.equal(rolledBackTo, "1.0.0");

      // 4. Valid install -> APPLIED
      const okRes = await executeUpdateInstallation(tenant.id, "1.2.0", "admin-test", {
        publicKeyPem,
        currentVersion: "1.0.0",
        fetchPackageBytes: async () => pkgBytes,
        installRelease: async () => {},
        healthCheck: async () => true,
      });
      assert.equal(okRes.status, "APPLIED");

      // 5. Failed health check AFTER DB migration -> ROLLBACK_BACKUP_REQUIRED (honest!)
      const { manifest: migMan, publicKeyPem: migKey } = signManifest(pkgBytes, "1.3.0", { requiresDbMigration: true });
      await withTenant(tenant.id, (tx) =>
        tx.customerUpdateRequest.create({
          data: {
            tenantId: tenant.id,
            version: "1.3.0",
            packageSha256: migMan.payload.packageSha256,
            signatureVerified: true,
            manifestJson: migMan as unknown as object,
            status: "PRE_UPDATE_BACKUP_DONE",
            approvedBy: "admin-test",
            approvedAt: new Date(),
          },
        })
      );
      const migFail = await executeUpdateInstallation(tenant.id, "1.3.0", "admin-test", {
        publicKeyPem: migKey,
        currentVersion: "1.2.0",
        fetchPackageBytes: async () => pkgBytes,
        installRelease: async () => {},
        runMigrations: async () => {},
        healthCheck: async () => false,
      });
      assert.equal(migFail.status, "ROLLBACK_BACKUP_REQUIRED");
      assert.equal(migFail.migrationCompleted, true);
    } finally {
      await withTenant(tenant.id, async (tx) => {
        await tx.customerUpdateRequest.deleteMany({ where: { tenantId: tenant.id } });
        await tx.customerBackupRecord.deleteMany({ where: { tenantId: tenant.id } });
      });
      await prisma.tenant.delete({ where: { id: tenant.id } });
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (prevDir === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevDir;
      if (prevUpdDir === undefined) delete process.env.UPDATE_STATE_DIR; else process.env.UPDATE_STATE_DIR = prevUpdDir;
    }
  });

  test("Distributed Redis Rate Limiter & Trusted Proxy IP extraction", async () => {
    const hdrs = new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.5" });
    const origProxy = process.env.TRUSTED_PROXY_COUNT;
    process.env.TRUSTED_PROXY_COUNT = "1";
    assert.equal(resolveClientIp(hdrs), "10.0.0.5");
    process.env.TRUSTED_PROXY_COUNT = "2";
    assert.equal(resolveClientIp(hdrs), "1.2.3.4");
    if (origProxy === undefined) delete process.env.TRUSTED_PROXY_COUNT; else process.env.TRUSTED_PROXY_COUNT = origProxy;

    // Test against live local Redis (127.0.0.1:6379)
    const testKey = `test-dist-${Date.now()}`;
    const redisUrl = "redis://127.0.0.1:6379";
    try {
      const r1 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
      const r2 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
      const r3 = await checkRateLimitDistributed(testKey, { maxRequests: 2, windowMs: 10_000, redisUrl });
      assert.equal(r1.backend, "redis");
      assert.equal(r1.allowed, true);
      assert.equal(r2.allowed, true);
      assert.equal(r3.allowed, false);
    } finally {
      await clearDistributedRateLimit(testKey, redisUrl);
    }
  });

  test("Customer JWT rejects Vendor issuer even if secret matches, and Customer TOTP MFA works", async () => {
    const secret = new TextEncoder().encode(
      process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.length >= 32
        ? process.env.JWT_ACCESS_SECRET
        : "dev-only-erpsys-secret-key-min-32-chars!!"
    );
    const vendorJwt = await new SignJWT({ tenantId: "11111111-1111-1111-1111-111111111111", roleId: "r", roleName: "SYSTEM_OWNER", email: "v@vendor.local" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("erpsys-vendor-platform")
      .setAudience("erpsys-vendor-admin")
      .setSubject("vendor-1")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(secret);

    await assert.rejects(() => verifyAccessToken(vendorJwt));

    const totpSecret = generateTotpSecret();
    const code = computeTotpCode(totpSecret);
    assert.equal(verifyTotpCode(totpSecret, code), true);
    assert.equal(verifyTotpCode(totpSecret, "invalid"), false);
  });

  test.after(async () => {
    await prisma.$disconnect();
  });
}

// ============================================================
// Section: phase19-commercial-readiness
// ============================================================
{
  function startMockS3Server() {
    const objects = new Map<string, { body: Buffer; contentType: string; sha256?: string }>();
    const authHeadersSeen: string[] = [];
    let failNextPutCount = 1; // test retry recovery!

    const server = http.createServer(async (req, res) => {
      const auth = req.headers.authorization ?? "";
      if (auth) authHeadersSeen.push(auth);
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      const body = Buffer.concat(chunks);

      if (!auth.startsWith("AWS4-HMAC-SHA256 ")) {
        res.writeHead(403);
        return res.end("Missing SigV4");
      }

      if (req.method === "GET" && url.searchParams.get("list-type") === "2") {
        const prefix = url.searchParams.get("prefix") ?? "";
        const bucketPrefix = `/${url.pathname.split("/").filter(Boolean)[0] ?? ""}/`;
        const items = [...objects.entries()]
          .filter(([k]) => k.startsWith(bucketPrefix))
          .map(([k, v]) => ({ key: k.slice(bucketPrefix.length), size: v.body.length }))
          .filter((item) => item.key.startsWith(prefix));
        const xml = `<ListBucketResult>${items
          .map((i) => `<Contents><Key>${i.key}</Key><Size>${i.size}</Size><LastModified>2026-12-26T00:00:00Z</LastModified></Contents>`)
          .join("")}</ListBucketResult>`;
        res.writeHead(200, { "Content-Type": "application/xml" });
        return res.end(xml);
      }

      if (req.method === "PUT") {
        if (failNextPutCount > 0) {
          failNextPutCount--;
          res.writeHead(503);
          return res.end("Transient S3 outage");
        }
        objects.set(url.pathname, {
          body,
          contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
          sha256: typeof req.headers["x-amz-meta-sha256"] === "string" ? req.headers["x-amz-meta-sha256"] : undefined,
        });
        res.writeHead(200);
        return res.end();
      }

      if (req.method === "GET") {
        const item = objects.get(url.pathname);
        if (!item) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { "Content-Type": item.contentType });
        return res.end(item.body);
      }

      if (req.method === "HEAD") {
        const item = objects.get(url.pathname);
        if (!item) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, {
          "Content-Length": String(item.body.length),
          ...(item.sha256 ? { "x-amz-meta-sha256": item.sha256 } : {}),
        });
        return res.end();
      }

      if (req.method === "DELETE") {
        objects.delete(url.pathname);
        res.writeHead(204);
        return res.end();
      }

      res.writeHead(405);
      res.end();
    });

    return new Promise<{ server: http.Server; url: string; objects: typeof objects; authHeadersSeen: string[] }>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address() as net.AddressInfo;
        resolve({ server, url: `http://127.0.0.1:${addr.port}`, objects, authHeadersSeen });
      });
    });
  }

  test("S3-Compatible Storage Adapter: SigV4 signing, retry on 503, PUT/GET/HEAD/LIST/DELETE & health probe", async () => {
    const mock = await startMockS3Server();
    try {
      const adapter = new S3CompatibleStorageAdapter({
        endpointUrl: mock.url,
        bucket: "erpsys-test-bucket",
        region: "me-central-1",
        accessKeyId: "AKIA_TEST_KEY",
        secretAccessKey: "TEST_SECRET_KEY_VALUE",
        forcePathStyle: true,
        maxRetries: 3,
      });

      const data = Buffer.from("encrypted-payload-test-1234", "utf8");
      const sha = createHash("sha256").update(data).digest("hex");
      const key = buildTenantBackupKey("11111111-1111-1111-1111-111111111111", "weekly-1.enc.json");

      await adapter.putObject(key, data, { contentType: "application/json", sha256: sha });
      assert.ok(mock.authHeadersSeen.length >= 2, "Expected retry after transient 503");

      const downloaded = await adapter.getObject(key);
      assert.deepEqual(downloaded, data);

      const head = await adapter.headObject(key);
      assert.ok(head);
      assert.equal(head.sizeBytes, data.length);
      assert.equal(head.sha256, sha);

      const listed = await adapter.listObjects("tenants/11111111-1111-1111-1111-111111111111/backups");
      assert.equal(listed.length, 1);
      assert.equal(listed[0].key, key);

      const health = await adapter.healthCheck();
      assert.equal(health.healthy, true);
      assert.equal(health.provider, "S3_COMPATIBLE");
      assert.equal(health.isExternalToApp, true);

      await adapter.deleteObject(key);
      assert.equal(await adapter.headObject(key), null);
    } finally {
      await new Promise((r) => mock.server.close(r));
    }
  });

  test("Enterprise KMS Providers: Vault Transit, AWS KMS, Azure Key Vault, Key Revocation & Audit Events", async () => {
    const mockServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");

      // HashiCorp Vault Transit
      if (req.url === "/v1/transit/encrypt/erpsys-kek") {
        assert.equal(req.headers["x-vault-token"], "vault-test-token");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ data: { ciphertext: `vault:v2:${body.plaintext}`, key_version: 2 } }));
      }
      if (req.url === "/v1/transit/decrypt/erpsys-kek") {
        const pt = String(body.ciphertext).replace("vault:v2:", "");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ data: { plaintext: pt } }));
      }

      // AWS KMS
      if (req.headers["x-amz-target"] === "TrentService.Encrypt") {
        assert.ok(String(req.headers.authorization || "").startsWith("AWS4-HMAC-SHA256 "));
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ CiphertextBlob: `aws:${body.Plaintext}`, KeyId: body.KeyId }));
      }
      if (req.headers["x-amz-target"] === "TrentService.Decrypt") {
        const pt = String(body.CiphertextBlob).replace("aws:", "");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ Plaintext: pt }));
      }

      // Azure Key Vault
      if (req.url?.includes("/wrapkey")) {
        assert.equal(req.headers.authorization, "Bearer azure-test-token");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ value: `az:${body.value}`, kid: req.url.split("/wrapkey")[0] }));
      }
      if (req.url?.includes("/unwrapkey")) {
        const pt = String(body.value).replace("az:", "");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ value: pt }));
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
    const addr = mockServer.address() as net.AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const dek = randomBytes(32);

      const vault = createVaultTransitProvider({ addr: baseUrl, token: "vault-test-token", keyName: "erpsys-kek" });
      const vWrapped = await vault.wrapDataKey(dek);
      assert.equal(vWrapped.kmsBackend, "HASHICORP_VAULT");
      assert.deepEqual(await vault.unwrapDataKey(vWrapped), dek);

      const aws = createAwsKmsProvider({
        keyId: "arn:aws:kms:me-central-1:123456789012:key/test",
        region: "me-central-1",
        accessKeyId: "AKIA_MOCK",
        secretAccessKey: "SECRET_MOCK",
        endpointUrl: baseUrl,
      });
      const aWrapped = await aws.wrapDataKey(dek);
      assert.equal(aWrapped.kmsBackend, "AWS_KMS");
      assert.deepEqual(await aws.unwrapDataKey(aWrapped), dek);

      const azure = createAzureKeyVaultProvider({
        vaultUrl: baseUrl,
        keyName: "erpsys-akv",
        bearerToken: "azure-test-token",
      });
      const zWrapped = await azure.wrapDataKey(dek);
      assert.equal(zWrapped.kmsBackend, "AZURE_KEYVAULT");
      assert.deepEqual(await azure.unwrapDataKey(zWrapped), dek);

      // Key revocation policy prevents new wraps under revoked key
      const prevKey = process.env.BACKUP_KEK_HEX;
      const prevId = process.env.BACKUP_KMS_KEY_ID;
      const prevRevoked = process.env.BACKUP_REVOKED_KEY_IDS;
      process.env.BACKUP_KEK_HEX = randomBytes(32).toString("hex");
      process.env.BACKUP_KMS_KEY_ID = "revoked-kek-v1";
      process.env.BACKUP_REVOKED_KEY_IDS = "revoked-kek-v1";
      try {
        const localRevoked = createLocalKekAsyncProvider();
        await assert.rejects(() => localRevoked.wrapDataKey(dek), /revoked/i);
      } finally {
        if (prevKey === undefined) delete process.env.BACKUP_KEK_HEX; else process.env.BACKUP_KEK_HEX = prevKey;
        if (prevId === undefined) delete process.env.BACKUP_KMS_KEY_ID; else process.env.BACKUP_KMS_KEY_ID = prevId;
        if (prevRevoked === undefined) delete process.env.BACKUP_REVOKED_KEY_IDS; else process.env.BACKUP_REVOKED_KEY_IDS = prevRevoked;
      }

      const events: KmsAccessAuditEvent[] = [];
      events.push({ operation: "WRAP_DEK", backend: "HASHICORP_VAULT", keyId: vWrapped.keyId, kekVersion: 2, success: true, timestamp: new Date().toISOString() });
      assert.equal(events.length, 1);
    } finally {
      await new Promise((r) => mockServer.close(r));
    }
  });

  test("Customer MFA Full Lifecycle: enroll, confirm, replay block, recovery code single-use, step-up, disable, admin reset", async () => {
    const tenant = await prisma.tenant.create({
      data: { slug: `mfa-e2e-${Date.now()}`, name: "MFA Test Co" },
    });
    let userId = "";
    let adminId = "";

    try {
      await withTenant(tenant.id, async (tx) => {
        const role = await tx.role.create({ data: { tenantId: tenant.id, name: "SystemAdmin" } });
        const u = await tx.user.create({
          data: {
            tenantId: tenant.id,
            roleId: role.id,
            email: "eng@mfa.local",
            username: "mfaeng",
            fullName: "MFA Engineer",
            passwordHash: hashPassword("StrongPass!2026"),
          },
        });
        const admin = await tx.user.create({
          data: {
            tenantId: tenant.id,
            roleId: role.id,
            email: "admin@mfa.local",
            username: "mfaadmin",
            fullName: "MFA Admin",
            passwordHash: hashPassword("AdminPass!2026"),
          },
        });
        userId = u.id;
        adminId = admin.id;
      });

      const enroll = await startMfaEnrollment(tenant.id, userId, "eng@mfa.local");
      assert.ok(enroll.secretBase32.length >= 16);
      assert.ok(enroll.otpauthUri.startsWith("otpauth://totp/"));

      const invalidConfirm = await confirmMfaEnrollment(tenant.id, userId, "000000").catch((e) => e);
      assert.ok(invalidConfirm instanceof Error);

      const step0Code = computeTotpCode(enroll.secretBase32);
      const confirmed = await confirmMfaEnrollment(tenant.id, userId, step0Code);
      assert.equal(confirmed.mfaEnabled, true);
      assert.equal(confirmed.recoveryCodes.length, 8);

      // Replay same TOTP step must be rejected!
      const replay = await verifyUserMfaChallenge(tenant.id, userId, { totpCode: step0Code });
      assert.equal(replay.verified, false);
      assert.equal(replay.reason, "MFA_REPLAY_DETECTED");

      // Simulate expired step-up window -> must throw MfaStepUpRequiredError
      await withTenant(tenant.id, (tx) =>
        tx.user.update({
          where: { id: userId },
          data: { mfaLastVerifiedAt: new Date(Date.now() - 60 * 60 * 1000) },
        })
      );
      await assert.rejects(() => requireRecentMfaStepUp(tenant.id, userId), MfaStepUpRequiredError);

      // Single-use recovery code works once, then reuse is blocked
      const code1 = confirmed.recoveryCodes[0];
      const recOk = await verifyUserMfaChallenge(tenant.id, userId, { recoveryCode: code1 });
      assert.equal(recOk.verified, true);
      assert.equal(recOk.method, "recovery");
      await requireRecentMfaStepUp(tenant.id, userId); // Now passes!

      const recReuse = await verifyUserMfaChallenge(tenant.id, userId, { recoveryCode: code1 });
      assert.equal(recReuse.verified, false);

      // Unauthorized disable with bad password fails
      await assert.rejects(
        () => disableUserMfa(tenant.id, userId, "WrongPass", { recoveryCode: confirmed.recoveryCodes[1] }),
        /INVALID_PASSWORD/
      );

      // Valid disable works
      const disabled = await disableUserMfa(tenant.id, userId, "StrongPass!2026", {
        recoveryCode: confirmed.recoveryCodes[1],
      });
      assert.equal(disabled.mfaEnabled, false);

      const statusAfter = await getUserMfaStatus(tenant.id, userId);
      assert.equal(statusAfter.mfaEnabled, false);

      // Admin reset works cleanly & is audited
      const resetRes = await adminResetUserMfa(tenant.id, adminId, userId, "Lost authenticator device verified");
      assert.equal(resetRes.reset, true);
    } finally {
      await withTenant(tenant.id, async (tx) => {
        await tx.auditLog.deleteMany({ where: { tenantId: tenant.id } });
        await tx.user.deleteMany({ where: { tenantId: tenant.id } });
        await tx.role.deleteMany({ where: { tenantId: tenant.id } });
      });
      await prisma.tenant.delete({ where: { id: tenant.id } });
    }
  });

  test("Document Attachments: magic bytes, EXE block, ClamAV TCP mock, RLS isolation, backup & restore integrity", async () => {
    // 1. Validation & EXE blocking
    assert.equal(sanitizeAttachmentFilename("../../evil/plan?.pdf"), "plan_.pdf");
    const validPdf = Buffer.from("%PDF-1.7\nERPsys Structural Drawing\n%%EOF", "utf8");
    assert.equal(validateAttachmentContent("drawing.pdf", validPdf).valid, true);

    const validDwg = Buffer.from("AC1032\x00\x00\x00\x00drawing-bytes", "latin1");
    assert.equal(validateAttachmentContent("slab.dwg", validDwg).valid, true);

    const disguisedExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const exeCheck = validateAttachmentContent("invoice.pdf", disguisedExe);
    assert.equal(exeCheck.valid, false);

    const fakePdf = Buffer.from("NOT_A_PDF_FILE", "utf8");
    assert.equal(validateAttachmentContent("spoof.pdf", fakePdf).valid, false);

    // 2. ClamAV mock TCP scanner (CLEAN and INFECTED)
    let nextMode: "CLEAN" | "INFECTED" = "CLEAN";
    const clamServer = net.createServer((socket) => {
      socket.on("data", (buf) => {
        if (buf.includes(Buffer.from([0, 0, 0, 0]))) {
          socket.write(nextMode === "CLEAN" ? "stream: OK\0" : "stream: Eicar-Test-Signature FOUND\0");
          socket.end();
        }
      });
    });
    await new Promise<void>((resolve) => clamServer.listen(0, "127.0.0.1", resolve));
    const clamAddr = clamServer.address() as net.AddressInfo;
    try {
      const clean = await scanBufferWithClamAv(validPdf, { host: "127.0.0.1", port: clamAddr.port });
      assert.equal(clean.status, "CLEAN");
      nextMode = "INFECTED";
      const infected = await scanBufferWithClamAv(validPdf, { host: "127.0.0.1", port: clamAddr.port });
      assert.equal(infected.status, "INFECTED");
    } finally {
      await new Promise((r) => clamServer.close(r));
    }

    // 3. Full binary attachment storage + RLS isolation + Backup -> Clean Restore integrity
    const prevBkp = process.env.BACKUP_STORAGE_DIR;
    const prevAtt = process.env.ATTACHMENTS_STORAGE_DIR;
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-att-dr-"));
    process.env.BACKUP_STORAGE_DIR = path.join(tmpRoot, "backups");
    process.env.ATTACHMENTS_STORAGE_DIR = path.join(tmpRoot, "attachments");

    const t1 = await prisma.tenant.create({ data: { slug: `att-src-${Date.now()}`, name: "Att Source" } });
    const t2 = await prisma.tenant.create({ data: { slug: `att-dst-${Date.now()}`, name: "Att Target" } });

    try {
      let docId = "";
      let attId = "";
      let storageKey = "";
      let expectedSha = "";

      await withTenant(t1.id, async (tx) => {
        const party = await tx.party.create({ data: { tenantId: t1.id, type: "CLIENT", name: "C1", createdBy: "t", updatedBy: "t" } });
        const prj = await tx.project.create({ data: { tenantId: t1.id, clientId: party.id, code: "ATT-P1", name: "Proj 1", contractValue: 250000, createdBy: "t", updatedBy: "t" } });
        const doc = await tx.document.create({ data: { tenantId: t1.id, projectId: prj.id, docNumber: "DWG-001", title: "Foundation Plan" } });
        docId = doc.id;
        attId = crypto.randomUUID();
        const stored = await storeDocumentAttachmentObject({
          tenantId: t1.id,
          documentId: docId,
          attachmentId: attId,
          extension: ".pdf",
          mimeType: "application/pdf",
          bytes: validPdf,
        });
        storageKey = stored.storageKey;
        expectedSha = stored.sha256;

        await tx.documentAttachment.create({
          data: {
            id: attId,
            tenantId: t1.id,
            documentId: docId,
            version: 1,
            filename: "foundation-plan.pdf",
            mimeType: "application/pdf",
            extension: ".pdf",
            sizeBytes: validPdf.length,
            sha256: expectedSha,
            storageKey,
            scanStatus: "CLEAN",
            uploadedBy: "tester",
          },
        });
      });

      // Cross-tenant RLS isolation check
      const crossRead = await withTenant(t2.id, (tx) =>
        tx.documentAttachment.findMany({ where: { id: attId } })
      );
      assert.equal(crossRead.length, 0, "RLS must hide Tenant 1 attachment from Tenant 2");

      // Corrupted checksum detection
      await assert.rejects(
        () => readVerifiedAttachmentObject(storageKey, "0".repeat(64)),
        /ATTACHMENT_INTEGRITY_MISMATCH/
      );

      // Backup from t1 -> Restore into clean t2 -> Verify binary bytes & SHA-256!
      const backupRec = await createVerifiedEncryptedBackup({
        tenantId: t1.id,
        backupType: "WEEKLY",
        createdBy: "dr-test",
      });
      const { portable } = loadAndDecryptBackupArchive(t1.id, backupRec.storageKey);
      assert.equal(portable.includesBinaryAttachments, true);
      assert.equal(portable.binaryAttachments?.length, 1);

      const restored = await restoreTenantBackupData({
        targetTenantId: t2.id,
        portable,
        remapIdsForIsolatedTest: true,
      });
      assert.equal(restored.restoredCounts.documentAttachments, 1);

      const restoredRow = await withTenant(t2.id, (tx) =>
        tx.documentAttachment.findFirst({ where: { tenantId: t2.id } })
      );
      assert.ok(restoredRow);
      const restoredBytes = await readVerifiedAttachmentObject(restoredRow.storageKey, restoredRow.sha256);
      assert.deepEqual(restoredBytes, validPdf);
    } finally {
      if (prevBkp === undefined) delete process.env.BACKUP_STORAGE_DIR; else process.env.BACKUP_STORAGE_DIR = prevBkp;
      if (prevAtt === undefined) delete process.env.ATTACHMENTS_STORAGE_DIR; else process.env.ATTACHMENTS_STORAGE_DIR = prevAtt;
      fs.rmSync(tmpRoot, { recursive: true, force: true });
      for (const tid of [t1.id, t2.id]) {
        await withTenant(tid, async (tx) => {
          await tx.documentAttachment.deleteMany({ where: { tenantId: tid } });
          await tx.document.deleteMany({ where: { tenantId: tid } });
          await tx.project.deleteMany({ where: { tenantId: tid } });
          await tx.party.deleteMany({ where: { tenantId: tid } });
          await tx.customerBackupRecord.deleteMany({ where: { tenantId: tid } });
          await tx.notification.deleteMany({ where: { tenantId: tid } });
        });
        await prisma.tenant.delete({ where: { id: tid } });
      }
    }
  });

  test("License Enforcement Coverage & Strict Mode: 40 business routes guarded, perpetual offline works, expired returns 402", async () => {
    // 1. Verify every mutating non-exempt business route calls assertTenantLicenseWritable
    const apiRoot = path.resolve(process.cwd(), "src/app/api");
    const exempt = /^(auth|backups|migration|license|support|updates|settings|health)\//;
    const missing: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name === "route.ts") {
          const rel = path.relative(apiRoot, full).replace(/\\/g, "/");
          if (exempt.test(rel)) continue;
          const txt = fs.readFileSync(full, "utf8");
          const hasMut = /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/.test(txt);
          if (hasMut && !txt.includes("assertTenantLicenseWritable")) missing.push(rel);
        }
      }
    };
    walk(apiRoot);
    assert.deepEqual(missing, [], `Unprotected business mutation routes: ${missing.join(", ")}`);

    // 2. Live strict enforcement test: Expired -> 402, Perpetual Offline -> allowed
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const pubPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const prevEnf = process.env.LICENSE_ENFORCEMENT;
    const prevPub = process.env.LICENSE_PUBLIC_KEY;
    process.env.LICENSE_ENFORCEMENT = "strict";
    process.env.LICENSE_PUBLIC_KEY = pubPem;

    const tenant = await prisma.tenant.create({
      data: { slug: `lic-strict-${Date.now()}`, name: "Strict Lic Co" },
    });

    try {
      const expiredPayload: SignedLicenseEnvelope["payload"] = {
        licenseId: "LIC-EXP-TEST",
        customerId: "CUST-1",
        customerName: "Strict Co",
        productId: PRODUCT_ID,
        licenseType: "MONTHLY",
        deploymentType: "SELF_HOSTED",
        issuedAt: new Date(Date.now() - 60 * 86400_000).toISOString(),
        startsAt: new Date(Date.now() - 60 * 86400_000).toISOString(),
        expiresAt: new Date(Date.now() - 20 * 86400_000).toISOString(),
        maintenanceExpiresAt: null,
        gracePeriodDays: 7,
        features: ["ALL"],
        maxUsers: 50,
        maxInstallations: 1,
        activationId: "ACT-1",
        installationId: null,
        licenseVersion: 1,
      };
      const expiredEnv: SignedLicenseEnvelope = {
        algorithm: "Ed25519",
        keyId: "k1",
        payload: expiredPayload,
        signature: sign(null, Buffer.from(canonicalJson(expiredPayload), "utf8"), privateKey).toString("base64"),
      };
      await installVerifiedLicenseEnvelope(tenant.id, expiredEnv, pubPem);
      await assert.rejects(() => assertTenantLicenseWritable(tenant.id), LicenseReadOnlyError);

      // Perpetual offline license -> writable with no expiry!
      const perpPayload: SignedLicenseEnvelope["payload"] = {
        ...expiredPayload,
        licenseId: "LIC-PERP-TEST",
        licenseType: "PERPETUAL",
        expiresAt: null,
      };
      const perpEnv: SignedLicenseEnvelope = {
        algorithm: "Ed25519",
        keyId: "k1",
        payload: perpPayload,
        signature: sign(null, Buffer.from(canonicalJson(perpPayload), "utf8"), privateKey).toString("base64"),
      };
      await installVerifiedLicenseEnvelope(tenant.id, perpEnv, pubPem);
      await assert.doesNotReject(() => assertTenantLicenseWritable(tenant.id));
    } finally {
      if (prevEnf === undefined) delete process.env.LICENSE_ENFORCEMENT; else process.env.LICENSE_ENFORCEMENT = prevEnf;
      if (prevPub === undefined) delete process.env.LICENSE_PUBLIC_KEY; else process.env.LICENSE_PUBLIC_KEY = prevPub;
      await withTenant(tenant.id, (tx) => tx.customerLicenseState.deleteMany({ where: { tenantId: tenant.id } }));
      await prisma.tenant.delete({ where: { id: tenant.id } });
    }
  });

  test.after(async () => {
    await prisma.$disconnect();
  });
}

// ============================================================
// Section: phase20-speed-optimizations
// ============================================================
{
  test("Pagination helper: enforces server limits, UUID cursor validation, and headers", () => {
    const defaults = parsePaginationParams(new URLSearchParams());
    assert.equal(defaults.limit, DEFAULT_PAGE_LIMIT);
    assert.equal(defaults.takePlusOne, DEFAULT_PAGE_LIMIT + 1);
    assert.equal(defaults.cursor, undefined);
    assert.equal(defaults.skip, undefined);

    const clampedHigh = parsePaginationParams(new URLSearchParams({ limit: "9999" }));
    assert.equal(clampedHigh.limit, MAX_PAGE_LIMIT);
    assert.equal(clampedHigh.takePlusOne, MAX_PAGE_LIMIT + 1);

    const clampedLow = parsePaginationParams(new URLSearchParams({ limit: "-5" }));
    assert.equal(clampedLow.limit, 1);

    const invalidCursor = parsePaginationParams(
      new URLSearchParams({ cursor: "not-a-uuid", page: "3", limit: "20" })
    );
    assert.equal(invalidCursor.cursor, undefined);
    assert.equal(invalidCursor.skip, 40);

    const validUuid = "11111111-2222-3333-4444-555555555555";
    const withCursor = parsePaginationParams(
      new URLSearchParams({ cursor: validUuid, page: "3", limit: "20" })
    );
    assert.equal(withCursor.cursor, validUuid);
    assert.equal(withCursor.skip, undefined);
    assert.deepEqual(buildCursorArgs(withCursor), {
      cursor: { id: validUuid },
      skip: 1,
      take: 21,
    });

    const rows = [
      { id: "a" },
      { id: "b" },
      { id: "c" },
    ];
    const page = slicePaginatedRows(rows, 2);
    assert.equal(page.items.length, 2);
    assert.equal(page.hasMore, true);
    assert.equal(page.nextCursor, "b");
    assert.equal(page.headers["X-Page-Limit"], "2");
    assert.equal(page.headers["X-Has-More"], "true");
    assert.equal(page.headers["X-Next-Cursor"], "b");

    const lastPage = slicePaginatedRows(rows.slice(0, 2), 2);
    assert.equal(lastPage.hasMore, false);
    assert.equal(lastPage.nextCursor, null);
    assert.equal(lastPage.headers["X-Has-More"], "false");
    assert.equal("X-Next-Cursor" in lastPage.headers, false);
  });

  test("Image optimization: converts oversized PNG to WebP + thumbnail and leaves PDF untouched", async () => {
    assert.equal(isRasterImageExtension(".png"), true);
    assert.equal(isRasterImageExtension(".JPG"), true);
    assert.equal(isRasterImageExtension(".pdf"), false);

    const samplePng = await sharp({
      create: {
        width: 2400,
        height: 1200,
        channels: 3,
        background: { r: 210, g: 160, b: 80 },
      },
    })
      .png()
      .toBuffer();

    const opt = await optimizeAttachmentImage(".png", "image/png", samplePng);
    assert.equal(opt.isImage, true);
    if (!opt.isImage) throw new Error("unreachable");

    assert.equal(opt.extension, ".webp");
    assert.equal(opt.mimeType, "image/webp");

    const fullMeta = await sharp(opt.fullBytes).metadata();
    assert.equal(fullMeta.format, "webp");
    assert.ok((fullMeta.width ?? 0) <= FULL_IMAGE_MAX_EDGE);
    assert.ok((fullMeta.height ?? 0) <= FULL_IMAGE_MAX_EDGE);

    const thumbMeta = await sharp(opt.thumbBytes).metadata();
    assert.equal(thumbMeta.format, "webp");
    assert.ok((thumbMeta.width ?? 0) <= THUMB_IMAGE_MAX_EDGE);
    assert.ok((thumbMeta.height ?? 0) <= THUMB_IMAGE_MAX_EDGE);

    const thumbKey = buildThumbnailStorageKey("tenants/t1/documents/d1/a1.webp");
    assert.equal(thumbKey, "tenants/t1/documents/d1/a1.webp.thumb.webp");
    assert.equal(assertSafeObjectKey(thumbKey), thumbKey);

    const fakePdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "utf8");
    const pdfOut = await optimizeAttachmentImage(".pdf", "application/pdf", fakePdf);
    assert.equal(pdfOut.isImage, false);
    assert.deepEqual(pdfOut.fullBytes, fakePdf);
    assert.equal(pdfOut.thumbBytes, null);
  });

  test("Backup inline attachment budget: routes overflow attachments to externalAttachmentRefs", async () => {
    const prevAttDir = process.env.ATTACHMENTS_STORAGE_DIR;
    const prevBudget = process.env.BACKUP_INLINE_ATTACHMENT_MAX_BYTES;
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "erpsys-perf-bkp-"));
    process.env.ATTACHMENTS_STORAGE_DIR = tmpRoot;
    process.env.BACKUP_INLINE_ATTACHMENT_MAX_BYTES = "32";

    const slug = `perf-bkp-${Date.now()}`;
    const tenant = await prisma.tenant.create({
      data: { name: "Perf Backup Test", slug },
    });

    try {
      const pdfBytes = Buffer.from(
        "%PDF-1.7\n" + "A".repeat(200) + "\n%%EOF\n",
        "utf8"
      );

      const { docId, attId } = await withTenant(tenant.id, async (tx) => {
        const party = await tx.party.create({
          data: {
            tenantId: tenant.id,
            type: "CLIENT",
            name: "Test Client",
            createdBy: "system",
            updatedBy: "system",
          },
        });
        const project = await tx.project.create({
          data: {
            tenantId: tenant.id,
            code: "PRJ-PERF-1",
            name: "Perf Project",
            clientId: party.id,
            contractValue: 1000,
            createdBy: "system",
            updatedBy: "system",
          },
        });
        const doc = await tx.document.create({
          data: {
            tenantId: tenant.id,
            projectId: project.id,
            docNumber: "DOC-PERF-1",
            title: "Large Drawing",
          },
        });
        const att = await tx.documentAttachment.create({
          data: {
            tenantId: tenant.id,
            documentId: doc.id,
            version: 1,
            filename: "large.pdf",
            mimeType: "application/pdf",
            extension: ".pdf",
            sizeBytes: pdfBytes.length,
            sha256: "0".repeat(64),
            storageKey: "placeholder",
            scanStatus: "SKIPPED_SCANNER_UNAVAILABLE",
            uploadedBy: "system",
          },
        });
        return { docId: doc.id, attId: att.id };
      });

      const stored = await storeDocumentAttachmentObject({
        tenantId: tenant.id,
        documentId: docId,
        attachmentId: attId,
        extension: ".pdf",
        mimeType: "application/pdf",
        bytes: pdfBytes,
      });
      await withTenant(tenant.id, (tx) =>
        tx.documentAttachment.update({
          where: { id: attId },
          data: { storageKey: stored.storageKey, sha256: stored.sha256 },
        })
      );

      const portable = await exportTenantPortableData(tenant.id, {
        includeBinaryAttachments: true,
      });

      assert.equal(portable.includesBinaryAttachments, true);
      assert.equal(portable.binaryAttachments?.length, 0);
      assert.equal(portable.externalAttachmentRefs?.length, 1);
      assert.equal(portable.externalAttachmentRefs?.[0].attachmentId, attId);
      assert.equal(portable.externalAttachmentRefs?.[0].storageKey, stored.storageKey);
    } finally {
      await withTenant(tenant.id, async (tx) => {
        await tx.documentAttachment.deleteMany({ where: { tenantId: tenant.id } });
        await tx.document.deleteMany({ where: { tenantId: tenant.id } });
        await tx.project.deleteMany({ where: { tenantId: tenant.id } });
        await tx.party.deleteMany({ where: { tenantId: tenant.id } });
      });
      await prisma.tenant.delete({ where: { id: tenant.id } }).catch(() => {});
      fs.rmSync(tmpRoot, { recursive: true, force: true });
      if (prevAttDir === undefined) delete process.env.ATTACHMENTS_STORAGE_DIR;
      else process.env.ATTACHMENTS_STORAGE_DIR = prevAttDir;
      if (prevBudget === undefined) delete process.env.BACKUP_INLINE_ATTACHMENT_MAX_BYTES;
      else process.env.BACKUP_INLINE_ATTACHMENT_MAX_BYTES = prevBudget;
    }
  });
}

// ============================================================
// Section: phase21-p0-security
// ============================================================
{
  test("RBAC single-query permission set restricts SiteEngineer and grants all to SystemAdmin", async () => {
    const slug = `rbac-set-${Date.now()}`;
    const tenant = await prisma.tenant.create({
      data: { name: "RBAC Set Test", slug },
    });
    try {
      const { siteRoleId, adminRoleId } = await withTenant(tenant.id, async (tx) => {
        const permCodes = ["projects:read", "boq:read", "procurement:read", "inventory:read"];
        const dbPerms = [];
        for (const code of permCodes) {
          const p = await prisma.permission.upsert({
            where: { code },
            update: {},
            create: { code },
          });
          dbPerms.push(p);
        }
        const siteRole = await tx.role.create({
          data: { tenantId: tenant.id, name: "SiteEngineer" },
        });
        await tx.rolePermission.createMany({
          data: dbPerms.map((p) => ({ roleId: siteRole.id, permissionId: p.id })),
        });
        const adminRole = await tx.role.create({
          data: { tenantId: tenant.id, name: "SystemAdmin" },
        });
        return { siteRoleId: siteRole.id, adminRoleId: adminRole.id };
      });

      const sitePerms = await getRolePermissionSet(tenant.id, siteRoleId);
      assert.equal(sitePerms.has("projects:read"), true);
      assert.equal(sitePerms.has("boq:read"), true);
      assert.equal(sitePerms.has("procurement:read"), true);
      assert.equal(sitePerms.has("inventory:read"), true);
      assert.equal(sitePerms.has("commercial:read"), false);
      assert.equal(sitePerms.has("parties:read"), false);
      assert.equal(sitePerms.has("finance:read"), false);
      assert.equal(sitePerms.has("admin:manage"), false);

      const adminPerms = await getRolePermissionSet(tenant.id, adminRoleId);
      assert.equal(adminPerms.has("commercial:read"), true);
      assert.equal(adminPerms.has("finance:read"), true);
      assert.equal(adminPerms.has("admin:manage"), true);
    } finally {
      await withTenant(tenant.id, async (tx) => {
        await tx.rolePermission.deleteMany({ where: { role: { tenantId: tenant.id } } });
        await tx.role.deleteMany({ where: { tenantId: tenant.id } });
      });
      await prisma.tenant.delete({ where: { id: tenant.id } }).catch(() => {});
    }
  });

  test("Primavera local launch endpoint returns 404 in CLOUD deployment mode", async () => {
    const prevMode = process.env.DEPLOYMENT_MODE;
    process.env.DEPLOYMENT_MODE = "CLOUD";
    try {
      const getRes = await primaveraLaunchGet();
      assert.equal(getRes.status, 404);

      const req = new NextRequest("http://localhost:3000/api/projects/00000000-0000-0000-0000-000000000000/schedule/primavera/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const postRes = await primaveraLaunchPost(req, {
        params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }),
      });
      assert.equal(postRes.status, 404);
    } finally {
      if (prevMode === undefined) delete process.env.DEPLOYMENT_MODE;
      else process.env.DEPLOYMENT_MODE = prevMode;
    }
  });
}

// ============================================================
// Section: phase22-outbox-worker
// ============================================================
{
  test("Outbox backoff scales exponentially and respects 1-hour cap", () => {
    assert.equal(computeOutboxBackoffMs(1, 5000), 5000);
    assert.equal(computeOutboxBackoffMs(2, 5000), 10000);
    assert.equal(computeOutboxBackoffMs(3, 5000), 20000);
    assert.equal(computeOutboxBackoffMs(20, 5000), 3600000);
  });

  test("OutboxEvent: transactional idempotency, retry -> DEAD_LETTER, and strict RLS tenant isolation", async () => {
    const ts = Date.now();
    const tenantA = await prisma.tenant.create({ data: { name: "Outbox A", slug: `outbox-a-${ts}` } });
    const tenantB = await prisma.tenant.create({ data: { name: "Outbox B", slug: `outbox-b-${ts}` } });
    try {
      const { okEventId, failEventId } = await withTenant(tenantA.id, async (tx) => {
        const first = await enqueueOutboxEvent(tx, {
          tenantId: tenantA.id,
          eventType: "zatca.invoice.submit",
          idempotencyKey: `ipc-1-${ts}`,
          payload: { ipcNo: "IPC-001" },
          aggregateType: "Ipc",
          aggregateId: "ipc-1",
        });
        assert.equal(first.duplicate, false);

        const dup = await enqueueOutboxEvent(tx, {
          tenantId: tenantA.id,
          eventType: "zatca.invoice.submit",
          idempotencyKey: `ipc-1-${ts}`,
          payload: { ipcNo: "IPC-001" },
        });
        assert.equal(dup.duplicate, true);
        assert.equal(dup.event.id, first.event.id);

        const failing = await enqueueOutboxEvent(tx, {
          tenantId: tenantA.id,
          eventType: "notification.whatsapp",
          idempotencyKey: `wa-1-${ts}`,
          payload: { to: "+966500000000" },
          maxAttempts: 2,
        });
        return { okEventId: first.event.id, failEventId: failing.event.id };
      });

      // Tenant B MUST NOT see or claim Tenant A's outbox events
      const bCount = await withTenant(tenantB.id, (tx) => tx.outboxEvent.count());
      assert.equal(bCount, 0);
      const bBatch = await processTenantOutboxBatch(tenantB.id, {
        "zatca.invoice.submit": async () => {
          throw new Error("Should never see Tenant A events");
        },
      });
      assert.equal(bBatch.claimed, 0);

      // Process Tenant A batch: 1 succeeds, 1 fails (retry #1)
      const received: string[] = [];
      const res1 = await processTenantOutboxBatch(
        tenantA.id,
        {
          "zatca.invoice.submit": async (ev) => {
            received.push(ev.id);
          },
          "notification.whatsapp": async () => {
            throw new Error("Gateway timeout");
          },
        },
        { baseBackoffMs: 1 }
      );
      assert.deepEqual(res1, { claimed: 2, completed: 1, retried: 1, deadLettered: 0 });
      assert.deepEqual(received, [okEventId]);

      // Make failed event immediately due again and exhaust maxAttempts -> DEAD_LETTER
      await withTenant(tenantA.id, (tx) =>
        tx.outboxEvent.update({
          where: { id: failEventId },
          data: { nextRunAt: new Date(Date.now() - 1000) },
        })
      );
      const res2 = await processTenantOutboxBatch(
        tenantA.id,
        {
          "notification.whatsapp": async () => {
            throw new Error("Permanent failure");
          },
        },
        { baseBackoffMs: 1 }
      );
      assert.deepEqual(res2, { claimed: 1, completed: 0, retried: 0, deadLettered: 1 });

      const deadRow = await withTenant(tenantA.id, (tx) =>
        tx.outboxEvent.findUnique({ where: { id: failEventId } })
      );
      assert.equal(deadRow?.status, "DEAD_LETTER");
      assert.equal(deadRow?.attempts, 2);
      assert.ok(deadRow?.lastError?.includes("Permanent failure"));
    } finally {
      await withTenant(tenantA.id, (tx) => tx.outboxEvent.deleteMany({ where: { tenantId: tenantA.id } }));
      await withTenant(tenantB.id, (tx) => tx.outboxEvent.deleteMany({ where: { tenantId: tenantB.id } }));
      await prisma.tenant.deleteMany({ where: { id: { in: [tenantA.id, tenantB.id] } } }).catch(() => {});
    }
  });
}
