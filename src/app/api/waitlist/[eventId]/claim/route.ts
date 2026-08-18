import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Claim a released waitlist spot using the token from the notification email.
 *
 * POST /api/waitlist/[eventId]/claim  { token }
 *   → { success, slug }  (front-end redirects to the event/checkout)
 *
 * Marks claimed_at so the cron won't hand the spot to the next person during
 * the 24h claim window.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.token) {
    return NextResponse.json({ error: "Missing claim token" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: entry } = await supabase
    .from("event_waitlist")
    .select("id, user_id, claim_token, claimed_at, claim_expires_at, ticket_type")
    .eq("event_id", eventId)
    .eq("claim_token", body.token)
    .maybeSingle();

  if (!entry) return NextResponse.json({ error: "Invalid claim link" }, { status: 404 });

  // The link is tied to the user it was emailed to.
  if (entry.user_id !== user.id) {
    return NextResponse.json({ error: "This claim link is not for your account" }, { status: 403 });
  }

  // Already claimed is fine (idempotent); expired links are rejected.
  if (entry.claimed_at) {
    return NextResponse.json({ success: true });
  }
  if (entry.claim_expires_at && new Date(entry.claim_expires_at) < new Date()) {
    return NextResponse.json({ error: "This claim has expired" }, { status: 410 });
  }

  const { error } = await supabase
    .from("event_waitlist")
    .update({ claimed_at: new Date().toISOString() })
    .eq("id", entry.id);

  if (error) return NextResponse.json({ error: "Could not claim spot" }, { status: 500 });

  return NextResponse.json({ success: true });
}