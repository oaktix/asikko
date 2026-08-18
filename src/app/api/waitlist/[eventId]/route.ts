import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";

/**
 * Attendee waitlist for sold-out paid events.
 *
 * GET    /api/waitlist/[eventId]              → my entries + positions
 * POST   /api/waitlist/[eventId]  { ticket_type? }   → join
 * DELETE /api/waitlist/[eventId]  { ticket_type? }   → leave
 *
 * Claiming is handled by POST /api/waitlist/[eventId]/claim (token from email).
 */

async function soldOut(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  ticketType?: string,
): Promise<boolean> {
  const { data: event } = await supabase
    .from("events")
    .select("ticket_types")
    .eq("id", eventId)
    .maybeSingle();
  const tiers = (event?.ticket_types ?? []) as Array<{
    name?: string;
    capacity?: number | null;
    is_closed?: boolean;
  }>;
  const relevant = ticketType ? tiers.filter((t) => t.name === ticketType) : tiers;
  if (relevant.length === 0) return true;

  let allFull = true;
  for (const tier of relevant) {
    const cap = Number(tier.capacity ?? 0);
    if (tier.is_closed || (cap > 0 && cap <= 0)) {
      // closed tier counts as full
      continue;
    }
    if (cap <= 0) {
      // unlimited capacity → never sold out
      return false;
    }
    const { count } = await supabase
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId)
      .in("status", ["active", "used"])
      .filter("ticket_type->>name", "eq", tier.name);
    if ((count ?? 0) < cap) {
      allFull = false;
      break;
    }
  }
  return allFull;
}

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

  const { data, error } = await supabase
    .from("event_waitlist")
    .select("id, ticket_type, position, notified_at, claimed_at, created_at")
    .eq("event_id", eventId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entries: data ?? [] });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  let body: { ticket_type?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const ticketType = body.ticket_type ?? "General";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: event } = await supabase
    .from("events")
    .select("id, enable_waitlist, title, slug")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  if (!event.enable_waitlist) {
    return NextResponse.json({ error: "This event does not have a waitlist" }, { status: 400 });
  }

  // Only join when sold out (or when the specific tier is closed).
  if (!(await soldOut(supabase, eventId, ticketType))) {
    return NextResponse.json(
      { error: "Tickets are still available — grab one now", available: true },
      { status: 409 },
    );
  }

  // Already on the list?
  const { data: existing } = await supabase
    .from("event_waitlist")
    .select("id, position")
    .eq("event_id", eventId)
    .eq("ticket_type", ticketType)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ position: existing.position, alreadyJoined: true });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email")
    .eq("id", user.id)
    .maybeSingle();

  const { data: position } = await supabase.rpc("waitlist_next_position", {
    p_event_id: eventId,
    p_ticket_type: ticketType,
  });

  const { data: entry, error } = await supabase
    .from("event_waitlist")
    .insert({
      event_id: eventId,
      ticket_type: ticketType,
      user_id: user.id,
      email: profile?.email ?? "",
      position: Number(position ?? 1),
      claim_token: randomUUID(),
    })
    .select("id, position, ticket_type")
    .single();

  if (error) {
    console.error("Waitlist join error:", error);
    if (error.code === "23505") {
      const { data: dup } = await supabase
        .from("event_waitlist")
        .select("position")
        .eq("event_id", eventId)
        .eq("ticket_type", ticketType)
        .eq("user_id", user.id)
        .maybeSingle();
      return NextResponse.json({ position: dup?.position ?? 1, alreadyJoined: true });
    }
    return NextResponse.json({ error: "Could not join waitlist" }, { status: 500 });
  }

  return NextResponse.json({ position: entry.position, alreadyJoined: false }, { status: 201 });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  let body: { ticket_type?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let query = supabase
    .from("event_waitlist")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", user.id);
  if (body.ticket_type) query = query.eq("ticket_type", body.ticket_type);

  const { error } = await query;
  if (error) return NextResponse.json({ error: "Could not leave waitlist" }, { status: 500 });
  return NextResponse.json({ success: true });
}