/* QROCrine — service worker : révision hors ligne et mises à jour.
   Page, app.js, config.js : réseau d'abord (vérification rapide auprès du serveur), copie locale si le réseau tarde ou manque.
   data.js (les questions, le plus gros fichier) : copie locale tout de suite, vérification en arrière-plan ;
   si les questions ont changé, la page propose « Actualiser ».
   Fiches : réseau d'abord, copie locale hors connexion. Polices, images et bibliothèque Supabase : copie locale d'abord.
   Appli installée : les fiches et figures citées dans data.js sont gardées sur l'appareil (« warm »), pour réviser sans connexion. Les appels à la base Supabase ne passent jamais par le cache. */
const CACHE = 'qrocrine-v67';
// Fichiers qui changent rarement (fiches, figures, polices, bibliothèques) : cache durable, gardé d'une version du site à l'autre,
// pour ne pas tout retélécharger à chaque mise à jour.
const FILES = 'qrocrine-files-v1';
const FONTS = ['carlito-greek-400-normal', 'carlito-greek-400-italic', 'carlito-greek-700-normal', 'carlito-latin-400-italic', 'carlito-latin-ext-400-normal', 'carlito-latin-ext-400-italic', 'carlito-latin-ext-700-normal',
  'sora-latin-ext-300-normal', 'sora-latin-ext-600-normal', 'sora-latin-ext-700-normal', 'atkinson-hyperlegible-latin-400-normal', 'atkinson-hyperlegible-latin-700-normal', 'literata-latin-400-normal', 'literata-latin-700-normal', 'amiri-footer-2'].map(f => `fonts/${f}.woff2`);
const LIBS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs'];
const SHELL = ['./', 'app.js', 'data.js', 'config.js', 'logo.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'passeport.js', 'manifest.webmanifest', 'icon-maskable-192.png', 'icon-maskable-512.png',
  'fonts/carlito-latin-400-normal.woff2', 'fonts/carlito-latin-700-normal.woff2', 'fonts/sora-latin-700-normal.woff2', 'fonts/sora-latin-600-normal.woff2', 'fonts/sora-latin-300-normal.woff2'];
const CDN = ['cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  // le site, ses questions, puis fiches, figures, polices et bibliothèques : tout est prêt pour réviser sans connexion dès la première ouverture
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })))).then(warm).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FILES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// La page d'accueil du site est rangée sous une seule clé ; une fiche HTML ouverte dans un onglet garde la sienne.
const keyOf = req => { const u = new URL(req.url); u.search = ''; u.hash = ''; const root = new URL('./', self.registration.scope).href;
  return u.href === root || u.href === root + 'index.html' ? root : u.href; };
async function networkFirst(req, wait, store) {
  const c = await caches.open(store || CACHE), k = keyOf(req);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r && r.ok) c.put(k, r.clone()); return r; });
  const hit = await c.match(k);
  if (!hit) return net;
  return new Promise(res => {
    const t = setTimeout(() => res(hit), wait);
    net.then(r => { clearTimeout(t); res(r && r.ok ? r : hit); }, () => { clearTimeout(t); res(hit); });
  });
}
// Compare le contenu (et non la date de publication, qui change à chaque mise en ligne du site).
async function differs(a, b) {
  try {
    const [x, y] = await Promise.all([a.arrayBuffer(), b.clone().arrayBuffer()]);
    if (x.byteLength !== y.byteLength) return true;
    const [hx, hy] = await Promise.all([crypto.subtle.digest('SHA-256', x), crypto.subtle.digest('SHA-256', y)]);
    const u = new Uint8Array(hx), v = new Uint8Array(hy);
    return u.some((n, i) => n !== v[i]);
  } catch { return false; }
}
async function staleRevalidate(req, e) {
  const c = await caches.open(CACHE), k = keyOf(req), hit = await c.match(k), ref = hit && hit.clone();
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
    if (!r || !r.ok) return r;
    const changed = ref ? await differs(ref, r) : false;
    await c.put(k, r.clone());
    if (changed) (await self.clients.matchAll({ type: 'window' })).forEach(cl => cl.postMessage({ type: 'update' }));
    if (changed) e.waitUntil(warm());
    return r;
  });
  if (hit) { e.waitUntil(net.catch(() => { })); return hit; }
  return net;
}
// Fiches et figures citées par les questions : téléchargées une à une en arrière-plan, seulement celles qui manquent.
async function warm() {
  try {
    const c = await caches.open(FILES), d = await (await caches.open(CACHE)).match(new URL('data.js', self.registration.scope).href);
    const seen = new Set(FONTS.map(f => new URL(f, self.registration.scope).href));
    if (d) for (const m of (await d.text()).matchAll(/(?:fiches|img)\/[\w\-./]+\.(?:pdf|html|png|jpe?g|webp|svg)/g)) seen.add(new URL(m[0], self.registration.scope).href);
    for (const u of seen) { if (await c.match(u)) continue; try { const r = await fetch(u, { credentials: 'same-origin' }); if (r && r.ok) await c.put(u, r); } catch { } }
    // bibliothèques (connexion, lecture des PDF) et les modules qu'elles importent
    const todo = LIBS.slice(), done = new Set();
    while (todo.length && done.size < 60) {
      const u = todo.shift(); if (done.has(u)) continue; done.add(u);
      try { let r = await c.match(u); if (!r) { r = await fetch(u, { mode: 'cors' }); if (!r || !r.ok) continue; await c.put(u, r.clone()); }
        const t = await r.text(); for (const m of t.matchAll(/(?:from|import)\s*\(?\s*["'](\/npm\/[^"']+)["']/g)) todo.push('https://cdn.jsdelivr.net' + m[1]); } catch { }
    }
  } catch { }
}
self.addEventListener('message', e => { if (e.data && e.data.type === 'warm') e.waitUntil(warm()); });
async function cacheFirst(req) {
  const c = await caches.open(FILES), hit = await c.match(req) || await (await caches.open(CACHE)).match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (u.pathname.includes('/video/')) return; // guide vidéo : lu en ligne, jamais gardé dans le cache
    if (u.pathname.endsWith('/data.js')) e.respondWith(staleRevalidate(req, e));
    else if (u.pathname.includes('/fiches/')) e.respondWith(networkFirst(req, 4000, FILES));
    else if (req.mode === 'navigate' || /\.(html|js|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/')) e.respondWith(networkFirst(req, req.mode === 'navigate' ? 3500 : 4000));
    else e.respondWith(cacheFirst(req));
  } else if (CDN.includes(u.hostname)) e.respondWith(cacheFirst(req));
});
