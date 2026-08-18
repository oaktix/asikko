import Link from "next/link";
import { redirect } from "next/navigation";
import { Rocket, CheckCircle2, LogIn, AlertCircle } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { generateCodes, campaignJoinedEmail, organizerNewAffiliateEmail } from "@/lib/referrals";
import { commissionLabel } from "@/lib/referrals/marketplace";
import { dispatchNotification } from "@/lib/notifications";
import type { CommissionType } from "@/lib/referrals/types";

export const dynamic = "force-dynamic";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "";

function buildLink(eventSlug: string | null, refCode: string): string {
  const base = SITE.replace(/\/$/, "");
  if (eventSlug) return `${base}/events/${eventSlug}?ref=${refCode}`;
  return `${base}/amplify?ref=${refCode}`;
}

/**
 * Auto-join the affiliate to the campaign (idempotent). Replicates the
 * /api/amplify/join logic with service-role writes. Returns the membership's
 * ref/promo codes, or null on a hard failure / self-affiliate.
 */
async function autoJoin(
  campaignId: string,
  organizerId: string,
  userId: string,
  seed: string,
): Promise<{ refCode: string; promoCode: string } | null> {
  if (organizerId === userId) return null; // can't affiliate your own event
  const admin = adminSupabase();

  const { data: existing } = await admin
    .from("campaign_affiliates")
    .select("ref_code, promo_code")
    .eq("campaign_id", campaignId)
    .eq("affiliate_id", userId)
    .maybeSingle();
  if (existing) {
    return {
      refCode: existing.ref_code as string,
      promoCode: existing.promo_code as string,
    };
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const { refCode, promoCode } = generateCodes(seed);
    const { data, error } = await admin
      .from("campaign_affiliates")
      .insert({
        campaign_id: campaignId,
        affiliate_id: userId,
        ref_code: refCode,
        promo_code: promoCode,
        status: "active",
        joined_via: "invite",
      })
      .select("ref_code, promo_code")
      .single();
    if (!error && data) {
      return {
        refCode: data.ref_code as string,
        promoCode: data.promo_code as string,
      };
    }
    if (error && (error as { code?: string }).code === "23505") {
      const { data: raced } = await admin
        .from("campaign_affiliates")
        .select("ref_code, promo_code")
        .eq("campaign_id", campaignId)
        .eq("affiliate_id", userId)
        .maybeSingle();
      if (raced) {
        return {
          refCode: raced.ref_code as string,
          promoCode: raced.promo_code as string,
        };
      }
      continue;
    }
    if (error) {
      console.error("⚠ amplify: invite auto-join failed:", error);
      return null;
    }
  }
  return null;
}

