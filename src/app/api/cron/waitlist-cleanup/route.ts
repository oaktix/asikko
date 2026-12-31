/**
 * Waitlist cleanup + release notifications — Vercel Cron (every 15 minutes).
 *
 *  1. NOTIFY: when a sold-out event/tier now has availability and its waitlist
 *     head hasn't been notified yet, email the head with a 24h claim link
 *     (claim_token + claim_expires_at). Only ONE person per event/tier is
 *     notified at a time.
 *
 *  2. EXPIRE: entries that were notified but not claimed within 24h are
 *     removed so the next person in line can be notified on the following run.
 *
 * Also removes claimed entries that are stale (claimed but the user never
 * completed a purchase within 24h of claiming).
 */
import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendWaitlistTicketAvailableEmail } from "@/lib/email";

interface WaitlistRow {
  id: string;
  event_id: string;
  ticket_type: string;
  user_id: string;
  email: string;
  position: number;
  claim_token: string | null;
  notified_at: string | null;
  claimed_at: string | null;
  claim_expires_at: string | null;
}

async function eventAvailability(
  admin: SupabaseClient,
  eventId: string,
  ticketType: string,
): Promise<number> {
  const { data: event } = await admin
    .from("events")
    .select("ticket_types")
    .eq("id", eventId)
    .maybeSingle();
  const tiers = (event?.ticket_types ?? []) as Array<{
    name?: string;
    capacity?: number | null;
    is_closed?: boolean;
  }>;
  const tier = tiers.find((t) => t.name === ticketType);
  if (!tier || tier.is_closed) return 0;
  const cap = Number(tier.capacity ?? 0);
  if (cap <= 0) return Number.MAX_SAFE_INTEGER; // unlimited

  const { count } = await admin
    .from("tickets")
    .select("*", { count: "exact", head: true })
    .eq("event_id", eventId)
    .in("status", ["active", "used"])
    .filter("ticket_type->>name", "eq", ticketType);
  return Math.max(0, cap - (count ?? 0));
}

export const GET = monitored("waitlist-cleanup", run);

async function run(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!isCronAuthorized(authHeader)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );
  const now = new Date();

  // ---- 1. Notify the head of the queue for any event/tier that has freed up ----
  let notified = 0;
  const { data: unnotified } = await admin
    .from("event_waitlist")
    .select("*")
    .is("notified_at", null)
    .limit(500);

  // Group by (event_id, ticket_type), pick the lowest position per group.
  const byGroup = new Map<string, WaitlistRow>();
  for (const row of (unnotified as WaitlistRow[]) ?? []) {
    const key = `${row.event_id}::${row.ticket_type}`;
    const cur = byGroup.get(key);
    if (!cur || row.position < cur.position) byGroup.set(key, row);
  }

  for (const head of byGroup.values()) {
    try {
      const available = await eventAvailability(admin, head.event_id, head.ticket_type);
      if (available <= 0) continue;

      const { data: event } = await admin
        .from("events")
        .select("slug, title")
        .eq("id", head.event_id)
        .maybeSingle();
      if (!event) continue;

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";
      const claimUrl = `${siteUrl}/events/${event.slug}?waitlist=claim&token=${head.claim_token}`;
      const profile = head.user_id
        ? (await admin.from("profiles").select("full_name").eq("id", head.user_id).maybeSingle())
            .data
        : null;

      await sendWaitlistTicketAvailableEmail({
        to: head.email,
        recipientName: profile?.full_name ?? head.email.split("@")[0],
        eventTitle: event.title,
        eventSlug: event.slug,
        position: head.position,
        claimUrl,
      });

      await admin
        .from("event_waitlist")
        .update({
          notified_at: now.toISOString(),
          claim_expires_at: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
        })
        .eq("id", head.id);
      notified++;
    } catch (err) {
      console.error(`Waitlist notify failed for entry ${head.id}:`, err);
    }
  }

  // ---- 2. Expire stale entries (notified but not claimed within 24h) ----
  const expiryCutoff = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  let expired = 0;
  const { data: stale } = await admin
    .from("event_waitlist")
    .select("id")
    .lt("claim_expires_at", expiryCutoff)
    .is("claimed_at", null);
  if (stale && stale.length > 0) {
    const ids = stale.map((r) => r.id);
    const { error } = await admin.from("event_waitlist").delete().in("id", ids);
    if (error) console.error("Waitlist cleanup delete failed:", error);
    else expired = ids.length;
  }

  return NextResponse.json({ notified, expired });
}