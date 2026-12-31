import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { loadTicketForm } from "@/lib/checkout/public-form";
import { siteSchema } from "@/lib/sites/content";
import { sitesRootDomain } from "@/lib/sites/domain";
import { siteEventInfo } from "@/lib/sites/info";
import { siteIsExpired } from "@/lib/sites/slots";
import SiteRenderer from "@/components/sites/SiteRenderer";
import TicketForm from "@/components/checkout/TicketForm";

export const dynamic = "force-dynamic";

const load = cache(async (subdomain: string) => {
  const { data } = await adminSupabase()
    .from("event_sites")
    .select("published, paid_at, plan, entitlement_until, events(*)")
    .eq("subdomain", subdomain)
    .maybeSingle();
  const event = data && (Array.isArray(data.events) ? data.events[0] : data.events);
  const content = siteSchema.safeParse(data?.published);
  if (!data?.paid_at || !event || event.deleted_at || !content.success) return null;
  // A route website whose paid year has run out goes dark, even before the cron runs.
  if (siteIsExpired(data, event)) return null;
  return { event, content: content.data };
});

export async function generateMetadata({ params }: { params: Promise<{ subdomain: string }> }): Promise<Metadata> {
  const { subdomain } = await params;
  const site = await load(subdomain);
  if (!site) return { title: "Website not found", robots: { index: false } };
  const title = site.content.seo.title || site.event.title;
  const description = site.content.seo.description || site.event.description?.replace(/\s+/g, " ").slice(0, 170) || undefined;
  const hero = site.content.sections.find((s) => s.type === "hero");
  const image = (hero?.type === "hero" && hero.image) || site.event.featured_image;
  const url = `https://${subdomain}.${sitesRootDomain()}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", images: image ? [image] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  };
}

export default async function EventSitePage({ params }: { params: Promise<{ subdomain: string }> }) {
  const site = await load((await params).subdomain);
  if (!site) notFound();
  const form = await loadTicketForm(site.event);
  return (
    <main data-bare-page className="min-h-dvh">
      <SiteRenderer content={site.content} info={siteEventInfo(site.event, form.departures)} tickets={<TicketForm {...form} />} />
    </main>
  );
}
