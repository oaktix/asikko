import type { SupabaseClient } from "@supabase/supabase-js";

export const DEFAULT_SITE_PRICE = 30_000;

export const DEFAULT_RECURRING_SITE_PRICE = 150_000;

async function readAmount(client: SupabaseClient, key: string, fallback: number): Promise<number> {
  const { data } = await client.from("system_configurations").select("value").eq("key", key).maybeSingle();
  const amount = Number((data?.value as { amount?: number } | null)?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : fallback;
}

/** One-time price of an event website in naira. Super admins edit it in System. */
export async function getSitePrice(client: SupabaseClient): Promise<number> {
  return readAmount(client, "event_site_price", DEFAULT_SITE_PRICE);
}

/** Price of a route website for one year, and of each renewal. */
export async function getRecurringSitePrice(client: SupabaseClient): Promise<number> {
  return readAmount(client, "event_site_recurring_price", DEFAULT_RECURRING_SITE_PRICE);
}
