'use client';

import { useEffect, useRef, useState } from 'react';

type Field = 'sicil' | 'pin';
type Key = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '0' | 'clear' | 'back';

const KEYS: Key[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
const MAX_LENGTH: Record<Field, number> = { sicil: 20, pin: 8 };

export default function LoginForm() {
  const [sicil, setSicil] = useState('');
  const [pin, setPin] = useState('');
  const [field, setField] = useState<Field>('sicil');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sicilRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (field === 'sicil' ? sicilRef.current : pinRef.current)?.focus({ preventScroll: true });
  }, [field]);

  const press = (key: Key) => {
    setError(null);
    const setValue = field === 'sicil' ? setSicil : setPin;
    if (key === 'back') setValue((v) => v.slice(0, -1));
    else if (key === 'clear') setValue('');
    else setValue((v) => (v.length >= MAX_LENGTH[field] ? v : v + key));
  };

  const submit = async () => {
    if (busy) return;
    if (!sicil.trim()) {
      setField('sicil');
      setError('Sicil numaranızı girin.');
      return;
    }
    if (pin.length < 4) {
      setField('pin');
      setError('PIN en az 4 haneli olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sicil_no: sicil.trim(), pin }),
      });
      const json: { error?: string; redirect?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Giriş başarısız.');
        setPin('');
        setField('pin');
        return;
      }
      window.location.replace(typeof json.redirect === 'string' ? json.redirect : '/');
    } catch {
      setError('Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = (active: boolean) =>
    `h-16 w-full rounded-xl border-4 bg-white px-4 text-center text-3xl font-bold tracking-widest focus:outline-none ${
      active ? 'border-blue-600' : 'border-slate-200'
    }`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-blue-800 to-slate-900 p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-6 text-center">
          <img src="/icon.svg" alt="" width={64} height={64} className="mx-auto mb-3 rounded-2xl" />
          <h1 className="text-2xl font-extrabold">Malzeme Talep Sistemi</h1>
          <p className="text-slate-500">Sicil numaranız ve PIN kodunuzla giriş yapın</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (field === 'sicil' && pin.length === 0) setField('pin');
            else void submit();
          }}
          className="space-y-4"
        >
          <label className="block">
            <span className="mb-1 block text-lg font-semibold text-slate-700">Sicil No</span>
            <input
              ref={sicilRef}
              value={sicil}
              inputMode="none"
              autoComplete="username"
              onFocus={() => setField('sicil')}
              onChange={(e) => setSicil(e.target.value.replace(/\s/g, '').slice(0, MAX_LENGTH.sicil))}
              className={fieldClass(field === 'sicil')}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-lg font-semibold text-slate-700">PIN</span>
            <input
              ref={pinRef}
              value={pin}
              type="password"
              inputMode="none"
              autoComplete="current-password"
              onFocus={() => setField('pin')}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, MAX_LENGTH.pin))}
              className={fieldClass(field === 'pin')}
            />
          </label>

          {error ? (
            <p className="rounded-xl bg-red-50 p-3 text-center font-semibold text-red-700">{error}</p>
          ) : null}

          <div className="grid grid-cols-3 gap-3">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => press(key)}
                disabled={busy}
                className={`h-16 rounded-2xl text-3xl font-bold shadow-sm active:scale-95 disabled:opacity-50 ${
                  key === 'clear' || key === 'back'
                    ? 'bg-slate-200 text-lg text-slate-700'
                    : 'bg-slate-100 text-slate-900 active:bg-slate-300'
                }`}
              >
                {key === 'clear' ? 'Temizle' : key === 'back' ? '⌫' : key}
              </button>
            ))}
          </div>

          {field === 'sicil' ? (
            <button
              type="button"
              onClick={() => (sicil.trim() ? setField('pin') : setError('Sicil numaranızı girin.'))}
              className="h-16 w-full rounded-2xl bg-blue-700 text-2xl font-extrabold text-white active:bg-blue-800"
            >
              İleri →
            </button>
          ) : (
            <button
              type="submit"
              disabled={busy}
              className="h-16 w-full rounded-2xl bg-green-600 text-2xl font-extrabold text-white active:bg-green-700 disabled:opacity-60"
            >
              {busy ? 'Giriş yapılıyor…' : 'GİRİŞ'}
            </button>
          )}
        </form>
        <p className="mt-4 text-center text-sm text-slate-400">Hesabınız yoksa yöneticinize başvurun.</p>
      </div>
    </main>
  );
}
