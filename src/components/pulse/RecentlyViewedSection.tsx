import { createClient } from "@/lib/supabase/server";
import { getRecentlyViewed } from "@/lib/pulse/discovery";
import PulseRail from "./PulseRail";

/**
 * Asikko Pulse — "Recently Viewed" homepage section. Server component; reads the
 * user's recent event_views (deduped, future-only) via their session-bound
 * client. Returns null when there is no user or no results.
 */
export default async function RecentlyViewedSection({
  userId,
}: {
  userId?: string | null;
}) {
  if (!userId) return null;

  let events: any[] = [];
  try {
    const supabase = await createClient();
    events = await getRecentlyViewed(userId, supabase, 8);
  } catch {
    return null;
  }

  if (!events || events.length === 0) return null;

  return (
    <PulseRail
      title="Recently Viewed"
      subtitle="Pick up where you left off"
      events={events}
    />
  );
}
