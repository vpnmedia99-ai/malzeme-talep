import { STATUS_LABELS, STATUS_STYLES, URGENCY_LABELS, URGENCY_STYLES } from '@/lib/labels';
import type { RequestStatus, Urgency } from '@/lib/types';

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-sm font-bold ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function UrgencyBadge({ urgency, showNormal = false }: { urgency: Urgency; showNormal?: boolean }) {
  if (urgency === 'normal' && !showNormal) return null;
  const icon = urgency === 'hat_durdu' ? '🚨 ' : urgency === 'acil' ? '⚠️ ' : '';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-sm font-extrabold ${URGENCY_STYLES[urgency]}`}
    >
      {icon}
      {URGENCY_LABELS[urgency]}
    </span>
  );
}
