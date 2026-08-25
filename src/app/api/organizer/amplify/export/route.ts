/**
 * Asikko Amplify — organizer per-affiliate report CSV.
 *
 * GET ?campaignId=...  → text/csv attachment with one row per affiliate
 * (clicks, tickets sold, conversion rate, revenue, commission). When no
 * campaignId is supplied, exports across ALL the organizer's campaigns.
 *
 * Vendor-gated; only the organizer's own campaigns are included.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";

type AnyRecord = Record<string, unknown>;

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

function csvCell(value: unknown): string {
  let s = String(value ?? "");
  // Formula-injection guard: a cell beginning with = + - @ (or tab/CR) can execute
  // in Excel/Sheets. Prefix with an apostrophe to neutralise it.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: Request) {
  try {
    const user = await requireVendor();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const campaignId = searchParams.get("campaignId");
    const admin = adminSupabase();

    // Resolve the organizer's campaigns (optionally scoped to one).
    let campQuery = admin
      .from("referral_campaigns")
      .select("id, subject_id")
      .eq("organizer_id", user.id);
    if (campaignId) campQuery = campQuery.eq("id", campaignId);
    const { data: campaigns } = await campQuery;

    const campaignIds = (campaigns ?? []).map((c) => c.id as string);
    const eventIdByCampaign = new Map<string, string>();
    for (const c of campaigns ?? []) {
      eventIdByCampaign.set(c.id as string, c.subject_id as string);
    }

    const header = [
      "Event",
      "Affiliate",
      "Email",
      "Ref Code",
      "Promo Code",
      "Status",
      "Clicks",
      "Tickets Sold",
      "Conversion Rate (%)",
      "Revenue (NGN)",
      "Commission Earned (NGN)",
    ];

    if (campaignIds.length === 0) {
      return new NextResponse(header.join(",") + "\n", {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="amplify-report.csv"',
        },
      });
    }

    // Memberships across those campaigns.
    const { data: memberships } = await admin
      .from("campaign_affiliates")
      .select("id, campaign_id, affiliate_id, ref_code, promo_code, status")
      .in("campaign_id", campaignIds)
      .limit(100000);

    const membershipIds = (memberships ?? []).map((m) => m.id as string);
    const affiliateIds = Array.from(
      new Set((memberships ?? []).map((m) => m.affiliate_id as string)),
    );
    const eventIds = Array.from(new Set(Array.from(eventIdByCampaign.values())));

    // Event titles.
    const eventTitle = new Map<string, string>();
    if (eventIds.length > 0) {
      const { data: events } = await admin
        .from("events")
        .select("id, title")
        .in("id", eventIds);
      for (const e of events ?? []) {
        eventTitle.set(e.id as string, (e.title as string) || "Event");
      }
    }

    // Affiliate display names + emails.
    const affName = new Map<string, string>();
    const affEmail = new Map<string, string>();
    if (affiliateIds.length > 0) {
      // profiles has NO email column — merge emails in from auth.users.
      const [{ data: profiles }, emailById] = await Promise.all([
        admin
          .from("profiles")
          .select("id, full_name, vendor_details")
          .in("id", affiliateIds),
        buildEmailMap(),
      ]);
      for (const p of profiles ?? []) {
        const vd = ((p as AnyRecord).vendor_details as AnyRecord) || {};
        affName.set(
          (p as AnyRecord).id as string,
          (vd.business_name as string) ||
            ((p as AnyRecord).full_name as string) ||
            "Affiliate",
        );
        affEmail.set(
          (p as AnyRecord).id as string,
          emailById.get((p as AnyRecord).id as string) || "",
        );
      }
    }

    // Clicks per membership.
    const clicksMap = new Map<string, number>();
    if (membershipIds.length > 0) {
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

    // Conversions per membership (non-cancelled count toward revenue/tickets;
    // commission split into approved vs pending is summed as total earned).
    type Agg = { sold: number; revenue: number; commission: number };
    const aggMap = new Map<string, Agg>();
    if (membershipIds.length > 0) {
      const { data: conversions } = await admin
        .from("referral_conversions")
        .select("campaign_affiliate_id, status, commission, ticket_value")
        .in("campaign_affiliate_id", membershipIds)
        .limit(200000);
      for (const c of conversions ?? []) {
        const row = c as AnyRecord;
        if (row.status === "cancelled") continue;
        const mid = row.campaign_affiliate_id as string;
        const agg = aggMap.get(mid) ?? { sold: 0, revenue: 0, commission: 0 };
        agg.sold += 1;
        agg.revenue += Number(row.ticket_value) || 0;
        agg.commission += Number(row.commission) || 0;
        aggMap.set(mid, agg);
      }
    }

    const lines: string[] = [header.map(csvCell).join(",")];
    for (const m of memberships ?? []) {
      const mid = m.id as string;
      const clicks = clicksMap.get(mid) ?? 0;
      const agg = aggMap.get(mid) ?? { sold: 0, revenue: 0, commission: 0 };
      const convRate = clicks > 0 ? Math.round((agg.sold / clicks) * 1000) / 10 : 0;
      lines.push(
        [
          eventTitle.get(eventIdByCampaign.get(m.campaign_id as string) || "") || "Event",
          affName.get(m.affiliate_id as string) || "Affiliate",
          affEmail.get(m.affiliate_id as string) || "",
          m.ref_code as string,
          m.promo_code as string,
          m.status as string,
          clicks,
          agg.sold,
          convRate,
          Math.round(agg.revenue * 100) / 100,
          Math.round(agg.commission * 100) / 100,
        ]
          .map(csvCell)
          .join(","),
      );
    }

    return new NextResponse(lines.join("\n") + "\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="amplify-report.csv"',
      },
    });
  } catch (err) {
    console.error("⚠ amplify: export route threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
