export type Role = 'formen' | 'mudur' | 'depocu' | 'admin';
export type RequestStatus = 'bekliyor' | 'onaylandi' | 'reddedildi' | 'stokta_yok' | 'teslim_edildi';
export type Urgency = 'normal' | 'acil' | 'hat_durdu';
export type RequestScope = 'mine' | 'pending' | 'approved' | 'history';
export type StatusAction = 'onayla' | 'reddet' | 'teslim_et' | 'stokta_yok';

export const ROLES: readonly Role[] = ['formen', 'mudur', 'depocu', 'admin'];
export const REQUEST_STATUSES: readonly RequestStatus[] = [
  'bekliyor',
  'onaylandi',
  'reddedildi',
  'stokta_yok',
  'teslim_edildi',
];
export const URGENCIES: readonly Urgency[] = ['normal', 'acil', 'hat_durdu'];
export const REQUEST_SCOPES: readonly RequestScope[] = ['mine', 'pending', 'approved', 'history'];
export const STATUS_ACTIONS: readonly StatusAction[] = ['onayla', 'reddet', 'teslim_et', 'stokta_yok'];

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

export const isRole = (value: unknown): value is Role => oneOf(ROLES, value);
export const isRequestStatus = (value: unknown): value is RequestStatus => oneOf(REQUEST_STATUSES, value);
export const isUrgency = (value: unknown): value is Urgency => oneOf(URGENCIES, value);
export const isRequestScope = (value: unknown): value is RequestScope => oneOf(REQUEST_SCOPES, value);
export const isStatusAction = (value: unknown): value is StatusAction => oneOf(STATUS_ACTIONS, value);

export interface SessionUser {
  id: string;
  sicil_no: string;
  full_name: string;
  role: Role;
  department: string | null;
}

export interface RequestRow {
  id: string;
  client_request_id: string;
  department: string;
  material_id: string | null;
  material_name: string;
  unit: string;
  requested_qty: number;
  approved_qty: number | null;
  delivered_qty: number | null;
  urgency: Urgency;
  status: RequestStatus;
  note: string | null;
  reject_or_warehouse_note: string | null;
  created_by: string | null;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
  delivered_by: string | null;
  delivered_at: string | null;
  creator_name: string | null;
  approver_name: string | null;
  deliverer_name: string | null;
}

export interface Material {
  id: string;
  code: string | null;
  name: string;
  default_unit: string;
}

export interface UserRow {
  id: string;
  sicil_no: string;
  full_name: string;
  role: Role;
  department: string | null;
  is_active: boolean;
  created_at: string;
  locked_until: string | null;
}
