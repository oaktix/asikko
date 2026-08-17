/**
 * WebCrypto AES-GCM helpers for encrypting locally-stored sensitive data
 * (scan datasets, attendee/ticket validation sets).
 *
 * SSR-safe: every entry point guards `typeof window` / `crypto.subtle` and
 * returns null / no-op when unavailable.
 *
 * Key management (Phase 5):
 *   `getOrCreateDeviceKey()` derives a non-extractable AES-GCM CryptoKey from a
 *   per-user secret. When online + authenticated it fetches the secret from
 *   `GET /api/mobile/device-secret` (HMAC(userId, server secret) — stable per
 *   user, bound to the session, rotatable server-side, never stored plaintext)
 *   and caches it in IndexedDB `prefs`. Offline / unauthenticated it falls back
 *   to a locally-generated random secret so encryption still works device-local.
 *   The derived key is cached in-memory for the session (CryptoKey is
 *   non-extractable and re-derived from the stored secret after a reload).
 *
 *   Clear on logout via `clearDeviceKey()`.
 */
import { idbGet, idbSet } from "@/lib/mobile/storage/db";

/** Server-issued per-user secret (preferred). */
const PREFS_KEY_USER_SECRET = "user_device_secret_v1";
/** Local random fallback secret (offline / unauth). */
const PREFS_KEY_DEVICE_SECRET = "device_secret_v1";
const PBKDF2_ITERATIONS = 100_000;
// Fixed app salt; the per-device randomness lives in the stored secret itself.
const KDF_SALT = "asikko-pwa-kdf-salt-v1";

function subtle(): SubtleCrypto | null {
  if (typeof window === "undefined") return null;
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  return crypto.subtle;
}

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export interface EncryptedPayload {
  /** base64 IV (12 bytes for GCM). */
  iv: string;
  /** base64 ciphertext (+ GCM tag). */
  ct: string;
}

/**
 * Derive a non-extractable AES-GCM key from a secret string via PBKDF2.
 * Returns null when WebCrypto is unavailable.
 */
export async function deriveKey(secret: string): Promise<CryptoKey | null> {
  const s = subtle();
  if (!s) return null;
  const enc = new TextEncoder();
  const baseKey = await s.importKey(
    "raw",
    enc.encode(secret),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return s.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(KDF_SALT),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false, // non-extractable
    ["encrypt", "decrypt"]
  );
}

/** Encrypt an arbitrary JSON-serializable value. Returns null on failure. */
export async function encryptJSON(
  key: CryptoKey,
  obj: unknown
): Promise<EncryptedPayload | null> {
  const s = subtle();
  if (!s) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(obj));
  const ct = await s.encrypt({ name: "AES-GCM", iv }, key, data);
  return { iv: toBase64(iv), ct: toBase64(ct) };
}

/** Decrypt an EncryptedPayload back into a typed value. Returns null on failure. */
export async function decryptJSON<T = unknown>(
  key: CryptoKey,
  payload: EncryptedPayload
): Promise<T | null> {
  const s = subtle();
  if (!s) return null;
  try {
    const iv = fromBase64(payload.iv);
    const ct = fromBase64(payload.ct);
    const plain = await s.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

/** In-memory cached key for the session (CryptoKey is non-extractable). */
let cachedKey: CryptoKey | null = null;
let warmPromise: Promise<CryptoKey | null> | null = null;

async function readPref(key: string): Promise<string | undefined> {
  return (await idbGet<{ key: string; value: unknown }>("prefs", key))?.value as
    | string
    | undefined;
}

/**
 * Fetch the server-issued per-user secret once (when online + authed) and cache
 * it. Returns the secret or undefined when unavailable (offline / unauth / not
 * configured). Never throws.
 */
async function fetchServerSecret(): Promise<string | undefined> {
  if (typeof window === "undefined" || !navigator.onLine) return undefined;
  try {
    const res = await fetch("/api/mobile/device-secret", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { secret?: string };
    return data?.secret || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolve the best available secret for key derivation, preferring the
 * server-issued per-user secret. Caches the server secret in `prefs` once
 * obtained so subsequent (offline) sessions re-derive the SAME key. Falls back
 * to a locally-generated random secret when the server secret is unavailable.
 */
async function resolveSecret(): Promise<string | null> {
  // 1) Already cached server secret? Use it (stable across sessions).
  const cachedUserSecret = await readPref(PREFS_KEY_USER_SECRET);
  if (cachedUserSecret) {
    // Best-effort background refresh (rotation) — don't block on it.
    void (async () => {
      const fresh = await fetchServerSecret();
      if (fresh && fresh !== cachedUserSecret) {
        await idbSet("prefs", { key: PREFS_KEY_USER_SECRET, value: fresh });
      }
    })();
    return cachedUserSecret;
  }

  // 2) No cached server secret yet — try to fetch one.
  const serverSecret = await fetchServerSecret();
  if (serverSecret) {
    await idbSet("prefs", { key: PREFS_KEY_USER_SECRET, value: serverSecret });
    return serverSecret;
  }

  // 3) Fall back to a local random secret (offline / unauth / unconfigured).
  let local = await readPref(PREFS_KEY_DEVICE_SECRET);
  if (!local) {
    const rnd = crypto.getRandomValues(new Uint8Array(32));
    local = toBase64(rnd);
    await idbSet("prefs", { key: PREFS_KEY_DEVICE_SECRET, value: local });
  }
  return local;
}

/**
 * Get (deriving + caching) the device AES-GCM key. Prefers the server-issued
 * per-user secret, falling back to a device-local random secret. The derived
 * key is cached in-memory for the session. Returns null when WebCrypto is
 * unavailable. Never throws.
 */
export async function getOrCreateDeviceKey(): Promise<CryptoKey | null> {
  const s = subtle();
  if (!s) return null;
  if (cachedKey) return cachedKey;
  try {
    const secret = await resolveSecret();
    if (!secret) return null;
    cachedKey = await deriveKey(secret);
    return cachedKey;
  } catch {
    return null;
  }
}

/**
 * Warm the device key proactively on app launch — fetches the server secret
 * once (when online + authed) so subsequent encryption is keyed to the user.
 * Idempotent + never throws. Safe to call from MobileProvider.
 */
export async function warmDeviceKey(): Promise<CryptoKey | null> {
  if (warmPromise) return warmPromise;
  warmPromise = getOrCreateDeviceKey().finally(() => {
    warmPromise = null;
  });
  return warmPromise;
}

/** Forget the device secret + cached key (call on logout). */
export async function clearDeviceKey(): Promise<void> {
  cachedKey = null;
  warmPromise = null;
  await idbSet("prefs", { key: PREFS_KEY_USER_SECRET, value: undefined });
  await idbSet("prefs", { key: PREFS_KEY_DEVICE_SECRET, value: undefined });
}
