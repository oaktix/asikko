import { Sparkles } from "lucide-react";
import CampaignCard from "./CampaignCard";
import { computeDiscoveryForUser } from "@/lib/pulse/discovery";
import { getCampaignsForEventIds } from "@/lib/referrals/marketplace";

/**
 * Asikko Amplify — "Recommended Campaigns" (Smart Match) rail.
 *
 * Maps the user's recommended events (Pulse discovery) → events that have an
 * active referral campaign, rendered as campaign cards with a reason chip.
 * DEFENSIVE: returns null on any error / empty result so it never crashes the
 * host page.
 */
export default async function RecommendedCampaigns({
  userId,
  joinedCampaignIds,
  ownEventCampaignIds,
  loggedIn,
  limit = 6,
}: {
  userId: string;
  joinedCampaignIds: string[];
  ownEventCampaignIds: string[];
  loggedIn: boolean;
  limit?: number;
}) {
  try {
    const scored = await computeDiscoveryForUser(userId, { limit: 24 });
    if (scored.length === 0) return null;

    const orderedEventIds = scored.map((s) => s.event?.id).filter(Boolean) as string[];
    const reasonByEvent = new Map<string, string>();
    for (const s of scored) {
      if (s.event?.id && s.reasons?.length) {
        reasonByEvent.set(s.event.id, s.reasons[0]);
      }
    }

    const cards = await getCampaignsForEventIds(orderedEventIds);
    // Exclude the user's own events (can't affiliate yourself).
    const ownSet = new Set(ownEventCampaignIds);
    const visible = cards.filter((c) => !ownSet.has(c.campaignId)).slice(0, limit);
    if (visible.length === 0) return null;

    const joinedSet = new Set(joinedCampaignIds);

    return (
      <section className="mb-12">
        <div className="flex items-center gap-2 mb-5">
          <Sparkles className="w-5 h-5 text-[#0249E1]" />
          <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100">
            Recommended for You
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visible.map((card) => (
            <CampaignCard
              key={card.campaignId}
              card={card}
              loggedIn={loggedIn}
              joined={joinedSet.has(card.campaignId)}
              isOwnEvent={false}
              reason={reasonByEvent.get(card.eventId) || "Recommended for you"}
            />
          ))}
        </div>
      </section>
    );
  } catch (err) {
    console.error("⚠ amplify: RecommendedCampaigns failed:", err);
    return null;
  }
}
