import test from "node:test";
import assert from "node:assert/strict";
import { calculateIpcFinancials } from "../src/lib/math/commercial";
import { buildZatcaTlvQr, decodeZatcaTlvQr } from "../src/lib/zatca/tlv";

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
