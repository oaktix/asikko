import Link from "next/link";
import { Bus, CalendarClock, CreditCard, Globe, LayoutTemplate, MousePointerClick, Palette, QrCode, RefreshCw, Rocket, Smartphone, Undo2 } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";
import TemplateGallery from "@/components/sites/TemplateGallery";
import { BoardingPassPreview } from "@/components/transport/TransportTheme";
import { adminSupabase } from "@/lib/supabase/admin";
import { sitesRootDomain } from "@/lib/sites/domain";
import { DEFAULT_RECURRING_SITE_PRICE, getRecurringSitePrice } from "@/lib/sites/price";
import { RECURRING_WARNING_DAYS } from "@/lib/sites/slots";

export const dynamic = "force-dynamic";
export const metadata = featureMetadata(
  "Transport websites: sell seats on your own site | ASIKKO",
  "A website for your coach, shuttle or ferry route, with a live departure board, seat sales and boarding passes built in.",
);

export default async function Page() {
  let amount = DEFAULT_RECURRING_SITE_PRICE;
  try {
    amount = await getRecurringSitePrice(adminSupabase());
  } catch {
    // Show the standard price if settings can't be read.
  }
  const price = `₦${amount.toLocaleString()}`;
  const root = sitesRootDomain();
  return (
    <FeaturePage
      content={{
        name: "Transport Websites",
        icon: Bus,
        headline: "Put your route online.",
        highlight: "Sell every seat.",
        intro: `A website for your coach, shuttle or ferry, with a live departure board and an address like your-route.${root}.`,
        badge: `${price} a year`,
        cta: { href: "/organizer/websites?template=transport", label: "Build yours free" },
        steps: [
          { icon: Bus, title: "Create your route", desc: "Add it as an event, then open Departures to say where it starts and ends and when sales close." },
          { icon: CalendarClock, title: "Add your trips", desc: "Pick a date range and daily times. Every trip gets its own fares and seats." },
          { icon: LayoutTemplate, title: "Open the transport template", desc: "Your route, next departure and trips are filled in for you." },
          { icon: Palette, title: "Make it yours", desc: "Change the colours, fonts, photos, stops, luggage rules and questions. Building is free." },
          { icon: CreditCard, title: "Choose an address and pay", desc: `${price} keeps the website online for a year.` },
          { icon: Rocket, title: "Publish", desc: "Passengers pick a trip, pay, and get a boarding pass by email." },
        ],
        benefitsTitle: "A website that keeps up with your timetable",
        benefits: [
          { icon: CalendarClock, title: "The board updates itself.", desc: "New trips, prices and sold-out coaches show without editing the website." },
          { icon: MousePointerClick, title: "Tap a trip to book it.", desc: "Choosing a departure on the board selects it in the booking form." },
          { icon: QrCode, title: "Boarding passes included.", desc: "Each passenger gets a pass with the route, time, fare and a code to scan at the door." },
          { icon: Undo2, title: "Your cancellation rules.", desc: "Set a deadline and approve each request, or don't allow cancellations at all." },
          { icon: Smartphone, title: "Made for phones.", desc: "Passengers can book from the bus stop." },
          { icon: RefreshCw, title: "Renew from your dashboard.", desc: `See how long you have left. We email you ${RECURRING_WARNING_DAYS} days before the year ends.` },
        ],
        faqs: [
          { q: "How much does it cost?", a: `${price} a year for the website. The usual ticket fees still apply to sales.` },
          { q: "Can I try it before I pay?", a: "Yes. Build and preview the whole website for free. You only pay when you publish it." },
          { q: "Do I have to update the website when my timetable changes?", a: "No. Add or cancel trips under Departures and the website follows." },
          { q: "When do I get my money?", a: "Money from each trip unlocks when that trip departs. Request it then, and it reaches your bank within 24 hours." },
          { q: "Can passengers choose a seat number?", a: "Not yet. They choose a trip, a fare and how many seats." },
          { q: "When does a boarding pass work?", a: "From 12 hours before departure until 2 hours after. A pass for another trip is refused." },
          { q: "What happens if I cancel a trip?", a: "You confirm it once. Passengers on that trip are emailed, and their refunds are recorded for you to settle." },
          { q: "What happens when the year ends?", a: "The website goes offline until you renew. Your content stays saved, and passengers can still book on your Asikko page." },
          { q: "I already have a website. Do I need this?", a: "No. Use Website Embed to show your trips and sell seats on the site you have." },
        ],
        closing: "One address for your timetable, your fares and every booking.",
      }}
    >
      <section id="template" className="scroll-mt-28">
        <h2 className="text-center font-heading text-3xl font-extrabold tracking-tight md:text-4xl">See the full transport template</h2>
        <p className="mx-auto mb-10 mt-3 max-w-xl text-center text-zinc-600 dark:text-zinc-400">
          Open the finished sample site, pick a trip on the board, and try your own colours and fonts.
        </p>
        <TemplateGallery only="transport" />
        <p className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-center">
          <Link href="/templates/transport" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FF3D1F] px-6 text-sm font-bold text-white">
            <Globe className="h-4 w-4" aria-hidden /> Open the full template
          </Link>
          <Link href="/templates" className="inline-flex min-h-11 items-center font-bold underline">See all templates</Link>
        </p>
      </section>
      <section>
        <h2 className="text-center font-heading text-3xl font-extrabold tracking-tight md:text-4xl">What passengers travel with</h2>
        <p className="mx-auto mb-10 mt-3 max-w-xl text-center text-zinc-600 dark:text-zinc-400">
          The boarding pass arrives by email and opens on any phone.
        </p>
        <BoardingPassPreview />
      </section>
    </FeaturePage>
  );
}
