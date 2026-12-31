import { z } from "zod";
import { parseVideo } from "./video";
import { isCustomAccent } from "./theme";

const str = (max: number) => z.string().max(max).default("");
const link = z
  .string()
  .max(500)
  .refine((s) => s === "" || /^https:\/\//i.test(s), "Links must start with https://")
  .default("");
const video = z
  .string()
  .max(500)
  .refine((s) => s === "" || parseVideo(s) !== null, "Use the full link to a public YouTube, Vimeo, TikTok, Instagram or Facebook video.")
  .default("");
const id = z.string().min(1).max(40);

export const sectionSchema = z.discriminatedUnion("type", [
  // A blank title or image follows the event, so later changes to it show up here.
  z.object({ id, type: z.literal("hero"), title: str(150), text: str(300), image: link, button: str(40) }),
  z.object({ id, type: z.literal("countdown"), title: str(100) }),
  z.object({ id, type: z.literal("about"), title: str(100), text: str(4000) }),
  z.object({
    id,
    type: z.literal("schedule"),
    title: str(100),
    items: z.array(z.object({ time: str(40), title: str(150), text: str(500) })).max(60),
  }),
  z.object({
    id,
    type: z.literal("speakers"),
    title: str(100),
    items: z.array(z.object({ name: str(100), role: str(120), image: link })).max(60),
  }),
  z.object({
    id,
    type: z.literal("video"),
    title: str(100),
    items: z.array(z.object({ url: video, caption: str(150), image: link })).max(6),
  }),
  z.object({ id, type: z.literal("gallery"), title: str(100), items: z.array(z.object({ image: link, alt: str(150) })).max(40) }),
  z.object({
    id,
    type: z.literal("sponsors"),
    title: str(100),
    items: z.array(z.object({ name: str(100), image: link, url: link })).max(60),
  }),
  z.object({
    id,
    type: z.literal("lineup"),
    title: str(100),
    items: z.array(z.object({ day: str(40), stage: str(60), time: str(40), name: str(100) })).max(150),
  }),
  z.object({
    id,
    type: z.literal("highlights"),
    title: str(100),
    items: z.array(z.object({ value: str(30), label: str(80), text: str(300) })).max(24),
  }),
  z.object({ id, type: z.literal("reviews"), title: str(100), items: z.array(z.object({ quote: str(400), name: str(100) })).max(20) }),
  z.object({ id, type: z.literal("faq"), title: str(100), items: z.array(z.object({ q: str(200), a: str(1500) })).max(40) }),
  z.object({ id, type: z.literal("venue"), title: str(100), text: str(1000) }),
  z.object({ id, type: z.literal("tickets"), title: str(100), text: str(500) }),
  // The trips themselves always come from the route, never from the website.
  z.object({ id, type: z.literal("departures"), title: str(100), text: str(500) }),
]);

export const LAYOUTS = ["concert", "conference", "celebration", "faith", "party", "festival", "art", "sports", "stage", "transport"] as const;

export const siteSchema = z.object({
  theme: z.object({
    layout: z.enum(LAYOUTS).default("concert"),
    mode: z.enum(["light", "dark"]).default("dark"),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i).default("#FF3D1F"),
    font: z.enum(["modern", "classic", "mono"]).default("modern"),
    motion: z.enum(["full", "subtle", "off"]).default("full"),
  }),
  brand: z.object({ name: str(60), logo: link }).prefault({}),
  contact: z
    .object({
      email: z.string().max(150).refine((s) => s === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), "Check the contact email address.").default(""),
      phone: z.string().max(30).refine((s) => /^[+\d\s()-]*$/.test(s), "Use only numbers in the phone number.").default(""),
      whatsapp: z.string().max(30).refine((s) => /^[+\d\s()-]*$/.test(s), "Use only numbers in the WhatsApp number.").default(""),
      instagram: link,
      facebook: link,
      x: link,
      tiktok: link,
      youtube: link,
    })
    .prefault({}),
  seo: z.object({ title: str(70), description: str(170) }),
  sections: z.array(sectionSchema).max(25),
});

export type SiteContent = z.infer<typeof siteSchema>;
export type SiteSection = z.infer<typeof sectionSchema>;
export type SectionType = SiteSection["type"];
export type TemplateKey = (typeof LAYOUTS)[number];

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: "Header",
  countdown: "Countdown",
  about: "Text",
  schedule: "Schedule",
  speakers: "People",
  video: "Video",
  gallery: "Gallery",
  sponsors: "Sponsors",
  lineup: "Line-up by day",
  highlights: "Key facts",
  reviews: "Reviews",
  faq: "Questions",
  venue: "Venue",
  tickets: "Tickets",
  departures: "Departure board",
};

