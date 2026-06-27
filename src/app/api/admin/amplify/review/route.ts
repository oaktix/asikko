/**
 * Asikko Amplify — admin review of flagged referral conversions.
 *
 * POST { conversionId, action: 'approve' | 'reject' } — requireAdmin
 *   approve → status 'approved' + approved_at=now (commission becomes withdrawable)
 *   reject  → status 'cancelled' (commission removed from the affiliate balance)
 * Best-effort affiliate notification. Authoritative admin gate (profiles.role).
 */
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { commissionWithdrawableEmail, commissionCancelledEmail } from "@/lib/referrals";
import { dispatchNotification } from "@/lib/notifications";

async function requireAdmin() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role; // authoritative server-side role only
  return role === "admin" || role === "super_admin" ? user : null;
}

export async function POST(req: Request) {
  try {
    const adminUser = await requireAdmin();
    if (!adminUser) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

    let body: { conversionId?: string; action?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const conversionId = body.conversionId;
    const action = body.action;
    if (!conversionId || !["approve", "reject"].includes(action || "")) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const admin = adminSupabase();
    const { data: conversion } = await admin
      .from("referral_conversions")
      .select("id, status, affiliate_id, commission, campaign_id")
      .eq("id", conversionId)
      .maybeSingle();

    if (!conversion) {
      return NextResponse.json({ error: "Conversion not found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const newStatus = action === "approve" ? "approved" : "cancelled";

    const { error } = await admin
      .from("referral_conversions")
      .update({
        status: newStatus,
        flag_reason: null,
        approved_at: action === "approve" ? now : null,
      })
      .eq("id", conversionId);

    if (error) {
      console.error("⚠ amplify: review update failed:", error);
      return NextResponse.json({ error: "Could not update conversion" }, { status: 500 });
    }

    // Best-effort affiliate notification.
    void (async () => {
      try {
        const commission = Number(conversion.commission) || 0;
        let eventTitle = "an event";
        const { data: campaign } = await admin
          .from("referral_campaigns")
          .select("subject_id")
          .eq("id", conversion.campaign_id)
          .maybeSingle();
        if (campaign?.subject_id) {
          const { data: event } = await admin
            .from("events")
            .select("title")
            .eq("id", campaign.subject_id)
            .maybeSingle();
          if (event?.title) eventTitle = event.title as string;
        }
        let affiliateName = "there";
        const { data: prof } = await admin
          .from("profiles")
          .select("full_name")
          .eq("id", conversion.affiliate_id)
          .maybeSingle();
        if (prof?.full_name) affiliateName = prof.full_name as string;

        if (action === "approve") {
          await dispatchNotification({
            userId: conversion.affiliate_id as string,
            type: "affiliate_commission_withdrawable",
            payload: {
              subject: "Your commission is ready ✅",
              title: "Your commission cleared",
              body: `Your commission of ₦${commission.toLocaleString()} for ${eventTitle} has been approved and is now withdrawable.`,
              html: commissionWithdrawableEmail({ affiliateName, eventTitle, amount: commission }),
              link: "/dashboard/amplify",
            },
          });
        } else {
          await dispatchNotification({
            userId: conversion.affiliate_id as string,
            type: "affiliate_commission_cancelled",
            payload: {
              subject: "A commission was adjusted",
              title: "A commission was adjusted",
              body: `A commission of ₦${commission.toLocaleString()} for ${eventTitle} was cancelled after review.`,
              html: commissionCancelledEmail({ affiliateName, eventTitle, amount: commission }),
              link: "/dashboard/amplify",
            },
          });
        }
      } catch (err) {
        console.error("⚠ amplify: review notify failed (non-fatal):", err);
      }
    })();

    return NextResponse.json({ success: true, status: newStatus });
  } catch (err) {
    console.error("⚠ amplify: review route threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
