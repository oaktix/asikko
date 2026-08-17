/**
 * IndexedDB wrapper for the Asikko PWA (`idb`).
 *
 * SSR-safe: every entry point guards `typeof indexedDB`/`typeof window` and
 * returns a no-op (null / [] / void) on the server or in browsers without
 * IndexedDB so that importing this module never throws during SSR.
 *
 * Object stores (DB "asikko-pwa", v1):
 *   tickets, events, orders, flexpay, pulse  — keyPath "id"
 *   scan_datasets                            — keyPath "eventId"
 *   sync_queue                               — keyPath "id" (uuid)
 *   conflicts                                — keyPath "id"
 *   prefs                                    — keyPath "key"
 */
import type { DBSchema, IDBPDatabase } from "idb";

export const DB_NAME = "asikko-pwa";
export const DB_VERSION = 1;

export type StoreName =
  | "tickets"
  | "events"
  | "orders"
  | "flexpay"
  | "pulse"
  | "prefs"
  | "scan_datasets"
  | "sync_queue"
  | "conflicts";

/**
 * Generic cached-record envelope. Domain records (tickets/events/…) are stored
 * as `Record<string, unknown>` so this layer stays product-agnostic; callers
 * supply concrete types at the call site via the generic helpers below.
 */
export interface AsikkoDBSchema extends DBSchema {
  tickets: { key: string; value: Record<string, unknown> };
  events: { key: string; value: Record<string, unknown> };
  orders: { key: string; value: Record<string, unknown> };
  flexpay: { key: string; value: Record<string, unknown> };
  pulse: { key: string; value: Record<string, unknown> };
  prefs: { key: string; value: { key: string; value: unknown } };
  scan_datasets: { key: string; value: Record<string, unknown> };
  sync_queue: { key: string; value: Record<string, unknown> };
  conflicts: { key: string; value: Record<string, unknown> };
}

function hasIndexedDB(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

let dbPromise: Promise<IDBPDatabase<AsikkoDBSchema>> | null = null;

/**
 * Open (or reuse) the IndexedDB connection. Returns `null` when IndexedDB is
 * unavailable (server, private-mode failures). The `idb` package is imported
 * dynamically so this module is safe to import from server components.
 */
export async function getDB(): Promise<IDBPDatabase<AsikkoDBSchema> | null> {
  if (!hasIndexedDB()) return null;
  if (!dbPromise) {
    dbPromise = import("idb")
      .then(({ openDB }) =>
        openDB<AsikkoDBSchema>(DB_NAME, DB_VERSION, {
          upgrade(db, oldVersion) {
            // Versioned, additive upgrade. Each `if` block guards a version
            // bump so future migrations append rather than recreate.
            if (oldVersion < 1) {
              if (!db.objectStoreNames.contains("tickets"))
                db.createObjectStore("tickets", { keyPath: "id" });
              if (!db.objectStoreNames.contains("events"))
                db.createObjectStore("events", { keyPath: "id" });
              if (!db.objectStoreNames.contains("orders"))
                db.createObjectStore("orders", { keyPath: "id" });
              if (!db.objectStoreNames.contains("flexpay"))
                db.createObjectStore("flexpay", { keyPath: "id" });
              if (!db.objectStoreNames.contains("pulse"))
                db.createObjectStore("pulse", { keyPath: "id" });
              if (!db.objectStoreNames.contains("prefs"))
                db.createObjectStore("prefs", { keyPath: "key" });
              if (!db.objectStoreNames.contains("scan_datasets"))
                db.createObjectStore("scan_datasets", { keyPath: "eventId" });
              if (!db.objectStoreNames.contains("sync_queue"))
                db.createObjectStore("sync_queue", { keyPath: "id" });
              if (!db.objectStoreNames.contains("conflicts"))
                db.createObjectStore("conflicts", { keyPath: "id" });
            }
          },
        })
      )
      .catch((err) => {
        // Reset so a later call can retry (e.g. transient private-mode error).
        dbPromise = null;
        throw err;
      });
  }
  try {
    return await dbPromise;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Typed helpers — all SSR-safe (no-op when DB unavailable).           */
/* ------------------------------------------------------------------ */

export async function idbGet<T = unknown>(
  store: StoreName,
  key: string
): Promise<T | undefined> {
  const db = await getDB();
  if (!db) return undefined;
  // Cast: store values are loosely typed envelopes; callers know the shape.
  return (await db.get(store, key)) as T | undefined;
}

export async function idbGetAll<T = unknown>(store: StoreName): Promise<T[]> {
  const db = await getDB();
  if (!db) return [];
  return (await db.getAll(store)) as T[];
}

export async function idbSet<T extends Record<string, unknown>>(
  store: StoreName,
  value: T
): Promise<void> {
  const db = await getDB();
  if (!db) return;
  // `put` uses the store's keyPath, so the value must carry the key field.
  await db.put(store, value as never);
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  const db = await getDB();
  if (!db) return;
  await db.delete(store, key);
}

export async function idbClear(store: StoreName): Promise<void> {
  const db = await getDB();
  if (!db) return;
  await db.clear(store);
}

/**
 * Drop ALL locally cached data. Used on logout / dataset expiry so no stale
 * attendee/ticket data lingers (security non-negotiable #5).
 */
export async function idbClearAll(): Promise<void> {
  const db = await getDB();
  if (!db) return;
  const stores: StoreName[] = [
    "tickets",
    "events",
    "orders",
    "flexpay",
    "pulse",
    "prefs",
    "scan_datasets",
    "sync_queue",
    "conflicts",
  ];
  await Promise.all(stores.map((s) => db.clear(s)));
}
