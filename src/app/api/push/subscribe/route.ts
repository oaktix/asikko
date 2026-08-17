import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/push/subscribe
 * Body: a serialized PushSubscription { endpoint, keys: { p256dh, auth } }.
 *
 * Upserts the subscription for the authenticated user (endpoint is unique).
 * The mutation runs through the session client so RLS owner policies apply.
 */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    let body: {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      platform?: string;
    };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const endpoint = body.endpoint?.trim();
    const p256dh = body.keys?.p256dh;
    const auth = body.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "endpoint, keys.p256dh and keys.auth are required" },
        { status: 400 },
      );
    }

    const userAgent = req.headers.get("user-agent") ?? null;
    const nowIso = new Date().toISOString();

    // Upsert keyed on the unique endpoint. Re-subscribing the same endpoint
    // (e.g. another login on the same device) updates the owner + refreshes
    // last_seen_at rather than failing on the unique constraint.
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: user.id,
          endpoint,
          p256dh,
          auth,
          user_agent: userAgent,
          platform: body.platform ?? null,
          last_seen_at: nowIso,
        },
        { onConflict: "endpoint" },
      );

    if (error) {
      console.error("Push subscribe: upsert failed:", error.message);
      return NextResponse.json({ error: "Could not save subscription" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Push subscribe error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
