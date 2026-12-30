/**
 * Client-side dataset download + encrypted-at-rest persistence (Phase 4).
 *
 * `downloadDataset` fetches `GET /api/scan/dataset/[eventId]`, encrypts the
 * dataset with the per-device AES-GCM key (security/crypto.ts) and stores ONLY
 * the ciphertext in IndexedDB `scan_datasets` (plus plaintext meta for the
 * manager UI). `loadDataset` decrypts on read into a `ScanDataset` for the
 * pure offline validator (scan/validate.ts).
 *
 * No attendee/ticket validation data is ever persisted unencrypted (#5).
 */
import {
  getOrCreateDeviceKey,
  encryptJSON,
  decryptJSON,
} from "@/lib/mobile/security/crypto";
import {
  getDataset,
  saveDataset,
  type ScanDatasetMeta,
} from "@/lib/mobile/scan/download-manager";
import type {
  ScanDataset,
  ScanDatasetTicket,
} from "@/lib/mobile/scan/validate";

/** Shape returned by GET /api/scan/dataset/[eventId]. */
interface DatasetResponse {
  version: number;
  generated_at: string;
  event: {
    id: string;
    title: string;
    starts_at: string | null;
    ends_at: string | null;
    expires_at?: string | null;
  };
  tickets: Array<{
    ticket_id: string;
    unique_code: string;
    ticket_ref: string | null;
    ticket_type: string | null;
    holder_name: string | null;
    status: string;
    registration_status: string | null;
    departure_id?: string | null;
    departs_at?: string | null;
    departure_status?: string | null;
  }>;
}

function toScanDataset(resp: DatasetResponse): ScanDataset {
  const tickets: ScanDatasetTicket[] = resp.tickets.map((t) => ({
    ticket_id: t.ticket_id,
    unique_code: t.unique_code,
    ticket_ref: t.ticket_ref,
    ticket_type: t.ticket_type,
    holder_name: t.holder_name,
    status: (t.status as ScanDatasetTicket["status"]) ?? "active",
    departure_id: t.departure_id ?? null,
    departs_at: t.departs_at ?? null,
    departure_status: (t.departure_status as ScanDatasetTicket["departure_status"]) ?? null,
  }));
  return {
    event_id: resp.event.id,
    version: resp.version,
    generated_at: resp.generated_at,
    window_start: resp.event.starts_at,
    window_end: resp.event.ends_at,
    expires_at: resp.event.expires_at ?? resp.event.ends_at ?? null,
    tickets,
  };
}

/**
 * Fetch + encrypt + persist the dataset for an event. Returns the stored meta.
 * Throws on network/auth failure (caller surfaces a toast).
 */
export async function downloadDataset(
  eventId: string
): Promise<ScanDatasetMeta> {
  const res = await fetch(`/api/scan/dataset/${eventId}`, {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }

  const resp = (await res.json()) as DatasetResponse;
  const dataset = toScanDataset(resp);

  const key = await getOrCreateDeviceKey();
  if (!key) throw new Error("Secure storage unavailable on this device");
  const encrypted = await encryptJSON(key, dataset);
  if (!encrypted) throw new Error("Failed to encrypt dataset");

  const sizeBytes = encrypted.ct.length + encrypted.iv.length;
  const meta: Omit<ScanDatasetMeta, "downloadedAt"> = {
    eventId: resp.event.id,
    eventName: resp.event.title,
    ticketCount: dataset.tickets.length,
    version: dataset.version,
    generatedAt: dataset.generated_at,
    lastSyncedAt: Date.now(),
    sizeBytes,
    // Route data stays until its last boarding window has closed, not just the last departure.
    expiresAt: resp.event.expires_at ?? resp.event.ends_at,
  };

  await saveDataset(meta, encrypted);
  return { ...meta, downloadedAt: Date.now() };
}

/**
 * Load + decrypt the stored dataset for an event. Returns null when absent or
 * when decryption fails (e.g. device key rotated).
 */
export async function loadDataset(
  eventId: string
): Promise<ScanDataset | null> {
  const stored = await getDataset(eventId);
  if (!stored) return null;
  const key = await getOrCreateDeviceKey();
  if (!key) return null;
  return decryptJSON<ScanDataset>(key, stored.encrypted);
}

/**
 * Persist an updated dataset (e.g. after a local check-in marks a ticket used),
 * re-using the existing plaintext meta. Re-encrypts the whole blob.
 */
export async function persistDataset(
  dataset: ScanDataset
): Promise<void> {
  const stored = await getDataset(dataset.event_id);
  const key = await getOrCreateDeviceKey();
  if (!key) return;
  const encrypted = await encryptJSON(key, dataset);
  if (!encrypted) return;

  const checkedIn = dataset.tickets.filter(
    (t) => t.status === "used" || t.checked_in
  ).length;

  await saveDataset(
    {
      eventId: dataset.event_id,
      eventName: stored?.eventName ?? "",
      ticketCount: dataset.tickets.length,
      version: dataset.version,
      generatedAt: dataset.generated_at,
      downloadedAt: stored?.downloadedAt,
      lastSyncedAt: stored?.lastSyncedAt ?? null,
      sizeBytes: encrypted.ct.length + encrypted.iv.length,
      expiresAt: dataset.expires_at ?? dataset.window_end ?? stored?.expiresAt ?? null,
    },
    encrypted
  );
  void checkedIn;
}
