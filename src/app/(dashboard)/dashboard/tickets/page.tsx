import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import TicketCard from "@/components/dashboard/TicketCard";
import { Ticket as TicketIcon, Receipt } from "lucide-react";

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
        venue_details,
        slug,
        featured_image
      )
    `)
    .or(`buyer_id.eq.${user.id},holder_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching tickets:", error);
  }

  // A ticket the user bought but no longer holds (transferred away) should not
  // be shown as theirs. Keep only tickets where they are the effective holder.
  const heldTickets = (tickets ?? []).filter((t) => {
    const effectiveHolderId = t.holder_id ?? t.buyer_id;
    return effectiveHolderId === user.id;
  });

  // Pending outgoing transfers, keyed by ticket id, so we can surface a
  // "Transfer pending to {email}" state on the relevant card.
  const ticketIds = heldTickets.map((t) => t.id).filter(Boolean);
  const pendingByTicket = new Map<string, string>();
  if (ticketIds.length > 0) {
    const { data: pendingTransfers } = await supabase
      .from("ticket_transfers")
      .select("ticket_id, to_email")
      .in("ticket_id", ticketIds)
      .eq("status", "pending");
    for (const tr of pendingTransfers ?? []) {
      if (tr.ticket_id && !pendingByTicket.has(tr.ticket_id)) {
        pendingByTicket.set(tr.ticket_id, tr.to_email);
      }
    }
  }

  // Group held tickets by their order so we can render an order header above
  // each group. Tickets without an order_id (legacy, pre-backfill) collect into
  // an "Other tickets" bucket. Insertion order preserves the newest-first sort.
  type HeldTicket = (typeof heldTickets)[number];
  const groupsByOrder = new Map<string, HeldTicket[]>();
  const looseTickets: HeldTicket[] = [];
  for (const t of heldTickets) {
    const orderId = (t as { order_id?: string | null }).order_id;
    if (orderId) {
      const bucket = groupsByOrder.get(orderId);
      if (bucket) bucket.push(t);
      else groupsByOrder.set(orderId, [t]);
    } else {
      looseTickets.push(t);
    }
  }

  // Fetch order_number for each group so we can show the header + receipt link.
  const orderIds = Array.from(groupsByOrder.keys());
  const ordersById = new Map<string, { order_number: string }>();
  if (orderIds.length > 0) {
    const { data: orders } = await supabase
      .from("orders")
      .select("id, order_number")
      .in("id", orderIds);
    for (const o of orders ?? []) {
      if (o.id) ordersById.set(o.id, { order_number: o.order_number });
    }
  }

  const renderTicket = (ticket: HeldTicket) => (
    <TicketCard
      key={ticket.id || ticket.unique_code}
      ticket={ticket}
      currentUserId={user.id}
      pendingTransferEmail={ticket.id ? pendingByTicket.get(ticket.id) ?? null : null}
    />
  );

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-indigo-600/10 flex items-center justify-center">
          <TicketIcon className="w-6 h-6 text-indigo-500" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">My Tickets</h1>
          <p className="text-zinc-400">Manage and view your upcoming event passes.</p>
        </div>
      </div>

      {heldTickets.length === 0 ? (
        <div className="glass-card p-12 flex flex-col items-center text-center space-y-4 border-dashed border-white/5 bg-transparent">
          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center">
            <TicketIcon className="w-8 h-8 text-zinc-600" />
          </div>
          <div>
            <p className="text-lg font-bold">No tickets found</p>
            <p className="text-zinc-500 text-sm max-w-xs mx-auto mt-1">You haven&apos;t purchased any tickets yet.</p>
          </div>
          <Link href="/events" className="px-6 py-3 rounded-xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors mt-4">
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {Array.from(groupsByOrder.entries()).map(([orderId, orderTickets]) => {
            const order = ordersById.get(orderId);
            const first = orderTickets[0];
            const eventTitle = first?.events?.title ?? "Event";
            const created = first?.created_at
              ? format(new Date(first.created_at), "d MMM yyyy")
              : "";
            const header = (
              <div className="flex items-center gap-2 text-sm">
                <Receipt className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="font-mono text-xs text-zinc-400">
                  {order?.order_number ?? "Order"}
                </span>
                <span className="text-zinc-500">·</span>
                <span className="truncate font-bold">{eventTitle}</span>
                {created && (
                  <>
                    <span className="text-zinc-500">·</span>
                    <span className="text-zinc-500">{created}</span>
                  </>
                )}
              </div>
            );
            return (
              <section key={orderId} className="space-y-3">
                {order ? (
                  <Link
                    href={`/dashboard/orders/${order.order_number}`}
                    className="inline-flex hover:opacity-80 transition-opacity"
                  >
                    {header}
                  </Link>
                ) : (
                  header
                )}
                <div className="grid grid-cols-1 gap-6">
                  {orderTickets.map(renderTicket)}
                </div>
              </section>
            );
          })}

          {looseTickets.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <TicketIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                <span className="font-bold">Other tickets</span>
              </div>
              <div className="grid grid-cols-1 gap-6">
                {looseTickets.map(renderTicket)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
