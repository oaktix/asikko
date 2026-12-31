import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { jobIsLate } from "@/lib/cron-schedule";
import { DEFAULT_PLATFORM_FEE_PERCENT } from "@/lib/fees";

export type StatItem = {
  label: string;
  value: string | number;
  sub?: string;
  status?: "ok" | "warning" | "alert";
};

export type HealthSection = {
  id: string;
  title: string;
  href: string;
  icon: string; // emoji for server-component compatibility
  superAdminOnly?: boolean;
  fetchStats: (supabase: SupabaseClient) => Promise<StatItem[]>;
};

const MINUTE = 60_000;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();

const naira = (n: number) =>
  `₦${n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const sum = <K extends string>(rows: Record<K, number | null>[], key: K) =>
  rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

/** Throws on a failed query, so the card says so instead of showing a false zero. */
async function countOf(query: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const { count, error } = await query;
  // HEAD requests carry no error body, so a missing count is a failure too.
  if (error || count === null) throw new Error(error?.message || "Count unavailable");
  return count;
}

export const ADMIN_SECTIONS: HealthSection[] = [
  {
    id: "transactions",
    title: "Transactions & Revenue",
    href: "/admin/transactions",
    icon: "💳",
    fetchStats: async (supabase) => {
      const rows = await fetchAll<{ amount: number; platform_fee: number; vendor_net: number; settlement_status: string | null }>((from, to) =>
        supabase
          .from("transactions")
          .select("amount, platform_fee, vendor_net, settlement_status")
          .eq("status", "success")
          .order("id")
          .range(from, to)
      );
      const held = rows.filter((r) => r.settlement_status === "held");
      const settled = rows.filter((r) => r.settlement_status !== "held");

      return [
        { label: "GROSS SALES (GMV)", value: naira(sum(rows, "amount")) },
        { label: "PLATFORM REVENUE", value: naira(sum(rows, "platform_fee")) },
        { label: "VENDOR SHARE (SETTLED)", value: naira(sum(settled, "vendor_net")) },
        { label: "VENDOR SHARE (HELD)", value: naira(sum(held, "vendor_net")) },
        { label: "SUCCESSFUL PAYMENTS", value: rows.length },
      ];
    },
  },
  {
    id: "payments",
    title: "Payment Health (7 days)",
    href: "/admin/features#payments",
    icon: "🚦",
    fetchStats: async (supabase) => {
      const weekAgo = ago(7 * DAY);
      const tx = () => supabase.from("transactions").select("id", { count: "exact", head: true }).gte("created_at", weekAgo);
      const events = () => supabase.from("payment_webhook_events").select("id", { count: "exact", head: true });
      const [paid, stale, expired, review, failing] = await Promise.all([
        countOf(tx().eq("status", "success")),
        countOf(tx().eq("status", "pending").lt("created_at", ago(30 * MINUTE))),
        countOf(tx().eq("status", "failed")),
        countOf(events().eq("status", "needs_review")),
        countOf(events().in("status", ["failed", "received"]).lt("updated_at", ago(5 * MINUTE))),
      ]);
      return [
        { label: "Paid", value: paid },
        { label: "Not Completed", value: expired },
        // Bachs closes unpaid checkouts, so a pile-up here means its messages aren't arriving.
        { label: "Stuck Over 30 Min", value: stale, status: stale >= 5 ? "warning" : undefined },
        { label: "Paid, Needs Review", value: review, status: review > 0 ? "alert" : undefined },
        { label: "Payment Messages Failing", value: failing, status: failing > 0 ? "alert" : undefined },
      ];
    },
  },
  {
    id: "jobs",
    title: "Scheduled Jobs",
    href: "/admin/features#jobs",
    icon: "⏰",
    fetchStats: async (supabase) => {
      const { data, error } = await supabase.from("cron_jobs").select("name, last_run_at, ok");
      if (error) throw new Error(error.message);
      const failed = data.filter((j) => !j.ok).length;
      const late = data.filter((j) => jobIsLate(j)).length;
      return [
        { label: "Jobs Seen", value: data.length },
        { label: "Last Run Failed", value: failed, status: failed > 0 ? "alert" : undefined },
        { label: "Overdue", value: late, status: late > 0 ? "warning" : undefined },
      ];
    },
  },
  {
    id: "flexpay",
    title: "FlexPay",
    href: "/admin/flexpay",
    icon: "🧾",
    fetchStats: async (supabase) => {
      const plans = () => supabase.from("payment_plans").select("id", { count: "exact", head: true });
      const open = ["reserved", "active_installment"];
      const [heldRows, active, dueSoon, expired, refunds] = await Promise.all([
        fetchAll<{ vendor_net: number }>((from, to) =>
          supabase
            .from("transactions")
            .select("vendor_net")
            .eq("status", "success")
            .eq("settlement_status", "held")
            .order("id")
            .range(from, to)
        ),
        countOf(plans().in("status", open)),
        countOf(plans().in("status", open).gte("deadline", ago(0)).lt("deadline", ahead(3 * DAY))),
        countOf(plans().eq("status", "cancelled_incomplete")),
        countOf(supabase.from("flexpay_refund_requests").select("id", { count: "exact", head: true }).eq("status", "pending")),
      ]);
      return [
        { label: "Held for Organizers", value: naira(sum(heldRows, "vendor_net")) },
        { label: "Open Plans", value: active },
        { label: "Due in 72 Hours", value: dueSoon, status: dueSoon > 0 ? "warning" : undefined },
        { label: "Expired Unpaid", value: expired },
        { label: "Refund Requests", value: refunds, status: refunds > 0 ? "alert" : undefined },
      ];
    },
  },
  {
    id: "websites",
    title: "Event Websites",
    href: "/admin/features#websites",
    icon: "🌐",
    fetchStats: async (supabase) => {
      const sites = () => supabase.from("event_sites").select("id", { count: "exact", head: true });
      const [live, unpublished, drafts, renewals, expired, sales] = await Promise.all([
        countOf(sites().not("published_at", "is", null)),
        countOf(sites().not("paid_at", "is", null).is("published_at", null).is("expired_at", null)),
        countOf(sites().is("paid_at", null)),
        countOf(sites().eq("plan", "recurring").not("published_at", "is", null).lt("entitlement_until", ahead(14 * DAY))),
        countOf(sites().not("expired_at", "is", null)),
        fetchAll<{ amount: number }>((from, to) =>
          supabase.from("transactions").select("amount").like("reference", "WEB-%").eq("status", "success").order("id").range(from, to)
        ),
      ]);
      return [
        { label: "Live", value: live },
        { label: "Paid, Not Published", value: unpublished, status: unpublished > 0 ? "warning" : undefined },
        { label: "Unpaid Drafts", value: drafts },
        { label: "Renewals Due (14 Days)", value: renewals, status: renewals > 0 ? "warning" : undefined },
        { label: "Expired", value: expired },
        { label: "Website Sales", value: naira(sum(sales, "amount")) },
      ];
    },
  },
  {
    id: "embeds",
    title: "Website Embeds",
    href: "/admin/features#embeds",
    icon: "🧩",
    fetchStats: async (supabase) => {
      const [active, paused, sales] = await Promise.all([
        countOf(supabase.from("event_embeds").select("id", { count: "exact", head: true }).eq("active", true)),
        countOf(supabase.from("event_embeds").select("id", { count: "exact", head: true }).eq("active", false)),
        fetchAll<{ amount: number }>((from, to) =>
          supabase.from("transactions").select("amount").not("source_embed_id", "is", null).eq("status", "success").order("id").range(from, to)
        ),
      ]);
      return [
        { label: "Active Embeds", value: active },
        { label: "Paused", value: paused },
        { label: "Orders From Embeds", value: sales.length },
        { label: "Embed Sales", value: naira(sum(sales, "amount")) },
      ];
    },
  },
  {
    id: "transport",
    title: "Transport Routes",
    href: "/admin/features#transport",
    icon: "🚌",
    fetchStats: async (supabase) => {
      const [routes, upcoming, cancelled, seats, refunds, sales] = await Promise.all([
        countOf(supabase.from("events").select("id", { count: "exact", head: true }).eq("has_departures", true).eq("status", "published").is("deleted_at", null)),
        countOf(supabase.from("event_departures").select("id", { count: "exact", head: true }).eq("status", "scheduled").gte("departs_at", ago(0))),
        countOf(supabase.from("event_departures").select("id", { count: "exact", head: true }).eq("status", "cancelled")),
        countOf(supabase.from("tickets").select("id", { count: "exact", head: true }).not("departure_id", "is", null).in("status", ["active", "used"])),
        countOf(supabase.from("ticket_refund_requests").select("id", { count: "exact", head: true }).eq("status", "requested")),
        fetchAll<{ amount: number }>((from, to) =>
          supabase.from("transactions").select("amount").not("departure_id", "is", null).eq("status", "success").order("id").range(from, to)
        ),
      ]);
      return [
        { label: "Published Routes", value: routes },
        { label: "Upcoming Departures", value: upcoming },
        { label: "Cancelled Departures", value: cancelled },
        { label: "Seats Sold", value: seats },
        { label: "Refund Requests", value: refunds, status: refunds > 0 ? "warning" : undefined },
        { label: "Transport Sales", value: naira(sum(sales, "amount")) },
      ];
    },
  },
  {
    id: "users",
    title: "Users",
    href: "/admin/users",
    icon: "👥",
    superAdminOnly: true,
    fetchStats: async (supabase) => {
      const { count: total } = await supabase.from("profiles").select("id", { count: "exact", head: true });
      const { count: vendors } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "vendor");
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { count: newThisWeek } = await supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", weekAgo);
      return [
        { label: "Total Accounts", value: total ?? 0 },
        { label: "Organizers", value: vendors ?? 0 },
        { label: "New This Week", value: newThisWeek ?? 0 },
      ];
    },
  },
  {
    id: "vendors",
    title: "Vendors",
    href: "/admin/vendors",
    icon: "🏪",
    fetchStats: async (supabase) => {
      const { count: total } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "vendor");
      // Verification flag lives in the JSONB vendor_details column
      // (vendor_details.verified), set by /api/admin/vendors/verify. There is no
      // top-level `vendor_verified` column — querying it silently returns 0.
      const { count: pending } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "vendor")
        .filter("vendor_details->>verified", "is", "null");
      const p = pending ?? 0;
      return [
        { label: "Total Vendors", value: total ?? 0 },
        { label: "Pending Verification", value: p, status: p > 0 ? "warning" : "ok" },
      ];
    },
  },
  {
    id: "events",
    title: "Events",
    href: "/admin/events",
    icon: "📅",
    fetchStats: async (supabase) => {
      const { count: total } = await supabase.from("events").select("id", { count: "exact", head: true });
      const { count: live } = await supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "published").is("deleted_at", null).or(`end_date.gte.${ago(0)},has_departures.eq.true`);
      const { count: draft } = await supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "draft");
      const l = live ?? 0;
      return [
        { label: "Total Events", value: total ?? 0 },
        { label: "On Sale or Running", value: l, status: l > 0 ? "ok" : "warning" },
        { label: "Draft", value: draft ?? 0 },
      ];
    },
  },
  {
    id: "professionals",
    title: "Professionals",
    href: "/admin/professionals",
    icon: "🎯",
    fetchStats: async (supabase) => {
      const { count: total } = await supabase.from("professionals").select("id", { count: "exact", head: true });
      const { count: pending } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("status", "pending");
      const { count: approved } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("status", "approved");
      const { count: suspended } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("status", "suspended");
      const p = pending ?? 0;
      return [
        { label: "Total", value: total ?? 0 },
        { label: "Pending Review", value: p, status: p > 0 ? "alert" : "ok" },
        { label: "Approved", value: approved ?? 0, status: "ok" },
        { label: "Suspended", value: suspended ?? 0, status: (suspended ?? 0) > 0 ? "warning" : "ok" },
      ];
    },
  },
  {
    id: "withdrawals",
    title: "Withdrawals",
    href: "/admin/withdrawals",
    icon: "💸",
    fetchStats: async (supabase) => {
      const { count: pending } = await supabase.from("withdrawals").select("id", { count: "exact", head: true }).eq("status", "pending");
      const { data: paidRows } = await supabase.from("withdrawals").select("amount").eq("status", "approved");
      const totalPaid = (paidRows ?? []).reduce((sum: number, r: { amount: number }) => sum + (Number(r.amount) || 0), 0);
      const p = pending ?? 0;
      return [
        { label: "Pending Requests", value: p, status: p > 0 ? "alert" : "ok" },
        { label: "Total Paid Out", value: `₦${totalPaid.toLocaleString()}` },
      ];
    },
  },
  {
    id: "coupons",
    title: "Coupons",
    href: "/admin/coupons",
    icon: "🏷️",
    fetchStats: async (supabase) => {
      const { count: total } = await supabase.from("coupons").select("id", { count: "exact", head: true });
      const now = new Date().toISOString();
      const { count: active } = await supabase
        .from("coupons")
        .select("id", { count: "exact", head: true })
        .lte("valid_from", now)
        .or(`valid_until.is.null,valid_until.gte.${now}`);
      const { count: global } = await supabase.from("coupons").select("id", { count: "exact", head: true }).is("event_id", null);
      return [
        { label: "Total", value: total ?? 0 },
        { label: "Active", value: active ?? 0 },
        { label: "Global", value: global ?? 0 },
      ];
    },
  },
  {
    id: "system",
    title: "System Config",
    href: "/admin/system",
    icon: "⚙️",
    superAdminOnly: true,
    fetchStats: async (supabase) => {
      const { data } = await supabase
        .from("system_configurations")
        .select("key, value")
        .in("key", ["platform_markup", "general_configs"]);
      type ConfigValue = { percentage?: number; zero_fee_mode?: boolean; enable_guest_checkout?: boolean; global_announcement?: string };
      const pm = (data?.find((d: { key: string; value: ConfigValue }) => d.key === "platform_markup")?.value ?? {}) as ConfigValue;
      const gc = (data?.find((d: { key: string; value: ConfigValue }) => d.key === "general_configs")?.value ?? {}) as ConfigValue;
      return [
        { label: "Platform Fee", value: `${pm?.percentage ?? DEFAULT_PLATFORM_FEE_PERCENT}%` },
        { label: "Zero-Fee Mode", value: pm?.zero_fee_mode ? "ON ⚠️" : "OFF", status: pm?.zero_fee_mode ? "warning" : "ok" },
        { label: "Guest Checkout", value: gc?.enable_guest_checkout !== false ? "Enabled" : "Disabled" },
      ];
    },
  },
];
