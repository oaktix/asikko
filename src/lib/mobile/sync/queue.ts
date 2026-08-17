/**
 * Durable offline-mutation queue over IndexedDB `sync_queue`.
 *
 * Offline actions (check-ins, transfers, acks, …) are appended here and drained
 * idempotently on reconnect. Nothing is ever silently discarded
 * (non-negotiable #3).
 *
 * SSR-safe via the underlying `db.ts` helpers.
 */
import { idbGet, idbGetAll, idbSet, idbDelete } from "@/lib/mobile/storage/db";

export type SyncItemStatus = "pending" | "syncing" | "done" | "error";

export interface SyncItem<P = unknown> {
  /** uuid */
  id: string;
  /** mutation type, e.g. "check_in" | "ticket_transfer" | "notification_ack" */
  type: string;
  payload: P;
  createdAt: number;
  attempts: number;
  status: SyncItemStatus;
  /** Idempotency key the server dedupes on (e.g. `${deviceId}:${ticketId}`). */
  idempotencyKey: string;
  /** Last error message, when status === "error". */
  lastError?: string;
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback (older browsers): timestamp + random.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Enqueue a new mutation. `id`, `createdAt`, `attempts` and `status` are filled
 * in automatically. Returns the stored item.
 */
export async function enqueue<P = unknown>(input: {
  type: string;
  payload: P;
  idempotencyKey: string;
}): Promise<SyncItem<P>> {
  const item: SyncItem<P> = {
    id: uuid(),
    type: input.type,
    payload: input.payload,
    createdAt: Date.now(),
    attempts: 0,
    status: "pending",
    idempotencyKey: input.idempotencyKey,
  };
  await idbSet("sync_queue", item as unknown as Record<string, unknown>);
  return item;
}

/** All queue items (any status), oldest first. */
export async function list(): Promise<SyncItem[]> {
  const items = await idbGetAll<SyncItem>("sync_queue");
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

/** Items awaiting sync (status pending or error), oldest first. */
export async function pending(): Promise<SyncItem[]> {
  return (await list()).filter(
    (i) => i.status === "pending" || i.status === "error"
  );
}

async function patch(
  id: string,
  patchFn: (item: SyncItem) => SyncItem
): Promise<void> {
  const existing = await idbGet<SyncItem>("sync_queue", id);
  if (!existing) return;
  const next = patchFn(existing);
  await idbSet("sync_queue", next as unknown as Record<string, unknown>);
}

export async function markSyncing(id: string): Promise<void> {
  await patch(id, (i) => ({ ...i, status: "syncing", attempts: i.attempts + 1 }));
}

export async function markDone(id: string): Promise<void> {
  await patch(id, (i) => ({ ...i, status: "done" }));
}

export async function markError(id: string, error?: string): Promise<void> {
  await patch(id, (i) => ({ ...i, status: "error", lastError: error }));
}

export async function remove(id: string): Promise<void> {
  await idbDelete("sync_queue", id);
}

/** Remove all `done` items (housekeeping after a successful drain). */
export async function purgeDone(): Promise<void> {
  const items = await list();
  await Promise.all(
    items.filter((i) => i.status === "done").map((i) => remove(i.id))
  );
}
