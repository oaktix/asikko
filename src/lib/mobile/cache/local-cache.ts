/**
 * LocalCacheManager — stale-while-revalidate over IndexedDB.
 *
 * Each stored record is wrapped with a metadata envelope carrying
 * `lastSynced` + `ttlMs` so the read path can decide whether the cached copy
 * is fresh, stale-but-usable, or expired. The wrapper preserves the record's
 * own `id`/`key` field as the store key.
 *
 * SSR-safe via the underlying `db.ts` helpers (which no-op on the server).
 */
import {
  idbGet,
  idbSet,
  idbGetAll,
  idbDelete,
  type StoreName,
} from "@/lib/mobile/storage/db";
import {
  getOrCreateDeviceKey,
  encryptJSON,
  decryptJSON,
  type EncryptedPayload,
} from "@/lib/mobile/security/crypto";

/** Default TTL: 1 hour. Tickets/QR are read offline regardless of TTL. */
export const DEFAULT_TTL_MS = 60 * 60 * 1000;

/**
 * Stores holding sensitive user data (attendee/ticket/holder info, order +
 * payment-plan details, engagement). Records in these stores are encrypted at
 * rest with the device key before write-back (security non-negotiable #5).
 * Only the store key + `__meta` housekeeping fields stay plaintext.
 */
const SENSITIVE_STORES: ReadonlySet<StoreName> = new Set<StoreName>([
  "tickets",
  "orders",
  "flexpay",
  "pulse",
]);

interface CacheMeta {
  /** Epoch ms of last successful network sync. */
  lastSynced: number;
  /** Time-to-live in ms; `0` = never goes stale. */
  ttlMs: number;
}

type Cached<T> = T & { __meta?: CacheMeta };

/**
 * On-disk envelope for an encrypted sensitive record. Carries only the store
 * key (IDB keyPath, must stay plaintext), the encrypted blob, and plaintext
 * `__meta` so the read path can decide freshness without decrypting.
 */
interface EncryptedEnvelope {
  /** Marker so the read path can detect encrypted-at-rest records. */
  __enc: 1;
  /** The store keyPath value (id / key / eventId) — kept plaintext. */
  __key: string;
  /** AES-GCM ciphertext of the full record (incl. its key field). */
  __ct: EncryptedPayload;
  __meta?: CacheMeta;
}

function isEncryptedEnvelope(v: unknown): v is EncryptedEnvelope {
  return !!v && typeof v === "object" && (v as { __enc?: number }).__enc === 1;
}

/** Resolve the keyPath field name for a store (defaults to "id"). */
function keyField(store: StoreName): string {
  return store === "prefs"
    ? "key"
    : store === "scan_datasets"
      ? "eventId"
      : "id";
}

export interface ReadThroughResult<T> {
  data: T | null;
  /** True when the returned data came from the local cache. */
  fromCache: boolean;
  /** True when the cached data is older than its TTL. */
  stale: boolean;
}

function isExpired(meta: CacheMeta | undefined): boolean {
  if (!meta) return true;
  if (!meta.ttlMs) return false; // ttl 0 → never stale
  return Date.now() - meta.lastSynced > meta.ttlMs;
}

export class LocalCacheManager {
  /**
   * Decode a stored record into the domain record (meta stripped). Decrypts
   * encrypted-at-rest envelopes when a device key is available. Returns
   * undefined when the record is missing or cannot be decrypted (e.g. key was
   * cleared on logout — fail closed rather than serve stale ciphertext).
   */
  private async decode<T extends Record<string, unknown>>(
    rec: unknown
  ): Promise<{ data: T; meta?: CacheMeta } | undefined> {
    if (rec == null) return undefined;

    if (isEncryptedEnvelope(rec)) {
      const key = await getOrCreateDeviceKey();
      if (!key) return undefined; // no key → cannot read ciphertext
      const plain = await decryptJSON<T>(key, rec.__ct);
      if (plain == null) return undefined; // wrong key / corrupt → fail closed
      return { data: plain, meta: rec.__meta };
    }

    // Plaintext (legacy / non-sensitive store / no-key fallback).
    const { __meta, ...rest } = rec as Cached<T>;
    return { data: rest as unknown as T, meta: __meta };
  }

  /** Read a single cached record (or undefined). Strips/decrypts as needed. */
  async getCached<T extends Record<string, unknown>>(
    store: StoreName,
    key: string
  ): Promise<T | undefined> {
    const rec = await idbGet<unknown>(store, key);
    const decoded = await this.decode<T>(rec);
    return decoded?.data;
  }

