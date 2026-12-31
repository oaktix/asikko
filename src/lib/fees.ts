/**
 * Every fee a buyer or organizer pays. The server and the price displays both use
 * this file, so what people see is what they are charged. Safe for client use.
 *
 * Which commission applies to an event (highest wins):
 *   1. `zero_fee_mode` in the global platform_markup config: 0%
 *   2. Admin-set per-event override (`events.commission_percent`, non-null)
 *   3. Global default (`platform_markup.percentage`)
 */

export interface PlatformMarkupConfig {
  percentage?: number | null;
  zero_fee_mode?: boolean | null;
}

export const DEFAULT_PLATFORM_FEE_PERCENT = 5;

export function resolvePlatformFeePercent(
  eventCommissionPercent: number | null | undefined,
  config: PlatformMarkupConfig | null | undefined
): number {
  if (config?.zero_fee_mode) return 0;

  if (
    eventCommissionPercent !== null &&
    eventCommissionPercent !== undefined &&
    Number.isFinite(Number(eventCommissionPercent))
  ) {
    return Number(eventCommissionPercent);
  }

  return config?.percentage ?? DEFAULT_PLATFORM_FEE_PERCENT;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Bachs keeps 1.5% of a bank transfer or OPay payment, never more than ₦2,000. */
const PROCESSING_RATE = 0.015;
const PROCESSING_CAP = 2_000;
/** Bachs can't take a smaller naira payment. */
export const MIN_PAYMENT = 100;

/** What Bachs keeps out of a payment of `amount`. */
export const processingFeeOn = (amount: number) => round2(Math.min(amount * PROCESSING_RATE, PROCESSING_CAP));

/** The whole-naira amount to charge so that `needed` is left after Bachs takes its fee. */
export function chargeFor(needed: number): number {
  if (needed <= 0) return 0;
  const charge = Math.min(needed / (1 - PROCESSING_RATE), needed + PROCESSING_CAP);
  // Rounding first stops a stray 0.0000001 from adding a naira.
  return Math.ceil(round2(charge));
}

export interface FeeSplit {
  /** What the buyer pays. */
  total: number;
  /** Asikko's commission. */
  platformFee: number;
  /** What the buyer or organizer pays towards Bachs's fee. */
  processingFee: number;
  /** What the organizer earns. */
  vendorNet: number;
}

/** Split a ticket subtotal. `absorb` means the organizer covers every fee. */
export function splitFees(subtotal: number, percent: number, absorb: boolean): FeeSplit {
  if (subtotal <= 0) return { total: 0, platformFee: 0, processingFee: 0, vendorNet: 0 };
  const platformFee = round2((subtotal * percent) / 100);
  if (absorb) {
    const processingFee = processingFeeOn(subtotal);
    return { total: round2(subtotal), platformFee, processingFee, vendorNet: round2(subtotal - platformFee - processingFee) };
  }
  const needed = round2(subtotal + platformFee);
  const total = chargeFor(needed);
  return { total, platformFee, processingFee: round2(total - needed), vendorNet: round2(subtotal) };
}

/** What a buyer pays on top of the listed price. Zero when the organizer covers fees. */
export const buyerFees = (subtotal: number, percent: number, absorb: boolean) =>
  Math.max(0, round2(splitFees(subtotal, percent, absorb).total - subtotal));
