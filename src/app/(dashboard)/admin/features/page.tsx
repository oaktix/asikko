import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { eventDate, eventTime } from "@/lib/event-time";
import { sitesRootDomain } from "@/lib/sites/domain";
import { siteExpiresAt } from "@/lib/sites/slots";
import { jobIsLate } from "@/lib/cron-schedule";
import ResolvePaymentButton from "@/components/admin/ResolvePaymentButton";

export const metadata: Metadata = { title: "Sites & Routes – ASIKKO Admin" };
export const dynamic = "force-dynamic";

const LIMIT = 100;

type EventRef = { title: string; start_date: string; end_date: string | null };
type SiteRow = {
  id: string; subdomain: string | null; plan: string | null; paid_at: string | null;
  published_at: string | null; expired_at: string | null; entitlement_until: string | null; events: EventRef | null;
};
type EmbedRow = { id: string; name: string; origins: string[]; active: boolean; events: { title: string } | null };
type DepartureRow = {
  id: string; departs_at: string; tiers: { capacity?: number | string | null }[] | null;
  events: { title: string; route_origin: string | null; route_destination: string | null } | null;
};

const naira = (n: number) => `₦${n.toLocaleString()}`;

function siteStatus(site: SiteRow): string {
  if (site.published_at) return "Live";
  if (site.expired_at) return "Expired";
  return site.paid_at ? "Paid, not published" : "Draft";
}

