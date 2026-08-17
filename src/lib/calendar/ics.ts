/**
 * Asikko — calendar integration (Add to Calendar).
 *
 * Pure, dependency-free helpers that build a valid VEVENT/.ics string plus
 * Google/Outlook "add event" template URLs. Used on the order confirmation +
 * ticket detail surfaces and by the auth-gated /api/calendar route (Apple /
 * download path). Framework-agnostic and SSR-safe.
 */

export interface CalendarEventInput {
  /** Stable UID for the VEVENT (e.g. the ticket_ref or order number). */
  uid: string;
  /** Event name / SUMMARY. */
  title: string;
  /** Long description / DESCRIPTION (organizer, ticket ref, etc.). */
  description?: string | null;
  /** Human venue string for LOCATION. */
  location?: string | null;
  /** Event start. */
  start: Date;
  /** Event end. Defaults to start + 2h when omitted. */
  end?: Date | null;
  /** Public event URL (deep link). */
  url?: string | null;
  /** Organizer display name (woven into the description). */
  organizer?: string | null;
}

/** Format a Date into an iCalendar UTC timestamp: YYYYMMDDTHHMMSSZ. */
function toICSDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Format a Date for Google/Outlook URL params (UTC, no punctuation). */
function toUrlDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escape text per RFC 5545 (commas, semicolons, backslashes, newlines). */
function escapeICS(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Fold a content line to <=75 octets per RFC 5545 (CRLF + leading space). */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let rest = line;
  chunks.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 0) {
    chunks.push(" " + rest.slice(0, 74));
    rest = rest.slice(74);
  }
  return chunks.join("\r\n");
}

function resolveEnd(input: CalendarEventInput): Date {
  if (input.end) return input.end;
  return new Date(input.start.getTime() + 2 * 60 * 60 * 1000);
}

/** Compose the long DESCRIPTION from organizer / url, keeping any passed text. */
function buildDescription(input: CalendarEventInput): string {
  const parts: string[] = [];
  if (input.description) parts.push(input.description);
  if (input.organizer) parts.push(`Organized by ${input.organizer}`);
  if (input.url) parts.push(input.url);
  return parts.join("\n");
}

/**
 * Build a valid single-VEVENT .ics document for the given event. Returns a
 * CRLF-delimited string ready to serve as `text/calendar` or download.
 */
export function buildICS(input: CalendarEventInput): string {
  const end = resolveEnd(input);
  const description = buildDescription(input);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Asikko//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeICS(input.uid)}@asikko.com`,
    `DTSTAMP:${toICSDate(new Date())}`,
    `DTSTART:${toICSDate(input.start)}`,
    `DTEND:${toICSDate(end)}`,
    `SUMMARY:${escapeICS(input.title)}`,
  ];

  if (description) lines.push(`DESCRIPTION:${escapeICS(description)}`);
  if (input.location) lines.push(`LOCATION:${escapeICS(input.location)}`);
  if (input.url) lines.push(`URL:${escapeICS(input.url)}`);
  if (input.organizer) lines.push(`ORGANIZER;CN=${escapeICS(input.organizer)}:mailto:hello@asikko.com`);

  lines.push("STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR");

  return lines.map(foldLine).join("\r\n");
}

/** Build a Google Calendar "add event" template URL. */
export function googleCalendarUrl(input: CalendarEventInput): string {
  const end = resolveEnd(input);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${toUrlDate(input.start)}/${toUrlDate(end)}`,
    details: buildDescription(input),
    location: input.location ?? "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Build an Outlook (web) "add event" template URL. */
export function outlookCalendarUrl(input: CalendarEventInput): string {
  const end = resolveEnd(input);
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: input.title,
    startdt: input.start.toISOString(),
    enddt: end.toISOString(),
    body: buildDescription(input),
    location: input.location ?? "",
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}
