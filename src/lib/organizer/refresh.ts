/**
 * Organizer realtime-refresh helper.
 *
 * Mirrors src/lib/admin/refresh.ts: the organizer attendees page keeps a
 * Supabase realtime subscription so registration-status changes appear live.
 * On every change it re-fetches via /api/organizer/refresh, which re-runs the
 * queries server-side with the service role (bypasses RLS) and returns the
 * authoritative, email-enriched rows. Re-querying with the browser/anon client
 * is subject to RLS and can silently drop rows.
 *
 * Returns null when the refresh fails so callers can keep their current rows
 * instead of wiping the table on a transient error.
 */
export async function fetchOrganizerAttendees(): Promise<unknown[] | null> {
  try {
    const res = await fetch("/api/organizer/refresh");
    if (!res.ok) {
      console.error(`Organizer refresh failed: ${res.status}`);
      return null;
    }
    const json = await res.json();
    return (json.data as unknown[]) ?? [];
  } catch (err) {
    console.error("Organizer refresh error:", err);
    return null;
  }
}
