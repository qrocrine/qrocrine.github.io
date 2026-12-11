/* QROCrine — service worker : révision hors ligne et mises à jour.
   Page, app.js, config.js : réseau d'abord (vérification rapide auprès du serveur), copie locale si le réseau tarde ou manque.
   data.js (les questions, le plus gros fichier) : copie locale tout de suite, vérification en arrière-plan ;
   si les questions ont changé, la page propose « Actualiser ».
   Fiches : réseau d'abord, copie locale hors connexion. Polices, images et bibliothèque Supabase : copie locale d'abord.
   Appli installée : les fiches et figures citées dans data.js sont gardées sur l'appareil (« warm »), pour réviser sans connexion. Les appels à la base Supabase ne passent jamais par le cache. */
const CACHE = 'qrocrine-v9';
const SHELL = ['./', 'app.js', 'data.js', 'config.js', 'logo.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'manifest.webmanifest', 'icon-maskable-192.png', 'icon-maskable-512.png',
  'fonts/carlito-latin-400-normal.woff2', 'fonts/carlito-latin-700-normal.woff2', 'fonts/sora-latin-700-normal.woff2', 'fonts/sora-latin-600-normal.woff2', 'fonts/sora-latin-300-normal.woff2'];
const CDN = ['cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// La page d'accueil du site est rangée sous une seule clé ; une fiche HTML ouverte dans un onglet garde la sienne.
const keyOf = req => { const u = new URL(req.url); u.search = ''; u.hash = ''; const root = new URL('./', self.registration.scope).href;
  return u.href === root || u.href === root + 'index.html' ? root : u.href; };
async function networkFirst(req, wait) {
  const c = await caches.open(CACHE), k = keyOf(req);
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
    const c = await caches.open(CACHE), d = await c.match(new URL('data.js', self.registration.scope).href);
    if (!d) return;
    const txt = await d.text(), seen = new Set();
    for (const m of txt.matchAll(/(?:fiches|img)\/[\w\-./]+\.(?:pdf|html|png|jpe?g|webp|svg)/g)) seen.add(new URL(m[0], self.registration.scope).href);
    for (const u of seen) { if (await c.match(u)) continue; try { const r = await fetch(u, { credentials: 'same-origin' }); if (r && r.ok) await c.put(u, r); } catch { } }
  } catch { }
}
self.addEventListener('message', e => { if (e.data && e.data.type === 'warm') e.waitUntil(warm()); });
async function cacheFirst(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (u.pathname.endsWith('/data.js')) e.respondWith(staleRevalidate(req, e));
    else if (u.pathname.includes('/fiches/')) e.respondWith(networkFirst(req, 4000));
    else if (req.mode === 'navigate' || /\.(html|js|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/')) e.respondWith(networkFirst(req, req.mode === 'navigate' ? 3500 : 4000));
    else e.respondWith(cacheFirst(req));
  } else if (CDN.includes(u.hostname)) e.respondWith(cacheFirst(req));
});
