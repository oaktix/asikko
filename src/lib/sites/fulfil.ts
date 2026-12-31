import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { registrationShell, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/checkout/public-form";
import { esc } from "@/lib/html";
import { eventDate } from "@/lib/event-time";
import { DAY_MS, RECURRING_SITE_DAYS, SITE_DAYS_AFTER_EVENT, siteExpiresAt } from "@/lib/sites/slots";

/** Paid event website or route website: unlock it, or renew a route website. Safe to run again. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fulfilSitePurchase(supabase: SupabaseClient, tx: any, metadata: any): Promise<NextResponse> {
  const { error: txError } = await supabase
    .from("transactions")
    .update({ status: "success", paid_at: new Date().toISOString() })
    .eq("id", tx.id);
  if (txError) throw new Error(txError.message);

  if (metadata.is_renewal) return renewSite(supabase, tx, metadata);

  const now = new Date();
  const recurring = metadata.plan === "recurring";
  const { data: unlocked, error } = await supabase
    .from("event_sites")
    .update({
      paid_at: now.toISOString(),
      plan: recurring ? "recurring" : "event",
      entitlement_until: recurring ? new Date(now.getTime() + RECURRING_SITE_DAYS * DAY_MS).toISOString() : null,
      last_payment_reference: tx.reference,
    })
    .eq("id", metadata.site_id)
    .is("paid_at", null)
    .select("event_id");
  if (error) throw new Error(error.message);
  if (!unlocked?.length) {
    console.error("Website was already paid for, check for a double payment:", metadata.site_id, tx.reference);
    return NextResponse.json({ success: true, site: true });
  }

  const link = `${siteUrl()}/organizer/events/${unlocked[0].event_id}/website`;
  await sendEmail(
    metadata.email,
    "Your event website is ready to publish",
    registrationShell({
      emoji: "🌍",
      tagline: recurring ? "Route websites" : "Event websites",
      title: "Your website is unlocked",
      bodyHtml: `
        <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">One click to go</h2>
        <p style="font-size:14px;color:#7A7570;line-height:1.6;">Payment received. The website for <strong>${esc(metadata.event_title)}</strong> is paid for${recurring ? ", and it stays online for one year" : ""}. Open the editor and click Publish to put it online. You can keep editing it any time.</p>
        <p style="margin:20px 0;"><a href="${link}" style="display:inline-block;padding:14px 28px;background:#FF3D1F;color:#fff;font-weight:700;text-decoration:none;border-radius:12px;">Open the editor</a></p>`,
    }),
  );
  return NextResponse.json({ success: true, site: true });
}

/**
 * Renewal: add a year (routes) or 60 days (events) to the later of now or the current end. The same payment
 * reference is recorded on the site row in the same update, so a resumed
 * webhook never extends twice.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function renewSite(supabase: SupabaseClient, tx: any, metadata: any): Promise<NextResponse> {
  const { data: site, error } = await supabase
    .from("event_sites")
    .select("id, event_id, plan, published_at, entitlement_until, last_payment_reference, events!inner(title, start_date, end_date)")
    .eq("id", metadata.site_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!site) {
    console.error("Renewal paid for a website that no longer exists:", metadata.site_id, tx.reference);
    return NextResponse.json({ success: true, site: true });
  }
  if (site.last_payment_reference === tx.reference) {
    return NextResponse.json({ success: true, site: true });
  }

  const now = Date.now();
  const event = Array.isArray(site.events) ? site.events[0] : site.events;
  const recurring = site.plan === "recurring";
  const current = siteExpiresAt(site, event)?.getTime() ?? 0;
  const until = new Date(Math.max(now, current) + (recurring ? RECURRING_SITE_DAYS : SITE_DAYS_AFTER_EVENT) * DAY_MS).toISOString();

  const { data: renewed, error: updateError } = await supabase
    .from("event_sites")
    .update({ entitlement_until: until, last_payment_reference: tx.reference, expiry_warned_at: null, expired_at: null })
    .eq("id", site.id)
    .select("id");
  if (updateError) throw new Error(updateError.message);
  if (!renewed?.length) return NextResponse.json({ success: true, site: true });

  const title = event?.title ?? metadata.event_title ?? "your event";
  if (metadata.email) {
    await sendEmail(
      metadata.email,
      "Your website is renewed",
      registrationShell({
        emoji: "🌍",
        tagline: recurring ? "Route websites" : "Event websites",
        title: recurring ? "Renewed for another year" : "Renewed for 60 more days",
        bodyHtml: `
          <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">Thanks for renewing</h2>
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">The website for <strong>${esc(title)}</strong> ${site.published_at ? "stays online" : "is paid for"} until <strong>${eventDate(new Date(until))}</strong>.${site.published_at ? "" : " Open the editor and click Publish to put it back online."}</p>`,
      }),
    );
  }
  return NextResponse.json({ success: true, site: true });
}
