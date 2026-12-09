'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GENERAL_DEPARTMENT, ROLE_LABELS } from '@/lib/labels';
import { getCurrentEndpoint, isIOS, isStandalone, pushSupported, subscribeAndSync } from '@/lib/push-client';
import type { SessionUser } from '@/lib/types';
import { errorMessage } from '@/lib/validation';

type NotifyState = 'checking' | 'unsupported' | 'ios-browser' | 'default' | 'denied' | 'granted';

const ADMIN_LINKS = [
  { href: '/admin', label: 'Yönetim' },
  { href: '/formen', label: 'Formen' },
  { href: '/mudur', label: 'Müdür' },
  { href: '/depo', label: 'Depo' },
];

export default function TopBar({ user, title, live }: { user: SessionUser; title: string; live?: boolean }) {
  const [notify, setNotify] = useState<NotifyState>('checking');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (isIOS() && !isStandalone()) {
      setNotify('ios-browser');
      return;
    }
    if (!pushSupported()) {
      setNotify('unsupported');
      return;
    }
    const permission = Notification.permission;
    if (permission === 'granted') {
      setNotify('granted');
      // Aboneliği bu kullanıcıya bağla (paylaşılan tablette kullanıcı değişmiş olabilir)
      subscribeAndSync().catch((err: unknown) => console.warn('Bildirim aboneliği eşitlenemedi:', err));
    } else {
      setNotify(permission === 'denied' ? 'denied' : 'default');
    }
  }, []);

  const enableNotifications = async () => {
    setBusy(true);
    setInfo(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setNotify(permission === 'denied' ? 'denied' : 'default');
        setInfo('Bildirim izni verilmedi.');
        return;
      }
      await subscribeAndSync();
      setNotify('granted');
      setInfo('Bildirimler açıldı ✅');
    } catch (e) {
      setInfo(`Bildirimler açılamadı: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setInfo(null);
    try {
      await subscribeAndSync();
      const res = await fetch('/api/push/test', { method: 'POST' });
      const json: { error?: string; sent?: number } = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Test bildirimi gönderilemedi.');
      setInfo(
        json.sent && json.sent > 0
          ? 'Test bildirimi gönderildi. Birkaç saniye içinde gelmesi gerekir.'
          : 'Bu kullanıcıya kayıtlı cihaz bulunamadı.',
      );
    } catch (e) {
      setInfo(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      // Bu cihaz artık bu kullanıcının bildirimlerini almasın
      const endpoint = await getCurrentEndpoint();
      if (endpoint) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint }),
        });
      }
    } catch {
      /* çıkışı engellemesin */
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/login';
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-lg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Malzeme Talep</span>
            {live !== undefined ? (
              <span className={live ? 'text-green-400' : 'text-slate-500'}>{live ? '● Canlı' : '○ Bağlanıyor'}</span>
            ) : null}
          </div>
          <h1 className="truncate text-xl font-bold sm:text-2xl">{title}</h1>
        </div>

        <div className="text-right leading-tight">
          <div className="font-semibold">{user.full_name}</div>
          <div className="text-sm text-slate-300">
            {ROLE_LABELS[user.role]} · {user.department || GENERAL_DEPARTMENT}
          </div>
        </div>

        {notify === 'default' ? (
          <button
            type="button"
            onClick={enableNotifications}
            disabled={busy}
            className="h-12 rounded-xl bg-amber-400 px-4 font-bold text-amber-950 active:bg-amber-500 disabled:opacity-60"
          >
            🔔 Bildirimleri Aç
          </button>
        ) : null}
        {notify === 'granted' ? (
          <button
            type="button"
            onClick={sendTest}
            disabled={busy}
            title="Bu cihaza deneme bildirimi gönder"
            className="h-12 rounded-xl border border-slate-600 px-3 font-semibold text-slate-200 active:bg-slate-700 disabled:opacity-60"
          >
            🔔 Test
          </button>
        ) : null}
        <button
          type="button"
          onClick={logout}
          disabled={busy}
          className="h-12 rounded-xl bg-slate-700 px-4 font-bold active:bg-slate-600 disabled:opacity-60"
        >
          Çıkış
        </button>
      </div>

      {user.role === 'admin' ? (
        <nav className="border-t border-slate-800 bg-slate-800/60">
          <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-2">
            {ADMIN_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}

      {notify === 'ios-browser' ? (
        <div className="bg-amber-400 px-4 py-3 text-center font-bold text-amber-950">
          {'📲 Bildirim almak için Paylaş -> Ana Ekrana Ekle yapın'}
        </div>
      ) : null}
      {notify === 'denied' ? (
        <div className="bg-red-600 px-4 py-2 text-center text-sm font-semibold">
          Bildirimler engellenmiş. Tarayıcı/uygulama ayarlarından bu site için bildirim iznini açın.
        </div>
      ) : null}
      {notify === 'unsupported' ? (
        <div className="bg-slate-700 px-4 py-2 text-center text-sm">
          Bu tarayıcı anlık bildirimleri desteklemiyor (iPhone/iPad için iOS 16.4 veya üstü gerekir).
        </div>
      ) : null}
      {info ? (
        <div className="bg-blue-700 px-4 py-2 text-center text-sm font-semibold">
          {info}
          <button type="button" onClick={() => setInfo(null)} className="ml-3 underline">
            Kapat
          </button>
        </div>
      ) : null}
    </header>
  );
}
