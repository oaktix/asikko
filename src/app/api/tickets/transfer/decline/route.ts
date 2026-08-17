import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * POST /api/tickets/transfer/decline
 * Body: { token }
 *
 * The recipient declines a pending transfer. Token-scoped: anyone holding the
 * (single-use, unguessable) accept token may decline, mirroring the accept flow
 * where a logged-out recipient acts via the emailed link.
 */
export async function POST(req: Request) {
  try {
    let body: { token?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const token = body.token?.trim();
    if (!token) {
      return NextResponse.json({ error: "token is required" }, { status: 400 });
    }

    const admin = adminSupabase();

    const { data: transfer, error: transferError } = await admin
      .from("ticket_transfers")
      .select("id, status, to_holder_id, history")
      .eq("token", token)
      .maybeSingle();

    if (transferError) {
      console.error("Transfer decline: lookup failed:", transferError);
      return NextResponse.json({ error: "Could not load transfer" }, { status: 500 });
    }
    if (!transfer) {
      return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
    }

    if (transfer.status === "declined") {
      return NextResponse.json({ ok: true, status: "declined" });
    }
    if (transfer.status !== "pending") {
      return NextResponse.json(
        { error: `This transfer is already ${transfer.status}` },
        { status: 409 },
      );
    }

    // Best-effort actor id: the logged-in user, else the recipient if resolved.
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const actor = user?.id ?? transfer.to_holder_id ?? null;

    const nowIso = new Date().toISOString();
    const history = Array.isArray(transfer.history) ? transfer.history : [];

    const { error: updateError } = await admin
      .from("ticket_transfers")
      .update({
        status: "declined",
        responded_at: nowIso,
        history: [...history, { action: "declined", by: actor, at: nowIso }],
      })
      .eq("id", transfer.id)
      .eq("status", "pending");

    if (updateError) {
      console.error("Transfer decline: update failed:", updateError);
      return NextResponse.json({ error: "Could not decline transfer" }, { status: 500 });
    }

    return NextResponse.json({ ok: true, status: "declined" });
  } catch (err) {
    console.error("Transfer decline error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
