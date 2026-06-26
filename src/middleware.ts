import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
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
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    const userRole = profile?.role ?? 'user'

    if (isOrganizerRoute && userRole !== 'vendor' && userRole !== 'admin' && userRole !== 'super_admin') {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }

    if (isAdminRoute && userRole !== 'admin' && userRole !== 'super_admin') {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
