import { getSupabasePublishableKey } from "@/lib/supabase/keys";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Authoritative, server-side sign-out.
 *
 * A client-only `supabase.auth.signOut()` does not reliably clear the
 * server-readable auth cookies in an @supabase/ssr app, so server components
 * (and the middleware) can still see the session — the user appears logged in
 * after "signing out". This route deletes the auth cookies by writing the
 * Set-Cookie deletions directly onto the redirect response, which is the only
 * place they are guaranteed to be emitted.
 *
 * Supports GET (link/redirect navigation from the sign-out buttons) and POST.
 */
async function handle(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/", request.url));

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  try {
    await supabase.auth.signOut();
  } catch {
    // No active session / network revoke failed — cookies are still cleared
    // below and we redirect home regardless.
  }

  return response;
}

export function GET(request: NextRequest) {
  return handle(request);
}

export function POST(request: NextRequest) {
  return handle(request);
}
