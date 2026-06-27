/**
 * FlexPay per-ticket-type allocation helpers.
 *
 * Ticket types are JSONB embedded in `events.ticket_types`. Each tier may carry
 * two optional FlexPay keys:
 *   - `flexpay_enabled`    (boolean) — undefined inherits the event default
 *                          (enabled unless the event has `allow_flexpay === false`).
 *   - `flexpay_allocation` (number)  — cap on FlexPay ticket slots for this tier.
 *                          null/undefined = UNLIMITED (backward compatible).
 *
 * A "slot" = ticket count (sum of plan `metadata.quantity`). The USED count is
 * query-derived via the `flexpay_allocation_used` RPC — these helpers stay
 * dependency-free (no supabase import) so both server pages and route handlers
 * can compose them around whatever data they already hold.
 */

/** Minimal tier shape these helpers read. */
export interface TierFlexpayInput {
  price?: number | string | null;
  flexpay_enabled?: boolean | null;
  flexpay_allocation?: number | null;
}

/** Minimal event shape these helpers read. */
export interface EventFlexpayInput {
  allow_flexpay?: boolean | null;
}

export interface TierFlexpayConfig {
  /** Whether FlexPay is offered for this tier at all. */
  enabled: boolean;
  /** Slot cap; null = unlimited. */
  allocation: number | null;
}

/**
 * Resolve the effective FlexPay config for a tier, taking the event default into
 * account. `enabled` requires a paid tier (price > 0), the event not opting out,
 * and the tier not opting out.
 */
export function getTierFlexpayConfig(
  tier: TierFlexpayInput,
  event: EventFlexpayInput,
): TierFlexpayConfig {
  const enabled =
    event.allow_flexpay !== false &&
    tier.flexpay_enabled !== false &&
    Number(tier.price) > 0;

  const allocation =
    typeof tier.flexpay_allocation === "number" ? tier.flexpay_allocation : null;

  return { enabled, allocation };
}

/**
 * Remaining FlexPay slots for a tier. Returns null when the allocation is
 * unlimited.
 */
export function allocationRemaining(
  allocation: number | null,
  used: number,
): number | null {
  if (allocation == null) return null;
  return allocation - used;
}

/**
 * Whether FlexPay can still be offered for a tier given its config + current
 * used count. Unlimited allocation (null) is always available when enabled.
 */
export function isFlexpayAvailableForTier({
  enabled,
  allocation,
  used,
}: {
  enabled: boolean;
  allocation: number | null;
  used: number;
}): boolean {
  return enabled && (allocation == null || used < allocation);
}
