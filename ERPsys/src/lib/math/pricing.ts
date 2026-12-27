import Decimal from "decimal.js";
import {
  DecimalInput,
  rebarWeightPerMeter,
  roundMoney,
  toDecimal,
} from "./calculations";

export interface RateAnalysisMarkupInput {
  directCostPerUnit: DecimalInput;
  overheadPct?: DecimalInput;
  profitPct?: DecimalInput;
  currentUnitRate?: DecimalInput;
}

export interface RateAnalysisMarkupResult {
  directCostPerUnit: number;
  overheadPct: number;
  overheadAmount: number;
  costWithOverhead: number;
  profitPct: number;
  profitAmount: number;
  recommendedUnitRate: number;
  currentUnitRate: number | null;
  varianceVsCurrent: number | null;
  effectiveMarginPct: number | null;
}

/**
 * Computes recommended unit selling rate from direct unit cost + indirect overhead % + profit %.
 * Formula:
 *   costWithOverhead = directCost * (1 + overheadPct)
 *   recommendedUnitRate = costWithOverhead * (1 + profitPct)
 */
export function calculateRateMarkup(
  input: RateAnalysisMarkupInput
): RateAnalysisMarkupResult {
  const direct = toDecimal(input.directCostPerUnit);
  const overheadPct = toDecimal(input.overheadPct ?? 0);
  const profitPct = toDecimal(input.profitPct ?? 0);

  if (direct.lt(0)) {
    throw new Error("Direct cost cannot be negative");
  }
  if (overheadPct.lt(0) || overheadPct.gt(1)) {
    throw new Error("overheadPct must be between 0 and 1");
  }
  if (profitPct.lt(0) || profitPct.gt(1)) {
    throw new Error("profitPct must be between 0 and 1");
  }

  const overheadAmountDec = direct.mul(overheadPct).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const costWithOverheadDec = direct.plus(overheadAmountDec);
  const profitAmountDec = costWithOverheadDec
    .mul(profitPct)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const recommendedDec = costWithOverheadDec.plus(profitAmountDec);

  let currentUnitRate: number | null = null;
  let varianceVsCurrent: number | null = null;
  let effectiveMarginPct: number | null = null;

  if (input.currentUnitRate !== undefined && input.currentUnitRate !== null) {
    const currDec = toDecimal(input.currentUnitRate);
    if (currDec.lt(0)) {
      throw new Error("currentUnitRate cannot be negative");
    }
    currentUnitRate = roundMoney(currDec);
    varianceVsCurrent = roundMoney(currDec.minus(recommendedDec));
    if (currDec.gt(0)) {
      effectiveMarginPct = currDec
        .minus(direct)
        .div(currDec)
        .mul(100)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();
    }
  }

  return {
    directCostPerUnit: roundMoney(direct),
    overheadPct: overheadPct.toNumber(),
    overheadAmount: roundMoney(overheadAmountDec),
    costWithOverhead: roundMoney(costWithOverheadDec),
    profitPct: profitPct.toNumber(),
    profitAmount: roundMoney(profitAmountDec),
    recommendedUnitRate: roundMoney(recommendedDec),
    currentUnitRate,
    varianceVsCurrent,
    effectiveMarginPct,
  };
}

export interface BbsLineInput {
  barMark: string;
  elementName: string;
  diameterMm: number;
  lengthM: DecimalInput;
  countPerMember: number;
  membersCount?: number;
  wastePct?: DecimalInput;
}

export interface BbsLineResult {
  barMark: string;
  elementName: string;
  diameterMm: number;
  weightPerMeterKg: number;
  totalLengthM: number;
  theoreticalWeightKg: number;
  wasteWeightKg: number;
  totalWeightKg: number;
  totalWeightTon: number;
}

/**
 * Calculates Bar Bending Schedule (BBS) steel weight using standard d^2 / 162 kg/m.
 */
export function calculateBbsLine(input: BbsLineInput): BbsLineResult {
  const lengthDec = toDecimal(input.lengthM);
  const wastePctDec = toDecimal(input.wastePct ?? 0);
  const members = input.membersCount ?? 1;

  if (lengthDec.lte(0)) {
    throw new Error("Bar length must be positive");
  }
  if (!Number.isInteger(input.countPerMember) || input.countPerMember <= 0) {
    throw new Error("countPerMember must be a positive integer");
  }
  if (!Number.isInteger(members) || members <= 0) {
    throw new Error("membersCount must be a positive integer");
  }
  if (wastePctDec.lt(0) || wastePctDec.gt(1)) {
    throw new Error("wastePct must be between 0 and 1");
  }

  const unitWeight = rebarWeightPerMeter(input.diameterMm);
  const totalLenDec = lengthDec.mul(input.countPerMember).mul(members);
  const theoKgDec = totalLenDec.mul(unitWeight);
  const wasteKgDec = theoKgDec.mul(wastePctDec);
  const totalKgDec = theoKgDec.plus(wasteKgDec);
  const totalTonDec = totalKgDec.div(1000);

  return {
    barMark: input.barMark.trim(),
    elementName: input.elementName.trim(),
    diameterMm: input.diameterMm,
    weightPerMeterKg: unitWeight,
    totalLengthM: totalLenDec.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(),
    theoreticalWeightKg: theoKgDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    wasteWeightKg: wasteKgDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    totalWeightKg: totalKgDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    totalWeightTon: totalTonDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

export function summarizeBbsSchedule(lines: BbsLineInput[]) {
  const evaluated = lines.map(calculateBbsLine);
  const byDiameter: Record<number, { lengthM: Decimal; weightKg: Decimal }> = {};
  let totalWeightKg = new Decimal(0);

  for (const line of evaluated) {
    totalWeightKg = totalWeightKg.plus(line.totalWeightKg);
    const entry = byDiameter[line.diameterMm] ?? {
      lengthM: new Decimal(0),
      weightKg: new Decimal(0),
    };
    entry.lengthM = entry.lengthM.plus(line.totalLengthM);
    entry.weightKg = entry.weightKg.plus(line.totalWeightKg);
    byDiameter[line.diameterMm] = entry;
  }

  return {
    lines: evaluated,
    totalWeightKg: totalWeightKg.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    totalWeightTon: totalWeightKg.div(1000).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    byDiameter: Object.entries(byDiameter)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([diameterMm, v]) => ({
        diameterMm: Number(diameterMm),
        totalLengthM: v.lengthM.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
        totalWeightKg: v.weightKg.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
        totalWeightTon: v.weightKg.div(1000).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      })),
  };
}
