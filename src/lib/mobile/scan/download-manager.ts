/**
 * Encrypted scan-dataset download manager (local store operations).
 *
 * Operates on the IndexedDB `scan_datasets` store. Each record holds dataset
 * metadata in plaintext (for the downloaded-events manager UI) plus the
 * encrypted dataset blob (AES-GCM, see security/crypto.ts) — the attendee/
 * ticket validation data is NEVER stored in plaintext (non-negotiable #5).
 *
 * Endpoint wiring (`GET /api/scan/dataset/[eventId]`) + decryption-on-read are
 * Phase 4. This module provides the storage stubs the UI + sync layer build on.
 *
 * SSR-safe via the underlying `db.ts` helpers.
 */
import { idbGet, idbGetAll, idbSet, idbDelete } from "@/lib/mobile/storage/db";
import type { EncryptedPayload } from "@/lib/mobile/security/crypto";

/** Plaintext metadata surfaced in the downloaded-events manager. */
export interface ScanDatasetMeta {
  /** keyPath for the store. */
  eventId: string;
  eventName: string;
  ticketCount: number;
  version: number;
  generatedAt: string;
  downloadedAt: number;
  lastSyncedAt: number | null;
  /** Approx ciphertext size in bytes (for storage display). */
  sizeBytes: number;
  /** Event end — used to auto-expire/purge the dataset. */
  expiresAt: string | null;
}

/** Stored record: plaintext meta + encrypted dataset blob. */
export interface StoredScanDataset extends ScanDatasetMeta {
  encrypted: EncryptedPayload;
}

export async function listDatasets(): Promise<ScanDatasetMeta[]> {
  const recs = await idbGetAll<StoredScanDataset>("scan_datasets");
  // Strip the ciphertext from the listing.
  return recs
    .map(({ encrypted, ...meta }) => {
      void encrypted;
      return meta;
    })
    .sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export async function getDataset(
  eventId: string
): Promise<StoredScanDataset | undefined> {
  return idbGet<StoredScanDataset>("scan_datasets", eventId);
}

export async function saveDataset(
  meta: Omit<ScanDatasetMeta, "downloadedAt"> & { downloadedAt?: number },
  encrypted: EncryptedPayload
): Promise<void> {
  const record: StoredScanDataset = {
    ...meta,
    downloadedAt: meta.downloadedAt ?? Date.now(),
    encrypted,
  };
  await idbSet("scan_datasets", record as unknown as Record<string, unknown>);
}

export async function deleteDataset(eventId: string): Promise<void> {
  await idbDelete("scan_datasets", eventId);
}

/**
 * Purge datasets whose event has ended (expiresAt < now). Returns the list of
 * purged eventIds. TODO(Phase 4): call from a periodic task / on app launch.
 */
export async function purgeExpiredDatasets(): Promise<string[]> {
  const now = Date.now();
  const recs = await idbGetAll<StoredScanDataset>("scan_datasets");
  const expired = recs.filter(
    (r) => r.expiresAt != null && new Date(r.expiresAt).getTime() < now
  );
  await Promise.all(expired.map((r) => deleteDataset(r.eventId)));
  return expired.map((r) => r.eventId);
}
