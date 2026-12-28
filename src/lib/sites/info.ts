import { eventDate, eventTime } from "@/lib/event-time";
import type { EventRow } from "@/lib/checkout/quote";

/** Facts that always come from the event itself. */
export interface SiteEventInfo {
  title: string;
  image: string;
  startIso: string;
  date: string;
  time: string;
  venue: string;
  address: string | null;
  /** Every ticket is free, so buttons say RSVP. */
  free: boolean;
}

export function siteEventInfo(event: EventRow): SiteEventInfo {
  const address = event.venue_details?.address as string | undefined;
  const tiers = (event.ticket_types ?? []) as { price?: number | string }[];
  return {
    title: event.title,
    image: event.featured_image?.startsWith("https://") ? event.featured_image : "",
    startIso: new Date(event.start_date).toISOString(),
    date: eventDate(event.start_date, "full"),
    time: eventTime(event.start_date),
    venue: event.venue_details?.name || "Online",
    address: address && address.toLowerCase() !== "online" ? address : null,
    free: tiers.length > 0 && tiers.every((t) => !(Number(t.price) > 0)),
  };
}
