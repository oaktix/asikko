/**
 * Platform fee resolution.
 *
 * Single source of truth for which commission percentage applies to an event.
 * Precedence (highest wins):
 *   1. `zero_fee_mode` in the global platform_markup config → 0%
 *   2. Admin-set per-event override (`events.commission_percent`, non-null)
 *   3. Global default (`platform_markup.percentage`, falls back to 4%)
 *
 * Used by every money path (checkout initialize, FlexPay initialize, group
 * orders) and the buyer-side fee displays so they can never disagree with the
 * amounts the server charges. Has no server-only imports — safe for client use.
 */

export interface PlatformMarkupConfig {
  percentage?: number | null;
  zero_fee_mode?: boolean | null;
}

export const DEFAULT_PLATFORM_FEE_PERCENT = 4.0;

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
