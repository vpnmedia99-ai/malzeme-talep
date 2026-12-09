// Saf doğrulama yardımcıları (sunucu ve tarayıcıda kullanılabilir).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Pozitif miktarı sayıya çevirir ("1,5" de kabul edilir). Geçersizse null. */
export function parseQty(value: unknown): number | null {
  let n: number;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const text = value.trim().replace(',', '.');
    if (!text) return null;
    n = Number(text);
  } else {
    return null;
  }
  if (!Number.isFinite(n) || n <= 0 || n > 1e9) return null;
  const rounded = Math.round(n * 1000) / 1000;
  return rounded > 0 ? rounded : null;
}

/** Tek satırlık metni temizler: boşlukları sadeleştirir ve kırpar. */
export function cleanLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Çok satırlı notları temizler. */
export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, max);
}

export function isValidPin(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4,8}$/.test(value);
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Beklenmeyen bir hata oluştu.';
}
