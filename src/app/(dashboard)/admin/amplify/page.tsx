import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { ShieldAlert, Rocket, Layers, Users, Banknote, Clock, CheckCircle2, XCircle } from "lucide-react";
import AmplifyConsole, {
  type FlaggedConversionRow,
  type AllocationRow,
} from "@/components/admin/AmplifyConsole";

export const dynamic = "force-dynamic";

type AnyRecord = Record<string, unknown>;

export default async function AdminAmplifyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return <AccessDenied />;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role; // authoritative server-side role only
  if (role !== "admin" && role !== "super_admin") {
    return <AccessDenied />;
  }

  const admin = adminSupabase();

  // ── Platform overview ───────────────────────────────────────────────────
  const [{ count: totalCampaigns }, { count: totalAffiliates }] = await Promise.all([
    admin.from("referral_campaigns").select("id", { count: "exact", head: true }),
    admin
      .from("campaign_affiliates")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
  ]);

  // Conversions (bounded) for status totals + allocation table.
  const { data: conversions } = await admin
    .from("referral_conversions")
    .select(
      "id, campaign_id, affiliate_id, buyer_id, status, commission, ticket_value, flag_reason, created_at",
    )
    .limit(100000);
  const convList = (conversions ?? []) as AnyRecord[];

  let pendingTotal = 0;
  let approvedTotal = 0;
  let cancelledTotal = 0;
  const statusCounts = { pending: 0, approved: 0, cancelled: 0, flagged: 0 };
  for (const c of convList) {
    const status = c.status as string;
    if (status in statusCounts) statusCounts[status as keyof typeof statusCounts] += 1;
    const commission = Number(c.commission) || 0;
    if (status === "pending") pendingTotal += commission;
    else if (status === "approved") approvedTotal += commission;
    else if (status === "cancelled") cancelledTotal += commission;
  }

  // ── Resolve display data for campaigns / affiliates / buyers ────────────
  const campaignIds = Array.from(new Set(convList.map((c) => c.campaign_id as string)));
  const affiliateIds = Array.from(new Set(convList.map((c) => c.affiliate_id as string)));
  const buyerIds = Array.from(
    new Set(convList.map((c) => c.buyer_id as string).filter(Boolean)),
  );

  const eventTitleByCampaign = new Map<string, string>();
  if (campaignIds.length) {
    const { data: camps } = await admin
      .from("referral_campaigns")
      .select("id, subject_id")
      .in("id", campaignIds);
    const eventIdByCampaign = new Map<string, string>();
    for (const c of camps ?? []) {
      eventIdByCampaign.set(c.id as string, c.subject_id as string);
    }
    const eventIds = Array.from(new Set(Array.from(eventIdByCampaign.values())));
    const titleById = new Map<string, string>();
    if (eventIds.length) {
      const { data: events } = await admin.from("events").select("id, title").in("id", eventIds);
      for (const e of events ?? []) titleById.set(e.id as string, (e.title as string) || "Event");
    }
    for (const [cid, eid] of eventIdByCampaign.entries()) {
      eventTitleByCampaign.set(cid, titleById.get(eid) || "Event");
    }
  }

  const nameById = new Map<string, string>();
  const allProfileIds = Array.from(new Set([...affiliateIds, ...buyerIds]));
  if (allProfileIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, vendor_details")
      .in("id", allProfileIds);
    for (const p of profiles ?? []) {
      const vd = ((p as AnyRecord).vendor_details as AnyRecord) || {};
      nameById.set(
        (p as AnyRecord).id as string,
        (vd.business_name as string) || ((p as AnyRecord).full_name as string) || "User",
      );
    }
  }

  // ── Flagged queue ───────────────────────────────────────────────────────
  const flagged: FlaggedConversionRow[] = convList
    .filter((c) => c.status === "flagged")
    .map((c) => ({
      id: c.id as string,
      eventTitle: eventTitleByCampaign.get(c.campaign_id as string) || "Event",
      affiliateName: nameById.get(c.affiliate_id as string) || "Affiliate",
      buyerName: c.buyer_id ? nameById.get(c.buyer_id as string) || "Buyer" : "—",
      ticketValue: Number(c.ticket_value) || 0,
      commission: Number(c.commission) || 0,
      flagReason: (c.flag_reason as string) || null,
      createdAt: (c.created_at as string) || "",
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  // ── Allocation table (event × affiliate aggregate) ──────────────────────
  type Agg = { sold: number; revenue: number; commission: number };
  const allocMap = new Map<string, Agg & { eventTitle: string; affiliateName: string }>();
  // Membership status per (campaign, affiliate) for the status column.
  const statusByKey = new Map<string, string>();
  if (campaignIds.length) {
    const { data: memberships } = await admin
      .from("campaign_affiliates")
      .select("campaign_id, affiliate_id, status")
      .in("campaign_id", campaignIds)
      .limit(100000);
    for (const m of memberships ?? []) {
      statusByKey.set(
        `${(m as AnyRecord).campaign_id}::${(m as AnyRecord).affiliate_id}`,
        (m as AnyRecord).status as string,
      );
    }
  }
  for (const c of convList) {
    if (c.status === "cancelled") continue;
    const key = `${c.campaign_id}::${c.affiliate_id}`;
    const entry =
      allocMap.get(key) ??
      {
        sold: 0,
        revenue: 0,
        commission: 0,
        eventTitle: eventTitleByCampaign.get(c.campaign_id as string) || "Event",
        affiliateName: nameById.get(c.affiliate_id as string) || "Affiliate",
      };
    entry.sold += 1;
    entry.revenue += Number(c.ticket_value) || 0;
    entry.commission += Number(c.commission) || 0;
    allocMap.set(key, entry);
  }
  const allocations: AllocationRow[] = Array.from(allocMap.entries())
    .map(([key, v]) => ({
      eventTitle: v.eventTitle,
      affiliateName: v.affiliateName,
      status: statusByKey.get(key) || "active",
      ticketsSold: v.sold,
      revenue: Math.round(v.revenue * 100) / 100,
      commission: Math.round(v.commission * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-heading flex items-center gap-2">
          <Rocket className="w-8 h-8 text-[#FF3D1F]" /> Amplify Oversight
        </h1>
        <p className="text-zinc-500 mt-1">
          Review flagged conversions and monitor affiliate activity across the platform.
        </p>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={<Layers className="w-5 h-5 text-indigo-500" />} label="Campaigns" value={(totalCampaigns ?? 0).toLocaleString()} />
        <Stat icon={<Users className="w-5 h-5 text-indigo-500" />} label="Active Affiliates" value={(totalAffiliates ?? 0).toLocaleString()} />
        <Stat icon={<Clock className="w-5 h-5 text-amber-500" />} label="Pending Commission" value={`₦${pendingTotal.toLocaleString()}`} />
        <Stat icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />} label="Approved Commission" value={`₦${approvedTotal.toLocaleString()}`} accent />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={<Clock className="w-5 h-5 text-amber-500" />} label="Pending Conversions" value={statusCounts.pending.toLocaleString()} />
        <Stat icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />} label="Approved Conversions" value={statusCounts.approved.toLocaleString()} />
        <Stat icon={<XCircle className="w-5 h-5 text-rose-500" />} label="Cancelled Conversions" value={statusCounts.cancelled.toLocaleString()} />
        <Stat icon={<Banknote className="w-5 h-5 text-rose-500" />} label="Cancelled Commission" value={`₦${cancelledTotal.toLocaleString()}`} />
      </div>

      <AmplifyConsole flagged={flagged} allocations={allocations} />
    </div>
  );
}

function Stat({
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

function AccessDenied() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <ShieldAlert className="w-12 h-12 text-rose-500 mb-4" />
      <h1 className="text-xl font-bold font-heading">Access denied</h1>
      <p className="text-zinc-500 text-sm mt-1">You need admin privileges to view this page.</p>
    </div>
  );
}
