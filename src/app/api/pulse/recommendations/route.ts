import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { computeDiscoveryForUser } from "@/lib/pulse/discovery";

/**
 * Asikko Pulse — lightweight recommendation feed for the post-purchase modal.
 *
 * GET ?excludeEventId=&limit=  → { recommendations: Array<{ slug, title, featured_image, start_date, category }> }
 *
 * Logged-in users get personalised discovery; everyone falls back to same-
 * category (of the excluded event) then other published future events. Never
 * throws — always returns a (possibly empty) recommendations array.
 */

const REC_COLUMNS = "id, title, slug, category, start_date, featured_image, status";

interface RecEvent {
  slug?: string | null;
  title: string;
  featured_image?: string | null;
  start_date?: string | null;
  category?: string | null;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const excludeEventId = searchParams.get("excludeEventId");
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 4, 1), 8);

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const out: RecEvent[] = [];
    const seen = new Set<string>();
    if (excludeEventId) seen.add(excludeEventId);

    const push = (e: any) => {
      if (!e || !e.id || seen.has(e.id)) return;
      if (out.length >= limit) return;
      seen.add(e.id);
      out.push({
        slug: e.slug,
        title: e.title,
        featured_image: e.featured_image,
        start_date: e.start_date,
        category: e.category,
      });
    };

    // 1) Personalised discovery for logged-in users.
    if (user) {
      try {
        const scored = await computeDiscoveryForUser(user.id, { limit: limit + 4 });
        for (const s of scored) push(s.event);
      } catch {
        /* fall through to generic */
      }
    }

    // 2) Same-category fallback (based on the just-purchased event).
    const admin = adminSupabase();
    const nowIso = new Date().toISOString();

    if (out.length < limit && excludeEventId) {
      try {
        const { data: bought } = await admin
          .from("events")
          .select("category")
          .eq("id", excludeEventId)
          .maybeSingle();
        const category = (bought as any)?.category;
        if (category) {
          const { data: sameCat } = await admin
            .from("events")
            .select(REC_COLUMNS)
            .eq("status", "published")
            .is("deleted_at", null)
            .eq("category", category)
            .gte("start_date", nowIso)
            .order("start_date", { ascending: true })
            .limit(limit + 4);
          for (const e of sameCat ?? []) push(e);
        }
      } catch {
        /* fall through */
      }
    }

    // 3) Generic published future events.
    if (out.length < limit) {
      try {
        const { data: generic } = await admin
          .from("events")
          .select(REC_COLUMNS)
          .eq("status", "published")
          .is("deleted_at", null)
          .gte("start_date", nowIso)
          .order("start_date", { ascending: true })
          .limit(limit + 8);
        for (const e of generic ?? []) push(e);
      } catch {
        /* ignore */
      }
    }

    return NextResponse.json({ recommendations: out.slice(0, limit) });
  } catch (err) {
    console.error("⚠ pulse/recommendations failed:", err);
    return NextResponse.json({ recommendations: [] });
  }
}
