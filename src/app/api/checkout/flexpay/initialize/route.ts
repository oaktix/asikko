/**
 * FlexPay checkout initialization.
 *
 * Handles BOTH the first (reservation) payment and any subsequent "continue"
 * payment. Login is mandatory (no guests). The plan itself is created in the
 * webhook on first successful payment, so abandoned checkouts never reserve
 * inventory. Here we only validate, price, and create the pending transaction
 * Bachs will charge.
 */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { validatePaymentAmount, round2 } from "@/lib/flexpay/engine";
import { IN_PROGRESS_STATUSES, MIN_FIRST_PAYMENT_PCT } from "@/lib/flexpay/constants";
import { MIN_PAYMENT, chargeFor, resolvePlatformFeePercent } from "@/lib/fees";
import { CheckoutError, parseQuantity, reserveInventory } from "@/lib/checkout/quote";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { event_id, ticket_type_name, quantity, amount, plan_id, terms_accepted, ref, assignments } = body;

    // Amplify attribution: explicit `ref` body field, falling back to the
    // `asikko_ref` cookie (set by middleware on `?ref=` links).
    let refCode: string | null = typeof ref === "string" && ref.trim() ? ref.trim() : null;
    if (!refCode) {
      try {
        refCode = (await cookies()).get("asikko_ref")?.value ?? null;
      } catch {
        refCode = null;
      }
    }

    // 1. Require an authenticated user (FlexPay is login-only).
    const userClient = await createServerClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Please log in to use Asikko FlexPay." }, { status: 401 });
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseSecretKey(),
    );

    const buyerEmail = (user.email ?? "").toLowerCase();
    // Goes towards the ticket. Bachs's fee is added on top of each payment.
    const payingNow = round2(Number(amount));
    const charged = chargeFor(payingNow);
    if (payingNow > 0 && charged < MIN_PAYMENT) {
      return NextResponse.json({ error: `The smallest payment we can take is ₦${MIN_PAYMENT}.` }, { status: 400 });
    }

    // =====================================================================
    // CONTINUE PAYMENT — an existing plan
    // =====================================================================
    if (plan_id) {
      const { data: plan } = await supabase
        .from("payment_plans")
        .select("*")
        .eq("id", plan_id)
        .maybeSingle();

      if (!plan || plan.user_id !== user.id) {
        return NextResponse.json({ error: "Payment plan not found." }, { status: 404 });
      }
      if (!IN_PROGRESS_STATUSES.includes(plan.status)) {
        return NextResponse.json({ error: "This plan can no longer accept payments." }, { status: 400 });
      }
      if (new Date(plan.deadline) <= new Date()) {
        return NextResponse.json({ error: "The event has started — this plan has expired." }, { status: 400 });
      }

      const validation = validatePaymentAmount({
        amount: payingNow,
        total: Number(plan.total_amount),
        alreadyPaid: Number(plan.amount_paid),
        isFirst: false,
      });
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }

      const feeRatio = Number(plan.total_amount) > 0 ? Number(plan.platform_fee_total) / Number(plan.total_amount) : 0;
      const platformPortion = round2(payingNow * feeRatio);
      const organizerPortion = round2(payingNow - platformPortion);

      const reference = `FLX-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const metadata = {
        email: buyerEmail,
        ticket_type_name: plan.metadata?.ticket_type_name,
        quantity: plan.metadata?.quantity,
        user_id: user.id,
        is_flexpay: true,
        plan_id: plan.id,
      };

      const { error: txError } = await supabase.from("transactions").insert({
        reference,
        buyer_id: user.id,
        event_id: plan.subject_id,
        amount: charged,
        processing_fee: round2(charged - payingNow),
        provider: "bachs",
        platform_fee: platformPortion,
        vendor_net: organizerPortion,
        status: "pending",
        settlement_status: "held",
        payment_plan_id: plan.id,
        payment_channel: JSON.stringify(metadata),
      });
      if (txError) {
        console.error("FlexPay continue tx error:", txError);
        return NextResponse.json({ error: txError.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, reference, amount: charged });
    }

    // =====================================================================
    // FIRST PAYMENT — reserve the ticket
    // =====================================================================
    if (!event_id || !ticket_type_name || !quantity) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    parseQuantity(quantity);
    if (!terms_accepted) {
      return NextResponse.json({ error: "Please accept the FlexPay Terms to continue." }, { status: 400 });
    }

    const { data: event } = await supabase.from("events").select("*").eq("id", event_id).maybeSingle();
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 400 });
    }
    if (event.status !== "published" || event.deleted_at) {
      return NextResponse.json({ error: "Registration isn't open for this event." }, { status: 400 });
    }
    if (Number(quantity) > Math.max(1, Number(event.order_max) || 10)) {
      return NextResponse.json({ error: "That's more tickets than this event allows per order." }, { status: 400 });
    }
    if (event.allow_flexpay === false) {
      return NextResponse.json({ error: "FlexPay isn't available for this event." }, { status: 400 });
    }
    // Installments reserve stock on the event's own tiers. Route departures are
    // sold per departure, so they can't use this path yet.
    if (event.has_departures) {
      return NextResponse.json({ error: "Pay-in-installments isn't available for departures yet." }, { status: 400 });
    }
    if (new Date(event.start_date) <= new Date()) {
      return NextResponse.json({ error: "This event has already started." }, { status: 400 });
    }

    const tier = (event.ticket_types || []).find((t: { name: string }) => t.name === ticket_type_name);
    if (!tier) {
      return NextResponse.json({ error: "Selected ticket tier does not exist for this event" }, { status: 400 });
    }
    if (tier.is_closed) {
      return NextResponse.json({ error: "This ticket tier is sold out" }, { status: 400 });
    }
    // FlexPay applies to paid tickets only. Gate on the actual ticket price, not the
    // event.pricing_type column (which is currently unset/null on events) — this matches
    // the client, which surfaces FlexPay whenever the ticket price is > 0.
    if (!(Number(tier.price) > 0) && !(Number(tier.early_bird_price) > 0)) {
      return NextResponse.json({ error: "FlexPay is only available for paid tickets." }, { status: 400 });
    }

    // Capacity: sold tickets + reserved (in-progress) FlexPay plans.
    const { count: soldCount } = await supabase
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("event_id", event_id)
      .in("status", ["active", "used"])
      .filter("ticket_type->>name", "eq", ticket_type_name);

    const { data: reservedData } = await supabase.rpc("flexpay_reserved_count", {
      p_event_id: event_id,
      p_ticket_type_name: ticket_type_name,
    });
    const reservedCount = Number(reservedData ?? 0);
    const currentTaken = (soldCount || 0) + reservedCount;

    if (tier.capacity !== undefined && tier.capacity !== null && Number(tier.capacity) > 0) {
      const remaining = Number(tier.capacity) - currentTaken;
      if (Number(quantity) > remaining) {
        return NextResponse.json(
          { error: `Not enough tickets remaining. Only ${Math.max(0, remaining)} left.` },
          { status: 400 },
        );
      }
    }

    // Per-ticket-type FlexPay availability (first-payment path only).
    // 1) Tier explicitly opted out of FlexPay (even if event-level allow_flexpay is true).
    if (tier.flexpay_enabled === false) {
      return NextResponse.json(
        {
          error: "flexpay_unavailable",
          message: "FlexPay is no longer available for this ticket type. Please continue with full payment.",
        },
        { status: 409 },
      );
    }
    // 2) Per-type allocation cap. null/undefined = unlimited (backward compatible).
    if (typeof tier.flexpay_allocation === "number") {
      const { data: allocUsedData } = await supabase.rpc("flexpay_allocation_used", {
        p_event_id: event_id,
        p_ticket_type_name: ticket_type_name,
      });
      const allocationUsed = Number(allocUsedData ?? 0);
      if (allocationUsed + Number(quantity) > tier.flexpay_allocation) {
        return NextResponse.json(
          {
            error: "flexpay_unavailable",
            message: "FlexPay is no longer available for this ticket type. Please continue with full payment.",
          },
          { status: 409 },
        );
      }
    }

    // Effective price (respect early bird), then full grand total incl. platform fee.
    let effectivePrice = Number(tier.price);
    const now = new Date();
    const isEarlyBirdConfigured = tier.early_bird_price !== undefined && tier.early_bird_price !== null;
    const isExpiredByDate = tier.early_bird_until ? new Date(tier.early_bird_until) < now : false;
    const hasCapacityLeft = tier.early_bird_capacity ? currentTaken < tier.early_bird_capacity : true;
    if (isEarlyBirdConfigured && !isExpiredByDate && hasCapacityLeft) {
      effectivePrice = Number(tier.early_bird_price);
    }

    const subtotal = effectivePrice * Number(quantity);

    // Platform fee (same config + absorb_fees rules as the full-payment path).
    const absorbFees = event.absorb_fees || false;
    let zeroFeeMode = false;
    let defaultFeePercent: number | undefined;
    const { data: configData } = await supabase
      .from("system_configurations")
      .select("value")
      .eq("key", "platform_markup")
      .maybeSingle();
    if (configData?.value) {
      const val = configData.value as { percentage?: number; zero_fee_mode?: boolean };
      defaultFeePercent = val.percentage;
      zeroFeeMode = val.zero_fee_mode ?? false;
    }
    // Precedence: zero_fee_mode > admin-set per-event override > global default.
    const platformFeePercent = resolvePlatformFeePercent(
      (event as { commission_percent?: number | null }).commission_percent,
      { percentage: defaultFeePercent, zero_fee_mode: zeroFeeMode }
    );

    const F = platformFeePercent / 100;
    let platformFeeTotal = 0;
    let grandTotal = subtotal;
    if (F > 0) {
      if (absorbFees) {
        grandTotal = subtotal;
        platformFeeTotal = subtotal * F;
      } else {
        platformFeeTotal = subtotal * F;
        grandTotal = subtotal + platformFeeTotal;
      }
    }
    grandTotal = round2(grandTotal);
    platformFeeTotal = round2(platformFeeTotal);

    // Validate the reservation amount (>= 30%).
    const validation = validatePaymentAmount({
      amount: payingNow,
      total: grandTotal,
      alreadyPaid: 0,
      isFirst: true,
    });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const feeRatio = grandTotal > 0 ? platformFeeTotal / grandTotal : 0;
    const platformPortion = round2(payingNow * feeRatio);
    const organizerPortion = round2(payingNow - platformPortion);

    const reference = `FLX-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const metadata = {
      email: buyerEmail,
      ticket_type_name,
      quantity: Number(quantity),
      user_id: user.id,
      is_flexpay: true,
      plan_id: null,
      flexpay: {
        total_amount: grandTotal,
        platform_fee_total: platformFeeTotal,
        deadline: event.start_date,
        beneficiary_id: event.organizer_id,
        terms_accepted: true,
        min_first_payment: round2(grandTotal * MIN_FIRST_PAYMENT_PCT),
        event_slug: event.slug,
        event_title: event.title,
        event_banner: event.featured_image ?? null,
        // Amplify attribution carried into the plan; recorded only on full payment.
        ref: refCode,
        ticket_value: round2(subtotal),
        event_end: event.start_date,
        // Orders (issue #8): per-ticket holder assignments ride on the flexpay
        // metadata so the webhook can copy them onto the plan; the FlexPay ticket
        // adapter reads plan.metadata.assignments when issuing on full payment.
        ...(Array.isArray(assignments) ? { assignments } : {}),
      },
    };

    await reserveInventory(supabase, {
      eventId: event_id,
      tierName: ticket_type_name,
      quantity: Number(quantity),
      reference,
    });

    const { error: txError } = await supabase.from("transactions").insert({
      reference,
      buyer_id: user.id,
      event_id,
      amount: charged,
      processing_fee: round2(charged - payingNow),
      provider: "bachs",
      platform_fee: platformPortion,
      vendor_net: organizerPortion,
      status: "pending",
      settlement_status: "held",
      payment_channel: JSON.stringify(metadata),
    });
    if (txError) {
      console.error("FlexPay first tx error:", txError);
      return NextResponse.json({ error: txError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      reference,
      amount: charged,
      total: grandTotal,
      min_first_payment: round2(grandTotal * MIN_FIRST_PAYMENT_PCT),
    });
  } catch (err: unknown) {
    if (err instanceof CheckoutError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("FlexPay initialize error:", err);
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
