"use client";

import { useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import FlexPayDashboard, { type PlanView } from "@/components/dashboard/FlexPayDashboard";
import OfflineDataBadge from "@/components/mobile/OfflineDataBadge";
import { useOfflineData } from "@/components/mobile/hooks/useOfflineData";
import type { PaymentPlan, PaymentPlanInstallment } from "@/lib/flexpay/types";

/** Cache record stored under `flexpay:${userId}`. */
interface FlexPayRecord extends Record<string, unknown> {
  id: string;
  views: PlanView[];
}

/** Inlined copy of engine.getPlanProgress (avoids bundling the server-only
 *  engine module, which imports the service-role admin client). */
function progressOf(total: number, paid: number) {
  const t = Number(total) || 0;
  const p = Number(paid) || 0;
  const remaining = Math.max(0, Math.round((t - p) * 100) / 100);
  const percent = t > 0 ? Math.min(100, Math.round((p / t) * 100)) : 0;
  return { percent, remaining, paid: Math.round(p * 100) / 100, total: Math.round(t * 100) / 100 };
}

function buildViews(
  plans: PaymentPlan[],
  installments: PaymentPlanInstallment[]
): PlanView[] {
  const now = Date.now();
  return plans.map((p) => {
    const prog = progressOf(p.total_amount, p.amount_paid);
    const deadlinePassed = new Date(p.deadline).getTime() <= now;
    let effectiveStatus = p.status;
    if ((p.status === "reserved" || p.status === "active_installment") && deadlinePassed) {
      effectiveStatus = "cancelled_incomplete";
    }
    return {
      id: p.id,
      status: effectiveStatus,
      rawStatus: p.status,
      eventTitle: String(p.metadata?.event_title ?? "Your event"),
      eventSlug: String(p.metadata?.event_slug ?? ""),
      eventBanner: (p.metadata?.event_banner as string) ?? null,
      ticketTypeName: String(p.metadata?.ticket_type_name ?? "Ticket"),
      quantity: Number(p.metadata?.quantity ?? 1),
      total: prog.total,
      paid: prog.paid,
      remaining: prog.remaining,
      percent: prog.percent,
      deadline: p.deadline,
      completedAt: p.completed_at,
      installments: installments
        .filter((i) => i.plan_id === p.id)
        .map((i) => ({
          amount: Number(i.amount),
          paidAt: i.paid_at,
          reference: i.reference,
          settlementStatus: i.settlement_status,
        })),
    };
  });
}

export default function OfflineFlexPayHydrator({
  userId,
  initialViews,
  justCompleted,
  buyer,
}: {
  userId: string;
  initialViews: PlanView[];
  justCompleted: boolean;
  buyer: { email: string; fullName: string | null; phone: string | null };
}) {
  const supabase = useMemo(() => createClient(), []);
  const cacheKey = `flexpay:${userId}`;

  const { data, fromCache, stale } = useOfflineData<FlexPayRecord>(
    "flexpay",
    cacheKey,
    async () => {
      const { data: plansData } = await supabase
        .from("payment_plans")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      const plans = (plansData as PaymentPlan[]) ?? [];
      const planIds = plans.map((p) => p.id);

      let installments: PaymentPlanInstallment[] = [];
      if (planIds.length > 0) {
        const { data: instData } = await supabase
          .from("payment_plan_installments")
          .select("*")
          .in("plan_id", planIds)
          .order("paid_at", { ascending: true });
        installments = (instData as PaymentPlanInstallment[]) ?? [];
      }

      return { id: cacheKey, views: buildViews(plans, installments) };
    }
  );

  const views = (data ?? { views: initialViews }).views;

  return (
    <div className="space-y-4">
      <OfflineDataBadge fromCache={fromCache} stale={stale} />
      {/* Payment attempts inside FlexPayDashboard require connectivity; when
          offline the gateway call simply fails and surfaces an error toast.
          The plans themselves remain fully browsable from cache. */}
      <FlexPayDashboard plans={views} justCompleted={justCompleted} buyer={buyer} />
    </div>
  );
}
