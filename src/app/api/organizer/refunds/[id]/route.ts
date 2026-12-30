import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { registrationShell, sendEmail } from "@/lib/email";
import { esc } from "@/lib/html";
import { ticketRecipient } from "@/lib/transport/service";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Organizer approves or declines a passenger's cancellation request. Approval
 * marks the ticket refunded. The money is settled outside the platform, so
 * the record stays the source of truth for the payout.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const decision = body.decision === "approve" ? "approve" : body.decision === "decline" ? "decline" : null;
  if (!decision) return fail("Choose approve or decline.");

  const admin = adminSupabase();
  const { data: request } = await admin
    .from("ticket_refund_requests")
    .select("id, ticket_id, event_id, status, source")
    .eq("id", id)
    .maybeSingle();
  if (!request) return fail("Request not found", 404);
  const owned = await getOwnedEvent(request.event_id as string);
  if (!owned) return fail("Request not found", 404);
  if (request.status !== "requested") return fail("This request has already been decided.", 409);

  const { data: ticket } = await admin
    .from("tickets")
    .select("id, status, price_paid, holder_email, buyer_id, ticket_ref")
    .eq("id", request.ticket_id as string)
    .maybeSingle();
  if (!ticket) return fail("Ticket not found", 404);

  const now = new Date().toISOString();
  const note = String(body.note ?? "").trim().slice(0, 300) || null;

  if (decision === "approve") {
    if (ticket.status !== "active") {
      return fail("This ticket can't be refunded any more. It has been used or already refunded.", 409);
    }
    const { data: flipped } = await admin
      .from("tickets")
      .update({ status: "refunded" })
      .eq("id", ticket.id)
      .eq("status", "active")
      .select("id");
    if (!flipped?.length) return fail("This ticket can't be refunded any more.", 409);
  }

  const { error } = await admin
    .from("ticket_refund_requests")
    .update({
      status: decision === "approve" ? "approved" : "declined",
      decided_by: owned.userId,
      decided_at: now,
      reason: note,
    })
    .eq("id", id)
    .eq("status", "requested");
  if (error) return fail("Couldn't save the decision. Please try again.", 500);

  const to = await ticketRecipient(admin, ticket);
  if (to) {
    const approved = decision === "approve";
    await sendEmail(
      to,
      approved ? `Your cancellation for ${owned.event.title} is approved` : `Your cancellation for ${owned.event.title} wasn't approved`,
      registrationShell({
        emoji: approved ? "✅" : "🎫",
        tagline: "Cancellation",
        title: approved ? "Cancellation approved" : "Cancellation not approved",
        bodyHtml: `
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">${
            approved
              ? `Your ticket <strong>${esc(ticket.ticket_ref ?? "")}</strong> for <strong>${esc(owned.event.title)}</strong> has been cancelled and a refund has been recorded.`
              : `The operator hasn't approved the cancellation of ticket <strong>${esc(ticket.ticket_ref ?? "")}</strong> for <strong>${esc(owned.event.title)}</strong>.`
          }</p>${note ? `<p style="font-size:14px;color:#7A7570;line-height:1.6;">Note from the operator: ${esc(note)}</p>` : ""}`,
      }),
    );
  }
  return NextResponse.json({ success: true, status: decision === "approve" ? "approved" : "declined" });
}
