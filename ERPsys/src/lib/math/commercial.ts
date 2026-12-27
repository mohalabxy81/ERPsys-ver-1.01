import Decimal from "decimal.js";
import { DecimalInput, roundMoney, toDecimal } from "./calculations";

export interface IpcCalculationInput {
  grossAmount: DecimalInput;
  advancePct?: DecimalInput;
  remainingAdvance?: DecimalInput;
  retentionPct?: DecimalInput;
  ldAmount?: DecimalInput;
  otherDeductions?: DecimalInput;
  vatRate?: DecimalInput;
}

export interface IpcCalculationResult {
  grossAmount: number;
  advanceRecovery: number;
  retentionAmount: number;
  ldAmount: number;
  otherDeductions: number;
  taxableBase: number;
  vatAmount: number;
  netAmount: number;
}

/**
 * Calculates Interim Payment Certificate (IPC) financials using Decimal ROUND_HALF_UP.
 * Option 1 (ZATCA Construction Standard):
 *   TaxableBase = GrossAmount - AdvanceRecovery (VAT applied before Retention & LD).
 */
export function calculateIpcFinancials(
  input: IpcCalculationInput
): IpcCalculationResult {
  const gross = toDecimal(input.grossAmount);
  if (gross.lt(0)) {
    throw new Error("grossAmount cannot be negative");
  }

  const advPct = toDecimal(input.advancePct ?? 0);
  const remAdv = toDecimal(input.remainingAdvance ?? gross);
  const retPct = toDecimal(input.retentionPct ?? 0.1);
  const ld = toDecimal(input.ldAmount ?? 0);
  const other = toDecimal(input.otherDeductions ?? 0);
  const vatRate = toDecimal(input.vatRate ?? 0.15);

  if (advPct.lt(0) || advPct.gt(1)) {
    throw new Error("advancePct must be between 0 and 1");
  }
  if (retPct.lt(0) || retPct.gt(1)) {
    throw new Error("retentionPct must be between 0 and 1");
  }
  if (vatRate.lt(0) || vatRate.gt(1)) {
    throw new Error("vatRate must be between 0 and 1");
  }
  if (remAdv.lt(0) || ld.lt(0) || other.lt(0)) {
    throw new Error("Deductions and remainingAdvance cannot be negative");
  }

  const rawAdvRecovery = gross.mul(advPct).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const advanceRecoveryDec = Decimal.min(rawAdvRecovery, Decimal.max(0, remAdv));
  const retentionDec = gross.mul(retPct).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  // Option 1: Taxable Base = Gross - Advance Recovery
  const taxableBaseDec = Decimal.max(0, gross.minus(advanceRecoveryDec));
  const vatDec = taxableBaseDec.mul(vatRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const netDec = gross
    .minus(advanceRecoveryDec)
    .minus(retentionDec)
    .minus(ld)
    .minus(other)
    .plus(vatDec);

  return {
    grossAmount: roundMoney(gross),
    advanceRecovery: roundMoney(advanceRecoveryDec),
    retentionAmount: roundMoney(retentionDec),
    ldAmount: roundMoney(ld),
    otherDeductions: roundMoney(other),
    taxableBase: roundMoney(taxableBaseDec),
    vatAmount: roundMoney(vatDec),
    netAmount: roundMoney(netDec),
  };
}

export const APPROVAL_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["SUBMITTED", "REJECTED"],
  SUBMITTED: ["REVIEWED", "APPROVED", "REJECTED"],
  REVIEWED: ["APPROVED", "REJECTED"],
  APPROVED: ["PAID"],
  REJECTED: ["DRAFT"],
  PAID: [],
};

export function isValidApprovalTransition(
  currentStatus: string,
  nextStatus: string
): boolean {
  const allowed = APPROVAL_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}
