import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CreditCard, Wallet, Clock, CheckCircle2, XCircle, TrendingUp, Layers, Gauge, RotateCcw } from "lucide-react";
import { getPlanProgress } from "@/lib/flexpay/engine";
import type { PaymentPlan, PaymentPlanInstallment } from "@/lib/flexpay/types";
import { PLAN_STATUS_LABEL, type PlanStatus } from "@/lib/flexpay/constants";
import { getTierFlexpayConfig, allocationRemaining } from "@/lib/flexpay/allocation";

/** Minimal tier shape read from events.ticket_types JSONB. */
interface TicketTypeRow {
  name?: string;
  capacity?: number | null;
  price?: number | string | null;
  flexpay_enabled?: boolean | null;
  flexpay_allocation?: number | null;
}
interface EventRow {
  id: string;
  allow_flexpay?: boolean | null;
  ticket_types?: TicketTypeRow[] | null;
}

/** Statuses that consume FlexPay allocation (matches the flexpay_allocation_used RPC). */
const USED_STATUSES: PlanStatus[] = ["active_installment", "fully_paid", "ticket_issued"];
const COMPLETED_PLAN_STATUSES: PlanStatus[] = ["fully_paid", "ticket_issued"];
const CANCELLED_PLAN_STATUSES: PlanStatus[] = ["cancelled_incomplete", "refunded"];

interface AllocationRow {
  eventId: string;
  eventTitle: string;
  ticketTypeName: string;
  totalCapacity: number | null; // tier.capacity; null = unlimited
  allocation: number | null; // flexpay_allocation; null = unlimited
  flexpayEnabled: boolean;
  used: number; // active_installment + fully_paid + ticket_issued tickets
  active: number; // active_installment tickets
  completed: number; // fully_paid + ticket_issued tickets
  cancelled: number; // cancelled_incomplete + refunded tickets (restored)
}

