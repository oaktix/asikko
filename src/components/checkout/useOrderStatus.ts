"use client";

import { useEffect, useState } from "react";

/** Poll an order until it is fulfilled. Survives dropped connections. */
export function useOrderStatus(reference: string | null, active: boolean): "pending" | "paid" {
  const [paidRef, setPaidRef] = useState<string | null>(null);

  useEffect(() => {
    if (!reference || !active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`, { cache: "no-store" });
        if (res.ok && (await res.json()).status === "paid") {
          if (!stopped) setPaidRef(reference);
          return;
        }
      } catch {
        // Offline: keep trying.
      }
      if (!stopped) timer = setTimeout(poll, 4000);
    };
    timer = setTimeout(poll, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [reference, active]);

  return reference && paidRef === reference ? "paid" : "pending";
}
