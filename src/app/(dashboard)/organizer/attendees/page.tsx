import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { redirect } from "next/navigation";
import AttendeeTable from "@/components/organizer/AttendeeTable";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

const VALID_REG_STATUSES = ["approved", "pending", "waitlist", "rejected"];

/** Row shape handed to <AttendeeTable/> after email/transfer enrichment. */
interface OrganizerTicket {
  id: string;
  event_id: string;
  transfer?: {
    ticket_id: string;
    to_name?: string | null;
    to_email?: string | null;
    status?: string | null;
    created_at?: string | null;
    responded_at?: string | null;
  } | null;
  [key: string]: unknown;
}

type AttendeesPageProps = {
  searchParams: Promise<{ status?: string }>;
};

export default async function AttendeesPage({ searchParams }: AttendeesPageProps) {
  const sp = await searchParams;
  const initialRegStatus =
    sp.status && VALID_REG_STATUSES.includes(sp.status) ? sp.status : undefined;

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

  // profiles has no email column — resolve buyer/purchaser emails from auth.users
  // via the service-role admin SDK (bypasses RLS), consistent with the admin pages.
  const admin = adminSupabase();
  const emailById = await buildEmailMap();

  // Fetch tickets for all events owned by organizer. We pull the new Orders-model
  // columns (order link, holder split, ticket_ref, registration answers) alongside
  // the legacy buyer join so the table can render full attendee detail. RLS already
  // limits these rows to the organiser's own events.
  let tickets: OrganizerTicket[] = [];
  if (eventIds.length > 0) {
    const { data: tk, error: ticketsError } = await admin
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
          full_name
        ),
        order:order_id (
          id,
          order_number,
          purchaser_id,
          purchaser:purchaser_id (
            id,
            full_name
          )
        )
      `)
      .in("event_id", eventIds);

    if (ticketsError) {
      console.error("Error fetching tickets:", ticketsError);
    } else if (tk) {
      // Enrich buyer + purchaser profiles with email resolved from auth.users.
      tickets = tk.map((t) => {
        const profiles = t.profiles as { id?: string; full_name?: string | null } | null;
        const order = t.order as {
          id?: string;
          order_number?: string | null;
          purchaser_id?: string | null;
          purchaser?: { id?: string; full_name?: string | null } | null;
        } | null;
        return {
          ...t,
          profiles: profiles
            ? {
                id: profiles.id,
                full_name: profiles.full_name ?? null,
                email: profiles.id ? emailById.get(profiles.id) ?? null : null,
              }
            : null,
          order: order
            ? {
                ...order,
                purchaser: order.purchaser
                  ? {
                      id: order.purchaser.id,
                      full_name: order.purchaser.full_name ?? null,
                      email: order.purchaser.id
                        ? emailById.get(order.purchaser.id) ?? null
                        : null,
                    }
                  : null,
              }
            : null,
        };
      });
    }

    // Fetch any transfers for these tickets so each row can surface its latest
    // transfer (from/to). Keyed by ticket_id; we keep the most recent per ticket.
    const ticketIds = tickets.map((t) => t.id).filter(Boolean);
    if (ticketIds.length > 0) {
      const { data: transfers, error: transfersError } = await admin
        .from("ticket_transfers")
        .select("ticket_id, to_name, to_email, status, created_at, responded_at")
        .in("ticket_id", ticketIds)
        .order("created_at", { ascending: false });

      if (transfersError) {
        console.error("Error fetching transfers:", transfersError);
      } else if (transfers) {
        const latestByTicket = new Map<string, NonNullable<OrganizerTicket["transfer"]>>();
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
      <div className="flex items-center gap-4 mb-8">
        <div className="w-12 h-12 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 flex items-center justify-center shrink-0">
          <Users className="w-5 h-5 text-[#FF3D1F]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white font-heading">
            {initialRegStatus === "pending"
              ? "Attendees Requesting Approval"
              : "Attendee Management"}
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {initialRegStatus === "pending"
              ? "Registration requests awaiting your review — approve, reject, or waitlist."
              : "View guest lists, search for orders, and export details."}
          </p>
        </div>
      </div>

      <AttendeeTable
        initialTickets={tickets || []}
        events={events || []}
        initialRegStatus={initialRegStatus}
      />
    </div>
  );
}
