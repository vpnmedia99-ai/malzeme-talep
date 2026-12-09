'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import QtyInput from '@/components/QtyInput';
import RequestItem from '@/components/RequestItem';
import TopBar from '@/components/TopBar';
import { EmptyState, ErrorBox, Loading } from '@/components/ui';
import { useRealtimeRequests } from '@/hooks/useRealtimeRequests';
import { apiCall } from '@/lib/api-client';
import { DEFAULT_UNITS, GENERAL_DEPARTMENT } from '@/lib/labels';
import type { Material, SessionUser, Urgency } from '@/lib/types';
import { newUuid } from '@/lib/uuid';
import { errorMessage, parseQty } from '@/lib/validation';

const URGENCY_OPTIONS: { value: Urgency; label: string; active: string; idle: string }[] = [
  {
    value: 'normal',
    label: 'Normal',
    active: 'bg-slate-700 text-white border-slate-800',
    idle: 'bg-white text-slate-700 border-slate-300',
  },
  {
    value: 'acil',
    label: '⚠️ Acil',
    active: 'bg-orange-500 text-white border-orange-600',
    idle: 'bg-white text-orange-600 border-orange-300',
  },
  {
    value: 'hat_durdu',
    label: '🚨 HAT DURDU',
    active: 'bg-red-600 text-white border-red-700',
    idle: 'bg-white text-red-600 border-red-300',
  },
];

type Message = { kind: 'success' | 'error'; text: string };

