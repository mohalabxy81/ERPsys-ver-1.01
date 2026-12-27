import Decimal from "decimal.js";
import { DecimalInput, roundMoney, toDecimal } from "./calculations";

export interface ThreeWayMatchLineInput {
  lineNo: string;
  poQty: DecimalInput;
  poUnitPrice: DecimalInput;
  grnQty: DecimalInput;
  previouslyInvoicedQty?: DecimalInput;
  invoiceQty: DecimalInput;
  invoiceUnitPrice: DecimalInput;
}

export interface ThreeWayMatchResult {
  matchStatus: "MATCHED" | "MISMATCH";
  reasons: string[];
}

export interface ThreeWayMatchOptions {
  toleranceQtyPct?: number;
  tolerancePricePct?: number;
  allowPartial?: boolean;
}

/**
 * Line-by-line 3-Way Match (PO Line <-> GRN <-> AP Invoice).
 * Blocks payment (422) when quantity or unit price variance exceeds tolerance (default 2%),
 * or when invoiced quantity exceeds remaining received quantity.
 */
export function evaluateThreeWayMatch(
  lines: ThreeWayMatchLineInput[],
  toleranceQtyPctOrOptions: number | ThreeWayMatchOptions = 0.02,
  tolerancePricePctArg = 0.02
): ThreeWayMatchResult {
  const opts: ThreeWayMatchOptions =
    typeof toleranceQtyPctOrOptions === "number"
      ? {
          toleranceQtyPct: toleranceQtyPctOrOptions,
          tolerancePricePct: tolerancePricePctArg,
          allowPartial: false,
        }
      : toleranceQtyPctOrOptions;

  const reasons: string[] = [];
  const tolQty = toDecimal(opts.toleranceQtyPct ?? 0.02);
  const tolPrice = toDecimal(opts.tolerancePricePct ?? 0.02);
  const allowPartial = Boolean(opts.allowPartial);

  if (lines.length === 0) {
    return { matchStatus: "MISMATCH", reasons: ["لا توجد بنود للمطابقة"] };
  }

  for (const line of lines) {
    const poQty = toDecimal(line.poQty);
    const grnQty = toDecimal(line.grnQty);
    const prevInvQty = toDecimal(line.previouslyInvoicedQty ?? 0);
    const invQty = toDecimal(line.invoiceQty);
    const poPrice = toDecimal(line.poUnitPrice);
    const invPrice = toDecimal(line.invoiceUnitPrice);

    if (invQty.lte(0)) {
      reasons.push(`البند ${line.lineNo}: كمية الفاتورة يجب أن تكون أكبر من صفر`);
      continue;
    }

    if (invPrice.lt(0)) {
      reasons.push(`البند ${line.lineNo}: سعر الوحدة في الفاتورة لا يمكن أن يكون سالباً`);
      continue;
    }

    if (grnQty.lte(0)) {
      reasons.push(`البند ${line.lineNo}: لم يتم استلام بضاعة (GRN = 0)`);
      continue;
    }

    if (allowPartial) {
      const remainingGrnQty = grnQty.minus(prevInvQty);
      if (remainingGrnQty.lte(0)) {
        reasons.push(`البند ${line.lineNo}: تم فوترة كامل الكمية المستلمة مسبقاً`);
        continue;
      }
      if (invQty.gt(remainingGrnQty)) {
        reasons.push(
          `البند ${line.lineNo}: الكمية المفوترة (${invQty.toString()}) تتجاوز المتبقي من الكمية المستلمة (${remainingGrnQty.toString()})`
        );
      }
      if (prevInvQty.plus(invQty).gt(poQty.mul(new Decimal(1).plus(tolQty)))) {
        reasons.push(`البند ${line.lineNo}: إجمالي الكمية المفوترة يتجاوز كمية أمر الشراء`);
      }
    } else {
      if (invQty.gt(poQty.mul(new Decimal(1).plus(tolQty)))) {
        reasons.push(`البند ${line.lineNo}: كمية الفاتورة تتجاوز كمية أمر الشراء`);
      }

      const qtyVariance = invQty.minus(grnQty).abs().div(grnQty);
      if (qtyVariance.gt(tolQty)) {
        reasons.push(
          `البند ${line.lineNo}: فرق الكمية عن سند الاستلام (${qtyVariance
            .mul(100)
            .toDecimalPlaces(2)}%) يتجاوز حد التسامح`
        );
      }
    }

    if (poPrice.gt(0)) {
      const priceVariance = invPrice.minus(poPrice).abs().div(poPrice);
      if (priceVariance.gt(tolPrice)) {
        reasons.push(
          `البند ${line.lineNo}: فرق السعر عن أمر الشراء (${priceVariance
            .mul(100)
            .toDecimalPlaces(2)}%) يتجاوز حد التسامح`
        );
      }
    }
  }

  return {
    matchStatus: reasons.length === 0 ? "MATCHED" : "MISMATCH",
    reasons,
  };
}

/**
 * Moving Weighted Average inventory valuation.
 */
export function calculateMovingWeightedAverage(params: {
  currentQty: DecimalInput;
  currentAvgCost: DecimalInput;
  incomingQty: DecimalInput;
  incomingUnitCost: DecimalInput;
}): { newQty: number; newAvgCost: number } {
  const curQty = toDecimal(params.currentQty);
  const curCost = toDecimal(params.currentAvgCost);
  const incQty = toDecimal(params.incomingQty);
  const incCost = toDecimal(params.incomingUnitCost);

  if (incQty.lte(0)) {
    throw new Error("Incoming quantity must be positive");
  }

  const totalQty = curQty.plus(incQty);
  const totalValue = curQty.mul(curCost).plus(incQty.mul(incCost));
  const newAvg = totalValue.div(totalQty);

  return {
    newQty: totalQty.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    newAvgCost: roundMoney(newAvg),
  };
}

/**
 * Prevents negative stock balances on OUT/ISSUE moves.
 */
export function assertNonNegativeStock(
  currentQty: DecimalInput,
  outgoingQty: DecimalInput
): number {
  const cur = toDecimal(currentQty);
  const out = toDecimal(outgoingQty);
  if (out.lte(0)) {
    throw new Error("Outgoing quantity must be positive");
  }
  const remaining = cur.minus(out);
  if (remaining.lt(0)) {
    throw new Error("NEGATIVE_STOCK");
  }
  return remaining.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}
