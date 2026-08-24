import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { redirect } from "next/navigation";
import { Wallet, ArrowDownCircle, CheckCircle2, Clock, History } from "lucide-react";
import SettlementForm from "@/components/dashboard/SettlementForm";
import WithdrawalForm from "@/components/dashboard/WithdrawalForm";
import KYCGate from "@/components/dashboard/KYCGate";

export default async function OrganizerFinances() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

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

  const eventIds = events?.map(e => e.id) || [];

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

  // Stats calculation.
  // Held FlexPay installments are excluded from withdrawable earnings until released.
  const isHeld = (s?: string | null) => s === "held";
  const totalSales = transactions
    .filter((tx) => !isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);
  const heldBalance = transactions
    .filter((tx) => isHeld(tx.settlement_status))
    .reduce((sum, tx) => sum + (Number(tx.vendor_net) || 0), 0);

  const totalWithdrawnAndPending = (withdrawals || [])
    .filter(w => w.status === "approved" || w.status === "pending")
    .reduce((sum, w) => sum + Number(w.amount) + 50, 0);

  const totalWithdrawnApproved = (withdrawals || [])
    .filter(w => w.status === "approved")
    .reduce((sum, w) => sum + Number(w.amount), 0);

  const availableBalance = Math.max(0, totalSales - totalWithdrawnAndPending);

   // Recent transactions list
   let recentTransactions: { id?: string; amount?: number; paid_at?: string; profiles?: { full_name?: string; email?: string } | null; events?: { title?: string } | null }[] = [];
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
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
            <Wallet className="w-8 h-8 text-[#FF3D1F]" /> Financial Overview
          </h1>
          <p className="text-zinc-500">Monitor your ticket sales earnings, withdrawals, and bank payout methods.</p>
        </div>
      </div>

      {/* Financial Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <div className="glass-card p-6 bg-white border border-[#FF3D1F] shadow-sm">
          <p className="text-sm text-zinc-500 mb-1">Available Balance</p>
          <p className="text-3xl font-bold font-heading text-bamboo-600">₦{availableBalance.toLocaleString()}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
            <CheckCircle2 className="w-4 h-4 text-DAFB71" /> Unwithdrawn earnings
          </div>
        </div>

        <div className="glass-card p-6 bg-white border border-[#FF3D1F] shadow-sm">
          <p className="text-sm text-zinc-500 mb-1">Total Withdrawn</p>
          <p className="text-3xl font-bold font-heading text-[#FF3D1F]">₦{totalWithdrawnApproved.toLocaleString()}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
            <Clock className="w-4 h-4 text-[#FF3D1F]" /> Transferred to your bank
          </div>
        </div>

        <div className="glass-card p-6 bg-white border border-[#FF3D1F] shadow-sm">
          <p className="text-sm text-zinc-500 mb-1">Total Sales (Net)</p>
          <p className="text-3xl font-bold font-heading text-[#FF3D1F]">₦{totalSales.toLocaleString()}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
            <ArrowDownCircle className="w-4 h-4 text-[#FF3D1F]" /> Excludes platform fees
          </div>
        </div>

        <div className="glass-card p-6 bg-white border border-[#FF3D1F] shadow-sm">
          <p className="text-sm text-zinc-500 mb-1 flex items-center gap-1.5">
            Pending Installments
            <span className="px-1.5 py-0.5 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-[10px] font-bold uppercase tracking-wide">Held</span>
          </p>
          <p className="text-3xl font-bold font-heading text-[#FF3D1F]">₦{heldBalance.toLocaleString()}</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
            <Clock className="w-4 h-4 text-[#FF3D1F]" /> FlexPay — releases when paid or event starts
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Payout & Withdrawal Methods */}
        <div className="lg:col-span-1 space-y-6">
          <h2 className="text-xl font-bold font-heading">Payout Bank Method</h2>
          <SettlementForm profile={profile} />

          <h2 className="text-xl font-bold font-heading">Request Payout</h2>
          <KYCGate kycData={(profile?.vendor_details as any)?.kyc ?? null}>
            <WithdrawalForm profile={profile} availableBalance={availableBalance} />
          </KYCGate>
        </div>

        {/* Transactions & Withdrawals History Panel */}
        <div className="lg:col-span-2 space-y-8">
          {/* Transactions History */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold font-heading">Recent Transactions History</h2>

            {recentTransactions.length === 0 ? (
              <div className="glass-card p-12 text-center bg-white border border-[#FF3D1F] shadow-sm">
                <Wallet className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
                <p className="font-bold text-zinc-700">No payouts or earnings found</p>
                <p className="text-zinc-500 text-sm mt-1">Funds will list here once ticket buyers order tickets.</p>
              </div>
            ) : (
              <div className="glass-card overflow-hidden bg-white border border-[#FF3D1F] shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#FF3D1F] bg-zinc-50/50">
                        <th className="p-4 font-bold text-zinc-600">Buyer</th>
                        <th className="p-4 font-bold text-zinc-600">Event</th>
                        <th className="p-4 font-bold text-zinc-600">Date</th>
                        <th className="p-4 font-bold text-zinc-600 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FF3D1F]">
                      {recentTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-zinc-50/50 transition-colors">
                          <td className="p-4">
                            <p className="font-bold text-zinc-800">{tx.profiles?.full_name || "Anonymous Buyer"}</p>
                            <p className="text-xs text-zinc-400">{tx.profiles?.email || ""}</p>
                          </td>
                          <td className="p-4 text-zinc-700 font-medium">{tx.events?.title || "Unknown Event"}</td>
                          <td className="p-4 text-zinc-500 text-xs">
                            {tx.paid_at ? new Date(tx.paid_at).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "--"}
                          </td>
                          <td className="p-4 text-right font-bold text-[#FF3D1F]">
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
            <h2 className="text-xl font-bold font-heading flex items-center gap-2">
              <History className="w-5 h-5 text-[#FF3D1F]" /> Payout & Withdrawal Requests
            </h2>

            {(!withdrawals || withdrawals.length === 0) ? (
              <div className="glass-card p-12 text-center bg-white border border-[#FF3D1F] shadow-sm">
                <Wallet className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
                <p className="font-bold text-zinc-700">No withdrawal requests found</p>
                <p className="text-zinc-500 text-sm mt-1">Initiated payouts and withdrawals will list here.</p>
              </div>
            ) : (
              <div className="glass-card overflow-hidden bg-white border border-[#FF3D1F] shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#FF3D1F] bg-zinc-50/50">
                        <th className="p-4 font-bold text-zinc-600">Date Requested</th>
                        <th className="p-4 font-bold text-zinc-600">Amount</th>
                        <th className="p-4 font-bold text-zinc-600">Fee</th>
                        <th className="p-4 font-bold text-zinc-600">Total Debit</th>
                        <th className="p-4 font-bold text-zinc-600">Status</th>
                        <th className="p-4 font-bold text-zinc-600 text-right">Processed At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FF3D1F]">
                      {withdrawals.map((w) => (
                        <tr key={w.id} className="hover:bg-zinc-50/50 transition-colors">
                          <td className="p-4 text-zinc-500 text-xs">
                            {new Date(w.requested_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                          </td>
                          <td className="p-4 font-semibold text-zinc-800">
                            ₦{Number(w.amount).toLocaleString()}
                          </td>
                          <td className="p-4 text-zinc-500">
                            ₦50
                          </td>
                          <td className="p-4 font-bold text-[#FF3D1F]">
                            ₦{(Number(w.amount) + 50).toLocaleString()}
                          </td>
                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                              w.status === "pending"
                                ? "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20"
                                : w.status === "approved"
                                ? "bg-bamboo-50 text-bamboo-700 border border-bamboo-200"
                                : "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20"
                            }`}>
                              {w.status}
                            </span>
                          </td>
                          <td className="p-4 text-right text-zinc-500 text-xs font-medium">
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
