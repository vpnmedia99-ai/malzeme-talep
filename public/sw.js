/* Malzeme Talep — Service Worker (Web Push) */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Malzeme Talep', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Malzeme Talep';
  const urgent = data.urgent === true;
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: data.url || '/' },
    requireInteraction: urgent,
    vibrate: urgent ? [400, 150, 400, 150, 400] : [200],
  };
  if (data.tag) {
    options.tag = data.tag;
    options.renotify = true;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        // Açık pencere varsa: öne getir ve ilgili sayfaya yönlendir
        try {
          await client.focus();
        } catch (e) {
          /* yoksay */
        }
        if (client.url !== targetUrl) {
          try {
            if ('navigate' in client) {
              await client.navigate(targetUrl);
            } else {
              client.postMessage({ type: 'navigate', url: targetUrl });
            }
          } catch (e) {
            client.postMessage({ type: 'navigate', url: targetUrl });
          }
        }
        return;
      }
      // Açık pencere yoksa yeni pencere aç
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
