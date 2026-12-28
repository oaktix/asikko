/**
 * Asikko FlexPay — event-ticket adapter.
 *
 * This is the ONLY FlexPay module that knows a plan can represent an event
 * ticket. It runs when a plan with `subject_type === 'event_ticket'` is fully
 * paid: it generates the QR ticket(s), records them, flips the plan to
 * `ticket_issued`, and fires the celebratory email. The core engine stays
 * free of any ticket knowledge.
 */
import { adminSupabase } from "@/lib/supabase/admin";
import { markTicketIssued, round2 } from "./engine";
import type { PaymentPlan } from "./types";
import { autoFollowOrganizer } from "@/lib/pulse/auto-follow";
import { recordConversionAndNotify } from "@/lib/referrals/notify";
import { createOrder, normalizeAssignments, resolveHolder, issueTicket } from "@/lib/orders/issue";
import { sendPurchaserReceipt, sendHolderTickets, groupTicketsByHolder } from "@/lib/orders/emails";
import { dispatchNotification } from "@/lib/notifications";

interface IssuedTicket {
  uniqueCode: string;
  qrCodeUrl: string;
  ticketRef: string;
  holderId: string | null;
  holderName: string | null;
  holderEmail: string | null;
}

interface IssueResult {
  tickets: IssuedTicket[];
  /** Order created for this completion (null on a redelivered no-op completion). */
  order: { id: string; order_number: string } | null;
  /** The purchaser/buyer resolved for holder grouping + receipt. */
  purchaser: { id: string | null; name: string | null; email: string | null };
  ticketTypeName: string;
}

/**
 * Issue ticket(s) for a fully-paid event-ticket plan. Idempotent-ish: if tickets
 * already exist for this plan (tracked via metadata.issued), it skips.
 */
