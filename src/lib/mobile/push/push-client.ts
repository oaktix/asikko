/**
 * Push subscription client (feature-detected).
 *
 * No-ops + returns null when push is unsupported — notably iOS Safari when not
 * installed to the home screen (push requires iOS 16.4+ in standalone mode).
 *
 * The subscription is sent to the server (`POST /api/push/subscribe`) for
 * server-side fan-out; `unsubscribe()` prunes the server row too. The VAPID
 * public key is read from `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
 *
 * SSR-safe.
 */

/** Coarse platform hint for the server (best-effort, never throws). */
function detectPlatform(): string | null {
  if (!isClient()) return null;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  const ua = navigator.userAgent || "";
  const os = /android/i.test(ua)
    ? "android"
    : /iphone|ipad|ipod/i.test(ua)
      ? "ios"
      : /windows/i.test(ua)
        ? "windows"
        : /mac/i.test(ua)
          ? "macos"
          : "web";
  return standalone ? `${os}-pwa` : os;
}

function isClient(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

/** True when the browser can subscribe to push in the current context. */
export function isPushSupported(): boolean {
  return (
    isClient() &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getPermission(): NotificationPermission | null {
  if (!isClient() || !("Notification" in window)) return null;
  return Notification.permission;
}

/** base64url VAPID key → Uint8Array for `applicationServerKey`. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Asikko's VAPID PUBLIC key. A VAPID public key is NOT a secret — it's handed to
 * every browser at subscribe time — so we bake it in as a fallback to remove the
 * fragile build-time dependency on NEXT_PUBLIC_VAPID_PUBLIC_KEY being inlined.
 *
 * IMPORTANT: this MUST match the server's VAPID_PRIVATE_KEY (same generated
 * pair), or pushes to subscriptions made with this key will be rejected. Set
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY to override (it wins when present).
 */
const FALLBACK_VAPID_PUBLIC_KEY =
  "BMPx5DZKqMbgLY6rUV8vC7f1IMK66Btl5ZjLcJ_Vuk2fRaGFAxU8Wf_gTwz_GwbSjQg3cbqfZal7V7AhdqkRjI4";

/**
 * The configured VAPID public key. Prefers `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, then
 * the baked-in fallback. Effectively always non-empty so the enable UI shows
 * wherever the browser actually supports push.
 */
export function getVapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || FALLBACK_VAPID_PUBLIC_KEY;
}

/** POST the serialized subscription to the server for fan-out. Best-effort. */
async function sendSubscriptionToServer(sub: PushSubscription): Promise<void> {
  try {
    const json = sub.toJSON();
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
        platform: detectPlatform(),
      }),
    });
  } catch (err) {
    console.error("push: failed to register subscription with server:", err);
  }
}

/**
 * Subscribe to push and register the subscription with the server. Returns the
 * PushSubscription, or null when unsupported or the user declines. Caller is
 * responsible for prompting at an appropriate time (never on first visit).
 *
 * When `vapidPublicKey` is omitted it falls back to NEXT_PUBLIC_VAPID_PUBLIC_KEY.
 */
export async function subscribe(
  vapidPublicKey?: string
): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const key = vapidPublicKey || getVapidPublicKey();
  if (!key) return null; // push not configured — no-op (email reminders remain on).
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
      });
    }

    await sendSubscriptionToServer(sub);
    return sub;
  } catch {
    return null;
  }
}

/** Unsubscribe from push and prune the server row. Returns true if removed. */
export async function unsubscribe(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return false;

    const endpoint = sub.endpoint;
    const removed = await sub.unsubscribe();
    // Prune the server row regardless — a stale endpoint is harmless but wasteful.
    try {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
    } catch (err) {
      console.error("push: failed to prune server subscription:", err);
    }
    return removed;
  } catch {
    return false;
  }
}

/** Current push subscription, if any. */
export async function getSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}
