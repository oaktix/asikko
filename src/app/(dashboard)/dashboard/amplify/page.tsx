import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Rocket,
  Wallet,
  Clock,
  CheckCircle2,
  MousePointerClick,
  Ticket,
  TrendingUp,
  Layers,
  Link2,
  Tag,
  Info,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getAffiliateStats } from "@/lib/referrals";
import {
  getCampaignPerformance,
  getCampaignLeaderboards,
} from "@/lib/referrals/dashboard";
import { EmptyState } from "@/components/ui/EmptyState";
import AffiliateCampaignRow from "@/components/amplify/AffiliateCampaignRow";
import CampaignLeaderboard from "@/components/amplify/CampaignLeaderboard";
import RecommendedCampaigns from "@/components/amplify/RecommendedCampaigns";
import KYCGate from "@/components/dashboard/KYCGate";
import AffiliateWithdrawForm from "@/components/amplify/AffiliateWithdrawForm";

export const dynamic = "force-dynamic";

export default async function AffiliateDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/amplify");

  // Overview stats (defensive — returns zeros on error).
  const stats = await getAffiliateStats(user.id, supabase);

  // Per-campaign performance + leaderboards (defensive — return [] on error).
  const performance = await getCampaignPerformance(user.id);
  const campaignIds = performance.map((p) => p.campaignId);
  const leaderboards = await getCampaignLeaderboards(user.id, campaignIds);
  const leaderboardByCampaign = new Map(leaderboards.map((l) => [l.campaignId, l]));

  const hasCampaigns = performance.length > 0;

  // ── Withdraw section data (defensive — never crash the dashboard) ────────
  let kycData:
    | { status: "none" | "pending" | "approved" | "rejected"; type?: string }
    | null = null;
  let withdrawable = 0;
  let affiliateWithdrawals: {
    id: string;
    amount: number;
    status: string;
    requested_at: string;
  }[] = [];
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("vendor_details")
      .eq("id", user.id)
      .maybeSingle();
    const vd = (profile?.vendor_details as Record<string, unknown> | null) || {};
    kycData = (vd.kyc as typeof kycData) ?? null;

    const admin = adminSupabase();
    const { data: balance } = await admin.rpc("affiliate_withdrawable_balance", {
      p_affiliate_id: user.id,
    });
    withdrawable = Number(balance) || 0;
    const { data: wds } = await admin
      .from("withdrawals")
      .select("id, amount, status, requested_at")
      .eq("vendor_id", user.id)
      .eq("kind", "affiliate")
      .order("requested_at", { ascending: false });
    affiliateWithdrawals = (wds ?? []) as typeof affiliateWithdrawals;
  } catch (err) {
    console.error("⚠ amplify: affiliate withdraw section failed:", err);
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
            <Rocket className="w-8 h-8 text-[#FF3D1F]" /> Amplify
          </h1>
          <p className="text-zinc-500">
            Promote Events. Earn Rewards. Track your links, sales and commissions.
          </p>
        </div>
        <Link
          href="/amplify"
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white shadow-sm transition-all active:scale-[0.97]"
          style={{ background: "linear-gradient(135deg,#FF3D1F,#E62F12)" }}
        >
          <Rocket className="w-4 h-4" /> Browse Campaigns
        </Link>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Wallet className="w-5 h-5 text-[#FF3D1F]" />}
          label="Total Earnings"
          value={`₦${stats.totalEarnings.toLocaleString()}`}
          accent
        />
        <StatCard
          icon={<Clock className="w-5 h-5 text-amber-500" />}
          label="Pending Earnings"
          value={`₦${stats.pendingEarnings.toLocaleString()}`}
        />
        <StatCard
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
          label="Withdrawable"
          value={`₦${stats.withdrawable.toLocaleString()}`}
        />
        <StatCard
          icon={<MousePointerClick className="w-5 h-5 text-indigo-500" />}
          label="Total Clicks"
          value={stats.clicks.toLocaleString()}
        />
        <StatCard
          icon={<Ticket className="w-5 h-5 text-indigo-500" />}
          label="Ticket Sales"
          value={stats.ticketsSold.toLocaleString()}
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5 text-indigo-500" />}
          label="Conversion Rate"
          value={`${stats.conversionRate}%`}
        />
        <StatCard
          icon={<Layers className="w-5 h-5 text-indigo-500" />}
          label="Campaigns Joined"
          value={stats.campaignsJoined.toLocaleString()}
        />
        <StatCard
          icon={<Link2 className="w-5 h-5 text-indigo-500" />}
          label="Links / Promo Codes"
          value={`${stats.campaignsJoined.toLocaleString()}`}
          sub={
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3 h-3" /> {stats.campaignsJoined} promo code
              {stats.campaignsJoined === 1 ? "" : "s"}
            </span>
          }
        />
      </div>

      {/* Transparency note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E0DAD0] dark:border-white/10 bg-white/60 dark:bg-zinc-900/60 px-4 py-3">
        <Info className="w-4 h-4 text-[#FF3D1F] shrink-0 mt-0.5" />
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          <strong className="text-zinc-700 dark:text-zinc-200">How earnings clear:</strong>{" "}
          Pending earnings become <strong>Withdrawable</strong> after the event has
          taken place. If a buyer gets refunded, the related commission is cancelled
          and removed from your balance.
        </p>
      </div>

      {/* Withdraw earnings — gated behind KYC approval */}
      <section>
        <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
          <Wallet className="w-5 h-5 text-emerald-500" /> Withdraw Earnings
        </h2>
        <KYCGate kycData={kycData}>
          <AffiliateWithdrawForm
            withdrawable={withdrawable}
            withdrawals={affiliateWithdrawals}
          />
        </KYCGate>
      </section>

      {/* Recommended campaigns (Smart Match) — self-defensive, renders null if empty */}
      <RecommendedCampaigns
        userId={user.id}
        joinedCampaignIds={campaignIds}
        ownEventCampaignIds={[]}
        loggedIn
        limit={3}
      />

      {/* Per-campaign performance */}
      <section>
        <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100 mb-4">
          Your Campaigns
        </h2>

        {!hasCampaigns ? (
          <EmptyState
            title="You haven't joined a campaign yet"
            description="Browse the Amplify marketplace, join a campaign you love, and start earning on every ticket you drive."
            action={
              <Link
                href="/amplify"
                className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold text-white shadow-sm transition-all active:scale-[0.97]"
                style={{ background: "linear-gradient(135deg,#FF3D1F,#E62F12)" }}
              >
                <Rocket className="w-4 h-4" /> Browse Campaigns
              </Link>
            }
          />
        ) : (
          <div className="space-y-5">
            {performance.map((perf) => {
              const lb = leaderboardByCampaign.get(perf.campaignId);
              return (
                <AffiliateCampaignRow
                  key={perf.membershipId}
                  perf={perf}
                  leaderboard={lb ? <CampaignLeaderboard leaderboard={lb} /> : null}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        accent
          ? "border-[#FF3D1F]/30 bg-[#FF3D1F]/[0.04]"
          : "border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900"
      }`}
    >
      <div className="flex items-center gap-2 mb-2">{icon}</div>
      <p className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
        {value}
      </p>
      <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400 mt-0.5">
        {label}
      </p>
      {sub && (
        <p className="text-[11px] text-zinc-400 mt-1">{sub}</p>
      )}
    </div>
  );
}
