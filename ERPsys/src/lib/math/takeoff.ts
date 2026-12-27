import Decimal from "decimal.js";
import { roundMoney, toDecimal } from "./calculations";

/**
 * Safe recursive-descent arithmetic evaluator for Quantity Surveying Takeoff formulas
 * (e.g. "4 * 12.5 * 0.6", "(5 + 3.2) * 2 - 1.8").
 * Never uses eval() or Function().
 */
export function evaluateTakeoffFormula(formula: string): number {
  const cleaned = formula.replace(/\s+/g, "");
  if (!cleaned) {
    throw new Error("صيغة الحصر فارغة");
  }
  if (!/^[0-9+\-*/().]+$/.test(cleaned)) {
    throw new Error("صيغة الحصر تحتوي على رموز غير مسموحة");
  }

  let pos = 0;

  function peek(): string {
    return cleaned[pos] ?? "";
  }

  function consume(): string {
    return cleaned[pos++] ?? "";
  }

  function parseExpression(): Decimal {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      left = op === "+" ? left.plus(right) : left.minus(right);
    }
    return left;
  }

  function parseTerm(): Decimal {
    let left = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = consume();
      const right = parseFactor();
      if (op === "/") {
        if (right.isZero()) {
          throw new Error("لا يمكن القسمة على صفر في صيغة الحصر");
        }
        left = left.div(right);
      } else {
        left = left.mul(right);
      }
    }
    return left;
  }

  function parseFactor(): Decimal {
    if (peek() === "(") {
      consume();
      const val = parseExpression();
      if (consume() !== ")") {
        throw new Error("أقواس غير متوازنة في صيغة الحصر");
      }
      return val;
    }

    if (peek() === "-") {
      consume();
      return parseFactor().neg();
    }

    if (peek() === "+") {
      consume();
      return parseFactor();
    }

    const start = pos;
    let dotCount = 0;
    while (
      pos < cleaned.length &&
      (/[0-9]/.test(cleaned[pos]) || cleaned[pos] === ".")
    ) {
      if (cleaned[pos] === ".") dotCount++;
      pos++;
    }

    if (pos === start || dotCount > 1) {
      throw new Error("رقم غير صالح في صيغة الحصر");
    }

    return new Decimal(cleaned.slice(start, pos));
  }

  const result = parseExpression();
  if (pos !== cleaned.length) {
    throw new Error("صيغة حصر غير صالحة");
  }

  return result.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

export interface BoqSummaryItem {
  qty: number | string;
  approvedVariationQty: number | string;
  executedQty: number | string;
  certifiedQty: number | string;
  unitRate: number | string;
}

