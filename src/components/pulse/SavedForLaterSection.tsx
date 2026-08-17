import { createClient } from "@/lib/supabase/server";
import PulseRail from "./PulseRail";

const EVENT_CARD_COLUMNS =
  "id, title, slug, category, start_date, end_date, featured_image, status, organizer_id, pricing_type, deleted_at";

/**
 * Asikko Pulse — "Saved For Later" homepage section. Server component; reads the
 * user's saved_events joined to events (future, published, non-deleted) via the
 * session-bound client. Returns null when there is no user or no results. Never
 * throws.
 */
export default async function SavedForLaterSection({
  userId,
}: {
  userId?: string | null;
}) {
  if (!userId) return null;

  let events: any[] = [];
  try {
    const supabase = await createClient();
    const nowIso = new Date().toISOString();

    const { data: saved } = await supabase
      .from("saved_events")
      .select(`event:events(${EVENT_CARD_COLUMNS})`)
      .eq("user_id", userId)
      .limit(100);

    const seen = new Set<string>();
    for (const row of (saved ?? []) as any[]) {
      const event = row.event;
      if (!event) continue;
      if (event.deleted_at) continue;
      if (event.status !== "published") continue;
      const startMs = event.start_date ? new Date(event.start_date).getTime() : 0;
      if (startMs && startMs < Date.parse(nowIso)) continue; // future only
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      events.push(event);
      if (events.length >= 8) break;
    }
  } catch {
    return null;
  }

  if (!events || events.length === 0) return null;

  return (
    <PulseRail
      title="Saved For Later"
      subtitle="The events you bookmarked"
      events={events}
    />
  );
}
