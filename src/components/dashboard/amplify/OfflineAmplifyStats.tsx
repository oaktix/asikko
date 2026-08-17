"use client";

import { useMemo } from "react";
import {
  Wallet,
  Clock,
  CheckCircle2,
  MousePointerClick,
  Ticket,
  TrendingUp,
  Layers,
  Link2,
  Tag,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import OfflineDataBadge from "@/components/mobile/OfflineDataBadge";
import { useOfflineData } from "@/components/mobile/hooks/useOfflineData";
import type { AffiliateStats } from "@/lib/referrals/types";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Cache record stored under `amplify:${userId}` (in the `orders` store). */
interface AmplifyRecord extends Record<string, unknown> {
  id: string;
  stats: AffiliateStats;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Recompute the overview stats client-side, mirroring
 * `src/lib/referrals/engine.ts#getAffiliateStats`. Runs against the user's RLS
 * session (affiliates can read their own conversions/memberships/clicks), so
 * no service-role access is bundled into the client.
 */
async function computeStats(
  supabase: ReturnType<typeof createClient>,
  affiliateId: string
): Promise<AffiliateStats> {
  const zero: AffiliateStats = {
    totalEarnings: 0,
    pendingEarnings: 0,
    withdrawable: 0,
    clicks: 0,
    ticketsSold: 0,
    conversionRate: 0,
    campaignsJoined: 0,
  };
  if (!affiliateId) return zero;

  const { data: conversions } = await supabase
    .from("referral_conversions")
    .select("commission, status")
    .eq("affiliate_id", affiliateId);

  let totalEarnings = 0;
  let pendingEarnings = 0;
  let withdrawable = 0;
  let ticketsSold = 0;
  for (const c of (conversions ?? []) as any[]) {
    const amount = Number(c.commission) || 0;
    const status = c.status as string;
    if (status === "cancelled") continue;
    ticketsSold += 1;
    if (status === "approved") {
      totalEarnings += amount;
      withdrawable += amount;
    } else if (status === "pending") {
      totalEarnings += amount;
      pendingEarnings += amount;
    }
  }

  const { data: memberships } = await supabase
    .from("campaign_affiliates")
    .select("id")
    .eq("affiliate_id", affiliateId)
    .eq("status", "active");
  const membershipIds = ((memberships ?? []) as any[]).map((m) => m.id as string);
  const campaignsJoined = membershipIds.length;

  let clicks = 0;
  if (membershipIds.length > 0) {
    const { count } = await supabase
      .from("referral_clicks")
      .select("id", { count: "exact", head: true })
      .in("campaign_affiliate_id", membershipIds);
    clicks = count ?? 0;
  }

  const conversionRate = clicks > 0 ? round2((ticketsSold / clicks) * 100) : 0;

  return {
    totalEarnings: round2(totalEarnings),
    pendingEarnings: round2(pendingEarnings),
    withdrawable: round2(withdrawable),
    clicks,
    ticketsSold,
    conversionRate,
    campaignsJoined,
  };
}

export default function OfflineAmplifyStats({
  userId,
  initialStats,
}: {
  userId: string;
  initialStats: AffiliateStats;
}) {
  const supabase = useMemo(() => createClient(), []);
  const cacheKey = `amplify:${userId}`;

  const { data, fromCache, stale } = useOfflineData<AmplifyRecord>(
    "orders",
    cacheKey,
    async () => ({ id: cacheKey, stats: await computeStats(supabase, userId) })
  );

  const stats = data?.stats ?? initialStats;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <OfflineDataBadge fromCache={fromCache} stale={stale} />
      </div>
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
      {sub && <p className="text-[11px] text-zinc-400 mt-1">{sub}</p>}
    </div>
  );
}
