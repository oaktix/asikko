import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Rocket,
  Ticket,
  Layers,
  TrendingUp,
  Wallet,
  Trophy,
  Clock,
} from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

interface PageProps {
  params: Promise<{ id: string }>;
}

type AnyRecord = Record<string, unknown>;

/** Resolve the affiliate's display name + vendor_details. Service-role (RLS-safe). */
async function loadProfile(id: string) {
  try {
    const { data } = await adminSupabase()
      .from("profiles")
      .select("id, full_name, avatar_url, vendor_details, created_at")
      .eq("id", id)
      .maybeSingle();
    return data as AnyRecord | null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const profile = await loadProfile(id);
  const vd = (profile?.vendor_details as AnyRecord) || {};
  const name =
    (vd.business_name as string) || (profile?.full_name as string) || "Affiliate";
  return {
    title: `${name} — Amplify Affiliate | ASIKKO`,
    description: `${name} promotes events on Asikko Amplify. See their promotion stats and achievements.`,
  };
}

/**
 * Public affiliate profile. Mirrors the organizer profile structure but surfaces
 * Amplify promotion stats. PRIVACY: total earnings are hidden by default and only
 * shown when the affiliate has explicitly opted in
 * (vendor_details.amplify_public_earnings === true). All aggregate computation is
 * defensive — the page never crashes on a query error.
 */
export default async function AffiliateProfilePage({ params }: PageProps) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await loadProfile(id);
  if (!profile) notFound();

  const vendorDetails = (profile.vendor_details as AnyRecord) || {};
  const displayName =
    (vendorDetails.business_name as string) ||
    (profile.full_name as string) ||
    "Affiliate";
  const bio = (vendorDetails.bio as string) || null;
  const initials = displayName.charAt(0).toUpperCase();
  // Privacy: default HIDE earnings unless the affiliate explicitly opted in.
  const showEarnings = vendorDetails.amplify_public_earnings === true;

  // ── Aggregate promotion stats (service-role; defensive) ──────────────────
  let campaignsPromoted = 0;
  let ticketsSold = 0;
  let totalEarnings = 0;
  let clicks = 0;
  let goldFinishes = 0;
  const admin = adminSupabase();

  try {
    // Active memberships → campaigns promoted + click denominator.
    const { data: memberships } = await admin
      .from("campaign_affiliates")
      .select("id, campaign_id")
      .eq("affiliate_id", id)
      .eq("status", "active");
    campaignsPromoted = (memberships ?? []).length;
    const membershipIds = (memberships ?? []).map((m) => m.id as string);
    const campaignIds = Array.from(
      new Set((memberships ?? []).map((m) => m.campaign_id as string)),
    );

    if (membershipIds.length > 0) {
      const { count } = await admin
        .from("referral_clicks")
        .select("id", { count: "exact", head: true })
        .in("campaign_affiliate_id", membershipIds);
      clicks = count ?? 0;
    }

    // Conversions → tickets sold + earnings (non-cancelled).
    const { data: conversions } = await admin
      .from("referral_conversions")
      .select("status, commission")
      .eq("affiliate_id", id)
      .limit(100000);
    for (const c of conversions ?? []) {
      const row = c as AnyRecord;
      const status = row.status as string;
      if (status === "cancelled") continue;
      ticketsSold += 1;
      if (status === "approved" || status === "pending") {
        totalEarnings += Number(row.commission) || 0;
      }
    }
    totalEarnings = Math.round(totalEarnings * 100) / 100;

    // Leaderboard achievements: campaigns where this affiliate ranks #1 by
    // tickets sold (best-effort — only counts gold finishes for a badge).
    if (campaignIds.length > 0) {
      const { data: allConv } = await admin
        .from("referral_conversions")
        .select("campaign_id, affiliate_id, status")
        .in("campaign_id", campaignIds)
        .neq("status", "cancelled")
        .limit(100000);
      // campaign_id -> affiliate_id -> sold
      const grouped = new Map<string, Map<string, number>>();
      for (const c of allConv ?? []) {
        const row = c as AnyRecord;
        const cid = row.campaign_id as string;
        const aid = row.affiliate_id as string;
        const byAff = grouped.get(cid) ?? new Map<string, number>();
        byAff.set(aid, (byAff.get(aid) ?? 0) + 1);
        grouped.set(cid, byAff);
      }
      for (const cid of campaignIds) {
        const byAff = grouped.get(cid);
        if (!byAff || byAff.size === 0) continue;
        let topAff: string | null = null;
        let topSold = 0;
        for (const [aid, sold] of byAff.entries()) {
          if (sold > topSold) {
            topSold = sold;
            topAff = aid;
          }
        }
        if (topAff === id && topSold > 0) goldFinishes += 1;
      }
    }
  } catch (err) {
    console.error("⚠ amplify: affiliate profile aggregates failed:", err);
  }

  const successRate = clicks > 0 ? Math.round((ticketsSold / clicks) * 1000) / 10 : 0;
  const memberSince = profile.created_at
    ? new Date(profile.created_at as string).toLocaleDateString("en-NG", {
        year: "numeric",
        month: "long",
      })
    : null;

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <Navbar user={user} theme="light" />

      {/* Hero */}
      <div className="bg-gradient-to-br from-[#FF3D1F] to-[#E62F12] pt-28 pb-16 px-6">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/amplify"
            className="inline-flex items-center gap-1.5 text-white/70 hover:text-white text-xs font-medium mb-6 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Amplify marketplace
          </Link>
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-white/10 border border-white/20 flex items-center justify-center flex-shrink-0">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url as string}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-3xl font-extrabold text-white">{initials}</span>
              )}
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-white text-[11px] font-bold mb-1.5">
                <Rocket className="w-3 h-3" /> Amplify Affiliate
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white font-heading">
                {displayName}
              </h1>
              {memberSince && (
                <p className="text-white/70 text-sm mt-1 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Member since {memberSince}
                </p>
              )}
            </div>
          </div>
          {bio && (
            <p className="text-white/80 text-sm mt-6 max-w-2xl leading-relaxed">{bio}</p>
          )}

          {/* Achievement badge */}
          {goldFinishes > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 mt-6">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-white text-xs font-bold">
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                {goldFinishes} #1 finish{goldFinishes === 1 ? "" : "es"} 🥇
              </span>
            </div>
          )}
        </div>
      </div>

      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={<Layers className="w-5 h-5 text-[#FF3D1F]" />}
            label="Campaigns Promoted"
            value={campaignsPromoted.toLocaleString()}
          />
          <StatCard
            icon={<Ticket className="w-5 h-5 text-indigo-500" />}
            label="Tickets Sold"
            value={ticketsSold.toLocaleString()}
          />
          <StatCard
            icon={<TrendingUp className="w-5 h-5 text-emerald-500" />}
            label="Success Rate"
            value={`${successRate}%`}
          />
          {showEarnings ? (
            <StatCard
              icon={<Wallet className="w-5 h-5 text-[#FF3D1F]" />}
              label="Total Earnings"
              value={`₦${totalEarnings.toLocaleString()}`}
            />
          ) : (
            <StatCard
              icon={<Trophy className="w-5 h-5 text-amber-500" />}
              label="#1 Finishes"
              value={goldFinishes.toLocaleString()}
            />
          )}
        </div>

        {campaignsPromoted === 0 && (
          <div className="mt-10 text-center rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 p-10">
            <Rocket className="w-10 h-10 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
            <p className="font-bold text-zinc-700 dark:text-zinc-200">
              Not promoting any events yet
            </p>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
              Check back later to see {displayName}&apos;s promotions.
            </p>
          </div>
        )}
      </main>

      <Footer theme="light" />
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 p-4">
      <div className="flex items-center gap-2 mb-2">{icon}</div>
      <p className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
        {value}
      </p>
      <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400 mt-0.5">
        {label}
      </p>
    </div>
  );
}