const DEFAULT_TITLES: Record<SectionType, string> = {
  hero: "",
  countdown: "Starts in",
  about: "About",
  schedule: "Schedule",
  speakers: "Speakers",
  video: "Watch",
  gallery: "Gallery",
  sponsors: "Sponsors",
  lineup: "Line-up",
  highlights: "At a glance",
  reviews: "Reviews",
  faq: "Questions",
  venue: "Venue",
  tickets: "Tickets",
  departures: "Next departures",
};

export function newSection(type: SectionType, uid: string, title = DEFAULT_TITLES[type]): SiteSection {
  const base = { id: uid, title };
  switch (type) {
    case "hero":
      return { ...base, type, text: "", image: "", button: "" };
    case "countdown":
      return { ...base, type };
    case "about":
    case "venue":
    case "tickets":
    case "departures":
      return { ...base, type, text: "" };
    default:
      return { ...base, type, items: [] } as SiteSection;
  }
}

/** True when there is nothing to show, so the live site leaves the section out. */
export function isEmptySection(s: SiteSection): boolean {
  switch (s.type) {
    case "about":
      return !s.text.trim();
    case "schedule":
      return !s.items.some((x) => x.title || x.time);
    case "speakers":
      return !s.items.some((x) => x.name);
    case "video":
      return !s.items.some((x) => parseVideo(x.url));
    case "gallery":
      return !s.items.some((x) => x.image);
    case "sponsors":
      return !s.items.some((x) => x.name || x.image);
    case "lineup":
      return !s.items.some((x) => x.name);
    case "highlights":
      return !s.items.some((x) => x.value || x.label);
    case "reviews":
      return !s.items.some((x) => x.quote);
    case "faq":
      return !s.items.some((x) => x.q);
    default:
      return false;
  }
}

export interface Template {
  key: TemplateKey;
  name: string;
  blurb: string;
  theme: Omit<SiteContent["theme"], "motion">;
  /** [type, heading, id]. Shared ids let content carry over between templates. */
  sections: [SectionType, string?, string?][];
}

