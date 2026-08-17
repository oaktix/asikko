import { computeDiscoveryForUser } from "@/lib/pulse/discovery";
import PulseRail from "./PulseRail";

/**
 * Asikko Pulse — "Recommended For You" homepage section. Server component.
 * Fetches scored discovery candidates for the user and renders a reason chip
 * (reasons[0]) per card. Returns null when there is no user or no results,
 * keeping logged-out / empty states clean. Never throws (discovery lib swallows
 * errors; we guard again here).
 */
export default async function ForYouSection({ userId }: { userId?: string | null }) {
  if (!userId) return null;

  let scored: Awaited<ReturnType<typeof computeDiscoveryForUser>> = [];
  try {
    scored = await computeDiscoveryForUser(userId, { limit: 8 });
  } catch {
    return null;
  }

  if (!scored || scored.length === 0) return null;

  const events = scored.map((s) => s.event).filter(Boolean);
  if (events.length === 0) return null;

  const reasonByEventId: Record<string, string | undefined> = {};
  for (const s of scored) {
    if (s.event?.id) reasonByEventId[s.event.id] = s.reasons?.[0];
  }

  return (
    <PulseRail
      title="Recommended For You"
      subtitle="Hand-picked from what you love"
      events={events}
      reasonByEventId={reasonByEventId}
      viewAllHref="/events"
    />
  );
}
