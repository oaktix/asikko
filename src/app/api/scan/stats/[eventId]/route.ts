import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Live check-in stats — organizer-facing dashboard snapshot.
 *
 * GET /api/scan/stats/[eventId]
 *   → {
 *       capacity, checked_in, remaining, rate,
 *       by_type: [{ ticket_type, sold, checked_in, remaining }]
 *     }
 *
 * Auth: event organizer or an assigned scanner (same rule as the verify route).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  if (!process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "Backend not configured" }, { status: 500 });
  }
  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: event } = await admin
    .from("events")
    .select("organizer_id, ticket_types, max_attendees")
    .eq("id", eventId)
    .single();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  let isAuthorized = event.organizer_id === user.id;
  if (!isAuthorized) {
    const { data: scanner } = await admin
      .from("scanners")
      .select("id")
      .eq("event_id", eventId)
      .eq("staff_id", user.id)
      .maybeSingle();
    if (scanner) isAuthorized = true;
  }
  if (!isAuthorized) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const tiers = (event.ticket_types ?? []) as Array<{
    name?: string;
    capacity?: number | null;
    is_closed?: boolean;
  }>;

  const { count: checkedIn } = await admin
    .from("check_in_audit")
    .select("ticket_id", { count: "exact", head: true })
    .eq("event_id", eventId);

  const byType: Array<{ ticket_type: string; sold: number; checked_in: number; remaining: number }> = [];
  let capacity = Number(event.max_attendees ?? 0);
  let totalSold = 0;

  for (const tier of tiers) {
    const tierCap = Number(tier.capacity ?? 0);
    if (tierCap > 0) capacity = capacity === 0 ? tierCap : capacity;
    const { count: sold } = await admin
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId)
      .in("status", ["active", "used"])
      .filter("ticket_type->>name", "eq", tier.name);
    totalSold += sold ?? 0;

    let tierChecked = 0;
    if (sold && sold > 0) {
      const { data: checkedTickets } = await admin
        .from("check_in_audit")
        .select("ticket_id")
        .eq("event_id", eventId);
      const ticketIds = new Set((checkedTickets ?? []).map((r) => r.ticket_id));
      // Count distinct tickets checked in for this tier by joining sold ticket codes.
      const { data: soldRows } = await admin
        .from("tickets")
        .select("id")
        .eq("event_id", eventId)
        .in("status", ["active", "used"])
        .filter("ticket_type->>name", "eq", tier.name);
      tierChecked = (soldRows ?? []).filter((t) => ticketIds.has(t.id)).length;
    }

    const tierCapForRemaining = tierCap > 0 ? tierCap : (capacity > 0 ? capacity : null);
    byType.push({
      ticket_type: tier.name ?? "General",
      sold: sold ?? 0,
      checked_in: tierChecked,
      remaining: tierCapForRemaining === null ? -1 : Math.max(0, tierCapForRemaining - (sold ?? 0)),
    });
  }

  const remaining = capacity > 0 ? Math.max(0, capacity - totalSold) : -1;
  const rate = totalSold > 0 ? Math.round(((checkedIn ?? 0) / totalSold) * 100) : 0;

  // Recent check-in feed (last 15) — attendee name + tier + when + source.
  const { data: recentRows } = await admin
    .from("check_in_audit")
    .select("ticket_id, scanned_at, source, created_at, tickets(holder_name, ticket_type)")
    .eq("event_id", eventId)
    .order("scanned_at", { ascending: false })
    .limit(15);
  const recent = (recentRows ?? []).map((r) => {
    const t = r.tickets as unknown as { holder_name?: string | null; ticket_type?: { name?: string } | null } | null;
    return {
      name: t?.holder_name ?? "Guest",
      ticket_type: (t?.ticket_type as { name?: string } | null)?.name ?? "General",
      source: r.source ?? "online",
      scanned_at: r.scanned_at ?? r.created_at ?? null,
    };
  });

  return NextResponse.json({
    capacity: capacity > 0 ? capacity : null,
    sold: totalSold,
    checked_in: checkedIn ?? 0,
    remaining,
    rate,
    by_type: byType,
    recent,
  });
}