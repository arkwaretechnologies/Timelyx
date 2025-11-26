import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function middleware(req: NextRequest) {
  const userId = req.cookies.get('user_id')?.value

  // Protect dashboard route
  if (req.nextUrl.pathname.startsWith('/dashboard')) {
    if (!userId) {
      return NextResponse.redirect(new URL('/login', req.url))
    }
  }

  // Redirect logged-in users away from login page
  if (req.nextUrl.pathname.startsWith('/login')) {
    if (userId) {
      return NextResponse.redirect(new URL('/dashboard', req.url))
    }
  }

  // Protect admin route - check if user is admin
  if (req.nextUrl.pathname.startsWith('/admin')) {
    if (!userId) {
      return NextResponse.redirect(new URL('/login', req.url))
    }
    // Note: Full admin check is done in API routes for security
    // This just ensures user is logged in
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*', '/login/:path*', '/admin/:path*'],
}

