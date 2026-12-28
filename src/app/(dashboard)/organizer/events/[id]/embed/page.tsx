import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { siteUrl } from "@/lib/checkout/public-form";
import EmbedManager, { type EmbedRow } from "@/components/organizer/EmbedManager";

export const dynamic = "force-dynamic";

export default async function EventEmbedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await getOwnedEvent(id);
  if (!owned) notFound();

  const admin = adminSupabase();
  const { data: embeds } = await admin
    .from("event_embeds")
    .select("id, name, origins, page_url, active")
    .eq("event_id", id)
    .order("created_at");
  const rows = await Promise.all(
    (embeds ?? []).map(async (e): Promise<EmbedRow> => {
      const { data: txs } = await admin
        .from("transactions")
        .select("vendor_net")
        .eq("source_embed_id", e.id)
        .eq("status", "success");
      return {
        ...e,
        orders: txs?.length ?? 0,
        revenue: (txs ?? []).reduce((sum, t) => sum + Number(t.vendor_net || 0), 0),
      };
    }),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div>
        <Link href="/organizer/events" className="text-xs font-bold text-zinc-400 hover:text-white">
          Back to My Events
        </Link>
        <h1 className="mt-3 font-heading text-3xl font-black text-white">Sell on your website</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          {owned.event.title}. Add your site, then paste two lines of HTML.{" "}
          <Link href="/features/website-embed" className="font-bold text-white underline">
            How it works
          </Link>
        </p>
      </div>
      <EmbedManager eventId={id} slug={owned.event.slug} siteUrl={siteUrl()} embeds={rows} />
    </div>
  );
}