export async function issueTicketsForPlan(plan: PaymentPlan): Promise<IssueResult> {
  const emptyPurchaser = { id: plan.user_id ?? null, name: null, email: null };
  if (plan.subject_type !== "event_ticket") {
    return { tickets: [], order: null, purchaser: emptyPurchaser, ticketTypeName: "Ticket" };
  }
  if (plan.status === "ticket_issued") {
    return { tickets: [], order: null, purchaser: emptyPurchaser, ticketTypeName: "Ticket" };
  }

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

  // Orders (issue #8) — wrap the fully-paid plan in ONE order row. FlexPay funds
  // are released to the organizer at completion, so settlement_status is
  // 'released'. Holder assignments may ride on plan metadata (length == quantity);
  // when absent the holder defaults to the buyer.
  const assignments = normalizeAssignments(plan.metadata?.assignments, quantity);

  // Resolve the buyer's display name for the holder default (profiles has no
  // email column — the buyer email comes from plan metadata / auth below).
  const { data: buyerProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", plan.user_id)
    .maybeSingle();
  const purchaser = {
    id: plan.user_id,
    name: (buyerProfile?.full_name as string | null) ?? null,
    email: plan.metadata?.buyer_email ? String(plan.metadata.buyer_email) : null,
  };

  // Only create/link an order when we actually have tickets to issue (avoids a
  // duplicate order on a redelivered completion where the tickets already exist).
  let order: { id: string; order_number: string } | null = null;
  if (toCreate > 0) {
    order = await createOrder(supabase, {
      purchaserId: plan.user_id,
      eventId,
      reference: null,
      status: "paid",
      settlementStatus: "released",
      subtotal: round2(Number(plan.total_amount)),
      discountAmount: 0,
      platformFee: round2(Number(plan.platform_fee_total ?? 0)),
      total: round2(Number(plan.total_amount)),
      vendorNet: round2(Number(plan.organizer_net_total ?? 0)),
      quantity,
      couponCode: null,
      paymentPlanId: plan.id,
      metadata: { ticket_type_name: ticketTypeName, assignments, flexpay: true },
    });

    // Link every installment transaction for this plan to the order.
    if (order) {
      await supabase.from("transactions").update({ order_id: order.id }).eq("payment_plan_id", plan.id);
    } else {
      console.error("FlexPay: order creation returned null; issuing tickets with order_id null for plan", plan.id);
    }
  }

  for (let i = 0; i < toCreate; i++) {
    // Resolve the holder for this ticket (defaults to the buyer).
    const holder = await resolveHolder(supabase, assignments[i], purchaser);

    const issuedTicket = await issueTicket(supabase, {
      eventId,
      row: {
        event_id: eventId,
        buyer_id: plan.user_id,
        ticket_type: { name: ticketTypeName, price: pricePerTicket },
        price_paid: pricePerTicket,
        status: "active",
        payment_plan_id: plan.id,
        order_id: order?.id ?? null,
        holder_id: holder.holder_id,
        holder_name: holder.holder_name,
        holder_email: holder.holder_email,
        registration: assignments[i]?.registration ?? {},
      },
    });
    if (!issuedTicket) continue;

    issued.push({
      uniqueCode: issuedTicket.uniqueCode,
      qrCodeUrl: issuedTicket.qrCodeUrl,
      ticketRef: issuedTicket.ticketRef,
      holderId: holder.holder_id,
      holderName: holder.holder_name,
      holderEmail: holder.holder_email,
    });
  }

  if (issued.length < toCreate) {
    // Leave the plan 'fully_paid' so the redelivered webhook issues the rest.
    throw new Error(`FlexPay plan ${plan.id}: issued ${issued.length} of ${toCreate} tickets`);
  }
  await markTicketIssued(plan.id, supabase as never);
  return { tickets: issued, order, purchaser, ticketTypeName };
}

/**
 * Called when a plan reaches 100%. Issues the ticket(s) and emails the buyer.
 */
export async function onPlanComplete(plan: PaymentPlan): Promise<void> {
  const supabase = adminSupabase();

  const issueResult = await issueTicketsForPlan(plan);
  const { tickets, order, purchaser, ticketTypeName } = issueResult;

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

  // Resolve buyer email (metadata first, then auth — profiles has no email
  // column) and the display name from the profile.
  let buyerEmail = String(plan.metadata?.buyer_email ?? "");
  let buyerName = purchaser.name ?? "there";
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", plan.user_id)
    .maybeSingle();
  if (profile?.full_name) buyerName = profile.full_name;
  if (!buyerEmail && purchaser.email) buyerEmail = purchaser.email;
  if (!buyerEmail) {
    const { data: authUser } = await supabase.auth.admin.getUserById(plan.user_id);
    buyerEmail = authUser?.user?.email ?? "";
  }

  const eventTitle = String(plan.metadata?.event_title ?? "your event");

  // Resolve a human event date + venue + organizer note for the emails. Best-effort.
  let eventDateText: string | null = null;
  let eventVenueText: string | null = null;
  let organizerCustomMessage: string | null = null;
  try {
    if (plan.subject_id) {
      const { data: ev } = await supabase
        .from("events")
        .select("start_date, venue_details, location, custom_message")
        .eq("id", plan.subject_id)
        .maybeSingle();
      if (ev?.start_date) {
        eventDateText = new Date(ev.start_date as string).toLocaleString("en-US", { timeZone: "Africa/Lagos",
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      }
      eventVenueText =
        (ev?.venue_details as { name?: string } | null)?.name ??
        (ev?.location as string | null) ??
        null;
      organizerCustomMessage = (ev?.custom_message as string | null) ?? null;
    }
  } catch (err) {
    console.error("FlexPay event detail lookup failed (non-fatal):", err);
  }

  // PURCHASER receipt — the buyer who paid the plan. Receipt only, NO QR. On a
  // redelivered no-op completion (no fresh tickets/order) we skip to avoid a
  // duplicate receipt.
  if (buyerEmail && order && tickets.length > 0) {
    await sendPurchaserReceipt({
      to: buyerEmail,
      purchaserName: buyerName,
      orderNumber: order.order_number,
      eventTitle,
      eventDate: eventDateText,
      lineItems: [
        {
          name: ticketTypeName,
          quantity: Math.max(1, Number(plan.metadata?.quantity ?? tickets.length)),
          amount: round2(Number(plan.total_amount)),
        },
      ],
      subtotal: round2(Number(plan.total_amount)),
      discount: 0,
      platformFee: round2(Number(plan.platform_fee_total ?? 0)),
      total: round2(Number(plan.total_amount)),
      ticketCount: Math.max(tickets.length, Number(plan.metadata?.quantity ?? 1)),
    });
  }

  // HOLDER ticket emails — one per distinct holder, only their QR tickets, no
  // prices. FlexPay never auto-creates guest accounts here, so no credentials.
  if (tickets.length > 0) {
    const purchaserForGroup = {
      id: purchaser.id,
      name: buyerName,
      email: buyerEmail || purchaser.email,
    };
    const holderGroups = groupTicketsByHolder(
      tickets.map((t) => ({
        holder_id: t.holderId,
        holder_name: t.holderName,
        holder_email: t.holderEmail,
        ticket_ref: t.ticketRef,
        unique_code: t.uniqueCode,
        qr_code_url: t.qrCodeUrl,
        ticket_type_name: ticketTypeName,
      })),
      purchaserForGroup,
    );

    for (const group of holderGroups) {
      await sendHolderTickets({
        to: group.to,
        holderName: group.holderName,
        eventTitle,
        eventDate: eventDateText,
        eventVenue: eventVenueText,
        orderNumber: order?.order_number ?? null,
        tickets: group.tickets,
        credentials: null,
        customMessage: organizerCustomMessage,
      });
    }
  }

  // Push + in-app "FlexPay complete" to the purchaser (email handled above by the
  // bespoke receipt/holder flow). Best-effort — dispatch never throws. Skip the
  // no-op redelivery case where no fresh tickets were issued.
  if (plan.user_id && tickets.length > 0) {
    await dispatchNotification({
      userId: plan.user_id,
      type: "flexpay_completed",
      channels: ["push", "in_app"],
      payload: {
        title: "FlexPay complete — tickets unlocked 🎉",
        body: `You've fully paid off ${eventTitle}. Your ticket${
          tickets.length > 1 ? "s are" : " is"
        } now ready in your wallet.`,
        link: "/dashboard/tickets",
        data: { plan_id: plan.id, event_id: plan.subject_id },
      },
    });
  }
}
