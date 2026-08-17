import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AttendeeTable from "@/components/organizer/AttendeeTable";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AttendeesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch organizer's events first to populate the drop-down. RLS scopes this to
  // events the organiser owns.
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id, title")
    .eq("organizer_id", user.id);

  if (eventsError) {
    console.error("Error fetching events:", eventsError);
  }

  const eventIds = events?.map((e) => e.id) || [];

  // Fetch tickets for all events owned by organizer. We pull the new Orders-model
  // columns (order link, holder split, ticket_ref, registration answers) alongside
  // the legacy buyer join so the table can render full attendee detail. RLS already
  // limits these rows to the organiser's own events.
  let tickets: any[] = [];
  if (eventIds.length > 0) {
    const { data: tk, error: ticketsError } = await supabase
      .from("tickets")
      .select(`
        id,
        event_id,
        unique_code,
        ticket_ref,
        price_paid,
        status,
        registration_status,
        registration,
        scanned_at,
        ticket_type,
        holder_id,
        holder_name,
        holder_email,
        order_id,
        events:event_id (
          id,
          title,
          organizer_id
        ),
        profiles:buyer_id (
          id,
          full_name,
          email
        ),
        order:order_id (
          id,
          order_number,
          purchaser_id,
          purchaser:purchaser_id (
            id,
            full_name,
            email
          )
        )
      `)
      .in("event_id", eventIds);

    if (ticketsError) {
      console.error("Error fetching tickets:", ticketsError);
    } else {
      tickets = tk || [];
    }

    // Fetch any transfers for these tickets so each row can surface its latest
    // transfer (from/to). Keyed by ticket_id; we keep the most recent per ticket.
    const ticketIds = tickets.map((t) => t.id).filter(Boolean);
    if (ticketIds.length > 0) {
      const { data: transfers, error: transfersError } = await supabase
        .from("ticket_transfers")
        .select("ticket_id, to_name, to_email, status, created_at, responded_at")
        .in("ticket_id", ticketIds)
        .order("created_at", { ascending: false });

      if (transfersError) {
        console.error("Error fetching transfers:", transfersError);
      } else if (transfers) {
        const latestByTicket = new Map<string, any>();
        for (const tr of transfers) {
          // rows are ordered newest-first, so the first seen per ticket is latest
          if (!latestByTicket.has(tr.ticket_id)) {
            latestByTicket.set(tr.ticket_id, tr);
          }
        }
        tickets = tickets.map((t) => ({
          ...t,
          transfer: latestByTicket.get(t.id) || null,
        }));
      }
    }
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-indigo-600/10 flex items-center justify-center">
          <Users className="w-6 h-6 text-indigo-500" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">Attendee Management</h1>
          <p className="text-zinc-400">View guest lists, search for orders, and export details.</p>
        </div>
      </div>

      <AttendeeTable
        initialTickets={tickets || []}
        events={events || []}
      />
    </div>
  );
}
