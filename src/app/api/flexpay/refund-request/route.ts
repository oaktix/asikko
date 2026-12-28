/**
 * Buyer-initiated FlexPay refund request.
 * Rules (FlexPay Terms):
 *  - Only plans that are NOT yet fully paid qualify (status 'reserved' or
 *    'active_installment'). Their installments are still held in escrow, so they
 *    can be returned to the buyer.
 *  - Fully paid plans ('ticket_issued') are already settled to the organizer and
 *    cannot be refunded through FlexPay.
 *  - Must be submitted at least 48h before the event starts.
 * Creates a 'pending' request; an admin processes it manually.
 */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { REFUND_MIN_HOURS_BEFORE } from "@/lib/flexpay/constants";
import { computeRefundBreakdown } from "@/lib/flexpay/refund";

export async function POST(req: Request) {
  try {
    const { plan_id, bank_name, account_number, account_name } = await req.json();
    if (!plan_id) return NextResponse.json({ error: "Missing plan_id" }, { status: 400 });

    // Refunds are paid out manually by bank transfer — collect the payout destination.
    const bankName = String(bank_name ?? "").trim();
    const accountNumber = String(account_number ?? "").trim();
    const accountName = String(account_name ?? "").trim();
    if (!bankName || !accountNumber || !accountName) {
      return NextResponse.json(
        { error: "Please provide your bank name, account number, and account holder name." },
        { status: 400 },
      );
    }
    if (!/^\d{6,20}$/.test(accountNumber)) {
      return NextResponse.json({ error: "Enter a valid bank account number (digits only)." }, { status: 400 });
    }

    const userClient = await createServerClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());

    const { data: plan } = await admin.from("payment_plans").select("*").eq("id", plan_id).maybeSingle();
    if (!plan || plan.user_id !== user.id) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }
    if (plan.status !== "reserved" && plan.status !== "active_installment") {
      return NextResponse.json(
        {
          error:
            "Refunds apply only to FlexPay plans that aren't fully paid yet. Fully paid tickets are settled to the organizer and can't be refunded through FlexPay.",
        },
        { status: 400 },
      );
    }
    const hoursUntil = (new Date(plan.deadline).getTime() - Date.now()) / 3_600_000;
    if (hoursUntil < REFUND_MIN_HOURS_BEFORE) {
      return NextResponse.json(
        { error: `Refunds must be requested at least ${REFUND_MIN_HOURS_BEFORE} hours before the event.` },
        { status: 400 },
      );
    }

    // Avoid duplicate open requests.
    const { data: existing } = await admin
      .from("flexpay_refund_requests")
      .select("id")
      .eq("plan_id", plan_id)
      .eq("status", "pending")
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ error: "You already have a pending refund request for this plan." }, { status: 400 });
    }

    const paid = Number(plan.amount_paid);

    // The first installment is the non-refundable reservation deposit.
    const { data: insts } = await admin
      .from("payment_plan_installments")
      .select("amount, paid_at")
      .eq("plan_id", plan_id)
      .order("paid_at", { ascending: true });
    const deposit = Number(insts?.[0]?.amount ?? plan.min_first_payment ?? 0);
    const breakdown = computeRefundBreakdown(paid, deposit);

    if (breakdown.refundable <= 0) {
      return NextResponse.json(
        {
          error:
            "Your reservation deposit is non-refundable, and you have no installments beyond it to refund yet.",
        },
        { status: 400 },
      );
    }

    const { error } = await admin.from("flexpay_refund_requests").insert({
      plan_id,
      user_id: user.id,
      status: "pending",
      amount_requested: paid,
      reservation_deposit: breakdown.deposit,
      processing_fee: breakdown.processingFee,
      bank_name: bankName,
      account_number: accountNumber,
      account_name: accountName,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
