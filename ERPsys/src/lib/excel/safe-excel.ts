import ExcelJS from "exceljs";
import { calculateBoqLineTotal } from "@/lib/math/calculations";

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

/**
 * Neutralizes Excel Formula Injection (CSV/XLSX injection) by prefixing dangerous cells with `'`.
 */
export function sanitizeExcelCell(value: unknown): string | number {
  if (typeof value === "number") return value;
  const str = String(value ?? "");
  if (str.length > 0 && FORMULA_PREFIXES.some((prefix) => str.startsWith(prefix))) {
    return `'${str}`;
  }
  return str;
}

export interface BoqExportRow {
  itemNo: string;
  description: string;
  unit: string;
  qty: number;
  executedQty: number;
  unitRate: number;
  totalAmount: number;
  costCode: string;
}

export async function exportBoqToExcelBuffer(
  projectCode: string,
  projectName: string,
  rows: BoqExportRow[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ERPsys Construction ERP";
  const sheet = workbook.addWorksheet("BOQ", {
    views: [{ rightToLeft: true }],
  });

  sheet.columns = [
    { header: "كود البند", key: "itemNo", width: 14 },
    { header: "بيان الأعمال", key: "description", width: 42 },
    { header: "الوحدة", key: "unit", width: 12 },
    { header: "الكمية التعاقدية", key: "qty", width: 18 },
    { header: "الكمية المنفذة", key: "executedQty", width: 18 },
    { header: "سعر الوحدة (ر.س)", key: "unitRate", width: 18 },
    { header: "الإجمالي (ر.س)", key: "totalAmount", width: 20 },
    { header: "كود التكلفة", key: "costCode", width: 16 },
  ];

  sheet.getRow(1).font = { bold: true };
  sheet.addRow({
    itemNo: sanitizeExcelCell(projectCode),
    description: sanitizeExcelCell(projectName),
    unit: "",
    qty: "",
    executedQty: "",
    unitRate: "",
    totalAmount: "",
    costCode: "",
  });

  for (const r of rows) {
    sheet.addRow({
      itemNo: sanitizeExcelCell(r.itemNo),
      description: sanitizeExcelCell(r.description),
      unit: sanitizeExcelCell(r.unit),
      qty: Number(r.qty),
      executedQty: Number(r.executedQty),
      unitRate: Number(r.unitRate),
      totalAmount: calculateBoqLineTotal(r.qty, r.unitRate),
      costCode: sanitizeExcelCell(r.costCode),
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export interface ParsedBoqRow {
  itemNo: string;
  description: string;
  unit: string;
  qty: number;
  unitRate: number;
  totalAmount: number;
  costCode: string;
}

export async function parseBoqFromExcelBuffer(
  buffer: Buffer | Uint8Array
): Promise<ParsedBoqRow[]> {
  const workbook = new ExcelJS.Workbook();
  const nodeBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  await workbook.xlsx.load(nodeBuf as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const parsed: ParsedBoqRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // header
    const itemNo = String(row.getCell(1).value ?? "").trim();
    const description = String(row.getCell(2).value ?? "").trim();
    const unit = String(row.getCell(3).value ?? "").trim();
    const qty = Number(row.getCell(4).value ?? 0);
    const unitRate = Number(row.getCell(6).value ?? row.getCell(5).value ?? 0);
    const costCode = String(row.getCell(8).value ?? "CC-IMP-01").trim() || "CC-IMP-01";

    if (!itemNo || !description || !unit || qty <= 0) return;

    parsed.push({
      itemNo,
      description,
      unit,
      qty,
      unitRate,
      totalAmount: calculateBoqLineTotal(qty, unitRate),
      costCode,
    });
  });

  return parsed;
}
