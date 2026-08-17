import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Service-role Supabase client (bypasses RLS). Use ONLY in trusted server
 * contexts (webhooks, cron, admin/privileged routes). Never expose to the client.
 *
 * Fails loudly when the service-role key is absent rather than silently falling
 * back to the anon key — a silent fallback makes RLS-protected reads return zero
 * rows (e.g. the Amplify dashboard tables) while public tables still read, which
 * surfaces as a partially-broken dashboard that is very hard to diagnose.
 */
export const adminSupabase = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      'adminSupabase: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. ' +
        'Refusing to fall back to the anon key (would silently break RLS-protected reads).'
    );
  }
  return createSupabaseClient(url, serviceKey);
};
