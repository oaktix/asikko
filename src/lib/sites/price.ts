import type { SupabaseClient } from "@supabase/supabase-js";

export const DEFAULT_SITE_PRICE = 30_000;

/** One-time price of an event website in naira. Super admins edit it in System. */
export async function getSitePrice(client: SupabaseClient): Promise<number> {
  const { data } = await client.from("system_configurations").select("value").eq("key", "event_site_price").maybeSingle();
  const amount = Number((data?.value as { amount?: number } | null)?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : DEFAULT_SITE_PRICE;
}
