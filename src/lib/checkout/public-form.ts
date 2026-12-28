import { adminSupabase } from "@/lib/supabase/admin";
import { countSold, unitPrice, loadFeePercent, splitFees, type EventRow, type Tier } from "./quote";
import type { TicketFormField, TicketFormProps } from "@/components/checkout/TicketForm";

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://asikko.com").replace(/\/$/, "");

/** Everything the public ticket form needs, with buyer prices including fees. */
export async function loadTicketForm(event: EventRow, embedId?: string): Promise<TicketFormProps> {
  const admin = adminSupabase();
  const percent = await loadFeePercent(admin, event);
  const tiers = await Promise.all(
    ((event.ticket_types ?? []) as (Tier & { description?: string })[]).map(async (t) => {
      const sold = await countSold(admin, event.id, t.name);
      const cap = Number(t.capacity) || 0;
      const base = unitPrice(t, sold, 1);
      return {
        name: t.name,
        description: t.description || null,
        base,
        price: splitFees(base, percent, event.absorb_fees === true).total,
        soldOut: Boolean(t.is_closed) || (cap > 0 && sold >= cap && !event.enable_waitlist),
      };
    }),
  );

  const ended = new Date(event.end_date ?? event.start_date) < new Date();
  const closedMessage = event.deleted_at
    ? "Registration isn't available here"
    : event.status === "cancelled"
      ? "This event was cancelled"
      : ended
        ? "This event has ended"
        : event.status === "draft"
          ? "Registration isn't open yet"
          : event.status !== "published" || tiers.length === 0
            ? "Tickets aren't on sale right now"
            : null;

  const orderMin = Math.max(1, Number(event.order_min) || 1);
  return {
    eventId: event.id,
    tiers,
    fields: (Array.isArray(event.registration_fields) ? event.registration_fields : []) as TicketFormField[],
    orderMin,
    orderMax: Math.max(orderMin, Number(event.order_max) || 10),
    closedMessage,
    embedId,
    siteUrl: siteUrl(),
  };
}
