import { StatusBadge, UrgencyBadge } from '@/components/Badges';
import { formatDateTime, formatQty } from '@/lib/labels';
import type { RequestRow } from '@/lib/types';

function borderClass(r: RequestRow): string {
  if (r.status === 'reddedildi' || r.status === 'stokta_yok') return 'border-red-200';
  if (r.status === 'teslim_edildi') return 'border-green-200';
  if (r.urgency === 'hat_durdu') return 'border-red-400';
  if (r.urgency === 'acil') return 'border-orange-300';
  return 'border-slate-200';
}

/** Salt okunur talep kartı (formen listesi ve geçmiş ekranları). */
export default function RequestItem({ r, showCreator = false }: { r: RequestRow; showCreator?: boolean }) {
  return (
    <article className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${borderClass(r)}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-lg font-bold">{r.material_name}</h3>
          <p className="text-slate-600">
            {formatQty(r.requested_qty)} {r.unit} · {r.department}
            {showCreator && r.creator_name ? ` · ${r.creator_name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyBadge urgency={r.urgency} />
          <StatusBadge status={r.status} />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-1 text-sm text-slate-600 sm:grid-cols-2">
        <div>Talep: {formatDateTime(r.created_at)}</div>
        {r.approved_at ? (
          <div>
            {r.status === 'reddedildi' ? 'Ret' : 'Onay'}: {formatDateTime(r.approved_at)}
            {r.approver_name ? ` · ${r.approver_name}` : ''}
          </div>
        ) : null}
        {r.approved_qty !== null && r.status !== 'reddedildi' ? (
          <div>
            Onaylanan:{' '}
            <b className="text-slate-900">
              {formatQty(r.approved_qty)} {r.unit}
            </b>
          </div>
        ) : null}
        {r.delivered_at ? (
          <div>
            {r.status === 'stokta_yok' ? 'Depo yanıtı' : 'Teslim'}: {formatDateTime(r.delivered_at)}
            {r.deliverer_name ? ` · ${r.deliverer_name}` : ''}
          </div>
        ) : null}
        {r.delivered_qty !== null ? (
          <div>
            Teslim edilen:{' '}
            <b className="text-slate-900">
              {formatQty(r.delivered_qty)} {r.unit}
            </b>
          </div>
        ) : null}
      </div>

      {r.note ? <p className="mt-2 text-sm text-slate-700">📝 {r.note}</p> : null}
      {r.reject_or_warehouse_note ? (
        <p
          className={`mt-2 rounded-lg p-2 text-sm font-semibold ${
            r.status === 'reddedildi'
              ? 'bg-red-50 text-red-800'
              : r.status === 'stokta_yok'
                ? 'bg-orange-50 text-orange-800'
                : 'bg-slate-50 text-slate-700'
          }`}
        >
          {r.status === 'reddedildi' ? 'Ret sebebi: ' : 'Depo notu: '}
          {r.reject_or_warehouse_note}
        </p>
      ) : null}
    </article>
  );
}
