/**
 * Network status service.
 *
 * Combines `navigator.onLine`, the Network Information API
 * (`navigator.connection.effectiveType/downlink`), and a lightweight heartbeat
 * HEAD ping to `/api/health` to derive a coarse connectivity state. The
 * heartbeat only runs while the page is visible, to save battery/data.
 *
 * States:
 *   online   — connected, normal speed
 *   slow     — connected but throttled (2g/slow-2g / low downlink / slow ping)
 *   offline  — no connectivity
 *   syncing  — set externally while the sync queue is draining
 *   waiting  — set externally while waiting to reconnect to drain the queue
 *
 * SSR-safe singleton: `start()`/`stop()` no-op on the server.
 */

export type NetworkState =
  | "online"
  | "slow"
  | "offline"
  | "syncing"
  | "waiting";

type Listener = (state: NetworkState) => void;

const HEARTBEAT_MS = 30_000;
const PING_TIMEOUT_MS = 4_000;
const SLOW_PING_MS = 2_000;

interface NavigatorConnection {
  effectiveType?: string; // 'slow-2g' | '2g' | '3g' | '4g'
  downlink?: number; // Mbps
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
}

function isClient(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

function getConnection(): NavigatorConnection | undefined {
  if (!isClient()) return undefined;
  // Network Information API — non-standard, behind vendor shims.
  return (navigator as unknown as { connection?: NavigatorConnection })
    .connection;
}

class NetworkStatus {
  private state: NetworkState = "online";
  /** Externally-driven override (syncing/waiting) that wins over heartbeat. */
  private override: NetworkState | null = null;
  private listeners = new Set<Listener>();
  private heartbeatId: ReturnType<typeof setInterval> | null = null;
  private started = false;

  // Bound handlers so add/removeEventListener match.
  private onOnline = () => this.refresh();
  private onOffline = () => this.set("offline");
  private onVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      this.refresh();
    }
  };
  private onConnectionChange = () => this.refresh();

  getState(): NetworkState {
    return this.override ?? this.state;
  }

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    // Emit current state immediately.
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** External callers (sync layer) set transient states. */
  setSyncing(): void {
    this.override = "syncing";
    this.emit();
  }
  setWaiting(): void {
    this.override = "waiting";
    this.emit();
  }
  clearOverride(): void {
    this.override = null;
    this.refresh();
  }

  start(): void {
    if (!isClient() || this.started) return;
    this.started = true;

    window.addEventListener("online", this.onOnline);
    window.addEventListener("offline", this.onOffline);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibility);
    }
    const conn = getConnection();
    conn?.addEventListener?.("change", this.onConnectionChange);

    this.heartbeatId = setInterval(() => {
      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        void this.heartbeat();
      }
    }, HEARTBEAT_MS);

    // Initial probe.
    this.refresh();
  }

  stop(): void {
    if (!isClient() || !this.started) return;
    this.started = false;

    window.removeEventListener("online", this.onOnline);
    window.removeEventListener("offline", this.onOffline);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibility);
    }
    const conn = getConnection();
    conn?.removeEventListener?.("change", this.onConnectionChange);

    if (this.heartbeatId !== null) {
      clearInterval(this.heartbeatId);
      this.heartbeatId = null;
    }
  }

  /** Re-derive state from navigator.onLine + connection hints (no ping). */
  private refresh(): void {
    if (!isClient()) return;
    if (!navigator.onLine) {
      this.set("offline");
      return;
    }
    const conn = getConnection();
    const slowByType =
      conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g";
    const slowByDownlink =
      typeof conn?.downlink === "number" && conn.downlink > 0 && conn.downlink < 0.5;
    this.set(slowByType || slowByDownlink ? "slow" : "online");
    // Confirm with a heartbeat (a "captive"/dead connection still reports onLine).
    void this.heartbeat();
  }

  /** HEAD ping `/api/health` with a short timeout to confirm real reachability. */
  private async heartbeat(): Promise<void> {
    if (!isClient() || !navigator.onLine) {
      this.set("offline");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
    const t0 = Date.now();
    try {
      await fetch("/api/health", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      const elapsed = Date.now() - t0;
      // Keep any connection-based "slow" classification, else infer from RTT.
      const conn = getConnection();
      const slowByType =
        conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g";
      this.set(slowByType || elapsed > SLOW_PING_MS ? "slow" : "online");
    } catch {
      // Aborted/failed → treat as offline (dead connection despite onLine).
      this.set(navigator.onLine ? "slow" : "offline");
    } finally {
      clearTimeout(timer);
    }
  }

  private set(state: NetworkState): void {
    if (this.state === state) return;
    this.state = state;
    if (!this.override) this.emit();
  }

  private emit(): void {
    const s = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(s);
      } catch {
        /* listener error — ignore */
      }
    });
  }
}

/** Shared singleton. */
export const networkStatus = new NetworkStatus();