export const TEMPLATES: Template[] = [
  {
    key: "concert",
    name: "Concert",
    blurb: "Full-screen artwork and a line-up that reads like a poster.",
    theme: { layout: "concert", mode: "dark", accent: "#FF3D1F", font: "modern" },
    sections: [["hero"], ["countdown", "Show starts in"], ["speakers", "Line-up"], ["tickets"], ["about"], ["video"], ["gallery"], ["venue"], ["faq"]],
  },
  {
    key: "conference",
    name: "Conference",
    blurb: "Clear facts first, with room for speakers, sessions and sponsors.",
    theme: { layout: "conference", mode: "light", accent: "#1D4ED8", font: "modern" },
    sections: [["hero"], ["about"], ["speakers"], ["schedule"], ["tickets"], ["sponsors"], ["venue"], ["faq"]],
  },
  {
    key: "celebration",
    name: "Celebration",
    blurb: "A framed photo and invitation-style type for weddings and birthdays.",
    theme: { layout: "celebration", mode: "light", accent: "#9F1239", font: "classic" },
    sections: [["hero"], ["countdown", "Counting down"], ["about", "Our story"], ["schedule", "Order of the day"], ["gallery"], ["venue"], ["about", "Dress code & gifts", "dress"], ["tickets", "RSVP"]],
  },
  {
    key: "faith",
    name: "Faith & community",
    blurb: "A warm welcome card, guest ministers and service times.",
    theme: { layout: "faith", mode: "light", accent: "#1F7A4D", font: "classic" },
    sections: [["hero"], ["about", "Welcome"], ["speakers", "Ministers & guests"], ["schedule", "Programme"], ["video"], ["venue"], ["tickets", "Register"], ["faq"]],
  },
  {
    key: "party",
    name: "Party & nightlife",
    blurb: "Oversized type, a bold date strip and house rules.",
    theme: { layout: "party", mode: "dark", accent: "#DB2777", font: "modern" },
    sections: [["hero"], ["countdown", "Party starts in"], ["speakers", "On the decks"], ["tickets"], ["gallery"], ["about", "House rules", "rules"], ["venue"]],
  },
  {
    key: "festival",
    name: "Festival",
    blurb: "A bright poster header and a line-up sorted by day and stage.",
    theme: { layout: "festival", mode: "light", accent: "#F2A900", font: "modern" },
    sections: [["hero"], ["countdown", "Gates open in"], ["lineup"], ["tickets"], ["highlights", "On the grounds"], ["video"], ["gallery"], ["venue"], ["faq"]],
  },
  {
    key: "art",
    name: "Art & fashion",
    blurb: "Large images, plenty of space and a lookbook that moves sideways.",
    theme: { layout: "art", mode: "light", accent: "#7C3AED", font: "classic" },
    sections: [["hero"], ["about", "About the show"], ["gallery", "Lookbook"], ["speakers", "Artists & designers"], ["schedule", "Programme"], ["tickets"], ["venue"], ["faq"]],
  },
  {
    key: "sports",
    name: "Sports & fitness",
    blurb: "Big numbers, race categories or fixtures, and prizes up front.",
    theme: { layout: "sports", mode: "dark", accent: "#0E7C86", font: "modern" },
    sections: [["hero"], ["countdown", "Start line in"], ["highlights"], ["schedule", "Categories & start times"], ["highlights", "Prizes", "prizes"], ["tickets", "Enter"], ["sponsors"], ["venue"], ["faq"]],
  },
  {
    key: "stage",
    name: "Comedy & theatre",
    blurb: "Curtains that open on the show, with cast, showtimes and reviews.",
    theme: { layout: "stage", mode: "dark", accent: "#9F1239", font: "classic" },
    sections: [["hero"], ["about", "The show"], ["speakers", "Cast"], ["schedule", "Showtimes"], ["reviews", "What people say"], ["tickets"], ["video"], ["venue"], ["faq"]],
  },
  {
    key: "transport",
    name: "Transport & travel",
    blurb: "A boarding pass header and a live departure board for coaches, shuttles and ferries.",
    theme: { layout: "transport", mode: "dark", accent: "#F2A900", font: "modern" },
    sections: [["hero"], ["departures"], ["highlights", "On board"], ["schedule", "Stops on the way"], ["tickets", "Book your seat"], ["about", "About the route"], ["about", "Luggage & boarding", "luggage"], ["venue", "Where to board"], ["faq"]],
  },
];

const KNOWN_TITLES = new Set([...Object.values(DEFAULT_TITLES), ...TEMPLATES.flatMap((t) => t.sections.map((s) => s[1] ?? ""))]);

/** The template a new website starts with. */
export function startingTemplate(event: { has_departures?: boolean | null }, chosen?: string | null): TemplateKey {
  return TEMPLATES.find((t) => t.key === chosen)?.key ?? (event.has_departures ? "transport" : "concert");
}

export function applyTemplate(
  key: string,
  event: { description?: string | null },
  current?: SiteContent,
): SiteContent {
  const t = TEMPLATES.find((x) => x.key === key) ?? TEMPLATES[0];
  const kept = current?.sections ?? [];
  const used = new Set<string>();
  const special = (sid: string) => ["dress", "rules", "prizes", "luggage"].includes(sid);

  const sections = t.sections.map(([type, title = DEFAULT_TITLES[type], sid = type]) => {
    const existing = kept.find((s) => !used.has(s.id) && s.type === type && (s.id === sid || (!special(sid) && !special(s.id))));
    if (existing) {
      used.add(existing.id);
      // Headings the organizer wrote stay; stock headings follow the new template.
      return KNOWN_TITLES.has(existing.title) ? { ...existing, title } : existing;
    }
    const s = newSection(type, sid, title);
    // Only seed the description on a new site, never bring back something removed.
    return s.type === "about" && sid === "about" && !current ? { ...s, text: (event.description ?? "").slice(0, 4000) } : s;
  });
  // Written content that has no place in this template is kept at the end.
  const extra = kept.filter((s) => !used.has(s.id) && s.type !== "hero" && s.type !== "countdown" && !isEmptySection(s));

  return {
    theme: { ...t.theme, motion: current?.theme.motion ?? "full", accent: current && isCustomAccent(current.theme.accent) ? current.theme.accent : t.theme.accent },
    brand: current?.brand ?? { name: "", logo: "" },
    contact: current?.contact ?? { email: "", phone: "", whatsapp: "", instagram: "", facebook: "", x: "", tiktok: "", youtube: "" },
    seo: current?.seo ?? { title: "", description: "" },
    sections: [...sections, ...extra],
  };
}
