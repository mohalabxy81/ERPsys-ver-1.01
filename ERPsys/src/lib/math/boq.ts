import Decimal from "decimal.js";
import { roundMoney, toDecimal } from "./calculations";

export type BoqItemStatus = "DRAFT" | "IN_REVIEW" | "APPROVED" | "CANCELLED";
export type BoqDiscountMode = "BEFORE_VAT" | "AFTER_VAT";

export interface BoqLineCalcInput {
  qty: number | string;
  unitRate: number | string;
  discountPct?: number | string;
  vatRate?: number | string;
  discountMode?: BoqDiscountMode;
  status?: BoqItemStatus;
  isGroup?: boolean;
}

export interface BoqLineCalcResult {
  subtotal: number;
  discountAmount: number;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  effectiveTotal: number;
}

/**
 * Exact Decimal.js BOQ line calculation (ROUND_HALF_UP to halala precision).
 * - Rejects negative qty, unitRate, discountPct, or vatRate.
 * - Group headers (isGroup) and CANCELLED lines contribute 0 to effectiveTotal.
 */
export function calculateBoqLineAmounts(input: BoqLineCalcInput): BoqLineCalcResult {
  const qty = toDecimal(input.qty);
  const unitRate = toDecimal(input.unitRate);
  const discountPct = toDecimal(input.discountPct ?? 0);
  const vatRate = toDecimal(input.vatRate ?? 0);

  if (qty.lt(0)) throw new Error("BOQ quantity cannot be negative");
  if (unitRate.lt(0)) throw new Error("BOQ unitRate cannot be negative");
  if (discountPct.lt(0) || discountPct.gt(1)) {
    throw new Error("BOQ discountPct must be between 0 and 1");
  }
  if (vatRate.lt(0) || vatRate.gt(1)) {
    throw new Error("BOQ vatRate must be between 0 and 1");
  }

  if (input.isGroup) {
    return {
      subtotal: 0,
      discountAmount: 0,
      netAmount: 0,
      vatAmount: 0,
      grossAmount: 0,
      effectiveTotal: 0,
    };
  }

  const subtotalDec = qty.mul(unitRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const mode = input.discountMode ?? "BEFORE_VAT";

  let discountDec = new Decimal(0);
  let netDec = subtotalDec;
  let vatDec = new Decimal(0);
  let grossDec = subtotalDec;

  if (mode === "BEFORE_VAT") {
    discountDec = subtotalDec.mul(discountPct).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    netDec = subtotalDec.minus(discountDec);
    vatDec = netDec.mul(vatRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    grossDec = netDec.plus(vatDec);
  } else {
    vatDec = subtotalDec.mul(vatRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const withVat = subtotalDec.plus(vatDec);
    discountDec = withVat.mul(discountPct).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    netDec = subtotalDec;
    grossDec = withVat.minus(discountDec);
  }

  const effectiveTotal = input.status === "CANCELLED" ? 0 : roundMoney(netDec);

  return {
    subtotal: roundMoney(subtotalDec),
    discountAmount: roundMoney(discountDec),
    netAmount: roundMoney(netDec),
    vatAmount: roundMoney(vatDec),
    grossAmount: roundMoney(grossDec),
    effectiveTotal,
  };
}

export interface BoqSummaryRowInput {
  qty: number | string;
  unitRate: number | string;
  approvedVariationQty?: number | string;
  pendingVariationQty?: number | string;
  discountPct?: number | string;
  vatRate?: number | string;
  discountMode?: BoqDiscountMode;
  status?: BoqItemStatus;
  isGroup?: boolean;
  costCode?: string;
}

export function summarizeBoqPackage(rows: BoqSummaryRowInput[]) {
  let activeItemCount = 0;
  let cancelledItemCount = 0;
  let contractTotal = new Decimal(0);
  let approvedVariationTotal = new Decimal(0);
  let pendingVariationTotal = new Decimal(0);
  let vatTotal = new Decimal(0);
  const byCostCode: Record<string, Decimal> = {};

  for (const row of rows) {
    if (row.isGroup) continue;
    if (row.status === "CANCELLED") {
      cancelledItemCount++;
      continue;
    }

    activeItemCount++;
    const line = calculateBoqLineAmounts({
      qty: row.qty,
      unitRate: row.unitRate,
      discountPct: row.discountPct,
      vatRate: row.vatRate,
      discountMode: row.discountMode,
      status: row.status,
    });

    contractTotal = contractTotal.plus(line.netAmount);
    vatTotal = vatTotal.plus(line.vatAmount);

    const appVarQty = toDecimal(row.approvedVariationQty ?? 0);
    const pendVarQty = toDecimal(row.pendingVariationQty ?? 0);

    if (!appVarQty.isZero()) {
      const appVarLine = calculateBoqLineAmounts({
        qty: appVarQty.toString(),
        unitRate: row.unitRate,
        discountPct: row.discountPct,
        vatRate: row.vatRate,
        discountMode: row.discountMode,
        status: row.status,
      });
      approvedVariationTotal = approvedVariationTotal.plus(appVarLine.netAmount);
      vatTotal = vatTotal.plus(appVarLine.vatAmount);
    }

    if (!pendVarQty.isZero()) {
      const pendVarLine = calculateBoqLineAmounts({
        qty: pendVarQty.toString(),
        unitRate: row.unitRate,
        discountPct: row.discountPct,
        vatRate: row.vatRate,
        discountMode: row.discountMode,
        status: row.status,
      });
      pendingVariationTotal = pendingVariationTotal.plus(pendVarLine.netAmount);
    }

    const cc = row.costCode || "UNASSIGNED";
    byCostCode[cc] = (byCostCode[cc] ?? new Decimal(0)).plus(line.netAmount);
  }

  const revisedTotal = contractTotal.plus(approvedVariationTotal);
  const grossRevisedTotal = revisedTotal.plus(vatTotal);

  return {
    activeItemCount,
    cancelledItemCount,
    contractTotal: roundMoney(contractTotal),
    approvedVariationTotal: roundMoney(approvedVariationTotal),
    pendingVariationTotal: roundMoney(pendingVariationTotal),
    revisedTotal: roundMoney(revisedTotal),
    vatTotal: roundMoney(vatTotal),
    grossRevisedTotal: roundMoney(grossRevisedTotal),
    byCostCode: Object.fromEntries(
      Object.entries(byCostCode).map(([k, v]) => [k, roundMoney(v)])
    ),
  };
}

const UNIT_CANONICAL_MAP: Record<string, string> = {
  m3: "M3",
  "م3": "M3",
  "م٣": "M3",
  cum: "M3",
  m2: "M2",
  "م2": "M2",
  "م٢": "M2",
  sqm: "M2",
  m: "LM",
  lm: "LM",
  "م": "LM",
  "م.ط": "LM",
  ton: "TON",
  t: "TON",
  "طن": "TON",
  kg: "KG",
  "كجم": "KG",
  no: "NO",
  nos: "NO",
  pcs: "NO",
  "عدد": "NO",
  "قطعة": "NO",
  ls: "LS",
  lumpsum: "LS",
  "مقطوعية": "LS",
};

export function normalizeBoqUnit(unit: string): string {
  const key = String(unit || "").trim().toLowerCase();
  return UNIT_CANONICAL_MAP[key] ?? key.toUpperCase();
}

export function areUnitsCompatible(unitA: string, unitB: string): boolean {
  return normalizeBoqUnit(unitA) === normalizeBoqUnit(unitB);
}

export interface BoqRevisionSnapshotLine {
  itemNo: string;
  description: string;
  unit: string;
  qty: number;
  unitRate: number;
  totalAmount: number;
}

export interface BoqRevisionDiffItem {
  itemNo: string;
  changeType: "ADDED" | "REMOVED" | "MODIFIED" | "UNCHANGED";
  prevQty: number | null;
  currQty: number | null;
  prevRate: number | null;
  currRate: number | null;
  prevTotal: number;
  currTotal: number;
  deltaAmount: number;
}

export function diffBoqRevisions(
  previousLines: BoqRevisionSnapshotLine[],
  currentLines: BoqRevisionSnapshotLine[]
): { items: BoqRevisionDiffItem[]; netDelta: number } {
  const prevMap = new Map(previousLines.map((l) => [l.itemNo, l]));
  const currMap = new Map(currentLines.map((l) => [l.itemNo, l]));
  const allKeys = Array.from(new Set([...prevMap.keys(), ...currMap.keys()])).sort();

  const items: BoqRevisionDiffItem[] = [];
  let netDelta = new Decimal(0);

  for (const itemNo of allKeys) {
    const p = prevMap.get(itemNo);
    const c = currMap.get(itemNo);

    if (!p && c) {
      const delta = toDecimal(c.totalAmount);
      netDelta = netDelta.plus(delta);
      items.push({
        itemNo,
        changeType: "ADDED",
        prevQty: null,
        currQty: c.qty,
        prevRate: null,
        currRate: c.unitRate,
        prevTotal: 0,
        currTotal: roundMoney(delta),
        deltaAmount: roundMoney(delta),
      });
    } else if (p && !c) {
      const delta = toDecimal(p.totalAmount).neg();
      netDelta = netDelta.plus(delta);
      items.push({
        itemNo,
        changeType: "REMOVED",
        prevQty: p.qty,
        currQty: null,
        prevRate: p.unitRate,
        currRate: null,
        prevTotal: roundMoney(toDecimal(p.totalAmount)),
        currTotal: 0,
        deltaAmount: roundMoney(delta),
      });
    } else if (p && c) {
      const delta = toDecimal(c.totalAmount).minus(p.totalAmount);
      const changed =
        p.qty !== c.qty || p.unitRate !== c.unitRate || !delta.isZero();
      netDelta = netDelta.plus(delta);
      items.push({
        itemNo,
        changeType: changed ? "MODIFIED" : "UNCHANGED",
        prevQty: p.qty,
        currQty: c.qty,
        prevRate: p.unitRate,
        currRate: c.unitRate,
        prevTotal: roundMoney(toDecimal(p.totalAmount)),
        currTotal: roundMoney(toDecimal(c.totalAmount)),
        deltaAmount: roundMoney(delta),
      });
    }
  }

  return { items, netDelta: roundMoney(netDelta) };
}
