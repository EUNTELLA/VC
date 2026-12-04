// Created: 2026-12-02 22:03:14
const CACHE_NAME = 'daily-shell-__BUILD_VERSION__';
const SHELL = ['/index.html', '/style.css', '/script.js', '/sync.js', '/pwa.js', '/config.js',
  '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-180.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL.map(async path => {
      const response = await fetch(new Request(new URL(path, self.location.origin), { cache: 'reload', credentials: 'same-origin', redirect: 'error' }));
      const type = response.headers.get('content-type') || '';
      const expected = path.endsWith('.js') ? 'javascript' : path.endsWith('.css') ? 'text/css'
        : path.endsWith('.png') ? 'image/png' : path.endsWith('.svg') ? 'image/svg' : path.endsWith('.html') ? 'text/html' : 'json';
      if (!response.ok || response.redirected || !type.includes(expected)) throw new Error('App shell is unavailable');
      if (path === '/index.html' && !(await response.clone().text()).includes('name="daily-app"')) throw new Error('Authentication page cannot be cached');
      await cache.put(path, response);
    }));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('daily-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!SHELL.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(path)) || fetch(event.request);
  })());
});
