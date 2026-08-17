/**
 * Conflict recording (local store).
 *
 * When a sync detects server-vs-local divergence (e.g. a ticket checked in by
 * two devices), the conflict is recorded here and surfaced to the UI. Conflicts
 * are NEVER silently discarded (non-negotiable #4).
 *
 * Server audit wiring (POST to a scan-audit endpoint) is Phase 4 — this module
 * only persists locally for now.
 *
 * SSR-safe via the underlying `db.ts` helpers.
 */
import { idbGetAll, idbSet, idbDelete } from "@/lib/mobile/storage/db";

export interface Conflict {
  /** uuid */
  id: string;
  /** Domain of the conflict, e.g. "check_in". */
  type: string;
  /** Related entity ids for grouping in the review UI. */
  ticketId?: string;
  eventId?: string;
  deviceId?: string;
  /** Human-readable reason. */
  reason: string;
  /** Arbitrary local + server snapshots for the audit trail. */
  local?: unknown;
  server?: unknown;
  detectedAt: number;
  /** TODO(Phase 4): set true once pushed to the server scan-audit endpoint. */
  syncedToServer: boolean;
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function recordConflict(
  input: Omit<Conflict, "id" | "detectedAt" | "syncedToServer"> &
    Partial<Pick<Conflict, "id" | "detectedAt" | "syncedToServer">>
): Promise<Conflict> {
  const conflict: Conflict = {
    id: input.id ?? uuid(),
    type: input.type,
    ticketId: input.ticketId,
    eventId: input.eventId,
    deviceId: input.deviceId,
    reason: input.reason,
    local: input.local,
    server: input.server,
    detectedAt: input.detectedAt ?? Date.now(),
    syncedToServer: input.syncedToServer ?? false,
  };
  await idbSet("conflicts", conflict as unknown as Record<string, unknown>);
  return conflict;
}

export async function listConflicts(): Promise<Conflict[]> {
  const items = await idbGetAll<Conflict>("conflicts");
  return items.sort((a, b) => b.detectedAt - a.detectedAt);
}

export async function removeConflict(id: string): Promise<void> {
  await idbDelete("conflicts", id);
}
