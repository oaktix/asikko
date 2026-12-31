import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminSupabase } from "@/lib/supabase/admin";
import { paymentProblem, verifySignature, type BachsEvent } from "@/lib/payments/bachs";
import { fulfilTransaction } from "@/lib/payments/fulfil";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Outcome = { status: "processed" | "ignored" | "needs_review" | "failed"; detail?: string };

/**
 * Bachs webhook. Bachs retries only on 5xx, so our own problems return 500 and
 * anything retrying can't fix returns 200 and is left for an admin to review.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.BACHS_WEBHOOK_SECRET;
  if (!secret) {
    console.error("BACHS_WEBHOOK_SECRET is not set.");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  if (!verifySignature(req.headers.get("x-bachs-signature-v2"), raw, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  let event: BachsEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!event?.id || !event.type || !event.data) return NextResponse.json({ error: "Invalid event" }, { status: 400 });

  const admin = adminSupabase();
  const { data: seen, error: seenError } = await admin
    .from("payment_webhook_events")
    .select("status, attempts")
    .eq("id", event.id)
    .maybeSingle();
  if (seenError) {
    console.error("Webhook log lookup failed:", event.id, seenError.message);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
  if (seen && !["received", "failed"].includes(seen.status)) return NextResponse.json({ success: true, duplicate: true });

  const { error: logError } = await admin.from("payment_webhook_events").upsert({
    id: event.id,
    type: event.type,
    reference: event.data.reference ?? null,
    checkout_id: event.data.checkout_id ?? null,
    status: "received",
    attempts: (seen?.attempts ?? 0) + 1,
    updated_at: new Date().toISOString(),
  });
  if (logError) {
    console.error("Webhook log failed:", event.id, logError.message);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }

  let outcome: Outcome;
  try {
    outcome = await handle(admin, event);
  } catch (err) {
    console.error("Webhook handling failed:", event.id, event.data.reference, err);
    outcome = { status: "failed", detail: (err as Error).message };
  }
  if (outcome.status === "needs_review") console.error("PAYMENT NEEDS REVIEW:", event.data.reference, outcome.detail);
  await admin
    .from("payment_webhook_events")
    .update({ status: outcome.status, detail: outcome.detail?.slice(0, 500) ?? null, updated_at: new Date().toISOString() })
    .eq("id", event.id);
  return outcome.status === "failed"
    ? NextResponse.json({ error: "Try again" }, { status: 500 })
    : NextResponse.json({ success: true });
}

async function handle(admin: SupabaseClient, event: BachsEvent): Promise<Outcome> {
  const reference = event.data.reference;
  switch (event.type) {
    case "collection.succeeded":
      return reference ? fulfil(admin, reference, event.data) : { status: "needs_review", detail: "Payment has no order reference" };
    case "checkout.expired": {
      if (!reference) return { status: "ignored" };
      // Not final: a slow bank transfer can still arrive and is fulfilled above.
      const { error } = await admin.from("transactions").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
      if (error) throw new Error(error.message);
      return { status: "processed" };
    }
    case "collection.failed":
      // The buyer can still try again, so the order stays open.
      return { status: "processed", detail: event.data.reason ?? undefined };
    default:
      return { status: "ignored" };
  }
}

/** Exactly one delivery fulfils a payment. If it dies, a retry resumes it. */
async function fulfil(admin: SupabaseClient, reference: string, data: BachsEvent["data"]): Promise<Outcome> {
  const { data: tx, error } = await admin.from("transactions").select("*").eq("reference", reference).maybeSingle();
  if (error) throw new Error(error.message);
  if (!tx) return { status: "needs_review", detail: "No order matches this payment" };
  const problem = paymentProblem(data, tx);
  if (problem) return { status: "needs_review", detail: problem };

  const { data: claim, error: claimError } = await admin.rpc("claim_transaction_fulfillment", { p_reference: reference });
  if (claimError) throw new Error(claimError.message);
  if (claim === "done") return { status: "processed", detail: "Already fulfilled" };
  if (claim !== "claimed" && claim !== "resumed") throw new Error("Another delivery is still working on this payment");

  // Lets the next delivery resume straight away instead of waiting for the lease.
  const release = () =>
    admin.from("transactions").update({ fulfillment_claimed_at: new Date(0).toISOString() }).eq("id", tx.id);
  try {
    const meta = JSON.parse(tx.payment_channel);
    const unavailable = await stockProblem(admin, tx, meta);
    if (unavailable) {
      await release();
      return { status: "needs_review", detail: `Paid late, refund needed: ${unavailable}` };
    }
    const res = await fulfilTransaction(admin, tx, data, meta, claim === "resumed");
    const result = (await res.json().catch(() => null)) as { error?: string; inactive?: boolean } | null;
    if (!res.ok) throw new Error(result?.error ?? "Fulfilment failed");
    const isTicketSale = !meta.is_flexpay && !meta.is_group_payment && !meta.is_sponsorship && !meta.is_site_purchase;
    const { error: doneError } = await admin
      .from("transactions")
      .update({
        fulfilled_at: new Date().toISOString(),
        // Holds the checkout details until now, because a resumed run needs them.
        ...(isTicketSale ? { payment_channel: "Bachs" } : {}),
      })
      .eq("id", tx.id);
    if (doneError) throw new Error(doneError.message);
    if (result?.inactive) return { status: "needs_review", detail: "Refund needed: this FlexPay plan is no longer active" };
    return { status: "processed" };
  } catch (err) {
    await release();
    throw err;
  }
}

/**
 * A payment can arrive after its hold ran out. Take the seats again before
 * issuing anything, so a late payment never oversells the event.
 */
async function stockProblem(
  admin: SupabaseClient,
  tx: { reference: string; status: string; event_id: string | null; departure_id: string | null },
  meta: { is_group_payment?: boolean; is_site_purchase?: boolean; plan_id?: string | null; ticket_type_name?: string; quantity?: number },
): Promise<string | null> {
  const holdsStock = !meta.is_group_payment && !meta.is_site_purchase && !meta.plan_id;
  // Status is 'success' once issuing has begun; those seats are already counted.
  if (!holdsStock || tx.status === "success" || !tx.event_id) return null;
  const { data, error } = await admin.rpc("reserve_ticket_inventory", {
    p_event_id: tx.event_id,
    p_ticket_type_name: meta.ticket_type_name,
    p_quantity: Number(meta.quantity) || 1,
    p_reference: tx.reference,
    p_ttl_minutes: 15,
    p_departure_id: tx.departure_id ?? null,
  });
  if (error) throw new Error(error.message);
  return data?.success ? null : (data?.error ?? "Tickets are unavailable");
}
