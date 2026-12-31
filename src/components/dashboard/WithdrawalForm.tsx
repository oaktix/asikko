"use client";

import { useState } from "react";
import { Banknote, Loader2, Info } from "lucide-react";
import { useRouter } from "next/navigation";

interface WithdrawalFormProps {
  profile: any;
  availableBalance: number;
}

export default function WithdrawalForm({ profile, availableBalance }: WithdrawalFormProps) {
  const router = useRouter();
  const [amount, setAmount] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const parsedAmount = Number(amount) || 0;
  const withdrawalFee = parsedAmount > 0 ? 50 : 0;
  const totalDebit = parsedAmount > 0 ? parsedAmount + 50 : 0;

  const isBankLinked = !!profile?.vendor_details?.payout_account_number;
  const hasInsufficientFunds = availableBalance < 50;
  const exceedsBalance = totalDebit > availableBalance;

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    if (parsedAmount <= 0) {
      setError("Please enter a valid amount to withdraw.");
      setLoading(false);
      return;
    }

    if (exceedsBalance) {
      setError(`Insufficient available balance. You need at least ₦${totalDebit.toLocaleString()} (including the ₦50 fee) but only have ₦${availableBalance.toLocaleString()} available.`);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/organizer/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: parsedAmount }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to process withdrawal request.");
      }

      setSuccess("Request received. The money reaches your bank within 24 hours.");
      setAmount("");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card p-6 bg-white border border-[#E0DAD0] shadow-sm space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-bamboo-50 flex items-center justify-center text-bamboo-600 border border-bamboo-100">
          <Banknote className="w-6 h-6" />
        </div>
        <div>
          <p className="font-bold text-sm">Request Withdrawal</p>
          <p className="text-xs text-zinc-500">Withdraw your funds to your linked bank account</p>
        </div>
      </div>

      {success && (
        <div className="p-3 rounded-lg bg-bamboo-50 border border-bamboo-200 text-bamboo-700 text-xs font-semibold">
          {success}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-flame-50 border border-flame-200 text-flame-600 text-xs font-semibold">
          {error}
        </div>
      )}

      {!isBankLinked ? (
        <div className="p-4 rounded-xl bg-gold-50 border border-gold-200 text-gold-800 text-xs space-y-2">
          <p className="font-bold flex items-center gap-1.5">
            <Info className="w-4 h-4 text-gold-600" /> Bank Account Required
          </p>
          <p>Please configure your <strong>Payout Bank Method</strong> first in the settlement section before requesting a withdrawal.</p>
        </div>
      ) : hasInsufficientFunds ? (
        <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-600 text-xs space-y-1">
          <p className="font-bold flex items-center gap-1.5 text-zinc-700">
            <Info className="w-4 h-4 text-zinc-500" /> Nothing to withdraw yet
          </p>
          <p>Ticket money unlocks when your event ends, or when your trip departs. You can request it then.</p>
        </div>
      ) : (
        <form onSubmit={handleRequestWithdrawal} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="withdrawAmount" className="text-xs font-bold text-zinc-600">Amount (₦)</label>
            <input
              id="withdrawAmount"
              type="text"
              pattern="^[0-9]*$"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
              placeholder="e.g. 5000"
              disabled={loading}
              className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm outline-none font-medium transition-all focus:border-flame-500 focus:ring-1 focus:ring-flame-500"
            />
          </div>

          {parsedAmount > 0 && (
            <div className="bg-zinc-50 border border-[#E0DAD0] rounded-xl p-3.5 space-y-2 text-xs text-zinc-600 font-medium">
              <div className="flex justify-between">
                <span>Requested Amount</span>
                <span className="font-semibold text-zinc-800">₦{parsedAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Processing Fee</span>
                <span className="font-semibold text-zinc-800">₦{withdrawalFee.toLocaleString()}</span>
              </div>
              <div className="border-t border-dashed border-[#E0DAD0] pt-2 flex justify-between font-bold text-zinc-800">
                <span>Total Debit</span>
                <span className={exceedsBalance ? "text-flame-600" : "text-bamboo-600"}>
                  ₦{totalDebit.toLocaleString()}
                </span>
              </div>
              <div className="text-[10px] text-zinc-400 italic pt-1 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-zinc-400" />
                Reaches your bank within 24 hours of your request.
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || parsedAmount <= 0 || exceedsBalance}
            className="w-full py-2.5 rounded-xl bg-flame-500 hover:bg-flame-600 disabled:bg-zinc-100 disabled:text-zinc-400 disabled:cursor-not-allowed text-white font-bold text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-flame-500/10"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              "Confirm & Request"
            )}
          </button>
        </form>
      )}
    </div>
  );
}
