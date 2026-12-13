import { NextResponse, type NextRequest } from 'next/server'

/**
 * Redirects visitors without a session cookie away from admin pages. The API still enforces authorization.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isAdmin = pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')
  if (isAdmin && !request.cookies.get('purratrix_session')) {
    return NextResponse.redirect(new URL('/admin/login', request.url))
  }
  return NextResponse.next()
}

export const config = { matcher: ['/admin/:path*'] }
