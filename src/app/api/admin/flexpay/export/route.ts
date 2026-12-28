/** Admin: export FlexPay plans (default) or per-ticket-type allocation (?view=allocation) as CSV. */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import type { PaymentPlan } from "@/lib/flexpay/types";
import { getTierFlexpayConfig } from "@/lib/flexpay/allocation";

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

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role; // authoritative server-side role only (never client-settable metadata)
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());
  const { data } = await svc.from("payment_plans").select("*").order("created_at", { ascending: false });
  const plans = (data as PaymentPlan[]) ?? [];

  const view = req.nextUrl.searchParams.get("view");

  // ── Allocation view: aggregate by (event, ticket type) ────────────────────
  if (view === "allocation") {
    const eventIds = [...new Set(plans.map((p) => p.subject_id).filter(Boolean))];
    const eventById = new Map<string, EventRow>();
    if (eventIds.length > 0) {
      const { data: eventsData } = await svc
        .from("events")
        .select("id, allow_flexpay, ticket_types")
        .in("id", eventIds);
      for (const ev of (eventsData as EventRow[]) ?? []) eventById.set(ev.id, ev);
    }

    const planQty = (p: PaymentPlan) => Number(p.metadata?.quantity ?? 1) || 1;
    type AllocRow = {
      eventTitle: string;
      ticketTypeName: string;
      allocation: number | null;
      used: number;
      active: number;
      completed: number;
      cancelled: number;
    };
    const acc = new Map<string, AllocRow>();
    for (const p of plans) {
      const tierName = String(p.metadata?.ticket_type_name ?? "").trim();
      if (!p.subject_id || !tierName) continue;
      const key = `${p.subject_id}::${tierName}`;
      let row = acc.get(key);
      if (!row) {
        const ev = eventById.get(p.subject_id);
        const tier = (ev?.ticket_types ?? []).find((t) => String(t.name ?? "").trim() === tierName);
        const cfg = tier ? getTierFlexpayConfig(tier, ev ?? {}) : { enabled: false, allocation: null };
        row = {
          eventTitle: String(p.metadata?.event_title ?? "—"),
          ticketTypeName: tierName,
          allocation: cfg.allocation,
          used: 0,
          active: 0,
          completed: 0,
          cancelled: 0,
        };
        acc.set(key, row);
      }
      const qty = planQty(p);
      if (USED_STATUSES.includes(p.status)) row.used += qty;
      if (p.status === "active_installment") row.active += qty;
      if (COMPLETED_PLAN_STATUSES.includes(p.status)) row.completed += qty;
      if (CANCELLED_PLAN_STATUSES.includes(p.status)) row.cancelled += qty;
    }
    const allocRows = [...acc.values()].sort(
      (a, b) => a.eventTitle.localeCompare(b.eventTitle) || a.ticketTypeName.localeCompare(b.ticketTypeName),
    );

    const allocHeader = ["event", "ticket_type", "allocation", "used", "active", "completed", "cancelled"];
    const allocBody = allocRows.map((r) =>
      [
        r.eventTitle,
        r.ticketTypeName,
        r.allocation == null ? "unlimited" : r.allocation,
        r.used,
        r.active,
        r.completed,
        r.cancelled,
      ]
        .map(csvCell)
        .join(","),
    );
    const allocCsv = [allocHeader.join(","), ...allocBody].join("\n");
    return new NextResponse(allocCsv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="flexpay-allocation.csv"`,
      },
    });
  }

  const header = [
    "plan_id",
    "status",
    "event_title",
    "ticket_type",
    "quantity",
    "total_amount",
    "amount_paid",
    "remaining",
    "platform_fee_total",
    "organizer_net_total",
    "deadline",
    "created_at",
  ];
  const rows = plans.map((p) =>
    [
      p.id,
      p.status,
      p.metadata?.event_title ?? "",
      p.metadata?.ticket_type_name ?? "",
      p.metadata?.quantity ?? "",
      p.total_amount,
      p.amount_paid,
      Math.max(0, Number(p.total_amount) - Number(p.amount_paid)).toFixed(2),
      p.platform_fee_total,
      p.organizer_net_total,
      p.deadline,
      p.created_at,
    ]
      .map(csvCell)
      .join(","),
  );

  const csv = [header.join(","), ...rows].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="flexpay-plans.csv"`,
    },
  });
}
