"use client";

import { useEffect, useState } from "react";
import {
  networkStatus,
  type NetworkState,
} from "@/lib/mobile/network-status";

/**
 * Subscribe to the global network-status singleton. The singleton is started
 * by MobileProvider; this hook just observes it. SSR-safe: initial value is
 * "online" and the subscription only attaches on the client.
 */
export function useNetworkStatus(): NetworkState {
  const [state, setState] = useState<NetworkState>(() =>
    typeof window === "undefined" ? "online" : networkStatus.getState()
  );

  useEffect(() => {
    const unsub = networkStatus.subscribe(setState);
    return unsub;
  }, []);

  return state;
}
