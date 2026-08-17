/**
 * POST /api/notifications/read  (auth-gated)
 * Body: { id }  — mark a single in-app notification read.
 *
 * Used by the `notification_ack` sync handler (offline acks queue + drain).
 * Updates `notifications.read_at` under the owner's RLS (the user can only
 * update their own rows). Idempotent: re-acking an already-read notification
 * is a harmless no-op; a missing/foreign row updates zero rows and 404s so the
 * queue can drop it as invalid.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const id: string | undefined = body?.id;
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // RLS scopes this to the owner; the explicit user_id filter is defence in
  // depth. `select` lets us tell "updated" from "no such row of mine".
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: "Could not mark read" }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
