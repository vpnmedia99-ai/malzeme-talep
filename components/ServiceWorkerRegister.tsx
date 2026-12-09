'use client';

import { useEffect } from 'react';

/** Service worker'ı kaydeder ve bildirim tıklamasından gelen yönlendirme mesajlarını dinler. */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err: unknown) => {
      console.warn('Service worker kaydedilemedi:', err);
    });

    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (data && typeof data === 'object' && (data as { type?: unknown }).type === 'navigate') {
        const url = (data as { url?: unknown }).url;
        if (typeof url === 'string') window.location.href = url;
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  return null;
}
