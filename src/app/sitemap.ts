import type { MetadataRoute } from "next";
import { adminSupabase } from "@/lib/supabase/admin";

const SITE = "https://asikko.com";

/** Public, indexable pages. Dashboards, checkout handoffs and auth pages are left out. */
const STATIC_PATHS = [
  "/",
  "/events",
  "/categories",
  "/archive",
  "/vendors",
  "/professionals",
  "/templates",
  "/amplify",
  "/pricing",
  "/about",
  "/contact",
  "/flexpay",
  "/flexpay/terms",
  "/features/event-websites",
  "/features/website-embed",
  "/features/wordpress-plugin",
  "/features/transport-routes",
  "/features/group-orders",
  "/features/ticket-transfers",
  "/features/flexpay-chip-in",
  "/features/sponsored-tickets",
  "/features/ai-flyer",
  "/privacy",
  "/terms",
];

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: path === "/" || path === "/events" ? "daily" : "monthly",
    priority: path === "/" ? 1 : path === "/events" ? 0.9 : 0.6,
  }));

  // Published events, including route listings. Lookup failures fall back to the static pages.
  const { data } = await adminSupabase()
    .from("events")
    .select("slug, start_date, end_date")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("start_date", { ascending: false })
    .limit(5000);

  const eventEntries: MetadataRoute.Sitemap = (data ?? []).map((e) => ({
    url: `${SITE}/events/${e.slug}`,
    lastModified: e.end_date ? new Date(e.end_date) : e.start_date ? new Date(e.start_date) : now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticEntries, ...eventEntries];
}
