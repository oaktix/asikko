/**
 * Shared scan authorization â€” mirrors `src/app/api/tickets/verify/route.ts`
 * EXACTLY: authenticate via the server (session) Supabase client, then allow
 * the event organizer OR a `scanners` row (event_id + staff_id === user.id).
 *
 * Returns the authenticated user + the event row on success, or a NextResponse
 * the caller should return directly (401/403/404).
 */
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";

export interface ScanAuthEvent {
  id: string;
  title: string;
  organizer_id: string;
  start_date: string | null;
  end_date: string | null;
  has_departures: boolean | null;
}

export type ScanAuthResult =
  | { ok: true; user: User; event: ScanAuthEvent }
  | { ok: false; response: NextResponse };

export async function authorizeScan(eventId: string): Promise<ScanAuthResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, title, organizer_id, start_date, end_date, has_departures")
    .eq("id", eventId)
    .single();

  if (eventError || !event) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Event not found" }, { status: 404 }),
    };
  }

  let isAuthorized = event.organizer_id === user.id;

  if (!isAuthorized) {
    const { data: scanner } = await supabase
      .from("scanners")
      .select("id")
      .eq("event_id", eventId)
      .eq("staff_id", user.id)
      .single();
    if (scanner) isAuthorized = true;
  }

  if (!isAuthorized) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You are not authorized to scan for this event" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user, event: event as ScanAuthEvent };
}
