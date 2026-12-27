import Decimal from "decimal.js";
import { DecimalInput, roundMoney, toDecimal } from "./calculations";

export type OfferValidityStatus = "VALID" | "EXPIRED" | "NOT_STARTED" | "INVALID_DATE";
export type OfferCompareMode = "UNIT_PRICE" | "LANDED_COST";

export interface SupplierOfferInput {
  id: string;
  partyId: string;
  partyName: string;
  productId: string;
  productName: string;
  brandName: string;
  currency: string;
  unitPrice: DecimalInput;
  saleUnit: string;
  baseUnit: string;
  packContentQty: DecimalInput;
  discountPct?: DecimalInput;
  taxRatePct?: DecimalInput;
  deliveryFee?: DecimalInput;
  extraFee?: DecimalInput;
  validFrom: Date | string;
  validTo: Date | string;
  minOrderQty?: DecimalInput;
  leadTimeDays?: number;
  documentRef?: string | null;
  documentStatus?: string;
  isSpecCompliant: boolean;
  isApproved: boolean;
}

export interface EvaluatedOffer {
  offerId: string;
  partyId: string;
  partyName: string;
  productId: string;
  productName: string;
  brandName: string;
  currency: string;
  saleUnit: string;
  baseUnit: string;
  packContentQty: number;
  packPricePreTax: number;
  discountAmount: number;
  packNetPreTax: number;
  taxAmount: number;
  packPricePostTax: number;
  deliveryFee: number;
  extraFee: number;
  minOrderQty: number;
  baseUnitPricePreTax: number;
  baseUnitPricePostTax: number;
  landedUnitPricePreTax: number;
  landedUnitPricePostTax: number;
  validityStatus: OfferValidityStatus;
  isExactProduct: boolean;
  isAlternative: boolean;
  isEligibleForAward: boolean;
  exclusionReasons: string[];
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a date or YYYY-MM-DD string.
 * For date-only strings:
 *  - validFrom starts at 00:00:00.000 in the target timezone (default +03:00 Asia/Riyadh)
 *  - validTo ends at 23:59:59.999 in the target timezone so the full end date is inclusive.
 */
function parseOfferDate(
  value: Date | string,
  isEndOfDay: boolean,
  tzOffset = "+03:00"
): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value ?? "").trim();
  if (!str) return null;
  if (DATE_ONLY_REGEX.test(str)) {
    const iso = isEndOfDay
      ? `${str}T23:59:59.999${tzOffset}`
      : `${str}T00:00:00.000${tzOffset}`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Evaluates a single supplier offer with Decimal.js ROUND_HALF_UP precision.
 * Converts pack/sale unit price to a unified base unit price and checks validity/compliance.
 */
export function evaluateSupplierOffer(
  offer: SupplierOfferInput,
  options?: {
    referenceDate?: Date;
    targetProductId?: string;
    taxRateOverride?: DecimalInput;
    requireApprovedDocument?: boolean;
    orderPackQty?: DecimalInput;
    tzOffset?: string;
  }
): EvaluatedOffer {
  const refDate = options?.referenceDate ?? new Date();
  const packQty = toDecimal(offer.packContentQty);
  if (packQty.lte(0)) {
    throw new Error(`Invalid packContentQty for offer ${offer.id}`);
  }

  const unitPrice = toDecimal(offer.unitPrice);
  const discPct = toDecimal(offer.discountPct ?? 0);
  const taxRate = toDecimal(options?.taxRateOverride ?? offer.taxRatePct ?? 0);
  const deliveryFee = toDecimal(offer.deliveryFee ?? 0);
  const extraFee = toDecimal(offer.extraFee ?? 0);
  const minOrderQty = toDecimal(offer.minOrderQty ?? 1);

  if (
    unitPrice.lt(0) ||
    discPct.lt(0) ||
    discPct.gt(1) ||
    taxRate.lt(0) ||
    taxRate.gt(1) ||
    deliveryFee.lt(0) ||
    extraFee.lt(0) ||
    minOrderQty.lte(0)
  ) {
    throw new Error(`Invalid negative or out-of-range pricing in offer ${offer.id}`);
  }

  const discountDec = unitPrice.mul(discPct).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const netPreTaxDec = unitPrice.minus(discountDec);
  const taxDec = netPreTaxDec.mul(taxRate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const postTaxDec = netPreTaxDec.plus(taxDec);

  const baseUnitPreTaxDec = netPreTaxDec.div(packQty);
  const baseUnitPostTaxDec = postTaxDec.div(packQty);

  const effectivePacks = Decimal.max(
    minOrderQty,
    toDecimal(options?.orderPackQty ?? minOrderQty)
  );
  const totalBaseUnits = effectivePacks.mul(packQty);
  const totalFeesPreTax = deliveryFee.plus(extraFee);
  const feePerBaseUnit = totalFeesPreTax.div(totalBaseUnits);
  const landedUnitPreTaxDec = baseUnitPreTaxDec.plus(feePerBaseUnit);
  const landedUnitPostTaxDec = baseUnitPostTaxDec.plus(
    feePerBaseUnit.mul(new Decimal(1).plus(taxRate))
  );

  const tzOffset = options?.tzOffset ?? "+03:00";
  const validFrom = parseOfferDate(offer.validFrom, false, tzOffset);
  const validTo = parseOfferDate(offer.validTo, true, tzOffset);

  let validityStatus: OfferValidityStatus = "VALID";
  if (!validFrom || !validTo || validFrom > validTo) {
    validityStatus = "INVALID_DATE";
  } else if (refDate < validFrom) {
    validityStatus = "NOT_STARTED";
  } else if (refDate > validTo) {
    validityStatus = "EXPIRED";
  }

  const exclusionReasons: string[] = [];
  if (validityStatus === "INVALID_DATE") exclusionReasons.push("تاريخ صلاحية العرض غير صالح");
  if (validityStatus === "EXPIRED") exclusionReasons.push("السعر منتهي الصلاحية");
  if (validityStatus === "NOT_STARTED") exclusionReasons.push("لم تبدأ صلاحية العرض بعد");
  if (!offer.isSpecCompliant) exclusionReasons.push("غير مطابق للمواصفات الفنية");
  if (!offer.isApproved) exclusionReasons.push("العرض غير معتمد بعد");
  if (options?.requireApprovedDocument && offer.documentStatus !== "APPROVED") {
    exclusionReasons.push("المستند الفني أو عرض السعر غير معتمد");
  }
  if (
    options?.orderPackQty !== undefined &&
    toDecimal(options.orderPackQty).lt(minOrderQty)
  ) {
    exclusionReasons.push(`الكمية المطلوبة أقل من الحد الأدنى للطلب (${minOrderQty.toString()})`);
  }

  const isExactProduct = options?.targetProductId
    ? offer.productId === options.targetProductId
    : true;
  const isAlternative = options?.targetProductId ? !isExactProduct : false;

  return {
    offerId: offer.id,
    partyId: offer.partyId,
    partyName: offer.partyName,
    productId: offer.productId,
    productName: offer.productName,
    brandName: offer.brandName,
    currency: offer.currency,
    saleUnit: offer.saleUnit,
    baseUnit: offer.baseUnit,
    packContentQty: packQty.toNumber(),
    packPricePreTax: roundMoney(unitPrice),
    discountAmount: roundMoney(discountDec),
    packNetPreTax: roundMoney(netPreTaxDec),
    taxAmount: roundMoney(taxDec),
    packPricePostTax: roundMoney(postTaxDec),
    deliveryFee: roundMoney(deliveryFee),
    extraFee: roundMoney(extraFee),
    minOrderQty: minOrderQty.toNumber(),
    baseUnitPricePreTax: baseUnitPreTaxDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    baseUnitPricePostTax: baseUnitPostTaxDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    landedUnitPricePreTax: landedUnitPreTaxDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    landedUnitPricePostTax: landedUnitPostTaxDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    validityStatus,
    isExactProduct,
    isAlternative,
    isEligibleForAward: exclusionReasons.length === 0,
    exclusionReasons,
  };
}

export function compareOffersForSpec(
  offers: SupplierOfferInput[],
  options?: {
    referenceDate?: Date;
    targetProductId?: string;
    taxRateOverride?: DecimalInput;
    requireApprovedDocument?: boolean;
    orderPackQty?: DecimalInput;
    compareBy?: OfferCompareMode;
    tzOffset?: string;
  }
) {
  const compareBy = options?.compareBy ?? "UNIT_PRICE";
  const evaluated = offers.map((o) => evaluateSupplierOffer(o, options));
  const sorted = [...evaluated].sort((a, b) => {
    if (a.isEligibleForAward !== b.isEligibleForAward) {
      return a.isEligibleForAward ? -1 : 1;
    }
    if (compareBy === "LANDED_COST") {
      return a.landedUnitPricePreTax - b.landedUnitPricePreTax;
    }
    return a.baseUnitPricePreTax - b.baseUnitPricePreTax;
  });

  const lowestEligible = sorted.find((o) => o.isEligibleForAward) ?? null;
  const lowestExactEligible =
    sorted.find((o) => o.isEligibleForAward && o.isExactProduct) ?? null;

  return {
    compareBy,
    offers: sorted,
    lowestValidOfferId: lowestEligible?.offerId ?? null,
    lowestExactOfferId: lowestExactEligible?.offerId ?? null,
  };
}
