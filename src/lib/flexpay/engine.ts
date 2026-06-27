/**
 * Asikko FlexPay — reusable payment-plan engine.
 *
 * This module is deliberately PRODUCT-AGNOSTIC: it only knows about plans,
 * installments and money (totals, proportional fee splits, escrow holds).
 * Anything ticket-specific lives in `ticket-adapter.ts`, keyed off
 * `plan.subject_type === 'event_ticket'`. The same engine can later back
 * vendor bookings, venue reservations, sponsorships, merch, subscriptions, etc.
 *
 * All writes here use the service-role client (RLS-bypassing) because they run
 * from trusted server contexts only (webhook, cron, server actions).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminSupabase } from "@/lib/supabase/admin";
import { MIN_FIRST_PAYMENT_PCT } from "./constants";
import type { PaymentPlan, PlanProgress } from "./types";

type Client = SupabaseClient;

const PLANS = "payment_plans";
const INSTALLMENTS = "payment_plan_installments";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function db(client?: Client): Client {
  return client ?? (adminSupabase() as unknown as Client);
}

// ---------------------------------------------------------------------------
// Progress / read helpers
// ---------------------------------------------------------------------------
export function getPlanProgress(plan: Pick<PaymentPlan, "total_amount" | "amount_paid" | "status">): PlanProgress {
  const total = Number(plan.total_amount) || 0;
  const paid = Number(plan.amount_paid) || 0;
  const remaining = round2(Math.max(0, total - paid));
  const percent = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  return {
    percent,
    remaining,
    paid: round2(paid),
    total: round2(total),
    isComplete: paid + 0.001 >= total,
  };
}

export async function getPlan(planId: string, client?: Client): Promise<PaymentPlan | null> {
  const { data } = await db(client).from(PLANS).select("*").eq("id", planId).maybeSingle();
  return (data as PaymentPlan) ?? null;
}

// ---------------------------------------------------------------------------
// Validation — used by the initialize route before charging.
// ---------------------------------------------------------------------------
export interface AmountValidation {
  ok: boolean;
  error?: string;
}

/**
 * Validate a proposed payment amount against plan rules.
 * `isFirst` = there is no plan yet (this is the reservation payment).
 */
