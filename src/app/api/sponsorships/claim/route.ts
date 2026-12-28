import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { resolveGuestAccount } from "@/lib/admin/users";
import { issueTicket } from "@/lib/orders/issue";
import { sendHolderTickets } from "@/lib/orders/emails";
import { allowRate } from "@/lib/otp";
import { CheckoutError, EMAIL_RE, checkoutErrorResponse } from "@/lib/checkout/quote";
import { eventDate, eventTime } from "@/lib/event-time";

const REASONS: Record<string, string> = {
  NOT_FOUND: "This gift link isn't active.",
  ENDED: "This event has started, so tickets can't be claimed any more.",
  ALREADY_CLAIMED: "This email has already claimed a ticket. Check your inbox.",
  ALL_CLAIMED: "All the sponsored tickets have been claimed.",
};

/** Claim one free ticket from a sponsor. One per email address. */
export async function POST(req: Request) {
  const admin = adminSupabase();
  let claimId: string | null = null;
  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const name = String(body.name ?? "").trim().slice(0, 100);
    if (!name || !EMAIL_RE.test(email)) throw new CheckoutError("Enter your name and a valid email.");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allowRate(`gift|${ip}`, 10, 60 * 60 * 1000)) {
      throw new CheckoutError("Too many claims from this connection. Try again later.", 429);
    }

    const { data, error } = await admin.rpc("claim_sponsored_seat", {
      p_slug: String(body.slug ?? ""),
      p_email: email,
      p_name: name,
    });
    if (error) throw new Error(error.message);
    if (data.error) throw new CheckoutError(REASONS[data.error] ?? "This ticket can't be claimed.", 409);
    claimId = data.claim_id as string;

    const { data: event } = await admin.from("events").select("*").eq("id", data.event_id).single();
    const account = await resolveGuestAccount(admin, { email, fullName: name });
    const issued =
      event && account.userId
        ? await issueTicket(admin, {
            eventId: data.event_id,
            row: {
              event_id: data.event_id,
              buyer_id: account.userId,
              ticket_type: { name: data.tier_name, price: 0 },
              price_paid: 0,
              status: "active",
              registration_status: "approved",
              order_id: data.order_id,
              holder_id: account.userId,
              holder_name: name,
              holder_email: email,
              registration: typeof body.registration === "object" && body.registration ? body.registration : {},
            },
          })
        : null;
    if (!issued) throw new Error("Sponsored ticket could not be issued");

    const { data: ticket } = await admin.from("tickets").select("id").eq("unique_code", issued.uniqueCode).single();
    await admin.from("sponsorship_claims").update({ ticket_id: ticket?.id ?? null }).eq("id", claimId);
    claimId = null; // The seat is used; never hand it back.

    const online = event.virtual_details?.link as string | undefined;
    await sendHolderTickets({
      to: email,
      holderName: name,
      eventTitle: event.title,
      eventDate: `${eventDate(event.start_date, "full")}, ${eventTime(event.start_date)}`,
      eventVenue: online ? `Online: ${online}` : (event.venue_details?.name ?? null),
      tickets: [
        {
          ticket_ref: issued.ticketRef,
          unique_code: issued.uniqueCode,
          qr_code_url: issued.qrCodeUrl,
          ticket_type_name: data.tier_name,
        },
      ],
      credentials: account.generatedPassword ? { email, password: account.generatedPassword } : null,
      customMessage: event.custom_message ?? null,
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    if (claimId) await admin.rpc("release_sponsored_seat", { p_claim_id: claimId });
    const { error, status } = checkoutErrorResponse(err);
    return NextResponse.json({ error }, { status });
  }
}
