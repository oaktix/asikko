import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { NextResponse } from "next/server";

/**
 * Organizer realtime-refresh endpoint.
 *
 * Mirrors /api/admin/refresh for the organizer context: the AttendeeTable page
 * keeps a Supabase realtime subscription so registration-status changes appear
 * live. On every change it re-queries via this endpoint (service role) instead
 * of re-querying directly with the browser/anon client, which is subject to RLS
 * and can silently drop rows the anon key can't see.
 *
 * All data is scoped to the calling organiser's own events. Emails are resolved
 * from auth.users via buildEmailMap() (profiles has no email column),
 * consistent with the admin pages.
 */

/** Buyer/purchaser profile enriched with the auth.users email. */
interface EnrichedPerson {
  id?: string;
  full_name?: string | null;
  email?: string | null;
}

/** Raw ticket row as selected below, before email enrichment. */
interface OrganizerTicketRow {
  id: string;
  event_id: string;
  unique_code?: string | null;
  ticket_ref?: string | null;
  price_paid?: number | null;
  status?: string | null;
  registration_status?: string | null;
  registration?: Record<string, unknown> | null;
  scanned_at?: string | null;
  ticket_type?: { name?: string } | null;
  holder_id?: string | null;
  holder_name?: string | null;
  holder_email?: string | null;
  order_id?: string | null;
  events?: { id: string; title: string; organizer_id: string } | null;
  profiles?: { id: string; full_name: string | null } | null;
  order?: {
    id?: string;
    order_number?: string | null;
    purchaser_id?: string | null;
    purchaser?: { id: string; full_name: string | null } | null;
  } | null;
}

type EnrichedTicketRow = OrganizerTicketRow & {
  profiles?: EnrichedPerson | null;
  order?: Omit<NonNullable<OrganizerTicketRow["order"]>, "purchaser"> & {
    purchaser?: EnrichedPerson | null;
  } | null;
  transfer?: TicketTransferRow | null;
};

interface TicketTransferRow {
  ticket_id: string;
  to_name?: string | null;
  to_email?: string | null;
  status?: string | null;
  created_at?: string | null;
  responded_at?: string | null;
}

export async function GET() {
  // 1 — Authenticate via the cookie-based server client (respects session + RLS).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 2 — Gate on profiles.role (authoritative), not user_metadata.role.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "vendor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3 — Get the organiser's event IDs to scope every subsequent query.
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id")
    .eq("organizer_id", user.id);

  if (eventsError) {
    return NextResponse.json({ error: eventsError.message }, { status: 500 });
  }

  const eventIds = (events ?? []).map((e) => e.id);
  if (eventIds.length === 0) {
    return NextResponse.json({ data: [] });
  }

  // 4 — Service-role client: fetch tickets for the organiser's events with all
  //     the joins the AttendeeTable needs. Mirrors the query in
  //     src/app/(dashboard)/organizer/attendees/page.tsx.
  const admin = adminSupabase();
  const emailById = await buildEmailMap();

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
    return NextResponse.json({ error: ticketsError.message }, { status: 500 });
  }

  // 5 — Enrich buyer + purchaser profiles with emails resolved from auth.users
  //     (profiles has no email column — same fix applied on the admin side).
  const tickets: EnrichedTicketRow[] = ((tk ?? []) as unknown as OrganizerTicketRow[]).map((t) => {
    const profiles = t.profiles ?? null;
    const order = t.order ?? null;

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

  // 6 — Fetch ticket transfers (latest per ticket) so each row can surface
  //     its most recent transfer, exactly like the server-side page does.
  const ticketIds = tickets.map((t) => t.id).filter(Boolean);
  if (ticketIds.length > 0) {
    const { data: transfersData } = await admin
      .from("ticket_transfers")
      .select("ticket_id, to_name, to_email, status, created_at, responded_at")
      .in("ticket_id", ticketIds)
      .order("created_at", { ascending: false });

    if (transfersData) {
      const transfers = transfersData as unknown as TicketTransferRow[];
      // Rows are ordered newest-first, so the first seen per ticket is latest.
      const latestByTicket = new Map<string, TicketTransferRow>();
      for (const tr of transfers) {
        if (!latestByTicket.has(tr.ticket_id)) {
          latestByTicket.set(tr.ticket_id, tr);
        }
      }
      for (const t of tickets) {
        t.transfer = latestByTicket.get(t.id) || null;
      }
    }
  }

  return NextResponse.json({ data: tickets });
}
