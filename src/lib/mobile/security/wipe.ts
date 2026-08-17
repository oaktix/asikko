/**
 * clearAllLocalData — wipe every local trace of the user's session (Phase 5 /
 * security non-negotiable #5). Called from the sign-out flow before the server
 * route clears the auth cookies.
 *
 * Clears:
 *   - ALL IndexedDB stores (tickets / orders / flexpay / pulse / events /
 *     scan_datasets / sync_queue / conflicts / prefs) via `idbClearAll()`.
 *   - The device crypto key + its secrets via `clearDeviceKey()`.
 *   - PWA-related localStorage keys (engagement / install dismissal / scan
 *     history). The stable install `deviceId` (if any) is preserved so push
 *     re-subscription works after re-login — it carries no user data.
 *
 * Fully defensive: never throws, no-ops on the server / when storage is
 * unavailable. Best-effort so a hanging/failed clear never blocks sign-out.
 */
import { idbClearAll } from "@/lib/mobile/storage/db";
import { clearDeviceKey } from "@/lib/mobile/security/crypto";

/** localStorage key prefixes/keys to clear on logout (non-exhaustive, safe). */
const LOCAL_STORAGE_PREFIXES = [
  "asikko-engagement",
  "asikko-install",
  "asikko-scan",
  "asikko-pulse",
  "asikko-pwa",
];

function clearLocalStorageKeys(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (LOCAL_STORAGE_PREFIXES.some((p) => key.startsWith(p))) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage disabled / quota — ignore */
  }
}

/** Wipe all local PWA data. Resolves quickly; never throws. */
export async function clearAllLocalData(): Promise<void> {
  try {
    await Promise.allSettled([
      idbClearAll(),
      clearDeviceKey(),
    ]);
  } catch {
    /* never block sign-out */
  }
  clearLocalStorageKeys();
}

export default clearAllLocalData;