export default function FormenClient({ user }: { user: SessionUser }) {
  const [materialText, setMaterialText] = useState('');
  const [selected, setSelected] = useState<Material | null>(null);
  const [suggestions, setSuggestions] = useState<Material[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searching, setSearching] = useState(false);
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('Adet');
  const [urgency, setUrgency] = useState<Urgency>('normal');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  // Aynı form tekrar gönderilirse (ağ hatası sonrası) aynı kimlik kullanılır -> çift kayıt olmaz
  const requestIdRef = useRef<string | null>(null);
  const searchSeq = useRef(0);

  const { requests, loading, error, live, refresh } = useRealtimeRequests({ scope: 'mine' });

  // Form içeriği değişirse bir sonraki gönderim yeni talep sayılır
  useEffect(() => {
    requestIdRef.current = null;
  }, [materialText, qty, unit, urgency, note]);

  // Katalogdan otomatik tamamlama
  useEffect(() => {
    const term = materialText.trim();
    if (selected && selected.name === materialText) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    if (term.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = setTimeout(() => {
      apiCall<{ materials?: Material[] }>(`/api/materials?q=${encodeURIComponent(term)}`)
        .then((data) => {
          if (seq === searchSeq.current) setSuggestions(Array.isArray(data.materials) ? data.materials : []);
        })
        .catch(() => {
          if (seq === searchSeq.current) setSuggestions([]);
        })
        .finally(() => {
          if (seq === searchSeq.current) setSearching(false);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [materialText, selected]);

  const unitOptions = useMemo(
    () => Array.from(new Set([...DEFAULT_UNITS, unit].filter((u) => u.trim().length > 0))),
    [unit],
  );

  const pickMaterial = (material: Material) => {
    setSelected(material);
    setMaterialText(material.name);
    setUnit(material.default_unit || 'Adet');
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const onMaterialChange = (value: string) => {
    setMaterialText(value);
    setShowSuggestions(true);
    setMessage(null);
    if (selected && value !== selected.name) setSelected(null);
  };

  const resetForm = () => {
    setMaterialText('');
    setSelected(null);
    setSuggestions([]);
    setQty('1');
    setUnit('Adet');
    setUrgency('normal');
    setNote('');
  };

  const submit = async () => {
    if (submitting) return;
    setMessage(null);
    const name = materialText.trim();
    if (!name) {
      setMessage({ kind: 'error', text: 'Malzeme adını yazın veya listeden seçin.' });
      return;
    }
    const amount = parseQty(qty);
    if (amount === null) {
      setMessage({ kind: 'error', text: 'Geçerli bir miktar girin.' });
      return;
    }
    if (!requestIdRef.current) requestIdRef.current = newUuid();

    setSubmitting(true);
    try {
      const data = await apiCall<{ duplicate?: boolean }>('/api/requests', 'POST', {
        client_request_id: requestIdRef.current,
        material_id: selected && selected.name === name ? selected.id : null,
        material_name: name,
        unit,
        requested_qty: amount,
        urgency,
        note: note.trim(),
      });
      resetForm();
      requestIdRef.current = null;
      setMessage({
        kind: 'success',
        text: data.duplicate ? 'Bu talep zaten iletilmişti ✅' : 'Talebiniz müdüre iletildi ✅',
      });
      void refresh();
    } catch (e) {
      setMessage({
        kind: 'error',
        text: `${errorMessage(e)} Tekrar gönderebilirsiniz; talep iki kez kaydedilmez.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const showList = showSuggestions && !selected && materialText.trim().length >= 2;

  return (
    <div className="min-h-screen pb-10">
      <TopBar user={user} title="Malzeme Talebi" live={live} />

      <main className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-2xl font-bold">Yeni Talep</h2>
          <p className="mb-4 text-slate-500">
            Bölüm: <b>{user.department || GENERAL_DEPARTMENT}</b>
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            className="space-y-5"
          >
            <div className="relative">
              <label htmlFor="material" className="mb-1 block text-lg font-semibold">
                Malzeme
              </label>
              <input
                id="material"
                value={materialText}
                autoComplete="off"
                placeholder="Malzeme adı veya kodu yazın…"
                onChange={(e) => onMaterialChange(e.target.value)}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => {
                  setTimeout(() => setShowSuggestions(false), 150);
                }}
                onKeyDown={(e) => {
                  // Enter ile yanlışlıkla talep gönderilmesin; varsa ilk öneriyi seç
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (showList && suggestions.length > 0) pickMaterial(suggestions[0]);
                    else setShowSuggestions(false);
                  }
                }}
                className="h-16 w-full rounded-xl border-2 border-slate-300 px-4 text-xl focus:border-blue-600 focus:outline-none"
              />
              {selected ? (
                <p className="mt-1 text-sm font-semibold text-green-700">
                  ✓ Katalogdan seçildi{selected.code ? ` (Kod: ${selected.code})` : ''}
                </p>
              ) : null}
              {showList ? (
                <div className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border-2 border-slate-200 bg-white shadow-xl">
                  {suggestions.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickMaterial(m)}
                      className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 text-left text-lg active:bg-blue-50"
                    >
                      <span className="min-w-0 break-words">
                        <b>{m.name}</b>
                        {m.code ? <span className="ml-2 text-sm text-slate-500">{m.code}</span> : null}
                      </span>
                      <span className="shrink-0 text-sm text-slate-500">{m.default_unit}</span>
                    </button>
                  ))}
                  <div className="px-4 py-3 text-sm text-slate-500">
                    {searching
                      ? 'Aranıyor…'
                      : suggestions.length === 0
                        ? `Katalogda bulunamadı — "${materialText.trim()}" olarak serbest gönderilecek.`
                        : 'Listede yoksa yazmaya devam edip serbest gönderebilirsiniz.'}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <div>
                <label htmlFor="qty" className="mb-1 block text-lg font-semibold">
                  Miktar
                </label>
                <QtyInput id="qty" value={qty} onChange={setQty} disabled={submitting} />
              </div>
              <div>
                <label htmlFor="unit" className="mb-1 block text-lg font-semibold">
                  Birim
                </label>
                <select
                  id="unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="h-16 w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-xl focus:border-blue-600 focus:outline-none"
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="mb-1 block text-lg font-semibold">Aciliyet</span>
              <div className="grid grid-cols-3 gap-3">
                {URGENCY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={urgency === option.value}
                    onClick={() => setUrgency(option.value)}
                    className={`h-16 rounded-xl border-2 px-1 text-base font-extrabold transition sm:text-lg ${
                      urgency === option.value ? option.active : option.idle
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="note" className="mb-1 block text-lg font-semibold">
                Not <span className="font-normal text-slate-400">(isteğe bağlı)</span>
              </label>
              <textarea
                id="note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn: Hat 3, kalıp değişimi için"
                className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg focus:border-blue-600 focus:outline-none"
              />
            </div>

            {message ? (
              <div
                className={`rounded-xl p-4 text-lg font-semibold ${
                  message.kind === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}
              >
                {message.text}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className={`h-20 w-full rounded-2xl text-2xl font-extrabold text-white shadow-lg active:scale-[0.99] disabled:opacity-60 ${
                urgency === 'hat_durdu' ? 'bg-red-600' : urgency === 'acil' ? 'bg-orange-500' : 'bg-blue-700'
              }`}
            >
              {submitting ? 'Gönderiliyor…' : 'TALEP GÖNDER'}
            </button>
          </form>
        </section>

        <section>
          <h2 className="mb-3 text-2xl font-bold">Taleplerim</h2>
          {error ? <ErrorBox text={error} /> : null}
          {loading ? (
            <Loading />
          ) : requests.length === 0 ? (
            <EmptyState text="Henüz talebiniz yok." />
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <RequestItem key={r.id} r={r} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
