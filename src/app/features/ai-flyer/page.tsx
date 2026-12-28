import { CalendarCheck, Clock, FileImage, ImageUp, PencilLine, Rocket, ScanText, ShieldCheck, Ticket, TriangleAlert } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";

export const metadata = featureMetadata(
  "AI Flyer Import — Turn a flyer into an event page | ASIKKO",
  "Upload your event flyer and AI fills in the title, date, venue and ticket prices. Check it, then publish.",
);

export default function Page() {
  return (
    <FeaturePage
      content={{
        name: "AI Flyer Import",
        icon: ScanText,
        headline: "Got a flyer?",
        highlight: "You've got an event page.",
        intro: "Upload the flyer you already made. AI reads it and fills in the event form for you.",
        badge: "Skip the typing",
        cta: { href: "/organizer/events/new", label: "Import a flyer" },
        steps: [
          { icon: CalendarCheck, title: "Create an event", desc: "Open the event form from your organizer dashboard." },
          { icon: ImageUp, title: "Upload your flyer", desc: "A JPG, PNG or WEBP works. A clear, straight image gives the best result." },
          { icon: ScanText, title: "AI fills in the form", desc: "Title, description, date, venue and ticket prices are added where the flyer shows them." },
          { icon: PencilLine, title: "Check the details", desc: "Anything missing or unclear is listed so you know what to fix." },
          { icon: Rocket, title: "Publish or save a draft", desc: "Nothing goes live until you say so." },
        ],
        benefitsTitle: "From flyer to ticket sales, faster",
        benefits: [
          { icon: Clock, title: "Less typing.", desc: "Start from a form that's already filled in." },
          { icon: Ticket, title: "Prices included.", desc: "Ticket types and prices on the flyer become ticket tiers." },
          { icon: FileImage, title: "Your banner, sorted.", desc: "The flyer is also added as your event image. Swap it any time." },
          { icon: TriangleAlert, title: "Honest about gaps.", desc: "You're told what couldn't be read, so you can fill it in." },
          { icon: ShieldCheck, title: "You stay in control.", desc: "AI suggests. You check and publish." },
        ],
        faqs: [
          { q: "Do I have to use it?", a: "No. Choose Skip and fill in the form yourself. You can bring the flyer option back at any time." },
          { q: "Does it cost extra?", a: "No. It's included for organizers, with a limit of 20 flyers a day." },
          { q: "Will it publish my event?", a: "No. It only fills in the form. You check every step and publish it yourself." },
          { q: "What if it gets something wrong?", a: "Edit it like any other field. AI can misread stylish fonts or missing years, so always check the date and prices." },
          { q: "Where does my flyer go?", a: "It's sent to our AI provider to be read. If you keep it as your event image, it's also saved with your event when you publish or save a draft." },
        ],
        closing: "You already designed the flyer. Let it do the paperwork too.",
      }}
    />
  );
}
