"use client";

import { CloudOff, Gauge, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNetworkStatus } from "./hooks/useNetworkStatus";

/**
 * Small persistent connectivity indicator. Hidden entirely when online — it
 * only appears for offline / slow / syncing / waiting states so it never adds
 * chrome during normal use.
 */
export default function NetworkBadge() {
  const state = useNetworkStatus();

  if (state === "online") return null;

  const config = {
    offline: {
      label: "Offline",
      icon: CloudOff,
      cls: "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900",
    },
    slow: {
      label: "Slow connection",
      icon: Gauge,
      cls: "bg-amber-500 text-[#0D0D0D]",
    },
    syncing: {
      label: "Syncing…",
      icon: RefreshCw,
      cls: "bg-indigo-500 text-white",
    },
    waiting: {
      label: "Waiting for internet",
      icon: CloudOff,
      cls: "bg-indigo-500/90 text-white",
    },
  } as const;

  const { label, icon: Icon, cls } = config[state];

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+var(--safe-bottom,0px))] z-40 flex justify-center px-4 sm:bottom-4"
    >
      <span
        className={cn(
          "pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold shadow-lg",
          cls
        )}
      >
        <Icon
          className={cn("h-3.5 w-3.5", state === "syncing" && "animate-spin")}
          aria-hidden
        />
        {label}
      </span>
    </div>
  );
}
