'use client';

import { useEffect, useMemo, useState } from 'react';
import { UrgencyBadge } from '@/components/Badges';
import HistoryList from '@/components/HistoryList';
import QtyInput from '@/components/QtyInput';
import TopBar from '@/components/TopBar';
import { EmptyState, ErrorBox, Loading, Tabs } from '@/components/ui';
import { playBeep, unlockAudio, useRealtimeRequests } from '@/hooks/useRealtimeRequests';
import { apiCall } from '@/lib/api-client';
import { formatDateTime, formatQty, sortByUrgency, toQtyInput } from '@/lib/labels';
import type { RequestRow, SessionUser } from '@/lib/types';
import { errorMessage, parseQty } from '@/lib/validation';

type Tab = 'approved' | 'history';

export default function DepoClient({ user }: { user: SessionUser }) {
  const [tab, setTab] = useState<Tab>('approved');
  const [soundOn, setSoundOn] = useState(false);
  const { requests, loading, error, live, refresh } = useRealtimeRequests({
    scope: 'approved',
    beepOnNewApproved: true,
    pollMs: 20000,
  });
  const sorted = useMemo(() => sortByUrgency(requests, 'approved_at'), [requests]);

  // Tarayıcılar sesi ancak bir dokunuştan sonra açar: ilk dokunuşta ses motorunu hazırla
  useEffect(() => {
    const unlock = () => {
      void unlockAudio().then((ok) => {
        if (ok) setSoundOn(true);
      });
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    document.title = `${sorted.length > 0 ? `(${sorted.length}) ` : ''}Depo – Onaylı Talepler`;
  }, [sorted.length]);

  const testSound = async () => {
    const ok = await unlockAudio();
    setSoundOn(ok);
    playBeep();
  };

  return (
    <div className="min-h-screen pb-10">
      <TopBar user={user} title="Depo – Onaylı Talepler" live={live} />
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 ${
            soundOn ? 'bg-green-50 text-green-800' : 'bg-amber-100 text-amber-900'
          }`}
        >
          <span className="font-semibold">
            {soundOn
              ? '🔊 Sesli uyarı açık: yeni onaylı talep gelince ding sesi çalar.'
              : '🔇 Sesli uyarı için ekrana bir kez dokunun.'}
          </span>
          <button
            type="button"
            onClick={() => void testSound()}
            className="h-12 rounded-xl bg-white px-4 font-bold text-slate-800 shadow-sm active:bg-slate-100"
          >
            Sesi Test Et
          </button>
        </div>

        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'approved', label: `Hazırlanacak (${sorted.length})` },
            { value: 'history', label: 'Son İşlemler' },
          ]}
        />

        {tab === 'approved' ? (
          <section className="space-y-3">
            {error ? <ErrorBox text={error} /> : null}
            {loading ? (
              <Loading />
            ) : sorted.length === 0 ? (
              <EmptyState text="Bekleyen onaylı talep yok." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {sorted.map((r) => (
                  <ApprovedCard key={r.id} r={r} onDone={refresh} />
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

function ApprovedCard({ r, onDone }: { r: RequestRow; onDone: () => Promise<void> }) {
  const approvedQty = r.approved_qty ?? r.requested_qty;
  const [qty, setQty] = useState(toQtyInput(approvedQty));
  const [mode, setMode] = useState<'idle' | 'stock'>('idle');
  const [note, setNote] = useState('');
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

  const deliver = () => {
    const amount = parseQty(qty);
    if (amount === null) {
      setErr('Geçerli bir teslim miktarı girin.');
      return;
    }
    void run({ action: 'teslim_et', qty: amount });
  };

  const outOfStock = () => {
    if (note.trim().length < 2) {
      setErr('Stokta yok açıklaması yazmak zorunludur.');
      return;
    }
    void run({ action: 'stokta_yok', note: note.trim() });
  };

  const border =
    r.urgency === 'hat_durdu' ? 'border-red-500' : r.urgency === 'acil' ? 'border-orange-400' : 'border-slate-200';

  return (
    <article className={`flex flex-col rounded-2xl border-2 bg-white p-4 shadow-sm ${border}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-xl font-bold">{r.material_name}</h3>
          <p className="text-slate-600">
            {r.department} · {r.creator_name ?? 'Formen'}
          </p>
        </div>
        <UrgencyBadge urgency={r.urgency} />
      </div>

      <p className="mt-2 text-2xl">
        <b>
          {formatQty(approvedQty)} {r.unit}
        </b>
        {r.approved_qty !== null && r.approved_qty !== r.requested_qty ? (
          <span className="ml-2 text-base text-slate-500">
            (talep: {formatQty(r.requested_qty)})
          </span>
        ) : null}
      </p>
      <p className="text-sm text-slate-500">
        Onay: {formatDateTime(r.approved_at)}
        {r.approver_name ? ` · ${r.approver_name}` : ''}
      </p>
      {r.note ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-slate-700">📝 {r.note}</p> : null}

      {mode === 'idle' ? (
        <div className="mt-3">
          <span className="mb-1 block text-sm font-semibold text-slate-600">Teslim edilen miktar</span>
          <QtyInput value={qty} onChange={setQty} unit={r.unit} disabled={busy} />
        </div>
      ) : (
        <div className="mt-3">
          <span className="mb-1 block text-sm font-semibold text-orange-700">Açıklama (zorunlu)</span>
          <textarea
            rows={2}
            maxLength={500}
            value={note}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
            placeholder="Örn: Tedarikçiden cuma günü gelecek"
            className="w-full rounded-xl border-2 border-orange-300 p-3 text-lg focus:border-orange-600 focus:outline-none"
          />
        </div>
      )}

      {err ? <p className="mt-2 font-semibold text-red-600">{err}</p> : null}

      <div className="mt-auto grid grid-cols-2 gap-3 pt-3">
        {mode === 'idle' ? (
          <>
            <button
              type="button"
              onClick={deliver}
              disabled={busy}
              className="h-16 rounded-xl bg-green-600 text-lg font-extrabold text-white active:bg-green-700 disabled:opacity-50 sm:text-xl"
            >
              {busy ? '…' : '📦 Teslim Edildi'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('stock');
                setErr(null);
              }}
              disabled={busy}
              className="h-16 rounded-xl bg-orange-500 text-lg font-extrabold text-white active:bg-orange-600 disabled:opacity-50 sm:text-xl"
            >
              Stokta Yok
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
              onClick={outOfStock}
              disabled={busy}
              className="h-16 rounded-xl bg-orange-500 text-lg font-extrabold text-white active:bg-orange-600 disabled:opacity-50 sm:text-xl"
            >
              {busy ? '…' : 'Stokta Yok Bildir'}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