export default async function AmplifyInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = adminSupabase();

  // Look up the invitation (service role — RLS hides it from anon).
  const { data: invitation } = await admin
    .from("affiliate_invitations")
    .select("id, campaign_id, organizer_id, name, email, status")
    .eq("token", token)
    .maybeSingle();

  if (!invitation) {
    return (
      <InviteShell user={user}>
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
        <h1 className="text-xl font-bold font-heading mb-2">Invitation not found</h1>
        <p className="text-zinc-500 text-sm mb-6">
          This invite link is invalid or has expired.
        </p>
        <Link
          href="/amplify"
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white"
          style={{ background: "linear-gradient(135deg,#0249E1,#E62F12)" }}
        >
          <Rocket className="w-4 h-4" /> Browse Amplify
        </Link>
      </InviteShell>
    );
  }

  // Resolve campaign + event for messaging.
  const { data: campaign } = await admin
    .from("referral_campaigns")
    .select("id, subject_id, organizer_id, commission_type, commission_value, status")
    .eq("id", invitation.campaign_id)
    .maybeSingle();
  const { data: event } = campaign?.subject_id
    ? await admin
        .from("events")
        .select("title, slug")
        .eq("id", campaign.subject_id)
        .maybeSingle()
    : { data: null };
  const eventTitle = (event?.title as string) || "this event";
  const eventSlug = (event?.slug as string) || null;
  const label = campaign
    ? commissionLabel(
        (campaign.commission_type as CommissionType) || "percentage",
        Number(campaign.commission_value) || 0,
      )
    : "";

  // Not logged in → prompt login, returning here afterwards.
  if (!user) {
    return (
      <InviteShell user={user}>
        <Rocket className="w-12 h-12 text-[#0249E1] mx-auto mb-4" />
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#0249E1] mb-1">
          Amplify invitation
        </p>
        <h1 className="text-xl font-bold font-heading mb-2">
          Earn by promoting {eventTitle}
        </h1>
        {label && (
          <p className="text-sm text-zinc-500 mb-1">
            You earn <span className="font-bold text-zinc-800 dark:text-zinc-100">{label}</span> on
            every ticket you drive.
          </p>
        )}
        <p className="text-zinc-500 text-sm mb-6">
          Log in or create an account to accept this invitation.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(`/amplify/invite/${token}`)}`}
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white w-full"
          style={{ background: "linear-gradient(135deg,#0249E1,#E62F12)" }}
        >
          <LogIn className="w-4 h-4" /> Log in to continue
        </Link>
      </InviteShell>
    );
  }

  // Campaign missing / not active.
  if (!campaign || campaign.status !== "active") {
    return (
      <InviteShell user={user}>
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
        <h1 className="text-xl font-bold font-heading mb-2">Campaign unavailable</h1>
        <p className="text-zinc-500 text-sm mb-6">
          This campaign is no longer active. Browse other events to promote.
        </p>
        <Link
          href="/amplify"
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white"
          style={{ background: "linear-gradient(135deg,#0249E1,#E62F12)" }}
        >
          <Rocket className="w-4 h-4" /> Browse Amplify
        </Link>
      </InviteShell>
    );
  }

  // Self-affiliate guard.
  if (campaign.organizer_id === user.id) {
    redirect("/organizer/amplify");
  }

  // Auto-join (idempotent) + mark invitation accepted.
  const seed =
    (user.user_metadata?.full_name as string) ||
    (user.email ? user.email.split("@")[0] : "") ||
    "AMP";
  const joined = await autoJoin(campaign.id, campaign.organizer_id, user.id, seed);

  if (!joined) {
    return (
      <InviteShell user={user}>
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
        <h1 className="text-xl font-bold font-heading mb-2">Couldn&apos;t join</h1>
        <p className="text-zinc-500 text-sm mb-6">
          Something went wrong joining this campaign. Please try again from the Amplify
          marketplace.
        </p>
        <Link
          href="/amplify"
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white"
          style={{ background: "linear-gradient(135deg,#0249E1,#E62F12)" }}
        >
          <Rocket className="w-4 h-4" /> Browse Amplify
        </Link>
      </InviteShell>
    );
  }

  // Mark invitation accepted (best-effort).
  if (invitation.status !== "accepted") {
    await admin
      .from("affiliate_invitations")
      .update({ status: "accepted", accepted_by: user.id })
      .eq("id", invitation.id);

    // Best-effort notifications (only on first accept).
    const affiliateName =
      (user.user_metadata?.full_name as string) ||
      (user.email ? user.email.split("@")[0] : "there");
    const link = buildLink(eventSlug, joined.refCode);
    void dispatchNotification({
      userId: user.id,
      type: "affiliate_campaign_joined",
      payload: {
        title: "You joined a campaign",
        body: `You're now an affiliate for ${eventTitle}. Your promo code is ${joined.promoCode}.`,
        html: campaignJoinedEmail({
          affiliateName,
          eventTitle,
          refLink: link,
          promoCode: joined.promoCode,
        }),
        link: "/dashboard/amplify",
      },
    }).catch(() => {});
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
            body: `${affiliateName} accepted your invite for ${eventTitle}.`,
            html: organizerNewAffiliateEmail({ organizerName, affiliateName, eventTitle }),
            link: "/organizer/amplify",
          },
        });
      } catch (err) {
        console.error("⚠ amplify: invite accept organizer notify failed:", err);
      }
    })();
  }

  return (
    <InviteShell user={user}>
      <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
      <h1 className="text-xl font-bold font-heading mb-2">You&apos;re in!</h1>
      <p className="text-sm text-zinc-500 mb-1">
        You&apos;re now an affiliate for <span className="font-bold">{eventTitle}</span>.
      </p>
      <div className="my-4 rounded-xl bg-[#FFFFFF] dark:bg-zinc-800 border border-[#80B0EC] dark:border-white/10 p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#0249E1] mb-1">
          Your promo code
        </p>
        <p className="text-2xl font-extrabold tracking-wide">{joined.promoCode}</p>
      </div>
      <Link
        href="/dashboard/amplify"
        className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white w-full"
        style={{ background: "linear-gradient(135deg,#0249E1,#E62F12)" }}
      >
        <Rocket className="w-4 h-4" /> Go to my Amplify dashboard
      </Link>
    </InviteShell>
  );
}

/** Page chrome for the invite accept flow (top-level to satisfy lint). */
function InviteShell({
  user,
  children,
}: {
  user: { id: string; email?: string } | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100">
      <Navbar user={user ? { id: user.id, email: user.email } : null} theme="light" />
      <main className="flex-1 flex items-center justify-center px-6 py-24">
        <div className="w-full max-w-md rounded-3xl border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm">
          {children}
        </div>
      </main>
      <Footer theme="light" />
    </div>
  );
}
