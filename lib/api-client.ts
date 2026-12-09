// Tarayıcıdan API çağrıları için küçük yardımcı.

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export async function apiCall<T = Record<string, unknown>>(
  url: string,
  method: Method = 'GET',
  body?: unknown,
): Promise<T> {
  const init: RequestInit = { method, cache: 'no-store' };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  }

  const json: unknown = await res.json().catch(() => null);

  if (res.status === 401) {
    // Oturum düşmüş ya da kullanıcı pasif yapılmış: çerezi temizleyip girişe dön
    window.location.href = '/api/auth/logout';
    throw new Error('Oturumunuz sona erdi.');
  }
  if (!res.ok) {
    const message =
      json && typeof json === 'object' && typeof (json as { error?: unknown }).error === 'string'
        ? (json as { error: string }).error
        : `İşlem başarısız (${res.status}).`;
    throw new Error(message);
  }
  return json as T;
}
