import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { loadTicketForm } from "@/lib/checkout/public-form";
import { applyTemplate, siteSchema, startingTemplate } from "@/lib/sites/content";
import { sitesRootDomain } from "@/lib/sites/domain";
import { siteEventInfo } from "@/lib/sites/info";
import { siteIsExpired, siteHasExpired } from "@/lib/sites/slots";
import { getRecurringSitePrice, getSitePrice } from "@/lib/sites/price";
import SiteEditor from "@/components/sites/SiteEditor";
import RouteWebsiteStatus from "@/components/sites/RouteWebsiteStatus";

export const dynamic = "force-dynamic";

export default async function EventWebsitePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ template?: string }> }) {
  const { id } = await params;
  const owned = await getOwnedEvent(id);
  if (!owned) notFound();
  const { event } = owned;
  const { template } = await searchParams;
  const admin = adminSupabase();
  const route = event.has_departures === true;
  const [{ data: site }, eventPrice, routePrice, form] = await Promise.all([
    admin.from("event_sites").select("*").eq("event_id", id).maybeSingle(),
    getSitePrice(admin),
    getRecurringSitePrice(admin),
    loadTicketForm(event),
  ]);
  const saved = siteSchema.safeParse(site?.draft).data;
  // Routes buy the one-year plan. The plan on an existing site is what counts.
  const yearly = site?.paid_at ? site.plan === "recurring" : route;
  const price = yearly ? routePrice : eventPrice;
  const isRouteSite = site?.plan === "recurring";
  const ended = site ? siteIsExpired(site, event) : siteHasExpired(event);

  return (
    <div className="space-y-6 pb-12">
      <div>
        <Link href="/organizer/websites" className="text-xs font-bold text-zinc-400 hover:text-white">
          Back to Websites & Embeds
        </Link>
        <h1 className="mt-3 font-heading text-3xl font-black text-white">{route ? "Route website" : "Event website"}</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          {event.title}.{" "}
          <Link href={route ? "/features/transport-routes" : "/features/event-websites"} className="font-bold text-white underline">
            How it works
          </Link>
        </p>
      </div>
      {isRouteSite && site?.paid_at && (
        <RouteWebsiteStatus
          eventId={id}
          entitlementUntil={site.entitlement_until ?? null}
          renewPrice={routePrice}
          renewalOpen={!siteHasExpired(event)}
        />
      )}
      <SiteEditor
        event={{ id, slug: event.slug, description: event.description }}
        info={siteEventInfo(event, form.departures)}
        form={form}
        initial={saved ?? applyTemplate(startingTemplate(event, template), event)}
        isNew={!saved}
        paid={Boolean(site?.paid_at)}
        price={price}
        yearly={yearly}
        subdomain={site?.subdomain ?? null}
        rootDomain={sitesRootDomain()}
        publishedAt={site?.published_at ?? null}
        ended={ended}
      />
    </div>
  );
}
