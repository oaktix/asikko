/**
 * Queue drainer for offline check-ins (`type: "check_in"` sync items).
 *
 * Groups pending check-ins by event, POSTs them to `/api/scan/sync`, and
 * reconciles per-item results:
 *   - applied / already  → markDone (server recorded the check-in)
 *   - duplicate          → markDone + recordConflict locally (surfaced in the
 *                          conflict-review UI; never silently dropped, #4)
 *   - invalid            → markError (kept retryable / visible)
 *   - network / 5xx      → markError (retried next drain cycle)
 *
 * Safe to call from MobileProvider's auto-drain AND from the scanner client —
 * the server is idempotent and the queue guards against double-processing.
 */
import {
  pending,
  markSyncing,
  markDone,
  markError,
  type SyncItem,
} from "@/lib/mobile/sync/queue";
import { recordConflict } from "@/lib/mobile/sync/conflicts";

export interface CheckInPayload {
  eventId: string;
  ticketId: string;
  unique_code?: string;
  scannedAt: string;
  deviceId: string;
}

interface ItemResult {
  idempotencyKey: string;
  status: "applied" | "duplicate" | "already" | "invalid";
}

function isCheckIn(item: SyncItem): item is SyncItem<CheckInPayload> {
  return item.type === "check_in";
}

/**
 * Drain all pending `check_in` items. Returns the number of items resolved
 * (applied/already/duplicate/invalid). Network failures leave items retryable.
 */
export async function drainCheckIns(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;

  const items = (await pending()).filter(isCheckIn);
  if (items.length === 0) return 0;

  // Group by event so each POST targets one event's authorization context.
  const byEvent = new Map<string, SyncItem<CheckInPayload>[]>();
  for (const it of items) {
    const eventId = it.payload.eventId;
    if (!eventId) {
      await markError(it.id, "Missing eventId on check-in item");
      continue;
    }
    const arr = byEvent.get(eventId) ?? [];
    arr.push(it);
    byEvent.set(eventId, arr);
  }

  let resolved = 0;

  for (const [eventId, group] of byEvent) {
    await Promise.all(group.map((it) => markSyncing(it.id)));

    const checkIns = group.map((it) => ({
      ticketId: it.payload.ticketId,
      unique_code: it.payload.unique_code,
      scannedAt: it.payload.scannedAt,
      deviceId: it.payload.deviceId,
      idempotencyKey: it.idempotencyKey,
    }));

    let results: ItemResult[] | null = null;
    try {
      const res = await fetch("/api/scan/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, checkIns }),
      });
      if (!res.ok) {
        // 401/403/5xx — keep retryable (auth may be transient, server may recover).
        const msg = `sync failed (${res.status})`;
        await Promise.all(group.map((it) => markError(it.id, msg)));
        continue;
      }
      const data = (await res.json()) as { results?: ItemResult[] };
      results = data.results ?? [];
    } catch (err) {
      // Network error — leave items retryable for the next drain cycle.
      const msg = (err as Error)?.message || "network error";
      await Promise.all(group.map((it) => markError(it.id, msg)));
      continue;
    }

    const byKey = new Map(results.map((r) => [r.idempotencyKey, r.status]));

    for (const it of group) {
      const status = byKey.get(it.idempotencyKey);
      if (status === "applied" || status === "already") {
        await markDone(it.id);
        resolved++;
      } else if (status === "duplicate") {
        await recordConflict({
          type: "check_in",
          ticketId: it.payload.ticketId,
          eventId: it.payload.eventId,
          deviceId: it.payload.deviceId,
          reason: "Ticket already checked in by another device",
          local: {
            scannedAt: it.payload.scannedAt,
            unique_code: it.payload.unique_code,
          },
          syncedToServer: true,
        });
        await markDone(it.id);
        resolved++;
      } else if (status === "invalid") {
        await markError(it.id, "Ticket invalid (cancelled/refunded/not found)");
        resolved++;
      } else {
        // No result returned for this key — keep retryable.
        await markError(it.id, "No result returned from sync");
      }
    }
  }

  return resolved;
}
