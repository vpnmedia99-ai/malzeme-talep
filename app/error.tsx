'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow">
        <h1 className="text-2xl font-bold">Bir hata oluştu</h1>
        <p className="mt-2 break-words text-slate-600">{error.message || 'Beklenmeyen bir hata.'}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={reset}
            className="h-14 rounded-xl bg-blue-700 text-lg font-bold text-white active:bg-blue-800"
          >
            Tekrar Dene
          </button>
          <a
            href="/api/auth/logout"
            className="flex h-14 items-center justify-center rounded-xl border-2 border-slate-300 text-lg font-bold text-slate-700"
          >
            Çıkış Yap
          </a>
        </div>
      </div>
    </main>
  );
}
