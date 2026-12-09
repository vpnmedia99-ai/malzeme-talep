// Sunucu tarafı oturum/yetki yardımcıları (Route Handler ve Server Component'lerde kullanılır).
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { getAdminClient } from './supabase/server';
import { SESSION_COOKIE, verifySessionToken } from './session';
import { GENERAL_DEPARTMENT, homePathForRole } from './labels';
import { isRole, type Role, type SessionUser } from './types';
import { errorMessage } from './validation';

export { SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken } from './session';

/** Çerezdeki JWT'yi doğrular (veritabanına gitmez). */
export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

type UserRecord = {
  id: string;
  sicil_no: string;
  full_name: string;
  role: string;
  department: string | null;
  is_active: boolean;
};

/**
 * JWT'yi doğrular ve kullanıcıyı veritabanından tazeler.
 * Pasif yapılmış ya da silinmiş kullanıcı için null döner. Veritabanı hatasında hata fırlatır.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await getAdminClient()
    .from('users')
    .select('id, sicil_no, full_name, role, department, is_active')
    .eq('id', session.id)
    .maybeSingle();
  if (error) throw new Error(`Kullanıcı bilgisi okunamadı: ${error.message}`);
  const row = data as unknown as UserRecord | null;
  if (!row || !row.is_active) return null;
  const role = row.role;
  if (!isRole(role)) return null;
  return {
    id: row.id,
    sicil_no: row.sicil_no,
    full_name: row.full_name,
    role,
    department: row.department,
  };
}

export type ApiAuthResult = { ok: true; user: SessionUser } | { ok: false; response: NextResponse };

/** API rotaları için: oturum + (isteğe bağlı) rol kontrolü. */
export async function requireApiUser(roles?: readonly Role[]): Promise<ApiAuthResult> {
  let user: SessionUser | null;
  try {
    user = await getCurrentUser();
  } catch (e) {
    return { ok: false, response: NextResponse.json({ error: errorMessage(e) }, { status: 500 }) };
  }
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Oturum bulunamadı. Lütfen tekrar giriş yapın.' }, { status: 401 }),
    };
  }
  if (roles && !roles.includes(user.role)) {
    return { ok: false, response: NextResponse.json({ error: 'Bu işlem için yetkiniz yok.' }, { status: 403 }) };
  }
  return { ok: true, user };
}

/** Sayfalar için: oturum yoksa çıkış yaptırıp girişe, yetki yoksa kendi ana sayfasına yönlendirir. */
export async function requirePageUser(roles: readonly Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/api/auth/logout');
  if (!roles.includes(user.role)) redirect(homePathForRole(user.role));
  return user;
}

/** Kullanıcının bölümü (boşsa 'Genel'). */
export function userDepartment(user: SessionUser): string {
  return (user.department ?? '').trim() || GENERAL_DEPARTMENT;
}

/** Müdür kendi bölümünü, 'Genel' bölümlü müdür ve yönetici tüm bölümleri yönetebilir. */
export function canManageDepartment(user: SessionUser, department: string): boolean {
  if (user.role === 'admin') return true;
  if (user.role !== 'mudur') return false;
  const own = userDepartment(user);
  return own === GENERAL_DEPARTMENT || own === department.trim();
}
