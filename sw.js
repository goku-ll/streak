// The app's files are kept on the phone as one complete set: it opens at once, also with no network.
// A new version is fetched in the background, checked, and only then takes over (app.js reloads the page when that is safe).
const CACHE = 'streak-v43';
const FONTS = 'streak-fonts';
const HASH = {"index.html": "82cea43bc26611cc", "style.css": "8ec4411314acee0b", "app.js": "8918ac261a8d65e1", "fooddb.js": "35f9035e6a59cf95", "basics.js": "bb7a0673bb1a7144", "exercises.js": "e955b7186c06728c", "plan.js": "49c5a66f47bfc75d", "formulas.js": "a9f1ae7036a01aa2", "ingredients.js": "ff022983fc3315e3", "vendor/pdf.min.js": "978fd1b2d134a98e", "vendor/pdf.worker.min.js": "38cde5311957b86b", "manifest.json": "41d5c86d599f6dce", "icon.svg": "d96d01eafa0fb626", "icon-180.png": "b364f1795b00f6aa", "icon-192.png": "60b8dbc30abb73a7", "icon-512.png": "d0d364396cf128a3"}; // a fingerprint of every file, filled in by tools/make_site.py
const FILES = ['index.html', 'style.css', 'app.js', 'fooddb.js', 'basics.js', 'exercises.js', 'plan.js', 'formulas.js', 'ingredients.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const ROOT = new URL('./', self.location).href;
const keyOf = (f) => `${ROOT}${f}?${HASH[f] || CACHE}`;

async function keep(cache, f) {
  const key = keyOf(f), old = await caches.match(key); // unchanged since the last version: no need to download it again
  if (old) return cache.put(key, old);
  const r = await fetch(key, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  if (HASH[f]) {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()));
    const hex = [...sum].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
    if (hex !== HASH[f]) throw new Error(`${f}: not the new one yet`); // the server still hands out the old file: keep the old version and try later
  }
  return cache.put(key, r);
}
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => keep(c, f)))).then(() => self.skipWaiting())
));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('streak-') && k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { // the letters: kept after the first time
    e.respondWith(caches.open(FONTS).then(async (c) => {
      const old = await c.match(e.request); if (old) return old;
      const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r;
    }));
    return;
  }
  const f = url.href.startsWith(ROOT) ? url.href.slice(ROOT.length).split(/[?#]/)[0] || 'index.html' : '';
  if (!FILES.includes(f)) return;
  e.respondWith(caches.match(keyOf(f)).then((r) => r || fetch(e.request)));
});
