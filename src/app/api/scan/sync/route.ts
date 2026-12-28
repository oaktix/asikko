/**
 * POST /api/scan/sync
 *
 * Drains queued OFFLINE check-ins idempotently and detects duplicate scans
 * across devices (Phase 4). Authorization mirrors `tickets/verify` (organizer
 * OR a `scanners` row) via `authorizeScan`.
 *
 * Body:
 *   {
 *     eventId: string,
 *     checkIns: [
 *       { ticketId, unique_code, scannedAt, deviceId, idempotencyKey }
 *     ]
 *   }
 *
 * Per-item logic (service role, bypasses RLS):
 *   - ticket active            → mark used (scanned_at/by), audit(sync_status
 *                                'synced', source 'offline')  → 'applied'
 *   - ticket already used by   → idempotent re-apply by the SAME device/scan
 *     this same offline scan      → audit('synced')           → 'already'
 *   - ticket used by ANOTHER   → DUPLICATE: audit('conflict') + check_in_conflicts
 *     device / earlier scan       row capturing both sides    → 'duplicate'
 *   - ticket missing / wrong   → 'invalid' (never throws the batch)
 *
 * Nothing is silently discarded (non-negotiable #4). Returns per-item results
 * so the client can markDone (applied/already), record a local conflict
 * (duplicate), or retry (network error / 5xx).
 */
import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { authorizeScan } from "../_authorize";

export const dynamic = "force-dynamic";

interface IncomingCheckIn {
  ticketId: string;
  unique_code?: string;
  scannedAt: string;
  deviceId: string;
  idempotencyKey: string;
}

type ItemStatus = "applied" | "duplicate" | "already" | "invalid";

interface ItemResult {
  idempotencyKey: string;
  status: ItemStatus;
}

