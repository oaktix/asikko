"use client";

import Link from "next/link";
import Image from "next/image";
import { Calendar, MapPin, Ticket, Sparkles, Clock, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TicketPassProps {
  event: {
    id: string;
    slug: string;
    title: string;
    start_date: string;
    venue_details?: { name?: string; city?: string } | string | null;
    featured_image?: string | null;
    min_price?: number | null;
    early_bird_until?: string | null;
    category?: string | null;
  };
  className?: string;
}

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString()}`;

export default function TicketPassCard({ event, className }: TicketPassProps) {
  const dateObj = new Date(event.start_date);
  const month = dateObj.toLocaleString("en-US", { month: "short" }).toUpperCase();
  const day = dateObj.getDate();
  const time = dateObj.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

  let venueName = "Venue TBD";
  if (typeof event.venue_details === "string") {
    venueName = event.venue_details;
  } else if (event.venue_details && typeof event.venue_details === "object") {
    venueName = (event.venue_details as { name?: string; city?: string }).name || "Venue TBD";
  }

  const isEarlyBird = event.early_bird_until ? new Date(event.early_bird_until) > new Date() : false;

  const triggerHaptic = () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate(10); } catch { /* noop */ }
    }
  };

  return (
    <Link
      href={`/events/${event.slug}`}
      onClick={triggerHaptic}
      className={cn(
        "press group relative block overflow-hidden rounded-3xl bg-white dark:bg-[#1A1A1A] border border-[#E0DAD0] dark:border-white/10 shadow-sm hover:shadow-xl hover:shadow-[#FF3D1F]/10 transition-all duration-200",
        className
      )}
    >
      {/* Concert Ticket Perforation Side Notches */}
      <div className="absolute -left-3 top-[55%] -translate-y-1/2 w-6 h-6 rounded-full bg-[#F5F0E8] dark:bg-[#0D0D0D] border border-[#E0DAD0] dark:border-white/10 z-20 pointer-events-none" />
      <div className="absolute -right-3 top-[55%] -translate-y-1/2 w-6 h-6 rounded-full bg-[#F5F0E8] dark:bg-[#0D0D0D] border border-[#E0DAD0] dark:border-white/10 z-20 pointer-events-none" />

      {/* Featured Banner / Image */}
      <div className="relative h-44 w-full overflow-hidden bg-zinc-900">
        {event.featured_image ? (
          <Image
            src={event.featured_image}
            alt={event.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0D0D0D] via-[#1A1A1A] to-[#FF3D1F]/20 flex items-center justify-center">
            <Ticket className="w-10 h-10 text-[#FF3D1F]/40" />
          </div>
        )}

        {/* Top Badges */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between z-10">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold">
            <Calendar className="w-3 h-3 text-[#FF3D1F]" />
            <span>{month} {day}</span>
          </div>

          {isEarlyBird ? (
            <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-[#F0C040] text-[#0D0D0D] text-[10px] font-extrabold shadow-md shadow-[#F0C040]/30 tracking-wider uppercase">
              <Sparkles className="w-3 h-3" /> Early Bird
            </div>
          ) : event.category ? (
            <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-black/80 backdrop-blur-md text-[#0D0D0D] dark:text-white text-[10px] font-bold uppercase tracking-wider">
              {event.category}
            </span>
          ) : null}
        </div>

        {/* Date Overlay Chip */}
        <div className="absolute bottom-3 left-3 bg-[#0D0D0D]/80 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-xl text-white text-xs font-semibold flex items-center gap-1">
          <Clock className="w-3 h-3 text-[#FF3D1F]" />
          <span>{time}</span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-5 pb-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-bold font-heading text-[#0D0D0D] dark:text-white line-clamp-2 leading-snug group-hover:text-[#FF3D1F] transition-colors">
            {event.title}
          </h3>
          <div className="w-7 h-7 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] flex items-center justify-center shrink-0 group-hover:bg-[#FF3D1F] group-hover:text-white transition-all">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
          <MapPin className="w-3.5 h-3.5 text-[#FF3D1F] shrink-0" />
          <span className="truncate">{venueName}</span>
        </div>
      </div>

      {/* Perforated Stub Divider Line */}
      <div className="relative mx-4 my-1 border-t border-dashed border-[#E0DAD0] dark:border-white/15" />

      {/* Ticket Footer Pass Bar */}
      <div className="p-4 pt-2 flex items-center justify-between">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">From</span>
          <span className="text-base font-extrabold text-[#FF3D1F]">
            {event.min_price && event.min_price > 0 ? NGN(event.min_price) : "FREE"}
          </span>
        </div>

        {/* Decorative Faux Barcode Pass Strip */}
        <div className="flex items-center gap-[2px] opacity-25 dark:opacity-40" aria-hidden>
          <span className="w-0.5 h-6 bg-current rounded-full" />
          <span className="w-1 h-6 bg-current rounded-full" />
          <span className="w-0.5 h-6 bg-current rounded-full" />
          <span className="w-1.5 h-6 bg-current rounded-full" />
          <span className="w-0.5 h-6 bg-current rounded-full" />
          <span className="w-1 h-6 bg-current rounded-full" />
          <span className="w-0.5 h-6 bg-current rounded-full" />
        </div>
      </div>
    </Link>
  );
}
