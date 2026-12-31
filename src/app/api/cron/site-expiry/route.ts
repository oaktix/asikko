/**
 * Event website expiry, daily. Two plans, two rules:
 *  - event websites go offline 60 days after the event ends, or later if renewed (warned 7 days before);
 *  - route websites go offline when their paid year ends (warned 14 days before).
 * Organizers are always emailed first, and their draft is kept.
 */
import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { adminSupabase } from "@/lib/supabase/admin";
import { registrationShell, sendEmail } from "@/lib/email";
import { esc } from "@/lib/html";
import { eventDate } from "@/lib/event-time";
import { sitesRootDomain } from "@/lib/sites/domain";
import { releaseSubdomain } from "@/lib/sites/vercel";
import {
  DAY_MS,
  RECURRING_WARNING_DAYS,
  SITE_DAYS_AFTER_EVENT,
  SITE_WARNING_DAYS,
  siteExpiresAt,
} from "@/lib/sites/slots";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const SELECT = "id, subdomain, plan, entitlement_until, expiry_warned_at, events!inner(title, end_date, start_date, organizer_id)";

type SiteRow = {
  id: string;
  subdomain: string | null;
  plan: string | null;
  entitlement_until: string | null;
  expiry_warned_at: string | null;
  events: { title: string; end_date: string | null; start_date: string; organizer_id: string } | { title: string; end_date: string | null; start_date: string; organizer_id: string }[];
};

export const GET = monitored("site-expiry", run);

async function run(req: Request) {
  if (!isCronAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = adminSupabase();
  const now = Date.now();

  // Event websites: their event ended long enough ago to be inside the warning window.
  const eventWarnFrom = new Date(now - (SITE_DAYS_AFTER_EVENT - SITE_WARNING_DAYS) * DAY_MS).toISOString();
  const { data: eventRows, error: eventError } = await admin
    .from("event_sites")
    .select(SELECT)
    .not("published_at", "is", null)
    .neq("plan", "recurring")
    .lt("events.end_date", eventWarnFrom)
    // Renewed websites wait for their new end date.
    .or(`entitlement_until.is.null,entitlement_until.lt.${new Date(now + SITE_WARNING_DAYS * DAY_MS).toISOString()}`)
    .limit(100);

  // Route websites: their paid year is inside the warning window.
  const recurringWarnTo = new Date(now + RECURRING_WARNING_DAYS * DAY_MS).toISOString();
  const { data: recurringRows, error: recurringError } = await admin
    .from("event_sites")
    .select(SELECT)
    .not("published_at", "is", null)
    .eq("plan", "recurring")
    .lt("entitlement_until", recurringWarnTo)
    .limit(100);

  if (eventError || recurringError) {
    console.error("Site expiry lookup failed:", eventError ?? recurringError);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }

  let warned = 0;
  let expired = 0;
  for (const site of [...(eventRows ?? []), ...(recurringRows ?? [])] as SiteRow[]) {
    const event = Array.isArray(site.events) ? site.events[0] : site.events;
    const recurring = site.plan === "recurring";
    const ended = new Date(event.end_date ?? event.start_date).getTime();
    const expiresAt = siteExpiresAt(site, event)?.getTime() ?? 0;
    const leadDays = recurring ? RECURRING_WARNING_DAYS : SITE_WARNING_DAYS;
    const warnedAt = site.expiry_warned_at ? new Date(site.expiry_warned_at).getTime() : 0;
    // For event sites, a warning sent before the event moved to a new date doesn't count.
    const needsWarning = recurring ? warnedAt === 0 : warnedAt < ended;

    if (needsWarning && now >= expiresAt - leadDays * DAY_MS) {
      const offline = new Date(Math.max(expiresAt, now + SITE_WARNING_DAYS * DAY_MS));
      const { data: auth } = await admin.auth.admin.getUserById(event.organizer_id);
      const to = auth?.user?.email;
      const sent =
        !to ||
        (await sendEmail(
          to,
          `Your website for ${event.title} goes offline on ${eventDate(offline)}`,
          registrationShell({
            emoji: "🌍",
            tagline: recurring ? "Route websites" : "Event websites",
            title: recurring ? "Your route website needs renewing" : "Your event website is finishing up",
            bodyHtml: recurring
              ? `
              <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">Keep your route online</h2>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">The website for <strong>${esc(event.title)}</strong> (${esc(site.subdomain ?? "")}.${esc(sitesRootDomain())}) is paid up until <strong>${eventDate(new Date(expiresAt))}</strong>. Renew it for another year from your Website page to keep it online.</p>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">Your content stays saved in your dashboard.</p>`
              : `
              <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">What a run</h2>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">Event websites stay online for ${SITE_DAYS_AFTER_EVENT} days after the event. The website for <strong>${esc(event.title)}</strong> (${esc(site.subdomain ?? "")}.${esc(sitesRootDomain())}) goes offline on <strong>${eventDate(offline)}</strong>.</p>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">Want to keep it up? Renew it for ${SITE_DAYS_AFTER_EVENT} more days from Websites &amp; Embeds. Otherwise there's nothing to do, and your content stays saved.</p>`,
          }),
        ));
      if (!sent) continue; // Try again tomorrow; never go offline without telling them.
      await admin.from("event_sites").update({ expiry_warned_at: new Date(now).toISOString() }).eq("id", site.id);
      warned++;
      continue;
    }

    const due = Math.max(expiresAt, warnedAt + SITE_WARNING_DAYS * DAY_MS);
    if (now < due) continue;
    // Release the address first: if that fails, the site stays up and is retried.
    if (site.subdomain && !(await releaseSubdomain(site.subdomain))) continue;
    const { error: offlineError } = await admin
      .from("event_sites")
      .update({ published: null, published_at: null, expired_at: new Date(now).toISOString() })
      .eq("id", site.id);
    if (offlineError) console.error("Site expiry update failed:", site.id, offlineError);
    else expired++;
  }
  return NextResponse.json({ warned, expired });
}
