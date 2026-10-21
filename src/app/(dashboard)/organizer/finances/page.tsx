import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { redirect } from "next/navigation";
import { Wallet, ArrowDownCircle, CheckCircle2, Clock, History } from "lucide-react";
import SettlementForm from "@/components/dashboard/SettlementForm";
import WithdrawalForm from "@/components/dashboard/WithdrawalForm";
import KYCGate from "@/components/dashboard/KYCGate";
import SpotlightCard from "@/components/ui/SpotlightCard";

export default async function OrganizerFinances() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Fetch current user details or profile metadata
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  // Fetch organizer's events to filter finances
  const { data: events } = await supabase
    .from("events")
    .select("id")
    .eq("organizer_id", user.id);

  const eventIds = events?.map((e) => e.id) || [];

  // Fetch successful transactions for organizer's events (incl. escrow status).
  let transactions: { vendor_net: number; settlement_status?: string | null }[] = [];
  if (eventIds.length > 0) {
    const { data: txs } = await supabase
      .from("transactions")
      .select("vendor_net, settlement_status")
      .in("event_id", eventIds)
      .eq("status", "success");
    transactions = txs || [];
  }

  // Fetch withdrawals history
  const { data: withdrawals } = await supabase
    .from("withdrawals")
    .select("*")
    .eq("vendor_id", user.id)
    .order("requested_at", { ascending: false });

  // Stats calculation
  const isHeld = (s?: string | null) => s === "held";
  const totalSales = transactions
    .filter((tx) => !isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);
  const heldBalance = transactions
    .filter((tx) => isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);

  const totalWithdrawnAndPending = (withdrawals || [])
    .filter((w) => w.status === "approved" || w.status === "pending")
    .reduce((sum, w) => sum + Number(w.amount) + 50, 0);

  const totalWithdrawnApproved = (withdrawals || [])
    .filter((w) => w.status === "approved")
    .reduce((sum, w) => sum + Number(w.amount), 0);

  const availableBalance = Math.max(0, totalSales - totalWithdrawnAndPending);

  // Recent transactions list
  let recentTransactions: {
    id?: string;
    amount?: number;
    paid_at?: string;
    profiles?: { full_name?: string; email?: string } | null;
    events?: { title?: string } | null;
  }[] = [];
  if (eventIds.length > 0) {
    const admin = adminSupabase();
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
      .limit(10);
    recentTransactions = (tx || []).map((t) => {
      const profile = t.profiles as { id?: string; full_name?: string | null } | null;
      return {
        ...t,
        profiles: profile
          ? {
              id: profile.id,
              full_name: profile.full_name ?? null,
              email: profile.id ? emailById.get(profile.id) ?? null : null,
            }
          : null,
      };
    });
  }

  return (
    <div className="space-y-10 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3D1F] block mb-2 font-heading">
            Settlement Telemetry
          </span>
          <h1 className="text-3xl sm:text-4xl font-black font-heading tracking-tight text-white mb-2">
            Financial Ledger
          </h1>
          <p className="text-[#8D969E] text-base">
            Track available balances, 24h bank withdrawals, escrow holds, and live transactions.
          </p>
        </div>
      </div>

      {/* Financial Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
          <div>
            <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block mb-1">
              Available to Withdraw
            </span>
            <p className="text-3xl font-black font-heading text-white">
              ₦{availableBalance.toLocaleString()}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-1.5 text-xs text-[#3D6B4A] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> Cleared for bank payout
          </div>
        </SpotlightCard>

        <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
          <div>
            <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block mb-1">
              Total Withdrawn
            </span>
            <p className="text-3xl font-black font-heading text-white">
              ₦{totalWithdrawnApproved.toLocaleString()}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-1.5 text-xs text-[#8D969E]">
            <Clock className="w-3.5 h-3.5 text-zinc-500" /> Settled into your bank
          </div>
        </SpotlightCard>

        <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
          <div>
            <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block mb-1">
              Total Sales (Net)
            </span>
            <p className="text-3xl font-black font-heading text-white">
              ₦{totalSales.toLocaleString()}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-1.5 text-xs text-[#8D969E]">
            <ArrowDownCircle className="w-3.5 h-3.5 text-[#FF3D1F]" /> Platform fee cleared
          </div>
        </SpotlightCard>

        <SpotlightCard theme="dark" className="p-6 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-[#8D969E] font-bold uppercase tracking-wider block">
                Pending Installments
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FF3D1F]/15 border border-[#FF3D1F]/30 text-[#FF3D1F] text-[10px] font-extrabold uppercase tracking-wide">
                Escrow
              </span>
            </div>
            <p className="text-3xl font-black font-heading text-[#F0C040]">
              ₦{heldBalance.toLocaleString()}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-1.5 text-xs text-[#8D969E]">
            <Clock className="w-3.5 h-3.5 text-[#F0C040]" /> FlexPay — releases when finalized
          </div>
        </SpotlightCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Payout & Withdrawal Methods */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold font-heading text-white">Payout Bank Method</h2>
            <SettlementForm profile={profile} />
          </div>

          <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold font-heading text-white">Request Payout</h2>
            <KYCGate kycData={(profile?.vendor_details as any)?.kyc ?? null}>
              <WithdrawalForm profile={profile} availableBalance={availableBalance} />
            </KYCGate>
          </div>
        </div>

        {/* Transactions & Withdrawals History Panel */}
        <div className="lg:col-span-2 space-y-8">
          {/* Transactions History */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold font-heading text-white">Recent Transactions</h2>

            {recentTransactions.length === 0 ? (
              <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-12 text-center">
                <Wallet className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
                <p className="font-bold text-white text-base">No payouts or earnings found</p>
                <p className="text-[#8D969E] text-sm mt-1">Funds will list here once ticket buyers order tickets.</p>
              </div>
            ) : (
              <div className="rounded-[20px] bg-[#16181A] border border-white/10 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/5 text-[#8D969E] text-xs uppercase font-bold tracking-wider">
                        <th className="p-4">Buyer</th>
                        <th className="p-4">Event</th>
                        <th className="p-4">Date</th>
                        <th className="p-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {recentTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-white/5 transition-colors">
                          <td className="p-4">
                            <p className="font-bold text-white">{tx.profiles?.full_name || "Anonymous Buyer"}</p>
                            <p className="text-xs text-[#8D969E]">{tx.profiles?.email || ""}</p>
                          </td>
                          <td className="p-4 text-zinc-300 font-medium">{tx.events?.title || "Unknown Event"}</td>
                          <td className="p-4 text-[#8D969E] text-xs">
                            {tx.paid_at ? new Date(tx.paid_at).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "--"}
                          </td>
                          <td className="p-4 text-right font-black text-white font-heading">
                            ₦{Number(tx.amount).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Withdrawals History */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold font-heading text-white flex items-center gap-2">
              <History className="w-5 h-5 text-[#FF3D1F]" /> Payout & Withdrawal Requests
            </h2>

            {!withdrawals || withdrawals.length === 0 ? (
              <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-12 text-center">
                <Wallet className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
                <p className="font-bold text-white text-base">No withdrawal requests found</p>
                <p className="text-[#8D969E] text-sm mt-1">Initiated payouts and withdrawals will list here.</p>
              </div>
            ) : (
              <div className="rounded-[20px] bg-[#16181A] border border-white/10 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/5 text-[#8D969E] text-xs uppercase font-bold tracking-wider">
                        <th className="p-4">Date Requested</th>
                        <th className="p-4">Amount</th>
                        <th className="p-4">Fee</th>
                        <th className="p-4">Total Debit</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Processed At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {withdrawals.map((w) => (
                        <tr key={w.id} className="hover:bg-white/5 transition-colors">
                          <td className="p-4 text-[#8D969E] text-xs">
                            {new Date(w.requested_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                          </td>
                          <td className="p-4 font-semibold text-white">
                            ₦{Number(w.amount).toLocaleString()}
                          </td>
                          <td className="p-4 text-[#8D969E] text-xs">
                            ₦50
                          </td>
                          <td className="p-4 font-black text-white font-heading">
                            ₦{(Number(w.amount) + 50).toLocaleString()}
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                                w.status === "pending"
                                  ? "bg-[#F0C040]/15 text-[#F0C040] border border-[#F0C040]/30"
                                  : w.status === "approved"
                                  ? "bg-[#3D6B4A]/15 text-[#3D6B4A] border border-[#3D6B4A]/30"
                                  : "bg-[#FF3D1F]/15 text-[#FF3D1F] border border-[#FF3D1F]/30"
                              }`}
                            >
                              {w.status}
                            </span>
                          </td>
                          <td className="p-4 text-right text-[#8D969E] text-xs font-medium">
                            {w.processed_at 
                              ? new Date(w.processed_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) 
                              : "Processed in 24h"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
