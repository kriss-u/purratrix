import { NextResponse, type NextRequest } from 'next/server'

/** Either name the API may give the session cookie: `__Host-` over HTTPS, plain over HTTP in development. */
const SESSION_COOKIES = ['__Host-purratrix_session', 'purratrix_session']

/**
 * Sends visitors without a session cookie straight to sign-in instead of rendering an admin page that would only redirect. Authorization is
 * still decided by the API on every request; this only saves a round trip.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const isAdmin = pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')
  if (isAdmin && !SESSION_COOKIES.some((name) => request.cookies.has(name))) {
    const login = new URL('/auth/login', request.url)
    login.searchParams.set('next', pathname + search)
    return NextResponse.redirect(login)
  }
  return NextResponse.next()
}

/** Where the proxy runs. */
export const config: ProxyConfig = { matcher: ['/admin/:path*'] }

/** Next's settings for the proxy. */
export type ProxyConfig = {
  /** The paths it runs on: only the admin pages. */
  matcher: string[]
}
