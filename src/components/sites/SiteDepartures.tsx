"use client";

import { PICK_DEPARTURE } from "@/components/checkout/TicketForm";
import type { SiteDeparture } from "@/lib/sites/info";

const SHOWN = 8;
const STATUS = { open: "On sale", closed: "Sales closed", sold_out: "Sold out" } as const;

/** Live departure board. Picking a trip selects it in the ticket form below. */
export default function SiteDepartures({ departures }: { departures: SiteDeparture[] }) {
  if (departures.length === 0) {
    return <p className="mt-6" style={{ color: "var(--soft)" }}>No trips are on sale right now. Please check back soon.</p>;
  }
  return (
    <>
      <ul className="mt-8 border-b" style={{ borderColor: "var(--line)" }}>
        {departures.slice(0, SHOWN).map((d) => {
          const row = (
            <>
              <span className="text-3xl font-extrabold leading-none tabular-nums @3xl:text-4xl" style={{ color: d.status === "open" ? "var(--accent-text)" : "var(--soft)" }}>{d.time}</span>
              <span className="min-w-0">
                <span className="block font-bold">{d.day}</span>
                <span className="block text-sm" style={{ color: "var(--soft)" }}>{STATUS[d.status]}</span>
              </span>
              <span className="text-right">
                {d.status === "open" && (
                  <>
                    <span className="block font-bold tabular-nums">{d.from ? `₦${d.from.toLocaleString()}` : "Free"}</span>
                    <span className="block text-sm underline" style={{ color: "var(--accent-text)" }}>Choose</span>
                  </>
                )}
              </span>
            </>
          );
          const layout = "grid min-h-20 grid-cols-[6rem_1fr_auto] items-center gap-4 py-4 @3xl:grid-cols-[8rem_1fr_auto] @3xl:gap-8";
          return (
            <li key={d.id} data-m="rise" className="border-t" style={{ borderColor: "var(--line)" }}>
              {d.status === "open" ? (
                <a href="#tickets" onClick={() => window.dispatchEvent(new CustomEvent(PICK_DEPARTURE, { detail: d.id }))} className={layout}>{row}</a>
              ) : (
                <div className={layout}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm" style={{ color: "var(--soft)" }}>
        Times are in Lagos time.{departures.length > SHOWN && " More trips are listed where you book."}
      </p>
    </>
  );
}
