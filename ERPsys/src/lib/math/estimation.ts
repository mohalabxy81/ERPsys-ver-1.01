import Decimal from "decimal.js";
import { DecimalInput, toDecimal } from "./calculations";

export interface OpeningInput {
  label: string;
  openingType: string;
  widthM: DecimalInput;
  heightM: DecimalInput;
  count: number;
}

export interface SpaceGeometryInput {
  lengthM: DecimalInput;
  widthM: DecimalInput;
  heightM: DecimalInput;
  openings?: OpeningInput[];
  manualFloorArea?: DecimalInput;
  manualWallArea?: DecimalInput;
  manualCeilingArea?: DecimalInput;
  areaAdjustmentReason?: string | null;
}

export interface SpaceGeometryResult {
  calculatedFloorArea: number;
  calculatedCeilingArea: number;
  grossWallArea: number;
  openingsDeductionArea: number;
  calculatedNetWallArea: number;
  effectiveFloorArea: number;
  effectiveCeilingArea: number;
  effectiveWallArea: number;
  isManuallyAdjusted: boolean;
  hasGeometryConflict: boolean;
  geometryWarnings: string[];
  areaAdjustmentReason: string | null;
  formulas: {
    floor: string;
    ceiling: string;
    grossWalls: string;
    openings: string;
    netWalls: string;
  };
}

/**
 * Computes exact space geometry (floor, ceiling, gross walls, opening deductions, net walls)
 * with Decimal.js precision and step-by-step equations.
 * Rejects negative dimensions/counts and surfaces geometric conflicts explicitly instead of hiding them.
 */
export function calculateSpaceGeometry(input: SpaceGeometryInput): SpaceGeometryResult {
  const L = toDecimal(input.lengthM);
  const W = toDecimal(input.widthM);
  const H = toDecimal(input.heightM);

  if (L.lt(0) || W.lt(0) || H.lt(0)) {
    throw new Error("Space dimensions cannot be negative");
  }

  const floorDec = L.mul(W);
  const ceilingDec = L.mul(W);
  const grossWallsDec = new Decimal(2).mul(L.plus(W)).mul(H);

  let openingsDec = new Decimal(0);
  const openingParts: string[] = [];

  for (const op of input.openings ?? []) {
    const ow = toDecimal(op.widthM);
    const oh = toDecimal(op.heightM);
    if (!Number.isInteger(op.count) || op.count < 0) {
      throw new Error(`Opening count must be a non-negative integer (${op.label})`);
    }
    if (ow.lt(0) || oh.lt(0)) {
      throw new Error("Opening dimensions cannot be negative");
    }
    const cnt = op.count;
    const area = ow.mul(oh).mul(cnt);
    openingsDec = openingsDec.plus(area);
    if (cnt > 0) {
      openingParts.push(`${cnt}×(${ow.toString()}×${oh.toString()})`);
    }
  }

  const rawNetWallsDec = grossWallsDec.minus(openingsDec);
  const geometryWarnings: string[] = [];
  const hasGeometryConflict = rawNetWallsDec.lt(0);
  if (hasGeometryConflict) {
    geometryWarnings.push(
      `تعارض هندسي: مساحة الفتحات (${openingsDec.toDecimalPlaces(2).toString()} م²) تتجاوز مساحة الجدران الإجمالية (${grossWallsDec.toDecimalPlaces(2).toString()} م²)`
    );
  }

  const hasManualFloor = input.manualFloorArea !== null && input.manualFloorArea !== undefined;
  const hasManualWall = input.manualWallArea !== null && input.manualWallArea !== undefined;
  const hasManualCeiling =
    input.manualCeilingArea !== null && input.manualCeilingArea !== undefined;

  const effFloor = hasManualFloor ? toDecimal(input.manualFloorArea) : floorDec;
  const effWall = hasManualWall ? toDecimal(input.manualWallArea) : rawNetWallsDec;
  const effCeiling = hasManualCeiling ? toDecimal(input.manualCeilingArea) : ceilingDec;

  if (
    (hasManualFloor && effFloor.lt(0)) ||
    (hasManualWall && effWall.lt(0)) ||
    (hasManualCeiling && effCeiling.lt(0))
  ) {
    throw new Error("Manual area overrides cannot be negative");
  }

  return {
    calculatedFloorArea: floorDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    calculatedCeilingArea: ceilingDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    grossWallArea: grossWallsDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    openingsDeductionArea: openingsDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    calculatedNetWallArea: rawNetWallsDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    effectiveFloorArea: effFloor.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    effectiveCeilingArea: effCeiling.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    effectiveWallArea: effWall.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    isManuallyAdjusted: hasManualFloor || hasManualWall || hasManualCeiling,
    hasGeometryConflict,
    geometryWarnings,
    areaAdjustmentReason: input.areaAdjustmentReason ?? null,
    formulas: {
      floor: `${L.toString()} × ${W.toString()} = ${floorDec.toDecimalPlaces(2).toString()} م²`,
      ceiling: `${L.toString()} × ${W.toString()} = ${ceilingDec.toDecimalPlaces(2).toString()} م²`,
      grossWalls: `2 × (${L.toString()} + ${W.toString()}) × ${H.toString()} = ${grossWallsDec.toDecimalPlaces(2).toString()} م²`,
      openings:
        openingParts.length > 0
          ? `${openingParts.join(" + ")} = ${openingsDec.toDecimalPlaces(2).toString()} م²`
          : "0 م²",
      netWalls: `${grossWallsDec.toDecimalPlaces(2).toString()} - ${openingsDec.toDecimalPlaces(2).toString()} = ${rawNetWallsDec.toDecimalPlaces(2).toString()} م²`,
    },
  };
}

