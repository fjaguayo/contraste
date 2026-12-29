// Contraste web: guarda la aplicación para que abra al instante y sin conexión.
// Las consultas (lector, verificadores...) siempre van a la red.
const VERSION = 'contraste-web-__VERSION__';
const SHELL = [
  './', 'index.html', 'app.css', 'app.js', 'i18n.js', 'config.js', 'manifest.webmanifest',
  'lib/panel.css', 'lib/domains.js', 'lib/scoring.js', 'lib/detect.js', 'lib/claims.js', 'lib/article.js', 'lib/lookup.js',
  '_locales/es/messages.json', '_locales/en/messages.json', '_locales/pt_BR/messages.json', '_locales/pt_PT/messages.json',
  'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Primero la red (para recibir mejoras), la copia guardada si no hay conexión.
  // Al compartir, la dirección lleva ?url=…: se sirve la misma página.
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && e.request.mode !== 'navigate') {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(key, { ignoreSearch: true }).then((r) => r || caches.match('./')))
  );
});
