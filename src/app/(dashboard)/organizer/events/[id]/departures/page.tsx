import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";
import DeparturesManager, { type ManagedDeparture, type PendingRefund } from "@/components/organizer/DeparturesManager";

export const dynamic = "force-dynamic";

export default async function EventDeparturesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await getOwnedEvent(id);
  if (!owned) notFound();
  const { event } = owned;
  const admin = adminSupabase();

  const { data: deps } = await admin
    .from("event_departures")
    .select("id, departs_at, status, tiers, cancel_reason")
    .eq("event_id", id)
    .order("departs_at", { ascending: false })
    .limit(200);

  const depIds = (deps ?? []).map((d) => d.id as string);
  const soldByKey = new Map<string, number>();
  let ticketCount = 0;
  if (depIds.length > 0) {
    const { data: sold } = await admin
      .from("tickets")
      .select("departure_id, ticket_type")
      .in("departure_id", depIds)
      .in("status", ["active", "used"]);
    for (const t of sold ?? []) {
      const key = `${t.departure_id}|${(t.ticket_type as { name?: string } | null)?.name ?? ""}`;
      soldByKey.set(key, (soldByKey.get(key) ?? 0) + 1);
      ticketCount++;
    }
  }

  const departures: ManagedDeparture[] = (deps ?? []).map((d) => ({
    id: d.id as string,
    label: `${formatDepartureDay(d.departs_at as string)}, ${formatDepartureTime(d.departs_at as string)} WAT`,
    departsAt: d.departs_at as string,
    status: d.status as "scheduled" | "cancelled",
    cancelReason: (d.cancel_reason as string | null) ?? null,
    tiers: ((d.tiers ?? []) as Array<Record<string, unknown>>).map((t) => ({
      name: String(t.name),
      price: Number(t.price) || 0,
      capacity: t.capacity === null || t.capacity === undefined ? null : Number(t.capacity),
      is_closed: t.is_closed === true,
      sold: soldByKey.get(`${d.id}|${String(t.name)}`) ?? 0,
    })),
  }));

  const { data: refunds } = await admin
    .from("ticket_refund_requests")
    .select("id, ticket_id, amount, reason, created_at, departure_id, tickets:ticket_id ( ticket_ref )")
    .eq("event_id", id)
    .eq("status", "requested")
    .order("created_at", { ascending: true })
    .limit(200);
  const pendingRefunds: PendingRefund[] = (refunds ?? []).map((r) => {
    const dep = departures.find((d) => d.id === r.departure_id);
    const ticket = Array.isArray(r.tickets) ? r.tickets[0] : r.tickets;
    return {
      id: r.id as string,
      ticketRef: (ticket as { ticket_ref?: string } | null)?.ticket_ref ?? "Ticket",
      amount: Number(r.amount) || 0,
      reason: (r.reason as string | null) ?? null,
      departure: dep?.label ?? "Departure",
      requestedAt: r.created_at as string,
    };
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <Link href="/organizer/events" className="text-xs font-bold text-zinc-400 hover:text-white">
          Back to My Events
        </Link>
        <h1 className="mt-3 font-heading text-3xl font-black text-white">Departures</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          {event.title}. Run a route with scheduled trips. Each trip has its own seats, fares and sales cut-off.
        </p>
      </div>
      <DeparturesManager
        eventId={id}
        settings={{
          has_departures: event.has_departures === true,
          sales_cutoff_minutes: event.departure_sales_cutoff_minutes ?? null,
          cancellation_policy: (event.cancellation_policy as "none" | "allowed") ?? "none",
          cancel_until_minutes: event.cancel_until_minutes ?? null,
          route_origin: event.route_origin ?? "",
          route_destination: event.route_destination ?? "",
        }}
        hasTickets={ticketCount > 0 || (event.has_departures === true && departures.length > 0)}
        departures={departures}
        pendingRefunds={pendingRefunds}
      />
    </div>
  );
}
