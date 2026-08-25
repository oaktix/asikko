import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  createPaymentPlan,
  recordInstallment,
  releasePlanFunds,
  getPlanProgress,
} from "@/lib/flexpay/engine";
import { onPlanComplete } from "@/lib/flexpay/ticket-adapter";
import {
  sendFlexPayFirstPaymentEmail,
  sendFlexPayInstallmentPaidEmail,
  sendOrganizerFundsReleasedEmail,
} from "@/lib/email";
import { socialLinksEmailHtml } from "@/lib/social";
import { autoFollowOrganizer } from "@/lib/pulse/auto-follow";
import { sendOtpEmail } from "@/lib/otp";
import { recordConversionAndNotify } from "@/lib/referrals/notify";
import {
  createOrder,
  normalizeAssignments,
  resolveHolder,
  issueTicket,
} from "@/lib/orders/issue";
import { sendPurchaserReceipt, sendHolderTickets, groupTicketsByHolder } from "@/lib/orders/emails";
import { dispatchNotification } from "@/lib/notifications";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentPlan } from "@/lib/flexpay/types";

/** Notify an organizer that held FlexPay funds were released into their wallet. */
async function notifyOrganizerFundsReleased(
  supabase: SupabaseClient,
  beneficiaryId: string,
  plan: PaymentPlan,
  amount: number,
  reason: "completed" | "event_started",
) {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("email, full_name")
      .eq("id", beneficiaryId)
      .maybeSingle();
    let organizerEmail = profile?.email as string | undefined;
    if (!organizerEmail) {
      const { data: authUser } = await supabase.auth.admin.getUserById(beneficiaryId);
      organizerEmail = authUser?.user?.email ?? undefined;
    }
    if (organizerEmail) {
      await sendOrganizerFundsReleasedEmail({
        to: organizerEmail,
        organizerName: profile?.full_name ?? undefined,
        eventTitle: String(plan.metadata?.event_title ?? "your event"),
        amount,
        reason,
      });
    }
  } catch (err) {
    console.error("Organizer funds-released email failed:", err);
  }
}

