import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { orderReference } from "@/lib/checkout/quote";
import { getRecurringSitePrice } from "@/lib/sites/price";
import { siteHasExpired } from "@/lib/sites/slots";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Renew a route website for another year. Returns a payment reference, the same
 * shape as the first purchase, so the existing payment page handles it.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);

  const admin = adminSupabase();
  const { data: site } = await admin
    .from("event_sites")
    .select("id, paid_at, plan")
    .eq("event_id", owned.event.id)
    .maybeSingle();
  if (!site?.paid_at || site.plan !== "recurring") {
    return fail("Only route websites can be renewed for a year.", 402);
  }
  if (siteHasExpired(owned.event)) {
    return fail("This route ended more than 60 days ago, so its website can't be renewed.");
  }

  const amount = await getRecurringSitePrice(admin);
  const reference = orderReference("WEB");
  const { error } = await admin.from("transactions").insert({
    reference,
    buyer_id: owned.userId,
    // Asikko revenue, never the organizer's balance.
    event_id: null,
    amount,
    platform_fee: amount,
    vendor_net: 0,
    status: "pending",
    payment_channel: JSON.stringify({
      is_site_purchase: true,
      is_renewal: true,
      plan: "recurring",
      site_id: site.id,
      email: owned.email,
      user_id: owned.userId,
      event_title: owned.event.title,
      title: "Route website renewal (1 year)",
      detail: owned.event.title,
      return_path: `/organizer/events/${owned.event.id}/website`,
    }),
  });
  if (error) {
    console.error("Site renewal transaction failed:", error);
    return fail("Couldn't start the renewal. Please try again.", 500);
  }
  return NextResponse.json({ reference });
}
