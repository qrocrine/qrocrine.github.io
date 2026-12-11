/* QROCrine Android : petit pont entre le site et l'appli.
   Couleurs des barres du téléphone, bouton Retour, fiches PDF et figures. */
(function () {
  if (window.__qrA) return;
  var A = window.QROCrineAndroid;
  if (!A) return;
  window.__qrA = true;
  window.QROCRINE_APP = 'android';

  /* Dans l'appli, le site se sait « installé » (pas de carte « Installer l'appli », textes adaptés). */
  try {
    var mm = window.matchMedia && window.matchMedia.bind(window);
    if (mm) window.matchMedia = function (q) {
      if (/display-mode\s*:\s*(standalone|fullscreen)/.test(String(q))) {
        var f = function () { };
        return { matches: true, media: String(q), onchange: null, addEventListener: f, removeEventListener: f, addListener: f, removeListener: f, dispatchEvent: function () { return false; } };
      }
      return mm(q);
    };
  } catch (e) { }

  /* ── Couleurs des barres système : suivent le thème du site (clair, sombre, sépia, auto) ── */
  function hex(c) {
    var m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(c || '');
    if (!m || (m[4] !== undefined && +m[4] === 0)) return null;
    return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + (+n).toString(16)).slice(-2); }).join('');
  }
  var last = '';
  function report() {
    var b = document.body;
    if (!b) return;
    var top = hex(getComputedStyle(b).backgroundColor) || hex(getComputedStyle(document.documentElement).backgroundColor);
    if (!top) return;
    var bot = top, t = document.getElementById('tabbar');
    if (t && !b.classList.contains('kb')) {
      var cs = getComputedStyle(t);
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && t.offsetHeight > 0) bot = hex(cs.backgroundColor) || top;
    }
    var k = top + '|' + bot;
    if (k !== last) { last = k; try { A.setBars(top, bot); } catch (e) { } }
  }
  var sch;
  function later() { clearTimeout(sch); sch = setTimeout(report, 50); }

  /* ── Bouton Retour : fermer d'abord ce qui est ouvert (figure, menus), sinon dire où on est ── */
  function shown(el) { return !!el && el.isConnected && !el.hidden && el.getClientRects().length > 0; }
  function esc() {
    var o = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', o));
  }
  window.__qrBack = function () {
    try {
      if (document.fullscreenElement && document.exitFullscreen) { document.exitFullscreen(); return 'closed'; }
      var f = document.querySelector('.figlb');
      if (f) { var x = f.querySelector('.figx'); if (x) x.click(); else f.remove(); return 'closed'; }
      var dl = Array.prototype.slice.call(document.querySelectorAll('[aria-modal="true"],[role="dialog"],dialog[open]')).filter(shown).pop();
      if (dl) {
        var c = dl.querySelector('[aria-label="Fermer"],[data-close],.close,.x');
        if (c) { c.click(); if (!shown(dl)) return 'closed'; }
        if (dl.tagName === 'DIALOG' && dl.close) { dl.close(); return 'closed'; }
        esc(); if (!shown(dl)) return 'closed';
      }
      var po = document.getElementById('poM');
      if (shown(po)) { esc(); if (!shown(po)) return 'closed'; }
      var kp = document.getElementById('kbP'), kb = document.getElementById('kbB');
      if (shown(kp) && kb) { kb.click(); if (!shown(kp)) return 'closed'; }
      var ff = document.querySelector('.ffb[aria-expanded="true"]');
      if (ff && shown(ff)) { ff.click(); return 'closed'; }
      var cp = document.querySelector('.cpanel:not([hidden])');
      if (shown(cp)) { esc(); if (!shown(cp)) return 'closed'; }
    } catch (e) { }
    return 'route:' + (location.hash.replace(/^#\/?/, '').split('/')[0] || '');
  };

  /* ── Fiches PDF et figures : lues via le cache du site (donc aussi hors connexion), affichées dans l'appli ── */
  var seq = 0;
  function kind(u) {
    var p = u.pathname.toLowerCase();
    if (/\.pdf$/.test(p)) return 'pdf';
    if (/\.(png|jpe?g|webp|gif|svg)$/.test(p)) return 'img';
    return null;
  }
  function titleOf(a, u) {
    var t = '';
    var lb = a && a.closest && a.closest('.figlb');
    if (lb) { var cap = lb.querySelector('.figcap'); t = cap ? cap.textContent : 'Figure'; }
    else if (a) t = a.getAttribute('title') && !/réviser/i.test(a.getAttribute('title')) ? a.getAttribute('title') : a.textContent;
    t = (t || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 90) t = decodeURIComponent(u.pathname.split('/').pop()).replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
    return t;
  }
  window.__qrOpenDoc = function (href, title) {
    var u = new URL(href, location.href), k = kind(u), id = 'd' + (++seq);
    if (!k) return false;
    var name = decodeURIComponent(u.pathname.split('/').pop()) || (k === 'pdf' ? 'document.pdf' : 'figure.png');
    A.docStart(id, name, k, title || name);
    fetch(u.href).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.blob();
    }).then(function (b) {
      var CH = 393216, pos = 0;
      function next() {
        if (pos >= b.size) { A.docEnd(id); return; }
        var fr = new FileReader();
        fr.onload = function () { var s = String(fr.result); A.docChunk(id, s.slice(s.indexOf(',') + 1)); pos += CH; next(); };
        fr.onerror = function () { A.docFail(id, 'read'); };
        fr.readAsDataURL(b.slice(pos, pos + CH));
      }
      next();
    }).catch(function () { A.docFail(id, navigator.onLine ? 'error' : 'offline'); });
    return true;
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || !kind(u)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.__qrOpenDoc(u.href, titleOf(a, u));
  }, true);

  /* ── Démarrage ── */
  var readySent = false;
  function ready() { if (!readySent) { readySent = true; try { A.ready(); } catch (e) { } } }
  function start() {
    document.documentElement.classList.add('app-android');
    report();
    new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    var t = document.getElementById('tabbar');
    if (t) new MutationObserver(later).observe(t, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('hashchange', later);
    window.addEventListener('resize', later);
    try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', later); } catch (e) { }
    var app = document.getElementById('app');
    var drawn = function () { return app && app.querySelector(':scope > :not(.spin)'); };
    if (!app || drawn()) ready();
    else new MutationObserver(function (m, o) { if (drawn()) { o.disconnect(); setTimeout(ready, 60); } }).observe(app, { childList: true });
    setTimeout(ready, 3000);
    setTimeout(report, 400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
