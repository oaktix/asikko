import Link from "next/link";
import { Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPlanProgress } from "@/lib/flexpay/engine";
import type { PaymentPlan } from "@/lib/flexpay/types";
import Progress from "@/components/ui/Progress";

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function daysLeft(deadline: string): string {
  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return "starting now";
  const d = Math.floor(ms / 86_400_000);
  if (d >= 1) return `${d} day${d === 1 ? "" : "s"} remaining`;
  const h = Math.floor(ms / 3_600_000);
  return `${Math.max(1, h)} hour${h === 1 ? "" : "s"} remaining`;
}

/**
 * Persistent attendee widget — renders only when the user has an active (in-progress)
 * FlexPay plan. Encourages completion. Returns null otherwise.
 */
export default async function FlexPayWidget({ userId }: { userId: string }) {
  const supabase = await createClient();
  const now = new Date().getTime();

  const { data } = await supabase
    .from("payment_plans")
    .select("*")
    .eq("user_id", userId)
    .in("status", ["reserved", "active_installment", "fully_paid"])
    .order("deadline", { ascending: true });

  const plans = ((data as PaymentPlan[]) ?? []).filter(
    (p) => new Date(p.deadline).getTime() > now, // hide ones already past deadline (cron will cancel)
  );
  if (plans.length === 0) return null;

  const plan = plans[0]; // soonest deadline
  const progress = getPlanProgress(plan);

  return (
    <div className="glass-card p-6 bg-gradient-to-br from-orange-500/15 to-transparent border border-orange-300/40 relative overflow-hidden">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">🎟️</span>
          <h2 className="font-bold font-heading text-lg">FlexPay Progress</h2>
        </div>
        {plans.length > 1 && (
          <span className="text-[11px] font-bold text-orange-700 bg-orange-100 px-2 py-0.5 rounded-full">
            +{plans.length - 1} more
          </span>
        )}
      </div>

      <p className="font-bold text-zinc-900">{String(plan.metadata?.event_title ?? "Your event")}</p>
      <p className="text-sm text-zinc-500 mb-3">{progress.percent}% Complete</p>

      <Progress value={progress.percent} />

      <div className="flex items-center justify-between mt-3 text-sm">
        <span className="font-bold text-orange-600">Only {NGN(progress.remaining)} left.</span>
        <span className="text-zinc-500">{daysLeft(plan.deadline)}</span>
      </div>

      <Link
        href="/dashboard/flexpay"
        className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-[#FF3D1F] text-white font-bold hover:opacity-95 transition"
      >
        <Ticket className="w-4 h-4" /> Continue Payment
      </Link>
    </div>
  );
}