// Two scans are "the same" if recorded within this window by the same device.
const DUP_WINDOW_MS = 2_000;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const eventId: string | undefined = body?.eventId;
    const checkIns: IncomingCheckIn[] = Array.isArray(body?.checkIns)
      ? body.checkIns
      : [];

    if (!eventId) {
      return NextResponse.json({ error: "Missing eventId" }, { status: 400 });
    }

    const auth = await authorizeScan(eventId);
    if (!auth.ok) return auth.response;
    const { user } = auth;

    const admin = adminSupabase();
    const results: ItemResult[] = [];

    for (const ci of checkIns) {
      if (!ci?.ticketId || !ci?.idempotencyKey) {
        results.push({
          idempotencyKey: ci?.idempotencyKey ?? "unknown",
          status: "invalid",
        });
        continue;
      }

      // Load the current ticket state. Constrain to the event so a forged
      // ticketId from another event can't be checked in here.
      const { data: ticket } = await admin
        .from("tickets")
        .select("id, status, registration_status, unique_code, scanned_at, scanned_by, event_id")
        .eq("id", ci.ticketId)
        .eq("event_id", eventId)
        .single();

      if (!ticket) {
        results.push({ idempotencyKey: ci.idempotencyKey, status: "invalid" });
        continue;
      }

      // Cancelled, refunded or unapproved tickets are never valid check-ins, and
      // neither is a code replaced when the ticket was transferred.
      if (
        ticket.status === "cancelled" ||
        ticket.status === "refunded" ||
        (ticket.registration_status && ticket.registration_status !== "approved") ||
        (ci.unique_code && ci.unique_code !== ticket.unique_code)
      ) {
        results.push({ idempotencyKey: ci.idempotencyKey, status: "invalid" });
        continue;
      }

      const scannedAtIso = ci.scannedAt ?? new Date().toISOString();

      if (ticket.status === "active") {
        // First successful check-in for this ticket — apply it.
        const { data: updatedRows, error: updErr } = await admin
          .from("tickets")
          .update({
            status: "used",
            scanned_at: scannedAtIso,
            scanned_by: user.id,
          })
          .eq("id", ticket.id)
          .eq("status", "active") // optimistic guard against a race
          .select("id");

        if (updErr || !updatedRows || updatedRows.length === 0) {
          // Lost the race or already scanned — re-read and fall through to duplicate handling.
          const { data: fresh } = await admin
            .from("tickets")
            .select("scanned_at, scanned_by")
            .eq("id", ticket.id)
            .single();
          await recordDuplicate(admin, {
            ticketId: ticket.id,
            eventId,
            ci,
            scannedAtIso,
            existingAt: fresh?.scanned_at ?? null,
            existingBy: fresh?.scanned_by ?? null,
          });
          results.push({
            idempotencyKey: ci.idempotencyKey,
            status: "duplicate",
          });
          continue;
        }

        await admin.from("check_in_audit").insert({
          ticket_id: ticket.id,
          event_id: eventId,
          scanned_by: user.id,
          scanned_by_device: ci.deviceId ?? null,
          scanned_at: scannedAtIso,
          source: "offline",
          sync_status: "synced",
        });
        results.push({ idempotencyKey: ci.idempotencyKey, status: "applied" });
        continue;
      }

      // ticket.status === "used" — decide idempotent re-apply vs. conflict.
      const existingAt = ticket.scanned_at
        ? new Date(ticket.scanned_at).getTime()
        : null;
      const incomingAt = scannedAtIso ? new Date(scannedAtIso).getTime() : null;
      const sameDevice = ticket.scanned_by === user.id;
      const closeInTime =
        existingAt != null &&
        incomingAt != null &&
        Math.abs(existingAt - incomingAt) <= DUP_WINDOW_MS;

      if (sameDevice && closeInTime) {
        // This is the SAME check-in being re-delivered (queue retry). Record an
        // idempotent 'synced' audit (harmless) and report 'already'.
        await admin.from("check_in_audit").insert({
          ticket_id: ticket.id,
          event_id: eventId,
          scanned_by: user.id,
          scanned_by_device: ci.deviceId ?? null,
          scanned_at: scannedAtIso,
          source: "offline",
          sync_status: "synced",
        });
        results.push({ idempotencyKey: ci.idempotencyKey, status: "already" });
        continue;
      }

      // Genuine duplicate: checked in by another device / at a different time.
      await recordDuplicate(admin, {
        ticketId: ticket.id,
        eventId,
        ci,
        scannedAtIso,
        existingAt: ticket.scanned_at ?? null,
        existingBy: ticket.scanned_by ?? null,
      });
      results.push({ idempotencyKey: ci.idempotencyKey, status: "duplicate" });
    }

    return NextResponse.json({ results });
  } catch (err: unknown) {
    console.error("scan/sync error", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

/** Insert a conflict audit row + a check_in_conflicts review record. */
async function recordDuplicate(
  admin: ReturnType<typeof adminSupabase>,
  args: {
    ticketId: string;
    eventId: string;
    ci: IncomingCheckIn;
    scannedAtIso: string;
    existingAt: string | null;
    existingBy: string | null;
  }
): Promise<void> {
  const { ticketId, eventId, ci, scannedAtIso, existingAt, existingBy } = args;

  await admin.from("check_in_audit").insert({
    ticket_id: ticketId,
    event_id: eventId,
    scanned_by: existingBy,
    scanned_by_device: ci.deviceId ?? null,
    scanned_at: scannedAtIso,
    source: "offline",
    sync_status: "conflict",
  });

  await admin.from("check_in_conflicts").insert({
    ticket_id: ticketId,
    event_id: eventId,
    device_id: ci.deviceId ?? null,
    scanned_at: scannedAtIso,
    conflicting_device: existingBy ?? null,
    conflicting_scanned_at: existingAt,
    resolution: "unresolved",
    detail: {
      idempotency_key: ci.idempotencyKey,
      unique_code: ci.unique_code ?? null,
    },
  });
}