  /** Read all cached records in a store (decrypted, meta stripped). */
  async getAllCached<T extends Record<string, unknown>>(
    store: StoreName
  ): Promise<T[]> {
    const recs = await idbGetAll<unknown>(store);
    const out: T[] = [];
    for (const r of recs) {
      const decoded = await this.decode<T>(r);
      if (decoded) out.push(decoded.data);
    }
    return out;
  }

  /**
   * Write-back a freshly-fetched record, stamping sync metadata. For sensitive
   * stores the record value is encrypted at rest with the device key; only the
   * store key + `__meta` stay plaintext. If no key is available (offline before
   * first key derivation) it gracefully falls back to a plaintext write so the
   * offline-read foundation never breaks — the next online write re-encrypts.
   */
  async writeBack<T extends Record<string, unknown>>(
    store: StoreName,
    record: T,
    opts: { ttlMs?: number } = {}
  ): Promise<void> {
    const meta: CacheMeta = {
      lastSynced: Date.now(),
      ttlMs: opts.ttlMs ?? DEFAULT_TTL_MS,
    };

    if (SENSITIVE_STORES.has(store)) {
      const key = await getOrCreateDeviceKey();
      if (key) {
        const ct = await encryptJSON(key, record);
        if (ct) {
          const kf = keyField(store);
          const keyVal = record[kf];
          const envelope: EncryptedEnvelope = {
            __enc: 1,
            __key: String(keyVal),
            __ct: ct,
            __meta: meta,
          };
          // Mirror the keyPath field onto the envelope so IDB can index it.
          const row = envelope as unknown as Record<string, unknown>;
          row[kf] = keyVal;
          await idbSet(store, row);
          return;
        }
      }
      // Fall through to plaintext only when crypto is unavailable.
    }

    const stamped: Cached<T> = { ...record, __meta: meta };
    await idbSet(store, stamped as Record<string, unknown>);
  }

  /** Write-back many records in one pass. */
  async writeBackMany<T extends Record<string, unknown>>(
    store: StoreName,
    records: T[],
    opts: { ttlMs?: number } = {}
  ): Promise<void> {
    await Promise.all(records.map((r) => this.writeBack(store, r, opts)));
  }

  async remove(store: StoreName, key: string): Promise<void> {
    await idbDelete(store, key);
  }

  /**
   * Stale-while-revalidate read. Returns the cached value immediately (if any),
   * then fires `fetcher` in the background to revalidate + write-back. If there
   * is no cached value, it awaits the fetch. Network failures fall back to the
   * (possibly stale) cache, never throwing to the caller.
   *
   * The returned promise resolves once a value is available to render — cached
   * if present, otherwise the freshly fetched value.
   */
  async readThrough<T extends Record<string, unknown>>(
    store: StoreName,
    key: string,
    fetcher: () => Promise<T>,
    opts: { ttlMs?: number; onFresh?: (data: T) => void } = {}
  ): Promise<ReadThroughResult<T>> {
    const rec = await idbGet<unknown>(store, key);
    const ttlMs = opts.ttlMs ?? DEFAULT_TTL_MS;

    const decoded = await this.decode<T>(rec);
    if (decoded) {
      const stale = isExpired(decoded.meta);
      const data = decoded.data;

      // Always revalidate in the background (true stale-while-revalidate),
      // swallowing errors so we keep serving cache when offline. The `stale`
      // flag only drives the offline badge — it must NOT gate the refresh, or a
      // record cached with ttlMs:0 (e.g. the tickets list) would freeze forever
      // and never pick up server-side changes such as a newly issued FlexPay
      // ticket. `onFresh` lets the caller update its view when newer data lands.
      void this.revalidate(store, key, fetcher, { ttlMs, onFresh: opts.onFresh });
      return { data, fromCache: true, stale };
    }

    // Cache miss — must await the network.
    try {
      const fresh = await fetcher();
      await this.writeBack(store, fresh, { ttlMs });
      return { data: fresh, fromCache: false, stale: false };
    } catch {
      return { data: null, fromCache: false, stale: false };
    }
  }

  /** Background revalidation: fetch, write-back, swallow errors. */
  private async revalidate<T extends Record<string, unknown>>(
    store: StoreName,
    key: string,
    fetcher: () => Promise<T>,
    opts: { ttlMs?: number; onFresh?: (data: T) => void }
  ): Promise<void> {
    try {
      const fresh = await fetcher();
      await this.writeBack(store, fresh, { ttlMs: opts.ttlMs });
      opts.onFresh?.(fresh);
    } catch {
      /* offline / transient — keep the cached copy */
    }
    void key;
  }
}

/** Shared singleton. */
export const localCache = new LocalCacheManager();
