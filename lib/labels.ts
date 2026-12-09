// Hem sunucu hem tarayıcı (ve middleware) tarafında kullanılabilen saf yardımcılar.
import type { RequestRow, RequestStatus, Role, Urgency } from './types';

export const GENERAL_DEPARTMENT = 'Genel';

export const ROLE_LABELS: Record<Role, string> = {
  formen: 'Formen',
  mudur: 'Müdür',
  depocu: 'Depocu',
  admin: 'Yönetici',
};

export const ROLE_HOME: Record<Role, string> = {
  formen: '/formen',
  mudur: '/mudur',
  depocu: '/depo',
  admin: '/admin',
};

export function homePathForRole(role: Role): string {
  return ROLE_HOME[role] ?? '/login';
}

export const STATUS_LABELS: Record<RequestStatus, string> = {
  bekliyor: 'Onay Bekliyor',
  onaylandi: 'Onaylandı – Depoda',
  reddedildi: 'Reddedildi',
  stokta_yok: 'Stokta Yok',
  teslim_edildi: 'Teslim Edildi',
};

export const STATUS_STYLES: Record<RequestStatus, string> = {
  bekliyor: 'bg-amber-100 text-amber-900 border-amber-300',
  onaylandi: 'bg-blue-100 text-blue-900 border-blue-300',
  reddedildi: 'bg-red-100 text-red-900 border-red-300',
  stokta_yok: 'bg-orange-100 text-orange-900 border-orange-300',
  teslim_edildi: 'bg-green-100 text-green-900 border-green-300',
};

export const URGENCY_LABELS: Record<Urgency, string> = {
  normal: 'Normal',
  acil: 'Acil',
  hat_durdu: 'HAT DURDU',
};

export const URGENCY_STYLES: Record<Urgency, string> = {
  normal: 'bg-slate-100 text-slate-700 border-slate-300',
  acil: 'bg-orange-500 text-white border-orange-600',
  hat_durdu: 'bg-red-600 text-white border-red-700 animate-pulse',
};

export const URGENCY_RANK: Record<Urgency, number> = {
  hat_durdu: 0,
  acil: 1,
  normal: 2,
};

/** Bildirim başlıklarına eklenecek uyarı öneki */
export function urgencyPrefix(urgency: Urgency): string {
  if (urgency === 'hat_durdu') return '🚨 HAT DURDU! ';
  if (urgency === 'acil') return '⚠️ ACİL: ';
  return '';
}

export const DEFAULT_UNITS: readonly string[] = [
  'Adet',
  'Kg',
  'Gram',
  'Ton',
  'Metre',
  'Cm',
  'Mm',
  'm²',
  'm³',
  'Litre',
  'Paket',
  'Kutu',
  'Koli',
  'Rulo',
  'Takım',
  'Çift',
  'Torba',
  'Bidon',
  'Varil',
  'Levha',
  'Top',
];

export function formatQty(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return value.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
}

/** Sayıyı düzenlenebilir metne çevirir (ondalık ayırıcı virgül) */
export function toQtyInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return String(value).replace('.', ',');
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const now = new Date();
  const time = date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) return `Bugün ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `Dün ${time}`;
  return `${date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${time}`;
}

/** Önce aciliyete (hat durdu > acil > normal), sonra zamana göre (eski önce) sıralar */
export function sortByUrgency(list: RequestRow[], timeKey: 'created_at' | 'approved_at'): RequestRow[] {
  return [...list].sort((a, b) => {
    const diff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (diff !== 0) return diff;
    return (a[timeKey] ?? '').localeCompare(b[timeKey] ?? '');
  });
}
