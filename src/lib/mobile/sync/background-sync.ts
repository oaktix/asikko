/**
 * Background sync orchestration.
 *
 * Uses the SW Background Sync API (`registration.sync.register`) when available
 * (Chromium). Falls back to draining on the `online` event + a periodic
 * interval (iOS Safari has no Background Sync). All entry points are
 * feature-detected and SSR-safe.
 */

export const DEFAULT_SYNC_TAG = "asikko-sync-queue";
const FALLBACK_INTERVAL_MS = 30_000;

interface SyncCapableRegistration extends ServiceWorkerRegistration {
  sync?: { register: (tag: string) => Promise<void> };
}

function isClient(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

function backgroundSyncSupported(): boolean {
  return (
    isClient() &&
    "serviceWorker" in navigator &&
    "SyncManager" in window
  );
}

/**
 * Register a Background Sync tag so the SW drains the queue when connectivity
 * returns — even if the page is closed. Returns true when registration
 * succeeded, false when unsupported (caller should rely on `startAutoDrain`).
 */
export async function registerBackgroundSync(
  tag: string = DEFAULT_SYNC_TAG
): Promise<boolean> {
  if (!backgroundSyncSupported()) return false;
  try {
    const reg = (await navigator.serviceWorker.ready) as SyncCapableRegistration;
    if (!reg.sync) return false;
    await reg.sync.register(tag);
    return true;
  } catch {
    return false;
  }
}

type DrainFn = () => void | Promise<void>;

let onlineHandler: (() => void) | null = null;
let intervalId: ReturnType<typeof setInterval> | null = null;
let activeDrain: DrainFn | null = null;
let draining = false;

async function runDrain() {
  if (!activeDrain || draining) return;
  draining = true;
  try {
    await activeDrain();
  } catch {
    /* swallow — queue items keep their state and retry next cycle */
  } finally {
    draining = false;
  }
}

/**
 * Fallback drain loop: drains on `online` and on a periodic interval (only
 * while online). Idempotent — calling again replaces the previous drainFn.
 * Always safe to use alongside `registerBackgroundSync` (double-drains are
 * harmless because the queue + server are idempotent).
 */
export function startAutoDrain(drainFn: DrainFn): void {
  if (!isClient()) return;
  activeDrain = drainFn;

  if (!onlineHandler) {
    onlineHandler = () => void runDrain();
    window.addEventListener("online", onlineHandler);
  }
  if (intervalId === null) {
    intervalId = setInterval(() => {
      if (navigator.onLine) void runDrain();
    }, FALLBACK_INTERVAL_MS);
  }

  // Kick an immediate drain if we're currently online.
  if (navigator.onLine) void runDrain();
}

export function stopAutoDrain(): void {
  if (!isClient()) return;
  if (onlineHandler) {
    window.removeEventListener("online", onlineHandler);
    onlineHandler = null;
  }
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
  activeDrain = null;
}
