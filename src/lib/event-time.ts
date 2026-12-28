/** Servers run in UTC, so event times must name their timezone explicitly. */
const TZ = "Africa/Lagos";

export const eventDate = (d: string | Date, style: "full" | "long" = "long") =>
  new Intl.DateTimeFormat("en-NG", { timeZone: TZ, dateStyle: style }).format(new Date(d));

export const eventTime = (d: string | Date) =>
  new Intl.DateTimeFormat("en-NG", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(d));
