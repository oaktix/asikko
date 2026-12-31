import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/checkout/public-form";
import { HOLD_MINUTES } from "@/lib/checkout/quote";
import { createCheckout } from "@/lib/payments/bachs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const EXPIRED = "This payment has expired. Please go back and start again.";

/** The Bachs payment page for an order that has already been priced and saved. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const reference = String(body.reference ?? "");
  const admin = adminSupabase();
  const { data: tx, error } = await admin
    .from("transactions")
    .select("id, reference, amount, status, provider, checkout_url, checkout_expires_at, payment_channel")
    .eq("reference", reference)
    .maybeSingle();
  if (error) {
    console.error("Checkout session lookup failed:", reference, error.message);
    return fail("Couldn't open the payment page. Please try again.", 500);
  }
  if (!tx) return fail("Order not found.", 404);
  if (tx.status === "success") return NextResponse.json({ paid: true });
  if (tx.status !== "pending" || tx.provider !== "bachs") return fail(EXPIRED, 410);
  if (tx.checkout_url) {
    return new Date(tx.checkout_expires_at) > new Date() ? NextResponse.json({ checkout_url: tx.checkout_url }) : fail(EXPIRED, 410);
  }

  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(tx.payment_channel ?? "{}");
  } catch {
    // Bachs asks the buyer for their details instead.
  }
  try {
    const checkout = await createCheckout({
      reference: tx.reference,
      amount: Number(tx.amount),
      email: String(meta.rider_email ?? meta.email ?? "") || null,
      name: String(meta.rider_name ?? meta.guest_name ?? "") || null,
      returnUrl: `${siteUrl()}/pay/${tx.reference}`,
      // Websites hold no stock, so there's no hurry to pay.
      minutes: meta.is_site_purchase ? 1440 : HOLD_MINUTES,
    });
    const { error: saveError } = await admin
      .from("transactions")
      .update({ checkout_id: checkout.checkout_id, checkout_url: checkout.checkout_url, checkout_expires_at: checkout.expires_at })
      .eq("id", tx.id);
    if (saveError) throw new Error(saveError.message);
    return NextResponse.json({ checkout_url: checkout.checkout_url });
  } catch (err) {
    console.error("Bachs checkout could not be opened:", reference, err);
    return fail("Couldn't open the payment page. You haven't been charged. Please try again.", 502);
  }
}
