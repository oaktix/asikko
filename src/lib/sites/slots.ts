import type { SupabaseClient } from "@supabase/supabase-js";
import { countProjectDomains } from "./vercel";

/** Websites stay online for this long after the event ends. */
export const SITE_DAYS_AFTER_EVENT = 60;
export const SITE_WARNING_DAYS = 7;
export const SLOT_WARNING_AT = 40;
export const DAY_MS = 86_400_000;

/** Vercel Hobby allows 50 domains per project. Set VERCEL_DOMAIN_LIMIT=0 for no limit (Pro). */
export const slotLimit = () => {
  const raw = process.env.VERCEL_DOMAIN_LIMIT;
  const n = raw === undefined || raw.trim() === "" ? 50 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 50;
};

export const siteCutoff = () => new Date(Date.now() - SITE_DAYS_AFTER_EVENT * DAY_MS);
export const siteHasExpired = (event: { end_date?: string | null; start_date: string }) =>
  new Date(event.end_date ?? event.start_date) < siteCutoff();

export interface SlotUsage {
  /** Domains on the Vercel project now, including asikko.com and www. */
  connected: number;
  /** Paid for but not published yet, so a place must be kept for them. */
  promised: number;
  limit: number;
  /** null when there is no limit. */
  free: number | null;
}

/** null when Vercel can't be reached or isn't set up. */
export async function getSlotUsage(admin: SupabaseClient, buyerId?: string): Promise<SlotUsage | null> {
  const connected = await countProjectDomains();
  if (connected === null) return null;

  const { count: waiting, error } = await admin
    .from("event_sites")
    .select("id, events!inner(end_date)", { count: "exact", head: true })
    .not("paid_at", "is", null)
    .is("published_at", null)
    .gte("events.end_date", siteCutoff().toISOString());
  if (error) return null;

  // Someone else may be on the payment page right now.
  let paying = admin
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .like("reference", "WEB-%")
    .eq("status", "pending")
    .gte("created_at", new Date(Date.now() - 30 * 60_000).toISOString());
  if (buyerId) paying = paying.neq("buyer_id", buyerId);
  const { count: inCheckout, error: payingError } = await paying;
  if (payingError) return null;

  const promised = (waiting ?? 0) + (inCheckout ?? 0);
  const limit = slotLimit();
  return { connected, promised, limit, free: limit === 0 ? null : Math.max(0, limit - connected - promised) };
}
