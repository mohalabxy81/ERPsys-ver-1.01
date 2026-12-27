import Decimal from "decimal.js";

// Configure Decimal.js globally for exact financial/engineering precision (ROUND_HALF_UP)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = Decimal.Value | null | undefined;

export function toDecimal(value: DecimalInput): Decimal {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }
  return new Decimal(value);
}

export function roundMoney(value: Decimal): number {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function roundMoneyString(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/**
 * BOQ line total = round(qty * unitRate, 2) using ROUND_HALF_UP.
 */
export function calculateBoqLineTotal(qty: DecimalInput, unitRate: DecimalInput): number {
  return roundMoney(toDecimal(qty).mul(toDecimal(unitRate)));
}

/**
 * RateAnalysis net cost = qtyPerUnit * unitCost * (1 + wastePct).
 * Waste is applied ONCE here per RateAnalysis line (e.g. wastePct = 0.05 for 5%).
 */
export function calculateRateAnalysisNetCost(
  qtyPerUnit: DecimalInput,
  unitCost: DecimalInput,
  wastePct: DecimalInput = 0
): number {
  const q = toDecimal(qtyPerUnit);
  const c = toDecimal(unitCost);
  const w = toDecimal(wastePct);
  return roundMoney(q.mul(c).mul(new Decimal(1).plus(w)));
}

/**
 * Standard steel rebar weight (kg/m) = (diameterMm^2) / 162, rounded to 4 decimals.
 */
export function rebarWeightPerMeter(diameterMm: DecimalInput): number {
  const d = toDecimal(diameterMm);
  if (d.lte(0)) {
    throw new Error("diameterMm must be positive");
  }
  return d
    .mul(d)
    .div(162)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toNumber();
}

/**
 * Earned Value Management (EVM) metrics.
 * Never fabricates default CPI/SPI/BAC when data is missing: returns status "NO_DATA".
 */
export interface EvmResult {
  status: "OK" | "NO_DATA";
  bac: number;
  pv: number;
  ev: number;
  ac: number;
  cv: number | null;
  sv: number | null;
  cpi: number | null;
  spi: number | null;
  eac: number | null;
  vac: number | null;
}

export function calculateEvm(params: {
  bac: DecimalInput;
  pv: DecimalInput;
  ev: DecimalInput;
  ac: DecimalInput;
}): EvmResult {
  const bac = toDecimal(params.bac);
  const pv = toDecimal(params.pv);
  const ev = toDecimal(params.ev);
  const ac = toDecimal(params.ac);

  if (bac.lte(0) || (pv.lte(0) && ev.lte(0) && ac.lte(0))) {
    return {
      status: "NO_DATA",
      bac: roundMoney(bac),
      pv: roundMoney(pv),
      ev: roundMoney(ev),
      ac: roundMoney(ac),
      cv: null,
      sv: null,
      cpi: null,
      spi: null,
      eac: null,
      vac: null,
    };
  }

  const cv = roundMoney(ev.minus(ac));
  const sv = roundMoney(ev.minus(pv));
  const cpiDec = ac.gt(0) ? ev.div(ac) : null;
  const spiDec = pv.gt(0) ? ev.div(pv) : null;
  const eacDec = cpiDec && cpiDec.gt(0) ? bac.div(cpiDec) : null;
  const vacDec = eacDec ? bac.minus(eacDec) : null;

  return {
    status: "OK",
    bac: roundMoney(bac),
    pv: roundMoney(pv),
    ev: roundMoney(ev),
    ac: roundMoney(ac),
    cv,
    sv,
    cpi: cpiDec ? cpiDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber() : null,
    spi: spiDec ? spiDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber() : null,
    eac: eacDec ? roundMoney(eacDec) : null,
    vac: vacDec ? roundMoney(vacDec) : null,
  };
}
