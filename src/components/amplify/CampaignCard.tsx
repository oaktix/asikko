/* eslint-disable @next/next/no-img-element */
import { Calendar, MapPin, Users, Ticket, Sparkles } from "lucide-react";
import JoinCampaignButton from "./JoinCampaignButton";
import type { CampaignCardData } from "@/lib/referrals/marketplace";

/**
 * Asikko Amplify — public marketplace campaign card.
 *
 * Privacy-safe: only aggregate data (commission, event meta, affiliate count,
 * tickets remaining). The Amplify accent is flame (#FF3D1F).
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
    <div className="group bg-[#16181A] border border-white/10 hover:border-white/20 rounded-[20px] overflow-hidden flex flex-col transition-all duration-300">
      {/* Cover */}
      <div className="h-44 bg-[#000000] relative overflow-hidden">
        {card.featuredImage ? (
          <img
            src={card.featuredImage}
            alt={card.eventTitle}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-4xl opacity-20">🎟️</span>
          </div>
        )}
        {/* Commission badge */}
        <span
          className="absolute top-3 right-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold text-white shadow-md bg-[#FF3D1F]"
        >
          <Sparkles className="w-3 h-3" /> Earn {card.commissionLabel}
        </span>
        {card.category && (
          <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider border border-white/10">
            {card.category}
          </span>
        )}
      </div>

      <div className="p-5 flex flex-col flex-1">
        {reason && (
          <span className="mb-2.5 inline-flex w-fit items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 text-[#FF3D1F] text-[10px] font-bold">
            <Sparkles className="w-2.5 h-2.5" /> {reason}
          </span>
        )}
        <h3 className="font-bold font-heading text-white text-base leading-snug line-clamp-2">
          {card.eventTitle}
        </h3>
        <p className="text-xs text-[#8D969E] mt-1 line-clamp-1">by {card.organizerName}</p>

        <div className="mt-4 space-y-2 text-xs text-[#8D969E]">
          <p className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#FF3D1F]" /> {dateStr}
          </p>
          <p className="flex items-center gap-2 line-clamp-1">
            <MapPin className="w-3.5 h-3.5 text-[#FF3D1F]" /> {card.location}
          </p>
          <div className="flex items-center gap-4 pt-1">
            <span className="flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-zinc-500" /> {remainingLabel} left
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-zinc-500" /> {card.affiliateCount} affiliate
              {card.affiliateCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10">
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
