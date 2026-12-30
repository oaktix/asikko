"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { useGsapContext } from "@/lib/motion/gsap";
import { BOARDING_CLOSES_AFTER_MS, BOARDING_OPENS_BEFORE_MS, formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

export interface BoardingPassProps {
  /** Route or operator name, shown as the pass header. */
  operator: string;
  origin: string;
  destination: string;
  departsAt: string;
  boardsAt?: string | null;
  fareName: string;
  passenger: string;
  ticketRef: string | null;
  uniqueCode: string;
  qrSrc: string | null;
  /** The ticket's own status (active, used, refunded, cancelled). */
  status: string;
  /** The departure's status. A cancelled trip voids its passes. */
  departureStatus?: "scheduled" | "cancelled" | null;
  /** Actions and reviews rendered under the pass (cancel, transfer, calendar). */
  footer?: ReactNode;
}

type Stamp = { label: string; tone: "live" | "warn" | "off" | "bad" };

/** The stamp on the pass. Decided from the ticket, the trip and the clock. */
function stampFor(p: BoardingPassProps, now: number): Stamp {
  if (p.departureStatus === "cancelled") return { label: "Trip cancelled", tone: "bad" };
  if (p.status === "cancelled") return { label: "Cancelled", tone: "bad" };
  if (p.status === "refunded") return { label: "Refunded", tone: "warn" };
  if (p.status === "used") return { label: "Boarded", tone: "off" };
  const dep = new Date(p.departsAt).getTime();
  if (now > dep + BOARDING_CLOSES_AFTER_MS) return { label: "Departed", tone: "off" };
  if (now >= dep - BOARDING_OPENS_BEFORE_MS) return { label: "Boarding open", tone: "live" };
  return { label: "Valid", tone: "live" };
}

const STAMP_TONE: Record<Stamp["tone"], string> = {
  live: "border-[#7FD39A] text-[#7FD39A]",
  warn: "border-[#F0C040] text-[#F0C040]",
  off: "border-zinc-400 text-zinc-400",
  bad: "border-[#FF3D1F] text-[#FF3D1F]",
};

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div data-field className={className}>
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">{label}</p>
      <div className="mt-1 text-sm font-bold text-white">{children}</div>
    </div>
  );
}

/**
 * A boarding pass for a route departure. The pass tilts toward the pointer,
 * has a cursor spotlight, and animates in with GSAP. All motion stops when the
 * visitor asks for reduced motion.
 */
