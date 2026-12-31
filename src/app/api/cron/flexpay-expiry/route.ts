/**
 * FlexPay expiry + reminders — Vercel Cron (daily).
 *
 *  1. EXPIRE: any in-progress plan whose deadline (event start) has passed is
 *     cancelled. The buyer's payments are forfeited and the held funds are
 *     released to the organizer. Buyer gets a gentle cancellation email; the
 *     organizer gets a funds-released email.
 *  2. REMIND: in-progress plans nearing their deadline get a friendly 72h then
 *     24h outstanding-balance nudge (stamped so each fires at most once).
 *
 * Expiry is also enforced lazily on read (the dashboard/continue routes check
 * the deadline), so a daily cron is sufficient.
 */
import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expirePlan, getPlanProgress } from "@/lib/flexpay/engine";
import type { PaymentPlan } from "@/lib/flexpay/types";
import {
  sendFlexPayCancellationEmail,
  sendFlexPayReminderEmail,
  sendOrganizerFundsReleasedEmail,
} from "@/lib/email";
import { dispatchNotification } from "@/lib/notifications";

async function resolveBuyer(admin: SupabaseClient, plan: PaymentPlan): Promise<{ email: string; name: string }> {
  let email = String(plan.metadata?.buyer_email ?? "");
  let name = "there";
  // profiles has no email column — names come from profiles, emails from auth.
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", plan.user_id)
    .maybeSingle();
  if (profile?.full_name) name = profile.full_name;
  if (!email) {
    const { data: authUser } = await admin.auth.admin.getUserById(plan.user_id);
    email = authUser?.user?.email ?? "";
  }
  return { email, name };
}

async function notifyOrganizerReleased(admin: SupabaseClient, plan: PaymentPlan, beneficiaryId: string, amount: number) {
  // profiles has no email column — resolve the email via auth.
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", beneficiaryId)
    .maybeSingle();
  const { data: authUser } = await admin.auth.admin.getUserById(beneficiaryId);
  const email = authUser?.user?.email ?? undefined;
  if (email) {
    await sendOrganizerFundsReleasedEmail({
      to: email,
      organizerName: profile?.full_name ?? undefined,
      eventTitle: String(plan.metadata?.event_title ?? "your event"),
      amount,
      reason: "event_started",
    });
  }
}

export const GET = monitored("flexpay-expiry", run);

async function run(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!isCronAuthorized(authHeader)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );
  const now = new Date();

  // ---------------- 1. Expire incomplete plans past their deadline ----------------
  let expiredCount = 0;
  const { data: toExpire } = await admin
    .from("payment_plans")
    .select("*")
    .in("status", ["reserved", "active_installment"])
    .lte("deadline", now.toISOString())
    .limit(50);

  for (const plan of (toExpire as PaymentPlan[]) ?? []) {
    try {
      const res = await expirePlan(plan.id, admin);
      if (res.alreadyTerminal) continue;
      expiredCount++;

      const buyer = await resolveBuyer(admin, plan);
      if (buyer.email) {
        await sendFlexPayCancellationEmail({
          to: buyer.email,
          recipientName: buyer.name,
          eventTitle: String(plan.metadata?.event_title ?? "your event"),
          paid: Number(plan.amount_paid),
        });
      }
      if (res.beneficiaryId && res.releasedAmount > 0) {
        await notifyOrganizerReleased(admin, plan, res.beneficiaryId, res.releasedAmount);
      }
    } catch (err) {
      console.error(`FlexPay expiry failed for plan ${plan.id}:`, err);
    }
  }

  // ---------------- 2. Reminders for in-progress plans ----------------
  let remindedCount = 0;
  const { data: active } = await admin
    .from("payment_plans")
    .select("*")
    .in("status", ["reserved", "active_installment"])
    .gt("deadline", now.toISOString())
    .limit(1000);

  for (const plan of (active as (PaymentPlan & { reminder_72h_sent_at: string | null; reminder_24h_sent_at: string | null })[]) ?? []) {
    const hoursUntil = (new Date(plan.deadline).getTime() - now.getTime()) / 3_600_000;
    const progress = getPlanProgress(plan);
    if (progress.remaining <= 0) continue;

    let windowLabel: "72h" | "24h" | null = null;
    let stampCol: "reminder_24h_sent_at" | "reminder_72h_sent_at" | null = null;
    if (hoursUntil <= 24 && !plan.reminder_24h_sent_at) {
      windowLabel = "24h";
      stampCol = "reminder_24h_sent_at";
    } else if (hoursUntil <= 72 && !plan.reminder_72h_sent_at) {
      windowLabel = "72h";
      stampCol = "reminder_72h_sent_at";
    }
    if (!windowLabel || !stampCol) continue;

    try {
      const buyer = await resolveBuyer(admin, plan);
      if (buyer.email) {
        await sendFlexPayReminderEmail({
          to: buyer.email,
          recipientName: buyer.name,
          eventTitle: String(plan.metadata?.event_title ?? "your event"),
          percent: progress.percent,
          remaining: progress.remaining,
          deadline: plan.deadline,
          windowLabel,
          eventBanner: (plan.metadata?.event_banner as string) ?? null,
        });
      }
      // Push + in-app reminder alongside the email (guarded by the same stamp
      // below, so it fires at most once per window). Best-effort.
      await dispatchNotification({
        userId: plan.user_id,
        type: "flexpay_reminder",
        channels: ["push", "in_app"],
        payload: {
          title: "FlexPay reminder ⏳",
          body: `You're ${progress.percent}% paid on ${String(
            plan.metadata?.event_title ?? "your event",
          )}. ₦${progress.remaining.toLocaleString()} left to secure your ticket.`,
          link: "/dashboard/flexpay",
          data: { plan_id: plan.id, window: windowLabel },
        },
      });

      await admin.from("payment_plans").update({ [stampCol]: now.toISOString() }).eq("id", plan.id);
      remindedCount++;
    } catch (err) {
      console.error(`FlexPay reminder failed for plan ${plan.id}:`, err);
    }
  }

  return NextResponse.json({ expired: expiredCount, reminded: remindedCount });
}
