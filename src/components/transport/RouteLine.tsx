"use client";

import { useRef } from "react";
import { Bus, MapPin } from "lucide-react";
import { useGsapContext } from "@/lib/motion/gsap";
import gsap from "gsap";

/** Origin to destination, drawn as a route line. The line draws in and the bus rolls along it on arrival. */
export default function RouteLine({ origin, destination }: { origin: string; destination: string }) {
  const scopeRef = useRef<HTMLDivElement>(null);

  useGsapContext(
    () => {
      gsap.fromTo("[data-route-draw]", { scaleX: 0 }, { scaleX: 1, transformOrigin: "left center", duration: 1.1, ease: "power3.inOut", delay: 0.1 });
      gsap.fromTo(
        "[data-route-bus]",
        { xPercent: -1400, opacity: 0 },
        { xPercent: 0, opacity: 1, duration: 1.3, ease: "power3.out", delay: 0.2 },
      );
      gsap.from("[data-route-end]", { scale: 0, opacity: 0, stagger: 0.15, duration: 0.4, delay: 1.1, ease: "back.out(2)" });
    },
    scopeRef,
    [origin, destination],
  );

  return (
    <div ref={scopeRef} className="relative overflow-hidden rounded-[20px] border border-[#F0C040]/25 bg-[#0B0C0D] p-6 sm:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "repeating-linear-gradient(90deg, #F0C040 0 2px, transparent 2px 14px)" }}
      />
      <div className="relative flex items-center gap-4 sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#F0C040]">From</p>
          <p className="mt-1 truncate font-heading text-2xl font-black text-white sm:text-3xl">{origin}</p>
        </div>
        <div className="relative flex flex-1 items-center" aria-hidden>
          <span data-route-end className="h-3 w-3 shrink-0 rounded-full border-2 border-[#F0C040] bg-black" />
          <span data-route-draw className="h-px flex-1 origin-left border-t-2 border-dashed border-[#F0C040]/60" />
          <span data-route-bus className="mx-2 inline-flex shrink-0">
            <Bus className="h-5 w-5 text-[#FF3D1F]" />
          </span>
          <span data-route-draw className="h-px flex-1 origin-left border-t-2 border-dashed border-[#F0C040]/60" />
          <span data-route-end className="shrink-0">
            <MapPin className="h-4 w-4 text-[#F0C040]" />
          </span>
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#F0C040]">To</p>
          <p className="mt-1 truncate font-heading text-2xl font-black text-white sm:text-3xl">{destination}</p>
        </div>
      </div>
    </div>
  );
}
