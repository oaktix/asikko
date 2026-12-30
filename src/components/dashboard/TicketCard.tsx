"use client";

import { useState } from "react";
import Image from "next/image";
import { format } from "date-fns";
import { Calendar, MapPin, Share2, QrCode, ChevronDown, ChevronUp, Star, Send, Ban, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import TransferTicketModal from "@/components/dashboard/TransferTicketModal";
import AddToCalendar from "@/components/calendar/AddToCalendar";
import BoardingPass from "@/components/transport/BoardingPass";
import {
  cancellationDeadline,
  cancellationOpen,
  formatDepartureDay,
  formatDepartureTime,
} from "@/lib/transport/departures";

interface TicketCardProps {
  ticket: {
    id?: string;
    unique_code?: string;
    ticket_ref?: string | null;
    status?: string;
    event_id?: string;
    buyer_id?: string;
    holder_id?: string | null;
    holder_name?: string | null;
    holder_email?: string | null;
    ticket_type?: { name: string };
    qr_code_url?: string;
    /** Cached QR image bytes (data URL) so the QR renders with no network. */
    qr_data_url?: string | null;
    payment_plan_id?: string | null;
    events?: {
      id?: string;
      title?: string;
      start_date?: string;
      end_date?: string;
      featured_image?: string;
      slug?: string;
      venue_details?: { name?: string; address?: string };
      has_departures?: boolean | null;
      cancellation_policy?: string | null;
      cancel_until_minutes?: number | null;
      route_origin?: string | null;
      route_destination?: string | null;
    };
    event_departures?: { departs_at?: string; boards_at?: string | null; status?: string } | null;
  };
  /** The signed-in user's id, used to decide "You" vs the holder's name and to
   *  gate the Transfer action to the current holder. */
  currentUserId?: string;
  /** Email of a pending outgoing transfer for this ticket, if any. When set, the
   *  card surfaces a "Transfer pending" state instead of the Transfer button. */
  pendingTransferEmail?: string | null;
  /** Latest cancellation request status for this ticket, if any. */
  refundStatus?: string | null;
}

export default function TicketCard({ ticket, currentUserId, pendingTransferEmail, refundStatus = null }: TicketCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const supabase = createClient();

  // Holder resolution: holder_id null => legacy ticket, the buyer is the holder.
  const effectiveHolderId = ticket.holder_id ?? ticket.buyer_id ?? null;
  const isCurrentUserHolder =
    !!currentUserId && !!effectiveHolderId && currentUserId === effectiveHolderId;
  // Display name: "You" when the viewer is the holder, else the stored holder name.
  const holderDisplayName = isCurrentUserHolder
    ? "You"
    : ticket.holder_name?.trim() || "Ticket holder";
  const canTransfer = ticket.status === "active" && isCurrentUserHolder && !!ticket.id;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket.event_id || !ticket.buyer_id) {
      setReviewError("Missing ticket parameters. Unable to post review.");
      return;
    }
    setIsSubmittingReview(true);
    setReviewError(null);

    const { error } = await supabase
      .from("reviews")
      .insert({
        event_id: ticket.event_id,
        user_id: ticket.buyer_id,
        rating: rating,
        comment: comment,
        is_anonymous: isAnonymous
      });

    setIsSubmittingReview(false);
    if (error) {
      setReviewError(error.message);
    } else {
      setReviewSubmitted(true);
    }
  };

  const event = ticket.events;
  const departure = ticket.event_departures ?? null;
  const isRoute = !!event?.has_departures;

  // Ensure start_date is parsed correctly. Routes use their own departure time.
  const startDate = departure?.departs_at
    ? new Date(departure.departs_at)
    : event?.start_date
      ? new Date(event.start_date)
      : null;
  const hasConcluded = !!startDate && startDate < new Date();

  const requestStatus = cancelRequested ? "requested" : refundStatus;
  const deadline =
    isRoute && departure?.departs_at && event
      ? cancellationDeadline(event, departure.departs_at)
      : null;
  const canRequestCancel =
    isRoute &&
    isCurrentUserHolder &&
    ticket.status === "active" &&
    !!ticket.id &&
    !!departure?.departs_at &&
    !!event &&
    cancellationOpen(
      event,
      { status: departure.status === "cancelled" ? "cancelled" : "scheduled", departs_at: departure.departs_at },
    ) &&
    !requestStatus;

  const requestCancel = async () => {
    if (!ticket.id) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't send your request.");
      setCancelRequested(true);
    } catch (err) {
      setCancelError((err as Error).message);
    } finally {
      setCancelBusy(false);
    }
  };

  const handleShare = async () => {
    if (!event) return;
    const url = `${window.location.origin}/events/${event.slug}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          text: `I'm going to ${event.title}! Get your tickets now.`,
          url: url,
        });
      } catch (err) {
        console.error("Error sharing:", err);
      }
    } else {
      navigator.clipboard.writeText(url);
      alert("Link copied to clipboard!");
    }
  };

  // ---- Shared pieces: used by both the boarding pass and the standard card ----

  const calendarNode = event?.start_date ? (
    <AddToCalendar
      uid={ticket.ticket_ref ?? ticket.unique_code ?? ticket.id ?? "asikko-ticket"}
      title={event.title ?? "Asikko Event"}
      start={departure?.departs_at ?? event.start_date}
      end={event.end_date ?? null}
      location={event.venue_details?.name ?? null}
      url={event.slug ? `/events/${event.slug}` : null}
      description={ticket.ticket_ref ? `Asikko ticket ${ticket.ticket_ref}` : null}
      icsHref={
        ticket.ticket_ref
          ? `/api/calendar/${encodeURIComponent(ticket.ticket_ref)}`
          : null
      }
      variant="dark"
    />
  ) : null;

  // Route cancellation: only when the operator allows it, before the deadline.
  const cancelNode = isRoute && ticket.status === "active" && isCurrentUserHolder ? (
    <div className="flex flex-col items-start gap-1">
      {requestStatus === "requested" ? (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0C040]/10 border border-[#F0C040]/30 text-[#F0C040] text-xs font-bold">
          <Clock className="w-3.5 h-3.5" /> Cancellation requested
        </span>
      ) : requestStatus === "approved" ? (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3D6B4A]/20 border border-[#3D6B4A]/40 text-[#7FD39A] text-xs font-bold">
          Refund approved
        </span>
      ) : requestStatus === "declined" ? (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-zinc-400 text-xs font-bold">
          Cancellation not approved
        </span>
      ) : canRequestCancel ? (
        <button
          type="button"
          onClick={() => void requestCancel()}
          disabled={cancelBusy}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
        >
          <Ban className="w-3.5 h-3.5 text-[#FF3D1F]" />
          {cancelBusy ? "Sending…" : "Request cancellation"}
        </button>
      ) : null}
      {deadline && canRequestCancel && (
        <span className="text-[10px] text-zinc-500">
          Until {formatDepartureDay(deadline)}, {formatDepartureTime(deadline)} WAT
        </span>
      )}
      {cancelError && <span className="text-[11px] text-flame-400 font-semibold">{cancelError}</span>}
    </div>
  ) : null;

  // Transfer action
  const transferNode = pendingTransferEmail ? (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 text-[#FF3D1F] text-xs font-bold">
      <Send className="w-3.5 h-3.5" />
      Pending transfer to {pendingTransferEmail}
    </span>
  ) : canTransfer ? (
    <button
      onClick={() => setShowTransferModal(true)}
      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs transition-all active:scale-95 cursor-pointer"
    >
      <Send className="w-3.5 h-3.5 text-[#FF3D1F]" />
      Transfer Pass
    </button>
  ) : null;

  // Past events and routes: rate the experience.
  const reviewNode = hasConcluded ? (
    <div className="border-t border-white/5 pt-6 mt-2">
      {reviewSubmitted ? (
        <div className="bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 rounded-xl p-4 text-center text-[#FF3D1F] font-bold text-sm animate-in zoom-in duration-200">
          ✓ Thank you! Your experience rating has been recorded successfully.
        </div>
      ) : (
        <form onSubmit={handleReviewSubmit} className="space-y-4 max-w-xl mx-auto">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-zinc-300">Rate your experience:</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  title={`Rate ${star} Stars`}
                  aria-label={`Rate ${star} Stars`}
                  className="focus:outline-none transition-transform active:scale-90"
                >
                  <Star
                    className={`w-6 h-6 transition-colors ${
                      star <= (hoverRating || rating)
                        ? "text-[#FF3D1F] fill-[#FF3D1F]"
                        : "text-zinc-650"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`review-comment-${ticket.id ?? "t"}`} className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Leave a comment (Optional)</label>
            <textarea
              id={`review-comment-${ticket.id ?? "t"}`}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what you loved or how the organizer can improve..."
              rows={3}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-[#FF3D1F] text-sm font-semibold text-white resize-none placeholder:text-zinc-600 transition-colors"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-800 text-[#FF3D1F] focus:ring-[#FF3D1F] w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-semibold text-zinc-400">Post review anonymously</span>
            </label>

            <button
              type="submit"
              disabled={isSubmittingReview}
              className="px-5 py-2.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] disabled:opacity-50 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {isSubmittingReview && <Star className="w-3.5 h-3.5 animate-spin" />}
              Submit Review
            </button>
          </div>

          {reviewError && (
            <p className="text-xs text-flame-400 font-semibold">{reviewError}</p>
          )}
        </form>
      )}
    </div>
  ) : null;

  const transferModal = showTransferModal && ticket.id ? (
    <TransferTicketModal
      ticketId={ticket.id}
      eventTitle={event?.title || "this event"}
      onClose={() => setShowTransferModal(false)}
    />
  ) : null;

  // ---- Route tickets: the boarding pass ----
  if (isRoute && departure?.departs_at) {
    const voidReason = departure.status === "cancelled" ? "cancelled" : null;
    return (
      <>
        <BoardingPass
          operator={event?.title || "Route"}
          origin={event?.route_origin || "Origin"}
          destination={event?.route_destination || "Destination"}
          departsAt={departure.departs_at}
          boardsAt={departure.boards_at ?? null}
          fareName={ticket.ticket_type?.name || "Standard"}
          passenger={holderDisplayName}
          ticketRef={ticket.ticket_ref ?? null}
          uniqueCode={ticket.unique_code ?? "—"}
          qrSrc={ticket.qr_data_url || ticket.qr_code_url || null}
          status={ticket.status ?? "active"}
          departureStatus={voidReason ? "cancelled" : "scheduled"}
          footer={
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                {cancelNode}
                {calendarNode}
                {transferNode && <div className="ml-auto">{transferNode}</div>}
              </div>
              {reviewNode}
            </div>
          }
        />
        {transferModal}
      </>
    );
  }

  return (
    <div className="rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/20 overflow-hidden transition-all duration-300 shadow-sm">
      <div className="flex flex-col md:flex-row">
        {/* Event Thumbnail */}
        <div className="w-full md:w-52 h-48 md:h-auto bg-black relative shrink-0 overflow-hidden">
          {event?.featured_image ? (
            <Image 
              src={event.featured_image} 
              alt={event.title || "Event Image"} 
              fill 
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#000000] flex items-center justify-center">
              <span className="text-white/20 font-bold text-2xl font-heading">ASIKKO</span>
            </div>
          )}
          <div className="absolute top-3 right-3 bg-black/75 backdrop-blur-md border border-white/10 px-3 py-1 rounded-full text-[10px] font-extrabold text-white uppercase tracking-wider">
            {ticket.status}
          </div>
        </div>

        {/* Ticket Details */}
        <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs text-[#FF3D1F] font-extrabold uppercase tracking-widest font-heading">
                {ticket.ticket_type?.name || "General Admission"}
              </span>
              {ticket.payment_plan_id && (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#FF3D1F] bg-[#FF3D1F]/15 border border-[#FF3D1F]/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  🟠 FlexPay
                </span>
              )}
            </div>
            <h3 className="text-2xl font-bold font-heading text-white mb-2">{event?.title || "Unknown Event"}</h3>
            
            <div className="flex flex-wrap gap-4 mt-3 text-xs text-[#8D969E]">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FF3D1F]" />
                <span>
                  {startDate ? format(startDate, "MMM do, yyyy 'at' p") : "TBA"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                <span className="line-clamp-1">{event?.venue_details?.name || "Virtual Event"}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button 
              onClick={() => setIsExpanded(!isExpanded)}
              className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] flex items-center gap-2 cursor-pointer shadow-md"
            >
              <QrCode className="w-4 h-4" />
              {isExpanded ? "Hide Pass" : "View Pass"}
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {calendarNode}
            <button
              onClick={handleShare}
              aria-label="Share Event"
              className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center transition-all text-zinc-300 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>

            {transferNode && <div className="ml-auto">{transferNode}</div>}
          </div>
        </div>
      </div>

      {transferModal}

      {/* Expanded QR Code Section */}
      {isExpanded && (
        <div className="border-t border-white/10 p-6 sm:p-8 bg-black/50 flex flex-col items-stretch gap-6 animate-in slide-in-from-top-4 fade-in duration-200">
          <div className="flex flex-col md:flex-row items-center justify-center gap-8">
            <div className="bg-white p-4 rounded-[16px] shadow-2xl shrink-0">
              {ticket.qr_data_url || ticket.qr_code_url ? (
                <Image
                  src={(ticket.qr_data_url || ticket.qr_code_url) as string}
                  alt="Ticket QR Code"
                  width={200}
                  height={200}
                  unoptimized={!!ticket.qr_data_url}
                  className="w-48 h-48"
                />
              ) : (
                <div className="w-48 h-48 bg-zinc-100 flex items-center justify-center flex-col gap-2 rounded-[12px]">
                  <QrCode className="w-12 h-12 text-zinc-300" />
                  <span className="text-zinc-500 text-xs text-center px-4 font-semibold">QR Code generating...</span>
                </div>
              )}
            </div>
            
            <div className="text-center md:text-left space-y-4 flex-1">
              <div>
                <p className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Ticket ID</p>
                <p className="text-xl font-mono font-bold tracking-widest text-white">{ticket.unique_code}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Ticket Holder</p>
                <p className="text-lg font-bold text-white">{holderDisplayName}</p>
              </div>
              {hasConcluded ? (
                <div className="inline-block px-3 py-1 rounded-full bg-zinc-500/10 border border-zinc-500/20 text-zinc-400 text-xs font-bold uppercase tracking-wider">
                  Event Concluded
                </div>
              ) : (
                <div className="inline-block px-3 py-1 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 text-[#FF3D1F] text-xs font-bold uppercase tracking-wider">
                  Valid for Entry
                </div>
              )}
            </div>
          </div>

          {/* Past Event Reviews Module */}
          {reviewNode}
        </div>
      )}
    </div>
  );
}
