/**
 * Single source of truth for Supabase API key names.
 *
 * Uses the current publishable / secret keys (`sb_publishable_…`, `sb_secret_…`),
 * not the legacy `anon` / `service_role` JWTs.
 */

/** Safe in the browser. Access is limited by RLS. */
export function getSupabasePublishableKey(): string {
  // Must be a literal property access so Next can inline it in client bundles.
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "placeholder-key";
}

/** Server only. Bypasses RLS. Throws instead of falling back to a weaker key. */
export function getSupabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return key;
}
