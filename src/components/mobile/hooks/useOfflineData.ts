"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { localCache } from "@/lib/mobile/cache/local-cache";
import type { StoreName } from "@/lib/mobile/storage/db";

export interface UseOfflineDataResult<T> {
  data: T | null;
  fromCache: boolean;
  stale: boolean;
  loading: boolean;
  refetch: () => Promise<void>;
}

export interface UseOfflineDataOptions {
  /** TTL for the cached record (ms). */
  ttlMs?: number;
  /** Skip the read entirely (e.g. while key is not yet known). */
  enabled?: boolean;
}

/**
 * Generic offline-first data hook: returns the locally-cached record
 * immediately (if present), then revalidates from the network in the
 * background (stale-while-revalidate) and writes back. Phase 2 surfaces consume
 * this to make every read offline-capable.
 *
 * The `fetcher` MUST resolve to a `Record` carrying the store's key field
 * (e.g. `id`) so it can be written back.
 *
 * SSR-safe: does nothing until mounted on the client.
 */
export function useOfflineData<T extends Record<string, unknown>>(
  store: StoreName,
  key: string,
  fetcher: () => Promise<T>,
  opts: UseOfflineDataOptions = {}
): UseOfflineDataResult<T> {
  const { ttlMs, enabled = true } = opts;
  const [data, setData] = useState<T | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);

  // Keep the latest fetcher without retriggering the load effect on every
  // render. The ref is updated in an effect (never during render).
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Guard against setState after unmount (the background revalidation resolves
  // on its own timeline, possibly after the component is gone).
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await localCache.readThrough<T>(
      store,
      key,
      () => fetcherRef.current(),
      {
        ttlMs,
        // True stale-while-revalidate: when the background refresh returns
        // newer data, update the view so freshly server-issued items (e.g. a
        // completed FlexPay ticket) appear without a hard reload.
        onFresh: (fresh) => {
          if (!mountedRef.current) return;
          setData(fresh);
          setFromCache(false);
          setStale(false);
        },
      }
    );
    if (!mountedRef.current) return;
    setData(result.data);
    setFromCache(result.fromCache);
    setStale(result.stale);
    setLoading(false);
  }, [store, key, ttlMs]);

  const refetch = useCallback(async () => {
    try {
      const fresh = await fetcherRef.current();
      await localCache.writeBack(store, fresh, { ttlMs });
      setData(fresh);
      setFromCache(false);
      setStale(false);
    } catch {
      // Offline — fall back to whatever is cached.
      const cached = await localCache.getCached<T>(store, key);
      if (cached) {
        setData(cached);
        setFromCache(true);
      }
    }
  }, [store, key, ttlMs]);

  useEffect(() => {
    if (typeof window === "undefined" || !enabled) return;
    // Async load that syncs IndexedDB → React state (state updates happen after
    // awaits, not synchronously in the effect body).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, enabled]);

  return { data, fromCache, stale, loading, refetch };
}
