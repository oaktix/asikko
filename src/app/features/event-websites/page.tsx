import { CreditCard, Eye, Globe, GripVertical, LayoutTemplate, Palette, Rocket, Search, Smartphone, Ticket } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";
import { adminSupabase } from "@/lib/supabase/admin";
import { DEFAULT_SITE_PRICE, getSitePrice } from "@/lib/sites/price";
import { sitesRootDomain } from "@/lib/sites/domain";

export const dynamic = "force-dynamic";
export const metadata = featureMetadata(
  "Event Websites — A website for your event | ASIKKO",
  "Build a website for your event without code, with its own web address and ticket sales built in.",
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
        intro: `Build it without code, sell tickets on it, and share an address like your-event.${root}.`,
        badge: `${price} per event`,
        cta: { href: "/organizer/events", label: "Build a website" },
        steps: [
          { icon: Globe, title: "Choose your address", desc: `In My Events, choose Website and pick your name on ${root}.` },
          { icon: CreditCard, title: "Pay once", desc: `${price} for the event. There's no monthly fee.` },
          { icon: LayoutTemplate, title: "Start from a template", desc: "Concert, conference or celebration. Your event details are added for you." },
          { icon: Palette, title: "Make it yours", desc: "Edit text, photos, colours and fonts, and see changes as you go." },
          { icon: Rocket, title: "Publish", desc: "Keep editing after it's live. Changes only show when you publish them." },
        ],
        benefitsTitle: "Everything an event site needs",
        benefits: [
          { icon: GripVertical, title: "Sections you can arrange.", desc: "Schedule, speakers, gallery, sponsors, questions, venue and more." },
          { icon: Ticket, title: "Tickets built in.", desc: "Guests pick a ticket and register on the page." },
          { icon: Smartphone, title: "Made for phones.", desc: "Every template adapts to small screens." },
          { icon: Search, title: "Ready to share.", desc: "Set the title and description people see in search and link previews." },
          { icon: Eye, title: "Drafts stay private.", desc: "Visitors only see what you've published." },
        ],
        faqs: [
          { q: "How much does it cost?", a: `${price} once per event. The usual ticket fees still apply to sales.` },
          { q: "Can I use my own domain?", a: `Not yet. Your site gets an address ending in .${root}.` },
          { q: "Can I change the address later?", a: "No, so choose carefully before you pay." },
          { q: "Do I need to know how to code?", a: "No. You fill in fields and see the result beside them." },
          { q: "I already have a website. Do I need this?", a: "No. Use Website Embed to sell tickets on the site you already have." },
        ],
        closing: "One address to put on every poster, story and flyer.",
      }}
    />
  );
}
