import { CreditCard, Eye, Globe, GripVertical, LayoutTemplate, Palette, Rocket, Smartphone, Ticket, Video } from "lucide-react";
import Link from "next/link";
import TemplateGallery from "@/components/sites/TemplateGallery";
import FeaturePage, { featureMetadata } from "../FeaturePage";
import { adminSupabase } from "@/lib/supabase/admin";
import { DEFAULT_SITE_PRICE, getSitePrice } from "@/lib/sites/price";
import { sitesRootDomain } from "@/lib/sites/domain";
import { TransportThemeTeaser } from "@/components/transport/TransportTheme";

export const dynamic = "force-dynamic";
export const metadata = featureMetadata(
  "Event Websites — A website for your event | ASIKKO",
  "Build a website for your event or transport route without code, with its own web address and ticket sales built in.",
);

export default async function Page() {
  let amount = DEFAULT_SITE_PRICE;
  try {
    amount = await getSitePrice(adminSupabase());
  } catch {
    // Show the standard price if settings can't be read.
  }
  const price = `₦${amount.toLocaleString()}`;
  const root = sitesRootDomain();
  return (
    <FeaturePage
      content={{
        name: "Event Websites",
        icon: Globe,
        headline: "Your event deserves",
        highlight: "its own website.",
        intro: `Build it without code, sell tickets on it, and share an address like your-event.${root}. Running a daily route? It works for transport too.`,
        badge: `${price} per event`,
        cta: { href: "/organizer/websites", label: "Build yours free" },
        steps: [
          { icon: LayoutTemplate, title: "Start from a template", desc: "Pick one of ten designs while you create your event, or later from Websites & Embeds. Your event details are added for you." },
          { icon: Palette, title: "Make it yours", desc: "Change colours, fonts, text, photos and videos, and see it all as you go. Building is free." },
          { icon: Globe, title: "Choose your address", desc: `When you're ready to publish, pick your name on ${root}.` },
          { icon: CreditCard, title: "Pay once", desc: `${price} for the event. There's no monthly fee.` },
          { icon: Rocket, title: "Publish", desc: "Keep editing after it's live. Changes only show when you publish them." },
        ],
        benefitsTitle: "Everything an event site needs",
        benefits: [
          { icon: GripVertical, title: "Sections you can arrange.", desc: "Schedule, speakers, gallery, sponsors, questions, venue and more." },
          { icon: Ticket, title: "Tickets built in.", desc: "Guests pick a ticket and register on the page." },
          { icon: Smartphone, title: "Made for phones.", desc: "Every template adapts to small screens." },
          { icon: Palette, title: "Your colours everywhere.", desc: "Pick a palette or your own colour. Buttons, links and the ticket form all match." },
          { icon: Video, title: "Videos by link.", desc: "Paste a YouTube, Vimeo, TikTok, Instagram or Facebook link and it plays on your site." },
          { icon: Eye, title: "Drafts stay private.", desc: "Visitors only see what you've published." },
        ],
        faqs: [
          { q: "How much does it cost?", a: `${price} per event, plus a small payment fee. The usual ticket fees still apply to sales.` },
          { q: "Can I try it before I pay?", a: "Yes. Build and preview the whole website for free. You only pay when you publish it." },
          { q: "Can I upload a video?", a: "No, but you can paste the link to a public video on YouTube, Vimeo, TikTok, Instagram or Facebook." },
          { q: "How long does the website stay online?", a: "Until 60 days after your event ends. You can renew for 60 more days at the same price. We email you at least a week before it goes offline, and your content stays saved." },
          { q: "Can I turn off the animations?", a: "Yes. Choose Full, Subtle or Off. Visitors who ask their device for less motion get a still page either way." },
          { q: "Can I use my own domain?", a: `Not yet. Your site gets an address ending in .${root}.` },
          { q: "Can I change the address later?", a: "No, so choose carefully before you pay." },
          { q: "Do I need to know how to code?", a: "No. You fill in fields and see the result beside them." },
          { q: "I already have a website. Do I need this?", a: "No. Use Website Embed to sell tickets on the site you already have." },
        ],
        closing: "One address to put on every poster, story and flyer.",
      }}
    >
      <section id="templates" className="scroll-mt-28">
        <h2 className="text-center font-heading text-3xl font-extrabold tracking-tight md:text-4xl">Ten templates, any colour</h2>
        <p className="mx-auto mb-10 mt-3 max-w-xl text-center text-zinc-600 dark:text-zinc-400">
          Open one to see a finished sample site, then try your own colours and fonts on it.
        </p>
        <TemplateGallery />
        <p className="mt-10 text-center">
          <Link href="/templates" className="inline-flex min-h-11 items-center font-bold underline">See all templates</Link>
        </p>
      </section>
      <section className="scroll-mt-28">
        <TransportThemeTeaser />
      </section>
    </FeaturePage>
  );
}
