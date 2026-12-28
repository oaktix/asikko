import { CreditCard, Gift, Heart, Link2, MailCheck, MessageCircle, Search, ShieldCheck, Ticket, Users } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";

export const metadata = featureMetadata(
  "Sponsored Tickets — Gift tickets with one link | ASIKKO",
  "Pay for a block of tickets and share your own link. Each person claims a free ticket in seconds.",
);

export default function Page() {
  return (
    <FeaturePage
      content={{
        name: "Sponsored Tickets",
        icon: Gift,
        headline: "Pay once.",
        highlight: "Bring everyone.",
        intro: "Buy a block of tickets, share your own link, and let people claim theirs for free.",
        badge: "It's on you",
        cta: { href: "/events", label: "Find an event" },
        steps: [
          { icon: Search, title: "Pick an event", desc: "Open any paid event and choose Sponsor tickets." },
          { icon: Users, title: "Choose how many", desc: "Sponsor from 1 to 500 tickets, as long as they're available." },
          { icon: Link2, title: "Make the link yours", desc: "Add your name or company, a message and your own link." },
          { icon: CreditCard, title: "Pay once", desc: "The tickets are set aside for your guests until the event starts." },
          { icon: Gift, title: "Share it", desc: "Each person enters their name and email, and their QR ticket is sent to them." },
        ],
        benefitsTitle: "Generosity, without the spreadsheet",
        benefits: [
          { icon: MailCheck, title: "No list needed.", desc: "Guests add their own details. You just share a link." },
          { icon: Heart, title: "Your name on it.", desc: "Your name and message appear on the claim page." },
          { icon: ShieldCheck, title: "One per email.", desc: "Each email address can claim one ticket." },
          { icon: Ticket, title: "Seats set aside.", desc: "Sponsored tickets aren't sold to anyone else while they wait." },
          { icon: MessageCircle, title: "See who's coming.", desc: "Follow how many tickets have been claimed from your dashboard." },
        ],
        faqs: [
          { q: "What happens to tickets nobody claims?", a: "They expire when the event starts and aren't refunded. The organizer keeps the payment." },
          { q: "Do guests pay anything?", a: "No. They enter their name and email, and the ticket is theirs." },
          { q: "Can one person claim several tickets?", a: "Each email address can claim one. Anyone with the link can use it, so share it only with the people you mean it for." },
          { q: "Can a company sponsor tickets?", a: "Yes. Use the company name as the sponsor name and in the link." },
          { q: "Do I need an account?", a: "Sponsors do, so you can manage your links. Guests don't." },
        ],
        closing: "For your team, your church, your class or your street. Get them all in.",
      }}
    />
  );
}
