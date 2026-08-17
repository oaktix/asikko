"use client";

import { useCallback, useEffect, useState } from "react";
import { pending, type SyncItem } from "@/lib/mobile/sync/queue";

export interface SyncStatus {
  /** Items awaiting sync (pending or error). */
  items: SyncItem[];
  pendingCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * Observe the durable sync queue. Polls lightly + re-reads on `online`/visibility
 * so the indicator reflects Synced/Waiting accurately. SSR-safe (no-op reads
 * return [] off the client).
 */
export function useSyncStatus(pollMs = 5_000): SyncStatus {
  const [items, setItems] = useState<SyncItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const p = await pending();
    setItems(p);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Async read of the IndexedDB sync queue → React state (updates land after
    // awaits, not synchronously in the effect body).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const id = setInterval(() => void refresh(), pollMs);
    const onChange = () => void refresh();
    window.addEventListener("online", onChange);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", onChange);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [refresh, pollMs]);

  return { items, pendingCount: items.length, loading, refresh };
}
