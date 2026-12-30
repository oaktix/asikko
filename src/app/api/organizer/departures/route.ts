import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { lagosToIso } from "@/lib/transport/departures";
import { refreshRouteDates, snapshotTiers } from "@/lib/transport/service";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const MAX_DAYS = 180;
const MAX_TIMES = 6;
const MAX_DEPARTURES = 600;
const MAX_MINUTES = 10_080; // one week

function whole(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Route settings: the sales cutoff, cancellation rules and route name. */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const admin = adminSupabase();

  const cutoff = whole(body.sales_cutoff_minutes, 0, MAX_MINUTES);
  if (cutoff === null) return fail("Set how long before departure sales close (0 to 10080 minutes).");

  const policy = body.cancellation_policy === "allowed" ? "allowed" : body.cancellation_policy === "none" ? "none" : null;
  if (!policy) return fail("Choose whether buyers can cancel.");

  let cancelUntil: number | null = null;
  if (policy === "allowed") {
    cancelUntil = whole(body.cancel_until_minutes, 0, MAX_MINUTES);
    if (cancelUntil === null) return fail("Set how long before departure buyers can still cancel.");
  }

  const origin = String(body.route_origin ?? "").trim();
  const destination = String(body.route_destination ?? "").trim();
  if (origin.length < 2 || destination.length < 2) return fail("Enter where the route starts and ends.");

  if (owned.event.has_departures !== true) {
    const { count } = await admin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("event_id", owned.event.id);
    if ((count ?? 0) > 0) {
      return fail("This event already has tickets sold, so it can't become a route. Create a new route listing instead.", 409);
    }
  }

  const { error } = await admin
    .from("events")
    .update({
      has_departures: true,
      departure_sales_cutoff_minutes: cutoff,
      cancellation_policy: policy,
      cancel_until_minutes: cancelUntil,
      route_origin: origin.slice(0, 80),
      route_destination: destination.slice(0, 80),
    })
    .eq("id", owned.event.id);
  if (error) return fail("Couldn't save the route settings. Please try again.", 500);
  return NextResponse.json({ success: true });
}

/**
 * Create departures for every chosen date and time, in Africa/Lagos time.
 * Existing departures at the same time are kept, not duplicated. Each departure
 * copies the route's fares today, and can be edited afterwards.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const { event } = owned;
  if (event.has_departures !== true) return fail("Turn on departures for this route first.");
  if (event.deleted_at || event.status === "cancelled") return fail("This route isn't open for new departures.");
  if (event.departure_sales_cutoff_minutes === null || event.departure_sales_cutoff_minutes === undefined) {
    return fail("Set the sales cutoff for this route before adding departures.");
  }

  const from = String(body.from ?? "");
  const to = String(body.to ?? "");
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return fail("Choose a valid date range.");
  const days = Math.round((end - start) / 86_400_000) + 1;
  if (days > MAX_DAYS) return fail(`Add up to ${MAX_DAYS} days at a time.`);

  const times: string[] = Array.isArray(body.times) ? body.times.map((t: unknown) => String(t)) : [];
  const uniqueTimes = Array.from(new Set(times)).filter((t) => /^\d{2}:\d{2}$/.test(t)).sort();
  if (uniqueTimes.length === 0) return fail("Add at least one departure time.");
  if (uniqueTimes.length > MAX_TIMES) return fail(`Add up to ${MAX_TIMES} departure times a day.`);
  if (days * uniqueTimes.length > MAX_DEPARTURES) return fail(`That's more than ${MAX_DEPARTURES} departures. Add fewer at a time.`);

  const tiers = snapshotTiers(event.ticket_types);
  if (tiers.length === 0) return fail("Add at least one fare to the route first.");

  const now = Date.now();
  const rows: Array<{ event_id: string; departs_at: string; status: "scheduled"; tiers: unknown }> = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
    for (const time of uniqueTimes) {
      const iso = lagosToIso(date, time);
      if (!iso || new Date(iso).getTime() <= now) continue;
      rows.push({ event_id: event.id, departs_at: iso, status: "scheduled", tiers });
    }
  }
  if (rows.length === 0) return fail("Every departure in that range is in the past.");

  const admin = adminSupabase();
  const { error } = await admin
    .from("event_departures")
    .upsert(rows, { onConflict: "event_id,departs_at", ignoreDuplicates: true });
  if (error) {
    console.error("Departure generation failed:", error);
    return fail("Couldn't add the departures. Please try again.", 500);
  }
  await refreshRouteDates(admin, event.id);
  return NextResponse.json({ success: true, requested: rows.length });
}
