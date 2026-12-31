import { eventDate, eventTime } from "@/lib/event-time";
import type { TicketFormProps, TicketFormTier } from "@/components/checkout/TicketForm";
import { applyTemplate, type SiteContent, type SiteSection, type TemplateKey } from "./content";
import { siteDepartures, type SiteEventInfo } from "./info";
import { DEFAULT_PLATFORM_FEE_PERCENT, splitFees } from "@/lib/fees";
import { formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

/** Made-up events that show organizers a finished site for each template. */
interface Sample {
  title: string;
  venue: string;
  address: string;
  /** Lagos start time and days from now, so countdowns never run out. */
  hour: number;
  inDays: number;
  tiers: [string, string, number][];
  /** Transport only: the route and its trips as [days from now, Lagos hour, minute]. */
  route?: { origin: string; destination: string; trips: [number, number, number][] };
  sections: Record<string, Partial<Record<"text" | "button", string>> & { items?: Record<string, string>[] }>;
}

const art = (name: string) => `/templates/art/${name}.svg`;
const photos = (key: string, alts: string[]) => alts.map((alt, i) => ({ image: art(`${key}-${i + 1}`), alt }));
// Big Buck Bunny, an openly licensed film, stands in for the organizer's own video.
const clip = (caption: string, cover: string) => [{ url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", caption, image: art(cover) }];

const SAMPLES: Record<TemplateKey, Sample> = {
  concert: {
    title: "Harmattan Live",
    venue: "The Yard, Lekki",
    address: "Lekki Phase 1, Lagos",
    hour: 18,
    inDays: 46,
    tiers: [["Regular", "Standing", 10000], ["VIP", "Raised deck and fast entry", 35000]],
    sections: {
      hero: { text: "One stage, five acts and a full live band under the open sky." },
      speakers: { items: [["Ada Rivers", "Headline set"], ["Kobo & The Horns", "Live band"], ["Tunde Olaiya", "Afro-soul"], ["Mira Bassey", "Highlife"], ["DJ Sable", "Opening set"]].map(([name, role]) => ({ name, role, image: "" })) },
      about: { text: "Harmattan Live started in a backyard with one speaker and forty friends. This year it moves to The Yard for a full evening of live music.\n\nGates open two hours before the first set. Food vendors stay open all night." },
      video: { items: clip("Highlights from last year", "concert-2") },
      gallery: { items: photos("concert", ["Crowd at the main stage", "Lights over the audience", "Front row", "Evening set", "Last song"]) },
      venue: { text: "Parking is limited. Ride-hailing drop-off is at the main gate." },
      faq: { items: [{ q: "Can I bring food or drinks?", a: "No, but there are vendors inside." }, { q: "Is there an age limit?", a: "Guests under 16 need to come with an adult." }, { q: "What if it rains?", a: "The show goes on. The stage and half of the yard are covered." }] },
    },
  },
  conference: {
    title: "Lagos Product Summit",
    venue: "Marina Conference Centre",
    address: "Marina, Lagos Island, Lagos",
    hour: 9,
    inDays: 62,
    tiers: [["Delegate", "Both tracks and lunch", 45000], ["Student", "Valid ID at the door", 15000]],
    sections: {
      hero: { text: "A full day for the people who design, build and ship products across Africa." },
      about: { text: "Eight talks, two workshops and long breaks on purpose. Sessions cover pricing, research with low-data users, payments and hiring your first product team." },
      speakers: { items: [["Ngozi Eze", "Head of Product, Kudaflow"], ["Samuel Adeyemi", "Founder, Tradeline"], ["Halima Yusuf", "Design Lead, Oja"], ["Kwame Boateng", "Engineering Director, Sankofa"]].map(([name, role]) => ({ name, role, image: "" })) },
      schedule: { items: [{ time: "9:00 am", title: "Registration and coffee", text: "" }, { time: "10:00 am", title: "Pricing for markets that move weekly", text: "Ngozi Eze" }, { time: "11:30 am", title: "Workshop: research on slow networks", text: "Halima Yusuf. Bring a phone and a laptop." }, { time: "1:00 pm", title: "Lunch", text: "" }, { time: "2:30 pm", title: "Your first five product hires", text: "Samuel Adeyemi and Kwame Boateng" }] },
      sponsors: { items: ["Kudaflow", "Tradeline", "Oja", "Sankofa"].map((name) => ({ name, image: "", url: "" })) },
      venue: { text: "Use the Marina entrance. There is step-free access and a prayer room on the first floor." },
      faq: { items: [{ q: "Will talks be recorded?", a: "Yes. Delegates get the recordings by email within two weeks." }, { q: "Can my company pay by invoice?", a: "Yes. Email us with your company details." }, { q: "Can I transfer my ticket?", a: "Yes, up to the morning of the event." }] },
    },
  },
  celebration: {
    title: "Teni & Dayo",
    venue: "The Garden House",
    address: "Old Bodija, Ibadan",
    hour: 11,
    inDays: 88,
    tiers: [["Guest", "One seat at the reception", 0]],
    sections: {
      hero: { text: "Together with their families, they invite you to celebrate their wedding." },
      about: { text: "They met arguing over the last seat on a night bus to Ibadan. Dayo gave it up. Six years later, they would love to save a seat for you." },
      schedule: { items: [{ time: "11:00 am", title: "Ceremony", text: "In the walled garden" }, { time: "1:00 pm", title: "Lunch and toasts", text: "" }, { time: "4:00 pm", title: "Music and dancing", text: "Bring comfortable shoes" }] },
      gallery: { items: photos("celebration", ["Engagement flowers", "Table arrangement", "Garden in bloom", "Bouquet", "Welcome wreath"]) },
      venue: { text: "Parking is available on the grounds." },
      dress: { text: "Garden colours: sage, rose and cream. Your company is the gift, but if you would like to give something, there will be a gift table at the entrance." },
      tickets: { text: "Please reply for each guest so we can plan seats and food." },
    },
  },
  faith: {
    title: "Morning Light Gathering",
    venue: "Grace Pavilion",
    address: "Wuse 2, Abuja",
    hour: 8,
    inDays: 34,
    tiers: [["General seating", "Free, please register", 0], ["Families", "Seats together for up to five", 0]],
    sections: {
      hero: { text: "A morning of worship, teaching and prayer for the whole family." },
      about: { text: "Whether you have been part of this community for years or are visiting for the first time, there is a place for you. Children have their own programme next door." },
      speakers: { items: [["Pastor Ruth Danjuma", "Host"], ["Rev. Michael Obi", "Guest minister"], ["Grace Voices", "Worship"], ["Esther Bala", "Children's programme"]].map(([name, role]) => ({ name, role, image: "" })) },
      schedule: { items: [{ time: "8:00 am", title: "Doors open", text: "Tea and bread in the courtyard" }, { time: "9:00 am", title: "Worship", text: "" }, { time: "10:00 am", title: "Teaching", text: "Rev. Michael Obi" }, { time: "11:30 am", title: "Prayer and fellowship", text: "" }] },
      video: { items: clip("Last year's gathering", "faith") },
      venue: { text: "Free buses leave from Berger roundabout at 7:15 am." },
      faq: { items: [{ q: "Is it free?", a: "Yes. Registering helps us plan seats." }, { q: "Is there something for children?", a: "Yes, for ages 3 to 12, in the hall beside the pavilion." }] },
    },
  },
  party: {
    title: "Pink Hour",
    venue: "Rooftop 9",
    address: "Victoria Island, Lagos",
    hour: 21,
    inDays: 19,
    tiers: [["Early entry", "Before 11 pm", 5000], ["All night", "Any time", 10000], ["Table for six", "Reserved, with service", 150000]],
    sections: {
      hero: { text: "Three rooms, no slow songs." },
      speakers: { items: [["DJ Lune", "Main room"], ["Osaze", "Amapiano"], ["Kemi K", "Throwbacks"], ["Papa Wave", "Closing set"]].map(([name, role]) => ({ name, role, image: "" })) },
      gallery: { items: photos("party", ["Dance floor lights", "Mirror ball", "Main room", "Late set", "Closing hour"]) },
      rules: { text: "Over 18s only. Bring ID.\nLast entry is 1 am.\nLook after each other. If someone makes you uncomfortable, tell any member of staff." },
      venue: { text: "Take the lift to the ninth floor." },
    },
  },
  festival: {
    title: "Palmwine & Drums",
    venue: "Tarkwa Bay Grounds",
    address: "Tarkwa Bay, Lagos",
    hour: 12,
    inDays: 74,
    tiers: [["Day pass", "Friday or Saturday", 12000], ["Weekend pass", "Both days", 20000], ["Weekend with camping", "Bring your own tent", 32000]],
    sections: {
      hero: { text: "Two days of drums, food and open-air sets by the water." },
      lineup: { items: [["Friday", "Shore stage", "3:00 pm", "Bata Collective"], ["Friday", "Shore stage", "5:30 pm", "Simi Adu"], ["Friday", "Shore stage", "8:00 pm", "The Night Canoes"], ["Friday", "Palm stage", "4:00 pm", "Ireti"], ["Friday", "Palm stage", "7:00 pm", "Kora Sessions"], ["Saturday", "Shore stage", "2:00 pm", "Drum circle"], ["Saturday", "Shore stage", "6:00 pm", "Femi Lagoon"], ["Saturday", "Shore stage", "9:00 pm", "Ola Tide"], ["Saturday", "Palm stage", "3:00 pm", "Ebun & Co"], ["Saturday", "Palm stage", "7:30 pm", "Sunset Highlife Band"]].map(([day, stage, time, name]) => ({ day, stage, time, name })) },
      highlights: { items: [{ value: "2", label: "Stages", text: "A short walk apart" }, { value: "24", label: "Food stalls", text: "From suya to ice cream" }, { value: "6", label: "Workshops", text: "Drumming, dyeing and dance" }, { value: "0", label: "Single-use cups", text: "Bring a cup or borrow one" }] },
      video: { items: clip("Last year on the shore", "festival-2") },
      gallery: { items: photos("festival", ["Tents at sunset", "Flags over the field", "Palm stage", "Evening on the shore", "Morning set-up"]) },
      venue: { text: "Boats leave from CMS jetty every 20 minutes. The last boat back is at midnight." },
      faq: { items: [{ q: "Can children come?", a: "Yes. Under 12s come in free with an adult." }, { q: "Can I leave and come back?", a: "Yes, keep your wristband on." }] },
    },
  },
  art: {
    title: "Indigo, Again",
    venue: "Kobo Gallery",
    address: "Ikoyi, Lagos",
    hour: 17,
    inDays: 53,
    tiers: [["Opening night", "Drinks and a tour", 15000], ["Gallery visit", "Any day of the show", 3000]],
    sections: {
      hero: { text: "New cloth, sculpture and clothing from six makers working with one old dye." },
      about: { text: "Indigo has been worked in Kano and Abeokuta for centuries. For this show, six artists and designers were given the same vat and one season. What came back is on these walls and on the runway." },
      gallery: { items: photos("art", ["Vat study, cotton", "River coat", "Resist pattern no. 4", "Folded column", "Night cloth"]) },
      speakers: { items: [["Zainab Garba", "Textiles"], ["Uche Nnadi", "Sculpture"], ["Ronke Ade", "Womenswear"], ["Idris Lawal", "Menswear"]].map(([name, role]) => ({ name, role, image: "" })) },
      schedule: { items: [{ time: "5:00 pm", title: "Doors and drinks", text: "" }, { time: "6:00 pm", title: "Curator's tour", text: "Starts in the front room" }, { time: "7:30 pm", title: "Runway", text: "Twenty looks, no seats held after 7:15 pm" }] },
      venue: { text: "The gallery is step-free. Photography is welcome without flash." },
      faq: { items: [{ q: "Are the pieces for sale?", a: "Yes. Ask at the desk for the price list." }, { q: "How long is the show open?", a: "Four weeks after opening night, Tuesday to Sunday." }] },
    },
  },
  sports: {
    title: "Third Mainland 21",
    venue: "Oworonshoki start line",
    address: "Oworonshoki, Lagos",
    hour: 6,
    inDays: 96,
    tiers: [["Half marathon", "21 km, chip timed", 15000], ["10 km", "Chip timed", 10000], ["Family 3 km", "Walk or run", 4000]],
    sections: {
      hero: { text: "One bridge, first light, and 21 kilometres of open road." },
      highlights: { items: [{ value: "21 km", label: "Main race", text: "Flat, closed roads" }, { value: "8", label: "Water points", text: "Every 2.5 km" }, { value: "3,000", label: "Runners", text: "Across three races" }, { value: "3 hrs", label: "Cut-off", text: "For the half marathon" }] },
      schedule: { items: [{ time: "5:00 am", title: "Bag drop and warm-up", text: "" }, { time: "6:00 am", title: "Half marathon", text: "Ages 18 and over" }, { time: "6:30 am", title: "10 km", text: "Ages 16 and over" }, { time: "8:30 am", title: "Family 3 km", text: "All ages, pushchairs welcome" }] },
      prizes: { items: [{ value: "₦1,000,000", label: "First place", text: "Women's and men's half marathon" }, { value: "₦500,000", label: "Second place", text: "" }, { value: "₦250,000", label: "Third place", text: "" }, { value: "Medal", label: "Every finisher", text: "In all three races" }] },
      sponsors: { items: ["Runda", "Coolwater", "Mile & Co", "Stride Clinic"].map((name) => ({ name, image: "", url: "" })) },
      venue: { text: "Shuttle buses run from Yaba and Lekki from 4:00 am." },
      faq: { items: [{ q: "When do I collect my number?", a: "The two days before the race. We'll email you the place and times." }, { q: "Can I change distance?", a: "Yes, up to two weeks before race day." }] },
    },
  },
  stage: {
    title: "The Landlord's Wedding",
    venue: "Freedom Hall",
    address: "Broad Street, Lagos Island, Lagos",
    hour: 19,
    inDays: 41,
    tiers: [["Balcony", "Unreserved", 8000], ["Stalls", "Best view", 15000]],
    sections: {
      hero: { text: "Four tenants, one unpaid light bill and a guest list that keeps growing. A comedy in two acts." },
      about: { text: "Chief Balogun wants a quiet wedding. His tenants want their deposit back. Both are about to get something else.\n\nThe show runs for two hours with one interval." },
      speakers: { items: [["Bimpe Salako", "Mama Risi"], ["Tobe Eke", "Chief Balogun"], ["Lola Martins", "The bride"], ["Musa Idi", "Everyone else"]].map(([name, role]) => ({ name, role, image: "" })) },
      schedule: { items: [{ time: "Friday", title: "7:00 pm", text: "Opening night" }, { time: "Saturday", title: "3:00 pm and 7:00 pm", text: "The 3:00 pm show has sign language interpretation" }, { time: "Sunday", title: "4:00 pm", text: "Stay after for a talk with the cast" }] },
      reviews: { items: [{ quote: "I missed two jokes because I was still laughing at the first.", name: "Preview audience member" }, { quote: "My landlord should see this. Actually, no.", name: "Preview audience member" }] },
      video: { items: clip("A look at rehearsals", "stage") },
      venue: { text: "Doors open 45 minutes before each show. Latecomers are seated at the interval." },
      faq: { items: [{ q: "Is it suitable for children?", a: "We suggest ages 12 and over." }, { q: "Is there an interval?", a: "Yes, 20 minutes." }] },
    },
  },
  transport: {
    title: "Ibadan Express",
    venue: "Ojota Terminal, Bay 4",
    address: "Ojota, Lagos",
    hour: 6,
    inDays: 1,
    tiers: [["Standard", "Reclining seat and one bag", 6500], ["Front row", "Extra legroom and two bags", 9000]],
    route: { origin: "Lagos", destination: "Ibadan", trips: [[1, 6, 0], [1, 9, 30], [1, 14, 0], [1, 17, 45], [2, 6, 0], [2, 9, 30]] },
    sections: {
      hero: { text: "Four coaches a day, a seat with your name on it, and a boarding pass on your phone." },
      highlights: { items: [{ value: "4", label: "Trips a day", text: "Morning to early evening" }, { value: "2 hrs", label: "Usual journey", text: "Longer when traffic is heavy" }, { value: "20 kg", label: "Bag included", text: "One bag with every ticket" }, { value: "36", label: "Seats a coach", text: "Air conditioning and charging points" }] },
      schedule: { items: [{ time: "Start", title: "Ojota Terminal, Lagos", text: "Boarding opens 30 minutes before" }, { time: "35 min", title: "Berger", text: "Pick-up only, by the pedestrian bridge" }, { time: "1 hr 15 min", title: "Rest stop", text: "Ten minutes for toilets and snacks" }, { time: "2 hrs", title: "Iwo Road, Ibadan", text: "Taxis wait at the gate" }] },
      tickets: { text: "Pick a trip and a seat type. Your boarding pass arrives by email." },
      about: { text: "Ibadan Express runs the same four departures every day. Coaches leave on time, even with empty seats, so you can plan the rest of your day." },
      luggage: { text: "One 20 kg bag is included. Label it with your name and phone number.\nBe at the bay 20 minutes before departure with your boarding pass open.\nChildren under 3 travel free on an adult's lap." },
      venue: { text: "Bay 4 is past the ticket hall, on the left. There is a covered waiting area." },
      faq: { items: [{ q: "What if I miss my coach?", a: "Call us before departure and we will try to move you to a later trip that day." }, { q: "Can I travel with a pet?", a: "Small pets in a carrier are welcome on the front row." }, { q: "Do I need to print my pass?", a: "No. Show the code on your phone at the door." }] },
    },
  },
};

export function sampleSite(key: TemplateKey): { content: SiteContent; info: SiteEventInfo; form: TicketFormProps } {
  const sample = SAMPLES[key];
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + sample.inDays);
  start.setUTCHours(sample.hour - 1, 0, 0, 0); // Lagos is UTC+1 all year.

  const content = applyTemplate(key, {});
  content.sections = content.sections.map((s) => ({ ...s, ...sample.sections[s.id] }) as SiteSection);
  content.contact = { ...content.contact, email: "hello@example.com", instagram: "https://www.instagram.com/" };

  const lagos = (days: number, hour: number, minute: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour - 1, minute, 0, 0);
    return d.toISOString();
  };
  const tiers: TicketFormTier[] = sample.tiers.map(([name, description, base]) => ({ name, description, base, price: splitFees(base, DEFAULT_PLATFORM_FEE_PERCENT, false).total, soldOut: false }));
  const departures = sample.route
    ? sample.route.trips.map(([days, hour, minute], i) => {
        const departsAt = lagos(days, hour, minute);
        // One full trip, so organizers can see how that looks.
        const full = i === 3;
        return {
          id: `sample-${i}`,
          departsAt,
          label: `${formatDepartureDay(departsAt)}, ${formatDepartureTime(departsAt)} (WAT)`,
          closedMessage: full ? "Sold out" : null,
          tiers: tiers.map((t) => ({ ...t, soldOut: full })),
        };
      })
    : null;
  return {
    content,
    info: {
      title: sample.title,
      image: art(key),
      startIso: start.toISOString(),
      date: eventDate(start, "full"),
      time: eventTime(start),
      venue: sample.venue,
      address: sample.address,
      free: sample.tiers.every((t) => t[2] === 0),
      route: sample.route ? { origin: sample.route.origin, destination: sample.route.destination } : null,
      departures: departures ? siteDepartures(departures) : null,
    },
    form: { eventId: "", tiers, departures, feePercent: DEFAULT_PLATFORM_FEE_PERCENT, absorbFees: false, fields: [], orderMin: 1, orderMax: 6, closedMessage: null, siteUrl: "", demo: true },
  };
}
