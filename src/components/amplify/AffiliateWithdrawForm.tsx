"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Wallet, ArrowDownToLine } from "lucide-react";

interface AffiliateWithdrawal {
  id: string;
  amount: number;
  status: string;
  requested_at: string;
}

/**
 * Asikko Amplify — affiliate withdrawal request form (client).
 *
 * Posts to /api/affiliate/withdrawals (kind='affiliate'). Rendered inside a
 * <KYCGate> so it only appears once KYC is approved. Shows the withdrawable
 * balance + recent affiliate withdrawals.
 */
export default function AffiliateWithdrawForm({
  withdrawable,
  withdrawals,
}: {
  withdrawable: number;
  withdrawals: AffiliateWithdrawal[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  const FEE = 50;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error("Enter a valid amount.");
      return;
    }
    if (num + FEE > withdrawable) {
      toast.error(
        `You can withdraw up to ₦${Math.max(0, withdrawable - FEE).toLocaleString()} (after the ₦${FEE} charge).`,
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/affiliate/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: num }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not request withdrawal.");
        setLoading(false);
        return;
      }
      toast.success("Withdrawal requested. We're on it.");
      setAmount("");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-emerald-500" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              Withdrawable balance
            </p>
            <p className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
              ₦{withdrawable.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2 sm:items-end">
        <div className="flex-1">
          <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
            Amount to withdraw (₦)
          </label>
          <input
            type="number"
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 text-sm outline-none focus:border-[#0249E1] focus:ring-1 focus:ring-[#0249E1] transition-all"
          />
        </div>
        <button
          type="submit"
          disabled={loading || withdrawable <= FEE}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl text-sm font-bold text-white shadow-sm transition-all active:scale-[0.97] disabled:opacity-60 shrink-0"
          style={{ background: "linear-gradient(135deg,#0249E1,#EE3D5A)" }}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowDownToLine className="w-4 h-4" />
          )}
          Request payout
        </button>
      </form>
      <p className="text-[11px] text-zinc-400">
        A ₦{FEE} processing charge applies. Payouts go to your linked bank account.
      </p>

      {withdrawals.length > 0 && (
        <div className="pt-3 border-t border-[#80B0EC] dark:border-white/10">
          <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400 mb-2">
            Recent payouts
          </p>
          <div className="space-y-1.5">
            {withdrawals.slice(0, 5).map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between text-sm"
              >
                <span className="text-zinc-700 dark:text-zinc-200 font-semibold tabular-nums">
                  ₦{Number(w.amount).toLocaleString()}
                </span>
                <span className="text-zinc-400 text-xs">
                  {new Date(w.requested_at).toLocaleDateString("en-NG")}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    w.status === "pending"
                      ? "bg-amber-100 text-amber-700"
                      : w.status === "approved"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {w.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
