import { createClient } from "@/lib/supabase/server";
import { buildICS } from "@/lib/calendar/ics";

/**
 * GET /api/calendar/[ticketRef]
 *
 * Returns a downloadable .ics for the event the ticket belongs to. Auth-gated:
 * the caller must currently hold the ticket (holder_id == user.id; legacy
 * tickets with holder_id null fall back to buyer_id == user.id). Served as
 * `text/calendar` for the Apple Calendar / generic download option.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ticketRef: string }> },
) {
  const { ticketRef } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Not authenticated", { status: 401 });
  }

  const { data: ticket } = await supabase
    .from("tickets")
    .select(
      `id, ticket_ref, unique_code, buyer_id, holder_id,
       events:event_id ( title, start_date, end_date, venue_details, location, slug,
         organizer:organizer_id ( full_name ) )`,
    )
    .eq("ticket_ref", ticketRef)
    .maybeSingle();

  if (!ticket) {
    return new Response("Ticket not found", { status: 404 });
  }

  // Holder gating: holder_id null => legacy ticket, buyer is the holder.
  const effectiveHolderId = ticket.holder_id ?? ticket.buyer_id;
  if (effectiveHolderId !== user.id) {
    return new Response("Forbidden", { status: 403 });
  }

  const event = Array.isArray(ticket.events) ? ticket.events[0] : ticket.events;
  if (!event?.start_date) {
    return new Response("Event has no scheduled date", { status: 422 });
  }

  const organizer = Array.isArray(event.organizer) ? event.organizer[0] : event.organizer;
  const venue =
    (event.venue_details as { name?: string; address?: string } | null)?.name ??
    (event.location as string | null) ??
    null;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";
  const eventUrl = event.slug ? `${siteUrl}/events/${event.slug}` : siteUrl;

  const ics = buildICS({
    uid: ticket.ticket_ref ?? ticket.unique_code ?? ticket.id,
    title: event.title ?? "Asikko Event",
    description: `Your Asikko ticket (${ticket.ticket_ref ?? ticket.unique_code ?? ""})`,
    location: venue,
    start: new Date(event.start_date),
    end: event.end_date ? new Date(event.end_date) : null,
    url: eventUrl,
    organizer: (organizer?.full_name as string | null) ?? null,
  });

  const filename = `${(event.slug ?? "asikko-event").replace(/[^a-z0-9-]/gi, "-")}.ics`;

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
