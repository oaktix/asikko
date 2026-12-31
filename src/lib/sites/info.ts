import { eventDate, eventTime } from "@/lib/event-time";
import type { EventRow } from "@/lib/checkout/quote";
import type { TicketFormDeparture } from "@/components/checkout/TicketForm";
import { formatDepartureDay, formatDepartureTime } from "@/lib/transport/departures";

/** One row of the departure board. */
export interface SiteDeparture {
  id: string;
  day: string;
  time: string;
  status: "open" | "closed" | "sold_out";
  /** Lowest listed price still on sale, before fees. */
  from: number | null;
}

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
  /** Transport routes only. */
  route: { origin: string; destination: string } | null;
  /** Upcoming trips, or null when the event isn't a transport route. */
  departures: SiteDeparture[] | null;
}

export function siteDepartures(departures: TicketFormDeparture[]): SiteDeparture[] {
  return departures.map((d) => {
    const open = d.tiers.filter((t) => !t.soldOut);
    return {
      id: d.id,
      day: formatDepartureDay(d.departsAt),
      time: formatDepartureTime(d.departsAt),
      status: !open.length ? "sold_out" : d.closedMessage ? "closed" : "open",
      from: open.length ? Math.min(...open.map((t) => t.base ?? t.price)) : null,
    };
  });
}

export function siteEventInfo(event: EventRow, departures?: TicketFormDeparture[] | null): SiteEventInfo {
  const address = event.venue_details?.address as string | undefined;
  const tiers: { price?: number | string }[] = departures ? departures.flatMap((d) => d.tiers) : (event.ticket_types ?? []);
  return {
    title: event.title,
    image: event.featured_image?.startsWith("https://") ? event.featured_image : "",
    startIso: new Date(event.start_date).toISOString(),
    date: eventDate(event.start_date, "full"),
    time: eventTime(event.start_date),
    venue: event.venue_details?.name || "Online",
    address: address && address.toLowerCase() !== "online" ? address : null,
    free: tiers.length > 0 && tiers.every((t) => !(Number(t.price) > 0)),
    route: event.route_origin && event.route_destination ? { origin: event.route_origin, destination: event.route_destination } : null,
    departures: departures ? siteDepartures(departures) : null,
  };
}
