import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/session';
import { homePathForRole } from '@/lib/labels';
import type { Role } from '@/lib/types';

// Hangi ekrana hangi roller girebilir (yönetici hepsine girebilir)
const PAGE_ROLES: Record<string, readonly Role[]> = {
  '/formen': ['formen', 'admin'],
  '/mudur': ['mudur', 'admin'],
  '/depo': ['depocu', 'admin'],
  '/admin': ['admin'],
};

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === '/login') {
    if (session) return NextResponse.redirect(new URL(homePathForRole(session.role), req.url));
    return NextResponse.next();
  }

  if (!session) {
    const response = NextResponse.redirect(new URL('/login', req.url));
    if (token) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (pathname === '/') {
    return NextResponse.redirect(new URL(homePathForRole(session.role), req.url));
  }

  const section = `/${pathname.split('/')[1] ?? ''}`;
  const allowed = PAGE_ROLES[section];
  if (allowed && !allowed.includes(session.role)) {
    return NextResponse.redirect(new URL(homePathForRole(session.role), req.url));
  }
  return NextResponse.next();
}

export const config = {
  // API, Next iç dosyaları ve uzantılı statik dosyalar (sw.js, manifest.json, ikonlar) hariç
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
