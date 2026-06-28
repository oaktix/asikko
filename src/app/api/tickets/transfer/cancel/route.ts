import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * POST /api/tickets/transfer/cancel
 * Body: { transfer_id }
 *
 * Only the initiator / sending holder can cancel a still-pending transfer.
 */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    let body: { transfer_id?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const transferId = body.transfer_id?.trim();
    if (!transferId) {
      return NextResponse.json({ error: "transfer_id is required" }, { status: 400 });
    }

    const admin = adminSupabase();

    const { data: transfer, error: transferError } = await admin
      .from("ticket_transfers")
      .select("id, status, from_holder_id, initiated_by, history")
      .eq("id", transferId)
      .maybeSingle();

    if (transferError) {
      console.error("Transfer cancel: lookup failed:", transferError);
      return NextResponse.json({ error: "Could not load transfer" }, { status: 500 });
    }
    if (!transfer) {
      return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
    }

    if (transfer.from_holder_id !== user.id && transfer.initiated_by !== user.id) {
      return NextResponse.json(
        { error: "Only the sender can cancel this transfer" },
        { status: 403 },
      );
    }

    if (transfer.status !== "pending") {
      return NextResponse.json(
        { error: `This transfer is already ${transfer.status}` },
        { status: 409 },
      );
    }

    const nowIso = new Date().toISOString();
    const history = Array.isArray(transfer.history) ? transfer.history : [];

    const { error: updateError } = await admin
      .from("ticket_transfers")
      .update({
        status: "cancelled",
        responded_at: nowIso,
        history: [...history, { action: "cancelled", by: user.id, at: nowIso }],
      })
      .eq("id", transferId)
      .eq("status", "pending");

    if (updateError) {
      console.error("Transfer cancel: update failed:", updateError);
      return NextResponse.json({ error: "Could not cancel transfer" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Transfer cancel error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
