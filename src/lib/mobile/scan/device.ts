/**
 * Stable per-device id for offline check-in idempotency
 * (`idempotencyKey = ${deviceId}:${ticketId}`).
 *
 * Persisted in localStorage. SSR-safe — returns a transient id on the server
 * (never used there). The id is opaque and carries no PII.
 */
const LS_KEY = "asikko_scan_device_id";

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = window.localStorage.getItem(LS_KEY);
    if (!id) {
      id = uuid();
      window.localStorage.setItem(LS_KEY, id);
    }
    return id;
  } catch {
    // Private mode / storage disabled — fall back to an in-memory id.
    return uuid();
  }
}
