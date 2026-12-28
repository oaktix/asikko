import { BadgeCheck, ChartNoAxesColumn, Code2, Copy, Globe, Link2, Lock, RefreshCw, ServerOff, Smartphone, UserCheck } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";

export const metadata = featureMetadata(
  "Website Embed — Sell tickets on your own site | ASIKKO",
  "Paste two lines of HTML and sell tickets on your own website. Asikko handles payment, tickets and check-in.",
);

const CODE = `<div data-asikko-embed="your-code-id"><a href="https://asikko.com/events/your-event">Get tickets on Asikko</a></div>
<script async src="https://asikko.com/embed/v1.js"></script>`;

export default function Page() {
  return (
    <FeaturePage
      content={{
        name: "Website Embed",
        icon: Code2,
        headline: "Sell tickets on your site.",
        highlight: "With two lines of HTML.",
        intro: "Guests register on your page. Asikko handles payment, ticket emails, QR codes and check-in.",
        badge: "No backend to build",
        cta: { href: "/organizer/events", label: "Get your code" },
        steps: [
          { icon: Globe, title: "Add your website", desc: "In My Events, choose Embed and list the exact addresses where the form will appear." },
          { icon: Copy, title: "Copy two lines", desc: "Each website gets its own code, so you can see which one brings in orders." },
          { icon: Code2, title: "Paste them on your page", desc: "Put the code where the ticket form should go, then publish your site." },
          { icon: UserCheck, title: "Guests register on your page", desc: "Free tickets are confirmed there. Paid orders open a secure Asikko payment tab." },
          { icon: BadgeCheck, title: "Check in as usual", desc: "Tickets scan at the door like every other Asikko ticket." },
        ],
        benefitsTitle: "Built to hold up on event day",
        benefits: [
          { icon: ServerOff, title: "No backend.", desc: "Payments, emails, QR codes and attendee lists are already done." },
          { icon: Link2, title: "Always a way to buy.", desc: "If scripts are blocked, a plain link to your event stays in place of the form." },
          { icon: RefreshCw, title: "Safe to retry.", desc: "If the connection drops, trying again returns the same order instead of making a new one." },
          { icon: ChartNoAxesColumn, title: "Know what works.", desc: "See orders and earnings for each website you add." },
          { icon: Lock, title: "Only your websites.", desc: "The form appears only on the addresses you list." },
          { icon: Smartphone, title: "Fits any screen.", desc: "The form sizes itself to your page, on phones too." },
        ],
        faqs: [
          { q: "Why does only the link show?", a: "Usually the address doesn't match. www and non-www are different websites, and so are http and https. List every version people use. Changes take about a minute." },
          { q: "Does it work with WordPress, Webflow or Squarespace?", a: "It needs a builder that lets you paste HTML with a script tag, which some plans don't allow. If yours removes the script, visitors still see the link. We haven't tested every builder." },
          { q: "Where does payment happen?", a: "On Asikko's payment page in a new tab, or the same window if they prefer. Your website never handles card details." },
          { q: "My site has a Content Security Policy. What do I add?", a: "Allow https://asikko.com and https://www.asikko.com in both script-src and frame-src." },
          { q: "Do guests need an Asikko account?", a: "No. The ticket goes to the email address they enter." },
        ],
        closing: "Your client gets the site they asked for. You skip the ticketing build.",
      }}
    >
      <section>
        <h2 className="text-center font-heading text-2xl font-extrabold">This is all you paste</h2>
        <pre className="mt-6 overflow-x-auto rounded-2xl bg-[#0D0D0D] p-5 text-xs leading-relaxed text-[#F5F0E8] sm:text-sm">
          <code>{CODE}</code>
        </pre>
      </section>
    </FeaturePage>
  );
}
