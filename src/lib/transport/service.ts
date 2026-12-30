/**
 * Server-side route operations: fare snapshots, route dates, refunds and
 * buyer notices. Callers must authorise the organizer first (getOwnedEvent)
 * and use the service-role client.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { registrationShell, sendEmail } from "@/lib/email";
import { esc } from "@/lib/html";
import { formatDepartureDay, formatDepartureTime, type DepartureTier } from "@/lib/transport/departures";

/** Keep only what a departure needs to sell. FlexPay fields are dropped. */
export function snapshotTiers(ticketTypes: unknown): DepartureTier[] {
  if (!Array.isArray(ticketTypes)) return [];
  return ticketTypes
    .filter((t): t is Record<string, unknown> => !!t && typeof t === "object" && typeof (t as { name?: unknown }).name === "string")
    .map((t) => ({
      name: String(t.name),
      price: Number(t.price) || 0,
      capacity: t.capacity === null || t.capacity === undefined || t.capacity === "" ? null : Number(t.capacity),
      is_closed: t.is_closed === true,
      description: typeof t.description === "string" ? t.description : null,
      early_bird_price: (t.early_bird_price as number | string | null | undefined) ?? null,
      early_bird_capacity: (t.early_bird_capacity as number | null | undefined) ?? null,
      early_bird_until: (t.early_bird_until as string | null | undefined) ?? null,
    }));
}

/**
 * Route start and end follow the first and last scheduled departure, so listing
 * and the existing end-of-event rules keep working.
 */
export async function refreshRouteDates(admin: SupabaseClient, eventId: string): Promise<void> {
  const { data } = await admin
    .from("event_departures")
    .select("departs_at")
    .eq("event_id", eventId)
    .eq("status", "scheduled")
    .order("departs_at", { ascending: true });
  if (!data?.length) return;
  await admin
    .from("events")
    .update({ start_date: data[0].departs_at, end_date: data[data.length - 1].departs_at })
    .eq("id", eventId);
}

/** Who to write to about a ticket: the holder if set, otherwise the buyer's account email. */
export async function ticketRecipient(
  admin: SupabaseClient,
  ticket: { holder_email?: string | null; buyer_id?: string | null },
): Promise<string | null> {
  if (ticket.holder_email) return ticket.holder_email;
  if (!ticket.buyer_id) return null;
  const { data } = await admin.auth.admin.getUserById(ticket.buyer_id);
  return data?.user?.email ?? null;
}

interface RefundTicket {
  id: string;
  event_id: string;
  departure_id: string | null;
  buyer_id: string | null;
  holder_email: string | null;
  price_paid: number | string;
  status: string;
}

/**
 * Refund every active ticket on a cancelled departure, and record one approved
 * refund per ticket. Only active tickets change, so running it again is safe.
 * Returns the tickets newly refunded.
 */
export async function refundCancelledDeparture(
  admin: SupabaseClient,
  departureId: string,
  decidedBy: string,
  reason: string,
): Promise<RefundTicket[]> {
  const { data: active, error } = await admin
    .from("tickets")
    .select("id, event_id, departure_id, buyer_id, holder_email, price_paid, status")
    .eq("departure_id", departureId)
    .eq("status", "active");
  if (error) throw new Error(error.message);
  const tickets = (active ?? []) as RefundTicket[];
  if (!tickets.length) return [];

  const ids = tickets.map((t) => t.id);
  const now = new Date().toISOString();

  const { data: flipped } = await admin
    .from("tickets")
    .update({ status: "refunded" })
    .in("id", ids)
    .eq("status", "active")
    .select("id");
  const flippedIds = new Set((flipped ?? []).map((r) => r.id as string));
  const newly = tickets.filter((t) => flippedIds.has(t.id));
  if (!newly.length) return [];

  // A buyer's open request becomes this approval; everything else gets a new record.
  const newlyIds = newly.map((t) => t.id);
  await admin
    .from("ticket_refund_requests")
    .update({ status: "approved", source: "departure_cancelled", decided_by: decidedBy, decided_at: now, reason })
    .in("ticket_id", newlyIds)
    .eq("status", "requested");

  const { data: existing } = await admin
    .from("ticket_refund_requests")
    .select("ticket_id")
    .in("ticket_id", newlyIds);
  const hasRecord = new Set((existing ?? []).map((r) => r.ticket_id as string));
  const rows = newly
    .filter((t) => !hasRecord.has(t.id))
    .map((t) => ({
      ticket_id: t.id,
      event_id: t.event_id,
      departure_id: departureId,
      requested_by: t.buyer_id,
      source: "departure_cancelled",
      status: "approved",
      amount: Number(t.price_paid) || 0,
      reason,
      decided_by: decidedBy,
      decided_at: now,
    }));
  if (rows.length) {
    const { error: insertError } = await admin.from("ticket_refund_requests").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }
  return newly;
}

/** Email each buyer that their departure has been cancelled and what happens next. */
export async function notifyDepartureCancelled(
  admin: SupabaseClient,
  opts: { tickets: RefundTicket[]; routeTitle: string; departsAt: string },
): Promise<void> {
  const when = `${formatDepartureDay(opts.departsAt)}, ${formatDepartureTime(opts.departsAt)} (WAT)`;
  const sent = new Set<string>();
  for (const t of opts.tickets) {
    const to = await ticketRecipient(admin, t);
    if (!to || sent.has(to)) continue;
    sent.add(to);
    await sendEmail(
      to,
      `Your ${opts.routeTitle} departure has been cancelled`,
      registrationShell({
        emoji: "🚌",
        tagline: "Departure cancelled",
        title: "Your departure was cancelled",
        bodyHtml: `
          <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">Sorry about this</h2>
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">The departure for <strong>${esc(opts.routeTitle)}</strong> on <strong>${esc(when)}</strong> has been cancelled by the operator.</p>
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">Your ticket is no longer valid. A refund has been recorded and will be processed. If you don't hear back within a few working days, reply to this email.</p>`,
      }),
    );
  }
}
