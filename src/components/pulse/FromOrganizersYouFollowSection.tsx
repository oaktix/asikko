import { createClient } from "@/lib/supabase/server";
import { getFollowedOrganizerEvents } from "@/lib/pulse/discovery";
import PulseRail from "./PulseRail";

/**
 * Asikko Pulse — "From Organizers You Follow" homepage section. Server
 * component; fetches its own session-bound Supabase client (RLS) and the
 * followed-organizer events. Returns null when there is no user or no results.
 */
export default async function FromOrganizersYouFollowSection({
  userId,
}: {
  userId?: string | null;
}) {
  if (!userId) return null;

  let events: any[] = [];
  try {
    const supabase = await createClient();
    events = await getFollowedOrganizerEvents(userId, supabase, 8);
  } catch {
    return null;
  }

  if (!events || events.length === 0) return null;

  return (
    <PulseRail
      title="From Organizers You Follow"
      subtitle="New events from the organizers you back"
      events={events}
    />
  );
}
