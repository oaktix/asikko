import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { sendTransferInviteEmail } from "@/lib/tickets/transfer";
import { dispatchNotification } from "@/lib/notifications";

/**
 * POST /api/tickets/transfer/initiate
 * Body: { ticket_id, to_name, to_email }
 *
 * The caller must be the ticket's current holder (holder_id == user.id; legacy
 * tickets with holder_id null fall back to buyer_id == user.id). Creates a
 * pending ticket_transfers row and emails the recipient an accept link.
 *
 * Auth is checked with the session client; the mutation runs through the
 * service-role admin client. Holder info is immutable except via this flow.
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

    let body: { ticket_id?: string; to_name?: string; to_email?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const ticketId = body.ticket_id?.trim();
    const toName = body.to_name?.trim();
    const toEmail = body.to_email?.trim().toLowerCase();

    if (!ticketId || !toName || !toEmail) {
      return NextResponse.json(
        { error: "ticket_id, to_name and to_email are required" },
        { status: 400 },
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(toEmail)) {
      return NextResponse.json({ error: "Enter a valid recipient email" }, { status: 400 });
    }

    const admin = adminSupabase();

    // Load the ticket (service role: we do the holder check ourselves).
    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .select(
        `id, status, buyer_id, holder_id, holder_name, holder_email, event_id,
         events:event_id ( title, start_date, venue_details )`,
      )
      .eq("id", ticketId)
      .maybeSingle();

    if (ticketError) {
      console.error("Transfer initiate: ticket lookup failed:", ticketError);
      return NextResponse.json({ error: "Could not load ticket" }, { status: 500 });
    }
    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    // Permission: caller must be the current holder. holder_id null => legacy
    // ticket, the buyer is the holder.
    const effectiveHolderId = ticket.holder_id ?? ticket.buyer_id;
    if (effectiveHolderId !== user.id) {
      return NextResponse.json(
        { error: "You can only transfer a ticket you currently hold" },
        { status: 403 },
      );
    }

    if (ticket.status !== "active") {
      return NextResponse.json(
        { error: "Only active tickets can be transferred" },
        { status: 409 },
      );
    }

    // Reject transfer to the current holder's own email.
    const currentHolderEmail = (ticket.holder_email ?? "").trim().toLowerCase();
    if (currentHolderEmail && currentHolderEmail === toEmail) {
      return NextResponse.json(
        { error: "You already hold this ticket" },
        { status: 409 },
      );
    }

    // One pending transfer per ticket at a time.
    const { data: existingPending } = await admin
      .from("ticket_transfers")
      .select("id")
      .eq("ticket_id", ticketId)
      .eq("status", "pending")
      .maybeSingle();

    if (existingPending) {
      return NextResponse.json(
        { error: "A transfer for this ticket is already pending" },
        { status: 409 },
      );
    }

    const token = randomUUID();
    const nowIso = new Date().toISOString();

    const { error: insertError } = await admin.from("ticket_transfers").insert({
      ticket_id: ticketId,
      from_holder_id: effectiveHolderId,
      to_name: toName,
      to_email: toEmail,
      status: "pending",
      initiated_by: user.id,
      token,
      history: [{ action: "initiated", by: user.id, at: nowIso }],
    });

    if (insertError) {
      console.error("Transfer initiate: insert failed:", insertError);
      return NextResponse.json({ error: "Could not create transfer" }, { status: 500 });
    }

    // Email the recipient an accept link. Never throws.
    const event = Array.isArray(ticket.events) ? ticket.events[0] : ticket.events;
    const venue = (event?.venue_details as { name?: string } | null)?.name ?? null;
    await sendTransferInviteEmail({
      to: toEmail,
      toName,
      fromName: ticket.holder_name ?? null,
      eventTitle: event?.title ?? "your event",
      eventDate: event?.start_date ?? null,
      eventVenue: venue,
      token,
    });

    // Push + in-app to the recipient IF they already have an Asikko account
    // (email invite covers the rest). Best-effort — never throws.
    try {
      const { data: recipientProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("email", toEmail)
        .maybeSingle();
      if (recipientProfile?.id) {
        await dispatchNotification({
          userId: recipientProfile.id,
          type: "ticket_transfer_received",
          channels: ["push", "in_app"],
          payload: {
            title: "A ticket is on its way to you 🎟️",
            body: `${ticket.holder_name ?? "Someone"} wants to send you a ticket for ${
              event?.title ?? "an event"
            }. Tap to accept it.`,
            link: `/tickets/transfer/accept?token=${token}`,
            data: { ticket_id: ticketId, token },
          },
        });
      }
    } catch (notifyErr) {
      console.error("Transfer initiate notification failed (non-fatal):", notifyErr);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Transfer initiate error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
