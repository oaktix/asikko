"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CloudOff,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { useSyncStatus } from "./hooks/useSyncStatus";
import { useNetworkStatus } from "./hooks/useNetworkStatus";
import { drainQueue } from "@/lib/mobile/sync/dispatcher";
import { listConflicts, type Conflict } from "@/lib/mobile/sync/conflicts";

/** Human label for a queue item type. */
const TYPE_LABEL: Record<string, string> = {
  check_in: "Check-in",
  ticket_transfer: "Ticket transfer",
  notification_ack: "Notification",
  data_refresh: "Refresh",
};

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

/**
 * Detail sheet for the global sync indicator. Lists pending queue items (type,
 * created time, attempts, status) with a "Sync now" button, plus unresolved
 * local conflicts. Read-only review surface — resolution of check-in conflicts
 * happens in the organizer conflict page.
 */
export default function SyncStatusSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { items, pendingCount, refresh } = useSyncStatus(open ? 3000 : 30000);
  const net = useNetworkStatus();
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [syncing, setSyncing] = useState(false);

  const loadConflicts = useCallback(async () => {
    const list = await listConflicts();
    setConflicts(list.slice(0, 50));
  }, []);

  useEffect(() => {
    if (!open) return;
    // Async read of IndexedDB conflicts → React state (lands after the await,
    // not synchronously in the effect body).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadConflicts();
  }, [open, loadConflicts]);

  const handleSyncNow = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await drainQueue();
    } finally {
      setSyncing(false);
      await refresh();
      await loadConflicts();
    }
  }, [syncing, refresh, loadConflicts]);

  const offline = net === "offline" || net === "waiting";
  const isSyncing = syncing || net === "syncing";

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Sync status"
      description={
        offline
          ? "You're offline — pending actions will sync when you reconnect."
          : pendingCount === 0
            ? "Everything is up to date."
            : `${pendingCount} action${pendingCount === 1 ? "" : "s"} waiting to sync.`
      }
    >
      <div className="space-y-6">
        <Button
          onClick={handleSyncNow}
          disabled={isSyncing || offline || pendingCount === 0}
          className="w-full"
        >
          <RefreshCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
          {isSyncing ? "Syncing…" : "Sync now"}
        </Button>

        {/* Pending queue */}
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
            Pending ({pendingCount})
          </h3>
          {pendingCount === 0 ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-4 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              All your offline actions have synced.
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((it) => {
                const errored = it.status === "error";
                return (
                  <li
                    key={it.id}
                    className="flex items-center gap-3 rounded-2xl border border-[#E0DAD0] bg-white/60 px-3.5 py-3 dark:border-white/10 dark:bg-white/5"
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                        errored
                          ? "bg-amber-500/15 text-amber-600"
                          : "bg-indigo-500/15 text-indigo-600"
                      )}
                    >
                      {errored ? (
                        <AlertTriangle className="h-4 w-4" />
                      ) : (
                        <Clock className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {TYPE_LABEL[it.type] ?? it.type}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {relativeTime(it.createdAt)}
                        {it.attempts > 0 && ` · ${it.attempts} attempt${it.attempts === 1 ? "" : "s"}`}
                        {errored && it.lastError ? ` · ${it.lastError}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Unresolved local conflicts */}
        {conflicts.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
              Conflicts ({conflicts.length})
            </h3>
            <ul className="space-y-2">
              {conflicts.map((c) => (
                <li
                  key={c.id}
                  className="flex items-start gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-3"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
                    <CloudOff className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {TYPE_LABEL[c.type] ?? c.type} conflict
                    </p>
                    <p className="text-xs text-zinc-500">{c.reason}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {relativeTime(c.detectedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}
