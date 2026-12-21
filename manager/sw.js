/* LWH PTO — Manager service worker
   Bump VERSION whenever you upload changed files so phones pick them up. */
const VERSION = 'lwhpto-mgr-v1.2.0';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  '../assets/js/manager.js?v=1.2.0',
  '../assets/js/manager-people.js?v=1.2.0',
  '../assets/icons/mgr-192.png',
  '../assets/img/logo.png',
  '../assets/css/theme.css?v=1.2.0',
  '../assets/js/config.js?v=1.2.0',
  '../assets/js/common.js?v=1.2.0',
  '../assets/js/login.js?v=1.2.0',
  '../assets/fonts/oswald-latin-500-normal.woff2',
  '../assets/fonts/oswald-latin-700-normal.woff2',
  '../assets/fonts/inter-latin-400-normal.woff2',
  '../assets/fonts/inter-latin-600-normal.woff2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('lwhpto-mgr-') && k !== VERSION).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // API calls are POST — never cached
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;             // weather / Google go straight to network
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    // network-first for pages so updates show up right away
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  // stale-while-revalidate for css/js/fonts/icons
  e.respondWith(caches.match(req).then(cached => {
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => cached);
    return cached || net;
  }));
});
