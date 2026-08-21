/**
 * Admin realtime-refresh helper.
 *
 * The admin list pages keep a Supabase realtime subscription so table changes
 * appear live. On every change they re-fetched the data — but they did it with
 * the browser/anon client, which is subject to RLS. For `transactions` there
 * was no admin RLS policy at all, so the re-query returned zero rows and wiped
 * the ledger on any change.
 *
 * This routes realtime refreshes through /api/admin/refresh, which re-runs the
 * same queries server-side with the service role (bypasses RLS) and returns the
 * authoritative rows.
 */
export type AdminListUrl = "vendors" | "events" | "transactions" | "professionals";

export async function fetchAdminList(url: AdminListUrl): Promise<unknown[]> {
  try {
    const res = await fetch(`/api/admin/refresh?url=${encodeURIComponent(url)}`);
    if (!res.ok) {
      console.error(`Admin refresh failed for ${url}: ${res.status}`);
      return [];
    }
    const json = await res.json();
    return (json.data as unknown[]) ?? [];
  } catch (err) {
    console.error(`Admin refresh error for ${url}:`, err);
    return [];
  }
}