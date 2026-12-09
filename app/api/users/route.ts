import { NextResponse, type NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { GENERAL_DEPARTMENT } from '@/lib/labels';
import { getAdminClient } from '@/lib/supabase/server';
import { isRole } from '@/lib/types';
import { cleanLine, errorMessage, isValidPin } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const USER_COLUMNS = 'id, sicil_no, full_name, role, department, is_active, created_at, locked_until';

/** Kullanıcı listesi (sadece yönetici). PIN hash'leri asla döndürülmez. */
export async function GET() {
  const auth = await requireApiUser(['admin']);
  if (!auth.ok) return auth.response;
  try {
    const { data, error } = await getAdminClient()
      .from('users')
      .select(USER_COLUMNS)
      .order('full_name', { ascending: true });
    if (error) throw new Error(error.message);
    return NextResponse.json({ users: data ?? [] });
  } catch (e) {
    return jsonError(`Kullanıcılar alınamadı: ${errorMessage(e)}`, 500);
  }
}

/** Yeni kullanıcı (sadece yönetici). Açık kayıt yoktur. */
export async function POST(req: NextRequest) {
  const auth = await requireApiUser(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(req);
  if (!body) return jsonError('Geçersiz istek gövdesi.');

  const sicilNo = cleanLine(body.sicil_no, 50);
  const fullName = cleanLine(body.full_name, 120);
  const role = body.role;
  const department = cleanLine(body.department, 80) || GENERAL_DEPARTMENT;
  const pin = body.pin;

  if (!sicilNo) return jsonError('Sicil no gerekli.');
  if (!fullName) return jsonError('Ad soyad gerekli.');
  if (!isRole(role)) return jsonError('Geçersiz rol.');
  if (!isValidPin(pin)) return jsonError('PIN 4-8 haneli rakamlardan oluşmalı.');

  try {
    const pinHash = await bcrypt.hash(pin, 10);
    const { data, error } = await getAdminClient()
      .from('users')
      .insert({ sicil_no: sicilNo, full_name: fullName, role, department, pin_hash: pinHash, is_active: true })
      .select(USER_COLUMNS)
      .single();
    if (error) {
      if (error.code === '23505') return jsonError('Bu sicil no ile kayıtlı bir kullanıcı zaten var.', 409);
      throw new Error(error.message);
    }
    return NextResponse.json({ user: data }, { status: 201 });
  } catch (e) {
    return jsonError(`Kullanıcı eklenemedi: ${errorMessage(e)}`, 500);
  }
}
