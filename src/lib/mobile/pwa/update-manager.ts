/**
 * Service worker update manager.
 *
 * Detects a newly-installed SW (`updatefound` → a worker in `installed`/
 * `waiting`) and lets the UI prompt the user. On accept, posts `SKIP_WAITING`
 * to the waiting worker and reloads once it takes control.
 *
 * Update prompts are deferred while a check-in session is active
 * (`setCheckInActive(true)`) so an organizer is never interrupted mid-scan
 * (spec §3 / §10).
 *
 * SSR-safe — all entry points guard the client.
 */

type UpdateCallback = (apply: () => Promise<void>) => void;

function isClient(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator
  );
}

let waitingWorker: ServiceWorker | null = null;
let checkInActive = false;
let pendingUpdate = false;
const callbacks = new Set<UpdateCallback>();
let reloadingOnControllerChange = false;
let wired = false;

/** Defer update prompts during an active check-in session. */
export function setCheckInActive(active: boolean): void {
  checkInActive = active;
  // If an update arrived during check-in, surface it once check-in ends.
  if (!active && pendingUpdate) {
    notify();
  }
}

/** Register a callback fired when an update is available + ready to apply. */
export function onUpdateAvailable(cb: UpdateCallback): () => void {
  callbacks.add(cb);
  // If an update is already waiting, notify immediately (unless mid-check-in).
  if (waitingWorker && !checkInActive) {
    cb(applyUpdate);
  }
  return () => {
    callbacks.delete(cb);
  };
}

/** Tell the waiting worker to activate, then reload when it takes control. */
export async function applyUpdate(): Promise<void> {
  if (!isClient()) return;
  const reg = await navigator.serviceWorker.ready;
  const worker = waitingWorker ?? reg.waiting;
  if (!worker) {
    // Nothing waiting — just reload to pick up the active SW.
    window.location.reload();
    return;
  }
  worker.postMessage({ type: "SKIP_WAITING" });
  // `controllerchange` (wired in attach) performs the reload.
}

function notify(): void {
  if (checkInActive) {
    pendingUpdate = true;
    return;
  }
  pendingUpdate = false;
  callbacks.forEach((cb) => {
    try {
      cb(applyUpdate);
    } catch {
      /* ignore */
    }
  });
}

function trackWorker(worker: ServiceWorker | null): void {
  if (!worker) return;
  worker.addEventListener("statechange", () => {
    if (
      worker.state === "installed" &&
      navigator.serviceWorker.controller // an old SW is controlling → this is an update
    ) {
      waitingWorker = worker;
      notify();
    }
  });
}

/**
 * Attach lifecycle listeners to a registration. Called by ServiceWorkerRegister
 * after `register()`. Idempotent.
 */
export function attachToRegistration(reg: ServiceWorkerRegistration): void {
  if (!isClient() || wired) return;
  wired = true;

  // Already waiting on first load?
  if (reg.waiting && navigator.serviceWorker.controller) {
    waitingWorker = reg.waiting;
    notify();
  }

  reg.addEventListener("updatefound", () => {
    trackWorker(reg.installing);
  });

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloadingOnControllerChange) return;
    reloadingOnControllerChange = true;
    window.location.reload();
  });
}
