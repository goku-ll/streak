// Offline support: cache the app shell, serve it when there's no network.
const CACHE = 'streak-v35';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'fooddb.js', 'basics.js', 'exercises.js', 'plan.js', 'formulas.js', 'ingredients.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('streak-') && k !== CACHE).map((k) => caches.delete(k))))
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // network first so updates show up, cache as fallback when offline
  e.respondWith(
    fetch(e.request)
      .then((r) => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request))
  );
});
