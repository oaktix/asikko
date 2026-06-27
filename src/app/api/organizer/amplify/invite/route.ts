/**
 * Asikko Amplify — organizer invites someone to become an affiliate.
 *
 * POST { campaignId, name?, email } → { invitation }
 *   - vendor-gated; verifies the campaign belongs to the caller
 *   - inserts an affiliate_invitations row with a random token
 *   - dispatches the affiliate invite email with a joinUrl
 *     ${SITE}/amplify/invite/${token}
 */
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { affiliateInviteEmail } from "@/lib/referrals";
import { commissionLabel } from "@/lib/referrals/marketplace";
import { sendEmail } from "@/lib/email";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "";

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

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(req: Request) {
  try {
    const user = await requireVendor();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let body: { campaignId?: string; name?: string; email?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const campaignId = body.campaignId;
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!campaignId) {
      return NextResponse.json({ error: "campaignId is required" }, { status: 400 });
    }
    if (!email || !isEmail(email)) {
      return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
    }

    const admin = adminSupabase();

    // Verify campaign ownership + resolve commission + event for the email.
    const { data: campaign } = await admin
      .from("referral_campaigns")
      .select("id, organizer_id, subject_id, commission_type, commission_value")
      .eq("id", campaignId)
      .maybeSingle();
    if (!campaign || campaign.organizer_id !== user.id) {
      return NextResponse.json(
        { error: "You can only invite to your own campaigns" },
        { status: 403 },
      );
    }

    const { data: event } = await admin
      .from("events")
      .select("title")
      .eq("id", campaign.subject_id)
      .maybeSingle();
    const eventTitle = (event?.title as string) || "this event";

    const { data: org } = await admin
      .from("profiles")
      .select("full_name, vendor_details")
      .eq("id", user.id)
      .maybeSingle();
    const organizerName =
      ((org?.vendor_details as { business_name?: string } | null)?.business_name) ||
      (org?.full_name as string) ||
      "An organizer";

    // Insert the invitation (random token, retry on the rare token collision).
    let token = "";
    let invitation: { id: string; token: string } | null = null;
    for (let attempt = 0; attempt < 5 && !invitation; attempt++) {
      token = randomBytes(24).toString("base64url");
      const { data, error } = await admin
        .from("affiliate_invitations")
        .insert({
          campaign_id: campaignId,
          organizer_id: user.id,
          name: name || null,
          email,
          token,
          status: "pending",
        })
        .select("id, token")
        .single();
      if (!error && data) {
        invitation = { id: data.id as string, token: data.token as string };
        break;
      }
      if (error && (error as { code?: string }).code === "23505") {
        continue; // token collision — retry
      }
      if (error) {
        console.error("⚠ amplify: invite insert failed:", error);
        return NextResponse.json({ error: "Could not create invitation" }, { status: 500 });
      }
    }

    if (!invitation) {
      return NextResponse.json({ error: "Could not create invitation" }, { status: 500 });
    }

    const joinUrl = `${SITE.replace(/\/$/, "")}/amplify/invite/${invitation.token}`;
    const label = commissionLabel(
      campaign.commission_type === "fixed" ? "fixed" : "percentage",
      Number(campaign.commission_value) || 0,
    );

    // Best-effort email (never fail the invite on email errors).
    try {
      const html = affiliateInviteEmail({
        organizerName,
        eventTitle,
        commissionLabel: label,
        joinUrl,
      });
      await sendEmail(email, `You're invited to promote ${eventTitle}`, html);
    } catch (err) {
      console.error("⚠ amplify: invite email failed (non-fatal):", err);
    }

    return NextResponse.json({ invitation: { id: invitation.id, email, joinUrl } });
  } catch (err) {
    console.error("⚠ amplify: invite route threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
