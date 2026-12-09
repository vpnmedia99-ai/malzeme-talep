import { NextResponse, type NextRequest } from 'next/server';
import { requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { GENERAL_DEPARTMENT } from '@/lib/labels';
import { getAdminClient } from '@/lib/supabase/server';
import { isRole } from '@/lib/types';
import { cleanLine, errorMessage, isUuid } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const USER_COLUMNS = 'id, sicil_no, full_name, role, department, is_active, created_at, locked_until';

/** Kullanıcı düzenleme (sadece yönetici): ad, rol, bölüm, aktif/pasif. */
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError('Geçersiz kullanıcı kimliği.');

  const auth = await requireApiUser(['admin']);
  if (!auth.ok) return auth.response;
  const isSelf = auth.user.id === id;

  const body = await readJsonBody(req);
  if (!body) return jsonError('Geçersiz istek gövdesi.');

  const patch: Record<string, unknown> = {};

  if (body.full_name !== undefined) {
    const fullName = cleanLine(body.full_name, 120);
    if (!fullName) return jsonError('Ad soyad boş olamaz.');
    patch.full_name = fullName;
  }
  if (body.role !== undefined) {
    const role = body.role;
    if (!isRole(role)) return jsonError('Geçersiz rol.');
    if (isSelf && role !== 'admin') return jsonError('Kendi yönetici yetkinizi kaldıramazsınız.');
    patch.role = role;
  }
  if (body.department !== undefined) {
    patch.department = cleanLine(body.department, 80) || GENERAL_DEPARTMENT;
  }
  if (body.is_active !== undefined) {
    const isActive = body.is_active;
    if (typeof isActive !== 'boolean') return jsonError('is_active true/false olmalı.');
    if (isSelf && !isActive) return jsonError('Kendi hesabınızı pasif yapamazsınız.');
    patch.is_active = isActive;
  }
  if (Object.keys(patch).length === 0) return jsonError('Değiştirilecek alan yok.');

  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase.from('users').update(patch).eq('id', id).select(USER_COLUMNS).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return jsonError('Kullanıcı bulunamadı.', 404);

    // Pasif yapılan kullanıcının cihazlarına artık bildirim gitmesin
    if (patch.is_active === false) {
      await supabase.from('push_subscriptions').delete().eq('user_id', id);
    }
    return NextResponse.json({ user: data });
  } catch (e) {
    return jsonError(`Kullanıcı güncellenemedi: ${errorMessage(e)}`, 500);
  }
}
