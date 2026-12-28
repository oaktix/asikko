import { getSupabasePublishableKey } from "@/lib/supabase/keys";
import { createBrowserClient } from '@supabase/ssr'

function getValidUrl(url?: string) {
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    return url;
  }
  return 'https://placeholder.supabase.co';
}

export function createClient() {
  return createBrowserClient(
    getValidUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    getSupabasePublishableKey()
  )
}
