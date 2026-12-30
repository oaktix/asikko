import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { boardingWindowOpen, formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    
    // 1. Authenticate Scanner (Staff or Organizer)
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { eventId, ticketCode, departureId } = await req.json();
    if (!eventId || !ticketCode) {
      return NextResponse.json({ error: "Missing eventId or ticketCode" }, { status: 400 });
    }

    // The caller is authenticated above (identity = user.id). EVERY read below
    // (event, scanners, ticket) and the status update use the service-role
    // client so the verify path never depends on the caller's own RLS view —
    // that mismatch made valid scans 404 online ("not found") while the same
    // ticket validated fine OFFLINE against the service-role dataset. We still
    // authorize this specific user for THIS event before returning any data.
    if (!process.env.SUPABASE_SECRET_KEY) {
      return NextResponse.json(
        { error: "Scanner backend not configured", code: "NO_SERVICE_KEY" },
        { status: 500 }
      );
    }
    const admin = createAdminSupabase(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseSecretKey()
    );

    // 2. Authorize: organizer of this event OR an assigned scanner.
    const { data: event, error: eventError } = await admin
      .from("events")
      .select("organizer_id, title")
      .eq("id", eventId)
      .single();

    if (eventError || !event) {
      return NextResponse.json(
        { error: "Event not found", code: "EVENT_NOT_FOUND" },
        { status: 404 }
      );
    }

    let isAuthorized = event.organizer_id === user.id;

    if (!isAuthorized) {
      const { data: scanner } = await admin
        .from("scanners")
        .select("id")
        .eq("event_id", eventId)
        .eq("staff_id", user.id)
        .maybeSingle();
      if (scanner) isAuthorized = true;
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "You are not authorized to scan for this event", code: "NOT_AUTHORIZED" },
        { status: 403 }
      );
    }

    // 3. Retrieve Ticket
    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .select(`
        id,
        unique_code,
        ticket_ref,
        ticket_type,
        status,
        registration_status,
        scanned_at,
        scanned_by,
        event_id,
        departure_id,
        holder_id,
        holder_name,
        holder_email,
        buyer_id,
        profiles:buyer_id (
          full_name
        )
      `)
      .eq("unique_code", ticketCode)
      .eq("event_id", eventId)
      .single();

    if (ticketError || !ticket) {
      return NextResponse.json(
        { error: "Ticket not found or doesn't belong to this event", code: "TICKET_NOT_FOUND" },
        { status: 404 }
      );
    }

    // 4. Validate Ticket Status
    if (ticket.status === "used") {
      return NextResponse.json({ 
        error: "Ticket already scanned!", 
        code: "ALREADY_SCANNED",
        scannedAt: ticket.scanned_at,
        ticket 
      }, { status: 400 });
    }

    if (ticket.status !== "active") {
      return NextResponse.json({ 
        error: `This ticket is invalid (${ticket.status})`, 
        code: "INVALID_STATUS",
        ticket 
      }, { status: 400 });
    }

    if (ticket.registration_status && ticket.registration_status !== "approved") {
      return NextResponse.json({
        error: "This registration hasn't been approved",
        code: "NOT_APPROVED",
        ticket
      }, { status: 400 });
    }

    // 4b. Departures: the ticket's own trip must be running and boarding now.
    if (ticket.departure_id) {
      if (departureId && departureId !== ticket.departure_id) {
        return NextResponse.json({
          error: "This ticket is for a different departure",
          code: "WRONG_DEPARTURE",
          ticket,
        }, { status: 400 });
      }
      const { data: departure } = await admin
        .from("event_departures")
        .select("departs_at, status")
        .eq("id", ticket.departure_id)
        .maybeSingle();
      if (!departure || departure.status !== "scheduled") {
        return NextResponse.json({
          error: "This departure has been cancelled",
          code: "DEPARTURE_CANCELLED",
          ticket,
        }, { status: 400 });
      }
      if (!boardingWindowOpen(departure.departs_at)) {
        return NextResponse.json({
          error: `This ticket is for ${formatDepartureDay(departure.departs_at)}, departing ${formatDepartureTime(departure.departs_at)} (WAT). Boarding opens 12 hours before departure.`,
          code: "OUTSIDE_BOARDING_WINDOW",
          ticket,
        }, { status: 400 });
      }
    }

    // 5. Mark as scanned using the same service-role client (atomic optimistic lock guard).
    const { data: updatedTicket, error: updateError } = await admin
      .from("tickets")
      .update({
        status: "used",
        scanned_at: new Date().toISOString(),
        scanned_by: user.id
      })
      .eq("id", ticket.id)
      .eq("status", "active")
      .select(`
        id,
        unique_code,
        ticket_ref,
        ticket_type,
        status,
        scanned_at,
        scanned_by,
        event_id,
        holder_id,
        holder_name,
        holder_email,
        buyer_id,
        profiles:buyer_id (
          full_name
        )
      `)
      .maybeSingle();

    if (updateError) {
      return NextResponse.json({ error: "Failed to verify ticket" }, { status: 500 });
    }

    if (!updatedTicket) {
      // Race collision: ticket was checked in concurrently by another gate scanner
      const { data: fresh } = await admin
        .from("tickets")
        .select("scanned_at")
        .eq("id", ticket.id)
        .maybeSingle();

      return NextResponse.json({
        error: "Ticket already scanned!",
        code: "ALREADY_SCANNED",
        scannedAt: fresh?.scanned_at ?? new Date().toISOString(),
        ticket,
      }, { status: 400 });
    }

    // Resolve the attendee (ticket holder). Legacy tickets have null holder
    // fields, in which case the original buyer is treated as the holder.
    // Only attendee-safe fields are exposed — no purchaser/payment info.
    const buyerProfile = Array.isArray(updatedTicket.profiles)
      ? updatedTicket.profiles[0]
      : updatedTicket.profiles;

    const attendee = {
      name: updatedTicket.holder_name ?? buyerProfile?.full_name ?? "Guest",
      // NB: `profiles` has no `email` column — embedding it 400'd the whole query
      // and surfaced as a bogus "ticket not found". Email comes from the holder.
      email: updatedTicket.holder_email ?? null,
      ticket_ref: updatedTicket.ticket_ref ?? null,
      ticket_type: updatedTicket.ticket_type ?? null,
      unique_code: updatedTicket.unique_code,
    };

    return NextResponse.json({
      success: true,
      message: "Ticket successfully verified!",
      attendee,
      ticket: updatedTicket
    });

  } catch (err: unknown) {
    console.error(err);
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
