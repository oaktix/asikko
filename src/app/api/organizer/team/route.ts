import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap, findUserIdByEmail } from "@/lib/admin/users";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Organizer team (scanner staff) management.
 *
 * GET    → scanner rows for the caller's events, staff emails resolved from
 *          auth.users via buildEmailMap (profiles has no email column).
 * POST   → add a staff member by email (+event). Resolves the account via
 *          findUserIdByEmail, guards duplicates/ownership, inserts the scanner,
 *          and upgrades role user→staff server-side (a client-side RLS update
 *          of someone else's profile can never succeed).
 * DELETE → revoke a scanner row the caller owns.
 *
 * All writes go through the service role AFTER verifying ownership against the
 * authenticated vendor.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "vendor") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { supabase, userId: user.id };
}

async function getOrganizerEventIds(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const { data: events } = await supabase
    .from("events")
    .select("id")
    .eq("organizer_id", userId);
  return ((events ?? []) as { id: string }[]).map((e) => e.id);
}

export async function GET() {
  const ctx = await requireVendor();
  if ("error" in ctx && ctx.error) return ctx.error;

  const admin = adminSupabase();
  const eventIds = await getOrganizerEventIds(ctx.supabase, ctx.userId);
  if (eventIds.length === 0) return NextResponse.json({ scanners: [] });

  const { data: rows, error } = await admin
    .from("scanners")
    .select(`
      id,
      staff_id,
      event_id,
      profiles:staff_id (
        id,
        full_name
      ),
      events:event_id (
        title
      )
    `)
    .in("event_id", eventIds);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const emailById = await buildEmailMap();
  const scanners = ((rows ?? []) as unknown as Array<{
    id: string;
    staff_id: string;
    event_id: string;
    profiles?: { id?: string; full_name?: string | null } | null;
    events?: { title?: string | null } | null;
  }>).map((s) => ({
    id: s.id,
    staff_id: s.staff_id,
    event_id: s.event_id,
    full_name: s.profiles?.full_name ?? null,
    email: s.profiles?.id ? emailById.get(s.profiles.id) ?? null : null,
    event_title: s.events?.title ?? null,
  }));

  return NextResponse.json({ scanners });
}

export async function POST(req: Request) {
  const ctx = await requireVendor();
  if ("error" in ctx && ctx.error) return ctx.error;

  let body: { email?: string; eventId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const eventId = String(body.eventId ?? "").trim();

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid staff email address." }, { status: 400 });
  }
  if (!UUID_RE.test(eventId)) {
    return NextResponse.json({ error: "Select an event." }, { status: 400 });
  }

  const admin = adminSupabase();

  // Event must belong to the caller.
  const ownedIds = await getOrganizerEventIds(ctx.supabase, ctx.userId);
  if (!ownedIds.includes(eventId)) {
    return NextResponse.json({ error: "That event is not one of yours." }, { status: 403 });
  }

  // Resolve the account by email via auth.users (profiles has no email column).
  const uid = await findUserIdByEmail(email);
  if (!uid) {
    return NextResponse.json(
      {
        error:
          "No user account found with this email. Please ask your staff member to register on ASIKKO first.",
      },
      { status: 404 }
    );
  }

  const { data: profileRow } = await admin
    .from("profiles")
    .select("full_name, role")
    .eq("id", uid)
    .maybeSingle();

  // Already assigned to this event?
  const { data: existing } = await admin
    .from("scanners")
    .select("id")
    .eq("staff_id", uid)
    .eq("event_id", eventId)
    .maybeSingle();
  if (existing) {
    return NextResponse.json(
      { error: "This staff member is already assigned to scan tickets for the selected event." },
      { status: 409 }
    );
  }

  const { error: insertError } = await admin.from("scanners").insert({
    staff_id: uid,
    event_id: eventId,
    assigned_by: ctx.userId,
  });
  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  // Upgrade regular users to staff so they reach the Scan dashboard.
  if ((profileRow?.role as string | undefined) === "user") {
    await admin.from("profiles").update({ role: "staff" }).eq("id", uid);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const ctx = await requireVendor();
  if ("error" in ctx && ctx.error) return ctx.error;

  let body: { scannerId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const scannerId = String(body.scannerId ?? "");
  if (!UUID_RE.test(scannerId)) {
    return NextResponse.json({ error: "Invalid scanner id." }, { status: 400 });
  }

  const admin = adminSupabase();
  const ownedIds = await getOrganizerEventIds(ctx.supabase, ctx.userId);
  if (ownedIds.length === 0) {
    return NextResponse.json({ error: "Nothing to remove." }, { status: 404 });
  }

  const { data: row } = await admin
    .from("scanners")
    .select("id, event_id")
    .eq("id", scannerId)
    .maybeSingle();

  if (!row || !ownedIds.includes((row as { event_id: string }).event_id)) {
    return NextResponse.json({ error: "Scanner assignment not found." }, { status: 404 });
  }

  const { error } = await admin.from("scanners").delete().eq("id", scannerId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