export interface MaterialEstimateInput {
  surfaceArea: DecimalInput;
  coatsCount: number;
  coverageRatePerUnit?: DecimalInput | null;
  wastePct?: DecimalInput | null;
  packContentQty?: DecimalInput | null;
  isTechnicalVerified?: boolean;
}

export interface MaterialEstimateResult {
  status: "OK" | "INCOMPLETE_TECHNICAL_DATA";
  missingFields: string[];
  theoreticalQty: number | null;
  wasteQty: number | null;
  totalWithWasteQty: number | null;
  commercialPackCount: number | null;
  isTechnicalVerified: boolean;
  formulaText: string;
}

/**
 * Estimates material quantity and commercial pack count (rounded UP) from surface area.
 * NEVER fabricates missing coverageRatePerUnit, wastePct, or packContentQty,
 * and rejects negative/invalid inputs explicitly.
 */
export function estimateMaterialFromSurface(
  input: MaterialEstimateInput
): MaterialEstimateResult {
  const area = toDecimal(input.surfaceArea);
  if (area.lt(0)) {
    throw new Error("Surface area cannot be negative");
  }
  if (!Number.isInteger(input.coatsCount) || input.coatsCount <= 0) {
    throw new Error("coatsCount must be a positive integer");
  }
  const coats = input.coatsCount;

  if (
    input.wastePct !== null &&
    input.wastePct !== undefined &&
    toDecimal(input.wastePct).lt(0)
  ) {
    throw new Error("wastePct cannot be negative");
  }

  const missingFields: string[] = [];
  if (
    input.coverageRatePerUnit === null ||
    input.coverageRatePerUnit === undefined ||
    toDecimal(input.coverageRatePerUnit).lte(0)
  ) {
    missingFields.push("معدل التغطية / الاستهلاك (coverageRatePerUnit)");
  }
  if (input.wastePct === null || input.wastePct === undefined) {
    missingFields.push("نسبة الهالك (wastePct)");
  }
  if (
    input.packContentQty === null ||
    input.packContentQty === undefined ||
    toDecimal(input.packContentQty).lte(0)
  ) {
    missingFields.push("محتوى العبوة (packContentQty)");
  }

  if (missingFields.length > 0) {
    return {
      status: "INCOMPLETE_TECHNICAL_DATA",
      missingFields,
      theoreticalQty: null,
      wasteQty: null,
      totalWithWasteQty: null,
      commercialPackCount: null,
      isTechnicalVerified: false,
      formulaText: `معلومات فنية ناقصة: ${missingFields.join("، ")}`,
    };
  }

  const coverage = toDecimal(input.coverageRatePerUnit);
  const wastePct = toDecimal(input.wastePct);
  const packQty = toDecimal(input.packContentQty);

  const theoreticalDec = area.mul(coats).div(coverage);
  const wasteDec = theoreticalDec.mul(wastePct);
  const totalDec = theoreticalDec.plus(wasteDec);
  const packsCeil = totalDec.div(packQty).ceil().toNumber();

  return {
    status: "OK",
    missingFields: [],
    theoreticalQty: theoreticalDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    wasteQty: wasteDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    totalWithWasteQty: totalDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    commercialPackCount: packsCeil,
    isTechnicalVerified: Boolean(input.isTechnicalVerified),
    formulaText: `((${area.toDecimalPlaces(2)} × ${coats}) ÷ ${coverage}) × (1 + ${wastePct}) = ${totalDec.toDecimalPlaces(2)} ← ${packsCeil} عبوة`,
  };
}

export interface MepPreliminaryInput {
  discipline: "ELECTRICAL" | "PLUMBING" | "HVAC" | "INSULATION";
  basis: "POINTS" | "LENGTH_M" | "UNITS" | "AREA_M2";
  measuredValue: DecimalInput;
  wastePct?: DecimalInput;
  engineerApproved?: boolean;
}

export function createMepPreliminaryEstimate(input: MepPreliminaryInput) {
  const val = toDecimal(input.measuredValue);
  if (val.lt(0)) throw new Error("Measured value cannot be negative");
  const waste = toDecimal(input.wastePct ?? 0);
  if (waste.lt(0)) throw new Error("wastePct cannot be negative");
  const totalWithWaste = val.mul(new Decimal(1).plus(waste));

  return {
    discipline: input.discipline,
    basis: input.basis,
    theoreticalQty: val.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    totalWithWasteQty: totalWithWaste.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    isPreliminary: !input.engineerApproved,
    requiresEngineerSignoff: !input.engineerApproved,
    note: input.engineerApproved
      ? "معتمد هندسياً"
      : "تقدير أولي — يتطلب اعتماد مهندس التخصص (لا يُستنتج من المساحة وحدها)",
  };
}