export function validatePaymentAmount(opts: {
  amount: number;
  total: number;
  alreadyPaid: number;
  isFirst: boolean;
}): AmountValidation {
  const { amount, total, alreadyPaid, isFirst } = opts;
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Enter a valid payment amount." };
  }
  const remaining = round2(total - alreadyPaid);
  if (amount - remaining > 0.05) {
    return { ok: false, error: `That's more than your remaining balance of ₦${remaining.toLocaleString()}.` };
  }
  if (isFirst) {
    const min = round2(total * MIN_FIRST_PAYMENT_PCT);
    if (amount + 0.05 < min) {
      return { ok: false, error: `Your first payment must be at least ₦${min.toLocaleString()} (30%).` };
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Create a plan (called on the FIRST successful payment so we never reserve
// inventory for abandoned checkouts).
// ---------------------------------------------------------------------------
export interface CreatePlanInput {
  userId: string;
  beneficiaryId: string | null;
  subjectType?: string;
  subjectId: string;
  currency?: string;
  totalAmount: number;
  platformFeeTotal: number;
  deadline: string; // ISO
  termsAccepted: boolean;
  metadata: Record<string, unknown>;
  /** The gateway reference of the first payment. Uniquely keys the plan so concurrent
   *  webhook redeliveries can't create duplicate plans (DB unique index on origin_reference). */
  originReference: string;
}

export async function createPaymentPlan(input: CreatePlanInput, client?: Client): Promise<PaymentPlan> {
  const supabase = db(client);
  const total = round2(input.totalAmount);
  const platformFeeTotal = round2(input.platformFeeTotal);
  const organizerNetTotal = round2(total - platformFeeTotal);
  const minFirst = round2(total * MIN_FIRST_PAYMENT_PCT);

  const { data, error } = await supabase
    .from(PLANS)
    .insert({
      user_id: input.userId,
      beneficiary_id: input.beneficiaryId,
      subject_type: input.subjectType ?? "event_ticket",
      subject_id: input.subjectId,
      currency: input.currency ?? "NGN",
      total_amount: total,
      platform_fee_total: platformFeeTotal,
      organizer_net_total: organizerNetTotal,
      amount_paid: 0,
      min_first_payment: minFirst,
      status: "reserved",
      deadline: input.deadline,
      terms_accepted_at: input.termsAccepted ? new Date().toISOString() : null,
      origin_reference: input.originReference,
      metadata: input.metadata,
    })
    .select("*")
    .single();

  if (error) {
    // Unique-violation on origin_reference → a concurrent webrequest already created
    // this plan. Re-fetch and return it so the caller stays idempotent.
    if (error.code === "23505") {
      const { data: existing } = await supabase
        .from(PLANS)
        .select("*")
        .eq("origin_reference", input.originReference)
        .maybeSingle();
      if (existing) return existing as PaymentPlan;
    }
    throw new Error(`createPaymentPlan failed: ${error.message}`);
  }
  return data as PaymentPlan;
}

// ---------------------------------------------------------------------------
// Record an installment (idempotent on `reference`).
// Computes the proportional fee split, holds the organizer's share in escrow,
// updates the plan's running total + status, and links the gateway transaction.
// ---------------------------------------------------------------------------
export interface RecordInstallmentInput {
  planId: string;
  amount: number;
  reference: string;
  transactionId?: string | null;
  gatewayResponse?: Record<string, unknown>;
}

export interface RecordInstallmentResult {
  plan: PaymentPlan;
  justCompleted: boolean;
  duplicate: boolean;
  /** True when this was the plan's first installment (prior amount_paid was 0). */
  wasFirst: boolean;
}

export async function recordInstallment(
  input: RecordInstallmentInput,
  client?: Client,
): Promise<RecordInstallmentResult> {
  const supabase = db(client);

  const plan = await getPlan(input.planId, supabase);
  if (!plan) throw new Error(`recordInstallment: plan ${input.planId} not found`);

  // Idempotency: if an installment with this reference already exists, no-op.
  const { data: existing } = await supabase
    .from(INSTALLMENTS)
    .select("id")
    .eq("reference", input.reference)
    .maybeSingle();
  if (existing) {
    return { plan, justCompleted: false, duplicate: true, wasFirst: false };
  }

  const amount = round2(input.amount);
  const total = round2(Number(plan.total_amount));
  const priorPaid = round2(Number(plan.amount_paid));
  const wasFirst = priorPaid <= 0.001;
  const newPaid = round2(priorPaid + amount);
  const willComplete = newPaid + 0.001 >= total;

  // Proportional fee split. On the final installment, reconcile against the
  // plan totals so the sum of all portions exactly equals the plan figures.
  let platformPortion: number;
  if (willComplete) {
    const { data: priorRows } = await supabase
      .from(INSTALLMENTS)
      .select("platform_fee_portion")
      .eq("plan_id", plan.id);
    const priorFee = round2(
      (priorRows ?? []).reduce((s, r) => s + Number(r.platform_fee_portion || 0), 0),
    );
    platformPortion = round2(Number(plan.platform_fee_total) - priorFee);
  } else {
    const ratio = total > 0 ? Number(plan.platform_fee_total) / total : 0;
    platformPortion = round2(amount * ratio);
  }
  if (platformPortion < 0) platformPortion = 0;
  if (platformPortion > amount) platformPortion = amount;
  const organizerPortion = round2(amount - platformPortion);

  const { error: insErr } = await supabase.from(INSTALLMENTS).insert({
    plan_id: plan.id,
    amount,
    platform_fee_portion: platformPortion,
    organizer_portion: organizerPortion,
    transaction_id: input.transactionId ?? null,
    reference: input.reference,
    gateway_response: input.gatewayResponse ?? {},
    settlement_status: "held",
    paid_at: new Date().toISOString(),
  });
  if (insErr) throw new Error(`recordInstallment insert failed: ${insErr.message}`);

  // Advance plan status. 'fully_paid' is a transient state before the ticket
  // adapter issues the ticket and flips it to 'ticket_issued'.
  const nextStatus = willComplete
    ? "fully_paid"
    : priorPaid > 0
    ? "active_installment"
    : "reserved";

  const { data: updated, error: updErr } = await supabase
    .from(PLANS)
    .update({
      amount_paid: newPaid,
      status: nextStatus,
      completed_at: willComplete ? new Date().toISOString() : plan.completed_at,
    })
    .eq("id", plan.id)
    .select("*")
    .single();
  if (updErr) throw new Error(`recordInstallment plan update failed: ${updErr.message}`);

  return { plan: updated as PaymentPlan, justCompleted: willComplete, duplicate: false, wasFirst };
}

// ---------------------------------------------------------------------------
// Release escrowed funds to the organizer wallet.
// Flips held installments + their linked transactions to 'released'. Returns the
// total released so the caller can notify the organizer.
// ---------------------------------------------------------------------------
export interface ReleaseResult {
  beneficiaryId: string | null;
  releasedAmount: number;
  plan: PaymentPlan;
}

export async function releasePlanFunds(planId: string, client?: Client): Promise<ReleaseResult> {
  const supabase = db(client);
  const plan = await getPlan(planId, supabase);
  if (!plan) throw new Error(`releasePlanFunds: plan ${planId} not found`);

  const { data: held } = await supabase
    .from(INSTALLMENTS)
    .select("id, organizer_portion, transaction_id")
    .eq("plan_id", planId)
    .eq("settlement_status", "held");

  const rows = held ?? [];
  if (rows.length === 0) {
    return { beneficiaryId: plan.beneficiary_id, releasedAmount: 0, plan };
  }

  const now = new Date().toISOString();
  const releasedAmount = round2(rows.reduce((s, r) => s + Number(r.organizer_portion || 0), 0));

  await supabase
    .from(INSTALLMENTS)
    .update({ settlement_status: "released", released_at: now })
    .eq("plan_id", planId)
    .eq("settlement_status", "held");

  const txIds = rows.map((r) => r.transaction_id).filter(Boolean) as string[];
  if (txIds.length > 0) {
    await supabase.from("transactions").update({ settlement_status: "released" }).in("id", txIds);
  }

  return { beneficiaryId: plan.beneficiary_id, releasedAmount, plan };
}

// ---------------------------------------------------------------------------
// Expire an incomplete plan at its deadline: cancel it, forfeit the buyer's
// money, and release the held funds to the organizer (the event occurred).
// ---------------------------------------------------------------------------
export interface ExpireResult {
  plan: PaymentPlan;
  releasedAmount: number;
  beneficiaryId: string | null;
  alreadyTerminal: boolean;
}

export async function expirePlan(planId: string, client?: Client): Promise<ExpireResult> {
  const supabase = db(client);
  const plan = await getPlan(planId, supabase);
  if (!plan) throw new Error(`expirePlan: plan ${planId} not found`);

  // Only in-progress plans can expire. Completed / already-cancelled are no-ops.
  if (!["reserved", "active_installment"].includes(plan.status)) {
    return { plan, releasedAmount: 0, beneficiaryId: plan.beneficiary_id, alreadyTerminal: true };
  }

  const release = await releasePlanFunds(planId, supabase);

  const { data: updated } = await supabase
    .from(PLANS)
    .update({ status: "cancelled_incomplete", cancelled_at: new Date().toISOString() })
    .eq("id", planId)
    .select("*")
    .single();

  return {
    plan: (updated as PaymentPlan) ?? plan,
    releasedAmount: release.releasedAmount,
    beneficiaryId: plan.beneficiary_id,
    alreadyTerminal: false,
  };
}

/** Mark a plan as ticket_issued (called by the ticket adapter after QR issuance). */
export async function markTicketIssued(planId: string, client?: Client): Promise<void> {
  await db(client)
    .from(PLANS)
    .update({ status: "ticket_issued", completed_at: new Date().toISOString() })
    .eq("id", planId);
}
