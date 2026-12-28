/** False when CRON_SECRET is unset, so `Bearer undefined` can never pass. */
export function isCronAuthorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && header === `Bearer ${secret}`;
}
