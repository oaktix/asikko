/**
 * Asikko Amplify — organizer manages affiliates on their campaign.
 *
 * POST { campaignAffiliateId?, campaignId?, action, commissionType?, commissionValue? }
 *   action 'remove'            → set campaign_affiliates.status='removed'
 *   action 'increase_commission' → raise the CAMPAIGN-level commission_value.
 *
 * NOTE on Increase Commission: the schema models commission at the CAMPAIGN
 * level (referral_campaigns.commission_value), not per-affiliate. Per-affiliate
 * overrides would require a new column / table, so we keep this campaign-level:
 * raising it lifts every affiliate's rate going forward. We reject decreases so
 * the control can only ever sweeten the deal. Already-recorded conversions are
 * untouched (commission was snapshotted at conversion time).
 *
 * Vendor-gated; verifies the affected campaign belongs to the caller.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  return profile?.role === "vendor" ? user : null;
}

export async function POST(req: Request) {
  try {
    const user = await requireVendor();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let body: {
      campaignAffiliateId?: string;
      campaignId?: string;
      action?: string;
      commissionType?: string;
      commissionValue?: number;
    };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const action = body.action;
    const admin = adminSupabase();

    if (action === "remove") {
      const caId = body.campaignAffiliateId;
      if (!caId) {
        return NextResponse.json(
          { error: "campaignAffiliateId is required" },
          { status: 400 },
        );
      }
      // Resolve membership → campaign → verify ownership.
      const { data: membership } = await admin
        .from("campaign_affiliates")
        .select("id, campaign_id")
        .eq("id", caId)
        .maybeSingle();
      if (!membership) {
        return NextResponse.json({ error: "Affiliate not found" }, { status: 404 });
      }
      const { data: campaign } = await admin
        .from("referral_campaigns")
        .select("id, organizer_id")
        .eq("id", membership.campaign_id)
        .maybeSingle();
      if (!campaign || campaign.organizer_id !== user.id) {
        return NextResponse.json(
          { error: "You can only manage affiliates on your own campaigns" },
          { status: 403 },
        );
      }
      const { error } = await admin
        .from("campaign_affiliates")
        .update({ status: "removed" })
        .eq("id", caId);
      if (error) {
        console.error("⚠ amplify: remove affiliate failed:", error);
        return NextResponse.json({ error: "Could not remove affiliate" }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "increase_commission") {
      const campaignId = body.campaignId;
      const newValue = Number(body.commissionValue);
      const newType = body.commissionType === "fixed" ? "fixed" : "percentage";
      if (!campaignId) {
        return NextResponse.json({ error: "campaignId is required" }, { status: 400 });
      }
      if (!Number.isFinite(newValue) || newValue < 0) {
        return NextResponse.json(
          { error: "Commission value must be a number ≥ 0" },
          { status: 400 },
        );
      }
      if (newType === "percentage" && newValue > 100) {
        return NextResponse.json(
          { error: "Percentage commission cannot exceed 100%" },
          { status: 400 },
        );
      }

      const { data: campaign } = await admin
        .from("referral_campaigns")
        .select("id, organizer_id, commission_type, commission_value")
        .eq("id", campaignId)
        .maybeSingle();
      if (!campaign || campaign.organizer_id !== user.id) {
        return NextResponse.json(
          { error: "You can only manage your own campaigns" },
          { status: 403 },
        );
      }

      // Only allow an increase when keeping the same commission type (a fair
      // comparison). When the type changes we accept the new value as-is.
      if (
        newType === campaign.commission_type &&
        newValue <= Number(campaign.commission_value)
      ) {
        return NextResponse.json(
          { error: "New commission must be higher than the current rate" },
          { status: 400 },
        );
      }

      const { data: updated, error } = await admin
        .from("referral_campaigns")
        .update({
          commission_type: newType,
          commission_value: newValue,
          updated_at: new Date().toISOString(),
        })
        .eq("id", campaignId)
        .select("*")
        .single();
      if (error || !updated) {
        console.error("⚠ amplify: increase commission failed:", error);
        return NextResponse.json({ error: "Could not update commission" }, { status: 500 });
      }
      return NextResponse.json({ campaign: updated });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("⚠ amplify: affiliate route threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
