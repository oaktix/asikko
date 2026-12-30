import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { notifyDepartureCancelled, refreshRouteDates, refundCancelledDeparture } from "@/lib/transport/service";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Cancel a whole departure. The organizer must send confirm: true (the UI asks
 * first). Every active ticket on it is refunded and buyers are emailed. Running
 * it again only touches tickets that are still active.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (body.confirm !== true) return fail("Confirm the cancellation to continue.");

  const admin = adminSupabase();
  const { data: departure } = await admin
    .from("event_departures")
    .select("id, event_id, status, departs_at")
    .eq("id", id)
    .maybeSingle();
  if (!departure) return fail("Departure not found", 404);
  const owned = await getOwnedEvent(departure.event_id as string);
  if (!owned) return fail("Departure not found", 404);

  const reason = String(body.reason ?? "").trim().slice(0, 200) || "Cancelled by the operator";
  const now = new Date().toISOString();

  if (departure.status === "scheduled") {
    const { error } = await admin
      .from("event_departures")
      .update({ status: "cancelled", cancelled_at: now, cancel_reason: reason, updated_at: now })
      .eq("id", id)
      .eq("status", "scheduled");
    if (error) return fail("Couldn't cancel the departure. Please try again.", 500);
  }

  let refunded: Awaited<ReturnType<typeof refundCancelledDeparture>>;
  try {
    refunded = await refundCancelledDeparture(admin, id, owned.userId, reason);
  } catch (err) {
    console.error("Departure refund sweep failed:", id, err);
    return fail("The departure is cancelled, but refunds didn't finish. Press cancel again to retry.", 500);
  }

  await notifyDepartureCancelled(admin, {
    tickets: refunded,
    routeTitle: owned.event.title as string,
    departsAt: departure.departs_at as string,
  });

  // Refreshes the route's dates so the cancelled departure no longer counts.
  await refreshRouteDates(admin, departure.event_id as string);

  return NextResponse.json({ success: true, refunded: refunded.length });
}
