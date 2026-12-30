"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, RefreshCw } from "lucide-react";
import { eventDate } from "@/lib/event-time";

/** Shows how long a route website stays online, with a renew button. */
export default function RouteWebsiteStatus(p: {
  eventId: string;
  entitlementUntil: string | null;
  renewPrice: number;
  renewalOpen: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const until = p.entitlementUntil ? new Date(p.entitlementUntil) : null;
  const lapsed = until !== null && until.getTime() < now;
  const daysLeft = until ? Math.ceil((until.getTime() - now) / 86_400_000) : null;

  const renew = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/organizer/sites/renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: p.eventId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't start the renewal.");
      router.push(`/pay/${data.reference}`);
    } catch (err) {
      toast.error((err as Error).message || "Couldn't start the renewal.");
      setBusy(false);
    }
  };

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
      {p.renewalOpen && (
        <button
          type="button"
          onClick={() => void renew()}
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#FF3D1F] px-6 text-xs font-bold text-white disabled:opacity-60"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          {busy ? "Starting…" : `Renew for ₦${p.renewPrice.toLocaleString()}`}
        </button>
      )}
    </section>
  );
}
