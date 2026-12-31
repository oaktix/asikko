import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AnalyticsCharts from "@/components/organizer/AnalyticsCharts";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { dailySales } from "@/lib/organizer/daily-sales";
import { BarChart3 } from "lucide-react";

interface TicketRecord {
  id: string;
  price_paid: number;
  created_at: string;
  ticket_type?: { name: string } | null;
  event_id: string;
}

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch organizer's events
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id, title, start_date")
    .eq("organizer_id", user.id);
  if (eventsError) throw new Error(`Analytics events lookup failed: ${eventsError.message}`);

  const eventIds = events.map((e) => e.id);

  // Sold means approved and not refunded or cancelled.
  const tickets = eventIds.length === 0 ? [] : await fetchAll<TicketRecord>((from, to) =>
    supabase
      .from("tickets")
      .select("id, price_paid, created_at, ticket_type, event_id")
      .in("event_id", eventIds)
      .in("status", ["active", "used"])
      .or("registration_status.is.null,registration_status.eq.approved")
      .order("id")
      .range(from, to)
  );

  const paid = (t: TicketRecord) => Number(t.price_paid) || 0;

  const byEvent = new Map<string, { count: number; revenue: number }>();
  const byTier = new Map<string, { count: number; revenue: number }>();
  const add = (map: typeof byEvent, key: string, amount: number) => {
    const row = map.get(key) ?? { count: 0, revenue: 0 };
    map.set(key, { count: row.count + 1, revenue: row.revenue + amount });
  };
  for (const t of tickets) {
    add(byEvent, t.event_id, paid(t));
    add(byTier, t.ticket_type?.name || "General Admission", paid(t));
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-[#FF3D1F]/10 flex items-center justify-center">
          <BarChart3 className="w-6 h-6 text-[#FF3D1F]" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">Event Analytics</h1>
          <p className="text-zinc-400">Deep-dive into sales metrics, ticket performance, and insights.</p>
        </div>
      </div>

      <AnalyticsCharts
        ticketsByEvent={events.map((e) => ({ title: e.title, ...(byEvent.get(e.id) ?? { count: 0, revenue: 0 }) }))}
        tierData={[...byTier].map(([name, row]) => ({ name, ...row }))}
        dailySalesData={dailySales(tickets.map((t) => t.created_at))}
        totalTickets={tickets.length}
        totalRevenue={tickets.reduce((total, t) => total + paid(t), 0)}
      />
    </div>
  );
}
