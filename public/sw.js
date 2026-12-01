// Service Worker para PowerCool PWA
const CACHE_NAME = 'powercool-static-v6';
const PUSH_CACHE = 'powercool-push-receipts-v1';
const urlsToCache = ['/icon-192.png', '/icon-512.png'];

// Instalación del Service Worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );

  self.skipWaiting();
});

// Activación del Service Worker
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName.startsWith('powercool-') && cacheName !== CACHE_NAME && cacheName !== PUSH_CACHE) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );

  self.clients.claim();
});

// Estrategia de cache: Network First, fallback to Cache
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // No interceptar requests cross-origin (ej: Supabase) para evitar errores de red del SW
  if (url.origin !== self.location.origin) {
    return;
  }

  // La autenticacion debe ir siempre directa a red para no interferir con tokens, redirects o hashes.
  if (!(url.pathname.startsWith('/_next/static/') || urlsToCache.includes(url.pathname))) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (!response) {
          return Response.error();
        }

        if (response.ok) {
          const responseToCache = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => {
            return cache.put(event.request, responseToCache);
          }));
        }

        return response;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }

        return new Response('Sin conexion', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});

// Never trust notification text or navigation supplied in a payload.
const PUSH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (data?.version !== 1 || !PUSH_ID.test(data.id || '') || !PUSH_ID.test(data.receiptToken || '')) return;
    const cache = await caches.open(PUSH_CACHE);
    const receiptUrl = self.location.origin + '/__push_received/' + data.id;
    const previous = await cache.match(receiptUrl);
    let displayed = !!previous;
    if (!previous) {
      try {
        await self.registration.showNotification('PowerCool', {
          body: 'Hay avisos pendientes. Abre PowerCool para revisarlos.',
          icon: '/icon-192.png', badge: '/icon-192.png', tag: 'powercool:' + data.id,
          renotify: false, data: { url: '/', id: data.id },
        });
        displayed = true;
        await cache.put(receiptUrl, new Response(JSON.stringify({ displayedAt: Date.now() })));
      } catch { displayed = false; }
    }
    // Receipt means the browser ran this push handler, not that a person read it.
    try {
      await fetch('/api/push/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: data.id, token: data.receiptToken, displayed }), credentials: 'omit' });
    } catch { /* The provider's accepted status is retained if acknowledgement is offline. */ }
    // Keep only a bounded number of non-sensitive deduplication markers.
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - 200)).map((key) => cache.delete(key)));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) { await existing.navigate('/'); await existing.focus(); }
    else await self.clients.openWindow('/');
  })());
});
