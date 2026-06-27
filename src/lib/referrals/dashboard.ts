/**
 * Asikko Amplify — affiliate dashboard data helpers (server-side).
 *
 * Builds per-campaign performance rows + leaderboards for the affiliate
 * dashboard. Uses the service-role client for cross-affiliate leaderboard
 * aggregation (the affiliate may only read their OWN rows under RLS; the
 * leaderboard needs everyone's totals, but only exposes display names +
 * aggregate counts — never buyer data).
 *
 * DEFENSIVE: every function is wrapped and returns [] / null on error.
 */
import { adminSupabase } from "@/lib/supabase/admin";
import { commissionLabel } from "./marketplace";
import type { CommissionType } from "./types";

type AnyRecord = Record<string, unknown>;

export interface CampaignPerformance {
  membershipId: string;
  campaignId: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string | null;
  featuredImage: string | null;
  refCode: string;
  promoCode: string;
  link: string;
  commissionLabel: string;
  clicks: number;
  ticketsSold: number;
  revenue: number;
  pendingCommission: number;
  withdrawableCommission: number;
  conversionRate: number;
}

export interface LeaderboardRow {
  affiliateId: string;
  name: string;
  ticketsSold: number;
  revenue: number;
  isYou: boolean;
}

/**
 * Public-facing leaderboard row. Deliberately omits `affiliateId` and `revenue`
 * so other promoters' profile IDs and per-affiliate revenue never reach the
 * client payload. Only the viewer's own row (`yourRow`) carries full data.
 */
export interface PublicLeaderboardRow {
  name: string;
  ticketsSold: number;
  isYou: boolean;
}

export interface CampaignLeaderboard {
  campaignId: string;
  eventTitle: string;
  top: PublicLeaderboardRow[];
  yourPosition: number | null;
  yourRow: LeaderboardRow | null;
}

function buildLink(slug: string | null, refCode: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  if (slug) return `${base}/events/${slug}?ref=${refCode}`;
  return `${base}/amplify?ref=${refCode}`;
}

/**
 * Per-campaign performance for every active membership the affiliate holds.
 * Never throws — returns [] on error.
 */
export async function getCampaignPerformance(
  affiliateId: string,
): Promise<CampaignPerformance[]> {
  try {
    if (!affiliateId) return [];
    const admin = adminSupabase();

    const { data: memberships } = await admin
      .from("campaign_affiliates")
      .select("id, campaign_id, ref_code, promo_code, status")
      .eq("affiliate_id", affiliateId)
      .eq("status", "active");

    if (!memberships || memberships.length === 0) return [];

    const campaignIds = Array.from(new Set(memberships.map((m) => m.campaign_id as string)));
    const membershipIds = memberships.map((m) => m.id as string);

    // Campaigns (commission config + event id).
    const { data: campaigns } = await admin
      .from("referral_campaigns")
      .select("id, subject_id, commission_type, commission_value")
      .in("id", campaignIds);
    const campMap = new Map<string, AnyRecord>();
    for (const c of campaigns ?? []) campMap.set(c.id as string, c as AnyRecord);

    // Events.
    const eventIds = Array.from(
      new Set((campaigns ?? []).map((c) => c.subject_id as string)),
    );
    const { data: events } = await admin
      .from("events")
      .select("id, title, slug, featured_image")
      .in("id", eventIds);
    const eventMap = new Map<string, AnyRecord>();
    for (const e of events ?? []) eventMap.set(e.id as string, e as AnyRecord);

    // Clicks per membership.
    const clicksMap = new Map<string, number>();
    if (membershipIds.length > 0) {
      const { data: clickRows } = await admin
        .from("referral_clicks")
        .select("campaign_affiliate_id")
        .in("campaign_affiliate_id", membershipIds)
        .limit(100000);
      for (const r of clickRows ?? []) {
        const id = (r as AnyRecord).campaign_affiliate_id as string;
        clicksMap.set(id, (clicksMap.get(id) ?? 0) + 1);
      }
    }

    // This affiliate's conversions grouped by membership.
    const { data: conversions } = await admin
      .from("referral_conversions")
      .select("campaign_affiliate_id, status, commission, ticket_value")
      .eq("affiliate_id", affiliateId)
      .limit(100000);

    type Agg = { sold: number; revenue: number; pending: number; withdrawable: number };
    const aggMap = new Map<string, Agg>();
    for (const c of conversions ?? []) {
      const row = c as AnyRecord;
      const status = row.status as string;
      if (status === "cancelled") continue;
      const mid = row.campaign_affiliate_id as string;
      const agg = aggMap.get(mid) ?? { sold: 0, revenue: 0, pending: 0, withdrawable: 0 };
      agg.sold += 1;
      agg.revenue += Number(row.ticket_value) || 0;
      const commission = Number(row.commission) || 0;
      if (status === "approved") agg.withdrawable += commission;
      else if (status === "pending") agg.pending += commission;
      aggMap.set(mid, agg);
    }

    const out: CampaignPerformance[] = [];
    for (const m of memberships) {
      const mid = m.id as string;
      const campaign = campMap.get(m.campaign_id as string);
      if (!campaign) continue;
      const event = eventMap.get(campaign.subject_id as string) || {};
      const agg = aggMap.get(mid) ?? { sold: 0, revenue: 0, pending: 0, withdrawable: 0 };
      const clicks = clicksMap.get(mid) ?? 0;
      const slug = (event.slug as string) || null;

      out.push({
        membershipId: mid,
        campaignId: m.campaign_id as string,
        eventId: campaign.subject_id as string,
        eventTitle: (event.title as string) || "Event",
        eventSlug: slug,
        featuredImage: (event.featured_image as string) || null,
        refCode: m.ref_code as string,
        promoCode: m.promo_code as string,
        link: buildLink(slug, m.ref_code as string),
        commissionLabel: commissionLabel(
          (campaign.commission_type as CommissionType) || "percentage",
          Number(campaign.commission_value) || 0,
        ),
        clicks,
        ticketsSold: agg.sold,
        revenue: Math.round(agg.revenue * 100) / 100,
        pendingCommission: Math.round(agg.pending * 100) / 100,
        withdrawableCommission: Math.round(agg.withdrawable * 100) / 100,
        conversionRate: clicks > 0 ? Math.round((agg.sold / clicks) * 1000) / 10 : 0,
      });
    }

    return out;
  } catch (err) {
    console.error("⚠ amplify: getCampaignPerformance threw:", err);
    return [];
  }
}

