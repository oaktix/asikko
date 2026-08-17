/**
 * Generic SyncQueue dispatcher (Phase 5).
 *
 * A registry mapping a queue `item.type` to an async handler that resolves
 * each pending mutation. `drainQueue()` walks the durable queue, dispatches by
 * type, and reconciles per the handler outcome:
 *
 *   done     → markDone (server applied / idempotent re-apply)
 *   conflict → recordConflict locally + markDone (surfaced, never dropped, #4)
 *   retry    → markError with the message (kept retryable for the next cycle)
 *   invalid  → remove (permanently un-appliable: e.g. ticket no longer exists)
 *
 * The whole drain is idempotent: the server mutations dedupe on a token /
 * pending-status guard / idempotency key, and the queue guards against double
 * processing. Safe to call from MobileProvider's auto-drain, the scanner, the
 * Background Sync API, and the Sync Status sheet's "Sync now" button.
 *
 * SSR-safe: returns early off the client. Never throws (handlers are wrapped).
 */
import {
  pending,
  markSyncing,
  markDone,
  markError,
  remove,
  purgeDone,
  type SyncItem,
} from "@/lib/mobile/sync/queue";
import { recordConflict, type Conflict } from "@/lib/mobile/sync/conflicts";
import { networkStatus } from "@/lib/mobile/network-status";
import { drainCheckIns } from "@/lib/mobile/scan/sync-checkins";

/** Outcome of handling a single queue item. */
export type HandlerOutcome =
  | { status: "done" }
  | {
      status: "conflict";
      /** Local conflict record to persist (surfaced in the review UI). */
      conflict: Omit<Conflict, "id" | "detectedAt" | "syncedToServer"> &
        Partial<Pick<Conflict, "syncedToServer">>;
    }
  | { status: "retry"; error?: string }
  | { status: "invalid"; error?: string };

export type SyncHandler<P = unknown> = (
  payload: P,
  item: SyncItem<P>
) => Promise<HandlerOutcome>;

/**
 * Handlers that resolve an entire `type` group in one pass (e.g. check-ins are
 * batched per event server-side). When a batch handler is registered, the
 * generic loop delegates the whole group to it and skips per-item dispatch.
 */
export type BatchHandler = () => Promise<void>;

const handlers = new Map<string, SyncHandler>();
const batchHandlers = new Map<string, BatchHandler>();

/** Register a per-item handler for a queue `type`. Overwrites any existing. */
export function registerHandler<P = unknown>(
  type: string,
  handler: SyncHandler<P>
): void {
  handlers.set(type, handler as SyncHandler);
}

/** Register a batch handler that fully drains all items of a `type` itself. */
export function registerBatchHandler(type: string, handler: BatchHandler): void {
  batchHandlers.set(type, handler);
}

/* ------------------------------------------------------------------ */
/* Built-in handlers.                                                  */
/* ------------------------------------------------------------------ */

interface TicketTransferPayload {
  /** Which transfer mutation to perform. */
  action: "initiate" | "accept" | "cancel" | "decline";
  /** The transfer token (idempotency + pending-status guard server-side). */
  token: string;
}

interface NotificationAckPayload {
  /** The notification row id to mark read. */
  notificationId: string;
}

/**
 * Ticket transfer mutations. The transfer endpoints are idempotent: an
 * already-resolved transfer (accepted/cancelled/declined) returns ok, and the
 * pending-status guard prevents double application. A 409 (already in another
 * state) is treated as done — the queued action is moot. A 404 is invalid
 * (transfer no longer exists). 5xx / network keeps it retryable.
 */
