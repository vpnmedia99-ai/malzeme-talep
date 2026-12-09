'use client';

import { useEffect, useMemo, useState } from 'react';
import { UrgencyBadge } from '@/components/Badges';
import HistoryList from '@/components/HistoryList';
import QtyInput from '@/components/QtyInput';
import TopBar from '@/components/TopBar';
import { EmptyState, ErrorBox, Loading, Tabs } from '@/components/ui';
import { useRealtimeRequests } from '@/hooks/useRealtimeRequests';
import { apiCall } from '@/lib/api-client';
import { GENERAL_DEPARTMENT, formatDateTime, formatQty, sortByUrgency, toQtyInput } from '@/lib/labels';
import type { RequestRow, SessionUser } from '@/lib/types';
import { errorMessage, parseQty } from '@/lib/validation';

type Tab = 'pending' | 'history';

export default function MudurClient({ user }: { user: SessionUser }) {
  const [tab, setTab] = useState<Tab>('pending');
  const { requests, loading, error, live, refresh } = useRealtimeRequests({ scope: 'pending' });
  const sorted = useMemo(() => sortByUrgency(requests, 'created_at'), [requests]);

  useEffect(() => {
    document.title = `${sorted.length > 0 ? `(${sorted.length}) ` : ''}Onay Bekleyenler – Müdür`;
  }, [sorted.length]);

  const department = (user.department ?? '').trim() || GENERAL_DEPARTMENT;
  const scopeText =
    user.role === 'admin' || department === GENERAL_DEPARTMENT
      ? 'Tüm bölümlerin talepleri gösteriliyor.'
      : `${department} bölümünün talepleri gösteriliyor.`;

  return (
    <div className="min-h-screen pb-10">
      <TopBar user={user} title="Onay Bekleyen Talepler" live={live} />
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'pending', label: `Bekleyen (${sorted.length})` },
            { value: 'history', label: 'Son Kararlar' },
          ]}
        />

        {tab === 'pending' ? (
          <section className="space-y-3">
            <p className="text-sm text-slate-500">{scopeText}</p>
            {error ? <ErrorBox text={error} /> : null}
            {loading ? (
              <Loading />
            ) : sorted.length === 0 ? (
              <EmptyState text="Onay bekleyen talep yok 👍" />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {sorted.map((r) => (
                  <PendingCard key={r.id} r={r} onDone={refresh} />
                ))}
              </div>
            )}
          </section>
        ) : (
          <HistoryList />
        )}
      </main>
    </div>
  );
}

function PendingCard({ r, onDone }: { r: RequestRow; onDone: () => Promise<void> }) {
  const [qty, setQty] = useState(toQtyInput(r.requested_qty));
  const [mode, setMode] = useState<'idle' | 'reject'>('idle');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  if (hidden) return null;

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      await apiCall(`/api/requests/${r.id}/status`, 'PATCH', body);
      setHidden(true);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
      void onDone();
    }
  };

  const approve = () => {
    const amount = parseQty(qty);
    if (amount === null) {
      setErr('Geçerli bir onay miktarı girin.');
      return;
    }
    void run({ action: 'onayla', qty: amount });
  };

  const reject = () => {
    if (reason.trim().length < 2) {
      setErr('Ret sebebi yazmak zorunludur.');
      return;
    }
    void run({ action: 'reddet', note: reason.trim() });
  };

  const border =
    r.urgency === 'hat_durdu' ? 'border-red-500' : r.urgency === 'acil' ? 'border-orange-400' : 'border-slate-200';

  return (
    <article className={`flex flex-col rounded-2xl border-2 bg-white p-4 shadow-sm ${border}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-xl font-bold">{r.material_name}</h3>
          <p className="text-slate-600">
            {r.department} · {r.creator_name ?? 'Formen'} · {formatDateTime(r.created_at)}
          </p>
        </div>
        <UrgencyBadge urgency={r.urgency} />
      </div>

      <p className="mt-2 text-lg">
        Talep edilen:{' '}
        <b>
          {formatQty(r.requested_qty)} {r.unit}
        </b>
      </p>
      {r.note ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-slate-700">📝 {r.note}</p> : null}

      {mode === 'idle' ? (
        <div className="mt-3">
          <span className="mb-1 block text-sm font-semibold text-slate-600">Onaylanacak miktar</span>
          <QtyInput value={qty} onChange={setQty} unit={r.unit} disabled={busy} />
        </div>
      ) : (
        <div className="mt-3">
          <span className="mb-1 block text-sm font-semibold text-red-700">Ret sebebi (zorunlu)</span>
          <textarea
            rows={2}
            maxLength={500}
            value={reason}
            autoFocus
            onChange={(e) => setReason(e.target.value)}
            placeholder="Örn: Stokta muadili var, bu hafta alınmayacak"
            className="w-full rounded-xl border-2 border-red-300 p-3 text-lg focus:border-red-600 focus:outline-none"
          />
        </div>
      )}

      {err ? <p className="mt-2 font-semibold text-red-600">{err}</p> : null}

      <div className="mt-auto grid grid-cols-2 gap-3 pt-3">
        {mode === 'idle' ? (
          <>
            <button
              type="button"
              onClick={approve}
              disabled={busy}
              className="h-16 rounded-xl bg-green-600 text-xl font-extrabold text-white active:bg-green-700 disabled:opacity-50"
            >
              {busy ? '…' : '✓ Onayla'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reject');
                setErr(null);
              }}
              disabled={busy}
              className="h-16 rounded-xl bg-red-600 text-xl font-extrabold text-white active:bg-red-700 disabled:opacity-50"
            >
              ✕ Reddet
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setMode('idle');
                setErr(null);
              }}
              disabled={busy}
              className="h-16 rounded-xl border-2 border-slate-300 bg-white text-xl font-bold text-slate-700 active:bg-slate-100"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={reject}
              disabled={busy}
              className="h-16 rounded-xl bg-red-600 text-xl font-extrabold text-white active:bg-red-700 disabled:opacity-50"
            >
              {busy ? '…' : 'Reddi Gönder'}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
