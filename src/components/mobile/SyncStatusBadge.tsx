"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudOff, RefreshCw, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNetworkStatus } from "./hooks/useNetworkStatus";
import { useSyncStatus } from "./hooks/useSyncStatus";
import SyncStatusSheet from "./SyncStatusSheet";

/**
 * Global sync indicator, docked to the RIGHT-MIDDLE edge so it never sits over
 * tappable content at the bottom of the page.
 *
 * Behaviour: on load (and whenever the status changes) it shows in FULL — e.g.
 * "Synced" — so the user can read it, then after a moment slides to the right
 * and tucks away, leaving a small tab (the status icon) peeping out. Tapping the
 * peeping tab opens the full Sync Status sheet. Hovering (desktop) eases it back
 * out.
 *
 * Reflects the live combined state:
 *   - syncing                    → "Syncing…"
 *   - offline                    → "Offline Mode"
 *   - waiting / online + pending → "Waiting for Internet" / "N to sync"
 *   - online + nothing pending   → "Synced"
 */

/** How long the full label stays out before tucking away. */
const PEEK_DELAY_MS = 2800;
/** Width of the tab left peeping after it tucks (must fit the icon). */
const PEEK_VISIBLE = "2.5rem";

export default function SyncStatusBadge() {
  const net = useNetworkStatus();
  const { pendingCount } = useSyncStatus();
  const [open, setOpen] = useState(false);
  const [peeked, setPeeked] = useState(false);
  const [hovered, setHovered] = useState(false);

  const offline = net === "offline";
  const waiting = net === "waiting";
  const syncing = net === "syncing";

  // Resolve the display config.
  let label: string;
  let Icon = Cloud;
  let cls = "bg-emerald-500 text-white";

  if (syncing) {
    label = "Syncing…";
    Icon = RefreshCw;
    cls = "bg-indigo-500 text-white";
  } else if (offline) {
    label = "Offline Mode";
    Icon = CloudOff;
    cls = "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900";
  } else if (waiting || pendingCount > 0) {
    label = waiting ? "Waiting for Internet" : `${pendingCount} to sync`;
    Icon = CloudOff;
    cls = "bg-amber-500 text-[#0D0D0D]";
  } else {
    label = "Synced";
    Icon = CheckCircle2;
    cls = "bg-emerald-500 text-white";
  }

  // Re-show the full label on mount and whenever the status changes, then tuck
  // it away again after a moment. `label` as the dep covers every state change.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPeeked(false);
    const t = setTimeout(() => setPeeked(true), PEEK_DELAY_MS);
    return () => clearTimeout(t);
  }, [label]);

  // Tucked away unless it's still in its reveal window or the user is hovering.
  const tucked = peeked && !hovered;

  return (
    <>
      <div className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          aria-label={`Sync status: ${label}. Tap for details.`}
          title={`Sync status: ${label}`}
          style={{
            transform: tucked
              ? `translateX(calc(100% - ${PEEK_VISIBLE}))`
              : "translateX(0)",
          }}
          className={cn(
            "flex items-center gap-2 rounded-l-full py-2 pl-3 pr-4 text-xs font-bold",
            "shadow-lg shadow-black/20 transition-transform duration-500 ease-in-out",
            cls
          )}
        >
          <Icon
            className={cn("h-4 w-4 shrink-0", syncing && "animate-spin")}
            aria-hidden
          />
          <span className="whitespace-nowrap">{label}</span>
        </button>
      </div>
      <SyncStatusSheet open={open} onOpenChange={setOpen} />
    </>
  );
}
