import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { loadTicketForm, siteUrl } from "@/lib/checkout/public-form";
import SponsorForm from "./SponsorForm";

export const metadata: Metadata = { title: "Sponsor tickets — ASIKKO" };
export const dynamic = "force-dynamic";

export default async function SponsorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect(`/login?next=/events/${slug}/sponsor`);

  const admin = adminSupabase();
  const { data: event } = await admin.from("events").select("*").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!event) notFound();
  const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const form = await loadTicketForm(event);
  const tiers = form.tiers.filter((t) => t.price > 0 && !t.soldOut);
  const open = !form.closedMessage && tiers.length > 0 && new Date(event.start_date) > new Date();

  return (
    <main data-bare-page className="min-h-dvh bg-[#F5F0E8] px-4 py-8 text-zinc-900">
      <div className="mx-auto max-w-xl">
        <Link href={`/events/${slug}`} className="inline-flex min-h-11 items-center text-sm font-bold text-zinc-600">
          Back to event
        </Link>
        <h1 className="mt-2 font-heading text-3xl font-extrabold">Sponsor tickets</h1>
        <p className="mt-2 text-zinc-600">
          Pay for a block of tickets to <strong>{event.title}</strong>, then share your own link so people can claim them free.
        </p>
        <div className="mt-6 rounded-3xl border border-[#E0DAD0] bg-white p-5 sm:p-8">
          {open ? (
            <SponsorForm eventId={event.id} tiers={tiers} feePercent={form.feePercent} absorbFees={form.absorbFees} defaultName={profile?.full_name ?? ""} siteUrl={siteUrl()} />
          ) : (
            <p className="py-6 text-center font-bold">Sponsorship isn&apos;t available for this event right now.</p>
          )}
        </div>
      </div>
    </main>
  );
}
