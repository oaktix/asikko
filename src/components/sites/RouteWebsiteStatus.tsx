"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { eventDate } from "@/lib/event-time";
import RenewWebsiteButton from "./RenewWebsiteButton";

/** Shows how long a route website stays online, with a renew button. */
export default function RouteWebsiteStatus(p: {
  eventId: string;
  entitlementUntil: string | null;
  renewPrice: number;
  renewalOpen: boolean;
}) {
  const [now] = useState(() => Date.now());
  const until = p.entitlementUntil ? new Date(p.entitlementUntil) : null;
  const lapsed = until !== null && until.getTime() < now;
  const daysLeft = until ? Math.ceil((until.getTime() - now) / 86_400_000) : null;

  return (
    <section className="flex flex-col gap-4 rounded-[20px] border border-white/10 bg-[#16181A] p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3D1F]" aria-hidden />
        <div>
          <p className="font-heading text-base font-extrabold text-white">Route website, one year</p>
          <p className="mt-1 text-sm text-[#8D969E]">
            {until
              ? lapsed
                ? `Your year ended on ${eventDate(until)}. Renew to put the website back online.`
                : `Paid until ${eventDate(until)}${daysLeft !== null && daysLeft <= 14 ? ` (${daysLeft} days left)` : ""}.`
              : "Payment is being confirmed."}
          </p>
        </div>
      </div>
      {p.renewalOpen && <RenewWebsiteButton eventId={p.eventId} price={p.renewPrice} />}
    </section>
  );
}
