"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Rocket, Percent, Banknote, Pause, Play } from "lucide-react";

/**
 * Asikko Amplify — per-event campaign enable / commission config (client).
 *
 * Mirrors the referral_campaigns row for one event. Posts to
 * /api/organizer/amplify/campaign which upserts keyed by the event id.
 */
export default function CampaignConfigForm({
  eventId,
  initialEnabled,
  initialType,
  initialValue,
  initialTerms,
  compact,
}: {
  eventId: string;
  initialEnabled: boolean;
  initialType: "percentage" | "fixed";
  initialValue: number;
  initialTerms?: string | null;
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(!compact || !initialEnabled);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [type, setType] = useState<"percentage" | "fixed">(initialType);
  const [value, setValue] = useState<string>(String(initialValue || ""));
  const [terms, setTerms] = useState(initialTerms || "");
  const [loading, setLoading] = useState(false);

  const save = async (override?: { enabled?: boolean }) => {
    const nextEnabled = override?.enabled ?? enabled;
    const num = Number(value);
    if (nextEnabled) {
      if (!Number.isFinite(num) || num < 0) {
        toast.error("Enter a valid commission value.");
        return;
      }
      if (type === "percentage" && num > 100) {
        toast.error("Percentage cannot exceed 100%.");
        return;
      }
    }
    setLoading(true);
    try {
      const res = await fetch("/api/organizer/amplify/campaign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          enabled: nextEnabled,
          commissionType: type,
          commissionValue: num || 0,
          terms: terms.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not save the campaign.");
        setLoading(false);
        return;
      }
      setEnabled(nextEnabled);
      toast.success(
        nextEnabled ? "Amplify is live for this event." : "Campaign paused.",
      );
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 text-sm outline-none focus:border-[#0249E1] focus:ring-1 focus:ring-[#0249E1] transition-all";

  return (
    <div className="space-y-3">
      {compact && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-[#80B0EC] dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#0249E1]/40 hover:text-[#0249E1] transition-colors"
          >
            <Rocket className="w-3.5 h-3.5" />
            {enabled ? "Configure" : "Enable Amplify"}
          </button>
          {enabled && (
            <button
              onClick={() => save({ enabled: false })}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-amber-300/60 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors disabled:opacity-60"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="space-y-3 rounded-xl border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 p-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              Commission type
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType("percentage")}
                className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg text-sm font-bold border transition-colors ${
                  type === "percentage"
                    ? "border-[#0249E1] bg-[#0249E1]/10 text-[#0249E1]"
                    : "border-[#80B0EC] dark:border-white/10 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                <Percent className="w-4 h-4" /> Percentage
              </button>
              <button
                type="button"
                onClick={() => setType("fixed")}
                className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-lg text-sm font-bold border transition-colors ${
                  type === "fixed"
                    ? "border-[#0249E1] bg-[#0249E1]/10 text-[#0249E1]"
                    : "border-[#80B0EC] dark:border-white/10 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                <Banknote className="w-4 h-4" /> Fixed / ticket
              </button>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              {type === "percentage" ? "Commission (%)" : "Commission per ticket (₦)"}
            </label>
            <input
              type="number"
              min={0}
              max={type === "percentage" ? 100 : undefined}
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === "percentage" ? "e.g. 10" : "e.g. 1000"}
              className={`mt-1.5 ${inputCls}`}
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              Terms (optional)
            </label>
            <textarea
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              rows={2}
              placeholder="Any rules for affiliates (optional)"
              className={`mt-1.5 ${inputCls} resize-none`}
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => save({ enabled: true })}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl text-sm font-bold text-white shadow-sm transition-all active:scale-[0.97] disabled:opacity-60"
              style={{ background: "linear-gradient(135deg,#0249E1,#EE3D5A)" }}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Play className="w-4 h-4" /> {enabled ? "Save" : "Enable Amplify"}
                </>
              )}
            </button>
            {enabled && (
              <button
                onClick={() => save({ enabled: false })}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold border border-[#80B0EC] dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-amber-300 hover:text-amber-600 transition-colors disabled:opacity-60"
              >
                <Pause className="w-4 h-4" /> Pause
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