/**
 * Leaderboards for the campaigns the affiliate is in: top 3 affiliates by
 * tickets sold (then revenue) per campaign, plus "your position". Aggregates
 * non-cancelled conversions across ALL affiliates (service role) but only
 * exposes display names + counts. Never throws — returns [] on error.
 */
export async function getCampaignLeaderboards(
  affiliateId: string,
  campaignIds: string[],
): Promise<CampaignLeaderboard[]> {
  try {
    if (!affiliateId || campaignIds.length === 0) return [];
    const admin = adminSupabase();

    const { data: events } = await admin
      .from("referral_campaigns")
      .select("id, subject_id")
      .in("id", campaignIds);
    const eventIdByCampaign = new Map<string, string>();
    for (const c of events ?? []) {
      eventIdByCampaign.set(c.id as string, c.subject_id as string);
    }
    const eventTitleByCampaign = new Map<string, string>();
    const eventIds = Array.from(new Set(Array.from(eventIdByCampaign.values())));
    if (eventIds.length > 0) {
      const { data: evRows } = await admin
        .from("events")
        .select("id, title")
        .in("id", eventIds);
      const titleById = new Map<string, string>();
      for (const e of evRows ?? []) titleById.set(e.id as string, (e.title as string) || "Event");
      for (const [cid, eid] of eventIdByCampaign.entries()) {
        eventTitleByCampaign.set(cid, titleById.get(eid) || "Event");
      }
    }

    // All non-cancelled conversions for these campaigns.
    const { data: conversions } = await admin
      .from("referral_conversions")
      .select("campaign_id, affiliate_id, status, ticket_value")
      .in("campaign_id", campaignIds)
      .neq("status", "cancelled")
      .limit(100000);

    // campaign_id -> affiliate_id -> { sold, revenue }
    const grouped = new Map<string, Map<string, { sold: number; revenue: number }>>();
    const allAffiliateIds = new Set<string>();
    for (const c of conversions ?? []) {
      const row = c as AnyRecord;
      const cid = row.campaign_id as string;
      const aid = row.affiliate_id as string;
      allAffiliateIds.add(aid);
      const byAff = grouped.get(cid) ?? new Map();
      const cur = byAff.get(aid) ?? { sold: 0, revenue: 0 };
      cur.sold += 1;
      cur.revenue += Number(row.ticket_value) || 0;
      byAff.set(aid, cur);
      grouped.set(cid, byAff);
    }

    // Resolve display names for ranked affiliates.
    const nameById = new Map<string, string>();
    if (allAffiliateIds.size > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, full_name, vendor_details")
        .in("id", Array.from(allAffiliateIds));
      for (const p of profiles ?? []) {
        const vd = ((p as AnyRecord).vendor_details as AnyRecord) || {};
        nameById.set(
          (p as AnyRecord).id as string,
          (vd.business_name as string) || ((p as AnyRecord).full_name as string) || "Affiliate",
        );
      }
    }

    const out: CampaignLeaderboard[] = [];
    for (const campaignId of campaignIds) {
      const byAff = grouped.get(campaignId);
      const ranked: LeaderboardRow[] = [];
      if (byAff) {
        for (const [aid, stats] of byAff.entries()) {
          ranked.push({
            affiliateId: aid,
            name: nameById.get(aid) || "Affiliate",
            ticketsSold: stats.sold,
            revenue: Math.round(stats.revenue * 100) / 100,
            isYou: aid === affiliateId,
          });
        }
      }
      ranked.sort((a, b) =>
        b.ticketsSold !== a.ticketsSold ? b.ticketsSold - a.ticketsSold : b.revenue - a.revenue,
      );

      const yourIndex = ranked.findIndex((r) => r.affiliateId === affiliateId);
      out.push({
        campaignId,
        eventTitle: eventTitleByCampaign.get(campaignId) || "Event",
        // Strip affiliateId + revenue from public rows — never leak other
        // promoters' profile IDs or revenue into the client payload.
        top: ranked.slice(0, 3).map((r) => ({
          name: r.name,
          ticketsSold: r.ticketsSold,
          isYou: r.isYou,
        })),
        yourPosition: yourIndex >= 0 ? yourIndex + 1 : null,
        yourRow: yourIndex >= 0 ? ranked[yourIndex] : null,
      });
    }

    return out;
  } catch (err) {
    console.error("⚠ amplify: getCampaignLeaderboards threw:", err);
    return [];
  }
}
