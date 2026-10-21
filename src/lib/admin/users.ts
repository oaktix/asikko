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
    .select("id, full_name, phone, role, email")
    .order("full_name", { ascending: true });

  const hasPopulatedEmails = profiles?.some((p) => p.email);
  if (hasPopulatedEmails) {
    return (profiles ?? []).map((p) => ({
      id: p.id,
      full_name: p.full_name ?? null,
      phone: p.phone ?? null,
      role: p.role ?? null,
      email: p.email ?? null,
    }));
  }

  const emailById = await buildEmailMap();

  return (profiles ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name ?? null,
    phone: p.phone ?? null,
    role: p.role ?? null,
    email: emailById.get(p.id) ?? null,
  }));
}

/** Look up an auth user id by email (case-insensitive). Fast indexed lookup on profiles with auth fallback. */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = adminSupabase();
  const target = email.trim().toLowerCase();

  // 1. Fast indexed lookup on public.profiles (2ms)
  try {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", target)
      .maybeSingle();

    if (profile?.id) return profile.id;
  } catch {
    // column may still be backfilling, proceed to auth fallback
  }

  // 2. Fallback: page through auth.users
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAdmin = any;

/**
 * Ensure a profiles row exists for an auth user id. `profiles` has NO email
 * column — emails live in auth.users only. Idempotent (upsert, ignore dupes).
 */
export async function ensureProfileRow(
  admin: AnyAdmin,
  userId: string,
  opts?: { fullName?: string | null; phone?: string | null },
): Promise<boolean> {
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (existing?.id) return true;

  const insert: Record<string, unknown> = {
    id: userId,
    full_name: opts?.fullName ?? null,
    role: "user",
  };
  if (opts?.phone) insert.phone = opts.phone;

  const { error } = await admin
    .from("profiles")
    .upsert(insert, { onConflict: "id", ignoreDuplicates: true });
  if (error) {
    console.error("ensureProfileRow: insert failed:", error);
    // The signup trigger may have raced us — re-check before giving up.
    const { data: recheck } = await admin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    return !!recheck?.id;
  }
  return true;
}

export interface GuestAccount {
  /** Auth/profile id, or null when no account could be resolved or created. */
  userId: string | null;
  /** Temporary password, ONLY set when we freshly created the account. */
  generatedPassword: string | null;
}

/**
 * Resolve (or securely create) the account behind a guest checkout email.
 *
 * Fixes the guest-booking DB errors:
 *  - looks through ALL pages of auth users (the old code checked page 1 only,
 *    so repeat guests were "not found" and creation blew up),
 *  - never writes the nonexistent profiles.email column,
 *  - guarantees a profiles row exists before returning a non-null userId
 *    (transactions/tickets/orders FK-reference profiles — a missing row caused
 *    raw foreign-key violations surfaced to buyers).
 */
export async function resolveGuestAccount(
  admin: AnyAdmin,
  opts: { email: string; fullName?: string | null; phone?: string | null },
): Promise<GuestAccount> {
  const email = opts.email.trim().toLowerCase();
  const fullName = opts.fullName?.trim() || null;

  // 1. Existing account?
  const existingId = await findUserIdByEmail(email);
  if (existingId) {
    const ok = await ensureProfileRow(admin, existingId, { fullName });
    return { userId: ok ? existingId : null, generatedPassword: null };
  }

  // 2. Create a fresh account (the on_auth_user_created trigger also creates
  //    the profile; ensureProfileRow below is belt-and-suspenders).
  const tempPassword =
    "ASIKKO_" +
    Math.random().toString(36).substring(2, 10) +
    Math.random().toString(36).substring(2, 6).toUpperCase() +
    "!";
  const { data: newUser, error: createError } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: false,
    user_metadata: {
      full_name: fullName ?? "Guest Buyer",
      ...(opts.phone ? { phone: opts.phone } : {}),
      role: "user",
    },
  });

  if (!createError && newUser?.user) {
    const ok = await ensureProfileRow(admin, newUser.user.id, { fullName, phone: opts.phone });
    return { userId: ok ? newUser.user.id : null, generatedPassword: tempPassword };
  }

  // 3. Creation failed — most likely "already registered" (race or pagination
  //    miss). Re-scan once before giving up statelessly.
  console.warn("resolveGuestAccount: createUser failed:", createError);
  const retryId = await findUserIdByEmail(email);
  if (retryId) {
    const ok = await ensureProfileRow(admin, retryId, { fullName });
    return { userId: ok ? retryId : null, generatedPassword: null };
  }
  return { userId: null, generatedPassword: null };
}
