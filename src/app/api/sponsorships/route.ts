import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { CheckoutError, checkoutErrorResponse, orderReference, quoteTickets, reserveInventory } from "@/lib/checkout/quote";

const MAX_SEATS = 500;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** Start a sponsorship: hold the seats and create the payment. */
export async function POST(req: Request) {
  try {
    const {
      data: { user },
    } = await (await createClient()).auth.getUser();
    if (!user?.email) throw new CheckoutError("Please log in to sponsor tickets.", 401);

    const body = await req.json();
    const sponsorName = String(body.sponsor_name ?? "").trim().slice(0, 80);
    const message = String(body.message ?? "").trim().slice(0, 300) || null;
    if (!sponsorName) throw new CheckoutError("Add the name people will see.");
    if (body.accept_terms !== true) throw new CheckoutError("Please confirm you understand how unclaimed tickets work.");

    const admin = adminSupabase();
    const quote = await quoteTickets(admin, {
      eventId: String(body.event_id ?? ""),
      tierName: String(body.tier_name ?? ""),
      quantity: body.quantity,
      maxQuantity: MAX_SEATS,
    });
    if (new Date(quote.event.start_date) <= new Date()) throw new CheckoutError("This event has already started.");
    if (quote.total <= 0) throw new CheckoutError("These tickets are already free.");

    const reference = orderReference("SPN");
    await reserveInventory(admin, {
      eventId: quote.event.id,
      tierName: quote.tier.name,
      quantity: quote.quantity,
      reference,
    });

    const base = slugify(String(body.slug || sponsorName)) || "gift";
    let sponsorshipId: string | null = null;
    for (let i = 0; i < 4 && !sponsorshipId; i++) {
      const slug = i === 0 && base.length >= 3 ? base : `${base}-${crypto.randomUUID().slice(0, 6)}`;
      const { data, error } = await admin
        .from("ticket_sponsorships")
        .insert({
          event_id: quote.event.id,
          sponsor_id: user.id,
          sponsor_name: sponsorName,
          message,
          slug,
          tier_name: quote.tier.name,
          quantity: quote.quantity,
          reference,
        })
        .select("id")
        .single();
      if (error && error.code !== "23505") throw new Error(error.message);
      sponsorshipId = data?.id ?? null;
    }
    if (!sponsorshipId) throw new CheckoutError("That link is taken. Try another.");

    const { error } = await admin.from("transactions").insert({
      reference,
      buyer_id: user.id,
      event_id: quote.event.id,
      amount: quote.total,
      platform_fee: quote.platformFee,
      processing_fee: quote.processingFee,
      provider: "bachs",
      vendor_net: quote.vendorNet,
      status: "pending",
      payment_channel: JSON.stringify({
        is_sponsorship: true,
        sponsorship_id: sponsorshipId,
        email: user.email.toLowerCase(),
        guest_name: sponsorName,
        user_id: user.id,
        ticket_type_name: quote.tier.name,
        quantity: quote.quantity,
        title: `Sponsor tickets for ${quote.event.title}`,
        detail: `${quote.quantity} x ${quote.tier.name}`,
        return_path: "/dashboard/sponsorships",
      }),
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true, reference });
  } catch (err) {
    const { error, status } = checkoutErrorResponse(err);
    return NextResponse.json({ error }, { status });
  }
}
