import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import {
  EMAIL_RE,
  checkoutErrorResponse,
  orderReference,
  resolveEmbed,
  quoteTickets,
  reserveInventory,
  type Quote,
} from "@/lib/checkout/quote";
import { Resend } from "resend";
import {
  sendRegistrationPendingEmail,
  sendRegistrationWaitlistEmail,
  sendOrganizerPendingRequestEmail,
} from "@/lib/email";
import { socialLinksEmailHtml } from "@/lib/social";
import { autoFollowOrganizer } from "@/lib/pulse/auto-follow";
import { allowRate, sendOtpEmail } from "@/lib/otp";
import { cookies } from "next/headers";
import { recordConversionAndNotify } from "@/lib/referrals/notify";
import {
  createOrder,
  normalizeAssignments,
  resolveHolder,
  issueTicket,
  type Assignment,
} from "@/lib/orders/issue";
import { sendPurchaserReceipt, sendHolderTickets, groupTicketsByHolder } from "@/lib/orders/emails";
import { resolveGuestAccount } from "@/lib/admin/users";
import { formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

export async function POST(req: Request) {
  let body: {
    email?: string;
    event_id?: string;
    ticket_type_name?: string;
    quantity?: number;
    user_id?: string;
    guest_name?: string;
    coupon_code?: string;
    ref?: string;
    assignments?: Assignment[];
    request_id?: string;
    embed_id?: string;
    departure_id?: string;
  };

  try {
    body = await req.json();
  } catch (err) {
    console.error("Failed to parse free checkout JSON:", err);
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { event_id, ticket_type_name, guest_name } = body;
  const {
    data: { user: sessionUser },
  } = await (await createSessionClient()).auth.getUser();
  const email = String(body.email || sessionUser?.email || "").trim().toLowerCase();

  if (!event_id || !ticket_type_name || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email and choose a ticket." }, { status: 400 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowRate(`free|${ip}`, 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());

  // Free means the server's own total is zero: a free tier, or a 100% coupon.
  let quote: Quote;
  let embedId: string | null;
  try {
    embedId = await resolveEmbed(supabase, body.embed_id, event_id);
    quote = await quoteTickets(supabase, {
      eventId: event_id,
      tierName: ticket_type_name,
      quantity: body.quantity,
      couponCode: body.coupon_code,
      departureId: body.departure_id,
    });
  } catch (err) {
    const { error, status } = checkoutErrorResponse(err);
    return NextResponse.json({ error }, { status });
  }
  if (quote.total !== 0) {
    return NextResponse.json({ error: "This order needs payment." }, { status: 400 });
  }
  const { event: eventData, tier, quantity, departureId } = quote;
  const reference = orderReference("FREE", body.request_id);
  if (body.request_id) {
    const { data: existing } = await supabase
      .from("transactions")
      .select("event_id")
      .eq("reference", reference)
      .maybeSingle();
    if (existing?.event_id === event_id) return NextResponse.json({ success: true, reference });
  }

  // 5b. Read approval/waitlist config + event format
  const requiresApproval: boolean = eventData.requires_approval === true;
  const enableWaitlist: boolean = eventData.enable_waitlist === true;
  const virtualDetails = (eventData.virtual_details as { platform?: string; link?: string; password?: string } | null) || null;
  const isVirtual =
    eventData.type === "virtual" || eventData.venue_details?.name === "Virtual";

  // 6. Check capacity using ONLY approved registrations.
  // Effective capacity is the tier capacity if set, otherwise the event max_attendees.
  const effectiveCapacity: number | null =
    typeof tier.capacity === "number"
      ? tier.capacity
      : typeof eventData.max_attendees === "number"
        ? eventData.max_attendees
        : null;

  // Events with only an overall limit are checked event-wide. Tier limits are
  // enforced by the atomic hold below, which also counts paid checkouts.
  let capacityFull = false;
  if (effectiveCapacity !== null && !Number(tier.capacity)) {
    const base = supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event_id)
      .in("status", ["active", "used"])
      .eq("registration_status", "approved");
    const { count } = await (departureId ? base.eq("departure_id", departureId) : base.is("departure_id", null));
    capacityFull = (count ?? 0) + quantity > effectiveCapacity;
  }
  if (!capacityFull) {
    try {
      await reserveInventory(supabase, {
        eventId: event_id,
        tierName: ticket_type_name,
        quantity,
        reference,
        departureId,
      });
    } catch (err) {
      const { error, status } = checkoutErrorResponse(err);
      if (status !== 409 || !enableWaitlist) return NextResponse.json({ error }, { status });
      capacityFull = true;
    }
  }

  // Decide the registration status for the new tickets.
  // 'approved' (default) → full ticket/meeting email
  // 'pending'            → awaiting organizer approval (no meeting link)
  // 'waitlist'           → capacity full + waitlist enabled (no meeting link)
  let registrationStatus: "approved" | "pending" | "waitlist" = "approved";

  if (capacityFull) {
    if (enableWaitlist) {
      registrationStatus = "waitlist";
    } else {
      // No waitlist → preserve existing sold-out behaviour (before creating tickets).
      return NextResponse.json({ error: "Sold out" }, { status: 400 });
    }
  } else if (requiresApproval) {
    registrationStatus = "pending";
  }
  // 7. Resolve buyer user — shared, pagination-safe guest account resolution.
  //    Guarantees a profiles row exists for any non-null buyerId (transactions
  //    and tickets FK-reference profiles; a missing row caused raw DB errors).
  let buyerId: string | undefined = sessionUser?.id;
  let generatedPassword: string | null = null;

  if (!buyerId && email) {
    const account = await resolveGuestAccount(supabase, { email, fullName: guest_name });
    if (account.userId) buyerId = account.userId;
    generatedPassword = account.generatedPassword;

    // Freshly created guest account → send the OTP verification email so the
    // guest can confirm their account when they first log in.
    if (account.generatedPassword) {
      await sendOtpEmail({ email }).catch(() => null);
    }
  }

  // 10. Insert transaction row
  const { data: insertedTx, error: txInsertError } = await supabase
    .from("transactions")
    .insert({
      reference,
      buyer_id: buyerId,
      event_id,
      amount: 0,
      platform_fee: 0,
      vendor_net: 0,
      status: "success",
      payment_channel: "Free",
      paid_at: new Date().toISOString(),
      source_embed_id: embedId,
      fulfilled_at: new Date().toISOString(),
      coupon_code: quote.couponCode,
      discount_amount: quote.discount,
      departure_id: departureId,
    })
    .select("id")
    .maybeSingle();

  // A simultaneous retry of the same request already registered them.
  if (txInsertError?.code === "23505") return NextResponse.json({ success: true, reference });
  if (txInsertError) {
    console.error("Free checkout transaction insert error:", txInsertError);
    return NextResponse.json({ error: txInsertError.message }, { status: 500 });
  }

  // Gather event display details for emails
  let eventTitle = eventData.title || "Your ASIKKO Event";
  let eventDateText = "Date is listed on your dashboard";
  let eventLocationText = "Venue is listed on your dashboard";
  let eventBannerUrl = "";

  if (eventData.start_date) {
    eventDateText = new Date(eventData.start_date).toLocaleString("en-US", { timeZone: "Africa/Lagos",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (departureId) {
    const { data: dep } = await supabase.from("event_departures").select("departs_at").eq("id", departureId).maybeSingle();
    if (dep?.departs_at) {
      eventDateText = `${formatDepartureDay(dep.departs_at)}, departs ${formatDepartureTime(dep.departs_at)} (WAT)`;
    }
  }
  eventLocationText = eventData.venue_details?.name || eventData.location || eventLocationText;
  eventBannerUrl = eventData.featured_image || eventData.image_url || "";

  const generatedTickets: Array<{
    uniqueCode: string;
    qrCodeUrl: string;
    ticketRef: string;
    holderId: string | null;
    holderName: string | null;
    holderEmail: string | null;
  }> = [];

  // 10b. Orders (issue #8) — wrap this free purchase in ONE order row, link the
  // transaction, and resolve a per-ticket holder. Assignments may be supplied in
  // the request body (length == quantity); when absent the holder defaults to the
  // buyer so existing free registrations behave exactly as before.
  const assignments = normalizeAssignments(body.assignments, Number(quantity) || 1);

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
    eventId: event_id,
    reference,
    status: "paid",
    settlementStatus: "immediate",
    subtotal: 0,
    discountAmount: 0,
    platformFee: 0,
    total: 0,
    vendorNet: 0,
    quantity: Number(quantity) || 1,
    couponCode: quote.couponCode,
    paymentPlanId: null,
    metadata: { ticket_type_name, registration_status: registrationStatus, assignments },
  });

  if (order && insertedTx?.id) {
    await supabase.from("transactions").update({ order_id: order.id }).eq("id", insertedTx.id);
  } else if (!order) {
    console.error("Free checkout: order creation returned null; issuing tickets with order_id null for", reference);
  }

  // 11. Generate tickets (collision-safe codes + QR via issueTicket).
  for (let i = 0; i < quantity; i++) {
    // Resolve the holder for this ticket (defaults to the buyer).
    const holder = await resolveHolder(supabase, assignments[i], purchaser);

    const issuedTicket = await issueTicket(supabase, {
      eventId: event_id,
      row: {
        event_id,
        buyer_id: buyerId,
        ticket_type: { name: ticket_type_name, price: 0 },
        price_paid: 0,
        status: "active",
        registration_status: registrationStatus,
        order_id: order?.id ?? null,
        holder_id: holder.holder_id,
        holder_name: holder.holder_name,
        holder_email: holder.holder_email,
        registration: assignments[i]?.registration ?? {},
        departure_id: departureId,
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

  // The tickets now count as sold, so the temporary hold can go.
  await supabase.rpc("claim_ticket_reservation", { p_reference: reference });
  if (quote.couponCode) {
    await supabase.rpc("increment_coupon_usage", { coupon_code_param: quote.couponCode });
  }
  if (generatedTickets.length === 0) {
    return NextResponse.json({ error: "We couldn't issue your ticket. Please try again." }, { status: 500 });
  }

  // 11b. Pulse — auto-follow the organizer on the buyer's behalf (opt-out).
  await autoFollowOrganizer(supabase, buyerId, eventData?.organizer_id);

  // 11c. Amplify — record an attribution conversion for free tickets too (ticket
  // value is 0 → commission 0, but it still credits the affiliate's click→sale
  // funnel). Best-effort + idempotent; no-op when there is no ref. The free path
  // issues inline (no webhook), so we record here.
  try {
    let refCode: string | null = typeof body.ref === "string" && body.ref.trim() ? body.ref.trim() : null;
    if (!refCode) {
      try {
        refCode = (await cookies()).get("asikko_ref")?.value ?? null;
      } catch {
        refCode = null;
      }
    }
    if (refCode && insertedTx?.id) {
      await recordConversionAndNotify({
        code: refCode,
        subjectId: event_id,
        transactionId: insertedTx.id,
        buyerId: buyerId ?? null,
        ticketValue: 0,
        quantity: Number(quantity) || 1,
        eventEnd: eventData?.end_date ?? eventData?.start_date ?? null,
        eventTitle,
      });
    }
  } catch (amplifyErr) {
    console.error("Amplify free-checkout conversion recording failed (non-fatal):", amplifyErr);
  }

  // 12. Send buyer confirmation email
  const resend = new Resend(process.env.RESEND_API_KEY || 're_placeholder');
  const buyerEmail = email || "hello@asikko.com";

  // Buyer email depends on the registration decision:
  //  - approved  → PURCHASER receipt + HOLDER ticket emails (issue #8 split)
  //  - pending   → "request received, pending approval" (no meeting link)
  //  - waitlist  → "you're on the waitlist" (no meeting link)
  if (registrationStatus === "pending") {
    await sendRegistrationPendingEmail({
      to: buyerEmail,
      eventTitle,
      eventDate: eventDateText,
      eventLocation: eventLocationText,
      isVirtual,
      eventBannerUrl,
    });
  } else if (registrationStatus === "waitlist") {
    await sendRegistrationWaitlistEmail({
      to: buyerEmail,
      eventTitle,
      eventDate: eventDateText,
      eventLocation: eventLocationText,
      isVirtual,
      eventBannerUrl,
    });
  } else {
    // Approved free registration → receipt (₦0) to the purchaser + a holder
    // ticket email per distinct holder. For virtual events the join link is
    // surfaced on the venue line so holders still receive it.
    const holderVenueLine =
      isVirtual && virtualDetails?.link
        ? `Online${virtualDetails.password ? ` (passcode: ${virtualDetails.password})` : ""} — ${virtualDetails.link}`
        : eventLocationText;

    await sendPurchaserReceipt({
      to: email || null,
      purchaserName,
      orderNumber: order?.order_number ?? null,
      eventTitle,
      eventDate: eventDateText,
      lineItems: [{ name: ticket_type_name, quantity: Number(quantity) || 1, amount: 0 }],
      subtotal: 0,
      discount: 0,
      platformFee: 0,
      total: 0,
      ticketCount: Number(quantity) || 1,
    });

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
        eventVenue: holderVenueLine,
        orderNumber: order?.order_number ?? null,
        tickets: group.tickets,
        credentials,
        customMessage: eventData?.custom_message ?? null,
      });
    }
  }

  // 13. Send organizer notification email
  try {
    const organizerId = eventData?.organizer_id;
    if (organizerId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", organizerId)
        .single();

      // profiles has no email column — resolve the organizer email via auth.
      const { data: authUser } = await supabase.auth.admin.getUserById(organizerId);
      const organizerEmail = authUser?.user?.email;

      if (organizerEmail && registrationStatus === "pending") {
        // Pending request → ask the organizer to review/approve.
        await sendOrganizerPendingRequestEmail({
          to: organizerEmail,
          organizerName: profile?.full_name || undefined,
          eventTitle,
          buyerName: guest_name || "Valued Guest",
          buyerEmail,
          ticketTypeName: ticket_type_name,
          quantity: quantity!,
        });
      } else if (organizerEmail && registrationStatus === "approved") {
        const buyerName = guest_name || "Valued Guest";
        const organizerEmailHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Ticket Claimed!</title>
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
                  New Ticket Claimed!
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
                A new free ticket booking has been successfully confirmed for your event <strong>${eventTitle}</strong>. Here are the details of the registration:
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
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Total Paid:</strong> Free</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Reference:</strong> ${reference}</td>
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
                ASIKKO Partner Hub · Nigeria's ticketing OS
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
          subject: `[ASIKKO] New Free Ticket Claimed: ${eventTitle}`,
          html: organizerEmailHtml,
        });
      }
    }
  } catch (err) {
    console.error("Organizer notification failed in free checkout:", err);
  }

  // 14. Return success
  return NextResponse.json({ success: true, reference, registration_status: registrationStatus });
}
