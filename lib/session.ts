// JWT oturum çekirdeği. Sadece `jose` kullanır; middleware (Edge) içinde de çalışır.
import { SignJWT, jwtVerify } from 'jose';
import { isRole, type SessionUser } from './types';

export const SESSION_COOKIE = 'mt_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 gün (saniye)

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET ortam değişkeni eksik ya da çok kısa (en az 32 karakter olmalı).');
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sicil_no: user.sicil_no,
    full_name: user.full_name,
    role: user.role,
    department: user.department,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'] });
    const role = payload.role;
    if (typeof payload.sub !== 'string' || !isRole(role)) return null;
    return {
      id: payload.sub,
      sicil_no: typeof payload.sicil_no === 'string' ? payload.sicil_no : '',
      full_name: typeof payload.full_name === 'string' ? payload.full_name : '',
      role,
      department: typeof payload.department === 'string' ? payload.department : null,
    };
  } catch {
    return null;
  }
}
