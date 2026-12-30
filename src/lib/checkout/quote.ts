/**
 * Server-side pricing shared by every checkout path. The client's amount is never
 * trusted: event, tier, quantity, early bird, coupon and fees are resolved here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePlatformFeePercent, type PlatformMarkupConfig } from "@/lib/fees";
import { departureSalesProblem, type DepartureRecord } from "@/lib/transport/departures";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** How long tickets are held while someone pays. */
export const HOLD_MINUTES = 15;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Order reference. A client `request_id` becomes part of it, so a retry after a
 * dropped connection hits the unique constraint instead of creating a second order.
 */
export function orderReference(prefix: string, requestId?: unknown): string {
  const id = typeof requestId === "string" && UUID_RE.test(requestId) ? requestId : crypto.randomUUID();
  return `${prefix}-${id.toUpperCase()}`;
}

/** The embed an order came from, if it's real, active and for this event. */
export async function resolveEmbed(admin: SupabaseClient, embedId: unknown, eventId: string): Promise<string | null> {
  if (embedId === undefined || embedId === null) return null;
  if (typeof embedId !== "string" || !UUID_RE.test(embedId)) throw new CheckoutError("Registration isn't available here.");
  const { data } = await admin
    .from("event_embeds")
    .select("id")
    .eq("id", embedId)
    .eq("event_id", eventId)
    .eq("active", true)
    .maybeSingle();
  if (!data) throw new CheckoutError("Registration isn't available here.");
  return data.id as string;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export class CheckoutError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface Tier {
  name: string;
  price: number | string;
  capacity?: number | string | null;
  is_closed?: boolean;
  early_bird_price?: number | string | null;
  early_bird_capacity?: number | null;
  early_bird_until?: string | null;
  flexpay_enabled?: boolean;
  flexpay_allocation?: number | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventRow = any;

export function parseQuantity(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new CheckoutError("Choose a whole number of tickets.");
  return n;
}

export async function loadPurchasableEvent(admin: SupabaseClient, eventId: string): Promise<EventRow> {
  const { data: event, error } = await admin.from("events").select("*").eq("id", eventId).maybeSingle();
  if (error || !event || event.deleted_at) throw new CheckoutError("Event not found", 404);
  if (event.status !== "published") throw new CheckoutError("Registration isn't open for this event.");
  const endsAt = event.end_date ?? event.start_date;
  if (endsAt && new Date(endsAt) < new Date()) throw new CheckoutError("This event has ended.");
  return event;
}

export function findTier(tiers: Tier[], name: string): Tier {
  const tier = tiers.find((t) => t.name === name);
  if (!tier) throw new CheckoutError("Selected ticket type does not exist for this event.");
  if (tier.is_closed) throw new CheckoutError("This ticket type is sold out.");
  return tier;
}

/** Load one departure of a route. Never trust a departure id from the client without this. */
export async function loadDeparture(admin: SupabaseClient, eventId: string, departureId: string): Promise<DepartureRecord> {
  const { data, error } = await admin
    .from("event_departures")
    .select("id, event_id, departs_at, boards_at, status, tiers")
    .eq("id", departureId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (error || !data) throw new CheckoutError("That departure doesn't exist.", 404);
  return data as DepartureRecord;
}

/** Tickets sold for one tier. On a route, counted per departure. */
export async function countSold(
  admin: SupabaseClient,
  eventId: string,
  tierName: string,
  departureId: string | null = null,
): Promise<number> {
  let query = admin
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .in("status", ["active", "used"])
    .filter("ticket_type->>name", "eq", tierName);
  query = departureId ? query.eq("departure_id", departureId) : query.is("departure_id", null);
  const { count, error } = await query;
  if (error) throw new CheckoutError("Couldn't check availability. Please try again.", 503);
  return count ?? 0;
}

export function unitPrice(tier: Tier, sold: number, quantity: number): number {
  const configured = tier.early_bird_price !== undefined && tier.early_bird_price !== null;
  const expired = tier.early_bird_until ? new Date(tier.early_bird_until) < new Date() : false;
  const cap = Number(tier.early_bird_capacity) || 0;
  if (configured && !expired && (!cap || sold < cap)) {
    if (cap && quantity > cap - sold) {
      throw new CheckoutError(`Only ${cap - sold} early bird tickets left.`);
    }
    return Number(tier.early_bird_price);
  }
  return Number(tier.price);
}

export async function loadFeePercent(admin: SupabaseClient, event: EventRow): Promise<number> {
  const { data } = await admin
    .from("system_configurations")
    .select("value")
    .eq("key", "platform_markup")
    .maybeSingle();
  return resolvePlatformFeePercent(event.commission_percent, (data?.value as PlatformMarkupConfig) ?? null);
}

/** Split a ticket subtotal into what the buyer pays, our fee and the organizer's net. */
export function splitFees(subtotal: number, percent: number, absorbFees: boolean) {
  const platformFee = round2((subtotal * percent) / 100);
  return absorbFees
    ? { total: round2(subtotal), platformFee, vendorNet: round2(subtotal - platformFee) }
    : { total: round2(subtotal + platformFee), platformFee, vendorNet: round2(subtotal) };
}

export interface CouponRow {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
}

/**
 * Organizer coupons work only on that organizer's own events, whether they are
 * scoped to one event or to all of them. Admin coupons work platform-wide.
 */
export async function resolveCoupon(
  admin: SupabaseClient,
  rawCode: string,
  event: { id: string; organizer_id: string },
): Promise<CouponRow> {
  const { data: coupon } = await admin
    .from("coupons")
    .select("*")
    .eq("code", rawCode.trim().toUpperCase())
    .maybeSingle();
  if (!coupon) throw new CheckoutError("Invalid coupon code");

  const now = new Date();
  if (coupon.valid_from && new Date(coupon.valid_from) > now) throw new CheckoutError("Coupon is not yet active");
  if (coupon.valid_until && new Date(coupon.valid_until) < now) throw new CheckoutError("Coupon has expired");
  if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
    throw new CheckoutError("Coupon usage limit has been reached");
  }

  const { data: creator } = await admin.from("profiles").select("role").eq("id", coupon.creator_id).maybeSingle();
  const byAdmin = creator?.role === "admin" || creator?.role === "super_admin";
  const inScope = !coupon.event_id || coupon.event_id === event.id;
  if (!inScope || !(byAdmin || coupon.creator_id === event.organizer_id)) {
    throw new CheckoutError("Coupon is not applicable to this event");
  }
  return coupon as CouponRow;
}

export function couponDiscount(coupon: CouponRow, subtotal: number): number {
  const value = Number(coupon.discount_value);
  const raw = coupon.discount_type === "percentage" ? (subtotal * value) / 100 : value;
  return round2(Math.min(Math.max(raw, 0), subtotal));
}

export interface Quote {
  event: EventRow;
  /** The departure bought, for routes. Null for events. */
  departureId: string | null;
  tier: Tier;
  quantity: number;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  /** Pre-fee ticket value after discount; the base for affiliate commission. */
  ticketValue: number;
  total: number;
  platformFee: number;
  vendorNet: number;
}

export async function quoteTickets(
  admin: SupabaseClient,
  input: {
    eventId: string;
    tierName: string;
    quantity: unknown;
    couponCode?: string | null;
    maxQuantity?: number;
    departureId?: unknown;
  },
): Promise<Quote> {
  const quantity = parseQuantity(input.quantity);
  const event = await loadPurchasableEvent(admin, input.eventId);

  // Routes sell per departure: the departure, its cutoff and its fares decide.
  // Events keep their own tiers. Each side refuses the other's input.
  let departure: DepartureRecord | null = null;
  if (event.has_departures) {
    if (typeof input.departureId !== "string" || !UUID_RE.test(input.departureId)) {
      throw new CheckoutError("Choose a departure to continue.");
    }
    departure = await loadDeparture(admin, event.id, input.departureId);
    const problem = departureSalesProblem(event, departure);
    if (problem) throw new CheckoutError(problem, 409);
  } else if (input.departureId) {
    throw new CheckoutError("This event doesn't have departures.");
  }

  const tiers = (departure ? departure.tiers : event.ticket_types ?? []) as Tier[];
  const tier = findTier(tiers, input.tierName);

  const min = Number(event.order_min) > 0 ? Number(event.order_min) : 1;
  const max = input.maxQuantity ?? Math.max(min, Number(event.order_max) > 0 ? Number(event.order_max) : 10);
  if ((!input.maxQuantity && quantity < min) || quantity > max) {
    throw new CheckoutError(`Choose between ${input.maxQuantity ? 1 : min} and ${max} tickets.`);
  }

  const departureId = departure?.id ?? null;
  const sold = await countSold(admin, event.id, tier.name, departureId);
  const subtotal = round2(unitPrice(tier, sold, quantity) * quantity);
  if (!Number.isFinite(subtotal) || subtotal < 0) throw new CheckoutError("This ticket has no valid price.");

  const coupon = input.couponCode ? await resolveCoupon(admin, input.couponCode, event) : null;
  const discount = coupon ? couponDiscount(coupon, subtotal) : 0;
  const ticketValue = round2(subtotal - discount);
  const percent = await loadFeePercent(admin, event);

  return {
    event,
    departureId,
    tier,
    quantity,
    subtotal,
    discount,
    couponCode: coupon?.code ?? null,
    ticketValue,
    ...splitFees(ticketValue, percent, event.absorb_fees === true),
  };
}

/** Hold stock atomically. Fails closed: no hold means no payment. */
export async function reserveInventory(
  admin: SupabaseClient,
  input: { eventId: string; tierName: string; quantity: number; reference: string; departureId?: string | null },
): Promise<void> {
  const { data, error } = await admin.rpc("reserve_ticket_inventory", {
    p_event_id: input.eventId,
    p_ticket_type_name: input.tierName,
    p_quantity: input.quantity,
    p_reference: input.reference,
    p_ttl_minutes: HOLD_MINUTES,
    p_departure_id: input.departureId ?? null,
  });
  if (error) {
    console.error("reserve_ticket_inventory failed:", error);
    throw new CheckoutError("Couldn't hold your tickets. Please try again.", 503);
  }
  const res = data as { success?: boolean; error?: string; available?: number } | null;
  if (!res?.success) {
    const left = res?.available;
    throw new CheckoutError(
      left === 0 ? "Sold out" : left ? `Only ${left} tickets left.` : res?.error || "Tickets are unavailable.",
      409,
    );
  }
}

export function checkoutErrorResponse(err: unknown): { error: string; status: number } {
  if (err instanceof CheckoutError) return { error: err.message, status: err.status };
  console.error("Checkout failed:", err);
  return { error: "Something went wrong. Please try again.", status: 500 };
}
