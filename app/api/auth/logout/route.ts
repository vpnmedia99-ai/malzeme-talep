import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function clearSession(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

/** Uygulama içinden çıkış (JSON) */
export async function POST() {
  return clearSession(NextResponse.json({ ok: true }));
}

/** Bağlantı/yönlendirme ile çıkış: çerezi siler ve giriş ekranına götürür */
export async function GET(req: NextRequest) {
  return clearSession(NextResponse.redirect(new URL('/login', req.url)));
}
