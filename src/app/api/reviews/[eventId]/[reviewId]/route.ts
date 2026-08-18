import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Review moderation.
 *
 * DELETE /api/reviews/[eventId]/[reviewId]
 *   Owner deletes their own review.
 *   Admins / event organizers may hard-delete a review.
 *
 * PATCH  /api/reviews/[eventId]/[reviewId]  { is_hidden: boolean }
 *   Admins / event organizers soft-hide (or unhide) a review.
 */

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ eventId: string; reviewId: string }> },
) {
  const { eventId, reviewId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: review } = await supabase
    .from("reviews")
    .select("id, user_id, event_id")
    .eq("id", reviewId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!review) return NextResponse.json({ error: "Review not found" }, { status: 404 });

  // Check whether the caller is an admin or the event organizer.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";

  const { data: event } = await supabase
    .from("events")
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  const isOrganizer = event?.organizer_id === user.id;

  const isOwner = review.user_id === user.id;
  if (!isOwner && !isAdmin && !isOrganizer) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
  if (error) return NextResponse.json({ error: "Could not delete review" }, { status: 500 });

  return NextResponse.json({ success: true });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ eventId: string; reviewId: string }> },
) {
  const { eventId, reviewId } = await params;
  let body: { is_hidden?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";

  const { data: event } = await supabase
    .from("events")
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  const isOrganizer = event.organizer_id === user.id;

  if (!isAdmin && !isOrganizer) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { error } = await supabase
    .from("reviews")
    .update({ is_hidden: Boolean(body.is_hidden) })
    .eq("id", reviewId);
  if (error) return NextResponse.json({ error: "Could not update review" }, { status: 500 });

  return NextResponse.json({ success: true });
}