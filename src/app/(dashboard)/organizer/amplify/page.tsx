import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import {
  Rocket,
  Users,
  UserCheck,
  Ticket,
  Banknote,
  CheckCircle2,
  Clock,
  Trophy,
  Download,
  MousePointerClick,
  TrendingUp,
} from "lucide-react";
import { commissionLabel } from "@/lib/referrals/marketplace";
import type { CommissionType } from "@/lib/referrals/types";
import CampaignConfigForm from "@/components/amplify/CampaignConfigForm";
import InviteAffiliateForm from "@/components/amplify/InviteAffiliateForm";
import CampaignAffiliateActions from "@/components/amplify/CampaignAffiliateActions";

export const dynamic = "force-dynamic";

type AnyRecord = Record<string, unknown>;

interface AffiliateAnalytics {
  membershipId: string;
  campaignId: string;
  name: string;
  status: string;
  clicks: number;
  ticketsSold: number;
  revenue: number;
  commissionEarned: number;
  conversionRate: number;
}

export default async function OrganizerAmplifyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/organizer/amplify");

  // Authoritative role gate — organizers (vendors) only.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "vendor") redirect("/dashboard");

  const admin = adminSupabase();

  // ── The organizer's published events ────────────────────────────────────
  const { data: events } = await admin
    .from("events")
    .select("id, title, slug, featured_image, status, start_date")
    .eq("organizer_id", user.id)
    .is("deleted_at", null)
    .order("start_date", { ascending: false });
  const eventList = (events ?? []).filter(
    (e) => (e as AnyRecord).status === "published",
  );

  // ── The organizer's campaigns ───────────────────────────────────────────
  const { data: campaigns } = await admin
    .from("referral_campaigns")
    .select("id, subject_id, commission_type, commission_value, status, terms")
    .eq("organizer_id", user.id);
  const campaignByEvent = new Map<string, AnyRecord>();
  const campaignById = new Map<string, AnyRecord>();
  for (const c of campaigns ?? []) {
    campaignByEvent.set((c as AnyRecord).subject_id as string, c as AnyRecord);
    campaignById.set((c as AnyRecord).id as string, c as AnyRecord);
  }
  const campaignIds = (campaigns ?? []).map((c) => (c as AnyRecord).id as string);

  // ── Memberships across all campaigns ────────────────────────────────────
  const { data: memberships } = campaignIds.length
    ? await admin
        .from("campaign_affiliates")
        .select("id, campaign_id, affiliate_id, status")
        .in("campaign_id", campaignIds)
        .limit(100000)
    : { data: [] as AnyRecord[] };
  const membershipList = (memberships ?? []) as AnyRecord[];
  const membershipIds = membershipList.map((m) => m.id as string);

  // ── Clicks per membership ───────────────────────────────────────────────
  const clicksMap = new Map<string, number>();
  if (membershipIds.length) {
    const { data: clickRows } = await admin
      .from("referral_clicks")
      .select("campaign_affiliate_id")
      .in("campaign_affiliate_id", membershipIds)
      .limit(200000);
    for (const r of clickRows ?? []) {
      const id = (r as AnyRecord).campaign_affiliate_id as string;
      clicksMap.set(id, (clicksMap.get(id) ?? 0) + 1);
    }
  }

  // ── Conversions across all campaigns ────────────────────────────────────
  const { data: conversions } = campaignIds.length
    ? await admin
        .from("referral_conversions")
        .select(
          "campaign_id, campaign_affiliate_id, affiliate_id, status, commission, ticket_value, quantity",
        )
        .in("campaign_id", campaignIds)
        .limit(200000)
    : { data: [] as AnyRecord[] };
  const conversionList = (conversions ?? []) as AnyRecord[];

  // ── Overview metrics ────────────────────────────────────────────────────
  const affiliatesJoined = membershipList.length;
  const activeAffiliates = membershipList.filter((m) => m.status === "active").length;
  let ticketsSold = 0;
  let revenue = 0;
  let commissionPaid = 0;
  let pendingCommission = 0;
  for (const c of conversionList) {
    if (c.status === "cancelled") continue;
    ticketsSold += Number(c.quantity) || 1;
    revenue += Number(c.ticket_value) || 0;
    const commission = Number(c.commission) || 0;
    if (c.status === "approved") commissionPaid += commission;
    else if (c.status === "pending") pendingCommission += commission;
  }

  // ── Per-affiliate analytics aggregation ─────────────────────────────────
  type Agg = { sold: number; revenue: number; commission: number };
  const aggByMembership = new Map<string, Agg>();
  for (const c of conversionList) {
    if (c.status === "cancelled") continue;
    const mid = c.campaign_affiliate_id as string;
    const agg = aggByMembership.get(mid) ?? { sold: 0, revenue: 0, commission: 0 };
    agg.sold += 1;
    agg.revenue += Number(c.ticket_value) || 0;
    agg.commission += Number(c.commission) || 0;
    aggByMembership.set(mid, agg);
  }

  // Affiliate display names.
  const affiliateIds = Array.from(
    new Set(membershipList.map((m) => m.affiliate_id as string)),
  );
  const nameById = new Map<string, string>();
  if (affiliateIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, vendor_details")
      .in("id", affiliateIds);
    for (const p of profiles ?? []) {
      const vd = ((p as AnyRecord).vendor_details as AnyRecord) || {};
      nameById.set(
        (p as AnyRecord).id as string,
        (vd.business_name as string) ||
          ((p as AnyRecord).full_name as string) ||
          "Affiliate",
      );
    }
  }

  const analytics: AffiliateAnalytics[] = membershipList.map((m) => {
    const mid = m.id as string;
    const agg = aggByMembership.get(mid) ?? { sold: 0, revenue: 0, commission: 0 };
    const clicks = clicksMap.get(mid) ?? 0;
    return {
      membershipId: mid,
      campaignId: m.campaign_id as string,
      name: nameById.get(m.affiliate_id as string) || "Affiliate",
      status: m.status as string,
      clicks,
      ticketsSold: agg.sold,
      revenue: Math.round(agg.revenue * 100) / 100,
      commissionEarned: Math.round(agg.commission * 100) / 100,
      conversionRate: clicks > 0 ? Math.round((agg.sold / clicks) * 1000) / 10 : 0,
    };
  });

  // Top performers (active first, by tickets then revenue).
  const topAffiliates = [...analytics]
    .filter((a) => a.status === "active")
    .sort((a, b) =>
      b.ticketsSold !== a.ticketsSold ? b.ticketsSold - a.ticketsSold : b.revenue - a.revenue,
    )
    .slice(0, 5);

  // Group analytics by campaign for the per-event panels.
  const analyticsByCampaign = new Map<string, AffiliateAnalytics[]>();
  for (const a of analytics) {
    const arr = analyticsByCampaign.get(a.campaignId) ?? [];
    arr.push(a);
    analyticsByCampaign.set(a.campaignId, arr);
  }

  const eventTitleById = new Map<string, string>();
  for (const e of eventList) eventTitleById.set(e.id as string, (e.title as string) || "Event");

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
            <Rocket className="w-8 h-8 text-[#FF3D1F]" /> Amplify
          </h1>
          <p className="text-zinc-500">
            Promote Events. Earn Rewards. Turn fans into a sales force for your events.
          </p>
        </div>
        <a
          href="/api/organizer/amplify/export"
          className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold border border-[#E0DAD0] dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#FF3D1F]/40 hover:text-[#FF3D1F] transition-colors"
        >
          <Download className="w-4 h-4" /> Export report
        </a>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          icon={<Users className="w-5 h-5 text-indigo-500" />}
          label="Affiliates Joined"
          value={affiliatesJoined.toLocaleString()}
        />
        <StatCard
          icon={<UserCheck className="w-5 h-5 text-emerald-500" />}
          label="Active Affiliates"
          value={activeAffiliates.toLocaleString()}
        />
        <StatCard
          icon={<Ticket className="w-5 h-5 text-indigo-500" />}
          label="Tickets via Affiliates"
          value={ticketsSold.toLocaleString()}
        />
        <StatCard
          icon={<Banknote className="w-5 h-5 text-[#FF3D1F]" />}
          label="Revenue Generated"
          value={`₦${revenue.toLocaleString()}`}
          accent
        />
        <StatCard
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
          label="Commission Paid"
          value={`₦${commissionPaid.toLocaleString()}`}
        />
        <StatCard
          icon={<Clock className="w-5 h-5 text-amber-500" />}
          label="Pending Commission"
          value={`₦${pendingCommission.toLocaleString()}`}
        />
      </div>

      {affiliatesJoined === 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#E0DAD0] dark:border-white/10 bg-white/60 dark:bg-zinc-900/60 px-4 py-3">
          <Rocket className="w-4 h-4 text-[#FF3D1F] shrink-0 mt-0.5" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            <strong className="text-zinc-700 dark:text-zinc-200">No affiliate activity yet.</strong>{" "}
            {campaigns && campaigns.length > 0
              ? "Your campaigns are live — share them or invite affiliates below. These numbers update as affiliates join and drive ticket sales."
              : "Enable Amplify on one of your events below to set a commission and start recruiting affiliates. Your stats will populate here once affiliates join and start selling."}
          </p>
        </div>
      )}

      {/* Top performers */}
      {topAffiliates.length > 0 && (
        <section className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-400 mb-3 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" /> Top Performing Affiliates
          </h2>
          <div className="space-y-2">
            {topAffiliates.map((a, i) => (
              <div
                key={a.membershipId}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-extrabold text-zinc-400">{i + 1}</span>
                  <span className="font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                    {a.name}
                  </span>
                  <span className="text-[11px] text-zinc-400 truncate hidden sm:inline">
                    · {eventTitleById.get(
                      (campaignById.get(a.campaignId) as AnyRecord)?.subject_id as string,
                    ) || "Event"}
                  </span>
                </span>
                <span className="flex items-center gap-4 shrink-0 text-zinc-500 tabular-nums">
                  <span>{a.ticketsSold} sold</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-100">
                    ₦{a.revenue.toLocaleString()}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Per-event campaign management */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100">
          Your Events
        </h2>

        {eventList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E0DAD0] dark:border-white/10 p-8 text-center text-zinc-500">
            Publish an event to enable Amplify and recruit affiliates.
          </div>
        ) : (
          <div className="space-y-4">
            {eventList.map((event) => {
              const eventId = event.id as string;
              const campaign = campaignByEvent.get(eventId);
              const enabled = campaign
                ? (campaign.status as string) === "active"
                : false;
              const cType = ((campaign?.commission_type as CommissionType) ||
                "percentage") as CommissionType;
              const cValue = Number(campaign?.commission_value) || 0;
              const campaignId = campaign?.id as string | undefined;
              const rows = campaignId
                ? analyticsByCampaign.get(campaignId) ?? []
                : [];

              return (
                <div
                  key={eventId}
                  className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden"
                >
                  {/* Event header */}
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E0DAD0] dark:border-white/10">
                    <div className="min-w-0">
                      <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm leading-snug line-clamp-1">
                        {event.title as string}
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {campaign ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              enabled ? "text-emerald-600" : "text-amber-600"
                            }`}
                          >
                            {enabled ? "Amplify live" : "Paused"} ·{" "}
                            {commissionLabel(cType, cValue)}
                          </span>
                        ) : (
                          "Amplify not enabled"
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Config */}
                  <div className="p-4 space-y-4">
                    <CampaignConfigForm
                      eventId={eventId}
                      initialEnabled={enabled}
                      initialType={cType}
                      initialValue={cValue}
                      initialTerms={(campaign?.terms as string) || null}
                      compact={!!campaign}
                    />

                    {campaignId && (
                      <>
                        <div className="pt-3 border-t border-[#E0DAD0] dark:border-white/10">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400 mb-2">
                            Invite an affiliate
                          </p>
                          <InviteAffiliateForm campaignId={campaignId} />
                        </div>

                        {rows.length > 0 && (
                          <div className="pt-3 border-t border-[#E0DAD0] dark:border-white/10">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400 mb-2">
                              Affiliate performance
                            </p>
                            <div className="overflow-x-auto">
                              <table className="min-w-full text-sm">
                                <thead>
                                  <tr className="text-[10px] uppercase tracking-wide text-zinc-400">
                                    <th className="text-left font-bold py-1.5 pr-3">Affiliate</th>
                                    <th className="text-right font-bold py-1.5 px-2">
                                      <MousePointerClick className="w-3.5 h-3.5 inline" />
                                    </th>
                                    <th className="text-right font-bold py-1.5 px-2">Sold</th>
                                    <th className="text-right font-bold py-1.5 px-2">
                                      <TrendingUp className="w-3.5 h-3.5 inline" />
                                    </th>
                                    <th className="text-right font-bold py-1.5 px-2">Revenue</th>
                                    <th className="text-right font-bold py-1.5 px-2">Commission</th>
                                    <th className="text-right font-bold py-1.5 pl-2">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E0DAD0] dark:divide-white/10">
                                  {rows.map((a) => (
                                    <tr key={a.membershipId}>
                                      <td className="py-2 pr-3 font-semibold text-zinc-800 dark:text-zinc-100">
                                        {a.name}
                                        {a.status === "removed" && (
                                          <span className="ml-1.5 text-[10px] text-rose-500 font-bold">
                                            (removed)
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2 px-2 text-right tabular-nums text-zinc-500">
                                        {a.clicks}
                                      </td>
                                      <td className="py-2 px-2 text-right tabular-nums text-zinc-500">
                                        {a.ticketsSold}
                                      </td>
                                      <td className="py-2 px-2 text-right tabular-nums text-zinc-500">
                                        {a.conversionRate}%
                                      </td>
                                      <td className="py-2 px-2 text-right tabular-nums text-zinc-700 dark:text-zinc-200 font-semibold">
                                        ₦{a.revenue.toLocaleString()}
                                      </td>
                                      <td className="py-2 px-2 text-right tabular-nums text-[#FF3D1F] font-semibold">
                                        ₦{a.commissionEarned.toLocaleString()}
                                      </td>
                                      <td className="py-2 pl-2 text-right">
                                        <CampaignAffiliateActions
                                          campaignAffiliateId={a.membershipId}
                                          campaignId={campaignId}
                                          commissionType={cType}
                                          commissionValue={cValue}
                                          removed={a.status === "removed"}
                                        />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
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
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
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
    </div>
  );
}
