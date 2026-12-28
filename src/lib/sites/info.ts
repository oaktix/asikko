import { eventDate, eventTime } from "@/lib/event-time";
import type { EventRow } from "@/lib/checkout/quote";
import type { SiteEventInfo } from "@/components/sites/SiteRenderer";

export function siteEventInfo(event: EventRow): SiteEventInfo {
  const address = event.venue_details?.address as string | undefined;
  return {
    date: eventDate(event.start_date, "full"),
    time: eventTime(event.start_date),
    venue: event.venue_details?.name || "Online",
    address: address && address.toLowerCase() !== "online" ? address : null,
  };
}
