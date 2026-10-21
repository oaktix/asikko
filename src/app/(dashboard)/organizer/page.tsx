import { Wallet, PlusCircle, ArrowRight, Users, CalendarDays, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { redirect } from "next/navigation";
import SpotlightCard from "@/components/ui/SpotlightCard";

export default async function VendorDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch organizer's events (RLS scopes this to organizer's own events).
  const { data: events } = await supabase
    .from("events")
    .select("id, title, status, start_date")
    .eq("organizer_id", user.id);

  const eventIds = events?.map((e) => e.id) || [];

  const admin = adminSupabase();
  const now = new Date();

  // Transactions: correct data model via transactions table
  let transactions: { vendor_net: number; settlement_status: string | null; paid_at: string }[] = [];
  if (eventIds.length > 0) {
    const { data: txs } = await admin
      .from("transactions")
      .select("vendor_net, settlement_status, paid_at")
      .in("event_id", eventIds)
      .eq("status", "success");
    transactions = txs || [];
  }

  const isHeld = (s?: string | null) => s === "held";
  const totalRevenue = transactions
    .filter((tx) => !isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);
  const heldBalance = transactions
    .filter((tx) => isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);

  // Tickets count sold + pending registration approvals
  let ticketsSold = 0;
  let pendingApprovals = 0;
  if (eventIds.length > 0) {
    const { count: soldCount } = await admin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .in("event_id", eventIds)
      .in("status", ["active", "used"]);
    const { count: pendingCount } = await admin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .in("event_id", eventIds)
      .eq("registration_status", "pending");
    ticketsSold = soldCount ?? 0;
    pendingApprovals = pendingCount ?? 0;
  }

  const activeEventsCount =
    events?.filter((e) => e.status === "published" && new Date(e.start_date) > now).length || 0;
  const publishedCount = events?.filter((e) => e.status === "published").length || 0;
  const totalEvents = events?.length || 0;

  // Recent transactions
  let recentTransactions: {
    id?: string;
    amount?: number;
    paid_at?: string;
    profiles?: { full_name?: string; email?: string | null } | null;
    events?: { title?: string } | null;
  }[] = [];
  if (eventIds.length > 0) {
    const emailById = await buildEmailMap();
    const { data: tx } = await admin
      .from("transactions")
      .select(`
        *,
        profiles:buyer_id (
          id,
          full_name
        ),
        events:event_id (
          title
        )
      `)
      .in("event_id", eventIds)
      .order("paid_at", { ascending: false })
      .limit(5);
    recentTransactions = (tx || []).map((t) => {
      const profile = t.profiles as { id?: string; full_name?: string | null } | null;
      return {
        ...t,
        profiles: profile
          ? {
              full_name: profile.full_name ?? null,
              email: profile.id ? emailById.get(profile.id) ?? null : null,
            }
          : null,
      };
    });
  }

  return (
    <div className="space-y-10 pb-12">
      {/* 1. Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3D1F] block mb-2 font-heading">
            Organizer Command
          </span>
          <h1 className="text-3xl sm:text-4xl font-black font-heading tracking-tight text-white mb-2">
            Organizer Overview
          </h1>
          <p className="text-[#8D969E] text-base">
            Live telemetry on ticket velocity, payouts, escrow, and gate attendance.
          </p>
        </div>
        <Link
          href="/organizer/events/new"
          className="px-7 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] flex items-center gap-2 shadow-md shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-4 h-4 text-black" /> Create New Event
        </Link>
      </div>

      {/* 2. Revolut High-Contrast Financial Stat Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Revenue → Financials */}
        <Link href="/organizer/finances" className="block group">
          <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between h-full transition-all bg-[#16181A] border-white/10 text-white">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block">
                  Net Settled Revenue
                </span>
                <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#FF3D1F]">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-black font-heading text-white tracking-tight">
                ₦{totalRevenue.toLocaleString()}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#8D969E]">
              <span>Escrow: ₦{heldBalance.toLocaleString()}</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-white transition-colors" />
            </div>
          </SpotlightCard>
        </Link>

        {/* Tickets Sold → Attendees */}
        <Link href="/organizer/attendees" className="block group">
          <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between h-full transition-all bg-[#16181A] border-white/10 text-white">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block">
                  Tickets Issued
                </span>
                <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#3D6B4A]">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-black font-heading text-white tracking-tight">
                {ticketsSold}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#8D969E]">
              <span>Across {totalEvents} event{totalEvents !== 1 ? "s" : ""}</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-white transition-colors" />
            </div>
          </SpotlightCard>
        </Link>

        {/* Active Events → Events */}
        <Link href="/organizer/events" className="block group">
          <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between h-full transition-all bg-[#16181A] border-white/10 text-white">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block">
                  Active Lineups
                </span>
                <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#FF3D1F]">
                  <CalendarDays className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-black font-heading text-white tracking-tight">
                {activeEventsCount}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#8D969E]">
              <span>{publishedCount} published</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-white transition-colors" />
            </div>
          </SpotlightCard>
        </Link>

        {/* Pending Approvals */}
        <Link href="/organizer/attendees?status=pending" className="block group">
          <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between h-full transition-all bg-[#16181A] border-white/10 text-white">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block">
                  Pending Reviews
                </span>
                <div className="w-8 h-8 rounded-full bg-[#F0C040]/10 border border-[#F0C040]/20 flex items-center justify-center text-[#F0C040]">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-black font-heading text-[#F0C040] tracking-tight">
                {pendingApprovals}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#8D969E]">
              <span>Custom registrations</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-white transition-colors" />
            </div>
          </SpotlightCard>
        </Link>
      </div>

      {/* 3. Transaction Stream & Quick Workflows */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Transactions Ledger */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div>
              <span className="text-[10px] font-bold text-[#FF3D1F] uppercase tracking-wider block font-heading">
                Cashflow Ledger
              </span>
              <h2 className="text-2xl font-bold font-heading text-white">
                Recent Transactions
              </h2>
            </div>
            <Link
              href="/organizer/finances"
              className="text-xs text-[#8D969E] hover:text-white font-bold flex items-center gap-1 transition-colors"
            >
              Full Ledger <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="p-12 rounded-[20px] bg-[#16181A] border border-white/10 text-center">
              <Wallet className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
              <p className="font-bold text-white text-lg">No transactions yet</p>
              <p className="text-[#8D969E] text-sm mt-1 max-w-sm mx-auto">
                Ticket sales, FlexPay installments, and door scans will populate here in real time.
              </p>
            </div>
          ) : (
            <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-4 sm:p-5 shadow-sm space-y-2">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex justify-between items-center p-3.5 rounded-[14px] hover:bg-white/5 transition-colors border border-transparent hover:border-white/5"
                >
                  <div className="min-w-0 pr-4">
                    <p className="font-bold text-sm text-white truncate">
                      {tx.profiles?.full_name || "Anonymous Attendee"}
                    </p>
                    <p className="text-xs text-[#8D969E] truncate mt-0.5">
                      {tx.profiles?.email || ""} • {tx.events?.title || "Event Lineup"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black text-white text-sm font-heading">
                      ₦{Number(tx.amount).toLocaleString()}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {tx.paid_at ? new Date(tx.paid_at).toLocaleDateString() : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions Panel */}
        <div className="space-y-6">
          <div className="pb-2 border-b border-white/10">
            <span className="text-[10px] font-bold text-[#FF3D1F] uppercase tracking-wider block font-heading">
              Quick Portals
            </span>
            <h2 className="text-2xl font-bold font-heading text-white">
              Organizer Tools
            </h2>
          </div>

          <div className="space-y-4">
            <Link
              href="/organizer/finances"
              className="block p-5 rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/20 transition-all group shadow-sm"
            >
              <p className="font-bold text-sm text-white group-hover:text-[#FF3D1F] transition-colors">
                Setup Payouts
              </p>
              <p className="text-xs text-[#8D969E] mt-1">
                Link and verify your Nigerian commercial bank account for 24h settlements.
              </p>
            </Link>

            <Link
              href="/organizer/team"
              className="block p-5 rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/20 transition-all group shadow-sm"
            >
              <p className="font-bold text-sm text-white group-hover:text-[#FF3D1F] transition-colors">
                Team Access
              </p>
              <p className="text-xs text-[#8D969E] mt-1">
                Invite gate stewards and staff members to scan tickets securely.
              </p>
            </Link>

            <Link
              href="/organizer/communications"
              className="block p-5 rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/20 transition-all group shadow-sm"
            >
              <p className="font-bold text-sm text-white group-hover:text-[#FF3D1F] transition-colors">
                Marketing & Broadcasts
              </p>
              <p className="text-xs text-[#8D969E] mt-1">
                Send push announcements and email updates directly to confirmed ticket holders.
              </p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
