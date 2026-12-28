import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import type { EventRow } from "@/lib/checkout/quote";

/** The signed-in user and event, only when they own it (or are an admin). */
export async function getOwnedEvent(eventId: string): Promise<{ userId: string; email: string; event: EventRow } | null> {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return null;
  const admin = adminSupabase();
  const { data: event } = await admin.from("events").select("*").eq("id", eventId).is("deleted_at", null).maybeSingle();
  if (!event) return null;
  if (event.organizer_id !== user.id) {
    const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "admin" && profile?.role !== "super_admin") return null;
  }
  return { userId: user.id, email: user.email ?? "", event };
}