export async function POST(req: Request) {
  let webhookData;
  try {
    const body = await req.json();
    webhookData = body.data;
  } catch (err) {
    console.error("Failed to parse webhook JSON:", err);
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!webhookData || !webhookData.orderReference) {
    return NextResponse.json({ error: "Invalid payload: missing orderReference" }, { status: 400 });
  }

  // 1. Verify the transaction status with Transactpay directly to prevent spoofing
  let transactionDetails;
  try {
    const verifyRes = await fetch("https://payment-api-service.transactpay.ai/payment/order/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": process.env.TRANSACTPAY_SECRET_KEY || "",
      },
      body: JSON.stringify({
        reference: webhookData.orderReference
      })
    });

    if (!verifyRes.ok) {
      const errText = await verifyRes.text();
      console.error("Transactpay Verification API call failed:", errText);
      return NextResponse.json({ error: "Verification check failed" }, { status: 400 });
    }

    const verifyData = await verifyRes.json();
    transactionDetails = verifyData.data;
  } catch (err: unknown) {
    console.error("Transactpay verify API network/auth error:", err);
    return NextResponse.json({ error: "Verification system error" }, { status: 500 });
  }

  if (
    !transactionDetails ||
    Number(transactionDetails.statusId) !== 5 ||
    transactionDetails.status.toLowerCase() !== "successful"
  ) {
    console.warn("Transactpay payment status is not successful:", transactionDetails);
    return NextResponse.json({ error: "Transaction not successful" }, { status: 400 });
  }

  // 2. Query the transactions table using the service role client
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: dbTx, error: dbTxError } = await supabase
    .from("transactions")
    .select("*")
    .eq("reference", transactionDetails.orderReference)
    .maybeSingle();

  if (dbTxError || !dbTx) {
    console.error("Could not find transaction in database for reference:", transactionDetails.orderReference, dbTxError);
    return NextResponse.json({ error: "Transaction record not found in database" }, { status: 404 });
  }

  // Check if transaction has already been processed to avoid duplicating ticket creations
  if (dbTx.status === "success") {
    return NextResponse.json({ success: true, message: "Transaction already processed successfully" });
  }

  // Parse transaction metadata stored in payment_channel
  let metadata;
  try {
    metadata = JSON.parse(dbTx.payment_channel);
  } catch (e) {
    console.error("Failed to parse metadata from payment_channel:", dbTx.payment_channel, e);
    return NextResponse.json({ error: "Corrupted transaction metadata" }, { status: 400 });
  }

  const { email, ticket_type_name, quantity, user_id, guest_name } = metadata;
  const amount = Number(dbTx.amount);

  // ====================================================================
  // FlexPay branch — installment payments are handled by the engine.
  // ====================================================================
  if (metadata.is_flexpay) {
    try {
      const buyerId: string = metadata.user_id;
      let planId: string | null = metadata.plan_id || dbTx.payment_plan_id || null;

      // First payment → create the plan now (avoids reserving inventory for abandoned checkouts).
      if (!planId) {
        const fp = metadata.flexpay || {};

        // Backstop: re-check the per-ticket-type FlexPay allocation before creating
        // the plan. The initialize route already gates this, but two buyers can pass
        // that check concurrently — only one should consume the final slot(s). We do
        // not create the plan if it would exceed the tier's allocation, and we return
        // gracefully (the held funds are handled by the refund flow), never falling
        // through to full-payment ticket issuance.
        try {
          const { data: backstopEvent } = await supabase
            .from("events")
            .select("ticket_types")
            .eq("id", dbTx.event_id)
            .maybeSingle();
          const backstopTier = (backstopEvent?.ticket_types || []).find(
            (t: { name?: string }) => t?.name === ticket_type_name,
          ) as { flexpay_allocation?: number | null } | undefined;
          if (backstopTier && typeof backstopTier.flexpay_allocation === "number") {
            const { data: allocUsedData } = await supabase.rpc("flexpay_allocation_used", {
              p_event_id: dbTx.event_id,
              p_ticket_type_name: ticket_type_name,
            });
            const allocationUsed = Number(allocUsedData ?? 0);
            const qty = Number(quantity) || 1;
            if (allocationUsed + qty > backstopTier.flexpay_allocation) {
              console.warn(
                "FlexPay allocation backstop: plan creation blocked for event",
                dbTx.event_id,
                "tier",
                ticket_type_name,
                `(used ${allocationUsed} + ${qty} > ${backstopTier.flexpay_allocation})`,
                "reference",
                transactionDetails.orderReference,
              );
              return NextResponse.json(
                { success: true, flexpay: true, allocation_exceeded: true },
                { status: 200 },
              );
            }
          }
        } catch (backstopErr) {
          // Non-fatal: a backstop read failure should not block a paid customer.
          console.error("FlexPay allocation backstop check failed (continuing):", backstopErr);
        }

        const plan = await createPaymentPlan(
          {
            userId: buyerId,
            beneficiaryId: fp.beneficiary_id ?? null,
            subjectType: "event_ticket",
            subjectId: dbTx.event_id,
            totalAmount: Number(fp.total_amount),
            platformFeeTotal: Number(fp.platform_fee_total || 0),
            deadline: fp.deadline,
            termsAccepted: Boolean(fp.terms_accepted),
            originReference: transactionDetails.orderReference,
            metadata: {
              ticket_type_name,
              quantity: Number(quantity) || 1,
              event_slug: fp.event_slug,
              event_title: fp.event_title,
              event_banner: fp.event_banner ?? null,
              buyer_email: email,
              // Amplify attribution — recorded only when the plan FULLY completes
              // (see ticket-adapter onPlanComplete). Carried through plan metadata.
              ref: fp.ref ?? null,
              ticket_value: fp.ticket_value ?? null,
              event_end: fp.event_end ?? fp.deadline ?? null,
              // Orders (issue #8): carry per-ticket holder assignments onto the
              // plan so the FlexPay adapter can resolve holders on full payment.
              // Absent → adapter defaults every holder to the buyer.
              ...(Array.isArray(fp.assignments) ? { assignments: fp.assignments } : {}),
            },
          },
          supabase,
        );
        planId = plan.id;
        await supabase.from("transactions").update({ payment_plan_id: planId }).eq("id", dbTx.id);
      }

      const result = await recordInstallment(
        {
          planId: planId!,
          amount,
          reference: transactionDetails.orderReference,
          transactionId: dbTx.id,
          gatewayResponse: transactionDetails,
        },
        supabase,
      );

      // Sync the transaction with the authoritative installment split + mark it paid (held).
      const { data: inst } = await supabase
        .from("payment_plan_installments")
        .select("platform_fee_portion, organizer_portion")
        .eq("reference", transactionDetails.orderReference)
        .maybeSingle();

      // Rider / pocket payment — stamp WHO paid this installment so the holder
      // can see contributions on their dashboard. Never affects the plan itself.
      if (metadata.is_rider && metadata.rider_name && metadata.rider_email) {
        await supabase
          .from("payment_plan_installments")
          .update({
            paid_by_user_id: null,
            paid_by_name: String(metadata.rider_name),
            paid_by_email: String(metadata.rider_email),
          })
          .eq("reference", transactionDetails.orderReference);
      }

      await supabase
        .from("transactions")
        .update({
          buyer_id: buyerId,
          status: "success",
          settlement_status: "held",
          payment_plan_id: planId,
          paid_at: new Date().toISOString(),
          platform_fee: inst ? Number(inst.platform_fee_portion) : dbTx.platform_fee,
          vendor_net: inst ? Number(inst.organizer_portion) : dbTx.vendor_net,
        })
        .eq("id", dbTx.id);

      const plan = result.plan;
      const progress = getPlanProgress(plan);

      // Resolve buyer display name once.
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", buyerId)
        .maybeSingle();
      const recipientName: string = prof?.full_name || (email ? String(email).split("@")[0] : "there");
      const eventTitle = String(plan.metadata?.event_title ?? "your event");
      const eventBanner = (plan.metadata?.event_banner as string) ?? null;

      if (result.justCompleted) {
        // Release escrow to the organizer, then issue the QR ticket + celebratory email.
        const release = await releasePlanFunds(planId!, supabase);
        await onPlanComplete(plan);
        if (release.beneficiaryId && release.releasedAmount > 0) {
          await notifyOrganizerFundsReleased(supabase, release.beneficiaryId, plan, release.releasedAmount, "completed");
        }
      } else if (email) {
        // First payment vs. a subsequent top-up (authoritative flag from the engine).
        if (result.wasFirst) {
          await sendFlexPayFirstPaymentEmail({
            to: email,
            recipientName,
            eventTitle,
            percent: progress.percent,
            paid: progress.paid,
            remaining: progress.remaining,
            deadline: plan.deadline,
            eventBanner,
          });
        } else {
          await sendFlexPayInstallmentPaidEmail({
            to: email,
            recipientName,
            eventTitle,
            percent: progress.percent,
            paid: progress.paid,
            remaining: progress.remaining,
            eventBanner,
          });
        }
      }

      return NextResponse.json({ success: true, flexpay: true, status: plan.status, duplicate: result.duplicate });
    } catch (err) {
      console.error("FlexPay webhook handling failed:", err);
      return NextResponse.json({ error: "FlexPay processing error" }, { status: 500 });
    }
  }

  // ====================================================================
  // Group order branch — a member paying their share of a group order.
  // Marks the member paid; when ALL members have paid, creates the order +
  // issues tickets for every member in one pass and completes the group.
  // ====================================================================
  if (metadata.is_group_payment) {
    try {
      const { data: memberRow } = await supabase
        .from("group_order_members")
        .select("*, group_orders(*)")
        .eq("id", metadata.group_order_member_id)
        .maybeSingle();
      const member = memberRow as
        | { id: string; group_order_id: string; email: string; group_orders: { id: string; event_id: string; ticket_type: string; quantity: number; organizer_id: string; total_amount: number } }
        | null;

      if (!member) {
        console.error("Group payment: member not found", metadata.group_order_member_id);
        return NextResponse.json({ error: "Group member not found" }, { status: 404 });
      }
      const group = member.group_orders;

      // Mark the transaction + member paid.
      await supabase.from("transactions").update({ status: "success", paid_at: new Date().toISOString() }).eq("id", dbTx.id);
      await supabase
        .from("group_order_members")
        .update({ status: "paid", payment_reference: transactionDetails.orderReference, paid_at: new Date().toISOString() })
        .eq("id", member.id);

      // Update the group status to 'partial' (or complete below).
      await supabase.from("group_orders").update({ status: "partial" }).eq("id", group.id);

      // All paid? Then complete the group: one order + tickets per member.
      const { data: allMembers } = await supabase
        .from("group_order_members")
        .select("*")
        .eq("group_order_id", group.id);
      const paidMembers = (allMembers ?? []).filter((m) => m.status === "paid");
      if (paidMembers.length < (allMembers ?? []).length) {
        return NextResponse.json({ success: true, group: true, waiting: true });
      }

      // -- Fetch event details for emails --
      const { data: dbEvent } = await supabase
        .from("events")
        .select("*")
        .eq("id", group.event_id)
        .single();
      const eventTitle = dbEvent?.title ?? "your event";
      const eventDateText = dbEvent?.start_date
        ? new Date(dbEvent.start_date).toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
        : "Date is listed on your dashboard";
      const eventVenue = dbEvent?.venue_details?.name || "Venue is listed on your dashboard";

      // Resolve the initiator as purchaser.
      const { data: initiatorProfile } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", group.organizer_id)
        .maybeSingle();
      const purchaser = { id: group.organizer_id, name: initiatorProfile?.full_name ?? null, email: initiatorProfile?.email ?? null };

      const order = await createOrder(supabase, {
        purchaserId: group.organizer_id,
        eventId: group.event_id,
        reference: dbTx.reference ?? transactionDetails.orderReference,
        status: "paid",
        settlementStatus: "immediate",
        subtotal: Number(group.total_amount),
        discountAmount: 0,
        platformFee: 0,
        total: Number(group.total_amount),
        vendorNet: Number(group.total_amount),
        quantity: Number(group.quantity),
        paymentPlanId: null,
        metadata: { ticket_type_name: group.ticket_type, group_order_id: group.id, assignments: paidMembers.map((m) => ({ holder_email: m.email })) },
      });
      if (order) {
        await supabase.from("group_orders").update({ order_id: order.id, status: "complete" }).eq("id", group.id);
      } else {
        await supabase.from("group_orders").update({ status: "complete" }).eq("id", group.id);
      }

      // Issue one ticket per paid member.
      const generatedTickets: Array<{ uniqueCode: string; qrCodeUrl: string; ticketRef: string; holderEmail: string | null }> = [];
      for (const pm of paidMembers) {
        const holder = await resolveHolder(supabase, { holder_email: pm.email }, purchaser);
        const issued = await issueTicket(supabase, {
          eventId: group.event_id,
          row: {
            event_id: group.event_id,
            buyer_id: group.organizer_id,
            ticket_type: { name: group.ticket_type, price: Number(pm.share_amount) },
            price_paid: Number(pm.share_amount),
            status: "active",
            order_id: order?.id ?? null,
            holder_id: holder.holder_id,
            holder_name: holder.holder_name,
            holder_email: holder.holder_email,
          },
        });
        if (issued) {
          generatedTickets.push({ uniqueCode: issued.uniqueCode, qrCodeUrl: issued.qrCodeUrl, ticketRef: issued.ticketRef, holderEmail: pm.email });
          const { data: ticketRow } = await supabase
            .from("tickets")
            .select("id")
            .eq("unique_code", issued.uniqueCode)
            .maybeSingle();
          if (ticketRow) {
            await supabase.from("group_order_members").update({ ticket_id: ticketRow.id }).eq("id", pm.id);
          }
        }
      }

      // Emails — receipt to initiator + holder tickets to each paid member.
      await sendPurchaserReceipt({
        to: purchaser.email,
        purchaserName: purchaser.name,
        orderNumber: order?.order_number ?? null,
        eventTitle,
        eventDate: eventDateText,
        lineItems: [{ name: group.ticket_type, quantity: Number(group.quantity), amount: Number(group.total_amount) }],
        subtotal: Number(group.total_amount),
        discount: 0,
        platformFee: 0,
        total: Number(group.total_amount),
        ticketCount: Number(group.quantity),
      });

      const holderGroups = groupTicketsByHolder(
        generatedTickets.map((t) => ({
          holder_id: null,
          holder_name: null,
          holder_email: t.holderEmail,
          ticket_ref: t.ticketRef,
          unique_code: t.uniqueCode,
          qr_code_url: t.qrCodeUrl,
          ticket_type_name: group.ticket_type,
        })),
        purchaser,
      );
      for (const g of holderGroups) {
        await sendHolderTickets({
          to: g.to,
          holderName: g.holderName,
          eventTitle,
          eventDate: eventDateText,
          eventVenue,
          orderNumber: order?.order_number ?? null,
          tickets: g.tickets,
          credentials: null,
          customMessage: dbEvent?.custom_message ?? null,
        });
      }

      return NextResponse.json({ success: true, group: true, completed: true });
    } catch (err) {
      console.error("Group payment handling failed:", err);
      return NextResponse.json({ error: "Group payment processing error" }, { status: 500 });
    }
  }

  let buyerId = user_id;
  let generatedPassword: string | null = null;

  // Validate UUID format to detect guest checkouts
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const isGuest = !buyerId || buyerId === "guest_pending" || !uuidRegex.test(buyerId);

  if (isGuest && email) {
    const customerEmail = email.toLowerCase();
    let matchedUser = null;

    try {
      // Try to list users to see if they already exist
      const { data: existingUsers } = await supabase.auth.admin.listUsers();
      if (existingUsers) {
        matchedUser = existingUsers.users.find(u => u.email?.toLowerCase() === customerEmail);
      }

      if (!matchedUser) {
        // Generate a secure temporary password
        const tempPassword = "ASIKKO_" + Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 6).toUpperCase() + "!";
        generatedPassword = tempPassword;

        // Create standard confirmed user account if they don't exist
        const customerName = guest_name || "Guest Buyer";
        const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
          email: customerEmail,
          password: tempPassword,
          email_confirm: false,
          user_metadata: {
            full_name: customerName,
            role: "user",
          }
        });

        // Send the OTP verification email so the guest can confirm their
        // account when they first log in. Our own branded 6-digit code via
        // Resend — no Supabase mailer token, no magic link.
        if (!createError && newUser?.user) {
          await sendOtpEmail({ email: customerEmail }).catch(() => null);
        }

        if (!createError && newUser?.user) {
          matchedUser = newUser.user;
          // Create profile record
          await supabase.from("profiles").insert({
            id: matchedUser.id,
            full_name: customerName,
            email: customerEmail,
            role: "user"
          });
        }
      }
    } catch (err) {
      console.warn("Webhook admin user creation failed, falling back to public signup:", err);
    }

    // Fallback: signup statelessly using public auth.signUp
    if (!matchedUser) {
      try {
        const { data: existingProfile } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", customerEmail)
          .maybeSingle();

        if (existingProfile) {
          buyerId = existingProfile.id;
        } else {
          const customerName = guest_name || "Guest Buyer";
          const tempPassword = "ASIKKO_" + Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 6).toUpperCase() + "!";
          generatedPassword = tempPassword;

          const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
            email: customerEmail,
            password: tempPassword,
            options: {
              data: {
                full_name: customerName,
                role: "user"
              }
            }
          });

          if (!signUpError && signUpData?.user) {
            buyerId = signUpData.user.id;
            await supabase.from("profiles").insert({
              id: buyerId,
              full_name: customerName,
              email: customerEmail,
              role: "user"
            });
          } else {
            console.warn("Public signup fallback inside webhook failed:", signUpError);
            const { data: secondaryProfile } = await supabase
              .from("profiles")
              .select("id")
              .eq("email", customerEmail)
              .maybeSingle();
            if (secondaryProfile) {
              buyerId = secondaryProfile.id;
            } else {
              buyerId = null;
            }
          }
        }
      } catch (fallbackErr) {
        console.error("Critical fallback failure:", fallbackErr);
        buyerId = null;
      }
    } else {
      buyerId = matchedUser.id;
    }
  }

  // Fetch event details early
  let eventTitle = "Your ASIKKO Event";
  let eventDateText = "Date is listed on your dashboard";
  let eventLocationText = "Venue is listed on your dashboard";
  let eventBannerUrl = "";
  let dbEvent = null;

  try {
    const { data: eventData } = await supabase
      .from("events")
      .select("*")
      .eq("id", dbTx.event_id)
      .single();
    
    dbEvent = eventData;
    if (dbEvent) {
      eventTitle = dbEvent.title || eventTitle;
      if (dbEvent.start_date) {
        eventDateText = new Date(dbEvent.start_date).toLocaleString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        });
      }
      eventLocationText = dbEvent.venue_details?.name || dbEvent.location || eventLocationText;
      eventBannerUrl = dbEvent.featured_image || dbEvent.image_url || "";
    }
  } catch (err) {
    console.error("Error fetching event details in Transactpay webhook:", err);
  }

  // Extract organizer custom message from event (if set)
  const organizerCustomMessage = dbEvent?.custom_message;

  // 3. Update the Transaction record in the DB
  const { error: txError } = await supabase
    .from("transactions")
    .update({
      buyer_id: buyerId,
      status: "success",
      payment_channel: "Transactpay",
      paid_at: new Date().toISOString()
    })
    .eq("reference", transactionDetails.orderReference);

  if (txError) {
    console.error("Transaction update error:", txError);
    return NextResponse.json({ error: txError.message }, { status: 500 });
  }

  // Increment coupon usage if a coupon was used
  if (dbTx.coupon_code) {
    try {
      const { error: rpcError } = await supabase.rpc("increment_coupon_usage", {
        coupon_code_param: dbTx.coupon_code
      });
      if (rpcError) {
        console.error("Failed to increment coupon usage:", rpcError);
      }
    } catch (rpcErr) {
      console.error("RPC error incrementing coupon usage:", rpcErr);
    }
  }

  const generatedTickets: Array<{
    uniqueCode: string;
    qrCodeUrl: string;
    ticketRef: string;
    holderId: string | null;
    holderName: string | null;
    holderEmail: string | null;
  }> = [];

  // 3b. Orders (issue #8) — wrap this purchase in ONE order row, link the
  // transaction to it, and resolve a per-ticket holder. Holder assignments are
  // carried in the transaction metadata (length == quantity); when absent the
  // holder defaults to the buyer so legacy purchases behave exactly as before.
  const assignments = normalizeAssignments(metadata.assignments, Number(quantity) || 1);

  // Resolve the buyer's display name for the holder default.
  let purchaserName: string | null = guest_name || null;
  if (buyerId) {
    const { data: buyerProfile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", buyerId)
      .maybeSingle();
    if (buyerProfile?.full_name) purchaserName = buyerProfile.full_name as string;
  }
  const purchaser = { id: buyerId ?? null, name: purchaserName, email: email ?? null };

  const order = await createOrder(supabase, {
    purchaserId: buyerId ?? null,
    eventId: dbTx.event_id,
    reference: dbTx.reference ?? transactionDetails.orderReference,
    status: "paid",
    settlementStatus: "immediate",
    subtotal: Number(dbTx.vendor_net ?? 0) + Number(dbTx.platform_fee ?? 0),
    discountAmount: Number(dbTx.discount_amount ?? 0),
    platformFee: Number(dbTx.platform_fee ?? 0),
    total: amount,
    vendorNet: Number(dbTx.vendor_net ?? 0),
    quantity: Number(quantity) || 1,
    couponCode: dbTx.coupon_code ?? null,
    paymentPlanId: null,
    metadata: { ticket_type_name, assignments },
  });

  if (order) {
    await supabase.from("transactions").update({ order_id: order.id }).eq("id", dbTx.id);
  } else {
    console.error(
      "Order creation returned null; issuing tickets with order_id null for reference",
      transactionDetails.orderReference,
    );
  }

  // 4. Generate Tickets (collision-safe codes + QR via issueTicket).
  for (let i = 0; i < quantity; i++) {
    // Resolve the holder for this ticket (defaults to the buyer).
    const holder = await resolveHolder(supabase, assignments[i], purchaser);

    const issuedTicket = await issueTicket(supabase, {
      eventId: dbTx.event_id,
      row: {
        event_id: dbTx.event_id,
        buyer_id: buyerId,
        ticket_type: { name: ticket_type_name, price: amount / quantity },
        price_paid: amount / quantity,
        status: "active",
        order_id: order?.id ?? null,
        holder_id: holder.holder_id,
        holder_name: holder.holder_name,
        holder_email: holder.holder_email,
        registration: assignments[i]?.registration ?? {},
      },
    });
    if (!issuedTicket) continue;

    generatedTickets.push({
      uniqueCode: issuedTicket.uniqueCode,
      qrCodeUrl: issuedTicket.qrCodeUrl,
      ticketRef: issuedTicket.ticketRef,
      holderId: holder.holder_id,
      holderName: holder.holder_name,
      holderEmail: holder.holder_email,
    });
  }

  // 4b. Pulse — auto-follow the organizer on the buyer's behalf (opt-out).
  await autoFollowOrganizer(supabase, buyerId, dbEvent?.organizer_id);

  // 4c. Amplify — record an affiliate conversion when this purchase was
  // attributed (metadata.ref present). Best-effort + idempotent on the
  // transaction id (the engine de-dupes redelivered webhooks). MUST NOT break
  // ticket issuance — fully wrapped, and a no-op when there is no ref.
  try {
    if (metadata.ref) {
      // Ticket value = the pure pre-fee ticket subtotal. Prefer the value threaded
      // at checkout; fall back to deriving it from the persisted split (when fees
      // are absorbed the ticket value is vendor_net + platform_fee, otherwise it is
      // vendor_net since the fee was added on top for the buyer).
      const absorbFees = dbEvent?.absorb_fees === true;
      const derivedTicketValue = absorbFees
        ? Number(dbTx.vendor_net || 0) + Number(dbTx.platform_fee || 0)
        : Number(dbTx.vendor_net || 0);
      const ticketValue =
        metadata.ticket_value !== undefined && metadata.ticket_value !== null
          ? Number(metadata.ticket_value)
          : derivedTicketValue;

      await recordConversionAndNotify({
        code: metadata.ref,
        subjectId: dbTx.event_id,
        transactionId: dbTx.id,
        buyerId,
        ticketValue,
        quantity: Number(quantity) || 1,
        eventEnd: dbEvent?.end_date ?? dbEvent?.start_date ?? null,
        eventTitle,
      });
    }
  } catch (amplifyErr) {
    console.error("Amplify conversion recording failed (non-fatal):", amplifyErr);
  }

  // 5. Dispatch emails — PURCHASER receipt (no QR) + one HOLDER ticket email
  //    per distinct holder (only their QR tickets, no prices). Issue #8 split.
  const resend = new Resend(process.env.RESEND_API_KEY || 're_placeholder');
  const buyerEmail = email || "hello@asikko.com";

  // 5a. Purchaser receipt — the person who PAID. Receipt/invoice only, NO QR.
  await sendPurchaserReceipt({
    to: email || null,
    purchaserName: purchaserName,
    orderNumber: order?.order_number ?? null,
    eventTitle,
    eventDate: eventDateText,
    lineItems: [
      { name: ticket_type_name, quantity: Number(quantity) || 1, amount: amount },
    ],
    subtotal: Number(dbTx.vendor_net ?? 0) + Number(dbTx.platform_fee ?? 0),
    discount: Number(dbTx.discount_amount ?? 0),
    platformFee: Number(dbTx.platform_fee ?? 0),
    total: amount,
    ticketCount: Number(quantity) || 1,
  });

  // 5b. Holder ticket emails — group issued tickets by distinct holder and send
  //     each holder ONLY their tickets. The purchaser's auto-created credentials
  //     (generatedPassword, set only when a NEW account was made for the buyer)
  //     ride along on the holder group that resolves to the purchaser.
  const holderGroups = groupTicketsByHolder(
    generatedTickets.map((t) => ({
      holder_id: t.holderId,
      holder_name: t.holderName,
      holder_email: t.holderEmail,
      ticket_ref: t.ticketRef,
      unique_code: t.uniqueCode,
      qr_code_url: t.qrCodeUrl,
      ticket_type_name: ticket_type_name,
    })),
    { id: buyerId ?? null, name: purchaserName, email: email ?? null },
  );

  for (const group of holderGroups) {
    const isPurchaserGroup =
      group.key === "purchaser" ||
      (!!email && !!group.to && group.to.toLowerCase() === email.toLowerCase());
    const credentials =
      generatedPassword && isPurchaserGroup && email
        ? { email, password: generatedPassword }
        : null;

    await sendHolderTickets({
      to: group.to,
      holderName: group.holderName,
      eventTitle,
      eventDate: eventDateText,
      eventVenue: eventLocationText,
      orderNumber: order?.order_number ?? null,
      tickets: group.tickets,
      credentials,
      customMessage: organizerCustomMessage ?? null,
    });
  }

  // 5c. Push + in-app notifications (email is already sent above via the bespoke
  //     holder/receipt flow, so restrict these to push/in_app to avoid a second
  //     email). Best-effort + never throws. Notify each distinct registered
  //     holder, plus the purchaser.
  try {
    const notifiedUserIds = new Set<string>();
    const ticketHolderIds = generatedTickets
      .map((t) => t.holderId)
      .filter((id): id is string => !!id);
    for (const holderId of [...ticketHolderIds, buyerId].filter((id): id is string => !!id)) {
      if (notifiedUserIds.has(holderId)) continue;
      notifiedUserIds.add(holderId);
      await dispatchNotification({
        userId: holderId,
        type: "ticket_purchase",
        channels: ["push", "in_app"],
        payload: {
          title: "Your tickets are ready 🎟️",
          body: `Your ticket${Number(quantity) > 1 ? "s" : ""} for ${eventTitle} ${
            Number(quantity) > 1 ? "are" : "is"
          } confirmed. Tap to view your QR pass.`,
          link: "/dashboard/tickets",
          data: { event_id: dbTx.event_id, order_id: order?.id ?? null },
        },
      });
    }
  } catch (notifyErr) {
    console.error("Ticket purchase notification (push/in-app) failed:", notifyErr);
  }

  // 6. Dispatch notification to the event organizer/vendor
  try {
    const organizerId = dbEvent?.organizer_id;
    if (organizerId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("email, full_name")
        .eq("id", organizerId)
        .single();

      let organizerEmail = profile?.email;
      if (!organizerEmail) {
        const { data: authUser } = await supabase.auth.admin.getUserById(organizerId);
        organizerEmail = authUser?.user?.email;
      }

      if (organizerEmail) {
        const buyerName = guest_name || "Valued Guest";
        const organizerEmailHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Ticket Sold!</title>
</head>
<body style="margin:0; padding:0; background-color:#F5F0E8; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8; padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px; background:#F5F0E8; border-radius:24px; border:1px solid #7A7570; box-shadow:0 8px 32px rgba(0,0,0,0.04); overflow:hidden;">
          
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#FF3D1F 0%,#E02C10 100%); padding:32px 40px; text-align:center;">
              <span style="font-size:28px;">💰</span>
              <div style="margin-top:8px;">
                <span style="font-size:26px; font-weight:800; color:#F5F0E8; letter-spacing:-0.5px;">
                  New Ticket Sold!
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.7); font-size:12px; margin:4px 0 0; text-transform:uppercase; letter-spacing:1px;">ASIKKO Notification</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 24px 40px;">
              <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">Congratulations, ${profile?.full_name || "Organizer"}! 🎉</h2>
              <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
                A new ticket booking has been successfully confirmed and paid for your event <strong>${eventTitle}</strong>. Here are the details of the transaction:
              </p>

              <!-- Transaction details card -->
              <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:20px;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Buyer Name:</strong> ${buyerName}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Buyer Email:</strong> ${buyerEmail}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Ticket Type:</strong> ${ticket_type_name}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Quantity:</strong> ${quantity}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Total Paid:</strong> ₦${amount.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Reference:</strong> ${transactionDetails.orderReference}</td>
                  </tr>
                </table>
              </div>

              <p style="font-size:13px; color:#A89F8F; line-height:1.6; margin:24px 0 0; text-align:center;">
                You can view attendee details and financial reports directly on your <a href="https://asikko.com/organizer" style="color:#FF3D1F; font-weight:bold; text-decoration:none;">Organizer Dashboard</a>.
              </p>

            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px; background:#7A7570;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px; text-align:center;">
              <p style="font-size:12px; color:#C9C1B4; margin:0 0 4px 0;">
                ASIKKO Partner Hub · Nigeria's Favourite Event Marketplace
              </p>
              ${socialLinksEmailHtml()}
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        await resend.emails.send({
          from: "ASIKKO <hello@asikko.com>",
          to: organizerEmail,
          subject: `[ASIKKO] New Booking Confirmed: ${eventTitle}`,
          html: organizerEmailHtml,
        });
      }

      // Organizer push + in-app "new sale" (email handled above).
      await dispatchNotification({
        userId: organizerId,
        type: "ticket_purchase",
        channels: ["push", "in_app"],
        prefKey: "vendor_promotions",
        payload: {
          title: "New ticket sold 💰",
          body: `${Number(quantity) || 1} × ${ticket_type_name} sold for ${eventTitle} (₦${amount.toLocaleString()}).`,
          link: "/organizer",
          data: { event_id: dbTx.event_id, amount },
        },
      });
    }
  } catch (err) {
    console.error("Organizer notification failed:", err);
  }

  return NextResponse.json({ success: true });
}
