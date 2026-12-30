import { BadgeCheck, Bus, CalendarClock, Clock, Lock, QrCode, Ticket, Undo2, Users } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";
import { TransportThemeFull } from "@/components/transport/TransportTheme";

export const metadata = featureMetadata(
  "Transport tickets: daily departures and boarding passes | ASIKKO",
  "Sell seats on scheduled bus, shuttle and ferry routes. Fares and seats per departure, a boarding pass for every passenger, and cancellations you control.",
);

export default function Page() {
  return (
    <FeaturePage
      content={{
        name: "Transport Routes",
        icon: Bus,
        headline: "Sell every seat on the timetable.",
        highlight: "One route, every departure.",
        intro: "Run a daily coach, shuttle or ferry on one listing. Each trip has its own date, fares, seats and sales cut-off, and every passenger gets a boarding pass.",
        badge: "Boarding passes",
        cta: { href: "/organizer/events", label: "Set up a route" },
        steps: [
          { icon: Bus, title: "Create the route", desc: "Name where it starts and ends, set how long before departure sales close, and decide whether passengers can cancel." },
          { icon: CalendarClock, title: "Add departures in one go", desc: "Pick a date range and the times the route runs each day. Each trip is created in Lagos time, with its own fares and seats." },
          { icon: Ticket, title: "Passengers pick a trip", desc: "The departure board shows every upcoming trip, its status and seats left. Passengers choose a departure and a fare, then pay or claim." },
          { icon: QrCode, title: "Every passenger gets a boarding pass", desc: "The pass shows the route, departure time, fare and a QR code. It is valid on the day of travel and stops working if the trip is cancelled." },
          { icon: BadgeCheck, title: "Check in at the door", desc: "Scanners accept a passenger from 12 hours before departure until 2 hours after. Early or late scans are refused with the right date." },
        ],
        benefitsTitle: "Built for how transport actually runs",
        benefits: [
          { icon: Clock, title: "Per-trip fares and seats.", desc: "Change the price or seats on one departure without touching the others." },
          { icon: Users, title: "Seats counted per trip.", desc: "A seat sold for Monday's 6am trip never reduces Tuesday's seats." },
          { icon: Undo2, title: "Cancellations you control.", desc: "Allow passengers to request a cancellation before your deadline. You approve it before any refund is recorded." },
          { icon: Lock, title: "Cancel a whole trip safely.", desc: "Confirm once, and every passenger on that trip is refunded and emailed. Nothing is refunded by accident." },
          { icon: QrCode, title: "Works offline at the gate.", desc: "Scanners keep the day's passengers on the device, so boarding continues when the network drops." },
          { icon: CalendarClock, title: "A year-long website.", desc: "Route websites can stay online for a year for NGN 150,000, with a renewal reminder 14 days before it ends." },
        ],
        faqs: [
          { q: "Can passengers choose a seat number?", a: "Not yet. Passengers choose a fare and a quantity on a trip, and seats are counted per trip. Seat maps are not part of this release." },
          { q: "When can a boarding pass be used?", a: "From 12 hours before departure until 2 hours after it. A pass for another trip is refused and shows the correct date and time." },
          { q: "What happens if I cancel a trip?", a: "You confirm the cancellation. Each active ticket on the trip is refunded, and the passengers are emailed. Refunds are recorded for you to settle." },
          { q: "Can passengers cancel on their own?", a: "Only if you allow it. You choose the deadline, for example 2 hours before departure. Each request needs your approval." },
          { q: "Do I need a separate listing for each trip?", a: "No. One route has many departures. Add them by date range and times, and each trip is created with its own fares and seats." },
          { q: "Can my passengers book on my own website?", a: "Yes. Use the website embed, or a route website, and the departure board appears there too." },
          { q: "Is the time shown in Lagos time?", a: "Yes. Every departure and boarding time is shown in Lagos time (WAT)." },
        ],
        closing: "Your timetable, your fares, your seats. Passengers board with a pass on their phone.",
      }}
    >
      <section className="scroll-mt-28">
        <TransportThemeFull />
      </section>
    </FeaturePage>
  );
}
