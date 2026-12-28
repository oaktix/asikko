import { getSupabasePublishableKey } from "@/lib/supabase/keys";
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { subdomainFromHost } from '@/lib/sites/domain'

const originCache = new Map<string, { origins: string[]; until: number }>()

/** Websites allowed to frame an embed. Cached for a minute per instance. */
async function embedOrigins(id: string): Promise<string[]> {
  const hit = originCache.get(id)
  if (hit && hit.until > Date.now()) return hit.origins
  let origins: string[] = []
  try {
    const res = await fetch(`${getValidUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)}/rest/v1/rpc/embed_origins`, {
      method: 'POST',
      headers: { apikey: getSupabasePublishableKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: id }),
    })
    if (!res.ok) return []
    origins = ((await res.json()) as string[] | null) ?? []
  } catch {
    return [] // Fail closed: the host page keeps its fallback link.
  }
  if (originCache.size > 500) originCache.clear()
  originCache.set(id, { origins, until: Date.now() + 60_000 })
  return origins
}

function getValidUrl(url?: string) {
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    return url;
  }
  return 'https://placeholder.supabase.co';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Event websites: my-event.asikko.com serves /sites/my-event.
  const site = subdomainFromHost(request.headers.get('host'))
  if (site) {
    if (pathname === '/') return NextResponse.rewrite(new URL(`/sites/${site}`, request.url))
    if (pathname.startsWith('/api/')) return NextResponse.next()
    const main = process.env.NEXT_PUBLIC_SITE_URL || 'https://asikko.com'
    return NextResponse.redirect(new URL(pathname + request.nextUrl.search, main))
  }

  // Embeds: only the websites an organizer listed may show the form.
  const embed = pathname.match(/^\/embed\/([0-9a-f-]{36})$/i)
  if (embed) {
    const res = NextResponse.next()
    const allowed = ["'self'", ...(await embedOrigins(embed[1]))].join(' ')
    res.headers.set('Content-Security-Policy', `frame-ancestors ${allowed}`)
    return res
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    getValidUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    getSupabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Amplify attribution (last-click): if the request carries a `?ref=<code>`,
  // persist it as the `asikko_ref` cookie (30 days) so checkout can attribute a
  // sale to the affiliate. Always overwrite with the newest ref. This is a pure
  // cookie write on the response and never alters auth/redirect logic.
  const refCode = request.nextUrl.searchParams.get('ref')
  // Only persist well-formed codes (generated codes are uppercase alphanumeric)
  // so a hostile link can't stuff arbitrary content into the cookie.
  if (refCode && /^[A-Z0-9]{1,40}$/.test(refCode)) {
    response.cookies.set('asikko_ref', refCode, {
      maxAge: 60 * 60 * 24 * 30,
      path: '/',
      httpOnly: false, // must be readable by the checkout button / RefTracker JS
      sameSite: 'lax',
    })
  }

  // Protected routes
  const isDashboardRoute = request.nextUrl.pathname.startsWith('/dashboard')
  const isOrganizerRoute = request.nextUrl.pathname.startsWith('/organizer')
  const isAdminRoute = request.nextUrl.pathname.startsWith('/admin')
  const isAdminSubRoute = request.nextUrl.pathname.startsWith('/admin/')
  // /professional (exact) and /professional/* — but NOT /professionals/* (public directory)
  const isProfessionalDashboardRoute =
    request.nextUrl.pathname === '/professional' ||
    request.nextUrl.pathname.startsWith('/professional/')
  const isAuthRoute = request.nextUrl.pathname.startsWith('/login') || request.nextUrl.pathname.startsWith('/signup')

  if (!user && (isDashboardRoute || isOrganizerRoute || isAdminSubRoute || isProfessionalDashboardRoute)) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && isAuthRoute) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Role-based protection — the role is read AUTHORITATIVELY from the profiles
  // table. user_metadata is client-settable, so it is never trusted for access
  // control. (RLS lets a user read only their own profile row.)
  //
  // NOTE: the professional workspace (/professional) is intentionally NOT
  // role-gated. Being a professional is a CAPABILITY any account can add (its
  // own dashboard, but the same login/email) — so an attendee or organizer can
  // also hold professional profiles. It only requires authentication, enforced
  // above. The professional area itself shows a "create your profile" CTA when
  // the account has no professional profile yet.
  if (user && (isOrganizerRoute || isAdminRoute)) {
    // 1. Fast path: check cryptographically signed app_metadata on the JWT (0ms network cost)
    let userRole = (user.app_metadata?.role as string) || null;

    // 2. Authoritative database fallback if app_metadata is not yet present on token
    if (!userRole) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      userRole = profile?.role ?? 'user';
    }

    if (isOrganizerRoute && userRole !== 'vendor' && userRole !== 'admin' && userRole !== 'super_admin') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (isAdminRoute && userRole !== 'admin' && userRole !== 'super_admin') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return response
}

export const config = {
  matcher: [
    // Exclude Next internals, common static assets, and PWA endpoints that must
    // be reachable without an auth/session round-trip: the service worker
    // (sw.js), the web manifest, and the offline fallback page.
    '/((?!_next/static|_next/image|favicon.ico|embed/v1.js|sw.js|manifest.webmanifest|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
