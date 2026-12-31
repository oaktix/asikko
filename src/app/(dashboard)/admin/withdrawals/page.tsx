"use client";
import { useEffect, useState, useCallback } from "react";
import WithdrawalManagementList, { Withdrawal } from "@/components/admin/WithdrawalManagementList";
import { createClient } from "@/lib/supabase/client";
import { Banknote, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function AdminWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const supabase = createClient();

  const fetchWithdrawals = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    try {
      const res = await fetch("/api/admin/withdrawals");
      if (!res.ok) throw new Error("Failed to fetch withdrawals");
      const data = await res.json();
      setWithdrawals(data.withdrawals || []);
    } catch (e: any) {
      console.error("Failed to load withdrawals", e);
      toast.error(e.message || "Failed to load withdrawal requests");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("withdrawals-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "withdrawals" },
        () => {
          fetchWithdrawals(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchWithdrawals]);

  useEffect(() => {
    fetchWithdrawals();
  }, [fetchWithdrawals]);

  const handleAction = async (id: string, action: "approve" | "reject", transferReference?: string) => {
    try {
      const res = await fetch("/api/admin/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, transfer_reference: transferReference }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || `Failed to ${action} withdrawal`);
      }
      toast.success(
        action === "approve"
          ? "Withdrawal marked as approved & paid. Status email sent to vendor."
          : "Withdrawal rejected."
      );
      await fetchWithdrawals(true);
    } catch (err: any) {
      console.error(`Error on withdrawal ${action}:`, err);
      toast.error(err.message || `Action failed`);
      throw err;
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] dark:border-white/10 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5 text-[#FF3D1F]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white">
              Withdrawal Requests
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Review and wire payouts to organizers and affiliate promoters.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => fetchWithdrawals()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-black/10 dark:border-white/10 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-black/30 dark:hover:border-white/30 transition-colors self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-12 flex flex-col items-center justify-center text-center space-y-3 shadow-sm">
          <Loader2 className="w-8 h-8 text-[#FF3D1F] animate-spin" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Loading payout requests & bank accounts…</p>
        </div>
      ) : (
        <WithdrawalManagementList withdrawals={withdrawals} onAction={handleAction} />
      )}
    </div>
  );
}
