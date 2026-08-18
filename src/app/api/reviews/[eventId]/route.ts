import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Event reviews — public read + verified-attendee write.
 *
 * GET  /api/reviews/[eventId]
 *   → { reviews: [...], summary: { avg_rating, review_count } }
 *
 * POST /api/reviews/[eventId]  { rating: 1..5, body?: string }
 *   → { review }  (requires a verified ticket AND the event must have started)
 */

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  if (!eventId) return NextResponse.json({ error: "Missing eventId" }, { status: 400 });

  const supabase = await createClient();

  const [reviewsRes, summaryRes] = await Promise.all([
    supabase
      .from("reviews")
      .select("id, rating, body, created_at, user_id, profiles(full_name, avatar_url)")
      .eq("event_id", eventId)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false }),
    supabase.from("event_rating_summary").select("*").eq("event_id", eventId).maybeSingle(),
  ]);

  return NextResponse.json({
    reviews: reviewsRes.data ?? [],
    summary: summaryRes.data ?? { avg_rating: null, review_count: 0 },
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  let body: { rating?: number; body?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Rating must be an integer between 1 and 5" }, { status: 400 });
  }
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (text.length > 2000) {
    return NextResponse.json({ error: "Review is too long (max 2000 characters)" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  // Event must exist.
  const { data: event } = await supabase
    .from("events")
    .select("id, end_date")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  // Verified attendee check: owns a live/used ticket for this event AND the
  // event has started OR the ticket was scanned at the door.
  const { data: tickets } = await supabase
    .from("tickets")
    .select("scanned_at")
    .eq("event_id", eventId)
    .in("status", ["active", "used"])
    .or(`buyer_id.eq.${user.id},holder_id.eq.${user.id}`);

  const ownsTicket = Array.isArray(tickets) && tickets.length > 0;
  const eventStarted = event.end_date ? new Date(event.end_date) < new Date() : false;
  const wasScanned = Array.isArray(tickets) && tickets.some((t) => !!t.scanned_at);
  if (!ownsTicket) {
    return NextResponse.json({ error: "Only ticket holders can review this event" }, { status: 403 });
  }
  if (!eventStarted && !wasScanned) {
    return NextResponse.json(
      { error: "Reviews unlock once the event has started" },
      { status: 403 },
    );
  }

  // One review per user per event.
  const { data: existing } = await supabase
    .from("reviews")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ error: "You have already reviewed this event" }, { status: 409 });
  }

  const { data: review, error } = await supabase
    .from("reviews")
    .insert({
      event_id: eventId,
      user_id: user.id,
      rating,
      comment: text || null,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Review insert error:", error);
    if (error.code === "23505") {
      return NextResponse.json({ error: "You have already reviewed this event" }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not submit review" }, { status: 500 });
  }

  return NextResponse.json({ review }, { status: 201 });
}