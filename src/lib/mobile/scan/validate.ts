/**
 * Pure offline ticket validation engine.
 *
 * Deterministic, instant, NO network. Mirrors the server `tickets/verify`
 * contract (src/app/api/tickets/verify/route.ts): the ticket must exist in the
 * dataset, belong to the event, not be cancelled/refunded, not already used
 * (within the local dataset), and have an active status.
 *
 * `attendee` carries ONLY holder-safe fields — never purchaser/payment data
 * (security non-negotiable #5).
 *
 * The dataset shape is intentionally generic/typed so Phase 4 can populate it
 * from `GET /api/scan/dataset/[eventId]` without changing this engine.
 */

export type TicketStatus = "active" | "used" | "refunded" | "cancelled";

/** One ticket entry in a downloaded validation dataset. */
export interface ScanDatasetTicket {
  ticket_id: string;
  /** QR payload `code` (or, in a later phase, a salted hash to compare). */
  unique_code: string;
  ticket_ref: string | null;
  ticket_type: string | null;
  holder_name: string | null;
  status: TicketStatus;
  /** Local check-in flag — set true after an offline scan marks it used. */
  checked_in?: boolean;
}

/** A downloaded, per-event validation dataset. */
export interface ScanDataset {
  event_id: string;
  /** Monotonic dataset version from the server. */
  version: number;
  generated_at: string;
  /** Event check-in window (ISO). Optional in this phase. */
  window_start?: string | null;
  window_end?: string | null;
  tickets: ScanDatasetTicket[];
}

export type ValidationReason =
  | "NOT_FOUND"
  | "WRONG_EVENT"
  | "CANCELLED"
  | "REFUNDED"
  | "ALREADY_SCANNED"
  | "INVALID_STATUS";

export interface ValidatedAttendee {
  name: string;
  ticket_ref: string | null;
  ticket_type: string | null;
}

export interface ValidationResult {
  ok: boolean;
  reason?: ValidationReason;
  attendee?: ValidatedAttendee;
  /** The matched ticket id (for queueing a local check-in). */
  ticketId?: string;
}

/**
 * Validate a scanned code against the local dataset. Pure function — does not
 * mutate the dataset. The caller marks the ticket used + enqueues a check-in.
 */
export function validateTicket(
  dataset: ScanDataset | null | undefined,
  input: { code: string; eventId: string }
): ValidationResult {
  if (!dataset) return { ok: false, reason: "NOT_FOUND" };

  // Dataset belongs to a different event entirely.
  if (dataset.event_id !== input.eventId) {
    return { ok: false, reason: "WRONG_EVENT" };
  }

  const ticket = dataset.tickets.find((t) => t.unique_code === input.code);
  if (!ticket) return { ok: false, reason: "NOT_FOUND" };

  if (ticket.status === "cancelled") return { ok: false, reason: "CANCELLED" };
  if (ticket.status === "refunded") return { ok: false, reason: "REFUNDED" };

  // Already used — either persisted server status or a prior local scan.
  if (ticket.status === "used" || ticket.checked_in) {
    return { ok: false, reason: "ALREADY_SCANNED" };
  }

  if (ticket.status !== "active") {
    return { ok: false, reason: "INVALID_STATUS" };
  }

  return {
    ok: true,
    ticketId: ticket.ticket_id,
    attendee: {
      name: ticket.holder_name ?? "Guest",
      ticket_ref: ticket.ticket_ref,
      ticket_type: ticket.ticket_type,
    },
  };
}

/**
 * Returns a NEW dataset with the given ticket marked checked-in locally.
 * Pure — callers persist the result.
 */
export function markCheckedInLocally(
  dataset: ScanDataset,
  ticketId: string
): ScanDataset {
  return {
    ...dataset,
    tickets: dataset.tickets.map((t) =>
      t.ticket_id === ticketId ? { ...t, checked_in: true, status: "used" } : t
    ),
  };
}
