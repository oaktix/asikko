import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  CheckoutError,
  EMAIL_RE,
  checkoutErrorResponse,
  orderReference,
  quoteTickets,
  reserveInventory,
  resolveEmbed,
} from "@/lib/checkout/quote";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { event_id, ticket_type_name, quantity, guest_name, coupon_code, ref, assignments, departure_id } = body;

    // Identity comes from the session, never from the request body.
    const {
      data: { user },
    } = await (await createClient()).auth.getUser();
    const email = String(body.email || user?.email || "").trim().toLowerCase();

    if (!event_id || !ticket_type_name) throw new CheckoutError("Missing required fields");
    if (!EMAIL_RE.test(email)) throw new CheckoutError("Enter a valid email address.");

    const admin = adminSupabase();
    const embedId = await resolveEmbed(admin, body.embed_id, event_id);
    const reference = orderReference("TX", body.request_id);
    const findExisting = async () => {
      const { data } = await admin
        .from("transactions")
        .select("amount, event_id, status")
        .eq("reference", reference)
        .maybeSingle();
      return data?.event_id === event_id ? data : null;
    };
    const existing = body.request_id ? await findExisting() : null;
    if (existing) return NextResponse.json({ success: true, reference, amount: Number(existing.amount) });

    const quote = await quoteTickets(admin, {
      eventId: event_id,
      tierName: ticket_type_name,
      quantity,
      couponCode: coupon_code,
      departureId: departure_id,
    });
    if (quote.total <= 0) throw new CheckoutError("This order is free. Please claim it without payment.");

    await reserveInventory(admin, {
      eventId: event_id,
      tierName: ticket_type_name,
      quantity: quote.quantity,
      reference,
      departureId: quote.departureId,
    });

    // Amplify attribution: explicit `ref`, else the cookie set on `?ref=` links.
    const refCode =
      (typeof ref === "string" && ref.trim()) || (await cookies()).get("asikko_ref")?.value || null;

    const { error } = await admin.from("transactions").insert({
      reference,
      buyer_id: user?.id ?? null,
      event_id,
      amount: quote.total,
      platform_fee: quote.platformFee,
      processing_fee: quote.processingFee,
      provider: "bachs",
      vendor_net: quote.vendorNet,
      status: "pending",
      source_embed_id: embedId,
      coupon_code: quote.couponCode,
      discount_amount: quote.discount,
      departure_id: quote.departureId,
      // Read back by the webhook to issue tickets.
      payment_channel: JSON.stringify({
        email,
        ticket_type_name,
        quantity: quote.quantity,
        guest_name: guest_name || null,
        user_id: user?.id ?? null,
        ref: refCode,
        ticket_value: quote.ticketValue,
        departure_id: quote.departureId,
        ...(Array.isArray(assignments) ? { assignments } : {}),
      }),
    });
    if (error?.code === "23505") {
      const winner = await findExisting();
      if (winner) return NextResponse.json({ success: true, reference, amount: Number(winner.amount) });
    }
    if (error) throw new Error(error.message);

    return NextResponse.json({ success: true, reference, amount: quote.total });
  } catch (err) {
    const { error, status } = checkoutErrorResponse(err);
    return NextResponse.json({ error }, { status });
  }
}
