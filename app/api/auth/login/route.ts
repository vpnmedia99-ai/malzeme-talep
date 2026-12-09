import { NextResponse, type NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { getAdminClient } from '@/lib/supabase/server';
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from '@/lib/session';
import { homePathForRole } from '@/lib/labels';
import { jsonError, readJsonBody } from '@/lib/http';
import { isRole } from '@/lib/types';
import { cleanLine, errorMessage } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
// Kullanıcı bulunamadığında da benzer sürede yanıt vermek için sahte hash
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

type LoginRow = {
  id: string;
  sicil_no: string;
  full_name: string;
  pin_hash: string;
  role: string;
  department: string | null;
  is_active: boolean;
  failed_attempts: number | null;
  locked_until: string | null;
};

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req);
  const sicilNo = cleanLine(body?.sicil_no, 50);
  const rawPin = body?.pin;
  const pin = typeof rawPin === 'string' ? rawPin.trim() : '';
  if (!sicilNo || !pin) return jsonError('Sicil no ve PIN gerekli.', 400);
  if (pin.length > 20) return jsonError('Sicil no veya PIN hatalı.', 401);

  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('users')
      .select('id, sicil_no, full_name, pin_hash, role, department, is_active, failed_attempts, locked_until')
      .eq('sicil_no', sicilNo)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const user = data as unknown as LoginRow | null;
    const role = user?.role;
    if (!user || !user.is_active || !isRole(role)) {
      await bcrypt.compare(pin, DUMMY_HASH);
      return jsonError('Sicil no veya PIN hatalı.', 401);
    }

    if (user.locked_until) {
      const remainingMs = new Date(user.locked_until).getTime() - Date.now();
      if (remainingMs > 0) {
        const minutes = Math.ceil(remainingMs / 60000);
        return jsonError(`Çok fazla hatalı deneme. ${minutes} dakika sonra tekrar deneyin.`, 429);
      }
    }

    const valid = await bcrypt.compare(pin, user.pin_hash);
    if (!valid) {
      const attempts = (user.failed_attempts ?? 0) + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await supabase
        .from('users')
        .update({
          failed_attempts: lock ? 0 : attempts,
          locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null,
        })
        .eq('id', user.id);
      if (lock) {
        return jsonError(`Çok fazla hatalı deneme. Hesap ${LOCK_MINUTES} dakika kilitlendi.`, 429);
      }
      return jsonError(
        `Sicil no veya PIN hatalı. (Kalan deneme: ${MAX_FAILED_ATTEMPTS - attempts})`,
        401,
      );
    }

    if ((user.failed_attempts ?? 0) > 0 || user.locked_until) {
      await supabase.from('users').update({ failed_attempts: 0, locked_until: null }).eq('id', user.id);
    }

    const sessionUser = {
      id: user.id,
      sicil_no: user.sicil_no,
      full_name: user.full_name,
      role,
      department: user.department,
    };
    const token = await createSessionToken(sessionUser);
    const response = NextResponse.json({
      ok: true,
      redirect: homePathForRole(role),
      user: sessionUser,
    });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
    return response;
  } catch (e) {
    return jsonError(`Giriş yapılamadı: ${errorMessage(e)}`, 500);
  }
}
