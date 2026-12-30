import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Ticket as TicketIcon } from "lucide-react";
import OfflineTicketsHydrator, {
  type HeldTicket,
} from "@/components/dashboard/tickets/OfflineTicketsHydrator";

export default async function MyTicketsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch tickets the user holds: ones they bought (legacy: holder_id null) OR
  // ones transferred to them (holder_id == user.id).
  const { data: tickets, error } = await supabase
    .from("tickets")
    .select(`
      *,
      events:event_id (
        id,
        title,
        start_date,
        end_date,
        venue_details,
        slug,
        featured_image,
        has_departures,
        cancellation_policy,
        cancel_until_minutes,
        route_origin,
        route_destination
      ),
      event_departures:departure_id (
        departs_at,
        boards_at,
        status
      )
    `)
    .or(`buyer_id.eq.${user.id},holder_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching tickets:", error);
  }

  // Keep only tickets where the user is the effective holder (a ticket they
  // bought but transferred away is no longer theirs).
  const heldTickets = ((tickets ?? []) as HeldTicket[]).filter((t) => {
    const effectiveHolderId = t.holder_id ?? t.buyer_id;
    return effectiveHolderId === user.id;
  });

  // Pending outgoing transfers, keyed by ticket id.
  const ticketIds = heldTickets.map((t) => t.id).filter(Boolean) as string[];
  const pendingByTicket: Record<string, string> = {};
  if (ticketIds.length > 0) {
    const { data: pendingTransfers } = await supabase
      .from("ticket_transfers")
      .select("ticket_id, to_email")
      .in("ticket_id", ticketIds)
      .eq("status", "pending");
    for (const tr of pendingTransfers ?? []) {
      if (tr.ticket_id && !(tr.ticket_id in pendingByTicket)) {
        pendingByTicket[tr.ticket_id] = tr.to_email;
      }
    }
  }

  // Order numbers for the group headers + receipt links.
  const orderIds = Array.from(
    new Set(heldTickets.map((t) => t.order_id).filter(Boolean) as string[])
  );
  const orders: Record<string, { order_number: string }> = {};
  if (orderIds.length > 0) {
    const { data: orderRows } = await supabase
      .from("orders")
      .select("id, order_number")
      .in("id", orderIds);
    for (const o of orderRows ?? []) {
      if (o.id) orders[o.id] = { order_number: o.order_number };
    }
  }

  // Latest cancellation request per ticket, so the card shows where it stands.
  const refundByTicket: Record<string, string> = {};
  if (ticketIds.length > 0) {
    const { data: refunds } = await supabase
      .from("ticket_refund_requests")
      .select("ticket_id, status, created_at")
      .in("ticket_id", ticketIds)
      .eq("source", "buyer")
      .order("created_at", { ascending: false });
    for (const r of refunds ?? []) {
      if (r.ticket_id && !(r.ticket_id in refundByTicket)) refundByTicket[r.ticket_id] = r.status;
    }
  }

  const initialRecord = {
    id: `tickets:${user.id}`,
    items: heldTickets,
    orders,
    pendingByTicket,
    refundByTicket,
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-[#FF3D1F]/10 flex items-center justify-center">
          <TicketIcon className="w-6 h-6 text-[#FF3D1F]" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">My Tickets</h1>
          <p className="text-zinc-400">Manage and view your upcoming event passes.</p>
        </div>
      </div>

      {/* Thin client layer: hydrates from IndexedDB, revalidates in the
          background, caches QR bytes, and flips to cache when offline. The
          server-fetched `initialRecord` keeps first paint identical. */}
      <OfflineTicketsHydrator userId={user.id} initialRecord={initialRecord} />
    </div>
  );
}
