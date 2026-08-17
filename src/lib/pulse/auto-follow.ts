/**
 * Asikko Pulse — auto-follow at checkout (opt-out).
 *
 * After a buyer's tickets are confirmed we follow the event organizer on their
 * behalf, with `source='checkout'`, UNLESS the buyer has opted out via
 * profiles.email_notifications.auto_follow_organizers === false (missing → true).
 *
 * This must NEVER break ticket issuance — every path is wrapped in try/catch and
 * inserts are idempotent (`on conflict do nothing`).
 *
 * The passed client must be a SERVICE-ROLE Supabase client (bypasses RLS), since
 * webhooks/checkout run without the buyer's session.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export async function autoFollowOrganizer(
  // Service-role client. Typed loosely (`any` generics) so callers that build
  // their own client via @supabase/supabase-js or adminSupabase() all satisfy it.
  supabase: SupabaseClient,
  buyerId: string | null | undefined,
  organizerId: string | null | undefined,
): Promise<void> {
  try {
    if (!buyerId || !organizerId || buyerId === organizerId) return;

    // Opt-out check: missing flag → auto-follow ON.
    const { data: profile } = await supabase
      .from("profiles")
      .select("email_notifications")
      .eq("id", buyerId)
      .maybeSingle();

    const prefs = (profile as { email_notifications?: Record<string, unknown> } | null)
      ?.email_notifications;
    if (prefs && prefs.auto_follow_organizers === false) return;

    const { error } = await supabase
      .from("follows")
      .upsert(
        { follower_id: buyerId, organizer_id: organizerId, source: "checkout" },
        { onConflict: "follower_id,organizer_id", ignoreDuplicates: true },
      );
    if (error) {
      console.error("Auto-follow upsert error:", error);
    }
  } catch (err) {
    // Never break ticket issuance.
    console.error("autoFollowOrganizer failed (non-fatal):", err);
  }
}
