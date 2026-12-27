import test from "node:test";
import assert from "node:assert/strict";
import { buildZatcaUblXml } from "../src/lib/zatca/ubl";
import { decodeZatcaTlvQr } from "../src/lib/zatca/tlv";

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
