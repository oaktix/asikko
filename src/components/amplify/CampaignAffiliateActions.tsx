"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, UserMinus, TrendingUp } from "lucide-react";

/**
 * Asikko Amplify — organizer actions on a single affiliate row (client).
 *
 * Remove Affiliate (campaign_affiliates.status='removed') and Increase
 * Commission (CAMPAIGN-LEVEL — see /api/organizer/amplify/affiliate). Both POST
 * to that route.
 */
export default function CampaignAffiliateActions({
  campaignAffiliateId,
  campaignId,
  commissionType,
  commissionValue,
  removed,
}: {
  campaignAffiliateId: string;
  campaignId: string;
  commissionType: "percentage" | "fixed";
  commissionValue: number;
  removed: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<"remove" | "increase" | null>(null);
  const [showIncrease, setShowIncrease] = useState(false);
  const [newValue, setNewValue] = useState(String(commissionValue || ""));

  const remove = async () => {
    if (!confirm("Remove this affiliate from the campaign? They'll stop earning new commission.")) {
      return;
    }
    setLoading("remove");
    try {
      const res = await fetch("/api/organizer/amplify/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignAffiliateId, action: "remove" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not remove affiliate.");
        setLoading(null);
        return;
      }
      toast.success("Affiliate removed.");
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
      setLoading(null);
    }
  };

  const increase = async () => {
    const num = Number(newValue);
    if (!Number.isFinite(num) || num < 0) {
      toast.error("Enter a valid commission.");
      return;
    }
    setLoading("increase");
    try {
      const res = await fetch("/api/organizer/amplify/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId,
          action: "increase_commission",
          commissionType,
          commissionValue: num,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not update commission.");
        setLoading(null);
        return;
      }
      toast.success("Commission raised for the whole campaign.");
      setShowIncrease(false);
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
      setLoading(null);
    }
  };

  if (removed) {
    return (
      <span className="text-[11px] font-bold text-rose-500 uppercase tracking-wide">
        Removed
      </span>
    );
  }

  const btn =
    "inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold border border-[#80B0EC] dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-[#0249E1]/40 hover:text-[#0249E1] transition-colors disabled:opacity-60";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        <button onClick={() => setShowIncrease((s) => !s)} className={btn}>
          <TrendingUp className="w-3.5 h-3.5" /> Raise rate
        </button>
        <button
          onClick={remove}
          disabled={loading === "remove"}
          className={`${btn} hover:!border-rose-300 hover:!text-rose-500`}
        >
          {loading === "remove" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <UserMinus className="w-3.5 h-3.5" />
          )}
          Remove
        </button>
      </div>
      {showIncrease && (
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            step="0.01"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            className="w-20 px-2 py-1 rounded-lg border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 text-xs outline-none focus:border-[#0249E1]"
          />
          <span className="text-[11px] text-zinc-400">
            {commissionType === "percentage" ? "%" : "₦/ticket"}
          </span>
          <button
            onClick={increase}
            disabled={loading === "increase"}
            className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold text-white disabled:opacity-60"
            style={{ background: "linear-gradient(135deg,#0249E1,#EE3D5A)" }}
          >
            {loading === "increase" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              "Apply"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
