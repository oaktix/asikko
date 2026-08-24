import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ShieldAlert, CreditCard } from "lucide-react";
import { getPlanProgress } from "@/lib/flexpay/engine";
import type { PaymentPlan, FlexPayRefundRequest } from "@/lib/flexpay/types";
import { getTierFlexpayConfig } from "@/lib/flexpay/allocation";
import AdminFlexPayConsole, {
  type AdminPlanRow,
  type AdminRefundRow,
  type AdminAllocationRow,
} from "@/components/admin/AdminFlexPayConsole";
import { adminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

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

const USED_STATUSES = ["active_installment", "fully_paid", "ticket_issued"];
const COMPLETED_PLAN_STATUSES = ["fully_paid", "ticket_issued"];
const CANCELLED_PLAN_STATUSES = ["cancelled_incomplete", "refunded"];

export default async function AdminFlexPayPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role; // authoritative server-side role only (never client-settable metadata)
  if (role !== "admin" && role !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center">
        <ShieldAlert className="w-16 h-16 text-[#FF3D1F] mb-4" />
        <h1 className="text-2xl font-bold font-heading">Unauthorized Access</h1>
        <p className="text-zinc-500 max-w-md mt-2 text-sm">FlexPay management is reserved for administrators.</p>
      </div>
    );
  }

  const svc = adminSupabase();

  const { data: plansData } = await svc
    .from("payment_plans")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  const allPlans = (plansData as PaymentPlan[]) ?? [];

  // Buyer emails for display + search.
  // profiles has no email column — resolve from auth.users via service role.
  const userIds = [...new Set(allPlans.map((p) => p.user_id))];
  const emailById = new Map<string, string>();
  const nameById = new Map<string, string>();
  if (userIds.length > 0) {
    for (const uid of userIds) {
      const { data: authUser } = await svc.auth.admin.getUserById(uid);
      if (authUser?.user?.email) emailById.set(uid, authUser.user.email);
      const fullName = authUser?.user?.user_metadata?.full_name;
      if (fullName) nameById.set(uid, String(fullName));
    }
  }

  const query = (q ?? "").trim().toLowerCase();
  const matched = allPlans.filter((p) => {
    if (!query) return true;
    const hay = [
      p.id,
      String(p.metadata?.event_title ?? ""),
      String(p.metadata?.ticket_type_name ?? ""),
      emailById.get(p.user_id) ?? "",
      nameById.get(p.user_id) ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(query);
  });

  const planRows: AdminPlanRow[] = matched.slice(0, 200).map((p) => {
    const pr = getPlanProgress(p);
    return {
      id: p.id,
      status: p.status,
      eventTitle: String(p.metadata?.event_title ?? "—"),
      buyer: emailById.get(p.user_id) || nameById.get(p.user_id) || p.user_id.slice(0, 8),
      paid: pr.paid,
      total: pr.total,
      remaining: pr.remaining,
      deadline: p.deadline,
    };
  });

  // ── Allocation overview: aggregate ALL plans by (event, ticket type) ───────
  // Uses a dedicated, UNLIMITED query (only the needed columns) so allocation
  // totals stay accurate on high-volume events. The 500-row cap above is only
  // for the recent-plans table + search, and would otherwise undercount here.
  const { data: allocPlansData } = await svc
    .from("payment_plans")
    .select("status, subject_id, metadata");
  const allocPlans = (allocPlansData as PaymentPlan[]) ?? [];

  const eventIds = [...new Set(allocPlans.map((p) => p.subject_id).filter(Boolean))];
  const eventById = new Map<string, EventRow>();
  if (eventIds.length > 0) {
    const { data: eventsData } = await svc
      .from("events")
      .select("id, allow_flexpay, ticket_types")
      .in("id", eventIds);
    for (const ev of (eventsData as EventRow[]) ?? []) eventById.set(ev.id, ev);
  }

  const planQty = (p: PaymentPlan) => Number(p.metadata?.quantity ?? 1) || 1;
  const allocAcc = new Map<string, AdminAllocationRow>();
  for (const p of allocPlans) {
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
        allocation: cfg.allocation,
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
  const allocationRows: AdminAllocationRow[] = [...allocAcc.values()].sort(
    (a, b) => a.eventTitle.localeCompare(b.eventTitle) || a.ticketTypeName.localeCompare(b.ticketTypeName),
  );

  // Refund requests (with plan + user context).
  const { data: refundData } = await svc
    .from("flexpay_refund_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  const refunds = (refundData as FlexPayRefundRequest[]) ?? [];
  const refundPlanIds = [...new Set(refunds.map((r) => r.plan_id))];
  const planTitleById = new Map<string, string>();
  if (refundPlanIds.length > 0) {
    const { data: rPlans } = await svc.from("payment_plans").select("id, metadata").in("id", refundPlanIds);
    for (const rp of rPlans ?? []) planTitleById.set(rp.id, String((rp.metadata as { event_title?: string })?.event_title ?? "—"));
  }
  const refundUserIds = [...new Set(refunds.map((r) => r.user_id))];
  if (refundUserIds.length > 0) {
    for (const uid of refundUserIds) {
      if (!emailById.has(uid)) {
        const { data: authUser } = await svc.auth.admin.getUserById(uid);
        if (authUser?.user?.email) emailById.set(uid, authUser.user.email);
      }
    }
  }
  const refundRows: AdminRefundRow[] = refunds.map((r) => ({
    id: r.id,
    eventTitle: planTitleById.get(r.plan_id) ?? "—",
    buyer: emailById.get(r.user_id) || r.user_id.slice(0, 8),
    status: r.status,
    amountRequested: Number(r.amount_requested),
    reservationDeposit: r.reservation_deposit != null ? Number(r.reservation_deposit) : null,
    processingFee: Number(r.processing_fee),
    amountApproved: r.amount_approved != null ? Number(r.amount_approved) : null,
    bankName: r.bank_name,
    accountNumber: r.account_number,
    accountName: r.account_name,
    refundReference: r.refund_reference,
    adminNotes: r.admin_notes,
    createdAt: r.created_at,
  }));

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
          <CreditCard className="w-8 h-8 text-[#FF3D1F]" /> FlexPay Management
        </h1>
        <p className="text-zinc-500">Search plans, manage balances, process refunds, and export reports.</p>
      </div>
      <AdminFlexPayConsole
        plans={planRows}
        refunds={refundRows}
        allocationRows={allocationRows}
        query={q ?? ""}
        totalPlans={allPlans.length}
        shown={planRows.length}
      />
    </div>
  );
}
