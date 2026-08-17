"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNetworkStatus } from "./hooks/useNetworkStatus";

/**
 * Inline pill that tells the user the data on screen is being served from the
 * local cache (offline / stale) rather than freshly fetched. Phase 2 surfaces
 * (tickets, orders, FlexPay, Pulse, Amplify) render this just under their
 * heading.
 *
 * Visibility rules (so it never adds chrome during normal online use):
 *   - Online + fresh (`fromCache` false, `stale` false) → renders nothing.
 *   - Online but revalidating stale cache → "Updating…".
 *   - Offline / waiting while showing cache → "Offline — showing saved data".
 */
export default function OfflineDataBadge({
  fromCache,
  stale,
  className,
}: {
  /** True when the rendered data came from IndexedDB rather than the network. */
  fromCache: boolean;
  /** True when the cached data is older than its TTL. */
  stale?: boolean;
  className?: string;
}) {
  const net = useNetworkStatus();
  const offline = net === "offline" || net === "waiting";

  // Online + fresh data → nothing to surface.
  if (!offline && !fromCache && !stale) return null;

  // Showing saved data because we cannot reach the network.
  if (offline && fromCache) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-zinc-500/20 bg-zinc-500/10 px-2.5 py-1 text-[11px] font-bold text-zinc-500 dark:text-zinc-400",
          className
        )}
      >
        <CloudOff className="h-3 w-3" aria-hidden />
        Offline — showing saved data
      </span>
    );
  }

  // Online but the cached copy is stale and a background revalidation is in
  // flight (or about to be). Also covers "syncing".
  if (fromCache || stale || net === "syncing") {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400",
          className
        )}
      >
        <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />
        Updating…
      </span>
    );
  }

  return null;
}
