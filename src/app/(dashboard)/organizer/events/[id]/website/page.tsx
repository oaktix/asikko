import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { loadTicketForm } from "@/lib/checkout/public-form";
import { applyTemplate, siteSchema } from "@/lib/sites/content";
import { sitesRootDomain } from "@/lib/sites/domain";
import { siteEventInfo } from "@/lib/sites/info";
import { siteHasExpired } from "@/lib/sites/slots";
import { getSitePrice } from "@/lib/sites/price";
import SiteEditor from "@/components/sites/SiteEditor";

export const dynamic = "force-dynamic";

export default async function EventWebsitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await getOwnedEvent(id);
  if (!owned) notFound();
  const { event } = owned;
  const admin = adminSupabase();
  const [{ data: site }, price, form] = await Promise.all([
    admin.from("event_sites").select("*").eq("event_id", id).maybeSingle(),
    getSitePrice(admin),
    loadTicketForm(event),
  ]);
  const saved = siteSchema.safeParse(site?.draft).data;

  return (
    <div className="space-y-6 pb-12">
      <div>
        <Link href="/organizer/events" className="text-xs font-bold text-zinc-400 hover:text-white">
          Back to My Events
        </Link>
        <h1 className="mt-3 font-heading text-3xl font-black text-white">Event website</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          {event.title}.{" "}
          <Link href="/features/event-websites" className="font-bold text-white underline">
            How it works
          </Link>
        </p>
      </div>
      <SiteEditor
        event={{ id, slug: event.slug, description: event.description }}
        info={siteEventInfo(event)}
        form={form}
        initial={saved ?? applyTemplate("concert", event)}
        isNew={!saved}
        paid={Boolean(site?.paid_at)}
        price={price}
        subdomain={site?.subdomain ?? null}
        rootDomain={sitesRootDomain()}
        publishedAt={site?.published_at ?? null}
        ended={siteHasExpired(event)}
      />
    </div>
  );
}
