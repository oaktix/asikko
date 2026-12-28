/** Admin: approve or reject a FlexPay refund request. */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { computeRefundBreakdown } from "@/lib/flexpay/refund";
import { sendFlexPayRefundApprovedEmail } from "@/lib/email";
import { cancelConversionByTransaction, commissionCancelledEmail } from "@/lib/referrals";
import { dispatchNotification } from "@/lib/notifications";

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

    const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());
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

    // Approve. The non-refundable reservation deposit (first installment) stays with the
    // organizer; only the installments after it are refundable, less processing fees.
    const { data: plan } = await svc.from("payment_plans").select("*").eq("id", reqRow.plan_id).maybeSingle();
    const { data: insts } = await svc
      .from("payment_plan_installments")
      .select("id, amount, transaction_id, paid_at")
      .eq("plan_id", reqRow.plan_id)
      .order("paid_at", { ascending: true });
    const installments = insts ?? [];

    const deposit = Number(reqRow.reservation_deposit ?? installments[0]?.amount ?? 0);
    const breakdown = computeRefundBreakdown(Number(reqRow.amount_requested), deposit);
    const approvedAmount =
      amount !== undefined && amount !== null ? Math.round(Number(amount) * 100) / 100 : breakdown.refundable;

    await svc
      .from("flexpay_refund_requests")
      .update({
        status: "approved",
        amount_approved: approvedAmount,
        refund_reference: reference ?? null,
        admin_notes: notes ?? null,
        processed_by: adminUser.id,
        processed_at: now,
      })
      .eq("id", request_id);

    await svc.from("payment_plans").update({ status: "refunded" }).eq("id", reqRow.plan_id);

    // Settle money: the first installment (reservation deposit) is RELEASED to the
    // organizer (non-refundable); every later installment is flipped to 'refunded' so it
    // drops out of the organizer's held balance and is returned to the buyer.
    const depositTxId = installments[0]?.transaction_id;
    const laterTxIds = installments.slice(1).map((i) => i.transaction_id).filter(Boolean) as string[];
    if (depositTxId) {
      await svc.from("transactions").update({ settlement_status: "released" }).eq("id", depositTxId);
      await svc
        .from("payment_plan_installments")
        .update({ settlement_status: "released", released_at: now })
        .eq("id", installments[0].id);
    }
    if (laterTxIds.length > 0) {
      await svc.from("transactions").update({ status: "refunded" }).in("id", laterTxIds);
    }

    // Amplify — a refunded FlexPay plan reverses the sale, so cancel any affiliate
    // commission attributed to this plan's transactions and notify the affiliate.
    // The conversion (recorded only on full completion) is attributed against the
    // plan's first installment transaction; cancel across all of them defensively.
    // Best-effort + idempotent — never breaks the refund.
    try {
      const allTxIds = installments.map((i) => i.transaction_id).filter(Boolean) as string[];
      for (const txId of allTxIds) {
        // Look up the conversion BEFORE cancelling so we can email the affiliate.
        const { data: conv } = await svc
          .from("referral_conversions")
          .select("id, affiliate_id, commission, status")
          .eq("transaction_id", txId)
          .maybeSingle();

        await cancelConversionByTransaction(txId);

        if (conv?.affiliate_id && conv.status !== "cancelled") {
          try {
            let affiliateName = "there";
            const { data: affProf } = await svc
              .from("profiles")
              .select("full_name")
              .eq("id", conv.affiliate_id)
              .maybeSingle();
            if (affProf?.full_name) affiliateName = affProf.full_name;
            const eventTitle = String(plan?.metadata?.event_title ?? "an event");
            const amount = Number(conv.commission) || 0;
            await dispatchNotification({
              userId: conv.affiliate_id,
              type: "affiliate_commission_cancelled",
              payload: {
                subject: "A commission was adjusted",
                title: "A commission was adjusted",
                body: `A ticket sale you earned on for ${eventTitle} was reversed, so the related commission of ₦${amount.toLocaleString()} was removed.`,
                html: commissionCancelledEmail({ affiliateName, eventTitle, amount }),
              },
            });
          } catch (emailErr) {
            console.error("Amplify commission-cancelled email failed (non-fatal):", emailErr);
          }
        }
      }
    } catch (amplifyErr) {
      console.error("Amplify refund cancellation failed (non-fatal):", amplifyErr);
    }

    // Email the customer a transparent breakdown.
    try {
      let buyerEmail = "";
      let buyerName: string | undefined;
      if (plan?.user_id) {
        const { data: prof } = await svc.from("profiles").select("full_name").eq("id", plan.user_id).maybeSingle();
        buyerName = prof?.full_name ?? undefined;
        const { data: authUser } = await svc.auth.admin.getUserById(plan.user_id);
        buyerEmail = authUser?.user?.email ?? "";
      }
      if (buyerEmail) {
        await sendFlexPayRefundApprovedEmail({
          to: buyerEmail,
          recipientName: buyerName,
          eventTitle: String(plan?.metadata?.event_title ?? "your event"),
          totalPaid: breakdown.totalPaid,
          deposit: breakdown.deposit,
          processingFee: breakdown.processingFee,
          refundAmount: approvedAmount,
          refundReference: reference ?? null,
        });
      }
    } catch (err) {
      console.error("Refund approved email failed:", err);
    }

    return NextResponse.json({ success: true, amount_approved: approvedAmount });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
