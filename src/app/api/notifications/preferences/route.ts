import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/notifications/preferences
 *
 * GET  — returns the authenticated user's notification_preferences row,
 *        creating a defaults row when absent.
 * PUT/POST — upserts categories / quiet_hours / critical_bypass / channels.
 *
 * Auth-gated; runs through the session client so RLS owner policies apply.
 */

const DEFAULT_QUIET_HOURS = { start: "22:00", end: "07:00", tz: null as string | null };
const DEFAULT_CHANNELS = { push: true, email: true };

interface PrefsRow {
  user_id: string;
  categories: Record<string, unknown>;
  quiet_hours: { start?: string | null; end?: string | null; tz?: string | null };
  critical_bypass: boolean;
  channels: Record<string, unknown>;
  updated_at: string;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const { data: existing } = await supabase
      .from("notification_preferences")
      .select("user_id, categories, quiet_hours, critical_bypass, channels, updated_at")
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ preferences: existing as PrefsRow });
    }

    // Create defaults on first read so the client always has a stable row.
    const defaults = {
      user_id: user.id,
      categories: {},
      quiet_hours: DEFAULT_QUIET_HOURS,
      critical_bypass: false,
      channels: DEFAULT_CHANNELS,
    };
    const { data: created, error } = await supabase
      .from("notification_preferences")
      .upsert(defaults, { onConflict: "user_id" })
      .select("user_id, categories, quiet_hours, critical_bypass, channels, updated_at")
      .maybeSingle();

    if (error) {
      // Non-fatal — return the in-memory defaults so the UI still works.
      console.error("Preferences GET: defaults upsert failed:", error.message);
      return NextResponse.json({ preferences: { ...defaults, updated_at: new Date().toISOString() } });
    }

    return NextResponse.json({ preferences: created ?? defaults });
  } catch (err) {
    console.error("Preferences GET error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}

async function upsertPreferences(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: {
    categories?: Record<string, unknown>;
    quiet_hours?: { start?: string | null; end?: string | null; tz?: string | null };
    critical_bypass?: boolean;
    channels?: Record<string, unknown>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Merge over any existing row so partial updates never clobber other fields.
  const { data: existing } = await supabase
    .from("notification_preferences")
    .select("categories, quiet_hours, critical_bypass, channels")
    .eq("user_id", user.id)
    .maybeSingle();

  const merged = {
    user_id: user.id,
    categories: body.categories ?? existing?.categories ?? {},
    quiet_hours: body.quiet_hours ?? existing?.quiet_hours ?? DEFAULT_QUIET_HOURS,
    critical_bypass:
      typeof body.critical_bypass === "boolean"
        ? body.critical_bypass
        : (existing?.critical_bypass ?? false),
    channels: body.channels ?? existing?.channels ?? DEFAULT_CHANNELS,
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error } = await supabase
    .from("notification_preferences")
    .upsert(merged, { onConflict: "user_id" })
    .select("user_id, categories, quiet_hours, critical_bypass, channels, updated_at")
    .maybeSingle();

  if (error) {
    console.error("Preferences upsert failed:", error.message);
    return NextResponse.json({ error: "Could not save preferences" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, preferences: saved });
}

export async function PUT(req: Request) {
  try {
    return await upsertPreferences(req);
  } catch (err) {
    console.error("Preferences PUT error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    return await upsertPreferences(req);
  } catch (err) {
    console.error("Preferences POST error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
