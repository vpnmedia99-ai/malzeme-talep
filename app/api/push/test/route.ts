import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { homePathForRole } from '@/lib/labels';
import { sendPushToUsers } from '@/lib/push';
import { errorMessage } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Oturumdaki kullanıcının tüm cihazlarına deneme bildirimi yollar. */
export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  try {
    const result = await sendPushToUsers([auth.user.id], {
      title: '🔔 Test bildirimi',
      body: `Merhaba ${auth.user.full_name}, bildirimler bu cihazda çalışıyor.`,
      url: homePathForRole(auth.user.role),
      tag: 'test',
    });
    if (!result.configured) {
      return jsonError('Sunucuda VAPID ayarları eksik (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_CONTACT_EMAIL).', 500);
    }
    return NextResponse.json(result);
  } catch (e) {
    return jsonError(errorMessage(e), 500);
  }
}
