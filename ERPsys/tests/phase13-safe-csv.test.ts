import test from "node:test";
import assert from "node:assert/strict";
import { buildSafeCsv, sanitizeCsvCell } from "../src/lib/excel/safe-csv";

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
