import { adminSupabase } from "@/lib/supabase/admin";
import { splitFees } from "@/lib/fees";
import { countSold, unitPrice, loadFeePercent, type EventRow, type Tier } from "./quote";
import type { TicketFormDeparture, TicketFormField, TicketFormProps, TicketFormTier } from "@/components/checkout/TicketForm";
import { departureSalesProblem, formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://asikko.com").replace(/\/$/, "");

/** Buyer-facing price and sold-out state for one list of tiers. */
async function priceTiers(
  event: EventRow,
  tiers: (Tier & { description?: string })[],
  percent: number,
  departureId: string | null,
): Promise<TicketFormTier[]> {
  const admin = adminSupabase();
  return Promise.all(
    tiers.map(async (t) => {
      const sold = await countSold(admin, event.id, t.name, departureId);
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
}

/** Everything the public ticket form needs, with buyer prices including fees. */
export async function loadTicketForm(event: EventRow, embedId?: string): Promise<TicketFormProps> {
  const admin = adminSupabase();
  const percent = await loadFeePercent(admin, event);

  // Routes sell per departure: list the upcoming ones, each with its own fares.
  let departures: TicketFormDeparture[] | null = null;
  let tiers: TicketFormTier[] = [];
  if (event.has_departures) {
    const nowDate = new Date();
    const { data: deps } = await admin
      .from("event_departures")
      .select("id, departs_at, status, tiers")
      .eq("event_id", event.id)
      .eq("status", "scheduled")
      .gte("departs_at", nowDate.toISOString())
      .order("departs_at", { ascending: true })
      .limit(60);
    departures = await Promise.all(
      (deps ?? []).map(async (d) => ({
        id: d.id as string,
        departsAt: d.departs_at as string,
        label: `${formatDepartureDay(d.departs_at as string)}, ${formatDepartureTime(d.departs_at as string)} (WAT)`,
        closedMessage: departureSalesProblem(event, { status: "scheduled", departs_at: d.departs_at as string }, nowDate),
        tiers: await priceTiers(event, (d.tiers ?? []) as Tier[], percent, d.id as string),
      })),
    );
  } else {
    tiers = await priceTiers(event, (event.ticket_types ?? []) as (Tier & { description?: string })[], percent, null);
  }

  const ended = new Date(event.end_date ?? event.start_date) < new Date();
  const closedMessage = event.deleted_at
    ? "Registration isn't available here"
    : event.status === "cancelled"
      ? "This event was cancelled"
      : ended
        ? "This event has ended"
        : event.status === "draft"
          ? "Registration isn't open yet"
          : event.status !== "published" || (!departures && tiers.length === 0)
            ? "Tickets aren't on sale right now"
            : null;

  const orderMin = Math.max(1, Number(event.order_min) || 1);
  return {
    eventId: event.id,
    tiers,
    departures,
    feePercent: percent,
    absorbFees: event.absorb_fees === true,
    fields: (Array.isArray(event.registration_fields) ? event.registration_fields : []) as TicketFormField[],
    orderMin,
    orderMax: Math.max(orderMin, Number(event.order_max) || 10),
    closedMessage,
    embedId,
    siteUrl: siteUrl(),
  };
}
