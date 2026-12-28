import Link from "next/link";
import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/checkout/public-form";
import CopyLink from "@/components/ui/CopyLink";

export const dynamic = "force-dynamic";

export default async function SponsorshipsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/sponsorships");
  const { data } = await supabase
    .from("ticket_sponsorships")
    .select("id, slug, tier_name, quantity, claimed, status, reference, events(title, start_date)")
    .eq("sponsor_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-heading text-3xl font-black text-white">Sponsored tickets</h1>
        <p className="mt-1 text-sm text-[#8D969E]">
          Share each link so people can claim a free ticket.{" "}
          <Link href="/features/sponsored-tickets" className="font-bold text-white underline">How it works</Link>
        </p>
      </div>
      {!data?.length ? (
        <div className="rounded-[20px] border border-white/10 bg-[#16181A] p-10 text-center">
          <Gift className="mx-auto h-10 w-10 text-zinc-500" />
          <p className="mt-3 font-bold text-white">Nothing sponsored yet</p>
          <p className="mt-1 text-sm text-[#8D969E]">Open any paid event and choose Sponsor tickets. A new link appears here once payment is confirmed.</p>
          <Link href="/events" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-black">Find an event</Link>
        </div>
      ) : (
        data.map((s) => {
          const event = (Array.isArray(s.events) ? s.events[0] : s.events) as { title: string; start_date: string } | null;
          const ended = event ? new Date(event.start_date) <= new Date() : true;
          return (
            <section key={s.id} className="space-y-4 rounded-[20px] border border-white/10 bg-[#16181A] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-lg font-bold text-white">{event?.title}</h2>
                  <p className="text-xs text-[#8D969E]">{s.tier_name}</p>
                </div>
                <p className="text-sm font-bold text-white">{s.claimed} of {s.quantity} claimed</p>
              </div>
              <progress value={s.claimed} max={s.quantity} className="h-2 w-full accent-[#FF3D1F]" aria-label="Tickets claimed" />
              {ended ? <p className="text-sm text-[#8D969E]">This link has expired.</p> : <CopyLink url={`${siteUrl()}/gift/${s.slug}`} />}
            </section>
          );
        })
      )}
    </div>
  );
}
