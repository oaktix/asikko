import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, Globe } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { eventDate } from "@/lib/event-time";
import { TEMPLATES } from "@/lib/sites/content";
import { sitesRootDomain } from "@/lib/sites/domain";
import { getRecurringSitePrice, getSitePrice } from "@/lib/sites/price";
import { DAY_MS, SITE_DAYS_AFTER_EVENT, siteExpiresAt, siteHasExpired, siteIsExpired } from "@/lib/sites/slots";
import RenewWebsiteButton from "@/components/sites/RenewWebsiteButton";
import WebsiteActions from "@/components/sites/WebsiteActions";

export const metadata: Metadata = { title: "Websites & Embeds | ASIKKO" };
export const dynamic = "force-dynamic";

interface EventItem {
  id: string;
  title: string;
  start_date: string;
  end_date: string | null;
  has_departures: boolean | null;
}
interface SiteItem {
  event_id: string;
  subdomain: string | null;
  plan: string | null;
  paid_at: string | null;
  published_at: string | null;
  entitlement_until: string | null;
  draft: Record<string, unknown> | null;
}

const link = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white hover:bg-white/10";

export default async function WebsitesPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/organizer/websites");

  // Set when the organizer arrives from a template preview.
  const requested = (await searchParams).template;
  const chosen = TEMPLATES.find((t) => t.key === requested);

  const { data: eventRows, error: eventsError } = await supabase
    .from("events")
    .select("id, title, start_date, end_date, has_departures")
    .eq("organizer_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (eventsError) throw new Error(`Events lookup failed: ${eventsError.message}`);
  const events = eventRows as EventItem[];
  const ids = events.map((e) => e.id);

  const [sites, embeds, yearPrice, eventPrice] = await Promise.all([
    ids.length ? supabase.from("event_sites").select("event_id, subdomain, plan, paid_at, published_at, entitlement_until, draft").in("event_id", ids) : { data: [], error: null },
    ids.length ? supabase.from("event_embeds").select("event_id").eq("active", true).in("event_id", ids) : { data: [], error: null },
    getRecurringSitePrice(supabase),
    getSitePrice(supabase),
  ]);
  const failed = sites.error ?? embeds.error;
  if (failed) throw new Error(`Websites lookup failed: ${failed.message}`);

  // A cleared website keeps its row, so a late payment still has somewhere to land.
  const siteFor = new Map(
    ((sites.data ?? []) as SiteItem[]).filter((s) => s.paid_at || Object.keys(s.draft ?? {}).length > 0).map((s) => [s.event_id, s]),
  );
  const embedCount = new Map<string, number>();
  for (const e of embeds.data ?? []) embedCount.set(e.event_id, (embedCount.get(e.event_id) ?? 0) + 1);

  const withSite = events.filter((e) => siteFor.has(e.id));
  const without = events.filter((e) => !siteFor.has(e.id));
  const now = new Date().getTime();

  const tools = (event: EventItem) => {
    const count = embedCount.get(event.id) ?? 0;
    return (
      <>
        <Link href={`/organizer/events/${event.id}/embed`} className={link}>{count ? `Embeds (${count} on)` : "Embed on your site"}</Link>
        <Link href={`/organizer/events/${event.id}/departures`} className={link}>{event.has_departures ? "Departures" : "Make it a transport route"}</Link>
      </>
    );
  };

  return (
    <div className="space-y-10 pb-12">
      <div className="border-b border-white/10 pb-6">
        <h1 className="font-heading text-3xl font-black tracking-tight text-white sm:text-4xl">Websites &amp; Embeds</h1>
        <p className="mt-2 max-w-2xl text-[#8D969E]">
          Build a website for an event or transport route, or sell tickets on a site you already have.{" "}
          <Link href="/templates" className="font-bold text-white underline">See the templates</Link>
        </p>
      </div>

      {events.length === 0 && (
        <div className="rounded-[20px] border border-white/10 bg-[#16181A] p-12 text-center">
          <Globe className="mx-auto h-10 w-10 text-zinc-500" aria-hidden />
          <p className="mt-4 text-lg font-bold text-white">Create an event first</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#8D969E]">Every website and embed belongs to an event. You can pick a website design while you create it.</p>
          <Link href="/organizer/events/new" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-white px-7 text-sm font-bold text-black">Create event</Link>
        </div>
      )}

      {withSite.length > 0 && (
        <section aria-labelledby="your-websites">
          <h2 id="your-websites" className="font-heading text-xl font-bold text-white">Your websites</h2>
          <ul className="mt-4 space-y-4">
            {withSite.map((event) => {
              const site = siteFor.get(event.id)!;
              const yearly = site.plan === "recurring";
              const expired = siteIsExpired(site, event);
              const ends = site.paid_at ? siteExpiresAt(site, event) : null;
              const daysLeft = ends ? Math.ceil((ends.getTime() - now) / DAY_MS) : null;
              // Event websites offer renewal once the end is in sight; routes can renew any time.
              const canRenew = Boolean(site.paid_at) && (yearly ? !siteHasExpired(event) : daysLeft !== null && daysLeft <= SITE_DAYS_AFTER_EVENT);
              const live = Boolean(site.published_at) && !expired;
              const status = !site.paid_at ? "Draft" : expired ? "Expired" : live ? "Live" : "Paid, not published";
              const address = site.subdomain ? `${site.subdomain}.${sitesRootDomain()}` : null;
              return (
                <li key={event.id} className="rounded-[20px] border border-white/10 bg-[#16181A] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0">
                      <h3 className="font-heading text-lg font-bold text-white">{event.title}</h3>
                      <p className="mt-1 break-all text-sm text-[#8D969E]">{address ?? "No address yet"}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${live ? "bg-[#3D6B4A]/30 text-[#7FD39A]" : expired ? "bg-[#FF3D1F]/15 text-[#FF7A63]" : "bg-white/10 text-zinc-200"}`}>{status}</span>
                  </div>
                  <p className={`mt-3 text-sm ${daysLeft !== null && daysLeft <= 14 ? "font-semibold text-[#FF7A63]" : "text-zinc-300"}`}>
                    {!ends
                      ? "Free to edit. You pay when you publish."
                      : expired
                        ? `Went offline on ${eventDate(ends)}.`
                        : `Online until ${eventDate(ends)}, ${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`}
                    {ends && !yearly && ` Each renewal adds ${SITE_DAYS_AFTER_EVENT} days.`}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <Link href={`/organizer/events/${event.id}/website`} className="inline-flex min-h-11 items-center rounded-full bg-white px-5 text-xs font-bold text-black">Edit website</Link>
                    {live && address && (
                      <a href={`https://${address}`} target="_blank" rel="noopener" className={link}>View <ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
                    )}
                    {canRenew && <RenewWebsiteButton eventId={event.id} price={yearly ? yearPrice : eventPrice} />}
                    {tools(event)}
                    <WebsiteActions eventId={event.id} title={event.title} live={Boolean(site.published_at)} paid={Boolean(site.paid_at)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {without.length > 0 && (
        <section aria-labelledby="no-website">
          <h2 id="no-website" className="font-heading text-xl font-bold text-white">{chosen ? `Use ${chosen.name} for` : "Events without a website"}</h2>
          <ul className="mt-4 divide-y divide-white/10 rounded-[20px] border border-white/10 bg-[#16181A]">
            {without.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
                <div className="min-w-0">
                  <h3 className="font-bold text-white">{event.title}</h3>
                  <p className="text-sm text-[#8D969E]">{event.has_departures ? "Transport route" : eventDate(event.start_date)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!siteHasExpired(event) && (
                    <Link href={`/organizer/events/${event.id}/website${chosen ? `?template=${chosen.key}` : ""}`} className="inline-flex min-h-11 items-center rounded-full bg-[#FF3D1F] px-5 text-xs font-bold text-white">Create website</Link>
                  )}
                  {tools(event)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
