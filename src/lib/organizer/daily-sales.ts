const TZ = "Africa/Lagos";
const DAY_MS = 86_400_000;

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric" });

/** Tickets per calendar day in Lagos for the last `days` days, today included. */
export function dailySales(soldAt: string[], days = 7, now = Date.now()): { day: string; count: number }[] {
  // Lagos has no daylight saving, so stepping back 24 hours always lands on the previous day.
  const buckets = Array.from({ length: days }, (_, i) => {
    const date = new Date(now - (days - 1 - i) * DAY_MS);
    return { key: dayKey.format(date), day: dayLabel.format(date), count: 0 };
  });
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const at of soldAt) {
    const bucket = byKey.get(dayKey.format(new Date(at)));
    if (bucket) bucket.count++;
  }
  return buckets.map(({ day, count }) => ({ day, count }));
}