export function calculateBoqPortfolioSummary(items: BoqSummaryItem[]) {
  let contractTotal = new Decimal(0);
  let revisedTotal = new Decimal(0);
  let measuredTotal = new Decimal(0);
  let certifiedTotal = new Decimal(0);

  for (const item of items) {
    const rate = toDecimal(item.unitRate);
    const qty = toDecimal(item.qty);
    const varQty = toDecimal(item.approvedVariationQty);
    const execQty = toDecimal(item.executedQty);
    const certQty = toDecimal(item.certifiedQty);

    contractTotal = contractTotal.plus(qty.mul(rate));
    revisedTotal = revisedTotal.plus(qty.plus(varQty).mul(rate));
    measuredTotal = measuredTotal.plus(execQty.mul(rate));
    certifiedTotal = certifiedTotal.plus(certQty.mul(rate));
  }

  const completionPct = revisedTotal.gt(0)
    ? measuredTotal.div(revisedTotal).mul(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber()
    : 0;

  return {
    contractTotal: roundMoney(contractTotal),
    revisedTotal: roundMoney(revisedTotal),
    measuredTotal: roundMoney(measuredTotal),
    certifiedTotal: roundMoney(certifiedTotal),
    remainingTotal: roundMoney(Decimal.max(0, revisedTotal.minus(measuredTotal))),
    completionPct,
  };
}

export type StructuralElementType = "FOOTING" | "COLUMN" | "BEAM" | "SLAB";

export interface StructuralElementInput {
  elementName: string;
  elementType: StructuralElementType;
  lengthM: number | string;
  widthM: number | string;
  heightOrThicknessM: number | string;
  count: number;
  deductionAreaM2?: number | string;
  includeBeamSoffit?: boolean;
}

export interface StructuralElementResult {
  elementName: string;
  elementType: StructuralElementType;
  count: number;
  concreteVolumeM3: number;
  formworkAreaM2: number;
  formulaText: string;
}

/**
 * Calculates exact concrete volume (m3) and formwork contact area (m2)
 * for structural elements (FOOTING, COLUMN, BEAM, SLAB).
 */
export function calculateStructuralElement(
  input: StructuralElementInput
): StructuralElementResult {
  const L = toDecimal(input.lengthM);
  const W = toDecimal(input.widthM);
  const H = toDecimal(input.heightOrThicknessM);
  const deduction = toDecimal(input.deductionAreaM2 ?? 0);

  if (L.lte(0) || W.lte(0) || H.lte(0)) {
    throw new Error("أبعاد العنصر الإنشائي يجب أن تكون أكبر من صفر");
  }
  if (!Number.isInteger(input.count) || input.count <= 0) {
    throw new Error("عدد العناصر يجب أن يكون رقماً صحيحاً موجباً");
  }
  if (deduction.lt(0)) {
    throw new Error("مساحة الخصم لا يمكن أن تكون سالبة");
  }

  const cnt = new Decimal(input.count);
  let volumeDec = new Decimal(0);
  let formworkDec = new Decimal(0);
  let formulaText = "";

  if (input.elementType === "SLAB") {
    const grossArea = L.mul(W);
    if (deduction.gt(grossArea)) {
      throw new Error("مساحة الفتحات/الخصم تتجاوز مساحة البلاطة الإجمالية");
    }
    const netArea = grossArea.minus(deduction);
    volumeDec = netArea.mul(H).mul(cnt);
    formworkDec = netArea.mul(cnt);
    formulaText = `(${L}×${W}${deduction.gt(0) ? ` - ${deduction}` : ""}) × ${H} × ${cnt}`;
  } else if (input.elementType === "BEAM") {
    volumeDec = L.mul(W).mul(H).mul(cnt);
    const includeSoffit = input.includeBeamSoffit ?? true;
    const perimeter = includeSoffit
      ? new Decimal(2).mul(H).plus(W)
      : new Decimal(2).mul(H);
    formworkDec = perimeter.mul(L).mul(cnt);
    formulaText = `حجم: ${L}×${W}×${H}×${cnt} | شدة: ${perimeter}×${L}×${cnt}`;
  } else {
    // FOOTING or COLUMN
    volumeDec = L.mul(W).mul(H).mul(cnt);
    formworkDec = new Decimal(2).mul(L.plus(W)).mul(H).mul(cnt);
    formulaText = `حجم: ${L}×${W}×${H}×${cnt} | شدة: 2×(${L}+${W})×${H}×${cnt}`;
  }

  return {
    elementName: input.elementName.trim(),
    elementType: input.elementType,
    count: input.count,
    concreteVolumeM3: volumeDec.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(),
    formworkAreaM2: formworkDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    formulaText,
  };
}

export function summarizeStructuralTakeoff(elements: StructuralElementInput[]) {
  const lines = elements.map(calculateStructuralElement);
  let totalConcreteM3 = new Decimal(0);
  let totalFormworkM2 = new Decimal(0);

  for (const l of lines) {
    totalConcreteM3 = totalConcreteM3.plus(l.concreteVolumeM3);
    totalFormworkM2 = totalFormworkM2.plus(l.formworkAreaM2);
  }

  return {
    lines,
    totalConcreteM3: totalConcreteM3.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(),
    totalFormworkM2: totalFormworkM2.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

export type ReconciliationStatus =
  | "WITHIN_ALLOWANCE"
  | "OVER_CONSUMPTION"
  | "UNDER_CONSUMPTION"
  | "NO_ESTIMATE_DATA";

export interface MaterialReconciliationInput {
  costCode: string;
  label: string;
  theoreticalWithWasteQty: number | string;
  actualIssuedQty: number | string;
  tolerancePct?: number;
}

export interface MaterialReconciliationResult {
  costCode: string;
  label: string;
  theoreticalWithWasteQty: number;
  actualIssuedQty: number;
  varianceQty: number;
  variancePct: number | null;
  status: ReconciliationStatus;
}

/**
 * Reconciles theoretical estimated material quantity (including waste)
 * against actual site stock issues (StockMove OUT).
 */
export function calculateMaterialReconciliation(
  input: MaterialReconciliationInput
): MaterialReconciliationResult {
  const theo = toDecimal(input.theoreticalWithWasteQty);
  const actual = toDecimal(input.actualIssuedQty);
  const tol = toDecimal(input.tolerancePct ?? 0.05);

  if (theo.lt(0) || actual.lt(0) || tol.lt(0)) {
    throw new Error("Reconciliation quantities and tolerance cannot be negative");
  }

  const variance = actual.minus(theo);

  if (theo.isZero()) {
    return {
      costCode: input.costCode,
      label: input.label,
      theoreticalWithWasteQty: 0,
      actualIssuedQty: actual.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      varianceQty: variance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      variancePct: null,
      status: actual.gt(0) ? "NO_ESTIMATE_DATA" : "WITHIN_ALLOWANCE",
    };
  }

  const variancePctDec = variance.div(theo).mul(100);
  const absRatio = variance.abs().div(theo);

  let status: ReconciliationStatus = "WITHIN_ALLOWANCE";
  if (absRatio.gt(tol)) {
    status = variance.gt(0) ? "OVER_CONSUMPTION" : "UNDER_CONSUMPTION";
  }

  return {
    costCode: input.costCode,
    label: input.label,
    theoreticalWithWasteQty: theo.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    actualIssuedQty: actual.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    varianceQty: variance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    variancePct: variancePctDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    status,
  };
}
