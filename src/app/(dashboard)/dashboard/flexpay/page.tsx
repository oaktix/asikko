import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CreditCard } from "lucide-react";
import { getPlanProgress } from "@/lib/flexpay/engine";
import type { PaymentPlan, PaymentPlanInstallment } from "@/lib/flexpay/types";
import { type PlanView } from "@/components/dashboard/FlexPayDashboard";
import OfflineFlexPayHydrator from "@/components/dashboard/flexpay/OfflineFlexPayHydrator";

export const dynamic = "force-dynamic";

export default async function FlexPayDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/dashboard/flexpay");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("id", user.id)
    .maybeSingle();

  const { data: plansData } = await supabase
    .from("payment_plans")
    .select("*")
    .eq("user_id", user.id)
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

  const now = new Date().getTime();
  const views: PlanView[] = plans.map((p) => {
    const progress = getPlanProgress(p);
    const deadlinePassed = new Date(p.deadline).getTime() <= now;
    // Lazy expiry for display: an in-progress plan past its deadline reads as cancelled.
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
      total: progress.total,
      paid: progress.paid,
      remaining: progress.remaining,
      percent: progress.percent,
      deadline: p.deadline,
      completedAt: p.completed_at,
      riderEnabled: Boolean((p as { rider_enabled?: boolean }).rider_enabled),
      installments: installments
        .filter((i) => i.plan_id === p.id)
        .map((i) => ({
          amount: Number(i.amount),
          paidAt: i.paid_at,
          reference: i.reference,
          settlementStatus: i.settlement_status,
          paidByName: i.paid_by_name,
          paidByEmail: i.paid_by_email,
        })),
    };
  });

  // Celebrate if a plan completed very recently (and we just returned from a payment).
  const justCompleted =
    sp.paid === "1" &&
    views.some(
      (v) =>
        v.status === "ticket_issued" &&
        v.completedAt &&
        now - new Date(v.completedAt).getTime() < 15 * 60 * 1000,
    );

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
          <CreditCard className="w-8 h-8 text-orange-500" /> Asikko FlexPay
        </h1>
        <p className="text-zinc-500">Reserve Now. Pay Your Way. Track your reservations and finish paying at your pace.</p>
      </div>

      {/* Thin client layer: hydrates last-synced plans from IndexedDB and
          revalidates. Plans are browsable offline; payment attempts inside the
          dashboard require connectivity. */}
      <OfflineFlexPayHydrator
        userId={user.id}
        initialViews={views}
        justCompleted={justCompleted}
        buyer={{
          email: user.email ?? "",
          fullName: profile?.full_name ?? null,
          phone: profile?.phone ?? null,
        }}
      />
    </div>
  );
}
