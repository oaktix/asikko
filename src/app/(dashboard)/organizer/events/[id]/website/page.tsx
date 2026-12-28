import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { applyTemplate, siteSchema } from "@/lib/sites/content";
import { sitesRootDomain } from "@/lib/sites/domain";
import { siteEventInfo } from "@/lib/sites/info";
import { getSitePrice } from "@/lib/sites/price";
import BuyWebsite from "@/components/sites/BuyWebsite";
import SiteEditor from "@/components/sites/SiteEditor";

export const dynamic = "force-dynamic";

export default async function EventWebsitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await getOwnedEvent(id);
  if (!owned) notFound();
  const admin = adminSupabase();
  const { data: site } = await admin.from("event_sites").select("*").eq("event_id", id).maybeSingle();
  const root = sitesRootDomain();

  return (
    <div className="space-y-6 pb-12">
      <div>
        <Link href="/organizer/events" className="text-xs font-bold text-zinc-400 hover:text-white">
          Back to My Events
        </Link>
        <h1 className="mt-3 font-heading text-3xl font-black text-white">Event website</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          {owned.event.title}.{" "}
          <Link href="/features/event-websites" className="font-bold text-white underline">
            How it works
          </Link>
        </p>
      </div>
      {site?.paid_at ? (
        <SiteEditor
          event={{ id, title: owned.event.title, description: owned.event.description, featured_image: owned.event.featured_image }}
          info={siteEventInfo(owned.event)}
          initial={siteSchema.safeParse(site.draft).data ?? applyTemplate("concert", owned.event)}
          subdomain={site.subdomain}
          rootDomain={root}
          publishedAt={site.published_at}
        />
      ) : (
        <BuyWebsite eventId={id} suggested={site?.subdomain ?? owned.event.slug} rootDomain={root} price={await getSitePrice(admin)} />
      )}
    </div>
  );
}
