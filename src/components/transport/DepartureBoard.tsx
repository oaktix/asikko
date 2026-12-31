"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { ChevronDown, Clock, Ticket } from "lucide-react";
import { formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";
import { useGsapContext } from "@/lib/motion/gsap";
import { buyerFees } from "@/lib/fees";

export interface BoardTier {
  name: string;
  description?: string | null;
  price: number;
  capacity: number | null;
  sold_count: number;
  is_closed: boolean;
  early_bird_price?: number | null;
  early_bird_capacity?: number | null;
  early_bird_until?: string | null;
  flexpay_available: boolean;
}

export interface BoardDeparture {
  id: string;
  departs_at: string;
  boards_at: string | null;
  /** Null when the departure can be bought. Otherwise the reason, shown to the buyer. */
  closed_reason: string | null;
  tiers: BoardTier[];
}

const naira = (n: number) => (n === 0 ? "Free" : `₦${n.toLocaleString()}`);

function seatsLeft(t: BoardTier): number | null {
  return t.capacity && t.capacity > 0 ? Math.max(0, t.capacity - t.sold_count) : null;
}

function tierSoldOut(t: BoardTier): boolean {
  const left = seatsLeft(t);
  return t.is_closed || (left !== null && left === 0);
}

function statusOf(d: BoardDeparture, now: number): { label: string; tone: "live" | "warn" | "off" } {
  if (d.closed_reason) return { label: d.closed_reason.includes("left") ? "Departed" : "Sales closed", tone: "off" };
  if (d.tiers.every(tierSoldOut)) return { label: "Sold out", tone: "off" };
  const left = d.tiers.map(seatsLeft).filter((n): n is number => n !== null);
  if (left.some((n) => n > 0 && n <= 5)) return { label: "Last seats", tone: "warn" };
  const hours = (new Date(d.departs_at).getTime() - now) / 3_600_000;
  if (hours <= 24) return { label: "Boarding soon", tone: "live" };
  return { label: "On sale", tone: "live" };
}

const TONE: Record<"live" | "warn" | "off", string> = {
  live: "border-[#3D6B4A]/60 bg-[#3D6B4A]/20 text-[#7FD39A]",
  warn: "border-[#F0C040]/60 bg-[#F0C040]/15 text-[#F0C040]",
  off: "border-white/15 bg-white/5 text-zinc-400",
};

/** Departure board: each trip is a row. Expand a row to choose a fare. */
export default function DepartureBoard({
  departures,
  feePercent,
  absorbFees,
  onSelect,
}: {
  departures: BoardDeparture[];
  feePercent: number;
  absorbFees: boolean;
  onSelect: (departure: BoardDeparture, tier: BoardTier) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const listRef = useRef<HTMLDivElement>(null);

  // Trips rise in one after another, like a departure board flipping over.
  useGsapContext(
    () => {
      gsap.from("[data-dep-row]", { y: 18, opacity: 0, stagger: 0.07, duration: 0.55, ease: "power3.out" });
    },
    listRef,
    [departures.length],
  );

  if (departures.length === 0) {
    return (
      <div className="rounded-[20px] border border-dashed border-white/15 bg-[#0B0C0D] p-10 text-center">
        <p className="font-heading text-lg font-bold text-white">No departures on sale yet</p>
        <p className="mt-1 text-sm text-[#8D969E]">New trips appear here as the operator adds them.</p>
      </div>
    );
  }

  return (
    <div ref={listRef} className="overflow-hidden rounded-[20px] border border-[#F0C040]/25 bg-[#0B0C0D]">
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[#F0C040]/20 bg-black px-5 py-3 sm:px-6">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-[#F0C040]">Departures</p>
        <p className="font-mono text-[11px] uppercase tracking-widest text-[#8D969E]">Times in WAT</p>
      </div>
      <ul className="divide-y divide-white/10">
        {departures.map((d) => {
          const status = statusOf(d, now);
          const isOpen = open === d.id;
          const sellable = !d.closed_reason && d.tiers.some((t) => !tierSoldOut(t));
          const fromPrice = Math.min(...d.tiers.map((t) => t.price));
          return (
            <li key={d.id} data-dep-row>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : d.id)}
                aria-expanded={isOpen}
                className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-white/[0.03] sm:px-6"
              >
                <div className="min-w-[88px]">
                  <p className="font-mono text-2xl font-black tracking-tight text-[#F0C040] sm:text-3xl">
                    {formatDepartureTime(d.departs_at)}
                  </p>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#8D969E]">
                    {formatDepartureDay(d.departs_at)}
                  </p>
                </div>
                <div className="min-w-0">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${TONE[status.tone]}`}>
                    {status.label}
                  </span>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#8D969E]">
                    <Clock className="h-3.5 w-3.5" aria-hidden />
                    {d.boards_at ? `Boards ${formatDepartureTime(d.boards_at)}` : "Boarding details on your ticket"}
                    <span className="text-zinc-600">·</span>
                    {Number.isFinite(fromPrice) ? `from ${naira(fromPrice)}` : "No fares"}
                  </p>
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-[#8D969E] transition-transform ${isOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>

              {isOpen && (
                <div className="space-y-2 bg-black/40 px-5 pb-5 sm:px-6">
                  {d.closed_reason && (
                    <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-300">{d.closed_reason}</p>
                  )}
                  {d.tiers.map((t) => {
                    const left = seatsLeft(t);
                    const soldOut = tierSoldOut(t);
                    const fees = buyerFees(t.price, feePercent, absorbFees);
                    const canBuy = sellable && !soldOut && !d.closed_reason;
                    return (
                      <div
                        key={t.name}
                        className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#16181A] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 font-heading text-base font-bold text-white">
                            <Ticket className="h-4 w-4 text-[#F0C040]" aria-hidden />
                            {t.name}
                          </p>
                          {t.description && <p className="mt-0.5 text-xs text-[#8D969E]">{t.description}</p>}
                          <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-[#8D969E]">
                            {soldOut ? "Sold out" : left !== null ? `${left} seat${left === 1 ? "" : "s"} left` : "Seats available"}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <div className="sm:text-right">
                            <p className="font-heading text-xl font-black text-white">{naira(t.price)}</p>
                            {fees > 0 && !soldOut && <p className="text-xs text-zinc-300">+ ₦{fees.toLocaleString()} fees</p>}
                          </div>
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() => onSelect(d, t)}
                            className="min-h-11 min-w-[120px] rounded-full bg-[#F0C040] px-6 text-xs font-extrabold uppercase tracking-wider text-black transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
                          >
                            {soldOut ? "Sold out" : canBuy ? "Choose" : "Closed"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
