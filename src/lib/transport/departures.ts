/**
 * Pure departure rules shared by checkout, cancellation, the scanner and the
 * buyer UI. No server or browser imports here, so both sides can use it.
 *
 * All wall-clock times are Africa/Lagos (UTC+1, no daylight saving), so the
 * conversion below is a fixed offset.
 */

export const LAGOS_OFFSET_MINUTES = 60;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;

/** Scanning opens this long before departure... */
export const BOARDING_OPENS_BEFORE_MS = 12 * HOUR_MS;
/** ...and closes this long after it. */
export const BOARDING_CLOSES_AFTER_MS = 2 * HOUR_MS;

export interface DepartureTier {
  name: string;
  price: number | string;
  capacity?: number | string | null;
  is_closed?: boolean;
  description?: string | null;
  early_bird_price?: number | string | null;
  early_bird_capacity?: number | null;
  early_bird_until?: string | null;
}

export interface DepartureRecord {
  id: string;
  event_id: string;
  departs_at: string;
  boards_at?: string | null;
  status: "scheduled" | "cancelled";
  tiers: DepartureTier[];
}

export interface RouteRules {
  has_departures?: boolean | null;
  departure_sales_cutoff_minutes?: number | null;
  cancellation_policy?: "none" | "allowed" | string | null;
  cancel_until_minutes?: number | null;
}

/**
 * Convert a Lagos wall-clock date and time (YYYY-MM-DD and HH:MM) to an ISO
 * UTC timestamp. Returns null for malformed input.
 */
export function lagosToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const hour = Number(t[1]);
  const minute = Number(t[2]);
  if (hour > 23 || minute > 59) return null;
  const ms = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hour, minute) - LAGOS_OFFSET_MINUTES * MINUTE_MS;
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

/** The Lagos calendar date (YYYY-MM-DD) of an instant. */
export function lagosDate(iso: string | Date): string {
  const shifted = new Date(new Date(iso).getTime() + LAGOS_OFFSET_MINUTES * MINUTE_MS);
  return shifted.toISOString().slice(0, 10);
}

const TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const DAY_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDepartureDay(iso: string | Date): string {
  return DAY_FMT.format(new Date(iso));
}

export function formatDepartureTime(iso: string | Date): string {
  return TIME_FMT.format(new Date(iso));
}

/** Sales close at departure minus the organizer's cutoff. Null when unset. */
export function salesCloseAt(route: RouteRules, departsAt: string): Date | null {
  const cutoff = route.departure_sales_cutoff_minutes;
  if (cutoff === null || cutoff === undefined) return null;
  return new Date(new Date(departsAt).getTime() - Number(cutoff) * MINUTE_MS);
}

/** Buyer cancellations close at departure minus the organizer's deadline. */
export function cancellationDeadline(route: RouteRules, departsAt: string): Date | null {
  if (route.cancellation_policy !== "allowed") return null;
  const until = route.cancel_until_minutes;
  if (until === null || until === undefined) return null;
  return new Date(new Date(departsAt).getTime() - Number(until) * MINUTE_MS);
}

/**
 * Why a departure can't be bought right now, or null when it can. The message
 * is shown to the buyer, so it stays plain.
 */
export function departureSalesProblem(
  route: RouteRules,
  departure: Pick<DepartureRecord, "status" | "departs_at">,
  now: Date = new Date(),
): string | null {
  if (departure.status === "cancelled") return "This departure has been cancelled.";
  if (new Date(departure.departs_at) <= now) return "This departure has already left.";
  const closes = salesCloseAt(route, departure.departs_at);
  if (!closes) return "Sales for this route aren't set up yet.";
  if (closes <= now) return "Sales for this departure have closed.";
  return null;
}

/** True when a ticket for this departure may be scanned at this moment. */
export function boardingWindowOpen(departsAt: string, now: Date = new Date()): boolean {
  const dep = new Date(departsAt).getTime();
  const t = now.getTime();
  return t >= dep - BOARDING_OPENS_BEFORE_MS && t <= dep + BOARDING_CLOSES_AFTER_MS;
}

/** Whether buyers can still request a cancellation for a departure. */
export function cancellationOpen(route: RouteRules, departure: Pick<DepartureRecord, "status" | "departs_at">, now: Date = new Date()): boolean {
  if (departure.status !== "scheduled") return false;
  const deadline = cancellationDeadline(route, departure.departs_at);
  return deadline !== null && deadline > now;
}

/** Lowest buyer-visible price among a departure's open tiers, or null. */
export function fromPrice(tiers: DepartureTier[]): number | null {
  const open = tiers.filter((t) => !t.is_closed).map((t) => Number(t.price));
  if (open.length === 0) return null;
  return Math.min(...open);
}
