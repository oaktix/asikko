import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { CheckoutError, checkoutErrorResponse, couponDiscount, resolveCoupon } from "@/lib/checkout/quote";

/** Preview a coupon. Checkout re-validates it and computes the real discount. */
export async function POST(req: Request) {
  try {
    const { code, event_id, subtotal } = await req.json();
    if (typeof code !== "string" || !code.trim() || !event_id || !Number.isFinite(Number(subtotal))) {
      throw new CheckoutError("Missing required fields");
    }

    const admin = adminSupabase();
    const { data: event } = await admin
      .from("events")
      .select("id, organizer_id")
      .eq("id", event_id)
      .maybeSingle();
    if (!event) throw new CheckoutError("Event not found");

    const coupon = await resolveCoupon(admin, code, event);
    return NextResponse.json({
      success: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: Number(coupon.discount_value),
      },
      discount: couponDiscount(coupon, Number(subtotal)),
    });
  } catch (err) {
    const { error, status } = checkoutErrorResponse(err);
    return NextResponse.json({ error }, { status });
  }
}
