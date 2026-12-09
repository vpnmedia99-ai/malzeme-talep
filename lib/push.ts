// Sunucu tarafı Web Push gönderimi (VAPID).
import webpush from 'web-push';
import { getAdminClient } from './supabase/server';
import { GENERAL_DEPARTMENT } from './labels';
import type { Role } from './types';

export interface PushPayload {
  title: string;
  body: string;
  /** Bildirime tıklanınca açılacak sayfa */
  url?: string;
  /** true ise bildirim kullanıcı kapatana kadar ekranda kalır (requireInteraction) */
  urgent?: boolean;
  /** Aynı tag'li bildirimler cihazda üst üste yığılmaz, güncellenir */
  tag?: string;
}

export interface PushResult {
  configured: boolean;
  sent: number;
  failed: number;
  removed: number;
}

type SubscriptionRow = { id: string; endpoint: string; p256dh: string; auth: string };

let vapidReady: boolean | null = null;

/** VAPID ayarlarını ilk kullanımda yapar (derleme sırasında env yoksa hata vermesin diye tembel). */
function ensureVapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const contact = process.env.VAPID_CONTACT_EMAIL;
  let ok = false;
  if (!publicKey || !privateKey || !contact) {
    console.warn('[push] VAPID ortam değişkenleri eksik; bildirim gönderilmeyecek.');
  } else {
    const subject = /^(mailto:|https:\/\/)/.test(contact) ? contact : `mailto:${contact}`;
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      ok = true;
    } catch (e) {
      console.error('[push] VAPID ayarları geçersiz:', e);
    }
  }
  vapidReady = ok;
  return ok;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Push isteği zaman aşımına uğradı')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Belirli roldeki aktif kullanıcıların id'lerini döner.
 * Müdürler için: verilen bölümün müdürleri + 'Genel' bölümlü müdürler.
 */
export async function getUserIdsByRole(role: Role, department?: string | null): Promise<string[]> {
  const supabase = getAdminClient();
  let query = supabase.from('users').select('id').eq('role', role).eq('is_active', true);
  if (role === 'mudur' && department && department.trim()) {
    query = query.in('department', Array.from(new Set([department.trim(), GENERAL_DEPARTMENT])));
  }
  const { data, error } = await query;
  if (error) {
    console.error('[push] Kullanıcılar alınamadı:', error.message);
    return [];
  }
  return ((data ?? []) as unknown as { id: string }[]).map((u) => u.id);
}

/** Kullanıcıların tüm cihazlarına bildirim yollar; 404/410 dönen ölü abonelikleri siler. */
export async function sendPushToUsers(
  userIds: ReadonlyArray<string | null | undefined>,
  payload: PushPayload,
): Promise<PushResult> {
  const result: PushResult = { configured: false, sent: 0, failed: 0, removed: 0 };
  if (!ensureVapid()) return result;
  result.configured = true;

  const ids = Array.from(new Set(userIds.filter((id): id is string => typeof id === 'string' && id.length > 0)));
  if (ids.length === 0) return result;

  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('user_id', ids);
  if (error) {
    console.error('[push] Abonelikler alınamadı:', error.message);
    return result;
  }
  const subscriptions = (data ?? []) as unknown as SubscriptionRow[];
  if (subscriptions.length === 0) return result;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? '/',
    urgent: payload.urgent === true,
    tag: payload.tag,
  });

  const dead: string[] = [];
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await withTimeout(
          webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body,
            { TTL: payload.urgent ? 60 * 60 * 24 : 60 * 60 * 12 },
          ),
          10000,
        );
        result.sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          dead.push(sub.id);
        } else {
          result.failed += 1;
          console.error('[push] Gönderilemedi:', statusCode ?? '', err instanceof Error ? err.message : err);
        }
      }
    }),
  );

  if (dead.length > 0) {
    const { error: deleteError } = await supabase.from('push_subscriptions').delete().in('id', dead);
    if (deleteError) console.error('[push] Ölü abonelikler silinemedi:', deleteError.message);
    else result.removed = dead.length;
  }
  return result;
}

export async function sendPushToRole(
  role: Role,
  department: string | null,
  payload: PushPayload,
): Promise<PushResult> {
  const ids = await getUserIdsByRole(role, department);
  return sendPushToUsers(ids, payload);
}

/** Bildirim hatası asıl işlemi bozmasın diye sarmalayıcı. */
export async function notifySafely(task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (e) {
    console.error('[push] Bildirim hatası:', e);
  }
}
