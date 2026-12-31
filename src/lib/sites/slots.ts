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

/** Route websites are paid for one year at a time. */
export const RECURRING_SITE_DAYS = 365;
/** Organizers of route websites hear about a renewal this long before it ends. */
export const RECURRING_WARNING_DAYS = 14;

export const siteCutoff = () => new Date(Date.now() - SITE_DAYS_AFTER_EVENT * DAY_MS);
export const siteHasExpired = (event: { end_date?: string | null; start_date: string }) =>
  new Date(event.end_date ?? event.start_date) < siteCutoff();

export interface SiteEntitlement {
  plan?: string | null;
  entitlement_until?: string | null;
}

/**
 * When a website goes offline. Route websites follow their paid year. Event
 * websites end 60 days after the event, or later when renewed. Null means "not yet paid".
 */
export function siteExpiresAt(site: SiteEntitlement, event: { end_date?: string | null; start_date: string }): Date | null {
  if (site.plan === "recurring") return site.entitlement_until ? new Date(site.entitlement_until) : null;
  const standard = new Date(event.end_date ?? event.start_date).getTime() + SITE_DAYS_AFTER_EVENT * DAY_MS;
  return new Date(Math.max(standard, site.entitlement_until ? new Date(site.entitlement_until).getTime() : 0));
}

/** True when the website may no longer be published. */
export function siteIsExpired(site: SiteEntitlement, event: { end_date?: string | null; start_date: string }, now = Date.now()): boolean {
  const until = siteExpiresAt(site, event);
  return until !== null && until.getTime() < now;
}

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
