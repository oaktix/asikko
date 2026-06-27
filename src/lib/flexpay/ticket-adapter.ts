/**
 * Asikko FlexPay — event-ticket adapter.
 *
 * This is the ONLY FlexPay module that knows a plan can represent an event
 * ticket. It runs when a plan with `subject_type === 'event_ticket'` is fully
 * paid: it generates the QR ticket(s), records them, flips the plan to
 * `ticket_issued`, and fires the celebratory email. The core engine stays
 * free of any ticket knowledge.
 */
import QRCode from "qrcode";
import { adminSupabase } from "@/lib/supabase/admin";
import { markTicketIssued, round2 } from "./engine";
import type { PaymentPlan } from "./types";
import { sendFlexPayTicketIssuedEmail } from "@/lib/email";
import { autoFollowOrganizer } from "@/lib/pulse/auto-follow";
import { recordConversionAndNotify } from "@/lib/referrals/notify";

interface IssuedTicket {
  uniqueCode: string;
  qrCodeUrl: string;
}

/**
 * Issue ticket(s) for a fully-paid event-ticket plan. Idempotent-ish: if tickets
 * already exist for this plan (tracked via metadata.issued), it skips.
 */
export async function issueTicketsForPlan(plan: PaymentPlan): Promise<IssuedTicket[]> {
  if (plan.subject_type !== "event_ticket") return [];
  if (plan.status === "ticket_issued") return [];

  const supabase = adminSupabase();
  const eventId = plan.subject_id;
  const ticketTypeName = String(plan.metadata?.ticket_type_name ?? "Ticket");
  const quantity = Math.max(1, Number(plan.metadata?.quantity ?? 1));
  const pricePerTicket = round2(Number(plan.total_amount) / quantity);

  // Guard against double issuance using THIS plan's id (not buyer+event+tier, which
  // would wrongly suppress a FlexPay ticket when the buyer already holds a ticket for
  // the same event/tier from a separate purchase).
  const { count: existingCount } = await supabase
    .from("tickets")
    .select("*", { count: "exact", head: true })
    .eq("payment_plan_id", plan.id);

  const issued: IssuedTicket[] = [];
  const toCreate = Math.max(0, quantity - (existingCount ?? 0));

  for (let i = 0; i < toCreate; i++) {
    const uniqueCode = `OAK-${Math.random().toString(36).substring(2, 10).toUpperCase()}-${Date.now()
      .toString()
      .slice(-4)}`;

    const qrData = JSON.stringify({ code: uniqueCode, event_id: eventId });
    const qrBuffer = await QRCode.toBuffer(qrData, { width: 400 });

    const { error: storageError } = await supabase.storage
      .from("qr-codes")
      .upload(`${uniqueCode}.png`, qrBuffer, { contentType: "image/png" });
    if (storageError) {
      console.error("FlexPay QR storage error:", storageError);
      continue;
    }

    const qrCodeUrl = supabase.storage.from("qr-codes").getPublicUrl(`${uniqueCode}.png`).data.publicUrl;

    await supabase.from("tickets").insert({
      unique_code: uniqueCode,
      qr_code_url: qrCodeUrl,
      event_id: eventId,
      buyer_id: plan.user_id,
      ticket_type: { name: ticketTypeName, price: pricePerTicket },
      price_paid: pricePerTicket,
      status: "active",
      payment_plan_id: plan.id,
    });

    issued.push({ uniqueCode, qrCodeUrl });
  }

  await markTicketIssued(plan.id, supabase as never);
  return issued;
}

/**
 * Called when a plan reaches 100%. Issues the ticket(s) and emails the buyer.
 */
export async function onPlanComplete(plan: PaymentPlan): Promise<void> {
  const supabase = adminSupabase();

  const tickets = await issueTicketsForPlan(plan);

  // Pulse — auto-follow the organizer on the buyer's behalf (opt-out). The plan's
  // subject_id is the event id; resolve its organizer.
  try {
    if (plan.subject_type === "event_ticket" && plan.subject_id) {
      const { data: planEvent } = await supabase
        .from("events")
        .select("organizer_id")
        .eq("id", plan.subject_id)
        .maybeSingle();
      await autoFollowOrganizer(supabase, plan.user_id, planEvent?.organizer_id);
    }
  } catch (err) {
    console.error("FlexPay auto-follow failed (non-fatal):", err);
  }

  // Amplify — record the affiliate conversion now that the plan is FULLY paid and
  // tickets are issued (installment plans only attribute on completion, never on
  // a partial payment). Best-effort + idempotent on the chosen transaction id.
  // No-op when the plan carries no `ref`. Fully wrapped — never breaks issuance.
  try {
    const ref = plan.metadata?.ref as string | undefined;
    if (ref && plan.subject_type === "event_ticket" && plan.subject_id) {
      // Attribute against the plan's first installment transaction (stable, unique
      // per plan) so webhook redelivery / re-completion stays idempotent.
      const { data: firstInst } = await supabase
        .from("payment_plan_installments")
        .select("transaction_id")
        .eq("plan_id", plan.id)
        .order("paid_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const transactionId = firstInst?.transaction_id as string | undefined;
      if (transactionId) {
        await recordConversionAndNotify({
          code: ref,
          subjectId: plan.subject_id,
          transactionId,
          buyerId: plan.user_id,
          ticketValue: Number(plan.metadata?.ticket_value ?? 0),
          quantity: Math.max(1, Number(plan.metadata?.quantity ?? 1)),
          eventEnd: (plan.metadata?.event_end as string | undefined) ?? plan.deadline ?? null,
          eventTitle: String(plan.metadata?.event_title ?? "your event"),
        });
      }
    }
  } catch (err) {
    console.error("FlexPay Amplify conversion recording failed (non-fatal):", err);
  }

  // Resolve buyer email (metadata first, then profile, then auth).
  let buyerEmail = String(plan.metadata?.buyer_email ?? "");
  let buyerName = "there";
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", plan.user_id)
    .maybeSingle();
  if (profile?.full_name) buyerName = profile.full_name;
  if (!buyerEmail && profile?.email) buyerEmail = profile.email;
  if (!buyerEmail) {
    const { data: authUser } = await supabase.auth.admin.getUserById(plan.user_id);
    buyerEmail = authUser?.user?.email ?? "";
  }

  if (buyerEmail) {
    try {
      await sendFlexPayTicketIssuedEmail({
        to: buyerEmail,
        recipientName: buyerName,
        eventTitle: String(plan.metadata?.event_title ?? "your event"),
        eventSlug: String(plan.metadata?.event_slug ?? ""),
        totalPaid: round2(Number(plan.total_amount)),
        ticketCount: Math.max(tickets.length, Number(plan.metadata?.quantity ?? 1)),
        eventBanner: (plan.metadata?.event_banner as string) ?? null,
      });
    } catch (err) {
      console.error("FlexPay ticket-issued email failed:", err);
    }
  }
}
