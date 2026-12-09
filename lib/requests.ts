// Sunucu tarafı talep sorgu yardımcıları.
import { getAdminClient } from './supabase/server';
import { isRequestStatus, isUrgency, type RequestRow, type RequestStatus } from './types';

// `string` tipinde tutuluyor ki supabase-js tip düzeyinde sorgu ayrıştırmaya çalışmasın.
export const REQUEST_SELECT: string = [
  'id',
  'client_request_id',
  'department',
  'material_id',
  'material_name',
  'unit',
  'requested_qty',
  'approved_qty',
  'delivered_qty',
  'urgency',
  'status',
  'note',
  'reject_or_warehouse_note',
  'created_by',
  'created_at',
  'approved_by',
  'approved_at',
  'delivered_by',
  'delivered_at',
  'creator:users!requests_created_by_fkey(full_name)',
  'approver:users!requests_approved_by_fkey(full_name)',
  'deliverer:users!requests_delivered_by_fkey(full_name)',
].join(',');

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function joinedName(value: unknown): string | null {
  const item: unknown = Array.isArray(value) ? value[0] : value;
  if (item && typeof item === 'object') {
    const name = (item as { full_name?: unknown }).full_name;
    return typeof name === 'string' ? name : null;
  }
  return null;
}

export function mapRequest(raw: unknown): RequestRow {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const urgency = r.urgency;
  const status = r.status;
  return {
    id: String(r.id ?? ''),
    client_request_id: String(r.client_request_id ?? ''),
    department: String(r.department ?? ''),
    material_id: str(r.material_id),
    material_name: String(r.material_name ?? ''),
    unit: String(r.unit ?? ''),
    requested_qty: num(r.requested_qty) ?? 0,
    approved_qty: num(r.approved_qty),
    delivered_qty: num(r.delivered_qty),
    urgency: isUrgency(urgency) ? urgency : 'normal',
    status: isRequestStatus(status) ? status : 'bekliyor',
    note: str(r.note),
    reject_or_warehouse_note: str(r.reject_or_warehouse_note),
    created_by: str(r.created_by),
    created_at: String(r.created_at ?? ''),
    approved_by: str(r.approved_by),
    approved_at: str(r.approved_at),
    delivered_by: str(r.delivered_by),
    delivered_at: str(r.delivered_at),
    creator_name: joinedName(r.creator),
    approver_name: joinedName(r.approver),
    deliverer_name: joinedName(r.deliverer),
  };
}

export function mapRequests(raw: unknown): RequestRow[] {
  return Array.isArray(raw) ? raw.map((item: unknown) => mapRequest(item)) : [];
}

export async function getRequestById(id: string): Promise<RequestRow | null> {
  const { data, error } = await getAdminClient().from('requests').select(REQUEST_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRequest(data) : null;
}

/**
 * Talebi yalnızca beklenen durumdaysa günceller (eşzamanlı iki işlemi engeller).
 * Satır güncellenmediyse null döner.
 */
export async function updateRequestIfStatus(
  id: string,
  expected: RequestStatus,
  patch: Record<string, unknown>,
): Promise<RequestRow | null> {
  const { data, error } = await getAdminClient()
    .from('requests')
    .update(patch)
    .eq('id', id)
    .eq('status', expected)
    .select(REQUEST_SELECT)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRequest(data) : null;
}
