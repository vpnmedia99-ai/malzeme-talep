'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import TopBar from '@/components/TopBar';
import { EmptyState, ErrorBox, Loading, Tabs } from '@/components/ui';
import { apiCall } from '@/lib/api-client';
import { GENERAL_DEPARTMENT, ROLE_LABELS } from '@/lib/labels';
import { ROLES, type Material, type Role, type SessionUser, type UserRow } from '@/lib/types';
import { errorMessage } from '@/lib/validation';

type Tab = 'users' | 'materials';
type Notice = { ok: boolean; text: string };

const inputClass =
  'h-14 w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-lg focus:border-blue-600 focus:outline-none';
const primaryButton =
  'h-14 rounded-xl bg-blue-700 px-5 text-lg font-bold text-white active:bg-blue-800 disabled:opacity-50';
const secondaryButton =
  'h-12 rounded-xl border-2 border-slate-300 bg-white px-4 font-semibold text-slate-700 active:bg-slate-100 disabled:opacity-50';

export default function AdminClient({ user }: { user: SessionUser }) {
  const [tab, setTab] = useState<Tab>('users');

  return (
    <div className="min-h-screen pb-10">
      <TopBar user={user} title="Yönetim" />
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'users', label: 'Kullanıcılar' },
            { value: 'materials', label: 'Malzeme Kataloğu' },
          ]}
        />
        {tab === 'users' ? <UsersPanel currentUserId={user.id} /> : <MaterialsPanel />}
      </main>
    </div>
  );
}

// ============================================================================
// Kullanıcılar
// ============================================================================

