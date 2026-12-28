/**
 * Event website expiry, daily. Sites go offline 60 days after the event ends, which
 * frees their Vercel domain slot. Organizers are always emailed at least 7 days
 * before, and their draft is kept.
 */
import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { adminSupabase } from "@/lib/supabase/admin";
import { registrationShell, sendEmail } from "@/lib/email";
import { esc } from "@/lib/html";
import { eventDate } from "@/lib/event-time";
import { sitesRootDomain } from "@/lib/sites/domain";
import { releaseSubdomain } from "@/lib/sites/vercel";
import { DAY_MS, SITE_DAYS_AFTER_EVENT, SITE_WARNING_DAYS } from "@/lib/sites/slots";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = adminSupabase();
  const now = Date.now();
  const warnFrom = new Date(now - (SITE_DAYS_AFTER_EVENT - SITE_WARNING_DAYS) * DAY_MS).toISOString();

  const { data, error } = await admin
    .from("event_sites")
    .select("id, subdomain, expiry_warned_at, events!inner(title, end_date, organizer_id)")
    .not("published_at", "is", null)
    .lt("events.end_date", warnFrom)
    .limit(100);
  if (error) {
    console.error("Site expiry lookup failed:", error);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }

  let warned = 0;
  let expired = 0;
  for (const site of data ?? []) {
    const event = (Array.isArray(site.events) ? site.events[0] : site.events) as { title: string; end_date: string; organizer_id: string };
    const ended = new Date(event.end_date).getTime();
    // A warning sent before the event was moved to a new date doesn't count.
    const warnedAt = site.expiry_warned_at ? new Date(site.expiry_warned_at).getTime() : 0;

    if (warnedAt < ended) {
      const offline = new Date(Math.max(ended + SITE_DAYS_AFTER_EVENT * DAY_MS, now + SITE_WARNING_DAYS * DAY_MS));
      const { data: auth } = await admin.auth.admin.getUserById(event.organizer_id);
      const to = auth?.user?.email;
      const sent =
        !to ||
        (await sendEmail(
          to,
          `Your website for ${event.title} goes offline on ${eventDate(offline)}`,
          registrationShell({
            emoji: "🌍",
            tagline: "Event websites",
            title: "Your event website is finishing up",
            bodyHtml: `
              <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">What a run</h2>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">Event websites stay online for ${SITE_DAYS_AFTER_EVENT} days after the event. The website for <strong>${esc(event.title)}</strong> (${esc(site.subdomain)}.${esc(sitesRootDomain())}) goes offline on <strong>${eventDate(offline)}</strong>.</p>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;">There's nothing you need to do. Your content stays saved in your dashboard. If there's anything on the page your guests still need, now is a good time to share it.</p>`,
          }),
        ));
      if (!sent) continue; // Try again tomorrow; never go offline without telling them.
      await admin.from("event_sites").update({ expiry_warned_at: new Date(now).toISOString() }).eq("id", site.id);
      warned++;
      continue;
    }

    const due = Math.max(ended + SITE_DAYS_AFTER_EVENT * DAY_MS, warnedAt + SITE_WARNING_DAYS * DAY_MS);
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
