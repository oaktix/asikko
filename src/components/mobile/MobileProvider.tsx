"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { networkStatus, type NetworkState } from "@/lib/mobile/network-status";
import {
  startAutoDrain,
  stopAutoDrain,
  registerBackgroundSync,
} from "@/lib/mobile/sync/background-sync";
import { drainQueue } from "@/lib/mobile/sync/dispatcher";
import { purgeExpiredDatasets } from "@/lib/mobile/scan/download-manager";
import { warmDeviceKey } from "@/lib/mobile/security/crypto";

interface MobileContextValue {
  getNetworkState: () => NetworkState;
}

const MobileContext = createContext<MobileContextValue | null>(null);

/**
 * Default queue drainer. Delegates to the generic dispatcher (Phase 5), which
 * dispatches each item by `item.type` to its registered handler:
 *   - `check_in`        → batched per-event drain (idempotent, conflict-aware)
 *   - `ticket_transfer` → POST the transfer endpoint (token/pending guard)
 *   - `notification_ack`→ mark notification read
 *   - `data_refresh`    → no-op revalidation trigger
 * The dispatcher sets/clears the `syncing` network override itself.
 */
async function defaultDrain(): Promise<void> {
  await drainQueue();
}

/**
 * Mounts the global mobile services: starts the network-status heartbeat, wires
 * the background-sync auto-drain, warms the (server-issued) device crypto key,
 * and purges expired offline scan datasets on launch. Renders children
 * unchanged. SSR-safe — all side effects run in `useEffect` (client only).
 */
export function MobileProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    networkStatus.start();
    startAutoDrain(defaultDrain);
    // Best-effort SW Background Sync registration (Chromium); ignored elsewhere.
    void registerBackgroundSync();
    // Warm the device key once (fetches the server-issued secret when online +
    // authed; falls back to the local secret otherwise). Never throws.
    void warmDeviceKey();
    // Drop datasets whose event has already ended (security #5 / housekeeping).
    void purgeExpiredDatasets();

    return () => {
      stopAutoDrain();
      networkStatus.stop();
    };
  }, []);

  return (
    <MobileContext.Provider value={{ getNetworkState: () => networkStatus.getState() }}>
      {children}
    </MobileContext.Provider>
  );
}

export function useMobile(): MobileContextValue {
  const ctx = useContext(MobileContext);
  if (!ctx) {
    // Fall back to the singleton so consumers outside the provider still work.
    return { getNetworkState: () => networkStatus.getState() };
  }
  return ctx;
}

export default MobileProvider;