function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiCall<{ users?: UserRow[] }>('/api/users');
      setUsers(Array.isArray(data.users) ? data.users : []);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const departments = useMemo(() => {
    const set = new Set<string>([GENERAL_DEPARTMENT]);
    users.forEach((u) => {
      if (u.department) set.add(u.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [users]);

  const visible = useMemo(() => {
    const term = filter.trim().toLocaleLowerCase('tr');
    if (!term) return users;
    return users.filter((u) =>
      `${u.full_name} ${u.sicil_no} ${u.department ?? ''} ${ROLE_LABELS[u.role]}`
        .toLocaleLowerCase('tr')
        .includes(term),
    );
  }, [users, filter]);

  return (
    <div className="space-y-4">
      <datalist id="department-options">
        {departments.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>

      <NewUserForm onCreated={load} />

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Kullanıcılar ({users.length})</h2>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Ara: ad, sicil, bölüm, rol"
            className="h-12 w-full max-w-xs rounded-xl border-2 border-slate-300 px-3 focus:border-blue-600 focus:outline-none"
          />
        </div>
        {error ? <ErrorBox text={error} /> : null}
        {loading ? (
          <Loading />
        ) : visible.length === 0 ? (
          <EmptyState text="Kullanıcı bulunamadı." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((u) => (
              <UserRowItem key={u.id} u={u} isSelf={u.id === currentUserId} onChanged={load} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RoleSelect({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Role)} className={inputClass}>
      {ROLES.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </select>
  );
}

function NewUserForm({ onCreated }: { onCreated: () => Promise<void> }) {
  const [sicil, setSicil] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('formen');
  const [department, setDepartment] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const submit = async () => {
    setNotice(null);
    if (!sicil.trim() || !name.trim()) {
      setNotice({ ok: false, text: 'Sicil no ve ad soyad gerekli.' });
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setNotice({ ok: false, text: 'PIN 4-8 haneli rakamlardan oluşmalı.' });
      return;
    }
    setBusy(true);
    try {
      await apiCall('/api/users', 'POST', {
        sicil_no: sicil.trim(),
        full_name: name.trim(),
        role,
        department: department.trim(),
        pin,
      });
      setNotice({ ok: true, text: `${name.trim()} eklendi. Sicil: ${sicil.trim()}` });
      setSicil('');
      setName('');
      setPin('');
      await onCreated();
    } catch (e) {
      setNotice({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-xl font-bold">Yeni Kullanıcı</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="block">
          <span className="mb-1 block font-semibold">Sicil No</span>
          <input value={sicil} onChange={(e) => setSicil(e.target.value)} className={inputClass} autoComplete="off" />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">Ad Soyad</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} autoComplete="off" />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">Rol</span>
          <RoleSelect value={role} onChange={setRole} />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">Bölüm</span>
          <input
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            list="department-options"
            placeholder={`Boşsa: ${GENERAL_DEPARTMENT}`}
            className={inputClass}
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">PIN (4-8 rakam)</span>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            className={inputClass}
            autoComplete="off"
          />
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
            {busy ? 'Ekleniyor…' : '+ Kullanıcı Ekle'}
          </button>
        </div>
      </form>
      <p className="mt-2 text-sm text-slate-500">
        Müdürler yalnızca kendi bölümlerinin taleplerini görür; bölümü &quot;{GENERAL_DEPARTMENT}&quot; olan müdür tüm
        bölümleri görür. Formenin talepleri formenin bölümüne açılır. Bölüm adlarını herkes için aynı yazın.
      </p>
      {notice ? (
        <p className={`mt-2 rounded-xl p-3 font-semibold ${notice.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
          {notice.text}
        </p>
      ) : null}
    </section>
  );
}

function UserRowItem({ u, isSelf, onChanged }: { u: UserRow; isSelf: boolean; onChanged: () => Promise<void> }) {
  const [mode, setMode] = useState<'view' | 'pin' | 'edit'>('view');
  const [pin, setPin] = useState('');
  const [name, setName] = useState(u.full_name);
  const [role, setRole] = useState<Role>(u.role);
  const [department, setDepartment] = useState(u.department ?? '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const locked = u.locked_until !== null && new Date(u.locked_until).getTime() > Date.now();

  const open = (next: 'view' | 'pin' | 'edit') => {
    setMode(next);
    setNotice(null);
    setPin('');
    setName(u.full_name);
    setRole(u.role);
    setDepartment(u.department ?? '');
  };

  const action = async (task: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await task();
      setNotice({ ok: true, text: success });
      setMode('view');
      await onChanged();
    } catch (e) {
      setNotice({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const resetPin = () => {
    if (!/^\d{4,8}$/.test(pin)) {
      setNotice({ ok: false, text: 'PIN 4-8 haneli rakamlardan oluşmalı.' });
      return;
    }
    void action(() => apiCall(`/api/users/${u.id}/pin`, 'POST', { pin }), 'PIN güncellendi.');
  };

  const saveEdit = () => {
    if (!name.trim()) {
      setNotice({ ok: false, text: 'Ad soyad boş olamaz.' });
      return;
    }
    void action(
      () =>
        apiCall(`/api/users/${u.id}`, 'PATCH', {
          full_name: name.trim(),
          role,
          department: department.trim(),
        }),
      'Kullanıcı güncellendi.',
    );
  };

  const toggleActive = () => {
    void action(
      () => apiCall(`/api/users/${u.id}`, 'PATCH', { is_active: !u.is_active }),
      u.is_active ? 'Kullanıcı pasif yapıldı.' : 'Kullanıcı aktif yapıldı.',
    );
  };

  return (
    <li className={`py-3 ${u.is_active ? '' : 'opacity-60'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-lg font-bold">
            {u.full_name}
            {isSelf ? <span className="ml-2 text-sm font-normal text-blue-700">(siz)</span> : null}
          </div>
          <div className="text-sm text-slate-600">
            Sicil: <b>{u.sicil_no}</b> · {ROLE_LABELS[u.role]} · {u.department || GENERAL_DEPARTMENT}
            {!u.is_active ? <span className="ml-2 font-bold text-red-600">PASİF</span> : null}
            {locked ? <span className="ml-2 font-bold text-orange-600">KİLİTLİ</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => open(mode === 'pin' ? 'view' : 'pin')}>
            PIN Sıfırla
          </button>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => open(mode === 'edit' ? 'view' : 'edit')}>
            Düzenle
          </button>
          {!isSelf ? (
            <button
              type="button"
              disabled={busy}
              onClick={toggleActive}
              className={`h-12 rounded-xl px-4 font-semibold disabled:opacity-50 ${
                u.is_active ? 'bg-red-50 text-red-700 active:bg-red-100' : 'bg-green-50 text-green-700 active:bg-green-100'
              }`}
            >
              {u.is_active ? 'Pasif Yap' : 'Aktif Yap'}
            </button>
          ) : null}
        </div>
      </div>

      {mode === 'pin' ? (
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Yeni PIN (4-8 rakam)</span>
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              inputMode="numeric"
              autoFocus
              className={`${inputClass} w-48`}
            />
          </label>
          <button type="button" disabled={busy} onClick={resetPin} className={primaryButton}>
            Kaydet
          </button>
        </div>
      ) : null}

      {mode === 'edit' ? (
        <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-semibold">Ad Soyad</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Rol</span>
            <RoleSelect value={role} onChange={setRole} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Bölüm</span>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              list="department-options"
              placeholder={GENERAL_DEPARTMENT}
              className={inputClass}
            />
          </label>
          <div className="sm:col-span-4">
            <button type="button" disabled={busy} onClick={saveEdit} className={primaryButton}>
              Kaydet
            </button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p className={`mt-2 text-sm font-semibold ${notice.ok ? 'text-green-700' : 'text-red-600'}`}>{notice.text}</p>
      ) : null}
    </li>
  );
}

// ============================================================================
// Malzeme kataloğu
// ============================================================================

type ParsedMaterial = { code: string | null; name: string; default_unit: string };

const HEADER_WORDS = [
  'ad',
  'adı',
  'adi',
  'isim',
  'name',
  'malzeme',
  'malzeme adı',
  'malzeme adi',
  'tanım',
  'tanim',
  'açıklama',
  'aciklama',
];

function splitColumns(line: string): string[] {
  const separator = line.includes('\t') ? '\t' : line.includes(';') ? ';' : line.includes(',') ? ',' : null;
  const parts = separator ? line.split(separator) : [line];
  return parts.map((part) =>
    part
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .replace(/""/g, '"')
      .trim(),
  );
}

/**
 * Yapıştırılan metni ayrıştırır. Sütun ayırıcı: sekme (Excel'den kopyala), noktalı virgül ya da virgül.
 *  3+ sütun: Kod ; Malzeme Adı ; Birim
 *  2 sütun : Malzeme Adı ; Birim
 *  1 sütun : Malzeme Adı
 */
function parseMaterialText(text: string): ParsedMaterial[] {
  const result: ParsedMaterial[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const cols = splitColumns(line);
    let code = '';
    let name = '';
    let unit = '';
    if (cols.length >= 3) {
      code = cols[0];
      name = cols[1];
      unit = cols[2];
    } else if (cols.length === 2) {
      name = cols[0];
      unit = cols[1];
    } else {
      name = cols[0];
    }
    // İlk satır başlık satırıysa atla
    if (result.length === 0 && HEADER_WORDS.includes(name.toLocaleLowerCase('tr'))) continue;
    if (!name) continue;
    result.push({ code: code || null, name, default_unit: unit || 'Adet' });
  }
  return result;
}

function MaterialsPanel() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const parsed = useMemo(() => parseMaterialText(text), [text]);

  const importAll = async () => {
    if (parsed.length === 0) return;
    setBusy(true);
    setNotice(null);
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    try {
      for (let i = 0; i < parsed.length; i += 500) {
        const chunk = parsed.slice(i, i + 500);
        const res = await apiCall<{ inserted?: number; updated?: number; skipped?: number }>(
          '/api/materials',
          'POST',
          { items: chunk },
        );
        inserted += res.inserted ?? 0;
        updated += res.updated ?? 0;
        skipped += res.skipped ?? 0;
      }
      setNotice({
        ok: true,
        text: `${inserted} yeni malzeme eklendi, ${updated} kod güncellendi, ${skipped} satır atlandı (zaten var).`,
      });
      setText('');
    } catch (e) {
      setNotice({
        ok: false,
        text: `${errorMessage(e)} (Şimdiye kadar: ${inserted} eklendi, ${updated} güncellendi.)`,
      });
    } finally {
      setBusy(false);
      setReloadKey((k) => k + 1);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-xl font-bold">Toplu Malzeme Ekle</h2>
        <p className="mt-1 text-sm text-slate-600">
          Excel&apos;den sütunları kopyalayıp yapıştırabilir ya da her satıra bir malzeme yazabilirsiniz. Biçim:{' '}
          <code className="rounded bg-slate-100 px-1">Kod;Malzeme Adı;Birim</code> veya{' '}
          <code className="rounded bg-slate-100 px-1">Malzeme Adı;Birim</code> veya sadece{' '}
          <code className="rounded bg-slate-100 px-1">Malzeme Adı</code>. Birim boşsa &quot;Adet&quot; olur. Kodu
          aynı olan kayıt güncellenir, kodsuz aynı isim tekrar eklenmez.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder={'VD-M8-20;Civata M8x20 Galvaniz;Adet\nKBL-3x2.5;Kablo NYAF 3x2,5;Metre\nEldiven Nitril;Çift'}
          className="mt-3 w-full rounded-xl border-2 border-slate-300 p-3 font-mono text-base focus:border-blue-600 focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy || parsed.length === 0} onClick={() => void importAll()} className={primaryButton}>
            {busy ? 'Ekleniyor…' : `Kataloğa Ekle (${parsed.length})`}
          </button>
          {text ? (
            <button type="button" disabled={busy} onClick={() => setText('')} className={secondaryButton}>
              Temizle
            </button>
          ) : null}
        </div>
        {notice ? (
          <p className={`mt-3 rounded-xl p-3 font-semibold ${notice.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
            {notice.text}
          </p>
        ) : null}

        {parsed.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <p className="mb-2 text-sm font-semibold text-slate-600">
              Önizleme {parsed.length > 30 ? `(ilk 30 / ${parsed.length})` : `(${parsed.length})`}
            </p>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1 pr-3">Kod</th>
                  <th className="py-1 pr-3">Malzeme Adı</th>
                  <th className="py-1">Birim</th>
                </tr>
              </thead>
              <tbody>
                {parsed.slice(0, 30).map((m, i) => (
                  <tr key={`${i}-${m.name}`} className="border-b border-slate-100">
                    <td className="py-1 pr-3 text-slate-500">{m.code ?? '—'}</td>
                    <td className="py-1 pr-3 font-semibold">{m.name}</td>
                    <td className="py-1">{m.default_unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <CatalogBrowser reloadKey={reloadKey} />
    </div>
  );
}

function CatalogBrowser({ reloadKey }: { reloadKey: number }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Material[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const term = query.trim();
    const timer = setTimeout(() => {
      setLoading(true);
      const url = term ? `/api/materials?q=${encodeURIComponent(term)}&limit=50` : '/api/materials?limit=50';
      apiCall<{ materials?: Material[]; total?: number }>(url)
        .then((data) => {
          if (cancelled) return;
          setItems(Array.isArray(data.materials) ? data.materials : []);
          if (!term && typeof data.total === 'number') setTotal(data.total);
          setError(null);
        })
        .catch((e: unknown) => {
          if (!cancelled) setError(errorMessage(e));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, reloadKey]);

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Katalog{total !== null ? ` (${total} kayıt)` : ''}</h2>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Katalogda ara"
          className="h-12 w-full max-w-xs rounded-xl border-2 border-slate-300 px-3 focus:border-blue-600 focus:outline-none"
        />
      </div>
      {error ? <ErrorBox text={error} /> : null}
      {loading && items.length === 0 ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState text="Katalogda malzeme yok." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">
                <b>{m.name}</b>
                {m.code ? <span className="ml-2 text-sm text-slate-500">{m.code}</span> : null}
              </span>
              <span className="shrink-0 text-sm text-slate-500">{m.default_unit}</span>
            </li>
          ))}
        </ul>
      )}
      {items.length >= 50 ? (
        <p className="mt-2 text-sm text-slate-500">İlk 50 kayıt gösteriliyor; aramayı daraltın.</p>
      ) : null}
    </section>
  );
}
