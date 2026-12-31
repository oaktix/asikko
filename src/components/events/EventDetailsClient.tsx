"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { buyerFees } from "@/lib/fees";
import TicketSelectionModal from "./TicketSelectionModal";
import GroupTicketFlow from "./GroupTicketFlow";
import Celebrate from "@/components/ui/Celebrate";
import DepartureBoard, { type BoardDeparture } from "@/components/transport/DepartureBoard";
import PostPurchaseRecModal, {
  type PostPurchaseRec,
} from "@/components/pulse/PostPurchaseRecModal";

interface TicketType {
  name: string;
  price: number;
  early_bird_price?: number | null;
  early_bird_capacity?: number | null;
  description?: string;
  perks?: string[];
  is_closed?: boolean;
  capacity?: number;
  sold_count?: number;
  early_bird_until?: string;
  /** Per-tier FlexPay availability boolean computed server-side. No counts. */
  flexpay_available?: boolean;
}

interface EventDetailsClientProps {
  event: {
    id: string;
    title: string;
    slug: string;
    start_date?: string;
    end_date?: string;
    ticket_types: TicketType[];
    absorb_fees?: boolean;
    fee_percent: number;
    show_ticket_volume?: boolean;
    allow_flexpay?: boolean;
    pricing_type?: string;
    order_min?: number | null;
    order_max?: number | null;
    registration_fields?: Array<{
      key: string;
      label: string;
      type: "text" | "tel" | "email" | "select" | "number";
      required: boolean;
      options?: string[];
    }> | null;
  };
  user: {
    id: string;
    email: string;
  } | null;
  /** Route events: the scheduled departures to pick from. Replaces the ticket cards. */
  departures?: BoardDeparture[] | null;
}

