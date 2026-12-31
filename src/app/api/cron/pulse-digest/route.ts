/**
 * Asikko Pulse — Recommendation Digest Cron
 *
 * Runs weekly (Mondays 08:00). Emails a personalised "events picked for you"
 * digest to users who haven't opted out of recommendations.
 *
 * Idempotency / anti-spam:
 *  - Pre-filters to users with email_notifications.recommendations !== false.
 *  - Stamps email_notifications.last_digest_sent_at (ISO) after a successful
 *    send and skips anyone emailed within the last 6 days, so re-runs (or a
 *    manual trigger) never double-send within the cooldown window.
 *  - Skips users with fewer than 3 strong recommendations (no thin emails).
 *
 * Resilience: each user is wrapped in try/catch — one failure never aborts the
 * run. Individual failures never return a 500.
 */

import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { computeDiscoveryForUser } from "@/lib/pulse/discovery";
import { dispatchNotification } from "@/lib/notifications";
import { recommendationDigestEmail } from "@/lib/notifications/templates";

const USER_BATCH_LIMIT = 200;          // users processed per run
const MIN_RECS = 3;                    // don't send a thin email
const DIGEST_LIMIT = 6;                // recs requested per user
const COOLDOWN_DAYS = 6;               // skip if emailed within this window

export const GET = monitored("pulse-digest", run);

async function run(req: Request) {
  // Verify Vercel cron secret
  const authHeader = req.headers.get("authorization");
  if (!isCronAuthorized(authHeader)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey()
  );

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";
  const now = new Date();
  const cooldownCutoff = new Date(now.getTime() - COOLDOWN_DAYS * 24 * 60 * 60 * 1000);

  // 1. Candidate users: anyone whose recommendations pref isn't explicitly off.
  //    (Missing key === opted in.) The dispatcher re-checks this, but we
  //    pre-filter to avoid wasted discovery work.
  const { data: profiles, error: pErr } = await admin
    .from("profiles")
    .select("id, full_name, email_notifications")
    .or("email_notifications->>recommendations.is.null,email_notifications->>recommendations.neq.false")
    .limit(USER_BATCH_LIMIT);

  if (pErr) {
    console.error("Cron pulse-digest: failed to fetch profiles", pErr);
    return NextResponse.json({ error: pErr.message }, { status: 500 });
  }

  let processed = 0;
  let sent = 0;
  let skipped = 0;

  for (const profile of profiles ?? []) {
    processed++;
    try {
      const prefs = (profile.email_notifications ?? {}) as Record<string, unknown>;

      // Belt-and-braces: respect opt-out even if the SQL filter let one through.
      if (prefs.recommendations === false) {
        skipped++;
        continue;
      }

      // Cooldown: skip anyone emailed within the window.
      const lastSent = prefs.last_digest_sent_at;
      if (typeof lastSent === "string") {
        const lastSentDate = new Date(lastSent);
        if (!isNaN(lastSentDate.getTime()) && lastSentDate > cooldownCutoff) {
          skipped++;
          continue;
        }
      }

      // 2. Compute personalised recommendations.
      const scored = await computeDiscoveryForUser(profile.id, { limit: DIGEST_LIMIT });
      if (scored.length < MIN_RECS) {
        skipped++;
        continue;
      }

      // 3. Build the email.
      const events = scored.map((s) => {
        const ev = s.event ?? {};
        const dateStr = ev.start_date
          ? new Date(ev.start_date).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos",
              weekday: "short",
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : "Date to be announced";
        return {
          title: ev.title ?? "An event you'll love",
          date: dateStr,
          url: `${siteUrl}/events/${ev.slug ?? ev.id ?? ""}`,
          bannerUrl: ev.featured_image ?? undefined,
          reason: s.reasons?.[0] ?? "Recommended for you",
        };
      });

      const userName = (profile.full_name ?? "").split(" ")[0] ?? "";
      const html = recommendationDigestEmail({ userName, events });

      await dispatchNotification({
        userId: profile.id,
        type: "recommendation_digest",
        // Digest is an email-only channel — don't flood the in-app inbox weekly.
        channels: ["email"],
        payload: {
          subject: "Events picked for you ✨",
          title: "Your weekly picks",
          body: "We've handpicked a few events we think you'll love this week.",
          html,
          link: `${siteUrl}/discover`,
        },
      });

      // 4. Stamp last_digest_sent_at — merge so we never clobber other prefs.
      const { error: stampErr } = await admin
        .from("profiles")
        .update({
          email_notifications: { ...prefs, last_digest_sent_at: now.toISOString() },
        })
        .eq("id", profile.id);

      if (stampErr) {
        console.error(
          `Cron pulse-digest: failed to stamp last_digest_sent_at for ${profile.id}:`,
          stampErr.message
        );
      }

      sent++;
    } catch (err) {
      console.error(`Cron pulse-digest: failed for user ${profile.id}:`, err);
      // Individual failure never aborts the run.
    }
  }

  console.log(`Cron pulse-digest complete — processed ${processed}, sent ${sent}, skipped ${skipped}`);
  return NextResponse.json({ processed, sent, skipped });
}
