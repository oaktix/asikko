import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getPlanProgress } from "@/lib/flexpay/engine";
import { MIN_PAYMENT, chargeFor } from "@/lib/fees";

/**
 * FlexPay rider landing — public (no login required).
 *
 * GET  /api/flexpay/rider/[token]  → plan preview for the rider
 * POST /api/flexpay/rider/[token]  { amount?, rider_name, rider_email }
 *   → { reference, amount } to open the checkout. The webhook
 *     records the installment against the plan AND stamps the installment with
 *     the rider's name/email so the holder can see who contributed.
 */

async function loadPlan(token: string) {
  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );
  const { data: plan } = await admin
    .from("payment_plans")
    .select("id, user_id, subject_type, subject_id, total_amount, amount_paid, status, deadline, rider_enabled, rider_token, metadata, created_at")
    .eq("rider_token", token)
    .maybeSingle();
  return { admin, plan };
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const { admin, plan } = await loadPlan(token);

  if (!plan) return NextResponse.json({ error: "Invalid rider link" }, { status: 404 });
  if (!plan.rider_enabled || !plan.rider_token) {
    return NextResponse.json({ error: "This rider link has been disabled" }, { status: 410 });
  }
  if (!["reserved", "active_installment"].includes(plan.status)) {
    return NextResponse.json({ error: "This plan is no longer accepting payments" }, { status: 410 });
  }

  const progress = getPlanProgress(plan);

  // Holder display name (privacy: expose first name only).
  let holderName: string | null = null;
  const { data: holderProfile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", plan.user_id)
    .maybeSingle();
  if (holderProfile?.full_name) {
    holderName = String(holderProfile.full_name).trim().split(" ")[0] ?? null;
  }

  return NextResponse.json({
    holderName,
    eventTitle: String(plan.metadata?.event_title ?? "an event"),
    eventBanner: (plan.metadata?.event_banner as string) ?? null,
    paid: progress.paid,
    total: progress.total,
    remaining: progress.remaining,
    percent: progress.percent,
    deadline: plan.deadline,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  let body: { amount?: number; rider_name?: string; rider_email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const riderName = body.rider_name?.trim();
  const riderEmail = body.rider_email?.trim().toLowerCase();
  if (!riderName || !riderEmail) {
    return NextResponse.json({ error: "Rider name and email are required" }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(riderEmail)) {
    return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  }

  const { admin, plan } = await loadPlan(token);
  if (!plan) return NextResponse.json({ error: "Invalid rider link" }, { status: 404 });
  if (!plan.rider_enabled || !plan.rider_token) {
    return NextResponse.json({ error: "This rider link has been disabled" }, { status: 410 });
  }
  if (!["reserved", "active_installment"].includes(plan.status)) {
    return NextResponse.json({ error: "This plan is no longer accepting payments" }, { status: 410 });
  }

  const progress = getPlanProgress(plan);
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Enter a valid amount" }, { status: 400 });
  }
  if (amount - progress.remaining > 0.05) {
    return NextResponse.json(
      { error: `That's more than the remaining balance of ₦${progress.remaining.toLocaleString()}` },
      { status: 400 },
    );
  }

  const charged = chargeFor(amount);
  if (charged < MIN_PAYMENT) {
    return NextResponse.json({ error: `The smallest payment we can take is ₦${MIN_PAYMENT}.` }, { status: 400 });
  }

  const reference = `RDR-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  // Rider payments run through the SAME FlexPay branch in the webhook; we key
  // the plan by plan_id and stamp who paid via is_rider/rider_name/rider_email.
  const metadata = {
    is_flexpay: true,
    plan_id: plan.id,
    user_id: plan.user_id, // owner's id — the plan's progress updates regardless of payer
    email: String(plan.metadata?.buyer_email ?? ""),
    ticket_type_name: String(plan.metadata?.ticket_type_name ?? "General"),
    quantity: Number(plan.metadata?.quantity ?? 1),
    flexpay: {
      plan_id: plan.id,
      deadline: plan.deadline,
      terms_accepted: true,
    },
    is_rider: true,
    rider_name: riderName,
    rider_email: riderEmail,
  };

  const { error: txErr } = await admin
    .from("transactions")
    .insert({
      reference,
      buyer_id: plan.user_id,
      event_id: plan.subject_id,
      amount: charged,
      processing_fee: Math.round((charged - amount) * 100) / 100,
      provider: "bachs",
      platform_fee: 0,
      vendor_net: amount,
      status: "pending",
      payment_channel: JSON.stringify(metadata),
    });
  if (txErr) {
    console.error("Rider transaction error:", txErr);
    return NextResponse.json({ error: "Could not initialize payment" }, { status: 500 });
  }

  return NextResponse.json({ success: true, reference, amount: charged });
}