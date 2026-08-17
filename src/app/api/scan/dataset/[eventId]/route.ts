/**
 * GET /api/scan/dataset/[eventId]
 *
 * Returns the event's offline validation set so a scanner device can validate
 * tickets with NO network (Phase 4). Authorization mirrors `tickets/verify`
 * (organizer OR a `scanners` row) via the shared `authorizeScan` helper.
 *
 * The response is PLAINTEXT over TLS but is encrypted CLIENT-SIDE (AES-GCM,
 * security/crypto.ts) before being persisted to IndexedDB `scan_datasets`, so
 * no attendee/ticket data is ever stored unencrypted at rest (non-negotiable
 * #5). `Cache-Control: no-store` prevents the SW/browser from caching it.
 *
 * Response contract (consumed by scan/validate.ts ScanDataset):
 *   {
 *     version: number,            // epoch-ms of generation (monotonic)
 *     generated_at: string,       // ISO
 *     event: { id, title, starts_at, ends_at },
 *     tickets: [{ ticket_id, unique_code, ticket_ref, ticket_type,
 *                 holder_name, status, registration_status }]
 *   }
 */
import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { authorizeScan } from "../../_authorize";

export const dynamic = "force-dynamic";

interface RawTicket {
  id: string;
  unique_code: string;
  ticket_ref: string | null;
  ticket_type: { name?: string; price?: number } | null;
  holder_name: string | null;
  status: string;
  registration_status: string | null;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId } = await params;
    const auth = await authorizeScan(eventId);
    if (!auth.ok) return auth.response;

    // Service role: load every ticket for the event (bypasses RLS for the
    // full validation set; the response only carries holder-safe fields).
    const admin = adminSupabase();
    const { data: tickets, error } = await admin
      .from("tickets")
      .select(
        "id, unique_code, ticket_ref, ticket_type, holder_name, status, registration_status"
      )
      .eq("event_id", eventId);

    if (error) {
      return NextResponse.json(
        { error: "Failed to build validation dataset" },
        { status: 500 }
      );
    }

    const generatedAtMs = Date.now();
    const datasetTickets = (tickets as RawTicket[] | null ?? []).map((t) => ({
      ticket_id: t.id,
      unique_code: t.unique_code,
      ticket_ref: t.ticket_ref ?? null,
      // Validation engine expects a string label; flatten the jsonb type.
      ticket_type: t.ticket_type?.name ?? null,
      holder_name: t.holder_name ?? null,
      status: t.status,
      registration_status: t.registration_status ?? null,
    }));

    const body = {
      version: generatedAtMs,
      generated_at: new Date(generatedAtMs).toISOString(),
      event: {
        id: auth.event.id,
        title: auth.event.title,
        starts_at: auth.event.start_date,
        ends_at: auth.event.end_date,
      },
      tickets: datasetTickets,
    };

    return NextResponse.json(body, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: unknown) {
    console.error("scan/dataset error", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
