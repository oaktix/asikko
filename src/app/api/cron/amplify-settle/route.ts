/**
 * Asikko Amplify — settlement cron.
 *
 * Runs daily. Promotes pending affiliate conversions to `approved`
 * (withdrawable) once their event has ended (event_end < now), then emails each
 * newly-approved affiliate that their commission is ready.
 *
 * Auth + service-role pattern mirrors src/app/api/cron/abandoned-checkout.
 * Every notification is best-effort; the settle call never throws.
 */
import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { settleEndedCampaignConversions, commissionWithdrawableEmail } from "@/lib/referrals";
import { dispatchNotification } from "@/lib/notifications";

export const GET = monitored("amplify-settle", run);

async function run(req: Request) {
  // Verify the Vercel cron secret.
  if (!isCronAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Settle: pending -> approved where the event has ended.
  const { approved } = await settleEndedCampaignConversions(nowIso);

  // 2. Notify each affiliate whose commission just cleared. The engine returns a
  //    count only, so we re-query for conversions approved in the last few
  //    minutes (this run). Batched + try/catch per row.
  let notified = 0;
  if (approved > 0) {
    try {
      const admin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        getSupabaseSecretKey(),
      );

      const since = new Date(now.getTime() - 15 * 60 * 1000).toISOString(); // last 15 min
      const { data: rows } = await admin
        .from("referral_conversions")
        .select("id, affiliate_id, commission, campaign_id")
        .eq("status", "approved")
        .gte("approved_at", since)
        .limit(1000);

      for (const row of rows ?? []) {
        try {
          if (!row.affiliate_id) continue;

          // Affiliate display name.
          let affiliateName = "there";
          const { data: prof } = await admin
            .from("profiles")
            .select("full_name")
            .eq("id", row.affiliate_id)
            .maybeSingle();
          if (prof?.full_name) affiliateName = prof.full_name;

          // Event title via campaign.subject_id (event_ticket subject).
          let eventTitle = "your event";
          if (row.campaign_id) {
            const { data: campaign } = await admin
              .from("referral_campaigns")
              .select("subject_id")
              .eq("id", row.campaign_id)
              .maybeSingle();
            if (campaign?.subject_id) {
              const { data: ev } = await admin
                .from("events")
                .select("title")
                .eq("id", campaign.subject_id)
                .maybeSingle();
              if (ev?.title) eventTitle = ev.title;
            }
          }

          const amount = Number(row.commission) || 0;
          await dispatchNotification({
            userId: row.affiliate_id,
            type: "affiliate_commission_withdrawable",
            payload: {
              subject: "Your commission is ready ✅",
              title: "Your commission is ready",
              body: `${eventTitle} has wrapped, so your commission of ₦${amount.toLocaleString()} is now withdrawable.`,
              html: commissionWithdrawableEmail({ affiliateName, eventTitle, amount }),
            },
          });
          notified++;
        } catch (rowErr) {
          console.error("⚠ amplify-settle: per-row notify failed (non-fatal):", rowErr);
        }
      }
    } catch (err) {
      console.error("⚠ amplify-settle: notification pass failed (non-fatal):", err);
    }
  }

  console.log(`Cron: amplify-settle complete — approved ${approved}, notified ${notified}`);
  return NextResponse.json({ approved, notified });
}
