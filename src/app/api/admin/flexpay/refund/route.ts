/** Admin: approve or reject a FlexPay refund request. */
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role; // authoritative server-side role only (never client-settable metadata)
  return role === "admin" || role === "super_admin" ? user : null;
}

export async function POST(req: Request) {
  try {
    const adminUser = await requireAdmin();
    if (!adminUser) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

    const { request_id, action, notes, reference, amount } = await req.json();
    if (!request_id || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    const { data: reqRow } = await svc.from("flexpay_refund_requests").select("*").eq("id", request_id).maybeSingle();
    if (!reqRow) return NextResponse.json({ error: "Refund request not found" }, { status: 404 });
    if (reqRow.status !== "pending") {
      return NextResponse.json({ error: "This request has already been processed." }, { status: 400 });
    }

    const now = new Date().toISOString();

    if (action === "reject") {
      await svc
        .from("flexpay_refund_requests")
        .update({ status: "rejected", admin_notes: notes ?? null, processed_by: adminUser.id, processed_at: now })
        .eq("id", request_id);
      return NextResponse.json({ success: true });
    }

    // Approve: record amount + reference, mark plan refunded.
    const defaultApproved = Number(reqRow.amount_requested) - Number(reqRow.processing_fee);
    const approvedAmount = amount !== undefined && amount !== null ? Number(amount) : defaultApproved;

    await svc
      .from("flexpay_refund_requests")
      .update({
        status: "approved",
        amount_approved: Math.round(approvedAmount * 100) / 100,
        refund_reference: reference ?? null,
        admin_notes: notes ?? null,
        processed_by: adminUser.id,
        processed_at: now,
      })
      .eq("id", request_id);

    await svc.from("payment_plans").update({ status: "refunded" }).eq("id", reqRow.plan_id);

    // Return the escrowed installments to the buyer. Only not-fully-paid plans are
    // refundable, so their payments are still HELD (never released to the organizer).
    // Flip those transactions to 'refunded' so they drop out of both the organizer's
    // held balance and their earnings (both filter status='success').
    await svc
      .from("transactions")
      .update({ status: "refunded" })
      .eq("payment_plan_id", reqRow.plan_id)
      .eq("status", "success");

    return NextResponse.json({ success: true, amount_approved: Math.round(approvedAmount * 100) / 100 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
