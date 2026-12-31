"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { chargeFor } from "@/lib/fees";

/** Starts the payment that keeps a website online for longer. */
export default function RenewWebsiteButton({ eventId, price }: { eventId: string; price: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const renew = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/organizer/sites/renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: eventId }),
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
    <button
      type="button"
      onClick={() => void renew()}
      disabled={busy}
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#FF3D1F] px-6 text-xs font-bold text-white disabled:opacity-60"
    >
      <RefreshCw className="h-4 w-4" aria-hidden />
      {busy ? "Starting…" : `Renew for ₦${chargeFor(price).toLocaleString()}`}
    </button>
  );
}
