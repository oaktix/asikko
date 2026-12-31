import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { orderReference } from "@/lib/checkout/quote";
import { chargeFor } from "@/lib/fees";
import { getRecurringSitePrice, getSitePrice } from "@/lib/sites/price";
import { getSlotUsage, siteHasExpired } from "@/lib/sites/slots";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Renew a website: a route website for another year, an event website for 60 days. Returns a payment reference, the same
 * shape as the first purchase, so the existing payment page handles it.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);

  const admin = adminSupabase();
  const { data: site } = await admin
    .from("event_sites")
    .select("id, paid_at, plan, published_at")
    .eq("event_id", owned.event.id)
    .maybeSingle();
  if (!site?.paid_at) return fail("Publish this website first. You can renew it after that.", 402);
  const recurring = site.plan === "recurring";
  if (recurring && siteHasExpired(owned.event)) {
    return fail("This route ended more than 60 days ago, so its website can't be renewed.");
  }

  // An offline website needs a free place to come back to.
  if (!site.published_at) {
    const usage = await getSlotUsage(admin, owned.userId);
    if (!usage) return fail("Renewals aren't available right now. You haven't been charged.", 503);
    if (usage.free === 0) return fail("All website places are taken right now, so you haven't been charged. Please try again later.", 409);
  }

  const price = recurring ? await getRecurringSitePrice(admin) : await getSitePrice(admin);
  const amount = chargeFor(price);
  const reference = orderReference("WEB");
  const { error } = await admin.from("transactions").insert({
    reference,
    buyer_id: owned.userId,
    // Asikko revenue, never the organizer's balance.
    event_id: null,
    amount,
    platform_fee: price,
    processing_fee: amount - price,
    provider: "bachs",
    vendor_net: 0,
    status: "pending",
    payment_channel: JSON.stringify({
      is_site_purchase: true,
      is_renewal: true,
      plan: recurring ? "recurring" : "event",
      site_id: site.id,
      email: owned.email,
      user_id: owned.userId,
      event_title: owned.event.title,
      title: recurring ? "Route website renewal (1 year)" : "Event website renewal (60 days)",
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
