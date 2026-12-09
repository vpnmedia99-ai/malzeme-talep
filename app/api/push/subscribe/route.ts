import { NextResponse, type NextRequest } from 'next/server';
import { requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { getAdminClient } from '@/lib/supabase/server';
import { cleanLine, errorMessage } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Yalnızca bilinen tarayıcı push servislerine istek atılır (sunucudan keyfi URL'lere istek atılmasın).
const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.googleapis.com', // Chrome, Edge (Android), Samsung, Opera
  '.mozilla.com', // Firefox
  '.push.apple.com', // Safari / iOS
  '.notify.windows.com', // Edge (Windows)
];

function isAllowedEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return false;
    const host = `.${url.hostname.toLowerCase()}`;
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export async function POST(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(req);
  if (!body) return jsonError('Geçersiz istek gövdesi.');
  const subscription = body.subscription !== undefined ? asRecord(body.subscription) : body;
  const keys = asRecord(subscription.keys);
  const endpoint = typeof subscription.endpoint === 'string' ? subscription.endpoint : '';
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh : '';
  const authKey = typeof keys.auth === 'string' ? keys.auth : '';

  if (!endpoint || endpoint.length > 2048 || !isAllowedEndpoint(endpoint)) {
    return jsonError('Geçersiz push endpoint adresi.');
  }
  if (!p256dh || !authKey || p256dh.length > 256 || authKey.length > 128) {
    return jsonError('Geçersiz push anahtarları.');
  }

  try {
    const { error } = await getAdminClient()
      .from('push_subscriptions')
      .upsert(
        {
          user_id: auth.user.id,
          endpoint,
          p256dh,
          auth: authKey,
          device_label: cleanLine(body.device_label, 100) || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' },
      );
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(`Abonelik kaydedilemedi: ${errorMessage(e)}`, 500);
  }
}

/** Çıkış yaparken bu cihazın aboneliğini kullanıcıdan ayırır. */
export async function DELETE(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(req);
  const rawEndpoint = body?.endpoint;
  const endpoint = typeof rawEndpoint === 'string' ? rawEndpoint : '';
  if (!endpoint) return jsonError('endpoint gerekli.');

  try {
    const { error } = await getAdminClient()
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', endpoint)
      .eq('user_id', auth.user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(errorMessage(e), 500);
  }
}
