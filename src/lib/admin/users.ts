import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Admin user row: a profile enriched with the account email from auth.users.
 * `profiles` has no email column — emails live in Supabase auth, which is only
 * readable with the service-role key. Hence this server-only helper.
 */
export interface AdminUserRow {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: string | null;
}

/** Build an id -> email map from auth.users, paging through all users. */
export async function buildEmailMap(): Promise<Map<string, string>> {
  const admin = adminSupabase();
  const emailById = new Map<string, string>();
  const perPage = 1000;
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;
    for (const u of data.users) if (u.email) emailById.set(u.id, u.email);
    if (data.users.length < perPage) break;
    page++;
    if (page > 50) break; // safety cap (~50k users)
  }
  return emailById;
}

/** All profiles, ordered by name, each merged with its auth email. */
export async function getUsersWithEmails(): Promise<AdminUserRow[]> {
  const admin = adminSupabase();
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, phone, role")
    .order("full_name", { ascending: true });

  const emailById = await buildEmailMap();

  return (profiles ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name ?? null,
    phone: p.phone ?? null,
    role: p.role ?? null,
    email: emailById.get(p.id) ?? null,
  }));
}

/** Look up an auth user id by email (case-insensitive). Null if no such account. */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = adminSupabase();
  const target = email.trim().toLowerCase();
  const perPage = 1000;
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => u.email?.toLowerCase() === target);
    if (match) return match.id;
    if (data.users.length < perPage) break;
    page++;
    if (page > 50) break;
  }
  return null;
}