const ticketTransferHandler: SyncHandler<TicketTransferPayload> = async (
  payload
) => {
  if (!payload?.action || !payload?.token) {
    return { status: "invalid", error: "Malformed ticket_transfer payload" };
  }
  try {
    const res = await fetch(`/api/tickets/transfer/${payload.action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: payload.token }),
    });
    if (res.ok) return { status: "done" };
    if (res.status === 409) {
      // Already resolved in a different state — the queued action is obsolete.
      return { status: "done" };
    }
    if (res.status === 404 || res.status === 400) {
      return { status: "invalid", error: `transfer ${res.status}` };
    }
    // 401/403/5xx — auth may be transient or server may recover.
    return { status: "retry", error: `transfer failed (${res.status})` };
  } catch (err) {
    return { status: "retry", error: (err as Error)?.message || "network error" };
  }
};

/**
 * Notification acknowledgement (mark read). POSTs to the read endpoint, which
 * updates `notifications.read_at` under the owner's RLS (idempotent — already
 * read is a no-op).
 */
const notificationAckHandler: SyncHandler<NotificationAckPayload> = async (
  payload
) => {
  if (!payload?.notificationId) {
    return { status: "invalid", error: "Missing notificationId" };
  }
  try {
    const res = await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: payload.notificationId }),
    });
    if (res.ok) return { status: "done" };
    if (res.status === 404) return { status: "invalid", error: "notification 404" };
    return { status: "retry", error: `ack failed (${res.status})` };
  } catch (err) {
    return { status: "retry", error: (err as Error)?.message || "network error" };
  }
};

/**
 * Data refresh — a no-op "revalidation trigger". The presence of the item in
 * the queue is the signal; consumers re-read their caches on the next online
 * cycle. Always resolves done so it never lingers.
 */
const dataRefreshHandler: SyncHandler = async () => ({ status: "done" });

// check_in is a BATCH handler — the existing drainer groups per event and
// records duplicates as conflicts itself. Keep that behaviour exactly.
registerBatchHandler("check_in", async () => {
  await drainCheckIns();
});

registerHandler<TicketTransferPayload>("ticket_transfer", ticketTransferHandler);
registerHandler<NotificationAckPayload>("notification_ack", notificationAckHandler);
registerHandler("data_refresh", dataRefreshHandler);

/* ------------------------------------------------------------------ */
/* Drain.                                                              */
/* ------------------------------------------------------------------ */

let draining = false;

/**
 * Drain the entire sync queue idempotently. Sets the `syncing` network override
 * while in flight, dispatches each pending item by type, then clears the
 * override. Returns the number of items resolved (done/conflict/invalid).
 *
 * Concurrency-guarded: a second call while a drain is in flight is a no-op
 * (returns 0) so overlapping triggers (online event + interval + manual) don't
 * double-process.
 */
export async function drainQueue(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  if (draining) return 0;

  const items = await pending();
  if (items.length === 0) {
    await purgeDone();
    return 0;
  }

  draining = true;
  networkStatus.setSyncing();
  let resolved = 0;

  try {
    // Group by type so batch handlers receive the whole group.
    const byType = new Map<string, SyncItem[]>();
    for (const it of items) {
      const arr = byType.get(it.type) ?? [];
      arr.push(it);
      byType.set(it.type, arr);
    }

    for (const [type, group] of byType) {
      // Batch handler owns the whole group (e.g. check_in).
      const batch = batchHandlers.get(type);
      if (batch) {
        try {
          await batch();
        } catch {
          /* batch handler manages its own item state; swallow to continue */
        }
        // Count resolutions by re-reading: items no longer pending are resolved.
        continue;
      }

      const handler = handlers.get(type);
      if (!handler) {
        // No handler for this type — keep retryable (don't fabricate success).
        for (const it of group) {
          await markError(it.id, `No sync handler for "${type}"`);
        }
        continue;
      }

      for (const it of group) {
        await markSyncing(it.id);
        let outcome: HandlerOutcome;
        try {
          outcome = await handler(it.payload, it);
        } catch (err) {
          outcome = { status: "retry", error: (err as Error)?.message };
        }

        switch (outcome.status) {
          case "done":
            await markDone(it.id);
            resolved++;
            break;
          case "conflict":
            await recordConflict({ ...outcome.conflict });
            await markDone(it.id);
            resolved++;
            break;
          case "invalid":
            // Permanently un-appliable — drop it (it's already logged as
            // resolved server-side or can never apply).
            await remove(it.id);
            resolved++;
            break;
          case "retry":
          default:
            await markError(it.id, outcome.error);
            break;
        }
      }
    }

    // Housekeeping: clear out the items we marked done this pass.
    await purgeDone();
  } finally {
    draining = false;
    networkStatus.clearOverride();
  }

  return resolved;
}
