import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Calendar, Gift, MapPin } from "lucide-react";
import { adminSupabase } from "@/lib/supabase/admin";
import { eventDate, eventTime } from "@/lib/event-time";
import type { TicketFormField } from "@/components/checkout/TicketForm";
import ClaimForm from "./ClaimForm";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  const { data } = await adminSupabase()
    .from("ticket_sponsorships")
    .select("sponsor_name, message, tier_name, quantity, claimed, status, events(title, slug, status, start_date, venue_details, featured_image, registration_fields)")
    .eq("slug", slug)
    .maybeSingle();
  if (!data || data.status !== "active") return null;
  const event = Array.isArray(data.events) ? data.events[0] : data.events;
  return event ? { ...data, event } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const gift = await load((await params).slug);
  if (!gift) return { title: "Gift link not found" };
  const title = `${gift.sponsor_name} got you a ticket to ${gift.event.title}`;
  return {
    title,
    description: "Claim your free ticket on Asikko.",
    openGraph: { title, images: gift.event.featured_image ? [gift.event.featured_image] : undefined },
    robots: { index: false },
  };
}

export default async function GiftPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gift = await load(slug);
  if (!gift) notFound();
  const left = gift.quantity - gift.claimed;
  const closed = gift.event.status !== "published" || new Date(gift.event.start_date) <= new Date();

  return (
    <main data-bare-page className="grid min-h-dvh place-items-center bg-[#0D0D0D] p-4 text-zinc-900">
      <article className="w-full max-w-lg overflow-hidden rounded-3xl bg-[#F5F0E8] shadow-2xl">
        {gift.event.featured_image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={gift.event.featured_image} alt="" className="h-48 w-full object-cover sm:h-60" />
        )}
        <div className="p-6 sm:p-8">
          <p className="flex items-center gap-2 text-sm font-bold text-[#E02C10]">
            <Gift className="h-4 w-4" aria-hidden /> A gift from {gift.sponsor_name}
          </p>
          <h1 className="mt-2 font-heading text-3xl font-extrabold leading-tight">{gift.event.title}</h1>
          <p className="mt-3 flex items-center gap-2 text-sm text-zinc-700">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden />
            {eventDate(gift.event.start_date, "full")}, {eventTime(gift.event.start_date)}
          </p>
          <p className="mt-1 flex items-center gap-2 text-sm text-zinc-700">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden />
            {(gift.event.venue_details as { name?: string } | null)?.name || "Online"}
          </p>
          {gift.message && (
            <blockquote className="mt-5 border-l-4 border-[#FF3D1F] pl-4 text-zinc-700">{gift.message}</blockquote>
          )}
          <div className="mt-6">
            {closed || left <= 0 ? (
              <p className="rounded-xl bg-white p-4 text-center font-bold">
                {closed ? "Tickets can no longer be claimed." : "All the sponsored tickets have been claimed."}
              </p>
            ) : (
              <>
                <p className="mb-4 text-sm font-semibold">
                  {gift.tier_name} ticket, free. {left} of {gift.quantity} left.
                </p>
                <ClaimForm slug={slug} fields={(gift.event.registration_fields ?? []) as TicketFormField[]} />
              </>
            )}
          </div>
        </div>
      </article>
    </main>
  );
}