export default function EventDetailsClient({ event, user, departures = null }: EventDetailsClientProps) {
  const [selectedTicket, setSelectedTicket] = useState<TicketType | null>(null);
  const [selectedDeparture, setSelectedDeparture] = useState<BoardDeparture | null>(null);
  const [groupTicket, setGroupTicket] = useState<TicketType | null>(null);
  const searchParams = useSearchParams();

  const isSuccess = searchParams.get("checkout") === "success";
  const ref = searchParams.get("reference");
  const ticketTypes = event.ticket_types || [];

  // ── Pulse: post-purchase recommendation modal ──────────────────────────
  const [recs, setRecs] = useState<PostPurchaseRec[]>([]);
  const [recModalOpen, setRecModalOpen] = useState(false);

  useEffect(() => {
    if (isSuccess) {
      toast.success("You're in! 🎉", {
        description: "Your tickets & QR codes are on the way to your email.",
      });
    }
  }, [isSuccess]);

  // On a successful purchase, fetch a few recommendations and surface the modal
  // once. Defensive: any failure simply leaves the modal closed.
  useEffect(() => {
    if (!isSuccess) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/pulse/recommendations?excludeEventId=${encodeURIComponent(event.id)}&limit=4`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as { recommendations?: PostPurchaseRec[] };
        const list = data.recommendations ?? [];
        if (!cancelled && list.length > 0) {
          setRecs(list);
          // Brief delay so the confetti/celebration lands first.
          setTimeout(() => {
            if (!cancelled) setRecModalOpen(true);
          }, 1200);
        }
      } catch {
        /* ignore — modal stays closed */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSuccess, event.id]);

  return (
    <>
      <Celebrate run={isSuccess} />
      <PostPurchaseRecModal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        recommendations={recs}
      />
      {isSuccess && (
        <div className="mb-6 p-5 rounded-2xl bg-bamboo-500/10 border border-bamboo-500/20 text-bamboo-400 flex items-start gap-4 shadow-lg shadow-bamboo-500/5">
          <div className="w-10 h-10 rounded-xl bg-bamboo-500/20 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-bamboo-400 animate-bounce" />
          </div>
          <div className="space-y-1">
            <h4 className="font-bold text-zinc-900 dark:text-white text-base">Booking Confirmed! 🎉</h4>
            <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
              Your tickets and secure QR codes have been successfully generated and sent to your email address. 
            </p>
            {ref && (
              <p className="text-zinc-500 text-xs font-mono pt-1">
                Booking Reference: <span className="text-zinc-600 dark:text-zinc-350">{ref}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {departures ? (
        <DepartureBoard
          departures={departures}
          feePercent={event.fee_percent}
          absorbFees={event.absorb_fees === true}
          onSelect={(departure, tier) => {
            setSelectedDeparture(departure);
            setSelectedTicket(tier as TicketType);
          }}
        />
      ) : (
      <div className="grid grid-cols-1 gap-4">
        {ticketTypes.map((ticket: TicketType, idx: number) => {
          const isClosed = ticket.is_closed === true;
          const isSoldOut = ticket.capacity !== undefined && ticket.capacity !== null && Number(ticket.capacity) > 0
            ? (ticket.sold_count || 0) >= Number(ticket.capacity)
            : false;
          const now = new Date();
          
          const isEventPast = (() => {
            const end = event.end_date ? new Date(event.end_date).getTime() : event.start_date ? new Date(event.start_date).getTime() : null;
            if (!end) return false;
            const thresholdTime = now.getTime() - 3 * 60 * 60 * 1000;
            return end < thresholdTime;
          })();

          const isEarlyBirdConfigured = ticket.early_bird_price !== undefined && ticket.early_bird_price !== null;
          const isExpiredByDate = ticket.early_bird_until ? new Date(ticket.early_bird_until) < now : false;
          const soldCount = ticket.sold_count || 0;
          const hasCapacityLeft = ticket.early_bird_capacity ? soldCount < ticket.early_bird_capacity : true;

          const isEarlyBirdActive = isEarlyBirdConfigured && !isExpiredByDate && hasCapacityLeft;

          const fees = buyerFees(Number(isEarlyBirdActive ? ticket.early_bird_price : ticket.price), event.fee_percent, event.absorb_fees === true);
          const isUnavailable = isClosed || isSoldOut || isEventPast;

          let statusBadge = null;
          let actionButtonText = "Select";

          if (isEventPast) {
            statusBadge = (
              <span className="ml-2.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/5 border border-white/10 text-zinc-500">
                Ended
              </span>
            );
            actionButtonText = "Event Ended";
          } else if (isClosed || isSoldOut) {
            statusBadge = (
              <span className="ml-2.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/10 border border-white/15 text-zinc-400">
                Sold Out
              </span>
            );
            actionButtonText = "Sold Out";
          }

          // Show remaining tickets count
          let capacityText = null;
          if (event.show_ticket_volume && ticket.capacity && !isUnavailable) {
            const remaining = Number(ticket.capacity) - (ticket.sold_count || 0);
            if (remaining <= 5) {
              capacityText = (
                <span className="text-[#FF3D1F] text-xs font-bold block mt-1">
                  🔥 Only {remaining} left!
                </span>
              );
            } else {
              capacityText = (
                <span className="text-[#8D969E] text-xs block mt-1">
                  {remaining} tickets available
                </span>
              );
            }
          }

          // Show early bird active indicator
          let earlyBirdText = null;
          if (isEarlyBirdActive && (ticket.early_bird_until || ticket.early_bird_capacity)) {
            let details = [];
            if (ticket.early_bird_until) {
              const dateStr = new Date(ticket.early_bird_until).toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit"
              });
              details.push(`ends ${dateStr}`);
            }
            if (ticket.early_bird_capacity && event.show_ticket_volume) {
              details.push(`${ticket.early_bird_capacity - soldCount} left`);
            }
            
            earlyBirdText = (
              <span className="text-[#F0C040] text-xs font-bold block mt-1">
                ⏳ Early bird {details.join(" • ")}
              </span>
            );
          }

          return (
            <div 
              key={idx} 
              className={`p-6 sm:p-8 rounded-[20px] bg-[#16181A] border flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all group ${
                isUnavailable 
                  ? "border-white/5 opacity-60" 
                  : "border-white/10 hover:border-white/20 shadow-sm"
              }`}
            >
              <div className="space-y-1.5 flex-1">
                <h3 className={`text-xl font-bold font-heading transition-colors flex items-center ${
                  isUnavailable ? "text-zinc-500" : "text-white group-hover:text-[#FF3D1F]"
                }`}>
                  {ticket.name}
                  {statusBadge}
                </h3>
                <p className="text-[#8D969E] text-sm leading-relaxed">{ticket.description || "Access to the event."}</p>
                
                {capacityText}
                {earlyBirdText}

                {ticket.perks && ticket.perks.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {ticket.perks.map((perk: string, pIdx: number) => (
                      <span key={pIdx} className="text-[10px] uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[#8D969E]">
                        {perk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 pt-4 sm:pt-0 border-t sm:border-t-0 border-white/10 w-full md:w-auto">
                <div className="text-left sm:text-right">
                  <p className="text-[10px] text-[#8D969E] uppercase font-bold tracking-wider">Ticket Price</p>
                  {isEarlyBirdActive ? (
                    <>
                      <p className="text-[11px] text-[#F0C040] font-bold mb-0.5">
                        Early‑bird rate ✅
                      </p>
                      <div className="flex items-baseline gap-2 justify-start sm:justify-end">
                        {Number(ticket.price) !== 0 && (
                          <span className="text-zinc-500 line-through text-xs">₦{Number(ticket.price).toLocaleString()}</span>
                        )}
                        <span className="text-2xl font-black text-[#F0C040] font-heading">₦{Number(ticket.early_bird_price ?? ticket.price).toLocaleString()}</span>
                      </div>
                    </>
                  ) : (
                    <p className={`text-2xl font-black font-heading ${isUnavailable ? "text-zinc-500" : "text-white"}`}>
                      {Number(ticket.price) === 0 ? "Free" : `₦${Number(ticket.price).toLocaleString()}`}
                    </p>
                  )}
                  {!isUnavailable && fees > 0 && (
                    <p className="mt-1 text-xs text-zinc-300">+ ₦{fees.toLocaleString()} platform and payment fees</p>
                  )}
                  {!isUnavailable && Number(ticket.price) > 0 && event.allow_flexpay !== false && ticket.flexpay_available !== false && (
                    <div className="mt-2 max-w-[200px] sm:ml-auto text-left sm:text-right">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#FF3D1F] bg-[#FF3D1F]/15 border border-[#FF3D1F]/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        🟠 FlexPay 30%
                      </span>
                      <p className="text-[11px] text-[#8D969E] mt-1 leading-snug">Lock in your seat with 30% upfront.</p>
                    </div>
                  )}
                </div>

                {isUnavailable ? (
                  <button 
                    disabled
                    className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-white/5 border border-white/10 text-zinc-500 font-bold text-xs uppercase tracking-wider cursor-not-allowed select-none min-w-[130px] min-h-[44px] flex items-center justify-center"
                  >
                    {actionButtonText}
                  </button>
                ) : (
                  <div className="flex flex-col gap-2 w-full sm:w-auto shrink-0">
                    <button 
                      onClick={() => setSelectedTicket(ticket)}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] min-w-[130px] min-h-[44px] flex items-center justify-center cursor-pointer shadow-md"
                    >
                      Select
                    </button>
                    {Number(ticket.price) > 0 && (
                      <button
                        onClick={() => setGroupTicket(ticket)}
                        className="w-full sm:w-auto px-6 py-2.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold text-xs transition-all active:scale-[0.97] min-h-[40px] flex items-center justify-center cursor-pointer"
                      >
                        Buy as a group
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {selectedTicket && (
        <TicketSelectionModal 
          event={event}
          ticketType={selectedTicket}
          user={user}
          departure={selectedDeparture ? { id: selectedDeparture.id, label: `${new Date(selectedDeparture.departs_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} (WAT)` } : null}
          onClose={() => {
            setSelectedTicket(null);
            setSelectedDeparture(null);
          }}
        />
      )}

      {groupTicket && (
        <GroupTicketFlow
          event={event}
          ticketType={groupTicket}
          onClose={() => setGroupTicket(null)}
        />
      )}
    </>
  );
}
