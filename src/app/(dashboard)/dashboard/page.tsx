import { Calendar, Ticket, Heart, Search, ArrowRight } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import TicketCard from "@/components/dashboard/TicketCard";
import FlexPayWidget from "@/components/dashboard/FlexPayWidget";
import OfflinePulseInbox from "@/components/dashboard/pulse/OfflinePulseInbox";
import SpotlightCard from "@/components/ui/SpotlightCard";

export default async function UserDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch tickets the user holds: bought (legacy holder_id null) OR transferred in.
  const { data: tickets } = await supabase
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
        featured_image
      )
    `)
    .or(`buyer_id.eq.${user.id},holder_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  // Keep only tickets where the user is the effective holder
  const activeTickets = (tickets || []).filter((t) => {
    const effectiveHolderId = t.holder_id ?? t.buyer_id;
    return effectiveHolderId === user.id;
  });
  // Transport tickets follow their own departure, not the route's dates.
  const departureIds = [...new Set(activeTickets.map((t) => t.departure_id).filter(Boolean))];
  const { data: departures } = departureIds.length
    ? await supabase.from("event_departures").select("id, departs_at").in("id", departureIds)
    : { data: [] };
  const departsAt = new Map((departures ?? []).map((d) => [d.id, d.departs_at]));
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  const upcomingTickets = activeTickets.filter((t) => {
    const ends = t.departure_id ? departsAt.get(t.departure_id) : t.events?.end_date ?? t.events?.start_date;
    return t.status === "active" && Boolean(ends) && new Date(ends).getTime() >= now;
  });
  const upcomingCount = upcomingTickets.length;
  const attendedCount = new Set(
    activeTickets.filter((t) => t.status === "used").map((t) => t.departure_id ?? t.event_id)
  ).size;
  const { count: savedCount } = await supabase
    .from("saved_events")
    .select("event_id", { count: "exact", head: true })
    .eq("user_id", user.id);

  return (
    <div className="space-y-10 pb-12">
      {/* 1. Welcome Banner Card */}
      <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-8 sm:p-10 relative overflow-hidden shadow-sm">
        <div className="relative z-10 max-w-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3D1F] block mb-2 font-heading">
            Personal Dashboard
          </span>
          <h1 className="text-3xl sm:text-4xl font-black font-heading text-white tracking-tight mb-3">
            Welcome back 👋
          </h1>
          <p className="text-[#8D969E] text-base leading-relaxed">
            Ready for your next live experience? Track your tickets, manage installment plans, and discover newly announced lineups.
          </p>
          <div className="flex gap-4 mt-8">
            <Link
              href="/events"
              className="px-7 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] flex items-center gap-2 shadow-md"
            >
              <Search className="w-4 h-4" /> Discover Events
            </Link>
          </div>
        </div>
      </div>

      {/* 2. FlexPay progress widget (renders only when there's an active plan) */}
      <FlexPayWidget userId={user.id} />

      {/* 3. High-Contrast Financial Metric Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SpotlightCard theme="dark" className="p-6 flex items-center gap-5 bg-[#16181A] border-white/10 text-white">
          <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
            <Ticket className="w-6 h-6 text-[#FF3D1F]" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
              Upcoming Passes
            </span>
            <p className="text-3xl font-black font-heading text-white mt-0.5">{upcomingCount}</p>
          </div>
        </SpotlightCard>

        <SpotlightCard theme="dark" className="p-6 flex items-center gap-5 bg-[#16181A] border-white/10 text-white">
          <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
            <Heart className="w-6 h-6 text-[#FF3D1F]" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
              Saved Lineups
            </span>
            <p className="text-3xl font-black font-heading text-white mt-0.5">{savedCount ?? "–"}</p>
          </div>
        </SpotlightCard>

        <SpotlightCard theme="dark" className="p-6 flex items-center gap-5 bg-[#16181A] border-white/10 text-white">
          <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6 text-[#3D6B4A]" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
              Events Attended
            </span>
            <p className="text-3xl font-black font-heading text-white mt-0.5">{attendedCount}</p>
          </div>
        </SpotlightCard>
      </div>

      {/* 4. Upcoming Events & Pulse Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div>
              <span className="text-[10px] font-bold text-[#FF3D1F] uppercase tracking-wider block font-heading">
                Digital Wallet
              </span>
              <h2 className="text-2xl font-bold font-heading text-white">Upcoming for You</h2>
            </div>
            <Link
              href="/dashboard/tickets"
              className="text-xs text-[#8D969E] hover:text-white font-bold flex items-center gap-1 transition-colors"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingTickets.length > 0 ? (
            <div className="grid grid-cols-1 gap-5">
              {upcomingTickets.slice(0, 3).map((ticket) => (
                <TicketCard
                  key={ticket.id || ticket.unique_code}
                  ticket={ticket}
                  currentUserId={user.id}
                />
              ))}
            </div>
          ) : (
            <div className="p-12 rounded-[20px] bg-[#16181A] border border-white/10 flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                <Calendar className="w-8 h-8 text-zinc-500" />
              </div>
              <div>
                <p className="text-lg font-bold text-white">No upcoming passes</p>
                <p className="text-[#8D969E] text-sm max-w-xs mx-auto mt-1">
                  Start exploring live concerts and conferences across Nigeria.
                </p>
              </div>
              <Link
                href="/events"
                className="mt-2 px-6 py-2.5 rounded-full bg-white text-black font-bold text-xs hover:bg-zinc-200 transition-all"
              >
                Browse Events
              </Link>
            </div>
          )}
        </div>

        <div className="space-y-8">
          {/* Asikko Pulse — recent updates/notifications */}
          <OfflinePulseInbox userId={user.id} />
        </div>
      </div>
    </div>
  );
}