export default function BoardingPass(p: BoardingPassProps) {
  const passRef = useRef<HTMLDivElement>(null);
  // Read once on mount, so the stamp doesn't change while the pass is open.
  const [now] = useState(() => Date.now());
  const stamp = stampFor(p, now);
  const voided = p.departureStatus === "cancelled" || p.status === "cancelled" || p.status === "refunded";

  // Entrance: the pass rises and settles, the route line draws, fields stagger, the stamp lands.
  useGsapContext(
    () => {
      gsap.fromTo(
        passRef.current,
        { y: 44, rotateX: 14, opacity: 0, transformOrigin: "50% 100%" },
        { y: 0, rotateX: 0, opacity: 1, duration: 0.9, ease: "power4.out", clearProps: "transform" },
      );
      gsap.fromTo("[data-route-line]", { scaleX: 0 }, { scaleX: 1, transformOrigin: "left center", duration: 0.9, delay: 0.2, ease: "power3.inOut" });
      gsap.from("[data-field]", { y: 12, opacity: 0, stagger: 0.06, delay: 0.3, duration: 0.5, ease: "power2.out" });
      gsap.from("[data-stamp]", { scale: 1.7, opacity: 0, rotate: -22, duration: 0.5, delay: 0.7, ease: "back.out(2.2)" });
      gsap.from("[data-qr]", { scale: 0.92, opacity: 0, duration: 0.6, delay: 0.5, ease: "power2.out" });
    },
    passRef,
    [],
  );

  // Pointer tilt and spotlight. Mouse only, so touch scrolling is never fought.
  useEffect(() => {
    const el = passRef.current;
    if (!el || reduceMotion()) return;
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3.out" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3.out" });

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      rx((py - 0.5) * -7);
      ry((px - 0.5) * 9);
      el.style.setProperty("--spot-x", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--spot-y", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--spot-on", "1");
    };
    const leave = () => {
      rx(0);
      ry(0);
      el.style.setProperty("--spot-on", "0");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      gsap.killTweensOf(el);
    };
  }, []);

  return (
    <div className="[perspective:1200px]">
      <div
        ref={passRef}
        style={{ "--spot-x": "50%", "--spot-y": "0%", "--spot-on": "0" } as CSSProperties}
        className={`relative overflow-hidden rounded-[24px] border border-[#F0C040]/30 bg-[#0B0C0D] shadow-[0_30px_80px_-20px_rgba(240,192,64,0.18)] transition-shadow ${voided ? "opacity-80" : ""}`}
      >
        {/* Cursor spotlight, driven by CSS variables set in the pointer handler. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: "var(--spot-on)",
            background: "radial-gradient(420px circle at var(--spot-x) var(--spot-y), rgba(240,192,64,0.12), transparent 70%)",
          }}
        />
        {/* Fine grid for the boarding-board texture. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{ backgroundImage: "linear-gradient(#F0C040 1px, transparent 1px), linear-gradient(90deg, #F0C040 1px, transparent 1px)", backgroundSize: "24px 24px" }}
        />

        <div className="relative grid grid-cols-1 md:grid-cols-[1fr_auto_232px]">
          {/* MAIN */}
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[#F0C040]">ASIKKO · Boarding pass</p>
                <p className="mt-1 truncate font-heading text-sm font-bold text-zinc-300">{p.operator}</p>
              </div>
              <span
                data-stamp
                className={`shrink-0 rotate-[-6deg] rounded-md border-2 px-3 py-1 font-mono text-[11px] font-black uppercase tracking-[0.2em] ${STAMP_TONE[stamp.tone]}`}
              >
                {stamp.label}
              </span>
            </div>

            {/* Route */}
            <div className="mt-7 flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">From</p>
                <p className="truncate font-heading text-2xl font-black text-white sm:text-3xl">{p.origin}</p>
              </div>
              <div className="relative flex w-20 shrink-0 items-center sm:w-28" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full border-2 border-[#F0C040] bg-black" />
                <span data-route-line className="absolute left-2.5 right-2.5 top-1/2 h-px -translate-y-1/2 origin-left border-t-2 border-dashed border-[#F0C040]/70" />
                <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#F0C040]" />
              </div>
              <div className="min-w-0 flex-1 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">To</p>
                <p className="truncate font-heading text-2xl font-black text-white sm:text-3xl">{p.destination}</p>
              </div>
            </div>

            {/* Details */}
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
              <Field label="Date">{formatDepartureDay(p.departsAt)}</Field>
              <Field label="Departs">
                <span className="font-mono text-xl font-black text-[#F0C040]">{formatDepartureTime(p.departsAt)}</span>
                <span className="ml-1 font-mono text-[10px] text-[#8D969E]">WAT</span>
              </Field>
              <Field label="Boards">
                {p.boardsAt ? (
                  <span className="font-mono">{formatDepartureTime(p.boardsAt)} WAT</span>
                ) : (
                  <span className="text-zinc-400">Ask the operator</span>
                )}
              </Field>
              <Field label="Fare">{p.fareName}</Field>
              <Field label="Passenger" className="col-span-2 sm:col-span-1">
                <span className="line-clamp-1">{p.passenger}</span>
              </Field>
              <Field label="Booking ref">
                <span className="font-mono text-xs">{p.ticketRef ?? "—"}</span>
              </Field>
            </div>
          </div>

          {/* PERFORATION: vertical on desktop, horizontal on mobile. */}
          <div className="relative hidden w-0 md:block" aria-hidden>
            <div className="absolute inset-y-6 left-0 border-l-2 border-dashed border-[#F0C040]/40" />
            <span className="absolute -top-3 left-0 h-6 w-6 -translate-x-1/2 rounded-full bg-black" />
            <span className="absolute -bottom-3 left-0 h-6 w-6 -translate-x-1/2 rounded-full bg-black" />
          </div>
          <div className="relative mx-6 border-t-2 border-dashed border-[#F0C040]/40 md:hidden" aria-hidden>
            <span className="absolute -left-9 -top-3 h-6 w-6 rounded-full bg-black" />
            <span className="absolute -right-9 -top-3 h-6 w-6 rounded-full bg-black" />
          </div>

          {/* STUB */}
          <div className="flex flex-col items-center justify-center gap-4 p-6 sm:p-8">
            <div data-qr className="rounded-[18px] bg-white p-3 shadow-xl">
              {p.qrSrc && !voided ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.qrSrc} alt={`Boarding pass QR code ${p.uniqueCode}`} width={180} height={180} className="h-44 w-44" />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center rounded-[12px] bg-zinc-100 text-center text-xs font-bold text-zinc-500">
                  {voided ? "Void: not valid for travel" : "QR code generating…"}
                </div>
              )}
            </div>
            <div className="text-center">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">Pass code</p>
              <p className="mt-1 font-mono text-sm font-bold tracking-[0.18em] text-white">{p.uniqueCode}</p>
              <p className="mt-2 text-[11px] text-zinc-500">Scan at the door. Valid from 12 hours before departure.</p>
            </div>
          </div>
        </div>

        {p.footer && <div className="relative border-t border-dashed border-[#F0C040]/25 px-6 py-4 sm:px-8">{p.footer}</div>}
      </div>
    </div>
  );
}
