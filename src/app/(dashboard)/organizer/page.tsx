import { Wallet, PlusCircle, ArrowRight, Users, CalendarDays } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { redirect } from "next/navigation";

export default async function VendorDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch organizer's events (RLS scopes this to organizer's own events).
  const { data: events } = await supabase
    .from("events")
    .select("id, title, status, start_date")
    .eq("organizer_id", user.id);

  const eventIds = events?.map((e) => e.id) || [];

  // Use the service-role client for stats queries, consistent with the admin
  // dashboard pattern (src/app/(dashboard)/admin/page.tsx). The events above are
  // already scoped via RLS to the organiser's own events; the service role is
  // then used to read tickets/transactions for exactly those event IDs.
  const admin = adminSupabase();
  const now = new Date();

  // ── Transactions: correct data model via the transactions table ────────
  // Total Revenue = sum(vendor_net where status='success' and
  // settlement_status != 'held') — matches the admin health-section pattern
  // (src/lib/admin/health-sections.ts) and the organizer finances page.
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

  // ── Tickets: count sold + pending registration approvals ────────────────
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

  // ── Recent transactions (email enrichment mirrors the admin fix) ─────────
  // profiles has no email column — resolve buyer emails from auth.users via
  // the service-role admin SDK (bypasses RLS), consistent with the admin pages.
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
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 text-zinc-900 dark:text-white">
            Organizer Dashboard
          </h1>
          <p className="text-zinc-600 dark:text-zinc-500">Manage your events and track your sales.</p>
        </div>
        <Link
          href="/organizer/events/new"
          className="px-6 py-3 rounded-xl bg-[#FF3D1F] dark:bg-white text-white dark:text-black font-bold hover:bg-[#0D0D0D] dark:hover:bg-zinc-200 transition-colors flex items-center gap-2"
        >
          <PlusCircle className="w-5 h-5" /> Create New Event
        </Link>
      </div>

      {/* Stats Grid — cards are now links, matching the admin AdminHealthCard pattern */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Revenue → Financials */}
        <Link
          href="/organizer/finances"
          className="glass-card p-6 border-[#FF3D1F]/20 dark:border-white/10 block hover:shadow-md hover:-translate-y-0.5 transition-all group"
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-500 mb-1">Total Revenue</p>
          <p className="text-2xl font-bold font-heading text-[#E02C10] dark:text-white">
            ₦{totalRevenue.toLocaleString()}
          </p>
          <div className="mt-2 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-500">
            <Wallet className="w-3.5 h-3.5" />
            Net of fees · ₦{heldBalance.toLocaleString()} held in escrow
          </div>
        </Link>

        {/* Tickets Sold → Attendees */}
        <Link
          href="/organizer/attendees"
          className="glass-card p-6 border-[#FF3D1F]/20 dark:border-white/10 block hover:shadow-md hover:-translate-y-0.5 transition-all group"
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-500 mb-1">Tickets Sold</p>
          <p className="text-2xl font-bold font-heading text-[#E02C10] dark:text-white">{ticketsSold}</p>
          <div className="mt-2 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-500">
            <Users className="w-3.5 h-3.5" />
            Across {totalEvents} event{totalEvents !== 1 ? "s" : ""}
          </div>
        </Link>

        {/* Active Events → Events */}
        <Link
          href="/organizer/events"
          className="glass-card p-6 border-[#FF3D1F]/20 dark:border-white/10 block hover:shadow-md hover:-translate-y-0.5 transition-all group"
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-500 mb-1">Active Events</p>
          <p className="text-2xl font-bold font-heading text-[#E02C10] dark:text-white">
            {activeEventsCount}
          </p>
          <div className="mt-2 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-500">
            <CalendarDays className="w-3.5 h-3.5" />
            {publishedCount} published
          </div>
        </Link>

        {/* Pending Approvals → Attendees (filtered to ?status=pending) */}
        <Link
          href="/organizer/attendees?status=pending"
          className="glass-card p-6 border-gold-200 dark:border-gold-500/30 block hover:shadow-md hover:-translate-y-0.5 transition-all group"
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-500 mb-1 flex items-center gap-1">
            Pending Approvals
            {pendingApprovals > 0 && (
              <span className="inline-block w-2 h-2 rounded-full bg-[#FF3D1F] animate-pulse" />
            )}
          </p>
          <p className="text-2xl font-bold font-heading text-gold-600 dark:text-gold-400">
            {pendingApprovals}
          </p>
          <div className="mt-2 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-500">
            <ArrowRight className="w-3 h-3" />
            Registration requests awaiting your review
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Transactions */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white">
              Recent Transactions
            </h2>
            <Link
              href="/organizer/finances"
              className="text-sm text-[#FF3D1F] font-bold flex items-center gap-1 hover:text-[#0D0D0D]"
            >
              View All <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="glass-card overflow-hidden">
              <div className="p-12 text-center">
                <Wallet className="w-12 h-12 text-zinc-400 dark:text-zinc-800 mx-auto mb-4" />
                <p className="font-bold text-zinc-900 dark:text-white">No transactions yet</p>
                <p className="text-zinc-600 dark:text-zinc-500 text-sm mt-1">
                  When you sell tickets, they will appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="glass-card overflow-hidden p-4">
              <div className="space-y-4">
                {recentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex justify-between items-center p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/5 transition-colors"
                  >
                    <div>
                      <p className="font-bold text-sm text-zinc-900 dark:text-white">
                        {tx.profiles?.full_name || "Anonymous"}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {tx.profiles?.email || ""} • {tx.events?.title || "Unknown Event"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#FF3D1F]">₦{Number(tx.amount).toLocaleString()}</p>
                      <p className="text-[10px] text-zinc-500">
                        {tx.paid_at ? new Date(tx.paid_at).toLocaleDateString() : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions / Tips */}
        <div className="space-y-6">
          <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white">
            Quick Actions
          </h2>
          <div className="space-y-3">
            <Link
              href="/organizer/finances"
              className="block w-full text-left p-4 rounded-xl border border-zinc-200 dark:border-white/5 hover:border-[#FF3D1F]/40 dark:hover:border-white/10 hover:bg-[#FF3D1F]/10 dark:hover:bg-white/5 transition-all group"
            >
              <p className="font-bold text-sm text-zinc-900 dark:text-white group-hover:text-[#E02C10] dark:group-hover:text-[#FF3D1F] transition-colors">
                Setup Payouts
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-500 mt-0.5">
                Link your payout bank account.
              </p>
            </Link>
            <Link
              href="/organizer/team"
              className="block w-full text-left p-4 rounded-xl border border-zinc-200 dark:border-white/5 hover:border-[#FF3D1F]/40 dark:hover:border-white/10 hover:bg-[#FF3D1F]/10 dark:hover:bg-white/5 transition-all group"
            >
              <p className="font-bold text-sm text-zinc-900 dark:text-white group-hover:text-[#E02C10] dark:group-hover:text-[#FF3D1F] transition-colors">
                Team Access
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-500 mt-0.5">
                Add staff members to scan tickets.
              </p>
            </Link>
            <Link
              href="/organizer/communications"
              className="block w-full text-left p-4 rounded-xl border border-zinc-200 dark:border-white/5 hover:border-[#FF3D1F]/40 dark:hover:border-white/10 hover:bg-[#FF3D1F]/10 dark:hover:bg-white/5 transition-all group"
            >
              <p className="font-bold text-sm text-zinc-900 dark:text-white group-hover:text-[#E02C10] dark:group-hover:text-[#FF3D1F] transition-colors">
                Marketing Tools
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-500 mt-0.5">
                Promote your events to your audience.
              </p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