export const dynamic = "force-dynamic";

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default async function OrganizerFlexPay() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: plansData } = await supabase
    .from("payment_plans")
    .select("*")
    .eq("beneficiary_id", user.id)
    .order("created_at", { ascending: false });

  const plans = (plansData as PaymentPlan[]) ?? [];
  const planIds = plans.map((p) => p.id);

  let installments: PaymentPlanInstallment[] = [];
  if (planIds.length > 0) {
    const { data } = await supabase
      .from("payment_plan_installments")
      .select("plan_id, organizer_portion, settlement_status")
      .in("plan_id", planIds);
    installments = (data as PaymentPlanInstallment[]) ?? [];
  }

  const inProgress = plans.filter((p) => ["reserved", "active_installment", "fully_paid"].includes(p.status));
  const issued = plans.filter((p) => p.status === "ticket_issued");
  const cancelled = plans.filter((p) => p.status === "cancelled_incomplete");
  const refunded = plans.filter((p) => p.status === "refunded");

  const outstanding = inProgress.reduce((s, p) => s + getPlanProgress(p).remaining, 0);
  // Expected remaining ORGANIZER revenue (remaining × organizer share of the total).
  const expectedRemaining = inProgress.reduce((s, p) => {
    const remaining = getPlanProgress(p).remaining;
    const ratio = Number(p.total_amount) > 0 ? Number(p.organizer_net_total) / Number(p.total_amount) : 0;
    return s + remaining * ratio;
  }, 0);

  const released = installments
    .filter((i) => i.settlement_status === "released")
    .reduce((s, i) => s + Number(i.organizer_portion || 0), 0);
  const held = installments
    .filter((i) => i.settlement_status === "held")
    .reduce((s, i) => s + Number(i.organizer_portion || 0), 0);

  // ── Per-ticket-type allocation breakdown ──────────────────────────────────
  // Fetch the organizer's events referenced by these plans to read ticket_types.
  const eventIds = [...new Set(plans.map((p) => p.subject_id).filter(Boolean))];
  const eventById = new Map<string, EventRow>();
  if (eventIds.length > 0) {
    const { data: eventsData } = await supabase
      .from("events")
      .select("id, allow_flexpay, ticket_types")
      .in("id", eventIds);
    for (const ev of (eventsData as EventRow[]) ?? []) eventById.set(ev.id, ev);
  }

  const planQty = (p: PaymentPlan) => Number(p.metadata?.quantity ?? 1) || 1;

  // Group plans by (event, ticket type) and accumulate ticket counts per status set.
  const allocAcc = new Map<string, AllocationRow>();
  for (const p of plans) {
    const tierName = String(p.metadata?.ticket_type_name ?? "").trim();
    if (!p.subject_id || !tierName) continue;
    const key = `${p.subject_id}::${tierName}`;
    let row = allocAcc.get(key);
    if (!row) {
      const ev = eventById.get(p.subject_id);
      const tier = (ev?.ticket_types ?? []).find((t) => String(t.name ?? "").trim() === tierName);
      const cfg = tier ? getTierFlexpayConfig(tier, ev ?? {}) : { enabled: false, allocation: null };
      row = {
        eventId: p.subject_id,
        eventTitle: String(p.metadata?.event_title ?? "—"),
        ticketTypeName: tierName,
        totalCapacity: tier && typeof tier.capacity === "number" ? tier.capacity : null,
        allocation: cfg.allocation,
        flexpayEnabled: cfg.enabled,
        used: 0,
        active: 0,
        completed: 0,
        cancelled: 0,
      };
      allocAcc.set(key, row);
    }
    const qty = planQty(p);
    if (USED_STATUSES.includes(p.status)) row.used += qty;
    if (p.status === "active_installment") row.active += qty;
    if (COMPLETED_PLAN_STATUSES.includes(p.status)) row.completed += qty;
    if (CANCELLED_PLAN_STATUSES.includes(p.status)) row.cancelled += qty;
  }
  const allocationRows = [...allocAcc.values()].sort(
    (a, b) => a.eventTitle.localeCompare(b.eventTitle) || a.ticketTypeName.localeCompare(b.ticketTypeName),
  );

  // Top-line inventory metrics.
  const totalAllocation = allocationRows.reduce((s, r) => s + (r.allocation ?? 0), 0); // sum of capped tiers only
  const unlimitedTiers = allocationRows.filter((r) => r.allocation == null).length;
  const cappedUsed = allocationRows.filter((r) => r.allocation != null).reduce((s, r) => s + r.used, 0);
  const activeAllocation = allocationRows.reduce((s, r) => s + r.used, 0); // tickets currently consuming allocation
  const restoredAllocation = allocationRows.reduce((s, r) => s + r.cancelled, 0);
  const allocationRemainingTotal = allocationRows
    .filter((r) => r.allocation != null)
    .reduce((s, r) => s + Math.max(0, (r.allocation as number) - r.used), 0);
  const utilizationRate = totalAllocation > 0 ? Math.round((cappedUsed / totalAllocation) * 100) : 0;

  const total = plans.length || 1;
  const statusCounts: { status: PlanStatus; count: number; color: string }[] = [
    { status: "reserved", count: plans.filter((p) => p.status === "reserved").length, color: "bg-amber-400" },
    { status: "active_installment", count: plans.filter((p) => p.status === "active_installment").length, color: "bg-orange-400" },
    { status: "ticket_issued", count: issued.length, color: "bg-emerald-500" },
    { status: "cancelled_incomplete", count: cancelled.length, color: "bg-zinc-400" },
    { status: "refunded", count: refunded.length, color: "bg-blue-400" },
  ];
  const completionRate = plans.length > 0 ? Math.round((issued.length / plans.length) * 100) : 0;

  const stat = (label: string, value: string, icon: React.ReactNode, sub: string) => (
    <div className="glass-card p-5 bg-white border border-[#E0DAD0] shadow-sm">
      <p className="text-sm text-zinc-500 mb-1">{label}</p>
      <p className="text-2xl font-bold font-heading text-zinc-900">{value}</p>
      <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">{icon} {sub}</div>
    </div>
  );

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
          <CreditCard className="w-8 h-8 text-orange-500" /> FlexPay Analytics
        </h1>
        <p className="text-zinc-500">How your buyers are reserving and paying with Asikko FlexPay.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {stat("Tickets under FlexPay", String(plans.length), <CreditCard className="w-4 h-4 text-orange-500" />, "Total plans created")}
        {stat("Fully paid", String(issued.length), <CheckCircle2 className="w-4 h-4 text-emerald-500" />, "Tickets issued")}
        {stat("Outstanding balances", NGN(outstanding), <Clock className="w-4 h-4 text-amber-500" />, `${inProgress.length} active plan(s)`)}
        {stat("Revenue received", NGN(released), <Wallet className="w-4 h-4 text-green-600" />, "Released to your wallet")}
        {stat("Pending (held)", NGN(held), <Clock className="w-4 h-4 text-orange-500" />, "Releases when paid or event starts")}
        {stat("Expected remaining", NGN(expectedRemaining), <TrendingUp className="w-4 h-4 text-indigo-500" />, "Your share of unpaid balances")}
      </div>

      {/* Completion trend */}
      <div className="glass-card p-6 bg-white border border-[#E0DAD0] shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold font-heading text-lg">Plan status breakdown</h2>
          <span className="text-sm font-bold text-emerald-600">{completionRate}% completion rate</span>
        </div>
        <div className="space-y-3">
          {statusCounts.map((s) => (
            <div key={s.status} className="flex items-center gap-3">
              <span className="w-40 shrink-0 text-xs font-semibold text-zinc-600">{PLAN_STATUS_LABEL[s.status]}</span>
              <div className="flex-1 bg-zinc-100 rounded-full h-3 overflow-hidden">
                <div className={`h-3 rounded-full ${s.color}`} style={{ width: `${(s.count / total) * 100}%` }} />
              </div>
              <span className="w-8 text-right text-xs font-bold text-zinc-700">{s.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Inventory metrics */}
      <div>
        <h2 className="font-bold font-heading text-lg flex items-center gap-2 mb-4">
          <Layers className="w-5 h-5 text-orange-500" /> FlexPay inventory allocation
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {stat(
            "Total FlexPay allocation",
            totalAllocation.toLocaleString(),
            <Layers className="w-4 h-4 text-orange-500" />,
            unlimitedTiers > 0 ? `+ ${unlimitedTiers} unlimited tier(s)` : "Across capped tiers",
          )}
          {stat(
            "Utilization rate",
            `${utilizationRate}%`,
            <Gauge className="w-4 h-4 text-indigo-500" />,
            "Used of capped allocation",
          )}
          {stat(
            "Active allocation",
            activeAllocation.toLocaleString(),
            <CreditCard className="w-4 h-4 text-orange-500" />,
            "Tickets currently in use",
          )}
          {stat(
            "Restored allocation",
            restoredAllocation.toLocaleString(),
            <RotateCcw className="w-4 h-4 text-blue-500" />,
            "Freed by cancelled/refunded",
          )}
          {stat(
            "Allocation remaining",
            allocationRemainingTotal.toLocaleString(),
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
            "Still available on capped tiers",
          )}
        </div>
      </div>

      {/* Per-ticket-type allocation table */}
      {allocationRows.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-bold font-heading text-lg flex items-center gap-2">
            <Layers className="w-5 h-5 text-orange-500" /> Allocation by ticket type
          </h2>
          <div className="glass-card overflow-hidden bg-white border border-[#E0DAD0]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E0DAD0] bg-zinc-50/50">
                    <th className="p-4 font-bold text-zinc-600">Event</th>
                    <th className="p-4 font-bold text-zinc-600">Ticket type</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Total tickets</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Allocation</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Used</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Remaining</th>
                    <th className="p-4 font-bold text-zinc-600">Utilization</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Active</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Completed</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Cancelled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0DAD0]">
                  {allocationRows.map((r) => {
                    const remaining = allocationRemaining(r.allocation, r.used);
                    const pct =
                      r.allocation && r.allocation > 0
                        ? Math.min(100, Math.round((r.used / r.allocation) * 100))
                        : null;
                    return (
                      <tr key={`${r.eventId}::${r.ticketTypeName}`} className="hover:bg-zinc-50/50 align-middle">
                        <td className="p-4 font-medium text-zinc-800">{r.eventTitle}</td>
                        <td className="p-4 text-zinc-700">{r.ticketTypeName}</td>
                        <td className="p-4 text-right text-zinc-700">
                          {r.totalCapacity == null ? "Unlimited" : r.totalCapacity.toLocaleString()}
                        </td>
                        <td className="p-4 text-right text-zinc-700">
                          {r.allocation == null ? "Unlimited" : r.allocation.toLocaleString()}
                        </td>
                        <td className="p-4 text-right font-semibold text-zinc-800">{r.used.toLocaleString()}</td>
                        <td className="p-4 text-right text-zinc-700">
                          {remaining == null ? "—" : Math.max(0, remaining).toLocaleString()}
                        </td>
                        <td className="p-4 min-w-[140px]">
                          {pct == null ? (
                            <span className="text-xs text-zinc-400">Unlimited</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 bg-zinc-100 rounded-full h-2.5 overflow-hidden">
                                <div
                                  className="h-2.5 rounded-full"
                                  style={{ width: `${pct}%`, backgroundColor: "#FF3D1F" }}
                                />
                              </div>
                              <span className="w-9 text-right text-xs font-bold text-zinc-600">{pct}%</span>
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-right text-zinc-700">{r.active.toLocaleString()}</td>
                        <td className="p-4 text-right text-emerald-600 font-semibold">{r.completed.toLocaleString()}</td>
                        <td className="p-4 text-right text-zinc-500">{r.cancelled.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Recent plans */}
      <div className="space-y-3">
        <h2 className="font-bold font-heading text-lg flex items-center gap-2"><XCircle className="w-5 h-5 text-orange-500" /> All FlexPay plans</h2>
        {plans.length === 0 ? (
          <div className="glass-card p-12 text-center bg-white border border-[#E0DAD0]">
            <p className="font-bold text-zinc-700">No FlexPay activity yet</p>
            <p className="text-zinc-500 text-sm mt-1">Plans appear here once buyers reserve your events with FlexPay.</p>
          </div>
        ) : (
          <div className="glass-card overflow-hidden bg-white border border-[#E0DAD0]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E0DAD0] bg-zinc-50/50">
                    <th className="p-4 font-bold text-zinc-600">Event</th>
                    <th className="p-4 font-bold text-zinc-600">Status</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Paid</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Total</th>
                    <th className="p-4 font-bold text-zinc-600 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0DAD0]">
                  {plans.map((p) => {
                    const pr = getPlanProgress(p);
                    return (
                      <tr key={p.id} className="hover:bg-zinc-50/50">
                        <td className="p-4 font-medium text-zinc-800">{String(p.metadata?.event_title ?? "—")}</td>
                        <td className="p-4 text-zinc-600">{PLAN_STATUS_LABEL[p.status]}</td>
                        <td className="p-4 text-right text-zinc-700">{NGN(pr.paid)}</td>
                        <td className="p-4 text-right text-zinc-700">{NGN(pr.total)}</td>
                        <td className="p-4 text-right font-bold text-orange-600">{NGN(pr.remaining)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
