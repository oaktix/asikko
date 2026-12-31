import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { orderReference } from "@/lib/checkout/quote";
import { chargeFor } from "@/lib/fees";
import { subdomainProblem } from "@/lib/sites/domain";
import { applyTemplate, siteSchema, startingTemplate } from "@/lib/sites/content";
import { getRecurringSitePrice, getSitePrice } from "@/lib/sites/price";
import { registerSubdomain, releaseSubdomain } from "@/lib/sites/vercel";
import { getSlotUsage, siteHasExpired, siteIsExpired } from "@/lib/sites/slots";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Choose an address and start the one-time payment. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const subdomain = String(body.subdomain ?? "").trim().toLowerCase();
  const problem = subdomainProblem(subdomain);
  if (problem) return fail(problem);

  const admin = adminSupabase();
  const { data: site } = await admin.from("event_sites").select("id, paid_at, subdomain").eq("event_id", owned.event.id).maybeSingle();
  if (site?.paid_at && site.subdomain) return fail("This event's website is already paid for.");

  if (siteHasExpired(owned.event)) return fail("This event ended more than 60 days ago, so its website can't go online.");

  // Never take payment for a website that couldn't go online.
  if (!site?.paid_at) {
    const usage = await getSlotUsage(admin, owned.userId);
    if (!usage) return fail("Publishing isn't available right now. Your draft is saved, and you haven't been charged.", 503);
    if (usage.free === 0) return fail("All website places are taken right now. Your draft is saved, and you haven't been charged. Please try again later.", 409);
  }

  // An address someone chose but never paid for shouldn't be blocked for good.
  // They keep their draft and simply choose again.
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  await admin
    .from("event_sites")
    .update({ subdomain: null })
    .eq("subdomain", subdomain)
    .is("paid_at", null)
    .neq("event_id", owned.event.id)
    .lt("updated_at", dayAgo);

  const { data: saved, error } = site
    ? await admin
        .from("event_sites")
        .update({ subdomain, updated_at: new Date().toISOString() })
        .eq("id", site.id)
        .select("id")
        .single()
    : await admin
        .from("event_sites")
        .insert({ event_id: owned.event.id, subdomain, draft: applyTemplate(startingTemplate(owned.event), owned.event) })
        .select("id")
        .single();
  if (error?.code === "23505") return fail("That address is taken. Try another.", 409);
  if (error || !saved) {
    console.error("Site save failed:", error);
    return fail("Couldn't start your website. Please try again.", 500);
  }

  // Paid, but the address was released while the payment was still going through.
  if (site?.paid_at) return NextResponse.json({ success: true });

  // Route events (with departures) buy the one-year plan. The client never picks it.
  const recurring = owned.event.has_departures === true;
  const price = recurring ? await getRecurringSitePrice(admin) : await getSitePrice(admin);
  const amount = chargeFor(price);
  const reference = orderReference("WEB");
  const { error: txError } = await admin.from("transactions").insert({
    reference,
    buyer_id: owned.userId,
    // No event and no vendor_net: this is Asikko revenue, never organizer balance.
    event_id: null,
    amount,
    platform_fee: price,
    processing_fee: amount - price,
    provider: "bachs",
    vendor_net: 0,
    status: "pending",
    payment_channel: JSON.stringify({
      is_site_purchase: true,
      plan: recurring ? "recurring" : "event",
      site_id: saved.id,
      email: owned.email,
      user_id: owned.userId,
      event_title: owned.event.title,
      title: recurring ? "Route website (1 year)" : "Event website",
      detail: owned.event.title,
      return_path: `/organizer/events/${owned.event.id}/website`,
    }),
  });
  if (txError) {
    console.error("Site transaction failed:", txError);
    return fail("Couldn't start the payment. Please try again.", 500);
  }
  return NextResponse.json({ reference });
}

/**
 * Delete a website's content and take it offline. The row stays, with its
 * payment and paid address, so a payment that lands late still unlocks it.
 */
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const admin = adminSupabase();
  const { data: site, error: lookupError } = await admin
    .from("event_sites")
    .select("id, subdomain, published_at")
    .eq("event_id", owned.event.id)
    .maybeSingle();
  if (lookupError) return fail("Couldn't delete. Please try again.", 500);
  if (!site) return fail("There's no website to delete.", 404);

  const { error } = await admin
    .from("event_sites")
    .update({ draft: {}, published: null, published_at: null, updated_at: new Date().toISOString() })
    .eq("id", site.id);
  if (error) {
    console.error("Site delete failed:", error);
    return fail("Couldn't delete. Please try again.", 500);
  }
  // Free an address nobody has paid for. Checked in the update, in case a payment just landed.
  await admin.from("event_sites").update({ subdomain: null }).eq("id", site.id).is("paid_at", null);
  if (site.published_at && site.subdomain) await releaseSubdomain(site.subdomain);
  return NextResponse.json({ success: true });
}

/** Save a draft (free), or publish and unpublish (paid websites only). */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const admin = adminSupabase();
  const { data: site } = await admin
    .from("event_sites")
    .select("id, subdomain, paid_at, plan, entitlement_until")
    .eq("event_id", owned.event.id)
    .maybeSingle();
  const publish = body.action === "publish";
  if (publish && !(site?.paid_at && site.subdomain)) return fail("Pay for this website to publish it.", 402);

  if (publish && site && siteIsExpired(site, owned.event)) {
    return fail(
      site.plan === "recurring"
        ? "Your route website's year has run out. Renew it to put it back online."
        : "This website's time has ended. Renew it to put it back online.",
    );
  }

  const now = new Date().toISOString();
  if (body.action === "unpublish") {
    if (!site) return fail("There's nothing to unpublish.");
    const { error } = await admin.from("event_sites").update({ published: null, published_at: null, updated_at: now }).eq("id", site.id);
    if (error) return fail("Couldn't unpublish. Please try again.", 500);
    if (site.subdomain) await releaseSubdomain(site.subdomain);
    return NextResponse.json({ success: true });
  }

  const parsed = siteSchema.safeParse(body.content);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your content and try again.");
  const values = { draft: parsed.data, updated_at: now, ...(publish ? { published: parsed.data, published_at: now } : {}) };
  const { error } = site
    ? await admin.from("event_sites").update(values).eq("id", site.id)
    : await admin.from("event_sites").insert({ event_id: owned.event.id, ...values });
  if (error) {
    console.error("Site update failed:", error);
    return fail("Couldn't save. Please try again.", 500);
  }
  const domain = publish && site?.subdomain ? await registerSubdomain(site.subdomain) : null;
  return NextResponse.json({ success: true, domain });
}
