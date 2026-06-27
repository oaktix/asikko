import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Asikko Pulse — follow / unfollow an organizer.
 *
 * POST { organizerId, action?: 'follow' | 'unfollow' | 'toggle' }
 *   → { following: boolean, followerCount: number }
 * GET  ?organizerId=...  (hydration helper)
 *   → { following: boolean, followerCount: number }
 *
 * Auth via the server (session-bound) client so RLS owner policies apply.
 * Only `vendor` profiles are followable; self-follow is rejected.
 */

async function followerCount(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizerId: string,
): Promise<number> {
  const { data } = await supabase.rpc("follower_count", { p_organizer_id: organizerId });
  return Number(data) || 0;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const organizerId = searchParams.get("organizerId");
  if (!organizerId) {
    return NextResponse.json({ error: "organizerId is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let following = false;
  if (user) {
    const { data } = await supabase.rpc("is_following", {
      p_follower: user.id,
      p_organizer: organizerId,
    });
    following = !!data;
  }

  const count = await followerCount(supabase, organizerId);
  return NextResponse.json({ following, followerCount: count });
}

export async function POST(req: Request) {
  let body: { organizerId?: string; action?: "follow" | "unfollow" | "toggle" };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizerId = body.organizerId;
  const action = body.action ?? "toggle";
  if (!organizerId) {
    return NextResponse.json({ error: "organizerId is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Reject self-follow.
  if (user.id === organizerId) {
    return NextResponse.json({ error: "You cannot follow yourself" }, { status: 400 });
  }

  // Validate the target is a real vendor profile.
  const { data: target } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", organizerId)
    .eq("role", "vendor")
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "Organizer not found" }, { status: 404 });
  }

  // Resolve the desired end state.
  let shouldFollow: boolean;
  if (action === "follow") {
    shouldFollow = true;
  } else if (action === "unfollow") {
    shouldFollow = false;
  } else {
    const { data: isFollowing } = await supabase.rpc("is_following", {
      p_follower: user.id,
      p_organizer: organizerId,
    });
    shouldFollow = !isFollowing;
  }

  if (shouldFollow) {
    const { error } = await supabase
      .from("follows")
      .upsert(
        { follower_id: user.id, organizer_id: organizerId, source: "manual" },
        { onConflict: "follower_id,organizer_id", ignoreDuplicates: true },
      );
    if (error) {
      console.error("Follow insert error:", error);
      return NextResponse.json({ error: "Could not follow" }, { status: 500 });
    }
  } else {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("organizer_id", organizerId);
    if (error) {
      console.error("Unfollow delete error:", error);
      return NextResponse.json({ error: "Could not unfollow" }, { status: 500 });
    }
  }

  const count = await followerCount(supabase, organizerId);
  return NextResponse.json({ following: shouldFollow, followerCount: count });
}
