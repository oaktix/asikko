import { z } from "zod";

const str = (max: number) => z.string().max(max).default("");
const link = z
  .string()
  .max(500)
  .refine((s) => s === "" || /^https:\/\//i.test(s), "Links must start with https://")
  .default("");
const id = z.string().min(1).max(40);

export const sectionSchema = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("hero"), title: str(150), text: str(300), image: link, button: str(40) }),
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
  z.object({ id, type: z.literal("gallery"), title: str(100), items: z.array(z.object({ image: link, alt: str(150) })).max(40) }),
  z.object({
    id,
    type: z.literal("sponsors"),
    title: str(100),
    items: z.array(z.object({ name: str(100), image: link, url: link })).max(60),
  }),
  z.object({ id, type: z.literal("faq"), title: str(100), items: z.array(z.object({ q: str(200), a: str(1500) })).max(40) }),
  z.object({ id, type: z.literal("venue"), title: str(100), text: str(1000) }),
  z.object({ id, type: z.literal("tickets"), title: str(100), text: str(500) }),
]);

export const siteSchema = z.object({
  theme: z.object({
    mode: z.enum(["light", "dark"]).default("dark"),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i).default("#FF3D1F"),
    font: z.enum(["modern", "classic", "mono"]).default("modern"),
  }),
  seo: z.object({ title: str(70), description: str(170) }),
  sections: z.array(sectionSchema).max(25),
});

export type SiteContent = z.infer<typeof siteSchema>;
export type SiteSection = z.infer<typeof sectionSchema>;
export type SectionType = SiteSection["type"];

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: "Header",
  about: "About",
  schedule: "Schedule",
  speakers: "Speakers",
  gallery: "Gallery",
  sponsors: "Sponsors",
  faq: "Questions",
  venue: "Venue",
  tickets: "Tickets",
};

export function newSection(type: SectionType, uid: string): SiteSection {
  const base = { id: uid, title: type === "hero" ? "" : SECTION_LABELS[type] };
  switch (type) {
    case "hero":
      return { ...base, type, text: "", image: "", button: "Get tickets" };
    case "about":
    case "venue":
    case "tickets":
      return { ...base, type, text: "" };
    default:
      return { ...base, type, items: [] } as SiteSection;
  }
}

export const TEMPLATES: { key: string; name: string; theme: SiteContent["theme"]; sections: SectionType[] }[] = [
  { key: "concert", name: "Concert", theme: { mode: "dark", accent: "#FF3D1F", font: "modern" }, sections: ["hero", "about", "speakers", "tickets", "gallery", "venue", "faq"] },
  { key: "conference", name: "Conference", theme: { mode: "light", accent: "#1D4ED8", font: "modern" }, sections: ["hero", "about", "speakers", "schedule", "tickets", "sponsors", "venue", "faq"] },
  { key: "celebration", name: "Celebration", theme: { mode: "light", accent: "#9F1239", font: "classic" }, sections: ["hero", "about", "schedule", "gallery", "venue", "tickets"] },
];

export function applyTemplate(
  key: string,
  event: { title: string; description?: string | null; featured_image?: string | null },
  current?: SiteContent,
): SiteContent {
  const t = TEMPLATES.find((x) => x.key === key) ?? TEMPLATES[0];
  // Switching template keeps what has been written and only adds what's missing.
  const kept = current?.sections ?? [];
  const sections = t.sections.map((type, i) => {
    const existing = kept.find((s) => s.type === type);
    if (existing) return existing;
    const s = newSection(type, `${type}-${i}`);
    if (s.type === "hero") return { ...s, title: event.title, image: event.featured_image?.startsWith("https://") ? event.featured_image : "" };
    if (s.type === "about") return { ...s, text: (event.description ?? "").slice(0, 4000) };
    if (s.type === "speakers" && key === "concert") return { ...s, title: "Line-up" };
    return s;
  });
  const extra = kept.filter((s) => !sections.some((x) => x.id === s.id));
  return {
    theme: t.theme,
    seo: current?.seo ?? { title: event.title.slice(0, 70), description: (event.description ?? "").replace(/\s+/g, " ").slice(0, 170) },
    sections: [...sections, ...extra],
  };
}
