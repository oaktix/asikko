/** Admin: export all FlexPay plans as CSV. */
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import type { PaymentPlan } from "@/lib/flexpay/types";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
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

  const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data } = await svc.from("payment_plans").select("*").order("created_at", { ascending: false });
  const plans = (data as PaymentPlan[]) ?? [];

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
