import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { cancellationDeadline, cancellationOpen, formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";
import { registrationShell, sendEmail } from "@/lib/email";
import { esc } from "@/lib/html";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Passenger asks to cancel one ticket. Allowed only when the operator turned
 * cancellations on, and before the cut-off they set. The operator approves or
 * declines. Nothing is refunded here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Sign in to request a cancellation.", 401);

  const admin = adminSupabase();
  const body = await req.json().catch(() => ({}));
  const reason = String(body.reason ?? "").trim().slice(0, 300) || null;

  const { data: ticket } = await admin
    .from("tickets")
    .select("id, event_id, departure_id, status, buyer_id, holder_id, holder_email, ticket_ref")
    .eq("id", id)
    .maybeSingle();
  if (!ticket) return fail("Ticket not found", 404);
  // The person holding the ticket asks, not whoever bought it.
  if ((ticket.holder_id ?? ticket.buyer_id) !== user.id) return fail("This isn't your ticket.", 403);
  if (!ticket.departure_id) return fail("This ticket can't be cancelled online. Contact the operator.");
  if (ticket.status !== "active") return fail("This ticket is no longer active.");

  const { data: departure } = await admin
    .from("event_departures")
    .select("id, departs_at, status")
    .eq("id", ticket.departure_id)
    .maybeSingle();
  const { data: event } = await admin
    .from("events")
    .select("title, cancellation_policy, cancel_until_minutes, departure_sales_cutoff_minutes, organizer_id")
    .eq("id", ticket.event_id)
    .maybeSingle();
  if (!departure || !event) return fail("Departure not found", 404);

  if (event.cancellation_policy !== "allowed") return fail("The operator doesn't allow cancellations for this route.", 403);
  if (!cancellationOpen(event, departure)) {
    const deadline = cancellationDeadline(event, departure.departs_at);
    return fail(
      deadline
        ? `Cancellations closed on ${formatDepartureDay(deadline)} at ${formatDepartureTime(deadline)} (WAT).`
        : "Cancellations are closed for this departure.",
      409,
    );
  }

  const { error } = await admin.from("ticket_refund_requests").insert({
    ticket_id: ticket.id,
    event_id: ticket.event_id,
    departure_id: ticket.departure_id,
    requested_by: user.id,
    source: "buyer",
    status: "requested",
    reason,
  });
  if (error?.code === "23505") return fail("You've already asked to cancel this ticket.", 409);
  if (error) {
    console.error("Cancel request insert failed:", error);
    return fail("Couldn't send your request. Please try again.", 500);
  }

  // Tell the organizer. Best effort: the request is already saved.
  const { data: organizer } = await admin.auth.admin.getUserById(event.organizer_id as string);
  const organizerEmail = organizer?.user?.email;
  if (organizerEmail) {
    await sendEmail(
      organizerEmail,
      `Cancellation request for ${event.title}`,
      registrationShell({
        emoji: "🎫",
        tagline: "Cancellation request",
        title: "A passenger wants to cancel",
        bodyHtml: `
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">Ticket <strong>${esc(ticket.ticket_ref ?? "")}</strong> on <strong>${esc(event.title)}</strong> asked to be cancelled.${reason ? ` Reason: ${esc(reason)}.` : ""}</p>
          <p style="font-size:14px;color:#7A7570;line-height:1.6;">Review it in your Departures page to approve or decline.</p>`,
      }),
    );
  }
  return NextResponse.json({ success: true });
}
