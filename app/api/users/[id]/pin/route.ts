import { NextResponse, type NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { getAdminClient } from '@/lib/supabase/server';
import { errorMessage, isUuid, isValidPin } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

/** PIN sıfırlama (sadece yönetici). Hesap kilidini de kaldırır. */
export async function POST(req: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError('Geçersiz kullanıcı kimliği.');

  const auth = await requireApiUser(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(req);
  const pin = body?.pin;
  if (!isValidPin(pin)) return jsonError('PIN 4-8 haneli rakamlardan oluşmalı.');

  try {
    const pinHash = await bcrypt.hash(pin, 10);
    const { data, error } = await getAdminClient()
      .from('users')
      .update({ pin_hash: pinHash, failed_attempts: 0, locked_until: null })
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return jsonError('Kullanıcı bulunamadı.', 404);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(`PIN sıfırlanamadı: ${errorMessage(e)}`, 500);
  }
}
