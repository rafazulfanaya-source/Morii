/* Morii 2.0 app-shell service worker. User images are stored in IndexedDB by the app. */
const CACHE_NAME = 'morii-v2-shell-74';
const APP_SHELL = [
  './',
  './index.html',
  './mofira-v2.css',
  './mofira-v2.js',
  './morii-online-data.js',
  './morii-dokkai-reading-lexicon.js',
  './morii-openjlpt-n5.js',
  './morii-openjlpt-n4.js',
  './morii-openjlpt-n3.js',
  './morii-openjlpt-n2.js',
  './morii-openjlpt-n1.js',
  './morii-jitendex-n5.js',
  './morii-jitendex-n4.js',
  './morii-jitendex-n3.js',
  './morii-jitendex-n2.js',
  './morii-jitendex-n1.js',
  './morii-kanjidic-readings.js',
  './morii-dictionary-reference.js',
  './morii-jitendex-id-overlay.js',
  './morii-unmatched-editorial-drafts.js',
  './morii-legacy-candidates.json',
  './mofira-ui-polish.js',
  './morii-dev62.js',
  './mofira-cover.js',
  './manifest.webmanifest',
  './morii-icon.svg',
  './icons/morii-logo.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => (key.startsWith('mofira-v2-shell-') || key.startsWith('morii-v2-shell-')) && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  const isAppAsset = /\.(?:css|js|svg|png|webmanifest|json)$/i.test(url.pathname);
  if (isAppAsset) {
    const network = fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    });
    // A cached shell asset remains usable if the background refresh fails.
    event.waitUntil(network.then(() => undefined).catch(() => undefined));
    event.respondWith(caches.match(request).then(cached => cached || network));
  }
});
