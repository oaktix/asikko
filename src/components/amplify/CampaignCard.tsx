/* eslint-disable @next/next/no-img-element */
import { Calendar, MapPin, Users, Ticket, Sparkles } from "lucide-react";
import JoinCampaignButton from "./JoinCampaignButton";
import type { CampaignCardData } from "@/lib/referrals/marketplace";

/**
 * Asikko Amplify — public marketplace campaign card.
 *
 * Privacy-safe: only aggregate data (commission, event meta, affiliate count,
 * tickets remaining). The Amplify accent is orange (#FF3D1F).
 */
export default function CampaignCard({
  card,
  loggedIn,
  joined,
  isOwnEvent,
  reason,
}: {
  card: CampaignCardData;
  loggedIn: boolean;
  joined: boolean;
  isOwnEvent: boolean;
  /** Smart Match reason chip, e.g. "Because you've promoted Comedy events". */
  reason?: string | null;
}) {
  const dateStr = card.startDate
    ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(card.startDate))
    : "Date TBA";

  const remainingLabel =
    card.ticketsRemaining == null ? "—" : card.ticketsRemaining.toLocaleString();

  return (
    <div className="group glass-card bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 rounded-2xl overflow-hidden flex flex-col hover:border-[#FF3D1F]/40 hover:shadow-md hover:shadow-[#FF3D1F]/5 transition-all duration-300">
      {/* Cover */}
      <div className="h-40 bg-gradient-to-br from-zinc-800 to-zinc-950 relative overflow-hidden">
        {card.featuredImage ? (
          <img src={card.featuredImage} alt={card.eventTitle} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-4xl opacity-20">🎟️</span>
          </div>
        )}
        {/* Commission badge */}
        <span
          className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white shadow-sm"
          style={{ background: "linear-gradient(135deg,#FF3D1F,#E62F12)" }}
        >
          <Sparkles className="w-3 h-3" /> Earn {card.commissionLabel}
        </span>
        {card.category && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur text-white text-[10px] font-bold uppercase tracking-wide">
            {card.category}
          </span>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1">
        {reason && (
          <span className="mb-2 inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-[10px] font-bold">
            <Sparkles className="w-2.5 h-2.5" /> {reason}
          </span>
        )}
        <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm leading-snug line-clamp-2">
          {card.eventTitle}
        </h3>
        <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">by {card.organizerName}</p>

        <div className="mt-3 space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <p className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#FF3D1F]" /> {dateStr}
          </p>
          <p className="flex items-center gap-1.5 line-clamp-1">
            <MapPin className="w-3.5 h-3.5 text-[#FF3D1F]" /> {card.location}
          </p>
          <div className="flex items-center gap-4 pt-0.5">
            <span className="flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-zinc-400" /> {remainingLabel} left
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-zinc-400" /> {card.affiliateCount} affiliate
              {card.affiliateCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#E0DAD0] dark:border-white/10">
          <JoinCampaignButton
            campaignId={card.campaignId}
            loggedIn={loggedIn}
            alreadyJoined={joined}
            isOwnEvent={isOwnEvent}
          />
        </div>
      </div>
    </div>
  );
}