function Section({ id, title, note, head, rows, failed, empty }: {
  id: string; title: string; note: string; head: string[]; rows: { key: string; cells: React.ReactNode[] }[]; failed: boolean; empty: string;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-[20px] border border-black/[0.08] bg-white p-6 dark:border-white/10 dark:bg-[#16181A]">
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500">{note}</p>
      {failed ? (
        <p role="alert" className="mt-6 text-sm font-semibold text-[#FF3D1F]">This list couldn&apos;t be loaded. Refresh to try again.</p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-sm text-zinc-500">{empty}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/[0.08] text-xs text-zinc-500 dark:border-white/10">
                {head.map((h) => <th key={h} scope="col" className="py-2 pr-4 font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-black/[0.04] text-zinc-800 last:border-0 dark:border-white/5 dark:text-zinc-200">
                  {row.cells.map((cell, i) => <td key={head[i]} className="py-3 pr-4 align-top">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function AdminFeaturesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/features");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin" && profile?.role !== "super_admin") redirect("/dashboard");

  const admin = adminSupabase();
  const [sites, embeds, departures, messages, jobs] = await Promise.all([
    admin
      .from("event_sites")
      .select("id, subdomain, plan, paid_at, published_at, expired_at, entitlement_until, events(title, start_date, end_date)")
      .order("updated_at", { ascending: false })
      .limit(LIMIT),
    admin.from("event_embeds").select("id, name, origins, active, events(title)").order("created_at", { ascending: false }).limit(LIMIT),
    admin
      .from("event_departures")
      .select("id, departs_at, tiers, events(title, route_origin, route_destination)")
      .eq("status", "scheduled")
      .gte("departs_at", new Date().toISOString())
      .order("departs_at")
      .limit(LIMIT),
    admin
      .from("payment_webhook_events")
      .select("id, type, reference, status, detail, received_at")
      .in("status", ["needs_review", "failed", "received"])
      .order("received_at", { ascending: false })
      .limit(LIMIT),
    admin.from("cron_jobs").select("name, last_run_at, ok, detail").order("name"),
  ]);

  const siteRows = (sites.data ?? []) as unknown as SiteRow[];
  const embedRows = (embeds.data ?? []) as unknown as EmbedRow[];
  const departureRows = (departures.data ?? []) as unknown as DepartureRow[];

  const embedSales = new Map<string, { orders: number; amount: number }>();
  const seatsSold = new Map<string, number>();
  let salesFailed = false;
  let seatsFailed = false;
  await Promise.all([
    embedRows.length > 0 &&
      fetchAll<{ source_embed_id: string; amount: number }>((from, to) =>
        admin.from("transactions").select("source_embed_id, amount").in("source_embed_id", embedRows.map((e) => e.id)).eq("status", "success").order("id").range(from, to)
      ).then((rows) => {
        for (const r of rows) {
          const s = embedSales.get(r.source_embed_id) ?? { orders: 0, amount: 0 };
          embedSales.set(r.source_embed_id, { orders: s.orders + 1, amount: s.amount + Number(r.amount) });
        }
      }).catch((err) => { console.error("Embed sales lookup failed:", err); salesFailed = true; }),
    departureRows.length > 0 &&
      fetchAll<{ departure_id: string }>((from, to) =>
        admin.from("tickets").select("departure_id").in("departure_id", departureRows.map((d) => d.id)).in("status", ["active", "used"]).order("id").range(from, to)
      ).then((rows) => {
        for (const r of rows) seatsSold.set(r.departure_id, (seatsSold.get(r.departure_id) ?? 0) + 1);
      }).catch((err) => { console.error("Departure seats lookup failed:", err); seatsFailed = true; }),
  ]);

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">Sites &amp; Routes</h1>
        <p className="mt-1 text-sm text-zinc-500">Payments that need attention, scheduled jobs, event websites, embeds and transport departures.</p>
      </div>

      <Section
        id="payments"
        title="Payments that need you"
        note="Money that arrived but couldn't be matched to an order, and payment messages that failed. Refund or fix these from your Bachs dashboard."
        head={["Order", "Problem", "Status", "Received", "Action"]}
        failed={Boolean(messages.error)}
        empty="Nothing needs your attention."
        rows={(messages.data ?? []).map((m) => ({
          key: m.id,
          cells: [
            m.reference ?? "No reference",
            m.detail ?? m.type,
            m.status === "needs_review" ? "Needs review" : "Retrying",
            `${eventDate(m.received_at)}, ${eventTime(m.received_at)}`,
            m.status === "needs_review" ? <ResolvePaymentButton key="resolve" id={m.id} /> : "None yet",
          ],
        }))}
      />

      <Section
        id="jobs"
        title="Scheduled jobs"
        note="Each job appears after its first run."
        head={["Job", "Last run", "Result"]}
        failed={Boolean(jobs.error)}
        empty="No jobs have run yet."
        rows={(jobs.data ?? []).map((j) => ({
          key: j.name,
          cells: [j.name, `${eventDate(j.last_run_at)}, ${eventTime(j.last_run_at)}`, !j.ok ? `Failed: ${j.detail ?? "unknown"}` : jobIsLate(j) ? "Overdue" : "OK"],
        }))}
      />

      <Section
        id="websites"
        title="Event websites"
        note={`The ${LIMIT} most recently updated websites.`}
        head={["Event", "Address", "Plan", "Status", "Goes offline"]}
        failed={Boolean(sites.error)}
        empty="No event websites yet."
        rows={siteRows.map((s) => {
          const ends = s.events && s.published_at ? siteExpiresAt(s, s.events) : null;
          return {
            key: s.id,
            cells: [
              s.events?.title ?? "Deleted event",
              s.subdomain ? `${s.subdomain}.${sitesRootDomain()}` : "Not chosen",
              s.plan === "recurring" ? "Route, yearly" : "Event",
              siteStatus(s),
              ends ? eventDate(ends) : "Not live",
            ],
          };
        })}
      />

      <Section
        id="embeds"
        title="Website embeds"
        note={`The ${LIMIT} newest embeds, with paid orders that came through each one.`}
        head={["Embed", "Event", "Allowed websites", "Status", "Orders", "Sales"]}
        failed={Boolean(embeds.error)}
        empty="No embeds yet."
        rows={embedRows.map((e) => {
          const s = embedSales.get(e.id);
          return {
            key: e.id,
            cells: [
              e.name,
              e.events?.title ?? "Deleted event",
              e.origins.join(", "),
              e.active ? "Active" : "Paused",
              salesFailed ? "Unavailable" : s?.orders ?? 0,
              salesFailed ? "Unavailable" : naira(s?.amount ?? 0),
            ],
          };
        })}
      />

      <Section
        id="transport"
        title="Upcoming departures"
        note={`The next ${LIMIT} scheduled departures.`}
        head={["Route", "Leaves", "Seats sold", "Capacity"]}
        failed={Boolean(departures.error)}
        empty="No departures scheduled."
        rows={departureRows.map((d) => {
          const tiers = d.tiers ?? [];
          // A tier without a capacity is unlimited, so the departure has no total.
          const limited = tiers.length > 0 && tiers.every((t) => Number(t.capacity) > 0);
          const route = d.events?.route_origin && d.events.route_destination
            ? `${d.events.route_origin} to ${d.events.route_destination}`
            : d.events?.title ?? "Deleted route";
          return {
            key: d.id,
            cells: [
              route,
              `${eventDate(d.departs_at)}, ${eventTime(d.departs_at)}`,
              seatsFailed ? "Unavailable" : seatsSold.get(d.id) ?? 0,
              limited ? tiers.reduce((n, t) => n + Number(t.capacity), 0) : "No limit",
            ],
          };
        })}
      />
    </div>
  );
}
