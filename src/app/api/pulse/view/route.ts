import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Asikko Pulse — record a recently-viewed event impression.
 *
 * POST { eventId } → 204
 *
 * Append-only. Uses the session-bound client so the event_views RLS insert
 * policy (own user_id, or anon) applies. Never errors the client: any failure
 * still returns 204 so the fire-and-forget caller is undisturbed.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  try {
    let body: { eventId?: string };
    try {
      body = await req.json();
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    const eventId = body.eventId;
    if (!eventId || typeof eventId !== "string" || !UUID_RE.test(eventId)) {
      return new NextResponse(null, { status: 204 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Record with the user's id when logged in; anonymous impression otherwise.
    await supabase
      .from("event_views")
      .insert({ user_id: user?.id ?? null, event_id: eventId });
  } catch (err) {
    console.error("⚠ pulse/view failed:", err);
  }

  return new NextResponse(null, { status: 204 });
}
