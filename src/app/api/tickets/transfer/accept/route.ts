import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import {
  resolveOrCreateRecipient,
  sendTransferSenderConfirmationEmail,
} from "@/lib/tickets/transfer";
import { sendHolderTickets } from "@/lib/orders/emails";
import { createTicketCode } from "@/lib/orders/issue";
import { dispatchNotification } from "@/lib/notifications";

/**
 * POST /api/tickets/transfer/accept
 * Body: { token }
 *
 * Resolves the pending transfer by token. The recipient may be logged in OR an
 * account is auto-created for to_email (guest creation reused). On accept the
 * ticket's holder fields move to the recipient and the transfer is marked
 * accepted. Both parties get a confirmation email.
 *
 * Idempotent: an already-accepted transfer returns ok without re-applying.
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
      .select("id, ticket_id, from_holder_id, to_holder_id, to_name, to_email, status, history")
      .eq("token", token)
      .maybeSingle();

    if (transferError) {
      console.error("Transfer accept: lookup failed:", transferError);
      return NextResponse.json({ error: "Could not load transfer" }, { status: 500 });
    }
    if (!transfer) {
      return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
    }

    // Idempotent success.
    if (transfer.status === "accepted") {
      return NextResponse.json({ ok: true, status: "accepted" });
    }
    if (transfer.status !== "pending") {
      return NextResponse.json(
        { error: `This transfer was already ${transfer.status}` },
        { status: 409 },
      );
    }

    // Resolve the accepting user: prefer the logged-in session, else
    // auto-create/resolve a guest account for the invited email.
    const supabase = await createClient();
    const {
      data: { user: sessionUser },
    } = await supabase.auth.getUser();

    let recipientId: string | null = null;
    let credentials: { email: string; password: string } | null = null;

    if (sessionUser) {
      recipientId = sessionUser.id;
    } else {
      const resolved = await resolveOrCreateRecipient(
        admin,
        transfer.to_email,
        transfer.to_name,
      );
      if (!resolved) {
        return NextResponse.json(
          { error: "Could not set up your account. Please sign in and try again." },
          { status: 500 },
        );
      }
      recipientId = resolved.id;
      credentials = resolved.credentials;
    }

    const nowIso = new Date().toISOString();

    // Move holder fields on the ticket (only if still active).
    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .select(
        `id, event_id, status, unique_code, ticket_ref, qr_code_url, holder_name, holder_email, ticket_type,
         events:event_id ( title, start_date, venue_details, custom_message )`,
      )
      .eq("id", transfer.ticket_id)
      .maybeSingle();

    if (ticketError || !ticket) {
      console.error("Transfer accept: ticket lookup failed:", ticketError);
      return NextResponse.json({ error: "Ticket no longer available" }, { status: 404 });
    }
    if (ticket.status !== "active") {
      return NextResponse.json(
        { error: "This ticket can no longer be transferred" },
        { status: 409 },
      );
    }

    const fromHolderEmail = (ticket.holder_email ?? "").trim();

    // Claim the transfer first, so two simultaneous accepts can't both apply.
    const history = Array.isArray(transfer.history) ? transfer.history : [];
    const { data: claimed, error: claimError } = await admin
      .from("ticket_transfers")
      .update({
        status: "accepted",
        to_holder_id: recipientId,
        responded_at: nowIso,
        history: [...history, { action: "accepted", by: recipientId, at: nowIso }],
      })
      .eq("id", transfer.id)
      .eq("status", "pending")
      .select("id");
    if (claimError) {
      console.error("Transfer accept: claim failed:", claimError);
      return NextResponse.json({ error: "Could not transfer the ticket" }, { status: 500 });
    }
    if (!claimed?.length) {
      return NextResponse.json({ error: "This transfer was already handled" }, { status: 409 });
    }

    // A new door code: the sender's copy must stop working once this is accepted.
    const fresh = await createTicketCode(admin, ticket.event_id);
    const { data: moved, error: updateTicketError } = await admin
      .from("tickets")
      .update({
        holder_id: recipientId,
        holder_name: transfer.to_name,
        holder_email: transfer.to_email,
        unique_code: fresh.uniqueCode,
        qr_code_url: fresh.qrCodeUrl,
      })
      .eq("id", transfer.ticket_id)
      .eq("status", "active")
      .select("id");

    if (updateTicketError || !moved?.length) {
      console.error("Transfer accept: ticket update failed:", updateTicketError);
      await admin
        .from("ticket_transfers")
        .update({ status: "pending", to_holder_id: null, responded_at: null, history })
        .eq("id", transfer.id);
      return NextResponse.json({ error: "Could not transfer the ticket" }, { status: 500 });
    }

    // Emails — fully defensive, never throw.
    const event = Array.isArray(ticket.events) ? ticket.events[0] : ticket.events;
    const ticketTypeName = (ticket.ticket_type as { name?: string } | null)?.name ?? null;
    const venue = (event?.venue_details as { name?: string } | null)?.name ?? null;

    // Recipient gets their QR ticket (and credentials when freshly created).
    await sendHolderTickets({
      to: transfer.to_email,
      holderName: transfer.to_name,
      eventTitle: event?.title ?? "your event",
      eventDate: event?.start_date ?? null,
      eventVenue: venue,
      tickets: [
        {
          ticket_ref: ticket.ticket_ref ?? null,
          unique_code: fresh.uniqueCode,
          qr_code_url: fresh.qrCodeUrl,
          ticket_type_name: ticketTypeName,
        },
      ],
      credentials,
      customMessage: (event?.custom_message as string | null) ?? null,
    });

    // Sender confirmation (best-effort: only when we have their email).
    if (fromHolderEmail) {
      await sendTransferSenderConfirmationEmail({
        to: fromHolderEmail,
        fromName: ticket.holder_name ?? null,
        toName: transfer.to_name,
        toEmail: transfer.to_email,
        eventTitle: event?.title ?? "your event",
      });
    }

    // Push + in-app to the sender that their transfer was accepted (email above).
    if (transfer.from_holder_id) {
      await dispatchNotification({
        userId: transfer.from_holder_id,
        type: "ticket_transfer_accepted",
        channels: ["push", "in_app"],
        payload: {
          title: "Ticket transfer accepted ✅",
          body: `${transfer.to_name} accepted your ticket for ${
            event?.title ?? "your event"
          }.`,
          link: "/dashboard/tickets",
          data: { ticket_id: transfer.ticket_id },
        },
      });
    }

    return NextResponse.json({ ok: true, status: "accepted" });
  } catch (err) {
    console.error("Transfer accept error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
