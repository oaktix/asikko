import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { generateCodes, campaignJoinedEmail, organizerNewAffiliateEmail } from "@/lib/referrals";
import { dispatchNotification } from "@/lib/notifications";

/**
 * Asikko Amplify — join a campaign as an affiliate.
 *
 * POST { campaignId } → { refCode, promoCode, link }
 *
 * Auth via the session-bound server client (401 if not logged in). Validates the
 * campaign is active, rejects self-affiliate (own event), and is idempotent: a
 * pre-existing membership is returned as-is. New memberships generate unique
 * ref/promo codes (retrying on unique-violation). Email notifications are
 * best-effort and NEVER fail the join.
 */

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "";

function buildLink(eventSlug: string | null, refCode: string): string {
  const base = (SITE || "").replace(/\/$/, "");
  if (eventSlug) return `${base}/events/${eventSlug}?ref=${refCode}`;
  return `${base}/amplify?ref=${refCode}`;
}

export async function POST(req: Request) {
  let body: { campaignId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const campaignId = body.campaignId;
  if (!campaignId || typeof campaignId !== "string") {
    return NextResponse.json({ error: "campaignId is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Please log in to join a campaign" }, { status: 401 });
  }

  const admin = adminSupabase();

  // 1. Validate campaign exists + is active.
  const { data: campaign } = await admin
    .from("referral_campaigns")
    .select("id, status, subject_id, organizer_id")
    .eq("id", campaignId)
    .maybeSingle();

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (campaign.status !== "active") {
    return NextResponse.json({ error: "This campaign is not currently active" }, { status: 400 });
  }

  // 2. Reject self-affiliate (can't promote your own event).
  if (campaign.organizer_id === user.id) {
    return NextResponse.json(
      { error: "You can't become an affiliate for your own event" },
      { status: 400 },
    );
  }

  // Resolve the event slug + title for the link + emails.
  const { data: event } = await admin
    .from("events")
    .select("slug, title")
    .eq("id", campaign.subject_id)
    .maybeSingle();
  const eventSlug = (event?.slug as string) || null;
  const eventTitle = (event?.title as string) || "this event";

  // 3. Idempotent: return any existing membership.
  const { data: existing } = await admin
    .from("campaign_affiliates")
    .select("id, ref_code, promo_code")
    .eq("campaign_id", campaignId)
    .eq("affiliate_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({
      refCode: existing.ref_code,
      promoCode: existing.promo_code,
      link: buildLink(eventSlug, existing.ref_code as string),
      alreadyJoined: true,
    });
  }

  // 4. Generate unique codes (retry on unique violation).
  const seed =
    (user.user_metadata?.full_name as string) ||
    (user.email ? user.email.split("@")[0] : "") ||
    "AMP";

  let inserted: { ref_code: string; promo_code: string } | null = null;
  for (let attempt = 0; attempt < 6 && !inserted; attempt++) {
    const { refCode, promoCode } = generateCodes(seed);
    const { data, error } = await admin
      .from("campaign_affiliates")
      .insert({
        campaign_id: campaignId,
        affiliate_id: user.id,
        ref_code: refCode,
        promo_code: promoCode,
        status: "active",
        joined_via: "self",
      })
      .select("ref_code, promo_code")
      .single();

    if (!error && data) {
      inserted = { ref_code: data.ref_code as string, promo_code: data.promo_code as string };
      break;
    }
    if (error && (error as { code?: string }).code === "23505") {
      // Could be a ref/promo code collision (retry with fresh codes) OR a
      // race on (campaign_id, affiliate_id) — re-check for an existing row.
      const { data: raced } = await admin
        .from("campaign_affiliates")
        .select("ref_code, promo_code")
        .eq("campaign_id", campaignId)
        .eq("affiliate_id", user.id)
        .maybeSingle();
      if (raced) {
        inserted = {
          ref_code: raced.ref_code as string,
          promo_code: raced.promo_code as string,
        };
        break;
      }
      // Otherwise it was a code collision — loop retries with new codes.
      continue;
    }
    if (error) {
      console.error("⚠ amplify: join insert failed:", error);
      return NextResponse.json({ error: "Could not join this campaign" }, { status: 500 });
    }
  }

  if (!inserted) {
    return NextResponse.json(
      { error: "Could not generate a unique code, please try again" },
      { status: 500 },
    );
  }

  const link = buildLink(eventSlug, inserted.ref_code);

  // 5. Best-effort notifications — never fail the join on email errors.
  const affiliateName =
    (user.user_metadata?.full_name as string) ||
    (user.email ? user.email.split("@")[0] : "there");

  void dispatchNotification({
    userId: user.id,
    type: "affiliate_campaign_joined",
    payload: {
      title: "You joined a campaign",
      body: `You're now an affiliate for ${eventTitle}. Your promo code is ${inserted.promo_code}.`,
      html: campaignJoinedEmail({
        affiliateName,
        eventTitle,
        refLink: link,
        promoCode: inserted.promo_code,
      }),
      link: "/dashboard/amplify",
      data: { campaignId, eventTitle },
    },
  }).catch((err) => console.error("⚠ amplify: join notify affiliate failed:", err));

  // Notify the organizer that a new affiliate joined.
  void (async () => {
    try {
      const { data: org } = await admin
        .from("profiles")
        .select("full_name, vendor_details")
        .eq("id", campaign.organizer_id)
        .maybeSingle();
      const organizerName =
        ((org?.vendor_details as { business_name?: string } | null)?.business_name) ||
        (org?.full_name as string) ||
        "Organizer";
      await dispatchNotification({
        userId: campaign.organizer_id,
        type: "organizer_new_affiliate",
        payload: {
          title: "A new affiliate joined",
          body: `${affiliateName} just joined your affiliate campaign for ${eventTitle}.`,
          html: organizerNewAffiliateEmail({ organizerName, affiliateName, eventTitle }),
          link: "/organizer/amplify",
          data: { campaignId, eventTitle },
        },
      });
    } catch (err) {
      console.error("⚠ amplify: join notify organizer failed:", err);
    }
  })();

  return NextResponse.json({
    refCode: inserted.ref_code,
    promoCode: inserted.promo_code,
    link,
  });
}
