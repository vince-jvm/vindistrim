// Vindi Stream Service Worker for Push Notifications

const APP_SHELL_CACHE = 'vindi-app-shell-v1';
const MAX_CACHED_ASSETS = 80;

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('vindi-app-shell-') && key !== APP_SHELL_CACHE)
        .map((key) => caches.delete(key))))
      .then(() => clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  if (
    url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/rest/')
    || url.pathname.startsWith('/auth/')
    || url.pathname.startsWith('/functions/')
    || url.pathname.startsWith('/storage/')
  ) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(async (response) => {
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          try {
            const cache = await caches.open(APP_SHELL_CACHE);
            await cache.put('/', response.clone());
          } catch (error) {
            console.error('Could not cache the app shell:', error);
          }
        }
        return response;
      }).catch(async () => {
        const cachedShell = await caches.match('/');
        return cachedShell || new Response('VindiStream is offline and this page has not been saved yet.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
    return;
  }

  if (!['script', 'style', 'font', 'image'].includes(request.destination)) return;
  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(APP_SHELL_CACHE);
        const cachedAsset = await cache.match(request);
        if (cachedAsset) return cachedAsset;

        const response = await fetch(request);
        if (response.ok) {
          try {
            await cache.put(request, response.clone());
          } catch (error) {
            console.error('Could not cache an app asset:', error);
            return response;
          }
          const keys = await cache.keys();
          if (keys.length > MAX_CACHED_ASSETS) {
            await Promise.all(keys.slice(0, keys.length - MAX_CACHED_ASSETS).map((key) => cache.delete(key)));
          }
        }
        return response;
      } catch (error) {
        console.error('Could not read the app asset cache:', error);
        return fetch(request);
      }
    })()
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'Vindi Stream', body: 'You have a new notification', icon: '/vindi-logo.svg?v=2', url: '/' };

  try {
    if (event.data) {
      const payload = event.data.json();
      data = { ...data, ...payload };
    }
  } catch (e) {
    if (event.data) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || '/vindi-logo.svg?v=2',
    badge: '/vindi-logo.svg?v=2',
    vibrate: [100, 50, 100],
    data: { url: data.url || '/' },
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' }
    ],
    tag: data.tag || 'vindi-notification',
    renotify: true,
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  const url = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          client.navigate(url);
          return;
        }
      }
      return clients.openWindow(url);
    })
  );
});
