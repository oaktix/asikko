import { getSupabasePublishableKey } from "@/lib/supabase/keys";
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

function getValidUrl(url?: string) {
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    return url;
  }
  return 'https://placeholder.supabase.co';
}

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    getValidUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    getSupabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  )
}
