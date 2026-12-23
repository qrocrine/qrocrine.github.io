/* QROCrine — application. */
import { ORGANS, BADGES, TIER, pNew, pFix, pRecord, pBackfill, pMerge, pStats, bState, courseState, pEval, organOf } from './passeport.js?v=1';
const CFG = window.QROCRINE_CONFIG || {};
const OK_HOST = !location.hostname || ['qrocrine.github.io', 'localhost', '127.0.0.1'].includes(location.hostname);
const DATA = (OK_HOST && window.QROCRINE_DATA) || { cartes: [], dossiers: [] };
const ALL_CARDS = DATA.cartes, ALL_CASES = DATA.dossiers, ALL_QCM = DATA.qcm || [], QCAS = DATA.qcmCas || [];
let CARDS = ALL_CARDS, CASES = ALL_CASES, QCMS = ALL_QCM;
const QIDS = new Set(ALL_QCM.map(q => q.id));
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;
/* Notification e-mail des signalements (facultatif) : adresse d'un service de formulaire, par ex. https://formsubmit.co/ajax/<alias>.
   Laisser vide pour n'enregistrer les signalements que dans la base. Peut aussi être défini dans config.js (REPORT_EMAIL_ENDPOINT). */
const REPORT_EMAIL_ENDPOINT = CFG.REPORT_EMAIL_ENDPOINT || '';

const MODS = { endo: ['Endocrinologie', 'var(--endo)'], diab: ['Diabétologie', 'var(--diab)'] };
const PROG = DATA.programme || { endo: { 1: [], 2: [] }, diab: { 1: [], 2: [] } };
const YR = y => y === 1 ? '1re année' : '2e année';
function setK(o) { o.m = o.k[0] === 'e' ? 'endo' : 'diab'; o.y = +o.k[1]; o.ci = +o.k.split('-')[1]; o.cn = PROG[o.m][o.y][o.ci]; }
const ordK = o => (o.m === 'endo' ? 0 : 1000) + o.y * 100 + o.ci;
CARDS.forEach(setK); ALL_QCM.forEach(setK);
const THEMES = { endo: ['Puberté et croissance', 'Hypophyse', 'Thyroïde', 'Surrénales', 'Phosphocalcique', 'Gonades', 'Néoplasies endocriniennes multiples'],
  diab: ['Urgences métaboliques', 'Hypoglycémies', 'Formes particulières de diabète', 'Étiopathogénie du diabète de type 1', 'Diabète de type 1 au quotidien', 'Diabète de type 2 : prise en charge', 'Complications chroniques', 'Pied diabétique', 'Obésité et risque cardio-métabolique', 'Diabète et grossesse', 'Diabète, ménopause et contraception', 'Situations particulières'] };
const thOrd = c => (c.m === 'endo' ? 0 : 100) + Math.max(0, THEMES[c.m].indexOf(c.th));
CASES.forEach((c, i) => c._o = i); CASES.sort((a, b) => thOrd(a) - thOrd(b) || a._o - b._o);
const qhtml = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

const $ = id => document.getElementById(id);
const app = $('app');
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
// Figures d'un dossier clinique : bouton « Voir la figure », ouvre l'image en grand (fonctionne au doigt sur téléphone)
const FIG_ICO = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>';
const figBtns = (c, at, inA) => { const l = (c.fig || []).filter(f => f.at === at && (f.in === 'a') === !!inA); return l.length ? `<div class="figs">${l.map(f => `<button type="button" class="figb" data-src="${esc(f.file)}" data-cap="${esc(f.cap || '')}">${FIG_ICO}<span>Voir la figure${f.cap ? ' · ' + esc(f.cap) : ''}</span></button>`).join('')}</div>` : ''; };
function openFig(src, cap) {
  const o = document.createElement('div'); o.className = 'figlb'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', cap || 'Figure');
  o.innerHTML = `<div class="figlb-in"><button type="button" class="figx" aria-label="Fermer">✕</button><img src="${esc(src)}" alt="${esc(cap || 'Figure du dossier')}">${cap ? `<div class="figcap">${esc(cap)}</div>` : ''}<a class="btn" href="${esc(src)}" target="_blank" rel="noopener">Ouvrir en plein écran</a></div>`;
  const prev = document.activeElement, close = () => { o.remove(); document.removeEventListener('keydown', key); document.body.style.overflow = ''; if (prev && prev.focus) prev.focus(); };
  const key = e => { if (e.key === 'Escape') close(); };
  o.onclick = e => { if (e.target === o || e.target.closest('.figx')) close(); };
  document.addEventListener('keydown', key); document.body.appendChild(o); document.body.style.overflow = 'hidden'; o.querySelector('.figx').focus();
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.figb'); if (b) { e.preventDefault(); e.stopPropagation(); openFig(b.dataset.src, b.dataset.cap); } });
// Fiches de révision liées à une question : bouton sous la réponse, ouvre le PDF dans un nouvel onglet
const FICHES = DATA.fiches || {};
const fiName = f => 'QROCrine-' + String(f).split('/').pop();
const fiBtn = o => { const l = (o && o.fi || []).filter(f => FICHES[f]); return l.length ? `<div class="fiches">${l.map(f => `<a class="fiche" href="${esc(FICHES[f].f)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Ouvrir la fiche pour réviser le thème"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg><span>Fiche · ${esc(FICHES[f].t)}</span></a><a class="fiche-dl" href="${esc(FICHES[f].f)}" download="${esc(fiName(FICHES[f].f))}" onclick="event.stopPropagation()" title="Télécharger la fiche" aria-label="Télécharger la fiche ${esc(FICHES[f].t)}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg></a>`).join('')}</div>` : ''; };
const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/==(.+?)==/g, '<mark>$1</mark>').replace(/!!(.+?)!!/g, '<span class="rd">$1</span>');
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function fmt(t) {
  if (t.indexOf('\n') < 0 && !t.startsWith('| ') && !t.startsWith('• ')) return '<p>' + inl(t) + '</p>';
  const L = t.split('\n'); let o = '', i = 0;
  while (i < L.length) {
    const l = L[i];
    if (l.startsWith('| ')) {
      const rows = []; while (i < L.length && L[i].startsWith('| ')) { rows.push(L[i].slice(2).split(' | ')); i++; }
      o += '<div class="tw"><table><tr>' + rows[0].map(c => '<th>' + inl(c) + '</th>').join('') + '</tr>' +
        rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inl(c) + '</td>').join('') + '</tr>').join('') + '</table></div>'; continue;
    }
    if (l.startsWith('• ')) { o += '<ul>'; while (i < L.length && L[i].startsWith('• ')) { o += '<li>' + inl(L[i].slice(2)) + '</li>'; i++; } o += '</ul>'; continue; }
    if (/^\*\*Update [^*]+\*\*$/.test(l.trim())) { o += '<div class="h upd"><span>' + esc(l.trim().slice(2, -2)) + '</span></div>'; i++; continue; }
    if (/^\*\*[^*]+\*\*\s*:?$/.test(l.trim())) { o += '<div class="h"><span>' + inl(l.trim().replace(/^\*\*|\*\*\s*:?$/g, '')) + '</span></div>'; i++; continue; }
    if (l.trim()) o += '<p>' + inl(l) + '</p>'; i++;
  }
  return o;
}
/* Confort : vibration légère, défilement doux, glisser, filtres repliables */
const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = ok => { try { if (navigator.vibrate && !RM()) navigator.vibrate(ok ? 12 : [18, 70, 18]); } catch (e) { } sfx(ok ? 'ok' : 'ko'); };
/* Effets sonores discrets, fabriqués sur l'appareil (aucun fichier, marche hors connexion) :
   clic mécanique sur un bouton, bref signal pour une bonne réponse, son sourd pour une mauvaise.
   Jamais avant un geste de l'utilisateur ; coupés dans Paramètres > Affichage > Effets sonores. */
let sfxAC = null, sfxNz = null, sfxClk = null, sfxLast = 0, sfxUnl = false;
const sfxOn = () => !!user && (local.get(uk('qrocrine_prefs'), {}) || {}).sfx !== false;
/* Le contexte audio n'est créé et réveillé que pendant un geste (Safari, iPhone, Chrome l'exigent). Au premier geste,
   un son vide d'un échantillon est joué tout de suite : c'est ce qui « déverrouille » l'audio sur iPhone et sur Safari. */
function sfxCtx() { try { if (!sfxAC) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; sfxAC = new AC(); }
  if (sfxAC.state !== 'running' && sfxAC.state !== 'closed') sfxAC.resume().catch(() => { });
  if (!sfxUnl) { sfxUnl = true; const s = sfxAC.createBufferSource(); s.buffer = sfxAC.createBuffer(1, 1, sfxAC.sampleRate); s.connect(sfxAC.destination); s.start(0); }
  return sfxAC; } catch (e) { return null; } }
function sfxPlay(A, kind) {
  try {
    const t = A.currentTime + .01, out = A.createGain(); out.gain.value = .9; out.connect(A.destination);
    const env = (g, peak, a, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
    if (kind === 'click') { // petit déclic : bruit très court filtré, sans hauteur de note
      if (!sfxNz) { sfxNz = A.createBuffer(1, Math.floor(A.sampleRate * .025), A.sampleRate); const d = sfxNz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const n = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); n.buffer = sfxNz; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = .9;
      env(g, 1, .001, .025); n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + .03);
    } else if (kind === 'ok') { // bref signal électronique qui monte légèrement
      const o = A.createOscillator(), g = A.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + .07);
      env(g, .42, .006, .14); o.connect(g); g.connect(out); o.start(t); o.stop(t + .17);
    } else { // son sourd qui descend : distinct sans être agressif, assez haut pour sortir des haut-parleurs de téléphone
      const o = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain(); o.type = 'square'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(220, t + .14);
      f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0; env(g, .30, .008, .17); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + .2);
    }
  } catch (e) { }
}
function sfx(kind) {
  if (kind !== 'click') { clearTimeout(sfxClk); sfxClk = null; }
  if (!sfxOn() || document.visibilityState === 'hidden') return;
  const now = Date.now(); if (kind === 'click' && now - sfxLast < 70) return; sfxLast = now;
  const A = sfxCtx(); if (!A) return;
  if (A.state === 'running') sfxPlay(A, kind); else A.resume().then(() => { if (A.state === 'running') sfxPlay(A, kind); }).catch(() => { });
}
// premier contact avec l'écran ou le clavier : on prépare l'audio dans le geste lui-même
['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (sfxOn() && (!sfxAC || sfxAC.state !== 'running')) sfxCtx(); }, { capture: true, passive: true }));
document.addEventListener('click', e => { const el = e.target && e.target.closest && e.target.closest('button,.btn,.tabbar a,.mo,input[type=checkbox],input[type=radio],select,summary,.fiche,.fiche-dl,.fiv-dl,.figb');
  if (!el || el.disabled || !sfxOn()) return; sfxCtx(); clearTimeout(sfxClk); sfxClk = setTimeout(() => { sfxClk = null; sfx('click'); }, 0); }, true);
const HDR = () => { const t = document.querySelector('.top'); return t ? t.getBoundingClientRect().height : 60; };
function reveal(el) { if (!el) return; const r = el.getBoundingClientRect(), bot = innerHeight * 0.6, at = Math.max(HDR() + 12, innerHeight * 0.3);
  if (r.top < HDR() + 8 || r.top > bot) window.scrollTo({ top: Math.max(0, scrollY + r.top - at), behavior: RM() ? 'auto' : 'smooth' }); }
function toStage(id) { const el = $(id); if (!el) return; const r = el.getBoundingClientRect(); if (r.top < HDR() + 4) window.scrollTo({ top: Math.max(0, scrollY + r.top - HDR() - 10), behavior: 'auto' }); }
function swipe(stageId, fn) {
  let s = null;
  const ok = t => { const st = $(stageId); return st && st.contains(t) && !t.closest('.tw,textarea,input,select,.cpanel,.it-p,.cm-b'); };
  document.addEventListener('touchstart', e => { s = e.touches.length === 1 && ok(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
  document.addEventListener('touchmove', e => { if (s && Math.abs(e.touches[0].clientY - s.y) > 30) s = null; }, { passive: true });
  document.addEventListener('touchend', e => { if (!s) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y, dt = Date.now() - s.t; s = null;
    const sel = window.getSelection && String(window.getSelection()); if (sel) return;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy) && dt < 700) fn(dx < 0 ? 1 : -1); }, { passive: true });
}
const fBtn = (id, pan) => `<button type="button" class="btn ffb" id="${id}" aria-expanded="false" aria-controls="${pan}">${'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>'}<span>Filtres et options</span><b class="ffn" id="${id}N"></b></button>`;
function fBind(id, pan) { const b = $(id); if (b) b.onclick = () => { const p = $(pan), o = !p.classList.contains('open'); p.classList.toggle('open', o); b.setAttribute('aria-expanded', o); }; }
function fCount(id, n) { const e = $(id + 'N'); if (e) { e.textContent = n ? String(n) : ''; e.setAttribute('aria-label', n ? n + ' filtre' + (n > 1 ? 's' : '') + ' actif' + (n > 1 ? 's' : '') : ''); } }
const LENS = [['all', 'Toute la sélection'], ['10', 'Série de 10'], ['20', 'Série de 20'], ['40', 'Série de 40']];
const lenOpts = (cur, per) => LENS.map(([v, l]) => `<option value="${v}"${String(cur || 'all') === v ? ' selected' : ''}>${l}${v === 'all' ? '' : ' · ≈ ' + Math.round(+v * per) + ' min'}</option>`).join('');
/* série : N questions à partir de la première jamais faite, dans l'ordre choisi */
function serPick(items, n, key) {
  const G = []; items.forEach(x => { const g = key(x); if (!G.length || G[G.length - 1].k !== g) G.push({ k: g, v: [x] }); else G[G.length - 1].v.push(x); });
  let i = G.findIndex(g => g.v.some(x => !progress[x.id])); if (i < 0) i = 0;
  const out = []; for (let j = 0; j < G.length && out.length < n; j++) out.push(...G[(i + j) % G.length].v);
  return out.map(x => x.id);
}
/* Clavier du téléphone ouvert : on masque la barre d'onglets pour libérer la place */
const isField = t => t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range)$/.test(t.type)));
document.addEventListener('focusin', e => { if (isField(e.target) && matchMedia('(pointer:coarse)').matches) document.body.classList.add('kb'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('kb'); }, 80));
let tt; function toast(t, ms) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), ms || 2200); }
const local = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } syncMark(k); } };

/* ───────── Backend : Supabase ou démo ───────── */
let sb = null, user = null, progress = {}, authLinkErr = false, ADMIN = false;

/* ───────── Progression partagée entre appareils (table user_state) ─────────
   Objectif du jour, série de jours, révision espacée, journal des réponses (tableau de bord),
   examens blancs et paliers. Copie locale d'abord ; envoi groupé toutes les 3 s au plus.
   Sans la table user_state dans Supabase, tout reste local, sans message. */
const SYNC_KEYS = ['qrocrine_prefs', 'qrocrine_goal', 'qrocrine_srs_on', 'qrocrine_srs', 'qrocrine_daily', 'qrocrine_log', 'qrocrine_exams', 'qrocrine_exam', 'qrocrine_exam_setup', 'qrocrine_milestones', 'qrocrine_plan', 'qrocrine_qdj', 'qrocrine_pass'];
let syncOff = false, syncQuiet = false, syncBusy = false, syncT = null, syncAt = 0;
const smeta = () => 'qrocrine_smeta_' + user.id;
const SRS_DONE = 8.64e15; // carte acquise en révision espacée (gardée pour ne pas revenir d'un autre appareil)
const msort = L => L.map((x, i) => [x, i]).sort((a, b) => a[0].d < b[0].d ? -1 : a[0].d > b[0].d ? 1 : ((a[0].t || 0) - (b[0].t || 0)) || a[1] - b[1]).map(a => a[0]);
const MERGE = {
  qrocrine_daily: (a, b) => { const o = Object.assign({}, a); for (const d in b) o[d] = Math.max(o[d] || 0, b[d] || 0); return o; },
  qrocrine_log: (a, b) => {
    const cnt = L => { const m = new Map(); L.forEach(x => { const k = JSON.stringify(x); m.set(k, (m.get(k) || 0) + 1); }); return m; };
    const A = cnt(a), B = cnt(b), out = []; for (const [k, n] of B) A.set(k, Math.max(A.get(k) || 0, n));
    for (const [k, n] of A) for (let i = 0; i < n; i++) out.push(JSON.parse(k));
    return msort(out).slice(-5000);
  },
  qrocrine_srs: (a, b) => { const o = Object.assign({}, a); for (const id in b) { const x = o[id], y = b[id]; if (!x || (y.u || 0) > (x.u || 0) || ((y.u || 0) === (x.u || 0) && y.due > x.due)) o[id] = y; } return o; },
  qrocrine_exams: (a, b) => { const m = new Map(); a.concat(b).forEach(x => m.set(x.at, x)); return [...m.values()].sort((x, y) => x.at - y.at).slice(-100); },
  qrocrine_pass: (a, b) => pMerge(a, b),
  qrocrine_milestones: (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = [...new Set([...(o[k] || []), ...(b[k] || [])])]; return o; },
};
function syncMark(k) {
  if (syncQuiet || DEMO || !user || !user.id) return;
  const K = SYNC_KEYS.find(K => k === K + '_' + user.id); if (!K) return;
  const M = local.get(smeta(), {}); M[K] = Object.assign({ e: 0 }, M[K], { t: Date.now(), dirty: true }); local.set(smeta(), M);
  if (!syncT) syncT = setTimeout(() => { syncT = null; syncRun(false); }, 3000);
}
function syncReset(keys) { // remise à zéro voulue : elle l'emporte sur les autres appareils
  if (DEMO || !user) return; const M = local.get(smeta(), {}), t = Date.now();
  keys.forEach(K => { M[K] = { t, e: t, dirty: true }; }); local.set(smeta(), M); syncRun(false);
}
async function syncRun(all) {
  if (DEMO || !user || !sb || syncOff || syncBusy || !navigator.onLine) return false;
  const uid = user.id; let M = local.get(smeta(), {});
  const ks = all ? SYNC_KEYS : SYNC_KEYS.filter(K => M[K] && M[K].dirty); if (!ks.length) return false;
  syncBusy = true; let changed = false;
  try {
    const { data, error } = await sb.from('user_state').select('k,v').in('k', ks);
    if (error) { if (/user_state|42P01|PGRST20|schema cache/i.test((error.code || '') + ' ' + (error.message || ''))) syncOff = true; return false; }
    if (!user || user.id !== uid) return false;
    if (all) syncAt = Date.now();
    const rem = {}; (data || []).forEach(r => { rem[r.k] = r.v; });
    M = local.get(smeta(), {}); const up = []; syncQuiet = true;
    try {
      for (const K of ks) {
        const lk = K + '_' + uid, L = M[K] || { t: 0, e: 0 }, R = rem[K], lv = local.get(lk, null);
        if (!R) { if (lv !== null) up.push({ user_id: uid, k: K, v: { v: lv, t: L.t || Date.now(), e: L.e || 0 } }); M[K] = { t: L.t || 0, e: L.e || 0, dirty: false }; continue; }
        const le = L.e || 0, re = R.e || 0; let v;
        if (le !== re) v = le > re ? lv : R.v;
        else if (MERGE[K] && lv !== null && R.v !== null && R.v !== undefined) v = MERGE[K](lv, R.v);
        else v = (L.t || 0) > (R.t || 0) ? lv : R.v;
        if (v === undefined) v = null;
        const env = { v, t: Math.max(L.t || 0, R.t || 0), e: Math.max(le, re) };
        if (JSON.stringify(v) !== JSON.stringify(lv)) { local.set(lk, v); changed = true; }
        if (JSON.stringify(v) !== JSON.stringify(R.v) || env.e !== re) up.push({ user_id: uid, k: K, v: env });
        M[K] = { t: env.t, e: env.e, dirty: false };
      }
      local.set(smeta(), M);
    } finally { syncQuiet = false; }
    if (up.length) {
      const r = await sb.from('user_state').upsert(up.map(x => Object.assign(x, { updated_at: new Date().toISOString() })));
      if (r.error && user && user.id === uid) { const M2 = local.get(smeta(), {}); up.forEach(x => { M2[x.k] = Object.assign({}, M2[x.k], { dirty: true }); }); syncQuiet = true; local.set(smeta(), M2); syncQuiet = false; }
    }
  } catch (e) { } finally { syncBusy = false; }
  return changed;
}
document.addEventListener('visibilitychange', async () => {
  if (!user || DEMO) return;
  if (document.visibilityState === 'hidden') { clearTimeout(syncT); syncT = null; syncRun(false); return; }
  if (Date.now() - syncAt > 60000 && await syncRun(true) && /^#\/(accueil|stats)?$/.test(location.hash)) route();
});
const pkey = () => 'qrocrine_progress_' + (user ? user.id : 'anon');
/* session enregistrée sur l'appareil par Supabase : elle reste valable hors connexion */
function tokUser() {
  try { const ref = new URL(CFG.SUPABASE_URL).hostname.split('.')[0], s = JSON.parse(localStorage.getItem('sb-' + ref + '-auth-token') || 'null');
    const u = s && (s.user || (s.currentSession && s.currentSession.user)); return u && u.id ? { id: u.id, email: u.email, user_metadata: u.user_metadata || {} } : null; } catch (e) { return null; }
}
let ibP = null;
const ibOnce = () => ibP || (ibP = initBackend().catch(e => { ibP = null; throw e; }));
async function initBackend() {
  if (DEMO) { user = local.get('qrocrine_demo_user', null); return; }
  const hs = location.hash + location.search, recov = /type=recovery/.test(hs), linkErr = /error_code=/.test(hs);
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  let data = {}; try { ({ data } = await sb.auth.getSession()); } catch (e) { }
  // hors connexion, un jeton expiré ne peut pas être renouvelé : la session enregistrée reste valable jusqu'au retour du réseau
  user = data && data.session ? data.session.user : tokUser();
  // Lien « mot de passe oublié » : ouvrir directement la page du nouveau mot de passe
  if (recov && user) history.replaceState(null, '', location.pathname + '#/nouveau-mdp');
  else if (linkErr && !user) { authLinkErr = true; history.replaceState(null, '', location.pathname + '#/mot-de-passe'); }
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') { location.hash = '#/nouveau-mdp'; return; }
    const u = session ? session.user : ev === 'SIGNED_OUT' ? null : tokUser();
    if ((u && u.id) !== (user && user.id)) { user = u; local.set('qrocrine_last_user', u ? { id: u.id, email: u.email, user_metadata: u.user_metadata || {} } : null); loadProgress().then(route); }
  });
}
async function loadProgress() { loadLocal(); await loadRemote(); }
/* progression enregistrée sur l'appareil : affichage immédiat, sans attendre le réseau */
function loadLocal() {
  progress = user ? local.get(pkey(), {}) : {};
  notes = user ? local.get(nkey(), {}) : {};
  ADMIN = !!user && !DEMO && !!local.get(uk('qrocrine_admin'), false);
}
async function loadRemote() {
  if (user && !DEMO && sb && navigator.onLine) sb.rpc('is_admin').then(r => { if (r && !r.error) { ADMIN = !!r.data; local.set(uk('qrocrine_admin'), ADMIN); } }).catch(() => { });
  if (!user || DEMO || !sb || !navigator.onLine) return;
  try { const { data } = await sb.auth.getUser(); if (data && data.user && user && data.user.id === user.id) user = data.user; } catch (e) { }
  await flushQueue();
  await syncRun(true);
  const all = {}; let from = 0;
  try {
    while (true) {
      const { data, error } = await sb.from('progress').select('item_id,status').range(from, from + 999);
      if (error) { toast('Progression hors ligne'); return; }
      data.forEach(r => all[r.item_id] = r.status);
      if (data.length < 1000) break; from += 1000;
    }
  } catch (e) { return; }
  const Q = local.get(qkey(), []);
  Q.forEach(e => { if (e.t === 'p') { if (e.v) all[e.id] = e.v; else delete all[e.id]; } });
  progress = all; local.set(pkey(), progress);
  try {
    const { data, error } = await sb.from('notes').select('item_id,fav,body');
    if (!error && data) { const N = {}; data.forEach(r => { if (r.fav || r.body) N[r.item_id] = { fav: !!r.fav, body: r.body || '' }; });
      Q.forEach(e => { if (e.t === 'n') { if (e.fav || e.body) N[e.id] = { fav: !!e.fav, body: e.body || '' }; else delete N[e.id]; } });
      notes = N; local.set(nkey(), notes); }
  } catch (e) { }
}
async function setStatus(id, v) {
  if (v) progress[id] = v; else delete progress[id];
  local.set(pkey(), progress);
  if (DEMO || !user) return;
  await sendOrQueue({ t: 'p', id, v: v || null, at: new Date().toISOString() });
}
async function resetProgress(prefix) {
  const ids = Object.keys(progress).filter(k => prefix === null || (prefix === 'd:' ? k.startsWith('d:') : prefix === 'm' ? QIDS.has(k) : !k.startsWith('d:') && !QIDS.has(k)));
  ids.forEach(k => delete progress[k]); local.set(pkey(), progress);
  if (!DEMO && user && ids.length) {
    for (let i = 0; i < ids.length; i += 200) await sb.from('progress').delete().eq('user_id', user.id).in('item_id', ids.slice(i, i + 200));
  }
}
/* ───────── Motivation : objectif du jour, série de jours, révision espacée, paliers ───────── */
const uk = k => k + '_' + (user ? user.id : 'anon');
const DAY = 864e5, SRS_GAPS = [1, 3, 7];
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => dstr(new Date());
const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const goalN = () => +local.get(uk('qrocrine_goal'), 20) || 20;
const srsOn = () => !!local.get(uk('qrocrine_srs_on'), false);
function bumpDaily() {
  const d = local.get(uk('qrocrine_daily'), {}), t = today(); d[t] = (d[t] || 0) + 1;
  const lim = dstr(new Date(Date.now() - 90 * DAY)); Object.keys(d).forEach(k => { if (k < lim) delete d[k]; });
  local.set(uk('qrocrine_daily'), d);
}
const doneToday = () => local.get(uk('qrocrine_daily'), {})[today()] || 0;
function streakDays() {
  const d = local.get(uk('qrocrine_daily'), {}); let n = 0, t = new Date();
  if (!d[dstr(t)]) t = new Date(t.getTime() - DAY);
  while (d[dstr(t)]) { n++; t = new Date(t.getTime() - DAY); }
  return n;
}
function srsUpdate(id, v) {
  if (!srsOn()) return;
  const s = local.get(uk('qrocrine_srs'), {}), e = s[id], m = midnight();
  if (v === 'ko') s[id] = { lvl: 0, due: m + SRS_GAPS[0] * DAY, u: Date.now() };
  else if (v === 'ok' && e && e.due <= Date.now()) { const l = e.lvl + 1; s[id] = l >= SRS_GAPS.length ? { lvl: l, due: SRS_DONE, u: Date.now() } : { lvl: l, due: m + SRS_GAPS[l] * DAY, u: Date.now() }; }
  local.set(uk('qrocrine_srs'), s);
}
function srsSeed() { const s = local.get(uk('qrocrine_srs'), {}), now = Date.now(); CARDS.concat(QCMS).forEach(c => { if (progress[c.id] === 'ko' && !s[c.id]) s[c.id] = { lvl: 0, due: now }; }); local.set(uk('qrocrine_srs'), s); }
const dueSet = () => { const s = local.get(uk('qrocrine_srs'), {}), now = Date.now(); return new Set(Object.keys(s).filter(id => s[id].due <= now)); };
function milestone(c) {
  const all = CARDS.filter(x => x.k === c.k), ok = all.filter(x => progress[x.id] === 'ok').length, pct = ok / all.length * 100;
  const M = local.get(uk('qrocrine_milestones'), {}), seen = M[c.k] || [];
  const hit = [50, 75, 100].filter(t => pct >= t && !seen.includes(t));
  if (!hit.length) return false;
  M[c.k] = [...new Set([...seen, ...hit])]; local.set(uk('qrocrine_milestones'), M);
  const t = Math.max(...hit), rem = all.length - ok;
  toast(t === 100 ? `${c.cn} : 100 % maîtrisé. Cours bouclé.` : `${c.cn} : ${t} % maîtrisé — encore ${rem} carte${rem > 1 ? 's' : ''} pour le boucler.`, 4200);
  return true;
}
const CHEERS = n => [`${n} bonnes réponses d'affilée. Enchaîne tant que c'est frais.`, `${n} d'affilée : ces notions sont en place. Continue sur ta lancée.`,
  `${n} bonnes réponses de suite. C'est le moment de pousser un peu plus loin.`, `${n} sans faute. La régularité paie, garde ce rythme.`][(n / 10 - 1) % 4];
function selCards(s) {
  const due = s.status === 'due' ? dueSet() : null;
  return CARDS.filter(c => (s.spe === 'all' || c.m === s.spe) && (s.year === 'all' || c.y === +s.year) && (!s.cours.length || s.cours.includes(c.k))
    && (s.status === 'all' || (s.status === 'due' ? due.has(c.id) : s.status === 'fav' ? !!(notes[c.id] && notes[c.id].fav) : s.status === 'new' ? !progress[c.id] : progress[c.id] === s.status)));
}
/* ───────── Parcours : examen de 1re année (endo ou diabéto) ou DEMS ───────── */
const PARC_LAB = { e1: '1re année endocrinologie', d1: '1re année diabétologie', dems: 'DEMS' };
const PARC_LONG = { e1: 'Examen de 1re année · endocrinologie', d1: 'Examen de 1re année · diabétologie', dems: 'DEMS · tout le programme' };
const PARC_DESC = { e1: 'Le programme de 1re année d\'endocrinologie.', d1: 'Le programme de 1re année de diabétologie.', dems: 'Tout le programme : endocrinologie et diabétologie, 1re et 2e année.' };
const PARC_C = { e1: 'var(--endo)', d1: 'var(--diab)', dems: 'var(--brand)' };
let PARC = null, parcPushed = false;
const parcLK = () => 'qrocrine_parcours_' + (user ? user.id : 'anon');
function parcGet() {
  if (!user) return null;
  const md = user.user_metadata || {}, mv = PARC_LAB[md.parcours] ? md.parcours : null, ma = +md.parcours_at || 0;
  const L = local.get(parcLK(), null), lv = L && PARC_LAB[L.v] ? L.v : null, la = L ? +L.at || 0 : 0;
  if (mv && (!lv || ma >= la)) return mv;
  if (lv && mv !== lv && !DEMO && sb && navigator.onLine && !parcPushed) { parcPushed = true; sb.auth.updateUser({ data: { parcours: lv, parcours_at: la } }).then(r => { if (r && r.data && r.data.user && user && r.data.user.id === user.id) user = r.data.user; }).catch(() => { parcPushed = false; }); }
  return lv;
}
const scoped = () => !!PARC && PARC !== 'dems';
const inScope = c => !PARC || PARC === 'dems' || c.k.startsWith(PARC + '-');
const inScopeCase = c => !PARC || PARC === 'dems' || (c.m === (PARC === 'e1' ? 'endo' : 'diab') && (+c.y || 2) === 1);
const idInScope = id => id.startsWith('d:') ? CASES.some(c => c.id === id.split(':')[1]) : QIDS.has(id) ? QCMS.some(c => c.id === id) : CARDS.some(c => c.id === id);
function applyScope() {
  PARC = parcGet();
  CARDS = ALL_CARDS.filter(inScope); CASES = ALL_CASES.filter(inScopeCase); QCMS = ALL_QCM.filter(inScope);
  if (typeof buildKO === 'function') buildKO();
}
async function parcSet(v) {
  if (!PARC_LAB[v] || !user) return;
  const at = Date.now(); local.set(parcLK(), { v, at });
  user.user_metadata = Object.assign({}, user.user_metadata || {}, { parcours: v, parcours_at: at });
  if (!DEMO && sb && navigator.onLine) {
    try { const { data, error } = await sb.auth.updateUser({ data: { parcours: v, parcours_at: at } }); if (!error && data && data.user) user = data.user; } catch (e) { }
  }
  if (!DEMO) local.set('qrocrine_last_user', { id: user.id, email: user.email, user_metadata: user.user_metadata || {} });
  parcPushed = false; applyScope(); scopeReset();
}
function scopeReset() {
  local.set('qrocrine_cards_state', { spe: 'all', year: 'all', cours: [], star: 'all', status: 'all', pos: 0, retry: null, rlab: null, shuffle: false });
  try { localStorage.removeItem('qrocrine_cards_state_bak'); } catch (e) { }
  local.set('qrocrine_cases_state', { m: 'all', th: [], st: 'all' });
  local.set('qrocrine_qcm_state', { spe: 'all', year: 'all', cours: [], star: 'all', status: 'all', kind: 'all', pos: 0, retry: null, rlab: null, shuffle: false });
  local.set(uk('qrocrine_exam_setup'), null); local.set(uk('qrocrine_plan_day'), null);
  const E = local.get(uk('qrocrine_exam'), null);
  if (E && E.items && E.items.some(it => !exColl(it).some(x => x.id === it.id))) local.set(uk('qrocrine_exam'), null);
}
function vParcours(change) {
  $('nav').classList.add('hidden'); $('tabbar').classList.add('hidden'); $('gear').classList.add('hidden');
  app.innerHTML = `<div class="parc"><img src="logo.svg" alt="" width="64" height="64"><h1>${change ? 'Changer de parcours' : 'Bienvenue sur QROCrine'}</h1>
   <p class="muted">Que prépares-tu ? Le site n'affichera que les QROC, les QCM et les dossiers de ce programme.</p>
   <div class="pc-o">${['e1', 'd1', 'dems'].map(v => `<button type="button" class="card pc-b${PARC === v ? ' on' : ''}" data-v="${v}" style="--c:${PARC_C[v]}"><b>${PARC_LAB[v]}</b><span>${PARC_DESC[v]}</span></button>`).join('')}</div>
   <p class="pc-n">Tu pourras changer de parcours à tout moment dans les Paramètres, sans perdre ta progression.</p></div>`;
  app.querySelectorAll('.pc-b').forEach(b => b.onclick = async () => {
    app.querySelectorAll('.pc-b').forEach(x => x.disabled = true); b.classList.add('on');
    await parcSet(b.dataset.v); toast('Parcours : ' + PARC_LAB[b.dataset.v]); go('accueil');
  });
}
const parcBadge = () => PARC ? `<a class="pbadge" href="#/parametres" title="Mon parcours, modifiable dans les Paramètres">${PARC_LAB[PARC]}</a>` : '';
const displayName = () => user ? ((user.user_metadata && user.user_metadata.full_name) || user.name || (user.email || '').split('@')[0]) : '';
/* « Dr » devant le nom, sans doublon si le nom commence déjà par Dr, Docteur, Pr ou Professeur */
const drName = () => { const n = displayName().trim(); return !n || /^(dr|docteur|doctor|pr|professeur|prof)\b\.?/i.test(n) ? n : 'Dr ' + n; };

/* ───────── Routage ───────── */
const AUTH_ROUTES = ['accueil', 'cartes', 'qcm', 'dossiers', 'dossier', 'profil', 'examen', 'stats', 'outils', 'signalements', 'parametres', 'passeport'];
let lastR = '';
function route() {
  const h = location.hash.replace(/^#\/?/, ''); const [r, arg] = h.split('/');
  const leave = user && lastR === 'cartes' && r !== 'cartes' && cs && list.length && !done && cs.pos > 0 ? { rem: list.length - cs.pos, pos: cs.pos, n: list.length } : null;
  lastR = r || ''; const lb = $('lbar'); if (lb) lb.remove(); clearInterval(exTimer); clearInterval(gTimer);
  document.body.classList.toggle('authed', !!user);
  $('nav').classList.toggle('hidden', !user); $('tabbar').classList.toggle('hidden', !user); $('gear').classList.toggle('hidden', !user); poUI();
  document.querySelectorAll('[data-r]').forEach(a => { const on = a.dataset.r === (r === 'dossier' ? 'dossiers' : r === 'signalements' ? 'profil' : r); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (!user && AUTH_ROUTES.includes(r)) return go('connexion');
  if (user && (!r || r === 'connexion' || r === 'inscription')) return go('accueil');
  applyScope();
  if (user && !PARC && AUTH_ROUTES.includes(r)) { toTop(); return vParcours(); }
  toTop();
  ({ '': vLanding, connexion: vLogin, inscription: vSignup, 'mot-de-passe': vForgot, 'nouveau-mdp': vNewPass,
     accueil: vHome, cartes: vCards, dossiers: vCases, dossier: () => vCase(arg), profil: vProfile, examen: vExam, stats: vStats, outils: vTools, qcm: vQcm, signalements: vReports, parametres: vSettings, passeport: vPass, guide: vGuide }[r] || vLanding)();
  if (leave && user) leaveBar(leave);
  fvClose();
  if (!r || r === 'accueil') instAuto(); else { clearTimeout(instTo); instClose(); }
}
let lbt; function leaveBar(L) {
  const b = document.createElement('div'); b.id = 'lbar'; b.className = 'card lbar'; b.setAttribute('role', 'status');
  b.innerHTML = `<span>${L.rem <= 20 ? `Plus que ${L.rem} question${L.rem > 1 ? 's' : ''} pour finir cette série.` : `Série en cours : carte ${L.pos + 1} sur ${L.n}. Tu peux la reprendre au même endroit.`}</span>
   <span class="lb-a"><button class="btn pri" type="button" id="lbGo">Continuer</button><button class="btn" type="button" id="lbX">Fermer</button></span>`;
  document.body.appendChild(b);
  const close = () => { clearTimeout(lbt); b.classList.add('out'); setTimeout(() => b.remove(), 250); };
  $('lbGo').onclick = () => { b.remove(); keepRetry = true; go('cartes'); }; $('lbX').onclick = close;
  clearTimeout(lbt); lbt = setTimeout(close, 6000);
}
function toTop() { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } }
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const go = r => { if (location.hash === '#/' + r) route(); else location.hash = '#/' + r; };
window.addEventListener('hashchange', route);

/* ───────── Pages publiques ───────── */
/* Chiffres de l'accueil : arrondis vers le bas, pour rester justes quand du contenu s'ajoute */
function roundCount(n) {
  const f = x => x.toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
  const top = Math.ceil(n / 100) * 100;
  if (n >= 1000 && top > n && top - n <= n * 0.02) return 'près de ' + f(top);
  const step = n >= 1000 ? 50 : n >= 100 ? 10 : 5, low = Math.floor(n / step) * step;
  return low === n || low === 0 ? f(n) : 'plus de ' + f(low);
}
function heroStats() {
  const up = t => t.charAt(0).toUpperCase() + t.slice(1);
  const it = [roundCount(ALL_CARDS.length) + ' QROC', roundCount(ALL_QCM.length) + ' QCM', roundCount(ALL_CASES.length) + ' dossiers cliniques', 'annales d\'examen'];
  it[0] = up(it[0]);
  // sur téléphone : deux lignes équilibrées (QROC · QCM / dossiers · annales), sans point orphelin en bout de ligne
  return it.map(t => `<span>${t}</span>`).map((t, i) => i === 0 ? t : (i === 2 ? '<span class="s2"> · </span><br class="hbr">' : ' · ') + t).join('');
}
function vLanding() {
  app.innerHTML = `<section class="hero"><img src="logo.svg" alt="Logo QROCrine">
  <div class="wm"><b>QROC</b><span>rine</span></div><div class="slogan">Endocrino · Diabéto</div>
  <div class="hstat">${heroStats()}</div><div class="hfree">Gratuit, sans pub, réponses sourcées</div>
  <p>Révision en endocrinologie-diabétologie, avec ta progression personnelle sur téléphone et ordinateur.</p>
  <div class="cta"><a class="btn pri big" href="#/inscription">Créer mon compte</a><a class="btn big" href="#/connexion">Se connecter</a></div>
  <div class="cta" style="margin-top:10px"><a class="btn" href="#/guide">▶ Voir le guide vidéo</a></div></section>
  <div class="feats">
   <div class="card feat"><div class="ico">🍪</div><b>Des QROC à croquer</b><span>Une notion par carte, réponse détaillée et source. Rangées par cours du programme.</span></div>
   <div class="card feat"><div class="ico">✅</div><b>Des QCM corrigés</b><span>Réponses cochées puis corrigées tout de suite, avec explication, isolés ou sur cas clinique.</span></div>
   <div class="card feat"><div class="ico">🩺</div><b>Des dossiers cliniques</b><span>Des cas cliniques corrigés pas à pas, classés par grands thèmes.</span></div>
   <div class="card feat"><div class="ico">📈</div><b>Ta progression</b><span>Chaque compte garde ses cartes sues et à revoir, synchronisées entre tes appareils.</span></div>
  </div>
  <div class="card free">Gratuit, sans publicité, sans but lucratif : pour le partage de la science entre collègues.</div>`;
}
function vGuide() {
  app.innerHTML = `<a class="back" href="${user ? '#/profil' : '#/'}">← ${user ? 'Profil' : 'Accueil'}</a><h2>Guide vidéo</h2>
  <p class="muted" style="margin-top:-4px">Tout QROCrine en 4 minutes : inscription, QROC, QCM, fiches, dossiers, mode garde, examen blanc, appli sur téléphone et raccourcis clavier.</p>
  <div class="card gvid"><video id="gVid" controls playsinline preload="metadata" poster="video/qrocrine-guide.jpg" src="video/qrocrine-guide.mp4">Ton navigateur ne lit pas cette vidéo. Tu peux la télécharger avec le bouton ci-dessous.</video></div>
  ${navigator.onLine === false ? '<div class="muted" style="margin-top:10px">La vidéo demande une connexion internet.</div>' : ''}
  <div class="cta" style="margin-top:14px"><a class="btn" href="video/qrocrine-guide.mp4" download="QROCrine-guide-video.mp4">Télécharger la vidéo (31 Mo)</a></div>`;
}
function authForm(title, fields, btn, extra) {
  return `<div class="card auth">${DEMO ? '<div class="demo">Mode démo : aucun serveur n\'est encore branché. Ton compte et ta progression restent sur cet appareil.</div>' : ''}
  <h2>${title}</h2><form id="f">${fields}<button class="btn pri" type="submit" id="sub">${btn}</button></form><div class="msg" id="msg"></div>${extra || ''}</div>`;
}
const showMsg = (t, ok) => { const m = $('msg'); m.textContent = t; m.className = 'msg on ' + (ok ? 'ok' : 'err'); };
const busy = b => {
  if (b && !DEMO && (!navigator.onLine || !sb)) { showMsg('Hors connexion : reconnecte-toi au réseau pour continuer.'); throw new Error('offline'); }
  const s = $('sub'); if (s) s.disabled = b; };
function frErr(e) {
  const m = (e && e.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Confirme d\'abord ton adresse e-mail (lien reçu par mail).';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cet e-mail.';
  if (m.includes('different from the old')) return 'Choisis un mot de passe différent de l\'ancien.';
  if (m.includes('password')) return 'Mot de passe trop court (au moins 6 caractères).';
  if (m.includes('rate')) return 'Trop de tentatives : réessaie dans quelques minutes.';
  return 'Une erreur est survenue : ' + (e && e.message || 'inconnue');
}
function vLogin() {
  app.innerHTML = authForm('Se connecter',
    `<label for="em">E-mail</label><input type="email" id="em" autocomplete="email" required>
     <label for="pw">Mot de passe</label><input type="password" id="pw" autocomplete="current-password" required>`,
    'Se connecter', `<div class="alt"><a href="#/mot-de-passe">Mot de passe oublié ?</a></div><div class="alt">Pas encore de compte ? <a href="#/inscription">Créer un compte</a></div>`);
  $('f').onsubmit = async e => {
    e.preventDefault(); busy(true);
    const email = $('em').value.trim(), pw = $('pw').value;
    if (DEMO) {
      const acc = local.get('qrocrine_demo_accounts', {})[email.toLowerCase()];
      if (!acc || acc.pw !== pw) { busy(false); return showMsg('E-mail ou mot de passe incorrect.'); }
      user = { id: 'demo_' + email.toLowerCase(), email, name: acc.name }; local.set('qrocrine_demo_user', user);
      await loadProgress(); return go('accueil');
    }
    const { error } = await sb.auth.signInWithPassword({ email, password: pw });
    busy(false); if (error) return showMsg(frErr(error));
  };
}
function vSignup() {
  app.innerHTML = authForm('Créer mon compte',
    `<label for="nm">Prénom et nom</label><input type="text" id="nm" autocomplete="name" required>
     <label for="em">E-mail</label><input type="email" id="em" autocomplete="email" required>
     <label for="pw">Mot de passe (6 caractères minimum)</label><input type="password" id="pw" autocomplete="new-password" minlength="6" required>`,
    'Créer mon compte', `<div class="alt">Déjà inscrit ? <a href="#/connexion">Se connecter</a></div>`);
  $('f').onsubmit = async e => {
    e.preventDefault(); busy(true);
    const name = $('nm').value.trim(), email = $('em').value.trim(), pw = $('pw').value;
    if (DEMO) {
      const accs = local.get('qrocrine_demo_accounts', {}); accs[email.toLowerCase()] = { pw, name }; local.set('qrocrine_demo_accounts', accs);
      user = { id: 'demo_' + email.toLowerCase(), email, name }; local.set('qrocrine_demo_user', user);
      await loadProgress(); return go('accueil');
    }
    const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { full_name: name }, emailRedirectTo: location.origin + location.pathname } });
    busy(false); if (error) return showMsg(frErr(error));
    if (!data.session) showMsg('Compte créé. Ouvre le lien de confirmation reçu par e-mail, puis connecte-toi.', true);
  };
}
function vForgot() {
  app.innerHTML = authForm('Mot de passe oublié', `<label for="em">E-mail du compte</label><input type="email" id="em" required>`, 'Recevoir un lien',
    `<div class="alt"><a href="#/connexion">Retour à la connexion</a></div>`);
  if (authLinkErr) { authLinkErr = false; showMsg('Ce lien a expiré ou a déjà servi. Demande un nouveau lien ci-dessous.'); }
  $('f').onsubmit = async e => {
    e.preventDefault(); if (DEMO) return showMsg('Indisponible en mode démo.');
    busy(true); const { error } = await sb.auth.resetPasswordForEmail($('em').value.trim(), { redirectTo: location.origin + location.pathname });
    busy(false); if (error) return showMsg(frErr(error)); showMsg('Si ce compte existe, un lien vient d\'être envoyé par e-mail.', true);
  };
}
function vNewPass() {
  app.innerHTML = authForm('Nouveau mot de passe', `<label for="pw">Nouveau mot de passe</label><input type="password" id="pw" minlength="6" required>`, 'Enregistrer');
  $('f').onsubmit = async e => {
    e.preventDefault(); if (DEMO) return;
    if (!user) return showMsg('Ouvre d\'abord le lien reçu par e-mail, ou demande-en un nouveau depuis « Mot de passe oublié ».');
    busy(true);
    const { error } = await sb.auth.updateUser({ password: $('pw').value }); busy(false);
    if (error) return showMsg(frErr(error)); toast('Mot de passe modifié'); go('accueil');
  };
}

/* ───────── Accueil ───────── */
function counts(items) { let ok = 0, ko = 0; items.forEach(id => { if (progress[id] === 'ok') ok++; else if (progress[id] === 'ko') ko++; }); return { ok, ko, n: items.length }; }
const caseIds = c => c.qs.map((q, j) => `d:${c.id}:${j}`);
function barHTML(c) { return `<div class="bar"><i style="width:${c.ok / c.n * 100}%;background:var(--ok)"></i><i style="width:${c.ko / c.n * 100}%;background:var(--ko)"></i></div>`; }
function vHome() {
  const cc = counts(CARDS.map(c => c.id)), dc = counts(CASES.flatMap(caseIds)), mc = counts(QCMS.map(c => c.id));
  const mods = Object.keys(MODS).filter(m => CARDS.some(x => x.m === m)).map(m => {
    const all = counts(CARDS.filter(x => x.m === m).map(x => x.id));
    const years = [1, 2].map(y => {
      const cy = CARDS.filter(x => x.m === m && x.y === y); if (!cy.length) return '';
      const c = counts(cy.map(x => x.id));
      const rows = PROG[m][y].map((nm, i) => { const cc = cy.filter(x => x.ci === i); if (!cc.length) return ''; const k = counts(cc.map(x => x.id));
        return `<a class="mod sub" href="#/cartes" data-k="${cc[0].k}"><span>${esc(nm)}</span>${barHTML(k)}<span class="n">${k.ok}/${k.n}</span></a>`; }).join('');
      return `<details class="yr"><summary class="mod"><span>${YR(y)}</span>${barHTML(c)}<span class="n">${c.ok}/${c.n}</span></summary><div class="subs">${rows}</div></details>`;
    }).join('');
    return `<div class="card tile modc" style="--c:${MODS[m][1]}"><div class="mhead"><h3>${MODS[m][0]}</h3><span class="n">${all.ok}/${all.n}</span></div>${barHTML(all)}${years}</div>`;
  }).join('');
  const g = goalN(), dn = doneToday(), sk = streakDays(), R = 34, C = 2 * Math.PI * R, fr = Math.min(1, dn / g);
  const ring = `<svg class="ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="${R}" class="rg-b"/><circle cx="40" cy="40" r="${R}" class="rg-f" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - fr)).toFixed(1)}"/></svg><div class="rg-t"><b>${dn}</b><span>/ ${g}</span></div>`;
  const goalCard = `<div class="card tile today"><h3>Objectif du jour</h3><div class="gwrap"><div class="rgw">${ring}</div><div>
    <div>${dn >= g ? '<b>Objectif atteint.</b> Tout ce qui suit consolide.' : `<b>${g - dn}</b> question${g - dn > 1 ? 's' : ''} pour atteindre ton objectif.`}</div>
    <div class="muted" style="font-size:calc(14px*var(--fz,1));margin-top:4px">${sk >= 2 ? `${sk} jours de révision d'affilée` : sk === 1 ? 'Révision faite aujourd\'hui' : 'Une série courte suffit pour lancer la journée.'}</div>
    <a class="muted lnk" href="#/parametres">Modifier l'objectif</a></div></div></div>`;
  const sugg = [];
  const E0 = local.get(exKey(), null);
  if (E0 && E0.phase !== 'done') sugg.push(`<div class="sg"><div><b>Examen blanc ${E0.phase === 'run' ? 'en cours' : 'à corriger'}</b><div class="muted">${esc(E0.lab)}</div></div><a class="btn pri" href="#/examen">${E0.phase === 'run' ? 'Reprendre' : 'Corriger'}</a></div>`);
  const pt = planToday();
  if (pt) sugg.push(planSugg(pt));
  const st0 = (local.get('qrocrine_cards_state', {}) || {}).garde ? local.get(GBAK, null) : local.get('qrocrine_cards_state', null);
  if (st0 && st0.pos > 0) {
    const s1 = Object.assign({ spe: 'all', year: 'all', cours: [], star: 'all', status: 'all' }, st0); if (!Array.isArray(s1.cours)) s1.cours = [];
    if (s1.status === 'due' && !srsOn()) s1.status = 'all';
    s1.cours = s1.cours.filter(k => CARDS.some(c => c.k === k)); if (scoped()) { s1.spe = 'all'; s1.year = 'all'; }
    const n1 = s1.retry ? 0 : Array.isArray(s1.ser) && +s1.len > 0 ? s1.ser.length : selCards(s1).length;
    if (n1 && s1.pos < n1) {
      const lab = s1.cours.length === 1 ? CARDS.find(c => c.k === s1.cours[0]).cn : s1.cours.length > 1 ? `${s1.cours.length} cours` : s1.spe !== 'all' ? MODS[s1.spe][0] : 'Tout le programme';
      sugg.push(`<div class="sg"><div><b>Continuer mes QROC</b><div class="muted">${esc(lab)}, carte ${s1.pos + 1}/${n1}</div></div><a class="btn pri" href="#/cartes">Continuer</a></div>`);
    }
  }
  const q0 = local.get('qrocrine_qcm_state', null);
  if (q0 && q0.pos > 0 && !q0.retry) {
    const q1 = Object.assign({ spe: 'all', year: 'all', cours: [], star: 'all', status: 'all', kind: 'all' }, q0); if (!Array.isArray(q1.cours)) q1.cours = [];
    if (q1.status === 'due' && !srsOn()) q1.status = 'all'; if (scoped()) { q1.spe = 'all'; q1.year = 'all'; }
    const n2 = Array.isArray(q1.ser) && +q1.len > 0 ? q1.ser.length : selQcm(q1).length;
    if (n2 && q1.pos < n2) { const lab = q1.cours.length === 1 ? (QCMS.find(c => c.k === q1.cours[0]) || {}).cn || 'Mes cours' : q1.cours.length > 1 ? `${q1.cours.length} cours` : q1.spe !== 'all' ? MODS[q1.spe][0] : 'Tout le programme';
      sugg.push(`<div class="sg"><div><b>Continuer mes QCM</b><div class="muted">${esc(lab)}, QCM ${q1.pos + 1}/${n2}</div></div><a class="btn pri" href="#/qcm">Continuer</a></div>`); }
  }
  const lc0 = CASES.find(c => c.id === local.get(uk('qrocrine_last_case'), null));
  if (lc0) { const ks = caseIds(lc0), dn0 = ks.filter(k => progress[k]).length;
    if (dn0 && dn0 < ks.length) sugg.push(`<div class="sg"><div><b>Continuer le dossier</b><div class="muted">${esc(lc0.title)}, ${dn0}/${ks.length} questions faites</div></div><a class="btn pri" href="#/dossier/${esc(lc0.id)}" data-goto="${esc(ks.find(k => !progress[k]))}">Continuer</a></div>`); }
  if (srsOn()) { const nd = CARDS.filter(c => dueSet().has(c.id)).length;
    sugg.push(nd ? `<div class="sg"><div><b>À revoir aujourd'hui : ${nd}</b><div class="muted">Révision espacée</div></div><a class="btn" href="#/cartes" id="goDue">Commencer</a></div>`
      : `<div class="sg"><div><b>À revoir aujourd'hui : 0</b><div class="muted">Rien d'autre à revoir pour l'instant.</div></div></div>`); }
  const kc = {}; CARDS.forEach(c => { if (progress[c.id] === 'ko') kc[c.k] = (kc[c.k] || 0) + 1; });
  const wk = Object.keys(kc).filter(k => kc[k] >= 3).sort((a, b) => kc[b] - kc[a])[0];
  if (wk) { const o = CARDS.find(c => c.k === wk);
    sugg.push(`<div class="sg"><div><b>Point faible : ${esc(o.cn)}</b><div class="muted">${kc[wk]} cartes à revoir dans ce cours</div></div><a class="btn" href="#/cartes" id="goWeak">Travailler ce cours</a></div>`); }
  if (!sugg.length) sugg.push(`<div class="sg"><div><b>Commencer une série</b><div class="muted">Choisis un cours ou tout le programme.</div></div><a class="btn pri" href="#/cartes">Commencer</a></div>`);
  app.innerHTML = `<div class="hello"><img src="logo.svg" alt=""><div style="flex:1"><h1 style="margin:0">Bonjour ${esc(drName())}</h1><div class="muted">Quelques QROC aujourd'hui ? ${parcBadge()}</div></div><a class="btn" href="#/stats">Tableau de bord</a><a class="btn" href="#/outils">Outils</a></div>
  <div class="grid2">${goalCard}<div class="card tile"><h3>Pour aujourd'hui</h3>${sugg.join('')}<div class="sg"><div><b>Mode garde</b><div class="muted">${gardeTxt()}</div></div><button class="btn" type="button" id="goGarde">Lancer</button></div></div></div>
  ${qdjCard()}
  <div class="grid2" style="margin-top:14px">
   <div class="card tile"><h3>QROC</h3><div><span class="big">${cc.ok}</span> <span class="muted">/ ${cc.n} sues</span></div>${barHTML(cc)}
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i><b>${cc.ok}</b> sues</span><span><i class="dot" style="background:var(--ko)"></i><b>${cc.ko}</b> à revoir</span><span><b>${cc.n - cc.ok - cc.ko}</b> jamais vues</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/cartes" id="goNew">Continuer</a>${cc.ko ? `<a class="btn" href="#/cartes" id="goKo">Revoir mes ${cc.ko} ratées</a>` : ''}</div></div>
   ${mc.n ? `<div class="card tile"><h3>QCM</h3><div><span class="big">${mc.ok}</span> <span class="muted">/ ${mc.n} réussis</span></div>${barHTML(mc)}
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i><b>${mc.ok}</b> réussis</span><span><i class="dot" style="background:var(--ko)"></i><b>${mc.ko}</b> à revoir</span><span><b>${mc.n - mc.ok - mc.ko}</b> jamais faits</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/qcm">Faire des QCM</a>${mc.ko ? `<a class="btn" href="#/qcm" id="goMKo">${mc.ko > 1 ? `Revoir mes ${mc.ko} ratés` : 'Revoir mon QCM raté'}</a>` : ''}</div></div>` : ''}
   <div class="card tile"><h3>Dossiers cliniques</h3><div><span class="big">${dc.ok}</span> <span class="muted">/ ${dc.n} questions réussies</span></div>${barHTML(dc)}
    <div class="legend"><span><b>${CASES.filter(c => counts(caseIds(c)).ok + counts(caseIds(c)).ko > 0).length}</b> dossiers commencés sur ${CASES.length}</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/dossiers">Ouvrir les dossiers</a></div></div>
  </div>
  <div class="sect">${scoped() ? 'Progression · ' + PARC_LAB[PARC] : 'Progression par module'}</div><div class="grid2">${mods}</div>`;
  app.querySelectorAll('a.sub').forEach(a => a.onclick = () => { const s = local.get('qrocrine_cards_state', {}); const o = CARDS.find(x => x.k === a.dataset.k);
    local.set('qrocrine_cards_state', Object.assign(s, { spe: o.m, year: String(o.y), cours: [o.k], status: 'all', pos: 0 })); });
  const k = $('goKo'); if (k) k.onclick = () => { const s = local.get('qrocrine_cards_state', {}); local.set('qrocrine_cards_state', Object.assign(s, { status: 'ko', pos: 0 })); };
  const du = $('goDue'); if (du) du.onclick = () => local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: 'all', year: 'all', cours: [], star: 'all', status: 'due', pos: 0 }));
  const wb = $('goWeak'); if (wb) wb.onclick = () => { const o = CARDS.find(c => c.k === wk); local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: o.m, year: String(o.y), cours: [wk], star: 'all', status: 'all', pos: 0 })); };
  $('goGarde').onclick = () => startGarde('all'); bindQdj();
  app.querySelectorAll('[data-goto]').forEach(l => l.addEventListener('click', () => { try { sessionStorage.setItem('qrocrine_goto', l.dataset.goto); } catch (e) { } }));
  const mk = $('goMKo'); if (mk) mk.onclick = () => local.set('qrocrine_qcm_state', Object.assign(local.get('qrocrine_qcm_state', {}), { status: 'ko', pos: 0, retry: null }));
  const gp = $('goPlan'); if (gp && pt && pt.ks) gp.onclick = () => local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: 'all', year: 'all', cours: pt.ks, star: 'all', status: 'all', pos: 0, retry: null }));
}


/* ───────── Mode garde ───────── */
const GBAK = 'qrocrine_cards_state_bak'; let gTimer = null;
/* Écran d'accueil du mode garde : le chrono ne démarre qu'au bouton « On y va » */
function startGarde(spe) {
  const pool = CARDS.filter(c => spe === 'all' || !spe || c.m === spe);
  if (!pool.length) return toast('Aucune carte disponible');
  const G = prefs().garde; clearInterval(gTimer); toTop();
  app.innerHTML = `<div class="gintro"><div class="card gcard">
    <svg class="gmoon" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
    <p class="gq">La nuit est longue, la série est courte. On y va ?</p>
    <p class="muted gm">${G.n} questions · ${G.min} minutes</p>
    <button class="btn pri big" type="button" id="gStart">On y va</button>
    <button class="gback" type="button" id="gBack">Retour</button></div></div>`;
  $('gStart').onclick = () => gardeGo(spe); $('gBack').onclick = () => route();
  $('gStart').focus({ preventScroll: true });
}
function gardeGo(spe) {
  const pool = CARDS.filter(c => spe === 'all' || !spe || c.m === spe);
  const cur = local.get('qrocrine_cards_state', {}) || {};
  if (!cur.garde) local.set(GBAK, cur);
  const G = prefs().garde, ids = shuf(pool).slice(0, G.n).map(c => c.id);
  local.set('qrocrine_cards_state', Object.assign({}, cur, { retry: ids, rlab: 'Mode garde', pos: 0, garde: Date.now() + 36e5, gend: Date.now() + G.min * 60e3, gspe: spe || 'all' }));
  keepRetry = true; if (location.hash === '#/cartes') { vCards(); toTop(); } else go('cartes');
}
function endGarde() {
  clearInterval(gTimer); const b = local.get(GBAK, null);
  const base = b || Object.assign({}, cs || {}, { retry: null, rlab: null, pos: 0 });
  delete base.garde; delete base.gend; delete base.gspe;
  local.set('qrocrine_cards_state', base); try { localStorage.removeItem(GBAK); } catch (e) { }
  if (cs) { Object.keys(cs).forEach(k => delete cs[k]); Object.assign(cs, { spe: 'all', year: 'all', cours: [], star: 'all', status: 'all', q: '', shuffle: false, seed: 1, write: false, pos: 0 }, base); if (!Array.isArray(cs.cours)) cs.cours = []; cs.retry = null; cs.rlab = null; }
}
function gardeTick() {
  clearInterval(gTimer); const old = $('gtime'); if (old) old.remove();
  if (!cs || !cs.garde || !cs.gend || done) return;
  const m = document.querySelector('.meta'); if (!m) return;
  const el = document.createElement('span'); el.id = 'gtime'; el.className = 'gtime'; m.insertBefore(el, m.children[1] || null);
  const up = () => {
    const left = cs.gend - Date.now();
    if (!document.body.contains(el)) return clearInterval(gTimer);
    if (left <= 0) { clearInterval(gTimer); el.remove(); if (!done) { done = true; toast('Le temps du mode garde est écoulé'); render(); } return; }
    const t = Math.ceil(left / 1000); el.textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; el.classList.toggle('low', t <= 60);
  };
  up(); gTimer = setInterval(up, 1000);
}

/* ───────── Question du jour ───────── */
const algDate = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return today(); } };
function qdjPick() {
  const pool = CARDS.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0); if (!pool.length) return null;
  let h = 2166136261; const str = 'qrocrine:' + algDate() + (scoped() ? ':' + PARC : ''); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return pool[(h >>> 0) % pool.length];
}
function qdjCard() {
  const c = qdjPick(); if (!c) return '';
  const st = local.get(uk('qrocrine_qdj'), {}), j = st.d === algDate() && (!st.id || st.id === c.id) ? st.v : null, m = MODS[c.m];
  return `<div class="card tile qdj" id="qdj" style="--c:${m[1]};margin-top:14px"><div class="qdj-h"><h3>Question du jour</h3><span class="muted">${m[0]} · ${esc(c.cn)}</span></div>
   <div class="qtext">${qhtml(c.q)}</div>
   <div class="qdj-a" hidden><div class="ans">${fmt(c.a)}</div>${figBtns(c, 'a', true)}${c.src ? `<div class="src">${esc(c.src)}</div>` : ''}${fiBtn(c)}
    <div class="judge"><button class="j-ok${j === 'ok' ? ' on' : ''}" id="qdjOk">✓ Je savais</button><button class="j-ko${j === 'ko' ? ' on' : ''}" id="qdjKo">✗ À revoir</button></div></div>
   <div class="cta" style="justify-content:flex-start"><button class="btn pri" type="button" id="qdjShow">Voir la réponse</button><a class="btn" href="#/cartes" id="qdjCours">Ouvrir ce cours</a>${j ? `<span class="muted qdj-d">${j === 'ok' ? 'Répondue : sue' : 'Répondue : à revoir'}</span>` : ''}</div></div>`;
}
function bindQdj() {
  const box = $('qdj'); if (!box) return; const c = qdjPick();
  $('qdjShow').onclick = () => { const a = box.querySelector('.qdj-a'); a.hidden = !a.hidden; $('qdjShow').textContent = a.hidden ? 'Voir la réponse' : 'Masquer la réponse'; };
  const jg = v => { sfx(v === 'ok' ? 'ok' : 'ko'); const st = local.get(uk('qrocrine_qdj'), {}), first = !(st.d === algDate() && (!st.id || st.id === c.id));
    setStatus(c.id, v); srsUpdate(c.id, v); if (first) { bumpDaily(); logJ(c.k, v === 'ok'); pHit(c.id, v === 'ok'); }
    local.set(uk('qrocrine_qdj'), { d: algDate(), v, id: c.id }); $('qdjOk').classList.toggle('on', v === 'ok'); $('qdjKo').classList.toggle('on', v === 'ko'); toast(v === 'ok' ? 'Notée comme sue' : 'Ajoutée à tes cartes à revoir'); };
  $('qdjOk').onclick = () => jg('ok'); $('qdjKo').onclick = () => jg('ko');
  $('qdjCours').onclick = () => local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: c.m, year: String(c.y), cours: [c.k], star: 'all', status: 'all', pos: Math.max(0, CARDS.filter(x => x.k === c.k).findIndex(x => x.id === c.id)), retry: null, rlab: null, shuffle: false }));
}

/* ───────── QROC ───────── */
let cs, list = [], open = false, done = false, draft = '', sess = {}, okRun = 0; let keepRetry = false;
function vCards() {
  cs = Object.assign({ spe: 'all', year: 'all', cours: 'all', star: 'all', status: 'all', q: '', shuffle: false, seed: 1, write: false, pos: 0, len: 'all', ser: null }, local.get('qrocrine_cards_state', {}));
  if (!LENS.some(l => l[0] === String(cs.len))) cs.len = 'all';
  if (!MODS[cs.spe] || scoped()) cs.spe = 'all';
  if (!Array.isArray(cs.cours)) cs.cours = (cs.cours && cs.cours !== 'all') ? [cs.cours] : []; if (!['all', '1', '2'].includes(cs.year) || scoped()) cs.year = 'all';
  cs.q = ''; if (!keepRetry || !Array.isArray(cs.retry)) { cs.retry = null; cs.rlab = null; } keepRetry = false; open = false; done = false; draft = ''; sess = {}; okRun = 0;
  if (cs.garde && !(Array.isArray(cs.retry) && cs.garde > Date.now() - 1)) { endGarde(); }
  if (cs.status === 'due' && !srsOn()) cs.status = 'all';
  app.innerHTML = `<div class="stats"><button type="button" class="card stat ok" data-st="ok"><b id="sOk">0</b><span>sues</span></button><button type="button" class="card stat ko" data-st="ko"><b id="sKo">0</b><span>à revoir</span></button><button type="button" class="card stat" data-st="new"><b id="sNew">0</b><span>jamais vues</span></button></div>
  ${fBtn('fBtn', 'fPan')}<div class="fpan" id="fPan">
  <div class="chips" id="chips"${scoped() ? ' hidden' : ''}>${[['all', 'Tout'], ...Object.keys(MODS).map(k => [k, MODS[k][0]])].map(([k, v]) => `<button class="chip${cs.spe === k ? ' on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="ctrl"><select id="fYear" aria-label="Année"${scoped() ? ' hidden' : ''}><option value="all">Toutes les années</option><option value="1">1re année</option><option value="2">2e année</option></select>
   <button type="button" class="sel" id="fCours" aria-label="Cours"></button></div>
  <div class="card cpanel" id="cPanel" hidden></div>
  <div class="ctrl">
   <select id="fStatus" aria-label="Statut"><option value="all">Toutes les cartes</option><option value="new">Jamais vues</option><option value="ko">À revoir</option><option value="ok">Sues</option><option value="fav">Favoris</option>${srsOn() ? '<option value="due">À revoir aujourd\'hui</option>' : ''}</select>
   <select id="fLen" aria-label="Longueur de la série">${lenOpts(cs.len, 1)}</select></div>
  <div class="ctrl"><input type="search" id="fSearch" aria-label="Rechercher dans les QROC" placeholder="Rechercher (ex. Kallmann, FIB-4, finérénone)">
   <button class="tog${cs.shuffle ? ' on' : ''}" id="shuffle">Mélanger</button><button class="tog${cs.write ? ' on' : ''}" id="write">Écrire ma réponse</button><button class="tog" type="button" id="garde" title="${gardeTxt()}">Mode garde</button></div></div>
  <div class="meta"><span id="count"></span><span id="score"></span></div><div class="bar" id="bar" style="margin-bottom:12px"></div>
  <div id="stage"></div>
  <div class="pn sticky"><button class="btn" id="prev">← Précédente</button><button class="btn pri" id="next">Suivante →</button></div>${kbHelp('c')}`;
  document.querySelectorAll('#chips .chip').forEach(b => b.onclick = () => { cs.spe = b.dataset.v; document.querySelectorAll('#chips .chip').forEach(x => x.classList.toggle('on', x === b)); themes(); refilter(); });
  $('fYear').value = cs.year; $('fYear').onchange = e => { cs.year = e.target.value; themes(); refilter(); };
  $('fCours').onclick = () => { const pn = $('cPanel'); pn.hidden = !pn.hidden; if (!pn.hidden) coursPanel(); };
  $('fStatus').value = cs.status; $('fStatus').onchange = e => { cs.status = e.target.value; refilter(); };
  $('fLen').onchange = e => { cs.len = e.target.value; refilter(); }; fBind('fBtn', 'fPan'); kbBind();
  document.querySelectorAll('.stat[data-st]').forEach(t => t.onclick = () => { cs.status = cs.status === t.dataset.st ? 'all' : t.dataset.st; $('fStatus').value = cs.status; refilter(); });
  let tm; $('fSearch').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { cs.q = e.target.value; refilter(); }, 180); };
  $('shuffle').onclick = () => { cs.shuffle = !cs.shuffle; cs.seed = Math.floor(Math.random() * 1e5) + 1; $('shuffle').classList.toggle('on', cs.shuffle); refilter(); };
  $('write').onclick = () => { cs.write = !cs.write; $('write').classList.toggle('on', cs.write); render(); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
  $('garde').onclick = () => startGarde(cs.spe);
  themes(); build(); render(); gardeTick();
}
function baseCards() { return CARDS.filter(c => (cs.spe === 'all' || c.m === cs.spe) && (cs.year === 'all' || c.y === +cs.year)); }
function coursList() { return [...new Set(baseCards().map(c => c.k))].sort((a, b) => ordK(CARDS.find(c => c.k === a)) - ordK(CARDS.find(c => c.k === b))); }
function themes() {
  const ks = coursList(); cs.cours = cs.cours.filter(k => ks.includes(k));
  const n = cs.cours.length;
  $('fCours').textContent = n === 0 ? 'Tous les cours' : n === 1 ? CARDS.find(c => c.k === cs.cours[0]).cn : `${n} cours sélectionnés`;
  if (!$('cPanel').hidden) coursPanel();
}
function coursPanel() {
  const ks = coursList(), groups = [];
  ks.forEach(k => { const o = CARDS.find(c => c.k === k), g = MODS[o.m][0] + ' · ' + YR(o.y); let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, ks: [] }); G.ks.push(k); });
  const sel = new Set(cs.cours.length ? cs.cours : []);
  const cnt = k => CARDS.filter(c => c.k === k).length;
  $('cPanel').innerHTML = `<div class="cp-top"><b>Composer ma série</b><span class="muted">Coche un ou plusieurs cours. Rien de coché = tous les cours.</span>
    <div class="cp-act"><button type="button" class="btn" id="cpAll">Tout cocher</button><button type="button" class="btn" id="cpNone">Tout décocher</button><button type="button" class="btn pri" id="cpOk">Valider</button></div></div>`
    + groups.map((G, gi) => `<div class="cp-g"><label class="cp-gh"><input type="checkbox" data-g="${gi}"${G.ks.every(k => sel.has(k)) ? ' checked' : ''}> ${esc(G.g)}</label>
      ${G.ks.map(k => `<label class="cp-i"><input type="checkbox" data-k="${k}"${sel.has(k) ? ' checked' : ''}> <span>${esc(CARDS.find(c => c.k === k).cn)}</span><span class="n">${cnt(k)}</span></label>`).join('')}</div>`).join('');
  const P = $('cPanel'), boxes = () => [...P.querySelectorAll('input[data-k]')];
  const syncG = () => P.querySelectorAll('input[data-g]').forEach(g => { const ks2 = groups[+g.dataset.g].ks; const b = boxes().filter(x => ks2.includes(x.dataset.k)); g.checked = b.every(x => x.checked); g.indeterminate = !g.checked && b.some(x => x.checked); });
  P.querySelectorAll('input[data-g]').forEach(g => g.onchange = () => { const ks2 = groups[+g.dataset.g].ks; boxes().forEach(x => { if (ks2.includes(x.dataset.k)) x.checked = g.checked; }); });
  boxes().forEach(x => x.onchange = syncG); syncG();
  $('cpAll').onclick = () => { boxes().forEach(x => x.checked = true); syncG(); };
  $('cpNone').onclick = () => { boxes().forEach(x => x.checked = false); syncG(); };
  $('cpOk').onclick = () => { const c = boxes().filter(x => x.checked).map(x => x.dataset.k); cs.cours = c.length === boxes().length ? [] : c; P.hidden = true; themes(); refilter(); };
}
function rnd(seed) { let s = seed; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function build() {
  const q = norm(cs.q.trim());
  if (cs.retry) { list = cs.retry.map(id => CARDS.find(c => c.id === id)).filter(Boolean); if (cs.pos >= list.length) cs.pos = 0; return; }
  list = selCards(cs).filter(c => !q || norm(c.q + ' ' + c.a.replace(/\*\*|==|!!/g, '') + ' ' + c.cn + ' ' + (c.tag || '')).includes(q));
  if (cs.shuffle) { const r = rnd(cs.seed); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[list[i], list[j]] = [list[j], list[i]]; } }
  if (+cs.len > 0 && !q) {
    const S = Array.isArray(cs.ser) ? cs.ser.map(id => CARDS.find(c => c.id === id)).filter(Boolean) : [];
    if (S.length && S.length === cs.ser.length) list = S; else { cs.ser = serPick(list, +cs.len, c => c.id); cs.pos = 0; list = cs.ser.map(id => CARDS.find(c => c.id === id)); }
  } else cs.ser = null;
  if (cs.pos >= list.length) cs.pos = 0;
}
function refilter() { cs.pos = 0; cs.ser = null; cs.retry = null; cs.rlab = null; open = false; done = false; draft = ''; sess = {}; okRun = 0; build(); render(); }
function render() {
  if (!$('stage')) return;
  local.set('qrocrine_cards_state', Object.assign({}, cs, { q: '' }));
  fCount('fBtn', (cs.spe !== 'all') + (cs.year !== 'all') + (cs.cours.length ? 1 : 0) + (cs.status !== 'all') + (+cs.len > 0) + (cs.q ? 1 : 0) + (cs.shuffle ? 1 : 0));
  document.querySelectorAll('.stat[data-st]').forEach(t => t.classList.toggle('on', t.dataset.st === cs.status));
  const b = counts(baseCards().map(c => c.id)); $('sOk').textContent = b.ok; $('sKo').textContent = b.ko; $('sNew').textContent = b.n - b.ok - b.ko;
  const n = list.length, lc = counts(list.map(c => c.id));
  $('bar').innerHTML = n ? `<i style="width:${lc.ok / n * 100}%;background:var(--ok)"></i><i style="width:${lc.ko / n * 100}%;background:var(--ko)"></i>` : '';
  $('score').textContent = (lc.ok + lc.ko) ? `${Math.round(lc.ok / (lc.ok + lc.ko) * 100)} % de réussite` : '';
  if (cs.garde && $('count')) document.body.classList.add('in-garde'); else document.body.classList.remove('in-garde');
  $('count').textContent = n ? (done ? `${n} cartes terminées` : `${cs.retry ? (cs.rlab || 'Mes erreurs') + ' · ' : cs.ser ? 'Série · ' : ''}Carte ${cs.pos + 1} sur ${n}`) : '0 carte';
  $('prev').disabled = !n || done || cs.pos === 0; $('next').disabled = !n || done || cs.pos === n - 1;
  const st = $('stage');
  if (!n && !(done && Object.keys(sess).length)) { st.innerHTML = '<div class="card qcard end"><h2>Aucune carte</h2><p class="muted">Aucune carte ne correspond à ces filtres.</p></div>'; return; }
  if (done) {
    const ids = Object.keys(sess), sk = ids.filter(id => sess[id] === 'ko'), so = ids.length - sk.length, pct = ids.length ? Math.round(so / ids.length * 100) : 0;
    const adv = !ids.length ? '' : pct >= 80 ? 'Très solide. Passe à un autre cours.' : pct >= 50 ? 'Bonne base. Reprends tes erreurs maintenant, tant qu\'elles sont fraîches.' : 'Ces notions demandent une relecture : refais tes erreurs, puis relis les réponses détaillées.';
    st.innerHTML = `<div class="card qcard end bilan"><h2>${cs.retry ? (cs.rlab ? 'Série terminée' : 'Erreurs reprises') : 'Série terminée'}</h2>
     ${ids.length ? `<div class="bil"><b>${pct} %</b><span>de réussite</span></div><p class="muted" style="margin:0">${so} sue${so > 1 ? 's' : ''} · ${sk.length} à revoir · ${ids.length} carte${ids.length > 1 ? 's' : ''} jugée${ids.length > 1 ? 's' : ''}</p><p style="margin:4px 0 0">${adv}</p>` : `<p class="muted">${lc.ok} sues · ${lc.ko} à revoir</p>`}
     <div class="cta">${sk.length ? `<button class="btn pri" id="retry">Refaire mes erreurs (${sk.length})</button>` : ''}<button class="btn${sk.length ? '' : ' pri'}" id="again">${cs.garde ? 'Retour à ma série' : 'Nouvelle série'}</button>${cs.garde ? '<button class="btn" id="garde2">Nouveau mode garde</button>' : ''}</div></div>`;
    clearInterval(gTimer); const gt = $('gtime'); if (gt) gt.remove();
    if (cs.garde) { $('garde2').onclick = () => { const sp = cs.gspe || 'all'; endGarde(); startGarde(sp); };
      $('again').onclick = () => { endGarde(); vCards(); toast('Retour à ta série habituelle'); };
      if (sk.length) $('retry').onclick = () => { cs.retry = sk; cs.rlab = 'Mode garde · erreurs'; cs.garde = Date.now() + 36e5; cs.gend = 0; cs.pos = 0; done = false; open = false; draft = ''; sess = {}; okRun = 0; build(); render(); };
      return; }
    if (sk.length) $('retry').onclick = () => { cs.retry = sk; cs.rlab = null; cs.pos = 0; done = false; open = false; draft = ''; sess = {}; okRun = 0; build(); render(); };
    $('again').onclick = () => { const r = cs.retry; if (cs.shuffle) cs.seed = Math.floor(Math.random() * 1e5) + 1; refilter(); if (r) toast('Retour à ta sélection de cours'); }; return;
  }
  const c = list[cs.pos], s = progress[c.id], m = MODS[c.m];
  st.innerHTML = `<div class="card qcard" style="--c:${m[1]}">
   <div class="qtop"><span class="spe">${m[0]} · ${YR(c.y)}</span><span class="theme">${esc(c.cn)}</span>${c.tag ? `<span class="tag">${esc(c.tag)}</span>` : ''}${s ? `<span class="st ${s}">${s === 'ok' ? 'Sue' : 'À revoir'}</span>` : ''}</div>
   <div class="qtext" id="qtext">${qhtml(c.q)}</div>
   ${cs.write ? `<textarea id="draft" placeholder="Écris ta réponse avant de retourner la carte…">${esc(draft)}</textarea>` : ''}
   ${open ? `<div class="ans">${fmt(c.a)}</div>${figBtns(c, 'a', true)}<div class="src">${esc(c.src)}</div>${fiBtn(c)}
     <div class="judge"><button class="j-ok" id="jOk">✓ Je savais</button><button class="j-ko" id="jKo">✗ À revoir</button></div>${cmBox(c.id)}`
      : `<div class="reveal"><button class="btn pri big" id="flip">Voir la réponse</button></div>`}${itw(c.id)}</div>`;
  if (!open) $('flip').onclick = flip; $('qtext').onclick = flip;
  if (cs.write) $('draft').oninput = e => draft = e.target.value;
  if (open) { $('jOk').onclick = () => judge('ok'); $('jKo').onclick = () => judge('ko'); bindCm(st); }
  bindTools(st);
}
function flip() { if (!list.length || done) return; open = !open; render(); if (open) reveal(document.querySelector('#stage .ans')); }
function move(d) { if (!list.length || done) return; const n = cs.pos + d; if (n < 0 || n >= list.length) return; cs.pos = n; open = false; draft = ''; render(); toStage('stage'); }
function judge(v) {
  sfx(v === 'ok' ? 'ok' : 'ko'); const c = list[cs.pos]; setStatus(c.id, v); srsUpdate(c.id, v); bumpDaily(); logJ(c.k, v === 'ok'); pHit(c.id, v === 'ok'); sess[c.id] = v; open = false; draft = '';
  const ms = v === 'ok' && milestone(c);
  okRun = v === 'ok' ? okRun + 1 : 0; if (!ms && okRun && okRun % 10 === 0) toast(CHEERS(okRun), 3800);
  if (cs.retry) { if (cs.pos < list.length - 1) cs.pos++; else done = true; }
  else if (cs.status === 'due' || (cs.status !== 'all' && cs.status !== 'fav' && cs.status !== v)) { build(); if (cs.pos >= list.length) { done = true; cs.pos = Math.max(0, list.length - 1); } }
  else if (cs.pos < list.length - 1) cs.pos++; else done = true;
  render(); toStage('stage');
}
document.addEventListener('keydown', e => {
  if (!$('stage')) return; if (e.metaKey || e.ctrlKey || e.altKey) return; const tg = e.target.tagName; if (tg === 'TEXTAREA' || tg === 'INPUT' || tg === 'SELECT') return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1);
  else if (open && e.key === '1') judge('ok'); else if (open && e.key === '2') judge('ko');
});
swipe('stage', d => move(d));

/* ───────── QCM ───────── */
let mst, mlist = [], msel = new Set(), mval = false, mopen = false, mdraft = '', msess = {}, mdone = false, mCasOpen = new Set(), mKeep = false;
/* motivation : série de bonnes réponses, chrono de la série, animation au moment de la correction */
let mstreak = 0, mbest = 0, mt0 = 0, mAnim = null;
const RMOT = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function burst(el, n = 34) {
  if (RMOT() || !el) return;
  const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas');
  cv.className = 'fx'; cv.width = W * dpr; cv.height = H * dpr; document.body.appendChild(cv);
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const cs = getComputedStyle(document.documentElement), cols = ['--ok', '--brand', '--caramel', '--endo', '--diab'].map(v => cs.getPropertyValue(v).trim()).filter(Boolean);
  const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
  const P = Array.from({ length: n }, () => { const a = Math.random() * Math.PI * 2, v = 2.5 + Math.random() * 5; return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, s: 4 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.floor(Math.random() * cols.length)] || '#1f8a55' }; });
  const t0 = performance.now();
  (function f(t) { const k = (t - t0) / 1100; x.clearRect(0, 0, W, H); if (k >= 1) { cv.remove(); return; }
    x.globalAlpha = 1 - k * k; P.forEach(p => { p.vy += .25; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); x.restore(); });
    requestAnimationFrame(f); })(t0);
}
const mDur = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'moins d\'une minute' : m + ' min'; };
const casOf = q => q && q.cas ? QCAS.find(c => c.id === q.cas) : null;
const LET = 'ABCDEFGH';
const mExact = (sel, c) => sel.length === c.length && c.every(i => sel.includes(i));
function selQcm(s) {
  const due = s.status === 'due' ? dueSet() : null;
  return QCMS.filter(c => (s.spe === 'all' || c.m === s.spe) && (s.year === 'all' || c.y === +s.year) && (!s.cours.length || s.cours.includes(c.k))
    && (s.kind === 'all' || (s.kind === 'cas' ? !!c.cas : !c.cas))
    && (s.status === 'all' || (s.status === 'due' ? due.has(c.id) : s.status === 'fav' ? !!(notes[c.id] && notes[c.id].fav) : s.status === 'new' ? !progress[c.id] : progress[c.id] === s.status)));
}
/* ordre : par cours du programme, les QCM d'un même cas restent groupés et dans l'ordre */
function mGroups(items) {
  const G = [], at = {};
  items.forEach(q => { const g = q.cas || q.id; if (!(g in at)) { at[g] = G.length; G.push([]); } G[at[g]].push(q); });
  return G;
}
function mOrder(items) {
  const idx = new Map(ALL_QCM.map((q, i) => [q.id, i]));
  return mGroups(items.slice().sort((a, b) => idx.get(a.id) - idx.get(b.id))).sort((a, b) => ordK(a[0]) - ordK(b[0]) || idx.get(a[0].id) - idx.get(b[0].id));
}
function vQcm() {
  mst = Object.assign({ spe: 'all', year: 'all', cours: [], star: 'all', status: 'all', kind: 'all', q: '', shuffle: false, seed: 1, pos: 0, retry: null, rlab: null, len: 'all', ser: null }, local.get('qrocrine_qcm_state', {}));
  if (!LENS.some(l => l[0] === String(mst.len))) mst.len = 'all';
  if (!MODS[mst.spe] || scoped()) mst.spe = 'all'; if (!['all', '1', '2'].includes(mst.year) || scoped()) mst.year = 'all';
  if (!Array.isArray(mst.cours)) mst.cours = []; if (!['all', 'iso', 'cas'].includes(mst.kind)) mst.kind = 'all';
  if (mst.status === 'due' && !srsOn()) mst.status = 'all';
  mst.q = ''; if (!mKeep || !Array.isArray(mst.retry)) { mst.retry = null; mst.rlab = null; } mKeep = false;
  msel = new Set(); mval = false; mopen = false; mdraft = ''; msess = {}; mdone = false; mCasOpen = new Set(); mstreak = 0; mbest = 0; mt0 = 0;
  app.innerHTML = `<div class="stats"><button type="button" class="card stat ok" data-st="ok"><b id="mOk">0</b><span>réussis</span></button><button type="button" class="card stat ko" data-st="ko"><b id="mKo">0</b><span>à revoir</span></button><button type="button" class="card stat" data-st="new"><b id="mNew">0</b><span>jamais faits</span></button></div>
  ${fBtn('mfBtn', 'mfPan')}<div class="fpan" id="mfPan">
  <div class="chips" id="mChips"${scoped() ? ' hidden' : ''}>${[['all', 'Tout'], ...Object.keys(MODS).map(k => [k, MODS[k][0]])].map(([k, v]) => `<button class="chip${mst.spe === k ? ' on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="ctrl"><select id="mYear" aria-label="Année"${scoped() ? ' hidden' : ''}><option value="all">Toutes les années</option><option value="1">1re année</option><option value="2">2e année</option></select>
   <button type="button" class="sel" id="mCours" aria-label="Cours"></button></div>
  <div class="card cpanel" id="mPanel" hidden></div>
  <div class="ctrl"><select id="mKind" aria-label="Type"><option value="all">Tous les QCM</option><option value="iso">QCM isolés</option><option value="cas">QCM sur cas cliniques</option></select>
   <select id="mStatus" aria-label="Statut"><option value="all">Tous les QCM</option><option value="new">Jamais faits</option><option value="ko">À revoir</option><option value="ok">Réussis</option><option value="fav">Favoris</option>${srsOn() ? '<option value="due">À revoir aujourd\'hui</option>' : ''}</select>
   <select id="mLen" aria-label="Longueur de la série">${lenOpts(mst.len, 1)}</select></div>
  <div class="ctrl"><input type="search" id="mSearch" aria-label="Rechercher dans les QCM" placeholder="Rechercher (ex. insulinome, gastroparésie)">
   <button class="tog${mst.shuffle ? ' on' : ''}" id="mShuffle">Mélanger</button></div></div>
  <div class="meta"><span id="mCount"></span><span id="mScore"></span></div><div class="bar" id="mBar" style="margin-bottom:12px"></div>
  <div id="mstage"></div>
  <div class="pn sticky"><button class="btn" id="mPrev">← Précédent</button><button class="btn pri" id="mNext">Suivant →</button></div>${kbHelp('m')}`;
  app.querySelectorAll('#mChips .chip').forEach(b => b.onclick = () => { mst.spe = b.dataset.v; app.querySelectorAll('#mChips .chip').forEach(x => x.classList.toggle('on', x === b)); mThemes(); mRefilter(); });
  $('mYear').value = mst.year; $('mYear').onchange = e => { mst.year = e.target.value; mThemes(); mRefilter(); };
  $('mCours').onclick = () => { const p = $('mPanel'); p.hidden = !p.hidden; if (!p.hidden) mPanel(); };
  $('mKind').value = mst.kind; $('mKind').onchange = e => { mst.kind = e.target.value; mRefilter(); };
  $('mStatus').value = mst.status; $('mStatus').onchange = e => { mst.status = e.target.value; mRefilter(); };
  $('mLen').onchange = e => { mst.len = e.target.value; mRefilter(); }; fBind('mfBtn', 'mfPan'); kbBind();
  app.querySelectorAll('.stat[data-st]').forEach(t => t.onclick = () => { mst.status = mst.status === t.dataset.st ? 'all' : t.dataset.st; $('mStatus').value = mst.status; mRefilter(); });
  let tm; $('mSearch').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { mst.q = e.target.value; mRefilter(); }, 180); };
  $('mShuffle').onclick = () => { mst.shuffle = !mst.shuffle; mst.seed = Math.floor(Math.random() * 1e5) + 1; $('mShuffle').classList.toggle('on', mst.shuffle); mRefilter(); };
  $('mPrev').onclick = () => mMove(-1); $('mNext').onclick = () => mCanVal() ? mValidate() : mMove(1);
  mThemes(); mBuild(); mRender();
}
const mBase = () => QCMS.filter(c => (mst.spe === 'all' || c.m === mst.spe) && (mst.year === 'all' || c.y === +mst.year));
const mKs = () => [...new Set(mBase().map(c => c.k))].sort((a, b) => ordK(QCMS.find(c => c.k === a)) - ordK(QCMS.find(c => c.k === b)));
function mThemes() {
  const ks = mKs(); mst.cours = mst.cours.filter(k => ks.includes(k)); const n = mst.cours.length;
  $('mCours').textContent = n === 0 ? 'Tous les cours' : n === 1 ? QCMS.find(c => c.k === mst.cours[0]).cn : `${n} cours sélectionnés`;
  if (!$('mPanel').hidden) mPanel();
}
function mPanel() {
  const groups = [];
  mKs().forEach(k => { const o = QCMS.find(c => c.k === k), g = MODS[o.m][0] + ' · ' + YR(o.y); let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, items: [] }); G.items.push({ k, l: o.cn, n: QCMS.filter(c => c.k === k).length }); });
  multiPanel($('mPanel'), 'Composer ma série de QCM', 'Coche un ou plusieurs cours. Rien de coché = tous les cours.', groups, mst.cours, v => { mst.cours = v; mThemes(); mRefilter(); });
}
function mBuild() {
  if (mst.retry) { mlist = mst.retry.map(id => QCMS.find(c => c.id === id)).filter(Boolean); if (mst.pos >= mlist.length) mst.pos = 0; return; }
  const q = norm(mst.q.trim());
  let G = mOrder(selQcm(mst).filter(c => !q || norm(c.q + ' ' + c.o.join(' ') + ' ' + c.e.replace(/\*\*|==|!!/g, '') + ' ' + c.cn + ' ' + ((casOf(c) || {}).title || '')).includes(q)));
  if (mst.shuffle) { const r = rnd(mst.seed); for (let i = G.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [G[i], G[j]] = [G[j], G[i]]; } }
  mlist = G.flat();
  if (+mst.len > 0 && !q) {
    const S = Array.isArray(mst.ser) ? mst.ser.map(id => QCMS.find(c => c.id === id)).filter(Boolean) : [];
    if (S.length && S.length === mst.ser.length) mlist = S; else { mst.ser = serPick(mlist, +mst.len, c => c.cas || c.id); mst.pos = 0; mlist = mst.ser.map(id => QCMS.find(c => c.id === id)); }
  } else mst.ser = null;
  if (mst.pos >= mlist.length) mst.pos = 0;
}
function mRefilter() { mst.pos = 0; mst.ser = null; mst.retry = null; mst.rlab = null; mReset(); msess = {}; mdone = false; mstreak = 0; mbest = 0; mt0 = 0; mBuild(); mRender(); }
function mReset() { msel = new Set(); mval = false; mopen = false; mdraft = ''; }
function mRender() {
  if (!$('mstage')) return;
  local.set('qrocrine_qcm_state', Object.assign({}, mst, { q: '' }));
  fCount('mfBtn', (mst.spe !== 'all') + (mst.year !== 'all') + (mst.cours.length ? 1 : 0) + (mst.kind !== 'all') + (mst.status !== 'all') + (+mst.len > 0) + (mst.q ? 1 : 0) + (mst.shuffle ? 1 : 0));
  app.querySelectorAll('.stat[data-st]').forEach(t => t.classList.toggle('on', t.dataset.st === mst.status));
  const b = counts(mBase().map(c => c.id)); $('mOk').textContent = b.ok; $('mKo').textContent = b.ko; $('mNew').textContent = b.n - b.ok - b.ko;
  const n = mlist.length, lc = counts(mlist.map(c => c.id));
  $('mBar').innerHTML = n ? `<i style="width:${lc.ok / n * 100}%;background:var(--ok)"></i><i style="width:${lc.ko / n * 100}%;background:var(--ko)"></i>` : '';
  $('mScore').textContent = (lc.ok + lc.ko) ? `${Math.round(lc.ok / (lc.ok + lc.ko) * 100)} % de réussite` : '';
  $('mCount').textContent = n ? (mdone ? `${n} QCM terminés` : `${mst.retry ? (mst.rlab || 'Mes erreurs') + ' · ' : mst.ser ? 'Série · ' : ''}QCM ${mst.pos + 1} sur ${n}`) : '0 QCM';
  $('mPrev').disabled = !n || mdone || mst.pos === 0; const cv = mCanVal(); $('mNext').disabled = !cv && (!n || mdone || (mst.pos === n - 1 && !(mval || mopen)));
  $('mNext').textContent = cv ? 'Valider' : 'Suivant →';
  const st = $('mstage');
  if (!n && !(mdone && Object.keys(msess).length)) { st.innerHTML = '<div class="card qcard end"><h2>Aucun QCM</h2><p class="muted">Aucun QCM ne correspond à ces filtres.</p></div>'; return; }
  if (mdone) {
    const ids = Object.keys(msess), sk = ids.filter(id => msess[id] === 'ko'), so = ids.length - sk.length, p = ids.length ? Math.round(so / ids.length * 100) : 0;
    const adv = !ids.length ? '' : p >= 80 ? 'Très solide. Passe à un autre cours.' : p >= 50 ? 'Bonne base. Refais tes erreurs maintenant, tant qu\'elles sont fraîches.' : 'Relis les explications des QCM ratés, puis refais tes erreurs.';
    const miss = sk.map(id => ALL_QCM.find(q => q.id === id)).filter(Boolean), dur = mt0 ? Date.now() - mt0 : 0;
    st.innerHTML = `<div class="card qcard end bilan${p === 100 && ids.length ? ' perfect' : ''}"><h2>${p === 100 && ids.length ? 'Sans faute !' : 'Série terminée'}</h2>${ids.length ? `<div class="bil"><b>${p} %</b><span>de réussite</span></div><p class="muted" style="margin:0">${so} juste${so > 1 ? 's' : ''} · ${sk.length} à revoir · ${ids.length} QCM répondu${ids.length > 1 ? 's' : ''}</p>
      <div class="mstats"><span><b>${mbest}</b> meilleure série</span>${dur ? `<span><b>${mDur(dur)}</b> au total</span><span><b>${Math.max(1, Math.round(dur / 1000 / ids.length))} s</b> par QCM</span>` : ''}</div><p style="margin:4px 0 0">${adv}</p>` : ''}
     ${miss.length ? `<div class="mmiss"><b>À revoir</b><ol>${miss.slice(0, 12).map(q => `<li><span class="muted sm">${esc(q.cn)}</span>${inl(q.q)}</li>`).join('')}</ol>${miss.length > 12 ? `<div class="muted sm">et ${miss.length - 12} autre${miss.length - 12 > 1 ? 's' : ''}</div>` : ''}</div>` : ''}
     <div class="cta">${sk.length ? `<button class="btn pri" id="mRetry">Refaire mes erreurs (${sk.length})</button>` : ''}<button class="btn${sk.length ? '' : ' pri'}" id="mAgain">Nouvelle série</button></div></div>`;
    if (ids.length >= 5 && p >= 80 && mAnim === 'end') { mAnim = null; setTimeout(() => burst(st.querySelector('.bil'), p === 100 ? 70 : 40), 80); }
    if (sk.length) $('mRetry').onclick = () => { mst.retry = sk; mst.rlab = null; mst.pos = 0; mdone = false; msess = {}; mstreak = 0; mbest = 0; mt0 = 0; mReset(); mBuild(); mRender(); };
    $('mAgain').onclick = () => { if (mst.shuffle) mst.seed = Math.floor(Math.random() * 1e5) + 1; mRefilter(); };
    return;
  }
  if (!mt0) mt0 = Date.now();
  const c = mlist[mst.pos], s = progress[c.id], m = MODS[c.m], cas = casOf(c), first = cas && (mst.pos === 0 || mlist[mst.pos - 1].cas !== c.cas);
  if (cas && first) mCasOpen.add(cas.id);
  const nCas = cas ? mlist.filter(x => x.cas === cas.id) : [], iCas = cas ? nCas.indexOf(c) + 1 : 0;
  let body;
  if (c.o.length) {
    const sel = [...msel], ex = mExact(sel, c.c), good = sel.filter(i => c.c.includes(i)).length, extra = sel.length - good, one = c.t === 'qcs';
    body = `<div class="mopts${one ? ' one' : ''}" role="${one ? 'radiogroup' : 'group'}">${c.o.map((o, i) => { const on = msel.has(i), ok = c.c.includes(i);
      const cl = mval ? (on && ok ? 'good' : on ? 'bad' : ok ? 'miss' : 'dim') : (on ? 'sel' : '');
      const mk = mval ? (on && ok ? '✓' : on ? '✗' : ok ? 'à cocher' : '') : '';
      return `<button type="button" class="mo ${cl}" data-i="${i}" aria-pressed="${on}"${mval ? ' disabled' : ''}><span class="ml">${LET[i]}</span><span class="mt">${inl(o)}</span>${mk ? `<span class="mk">${mk}</span>` : ''}</button>`; }).join('')}</div>
     ${mval ? `<div class="mverd ${ex ? 'ok' : 'ko'}">${ex ? `<span class="mtick" aria-hidden="true">✓</span> Juste${mstreak >= 3 ? `<span class="mstreak">${mstreak} d'affilée</span>` : ''}` : `Faux — ${good}/${c.c.length} bonne${c.c.length > 1 ? 's' : ''} réponse${c.c.length > 1 ? 's' : ''}${extra ? ` · ${extra} en trop` : ''}`}</div>
       <div class="muted sm">Réponse${c.c.length > 1 ? 's' : ''} juste${c.c.length > 1 ? 's' : ''} : <b style="color:var(--ink)">${c.c.map(i => LET[i]).join(', ')}</b></div>
       ${c.e ? `<div class="ans">${fmt(c.e)}</div>` : ''}${c.src ? `<div class="src">${esc(c.src)}</div>` : ''}${fiBtn(c)}
       <div class="mact"><span class="muted sm">Corriger mon statut :</span><div class="self"><button class="sb ok${s === 'ok' ? ' on' : ''}" id="mjOk" title="Réussi" aria-label="Marquer réussi">✓</button><button class="sb ko${s === 'ko' ? ' on' : ''}" id="mjKo" title="À revoir" aria-label="Marquer à revoir">✗</button></div><button class="btn pri" id="mGo" style="margin-left:auto">${mst.pos < n - 1 ? 'Suivant →' : 'Terminer la série'}</button></div>${cmBox(c.id)}`
      : `<div class="mact"><button class="btn pri big" id="mVal"${msel.size ? '' : ' disabled'}>Valider</button><span class="muted sm">${one ? 'Une seule bonne réponse.' : 'Une ou plusieurs réponses justes.'}</span></div>`}`;
  } else {
    body = `<div class="muted sm" style="margin-bottom:4px">Question ouverte</div><textarea id="mDraft" placeholder="Écris ta réponse (facultatif)…">${esc(mdraft)}</textarea>
     ${mopen ? `<div class="ans">${fmt(c.e)}</div>${c.src ? `<div class="src">${esc(c.src)}</div>` : ''}${fiBtn(c)}
       <div class="judge"><button class="j-ok${s === 'ok' ? ' on' : ''}" id="mjOk">✓ Je savais</button><button class="j-ko${s === 'ko' ? ' on' : ''}" id="mjKo">✗ À revoir</button></div>
       <div class="mact"><button class="btn pri" id="mGo" style="margin-left:auto">${mst.pos < n - 1 ? 'Suivant →' : 'Terminer la série'}</button></div>${cmBox(c.id)}`
      : `<div class="reveal"><button class="btn pri big" id="mShow">Voir la réponse</button></div>`}`;
  }
  st.innerHTML = `${cas ? `<details class="card mcas" style="--c:${m[1]}" data-cas="${esc(cas.id)}"${mCasOpen.has(cas.id) ? ' open' : ''}><summary>Cas clinique · ${esc(cas.title)}</summary><div class="vig-b">${fmt(cas.v)}</div></details>` : ''}
   ${c.pre ? `<div class="card mpre">${inl(c.pre)}</div>` : ''}
   <div class="card qcard mcard${mAnim === c.id ? ' anim' : ''}" style="--c:${m[1]}">
   <div class="qtop"><span class="spe">${m[0]} · ${YR(c.y)}</span><span class="theme">${esc(c.cn)}</span>${cas ? `<span class="tag">QCM sur cas · ${iCas}/${nCas.length}</span>` : ''}${s ? `<span class="st ${s}">${s === 'ok' ? 'Réussi' : 'À revoir'}</span>` : ''}</div>
   <div class="qtext mq">${qhtml(c.q)}</div>${body}${itw(c.id)}</div>`;
  const cd = st.querySelector('.mcas'); if (cd) cd.ontoggle = () => { if (cd.open) mCasOpen.add(cas.id); else mCasOpen.delete(cas.id); };
  st.querySelectorAll('.mo:not([disabled])').forEach(bt => bt.onclick = () => mToggle(+bt.dataset.i));
  const V = $('mVal'); if (V) V.onclick = mValidate;
  const S = $('mShow'); if (S) S.onclick = () => { mopen = true; mRender(); reveal(document.querySelector('#mstage .ans')); };
  const D = $('mDraft'); if (D) D.oninput = e => mdraft = e.target.value;
  const jo = $('mjOk'), jk = $('mjKo');
  if (jo) jo.onclick = () => mJudge('ok'); if (jk) jk.onclick = () => mJudge('ko');
  const G = $('mGo'); if (G) G.onclick = () => mMove(1);
  bindCm(st); bindTools(st);
  if (mAnim === c.id) { mAnim = null; const v = st.querySelector('.mverd.ok'); if (v && mstreak >= 5 && mstreak % 5 === 0) burst(v, 30); }
}
// Réponses cochées mais pas encore validées : le bouton du bas devient « Valider » (toujours à portée du pouce).
function mCanVal() { const c = !mdone && mlist[mst.pos]; return !!(c && c.o.length && !mval && msel.size); }
function mToggle(i) { if (mval) return; const c = mlist[mst.pos]; if (!c || !c.o.length || i >= c.o.length) return; if (c.t === 'qcs') { const was = msel.has(i); msel = new Set(was ? [] : [i]); } else if (msel.has(i)) msel.delete(i); else msel.add(i); mRender(); }
function mRecord(c, v) {
  setStatus(c.id, v); srsUpdate(c.id, v);
  if (!(c.id in msess)) { bumpDaily(); logJ(c.k, v === 'ok'); pHit(c.id, v === 'ok'); mstreak = v === 'ok' ? mstreak + 1 : 0; mbest = Math.max(mbest, mstreak); }
  msess[c.id] = v;
}
function mValidate() {
  const c = mlist[mst.pos]; if (!c || mval || !msel.size) return;
  const ok = mExact([...msel], c.c); mval = true; mRecord(c, ok ? 'ok' : 'ko'); mAnim = c.id; mRender(); buzz(ok);
  reveal(document.querySelector('#mstage .mverd'));
}
function mJudge(v) { const c = mlist[mst.pos]; if (!c) return; sfx(v === 'ok' ? 'ok' : 'ko'); mRecord(c, v); mRender(); }
function mMove(d) {
  if (!mlist.length || mdone) return; const n = mst.pos + d;
  if (d > 0 && n >= mlist.length) { if (mval || mopen) { mdone = true; mAnim = 'end'; mRender(); } return; }
  if (n < 0) return; mst.pos = n; mReset(); mRender(); toStage('mstage');
}
document.addEventListener('keydown', e => {
  if (!$('mstage') || mdone) return; if (e.metaKey || e.ctrlKey || e.altKey) return; const tg = e.target.tagName; if (tg === 'TEXTAREA' || tg === 'INPUT' || tg === 'SELECT') return;
  const c = mlist[mst.pos]; if (!c) return; const k = e.key;
  if (/^[1-8]$/.test(k) && c.o.length && !mval) { e.preventDefault(); mToggle(+k - 1); }
  else if (/^[a-hA-H]$/.test(k) && c.o.length && !mval && !e.metaKey && !e.ctrlKey) { e.preventDefault(); mToggle(LET.indexOf(k.toUpperCase())); }
  else if (k === 'Enter') { e.preventDefault(); if (c.o.length && !mval) mValidate(); else if (!c.o.length && !mopen) { mopen = true; mRender(); } else mMove(1); }
  else if (k === 'ArrowRight') mMove(1); else if (k === 'ArrowLeft') mMove(-1);
});
swipe('mstage', d => mMove(d));
/* Aide des raccourcis clavier (ordinateur) */
const kbHelp = w => `<div class="kbw"><button type="button" class="kbb" id="kbB" aria-expanded="false" aria-controls="kbP">Raccourcis clavier <kbd>?</kbd></button><div class="card kbp" id="kbP" hidden><b>Raccourcis clavier</b><ul>${w === 'm'
  ? '<li><kbd>A</kbd> à <kbd>E</kbd> ou <kbd>1</kbd> à <kbd>5</kbd> : cocher une réponse</li><li><kbd>Entrée</kbd> : valider, puis question suivante</li>'
  : '<li><kbd>Espace</kbd> ou <kbd>Entrée</kbd> : voir la réponse</li><li><kbd>1</kbd> : je savais · <kbd>2</kbd> : à revoir</li>'}<li><kbd>←</kbd> <kbd>→</kbd> : question précédente ou suivante</li><li><kbd>?</kbd> : afficher ou masquer cette aide</li></ul></div></div>`;
function kbBind() { const b = $('kbB'); if (b) b.onclick = () => { const p = $('kbP'); p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); }; }
document.addEventListener('keydown', e => { if (e.key !== '?' || !$('kbB')) return; const tg = e.target.tagName; if (tg === 'TEXTAREA' || tg === 'INPUT' || tg === 'SELECT') return; e.preventDefault(); $('kbB').click(); });

/* ───────── Dossiers ───────── */
let ds = null;
function vCases() {
  ds = Object.assign({ m: 'all', th: [], st: 'all' }, local.get('qrocrine_cases_state', {}));
  if (!MODS[ds.m] || scoped()) ds.m = 'all'; if (!Array.isArray(ds.th)) ds.th = [];
  app.innerHTML = `<h2>Dossiers cliniques</h2>${scoped() ? `<div class="muted" style="margin:-6px 0 10px">${parcBadge()}</div>` : ''}<div class="chips" id="dChips"${scoped() ? ' hidden' : ''}>${[['all', 'Tous'], ...Object.entries(MODS).map(([k, v]) => [k, v[0]])].map(([k, v]) => `<button class="chip${ds.m === k ? ' on' : ''}" data-f="${k}">${v}</button>`).join('')}</div>
  <div class="ctrl"><button type="button" class="sel" id="fTh" aria-label="Thèmes"></button>
   <select id="fDst" aria-label="Statut"><option value="all">Tous les dossiers</option><option value="new">Non commencés</option><option value="ko">Avec questions à revoir</option><option value="done">Terminés</option></select></div>
  <div class="card cpanel" id="tPanel" hidden></div>
  <div class="meta"><span id="dCount"></span></div><div id="dList"></div>`;
  app.querySelectorAll('#dChips .chip').forEach(b => b.onclick = () => { ds.m = b.dataset.f; app.querySelectorAll('#dChips .chip').forEach(x => x.classList.toggle('on', x === b)); thSync(); caseList(); });
  $('fTh').onclick = () => { const p = $('tPanel'); p.hidden = !p.hidden; if (!p.hidden) thPanel(); };
  $('fDst').value = ds.st; $('fDst').onchange = e => { ds.st = e.target.value; caseList(); };
  thSync(); caseList();
}
const thKey = c => c.m + '|' + c.th;
function thList() { const ks = []; CASES.forEach(c => { if ((ds.m === 'all' || c.m === ds.m) && !ks.includes(thKey(c))) ks.push(thKey(c)); }); return ks.sort((a, b) => thOrd(CASES.find(c => thKey(c) === a)) - thOrd(CASES.find(c => thKey(c) === b))); }
function thSync() {
  const ks = thList(); ds.th = ds.th.filter(k => ks.includes(k)); const n = ds.th.length;
  $('fTh').textContent = n === 0 ? 'Tous les thèmes' : n === 1 ? ds.th[0].split('|')[1] : `${n} thèmes sélectionnés`;
  if (!$('tPanel').hidden) thPanel();
}
function thPanel() {
  const ks = thList(), sel = new Set(ds.th), groups = [];
  ks.forEach(k => { const g = MODS[k.split('|')[0]][0]; let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, ks: [] }); G.ks.push(k); });
  const cnt = k => CASES.filter(c => thKey(c) === k).length;
  const P = $('tPanel');
  P.innerHTML = `<div class="cp-top"><b>Choisir les thèmes</b><span class="muted">Coche un ou plusieurs thèmes. Rien de coché = tous les thèmes.</span>
    <div class="cp-act"><button type="button" class="btn" id="tpAll">Tout cocher</button><button type="button" class="btn" id="tpNone">Tout décocher</button><button type="button" class="btn pri" id="tpOk">Valider</button></div></div>`
    + groups.map((G, gi) => `<div class="cp-g"><label class="cp-gh"><input type="checkbox" data-g="${gi}"> ${esc(G.g)}</label>
      ${G.ks.map(k => `<label class="cp-i"><input type="checkbox" data-k="${esc(k)}"${sel.has(k) ? ' checked' : ''}> <span>${esc(k.split('|')[1])}</span><span class="n">${cnt(k)}</span></label>`).join('')}</div>`).join('');
  const boxes = () => [...P.querySelectorAll('input[data-k]')];
  const syncG = () => P.querySelectorAll('input[data-g]').forEach(g => { const b = boxes().filter(x => groups[+g.dataset.g].ks.includes(x.dataset.k)); g.checked = b.every(x => x.checked); g.indeterminate = !g.checked && b.some(x => x.checked); });
  P.querySelectorAll('input[data-g]').forEach(g => g.onchange = () => { boxes().forEach(x => { if (groups[+g.dataset.g].ks.includes(x.dataset.k)) x.checked = g.checked; }); });
  boxes().forEach(x => x.onchange = syncG); syncG();
  $('tpAll').onclick = () => { boxes().forEach(x => x.checked = true); syncG(); };
  $('tpNone').onclick = () => { boxes().forEach(x => x.checked = false); syncG(); };
  $('tpOk').onclick = () => { const c = boxes().filter(x => x.checked).map(x => x.dataset.k); ds.th = c.length === boxes().length ? [] : c; P.hidden = true; thSync(); caseList(); };
}
function caseList() {
  local.set('qrocrine_cases_state', ds);
  let h = '', last = '', n = 0;
  CASES.forEach((c, i) => {
    if (ds.m !== 'all' && c.m !== ds.m) return;
    if (ds.th.length && !ds.th.includes(thKey(c))) return;
    const p = counts(caseIds(c));
    if (ds.st === 'new' && p.ok + p.ko > 0) return;
    if (ds.st === 'ko' && !p.ko) return;
    if (ds.st === 'done' && p.ok + p.ko < p.n) return;
    const sec = (ds.m === 'all' ? MODS[c.m][0] + ' · ' : '') + c.th; if (sec !== last) { h += `<div class="sect">${esc(sec)}</div>`; last = sec; }
    n++;
    h += `<div class="card case" style="--c:${MODS[c.m][1]}" data-id="${c.id}"><div class="num">${i + 1}</div><div class="t"><b>${esc(c.title)}</b><div class="tags">${c.tags.map(t => `<span class="ctag">${esc(t)}</span>`).join('')}</div></div>
     <div class="prog">${p.ok + p.ko ? p.ok + '/' + p.n : ''}<div class="mini"><i style="width:${p.ok / p.n * 100}%"></i></div></div></div>`;
  });
  $('dCount').textContent = n + (n > 1 ? ' dossiers' : ' dossier');
  $('dList').innerHTML = h || '<div class="card" style="padding:16px">Aucun dossier ne correspond à ce choix.</div>';
  $('dList').querySelectorAll('.case').forEach(b => b.onclick = () => location.hash = '#/dossier/' + b.dataset.id);
}
function vCase(id) {
  const i = CASES.findIndex(c => c.id === id);
  if (i < 0) { if (!ALL_CASES.some(c => c.id === id)) return go('dossiers');
    app.innerHTML = `<div class="card tile" style="max-width:620px;margin:20px auto"><h2 style="margin:0">Dossier hors de ton parcours</h2><p class="muted" style="margin:0">Ce dossier ne fait pas partie du programme de ton parcours actuel (${esc(PARC_LONG[PARC] || '')}). Tu peux changer de parcours dans les Paramètres, ta progression est conservée.</p><div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/parametres">Changer de parcours</a><a class="btn" href="#/dossiers">Voir mes dossiers</a></div></div>`; return; }
  const c = CASES[i], col = MODS[c.m][1]; local.set(uk('qrocrine_last_case'), c.id);
  let h = `<div style="--c:${col}"><a class="back" href="#/dossiers">← Tous les dossiers</a>
   <div class="card vig"><div class="muted" style="font-size:calc(14px*var(--fz,1))">Dossier ${i + 1} · ${MODS[c.m][0]} · ${esc(c.th)}</div><h2>${esc(c.title)}</h2>${fmt(c.v)}${figBtns(c, 'v')}</div>
   <div class="tools"><button class="btn" id="all">Tout révéler</button><button class="btn" id="none">Tout masquer</button><button class="btn" id="reset">Réinitialiser ce dossier</button></div>`;
  c.qs.forEach((q, j) => {
    const k = `d:${c.id}:${j}`, r = progress[k];
    if (q.o && q.o.length) { const one = q.t === 'qcs';
      h += `${q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : ''}
    <div class="card q dq${r ? ' r-' + r : ''}" data-k="${k}" data-j="${j}"><div class="qh"><div class="qn">${j + 1}</div><div class="qt">${qhtml(q.q)}<div class="dqhint">${one ? 'QCS · une seule bonne réponse.' : 'QCM · une ou plusieurs réponses justes.'}</div></div></div>${figBtns(c, j)}
     <div class="mopts${one ? ' one' : ''}" role="${one ? 'radiogroup' : 'group'}">${q.o.map((o, x) => `<button type="button" class="mo" data-i="${x}" aria-pressed="false"><span class="ml">${LET[x]}</span><span class="mt">${inl(o)}</span></button>`).join('')}</div>
     <div class="qa"><button class="btn pri dval" disabled>Valider</button><span class="dverd" aria-live="polite"></span><button class="btn dredo" hidden>Refaire</button></div>
     ${itw(k)}<div class="ansd">${fmt(q.a)}${figBtns(c, j, true)}<div class="src">${esc(q.src)}</div>${fiBtn(q)}${cmBox(k)}</div></div>`; return; }
    h += `${q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : ''}
    <div class="card q${r ? ' r-' + r : ''}" data-k="${k}"><div class="qh"><div class="qn">${j + 1}</div><div class="qt">${qhtml(q.q)}</div></div>${figBtns(c, j)}
     <div class="qa"><button class="btn pri sh">Voir la réponse</button><div class="self"><button class="sb ok${r === 'ok' ? ' on' : ''}" title="Su" aria-label="Je savais">✓</button><button class="sb ko${r === 'ko' ? ' on' : ''}" title="À revoir" aria-label="À revoir">✗</button></div></div>
     ${itw(k)}<div class="ansd">${fmt(q.a)}${figBtns(c, j, true)}<div class="src">${esc(q.src)}</div>${fiBtn(q)}${cmBox(k)}</div></div>`;
  });
  h += `<div class="pn"><button class="btn" id="prevC" ${i ? '' : 'disabled'}>← Dossier précédent</button><button class="btn" id="nextC" ${i < CASES.length - 1 ? '' : 'disabled'}>Dossier suivant →</button></div></div>`;
  app.innerHTML = h;
  app.querySelectorAll('.q.dq').forEach(el => {
    const k = el.dataset.k, q = c.qs[+el.dataset.j], one = q.t === 'qcs', bs = [...el.querySelectorAll('.mo')], v = el.querySelector('.dval'), rd = el.querySelector('.dredo'), vd = el.querySelector('.dverd');
    let sel = new Set();
    const sync = () => { bs.forEach((b, x) => { b.classList.toggle('sel', sel.has(x)); b.setAttribute('aria-pressed', sel.has(x)); }); v.disabled = !sel.size; };
    bs.forEach((b, x) => b.onclick = () => { if (one) sel = new Set(sel.has(x) ? [] : [x]); else sel.has(x) ? sel.delete(x) : sel.add(x); sync(); });
    v.onclick = () => { if (!sel.size) return; const s = [...sel], ok = mExact(s, q.c);
      bs.forEach((b, x) => { const on = sel.has(x), g = q.c.includes(x), cl = on && g ? 'good' : on ? 'bad' : g ? 'miss' : 'dim'; b.classList.remove('sel'); b.classList.add(cl); b.disabled = true;
        b.insertAdjacentHTML('beforeend', `<span class="mk">${on && g ? '✓' : on ? '✗' : g ? 'à cocher' : ''}</span>`); });
      vd.innerHTML = ok ? '<span class="mtick">✓</span> Juste' : 'Pas tout à fait : la correction est en dessous.'; vd.className = 'dverd ' + (ok ? 'ok' : 'ko');
      v.hidden = true; rd.hidden = false; el.classList.add('open'); setStatus(k, ok ? 'ok' : 'ko'); bumpDaily(); logJ('d:' + c.th, ok); pHit(k, ok); buzz(ok);
      el.classList.remove('r-ok', 'r-ko'); el.classList.add('r-' + (ok ? 'ok' : 'ko')); };
    rd.onclick = () => { sel = new Set(); bs.forEach(b => { b.className = 'mo'; b.disabled = false; const m = b.querySelector('.mk'); if (m) m.remove(); }); vd.textContent = ''; vd.className = 'dverd'; v.hidden = false; rd.hidden = true; el.classList.remove('open'); sync(); };
  });
  app.querySelectorAll('.q:not(.dq)').forEach(el => {
    const k = el.dataset.k, b = el.querySelector('.sh');
    b.onclick = () => { el.classList.toggle('open'); const o = el.classList.contains('open'); b.textContent = o ? 'Masquer' : 'Voir la réponse'; if (o) reveal(el.querySelector('.ansd')); };
    el.querySelectorAll('.sb').forEach(s => s.onclick = () => {
      const v = s.classList.contains('ok') ? 'ok' : 'ko', was = progress[k]; const nv = progress[k] === v ? null : v; setStatus(k, nv); if (nv) { bumpDaily(); logJ('d:' + c.th, nv === 'ok'); if (!was) pHit(k, nv === 'ok'); }
      el.classList.remove('r-ok', 'r-ko'); if (nv) el.classList.add('r-' + nv);
      el.querySelector('.sb.ok').classList.toggle('on', nv === 'ok'); el.querySelector('.sb.ko').classList.toggle('on', nv === 'ko');
    });
  });
  bindCm(app); bindTools(app);
  const gk = sessionStorage.getItem('qrocrine_goto'); if (gk) { sessionStorage.removeItem('qrocrine_goto'); const el = app.querySelector(`.q[data-k="${CSS.escape(gk)}"]`); if (el) setTimeout(() => reveal(el), 60); }
  const fk = sessionStorage.getItem('qrocrine_focus'); if (fk) { sessionStorage.removeItem('qrocrine_focus'); const el = app.querySelector(`.q[data-k="${CSS.escape(fk)}"]`); if (el) { el.classList.add('open'); const sh = el.querySelector('.sh'); if (sh) sh.textContent = 'Masquer'; setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); } }
  const setAll = o => app.querySelectorAll('.q').forEach(el => { el.classList.toggle('open', o); const sh = el.querySelector('.sh'); if (sh) sh.textContent = o ? 'Masquer' : 'Voir la réponse'; });
  $('all').onclick = () => setAll(true); $('none').onclick = () => setAll(false);
  $('reset').onclick = () => { caseIds(c).forEach(k => setStatus(k, null)); vCase(id); };
  $('prevC').onclick = () => location.hash = '#/dossier/' + CASES[i - 1].id; $('nextC').onclick = () => location.hash = '#/dossier/' + CASES[i + 1].id;
}

/* ───────── Commentaires publics (anonymes) ───────── */
const cmBox = id => `<div class="cm" data-item="${esc(id)}"><button class="cm-t" type="button">Commentaires</button><div class="cm-b" hidden></div></div>`;
function fmtDate(d) { try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } }
async function cmLoad(id) {
  if (DEMO) return (local.get('qrocrine_comments', {})[id] || []).map(c => Object.assign({}, c, { mine: user && c.u === user.id }));
  const { data, error } = await sb.from('comments').select('id,body,created_at,user_id').eq('item_id', id).order('created_at', { ascending: true });
  if (error) throw error;
  return data.map(c => ({ id: c.id, body: c.body, created_at: c.created_at, mine: user && c.user_id === user.id }));
}
async function cmPost(id, body) {
  if (DEMO) { const all = local.get('qrocrine_comments', {}); (all[id] = all[id] || []).push({ id: Date.now(), body, created_at: new Date().toISOString(), u: user.id }); local.set('qrocrine_comments', all); return; }
  const { error } = await sb.from('comments').insert({ item_id: id, body }); if (error) throw error;
}
async function cmDel(id, cid) {
  if (DEMO) { const all = local.get('qrocrine_comments', {}); all[id] = (all[id] || []).filter(c => c.id !== cid); local.set('qrocrine_comments', all); return; }
  const { error } = await sb.from('comments').delete().eq('id', cid); if (error) throw error;
}
async function cmRender(box) {
  const id = box.dataset.item, b = box.querySelector('.cm-b');
  b.innerHTML = '<div class="muted">Chargement…</div>';
  let list = [];
  try { list = await cmLoad(id); } catch (e) { b.innerHTML = '<div class="muted">Commentaires indisponibles pour le moment.</div>'; return; }
  box.querySelector('.cm-t').textContent = list.length ? `Commentaires (${list.length})` : 'Commentaires';
  b.innerHTML = (list.length ? list.map(c => `<div class="cm-i"><div class="cm-h">${c.mine ? 'Votre commentaire' : 'Commentaire d’un utilisateur'} · ${fmtDate(c.created_at)}${c.mine ? ` <button class="cm-x" data-c="${c.id}" type="button">Supprimer</button>` : ''}</div><div>${esc(c.body).replace(/\n/g, '<br>')}</div></div>`).join('') : '<div class="muted">Aucun commentaire. Une réponse vous semble fausse ou incomplète ? Signalez-le ici.</div>')
    + `<textarea class="cm-in" maxlength="1000" placeholder="Votre commentaire (affiché aux autres utilisateurs sans votre nom)"></textarea><button class="btn cm-p" type="button">Publier</button>`;
  b.querySelector('.cm-p').onclick = async () => {
    const t = b.querySelector('.cm-in').value.trim(); if (t.length < 2) return;
    try { await cmPost(id, t); await cmRender(box); toast('Commentaire publié'); } catch (e) { toast('Envoi impossible'); }
  };
  b.querySelectorAll('.cm-x').forEach(x => x.onclick = async () => { try { await cmDel(id, +x.dataset.c); await cmRender(box); } catch (e) { toast('Suppression impossible'); } });
}
function bindCm(root) {
  root.querySelectorAll('.cm').forEach(box => {
    const t = box.querySelector('.cm-t'), b = box.querySelector('.cm-b');
    t.onclick = e => { e.stopPropagation(); b.hidden = !b.hidden; if (!b.hidden) cmRender(box); };
    box.onclick = e => e.stopPropagation();
  });
}

/* ───────── Journal, synchronisation hors ligne, favoris et notes ───────── */
let notes = {};
const nkey = () => uk('qrocrine_notes'), qkey = () => uk('qrocrine_queue');
function logJ(k, ok) { const L = local.get(uk('qrocrine_log'), []); L.push({ d: today(), ok: !!ok, k, t: Date.now() }); if (L.length > 5000) L.splice(0, L.length - 5000); local.set(uk('qrocrine_log'), L); }
const rqkey = () => uk('qrocrine_rq');
function enqueue(e) { const Q = local.get(qkey(), []), i = Q.findIndex(x => x.t === e.t && x.id === e.id); if (i >= 0) Q[i] = e; else Q.push(e); local.set(qkey(), Q); offUI(); }
function pushOne(e) {
  if (e.t === 'p') return e.v ? sb.from('progress').upsert({ user_id: user.id, item_id: e.id, status: e.v, updated_at: e.at }) : sb.from('progress').delete().eq('user_id', user.id).eq('item_id', e.id);
  return (e.fav || e.body) ? sb.from('notes').upsert({ user_id: user.id, item_id: e.id, fav: !!e.fav, body: e.body || '', updated_at: e.at }) : sb.from('notes').delete().eq('user_id', user.id).eq('item_id', e.id);
}
async function sendOrQueue(e) {
  if (!sb || !navigator.onLine) return enqueue(e);
  try { const r = await pushOne(e); if (r && r.error) throw r.error; } catch (x) { enqueue(e); }
}
let flushing = false;
async function flushQueue() {
  if (DEMO || !user || !sb || flushing || !navigator.onLine) return; flushing = true;
  try {
    for (const r of local.get(rqkey(), [])) { try { await sendReport(r.id, r.motif, r.body); local.set(rqkey(), local.get(rqkey(), []).filter(x => x.k !== r.k)); } catch (x) { break; } }
    const sent = [];
    for (const e of local.get(qkey(), [])) { try { const r = await pushOne(e); if (!(r && r.error)) sent.push(e.t + e.id + e.at); } catch (x) { } }
    local.set(qkey(), local.get(qkey(), []).filter(e => !sent.includes(e.t + e.id + e.at)));
  } finally { flushing = false; offUI(); }
}
async function saveNote(id, p) {
  const n = Object.assign({ fav: false, body: '' }, notes[id], p);
  if (!n.fav && !n.body) delete notes[id]; else notes[id] = n; local.set(nkey(), notes);
  if (DEMO || !user) return;
  await sendOrQueue({ t: 'n', id, fav: !!n.fav, body: n.body || '', at: new Date().toISOString() });
}
function offUI() {
  let p = $('offp'); const pend = user && !DEMO ? local.get(qkey(), []).length + local.get(rqkey(), []).length : 0;
  if (navigator.onLine && !pend) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('span'); p.id = 'offp'; p.className = 'offp'; p.setAttribute('role', 'status');
    const b = document.querySelector('.top .brand'); if (b) b.after(p); else document.body.appendChild(p); }
  p.textContent = navigator.onLine ? 'Envoi en attente' : 'Hors connexion';
  p.title = navigator.onLine ? 'Ta progression part dès que le serveur répond.' : 'Tout reste enregistré sur ce téléphone et part dès que le réseau revient.';
}
window.addEventListener('offline', offUI);
window.addEventListener('online', async () => {
  if (!DEMO && !sb) { try { await ibOnce(); } catch (e) { } }
  const had = local.get(qkey(), []).length; await flushQueue(); syncRun(false); offUI(); if (had && user) toast('Connexion rétablie — progression synchronisée');
});

/* Outils sous chaque question : favori, note personnelle, signalement */
const MOTIFS = ['Réponse fausse', 'Réponse incomplète', 'Source manquante ou erronée', 'Faute de frappe', 'Question mal classée', 'Autre'];
const itemQ = id => { if (id.startsWith('d:')) { const [, cid, j] = id.split(':'), c = ALL_CASES.find(x => x.id === cid); return c && c.qs[+j] ? c.qs[+j].q : id; } if (QIDS.has(id)) { const q = ALL_QCM.find(x => x.id === id); return q ? q.q + (q.o.length ? ' — ' + q.o.map((o, i) => LET[i] + '. ' + o).join(' ; ') : '') : id; } const c = ALL_CARDS.find(x => x.id === id); return c ? c.q : id; };
const itw = id => { const n = notes[id] || {}; return `<div class="itw" data-item="${esc(id)}"><div class="itools"><button type="button" class="it-f${n.fav ? ' on' : ''}" aria-pressed="${!!n.fav}">${n.fav ? '♥ Favori' : '♡ Favori'}</button><button type="button" class="it-n${n.body ? ' on' : ''}">${n.body ? 'Ma note ✎' : 'Ma note'}</button><button type="button" class="it-r">Signaler</button></div><div class="it-p" hidden></div></div>`; };
function bindTools(root) {
  root.querySelectorAll('.itw').forEach(w => {
    const id = w.dataset.item, P = w.querySelector('.it-p'), F = w.querySelector('.it-f'), N = w.querySelector('.it-n');
    w.onclick = e => e.stopPropagation();
    const panel = (m, html) => { if (!P.hidden && P.dataset.m === m) { P.hidden = true; return false; } P.dataset.m = m; P.hidden = false; P.innerHTML = html; P.querySelector('.it-c').onclick = () => P.hidden = true; return true; };
    F.onclick = () => { const f = !(notes[id] && notes[id].fav); saveNote(id, { fav: f }); F.classList.toggle('on', f); F.textContent = f ? '♥ Favori' : '♡ Favori'; F.setAttribute('aria-pressed', f); toast(f ? 'Ajoutée à tes favoris' : 'Retirée de tes favoris'); };
    N.onclick = () => {
      const cur = (notes[id] || {}).body || '';
      if (!panel('n', `<label class="it-l">Ma note — privée, visible par toi seul</label><textarea class="it-in" maxlength="3000" placeholder="Un piège, une précision, un lien avec un autre cours…">${esc(cur)}</textarea><div class="it-a"><button type="button" class="btn pri it-s">Enregistrer</button>${cur ? '<button type="button" class="btn it-d">Effacer la note</button>' : ''}<button type="button" class="btn ghost it-c">Fermer</button></div>`)) return;
      const done = b => { saveNote(id, { body: b }); N.classList.toggle('on', !!b); N.textContent = b ? 'Ma note ✎' : 'Ma note'; P.hidden = true; toast(b ? 'Note enregistrée' : 'Note effacée'); };
      P.querySelector('.it-s').onclick = () => done(P.querySelector('.it-in').value.trim());
      const d = P.querySelector('.it-d'); if (d) d.onclick = () => done('');
      P.querySelector('.it-in').focus();
    };
    w.querySelector('.it-r').onclick = () => {
      if (!panel('r', `<label class="it-l" for="rm-${esc(id)}">Signaler une erreur sur cette question</label><select class="it-m" id="rm-${esc(id)}">${MOTIFS.map(m => `<option>${m}</option>`).join('')}</select><textarea class="it-in" maxlength="1500" aria-label="Précisions (facultatif)" placeholder="Précise si besoin : ce qui est faux, la bonne information, ta source… (facultatif)"></textarea><div class="it-a"><button type="button" class="btn pri it-s">Envoyer</button><button type="button" class="btn ghost it-c">Annuler</button></div>`)) return;
      const b = P.querySelector('.it-s');
      b.onclick = async () => {
        if (!DEMO && (!navigator.onLine || !sb)) {
          const R = local.get(rqkey(), []); R.push({ k: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), id, motif: P.querySelector('.it-m').value, body: P.querySelector('.it-in').value.trim() });
          local.set(rqkey(), R); offUI(); P.hidden = true; return toast('Hors connexion : ton signalement partira dès que le réseau revient', 3200);
        }
        b.disabled = true;
        try { await sendReport(id, P.querySelector('.it-m').value, P.querySelector('.it-in').value.trim()); P.hidden = true; toast('Merci, ton signalement a été envoyé', 3200); }
        catch (e) { b.disabled = false; toast('Envoi impossible, réessaie plus tard'); }
      };
    };
  });
}
async function sendReport(id, motif, body) {
  let ok = false;
  if (DEMO) { const R = local.get('qrocrine_reports', []); R.push({ id: Date.now(), item_id: id, motif, body, done: false, created_at: new Date().toISOString() }); local.set('qrocrine_reports', R); ok = true; }
  else { try { const { error } = await sb.from('reports').insert({ item_id: id, motif, body: body || null }); ok = !error; } catch (e) { } }
  if (REPORT_EMAIL_ENDPOINT) {
    try { const r = await fetch(REPORT_EMAIL_ENDPOINT, { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: 'QROCrine — signalement', _template: 'table', _captcha: 'false', item: id, motif, commentaire: body || '—', question: itemQ(id).slice(0, 800) }) }); ok = ok || r.ok; } catch (e) { }
  }
  if (!ok) throw new Error('report');
}

/* ───────── Réglages de lecture ───────── */
const readGet = () => Object.assign({ fs: 1, th: 'auto', ff: 'std' }, local.get('qrocrine_read', {}));
const FONTS = { atk: 'atkinson-hyperlegible', serif: 'literata' };
function readApply() {
  const r = readGet(), h = document.documentElement;
  h.style.setProperty('--fz', String(r.fs || 1));
  if (r.th === 'light' || r.th === 'dark' || r.th === 'sepia') h.dataset.theme = r.th; else delete h.dataset.theme;
  if (FONTS[r.ff]) h.dataset.font = r.ff; else delete h.dataset.font;
  const dark = r.th === 'dark' || (r.th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = r.th === 'sepia' ? '#f3e9d2' : r.th === 'auto' || !r.th ? ((m.getAttribute('media') || '').includes('dark') ? '#141019' : '#fff8ee') : dark ? '#141019' : '#fff8ee'; });
}
function readSet(p) { local.set('qrocrine_read', Object.assign(readGet(), p)); readApply(); }

/* ───────── Planning jusqu'à l'examen ───────── */
const planGet = () => Object.assign({ on: false, date: '', mods: ['endo', 'diab'], years: [1, 2] }, local.get(uk('qrocrine_plan'), {}));
function planSet(p) { local.set(uk('qrocrine_plan'), p); local.set(uk('qrocrine_plan_day'), null); }
let KO = {}; function buildKO() { KO = {}; CARDS.forEach(c => { if (!(c.k in KO)) KO[c.k] = c; }); } buildKO();
function planCompute() {
  const P = planGet(); if (!P.on || !P.date) return null;
  const days = Math.round((new Date(P.date + 'T00:00:00').getTime() - midnight()) / DAY);
  const ks = Object.keys(KO).filter(k => scoped() || (P.mods.includes(KO[k].m) && P.years.includes(KO[k].y))).sort((a, b) => ordK(KO[a]) - ordK(KO[b]));
  const rem = ks.map(k => { const cc = CARDS.filter(c => c.k === k), ok = cc.filter(c => progress[c.id] === 'ok').length; return { k, n: cc.length, left: cc.length - ok, pct: ok / cc.length }; }).filter(x => x.pct < .8);
  return { P, days, study: days - 7, ks, rem, left: rem.reduce((s, x) => s + x.left, 0) };
}
function planToday() {
  const p = planCompute(); if (!p) return null;
  if (p.days < 0) return { st: 'past' };
  if (!p.rem.length) return { st: 'done', days: p.days };
  if (p.study <= 0) return { st: 'final', days: p.days };
  const per = Math.ceil(p.left / p.study);
  let C = local.get(uk('qrocrine_plan_day'), null);
  if (!C || C.d !== today()) {
    const ks = []; let n = 0; for (const x of p.rem) { if (ks.length && n >= per) break; ks.push(x.k); n += x.left; }
    C = { d: today(), ks }; local.set(uk('qrocrine_plan_day'), C);
  }
  if (!C.ks.every(k => KO[k])) { local.set(uk('qrocrine_plan_day'), null); return planToday(); }
  const cc = CARDS.filter(c => C.ks.includes(c.k)), left = cc.filter(c => progress[c.id] !== 'ok').length;
  return { st: 'day', ks: C.ks, n: cc.length, left, per, days: p.days };
}
function planSugg(t) {
  if (t.st === 'past') return `<div class="sg"><div><b>Planning</b><div class="muted">La date d'examen est passée. Mets-la à jour dans ton profil.</div></div><a class="btn" href="#/profil">Modifier</a></div>`;
  if (t.st === 'done') return `<div class="sg"><div><b>Planning : programme couvert</b><div class="muted">J-${t.days}. Consolide avec des examens blancs et tes erreurs.</div></div><a class="btn" href="#/examen">Examen blanc</a></div>`;
  if (t.st === 'final') return `<div class="sg"><div><b>Planning : révision globale</b><div class="muted">J-${t.days}. Les derniers jours sont réservés aux examens blancs et à la reprise des erreurs.</div></div><a class="btn" href="#/examen">Examen blanc</a></div>`;
  const nm = t.ks.filter(k => KO[k]).map(k => KO[k].cn).join(', ');
  return `<div class="sg"><div><b>Aujourd'hui : ${esc(nm)}</b><div class="muted">${t.left ? `${t.n} cartes · ${t.left} restent à maîtriser` : 'Fait pour aujourd\'hui.'} · J-${t.days}</div></div><a class="btn pri" href="#/cartes" id="goPlan">${t.left ? 'Commencer' : 'Revoir'}</a></div>`;
}
function planSummary() {
  const p = planCompute(); if (!p) return '';
  if (p.days < 0) return 'La date d\'examen est passée.';
  const per = p.study > 0 ? Math.ceil(p.left / p.study) : 0;
  return `<b>J-${p.days}</b> · ${p.rem.length} cours sur ${p.ks.length} restent à travailler (moins de 80 % sus) · ${p.study > 0 ? `≈ <b>${per}</b> carte${per > 1 ? 's' : ''} par jour, ` : ''}7 derniers jours réservés à la révision globale.`;
}

/* ───────── Tableau de bord ───────── */
const SHORT = { endo: 'Endo', diab: 'Diabéto' };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
function readiness(m) { let w = 0, s = 0; CARDS.forEach(c => { if (c.m !== m) return; const x = 1; w += x; if (progress[c.id] === 'ok') s += x; }); return w ? s / w * 100 : 0; }
const rLab = p => p >= 85 ? 'Prêt' : p >= 70 ? 'Solide' : p >= 40 ? 'En progression' : 'À construire';
const gauge = p => `<svg class="gg" viewBox="0 0 120 66" aria-hidden="true"><path d="M10 60 A50 50 0 0 1 110 60" class="gg-b" pathLength="100"/><path d="M10 60 A50 50 0 0 1 110 60" class="gg-f" pathLength="100" stroke-dasharray="${Math.max(0.01, p).toFixed(1)} 100"/></svg>`;
let stSort = 'prog';
/* ───────── Badges : « Mon parcours » (règles et calculs dans passeport.js) ───────── */
const PK = () => uk('qrocrine_pass');
const isQ = id => QIDS.has(id);
let pAllC = null, pSeen = null, pnQ = [], pnT = null;
function pCourses(all) {
  const by = new Map(), add = (o, kind) => { let C = by.get(o.k); if (!C) by.set(o.k, C = { k: o.k, name: o.cn, m: o.m, y: o.y, ci: o.ci, org: organOf(o.m, o.cn), cards: [], qcms: [] }); C[kind].push(o.id); };
  (all ? ALL_CARDS : CARDS).forEach(c => add(c, 'cards')); (all ? ALL_QCM : QCMS).forEach(c => add(c, 'qcms'));
  return [...by.values()].filter(C => C.name).sort((a, b) => ordK(a) - ordK(b));
}
const pAll = () => pAllC || (pAllC = pCourses(true));
function pGet() {
  const raw = local.get(PK(), null), P = pFix(raw), D = local.get(uk('qrocrine_daily'), {}) || {};
  const days = Object.keys(D).filter(d => D[d] > 0).concat((local.get(uk('qrocrine_log'), []) || []).map(x => x && x.d));
  const cids = {}; ALL_CASES.forEach(c => { cids[c.id] = caseIds(c); });
  if (pBackfill(P, progress, days, cids) || !raw) local.set(PK(), P);
  return P;
}
/* évaluation sans notification : badges déjà mérités avant leur arrivée, ou venus d'un autre appareil */
function pQuiet() { if (!user) return null; const P = pGet(); if (pEval(P, isQ, pAll(), progress, Date.now()).length) local.set(PK(), P); pSeen = user.id; return P; }
/* une réponse validée (QROC, QCM, question de dossier, examen blanc) */
function pHit(id, ok) {
  if (!user) return;
  try {
    if (pSeen !== user.id) pQuiet();
    const P = pGet(); pRecord(P, id, ok, today());
    if (id.startsWith('d:')) { const cid = id.split(':')[1], c = ALL_CASES.find(x => x.id === cid); if (c && caseIds(c).every(k => progress[k] === 'ok' || progress[k] === 'ko')) P.cs[cid] = 1; }
    const fresh = pEval(P, isQ, pAll(), progress, Date.now());
    local.set(PK(), P); fresh.forEach(pNotify);
  } catch (e) { }
}
function pDef(id) {
  if (id.startsWith('c:')) { const C = pAll().find(x => 'c:' + x.k === id), o = ORGANS.find(x => x[0] === (C ? C.org : 'meta'));
    return { id, name: C ? C.name : 'Cours', tier: 'Cours terminé', t: 'o', ic: C ? C.org : 'meta', gc: o[2] }; }
  const B = BADGES.find(x => x.id === id) || BADGES[0];
  return { id, name: B.name || B.fam, tier: TIER[B.t], t: B.t, ic: B.ic };
}
const GLY = {
  pers: '<path d="M3 19.5h6v-5h6v-5h6"/><path d="M3 19.5h18"/>',
  reg: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8 14.5h.01M12 14.5h.01M16 14.5h.01"/>',
  ret: '<path d="M9 5.5L4 10.5l5 5"/><path d="M4 10.5h10a5 5 0 0 1 0 10h-3"/>',
  mai: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  rev: '<path d="M4 17l5-5 3.5 3.5L19 9"/><path d="M14 9h5v5"/>',
  dos: '<rect x="6" y="5" width="12" height="16" rx="1.5"/><path d="M9.5 3.5h5v3h-5zM9 12h6M9 16h4"/>',
  hypo: '<path d="M12 3v6"/><circle cx="12" cy="14" r="4.5"/><path d="M7.5 8.5c2.5-1.5 6.5-1.5 9 0"/>',
  thyr: '<ellipse cx="8.5" cy="12" rx="3.5" ry="6.5"/><ellipse cx="15.5" cy="12" rx="3.5" ry="6.5"/>',
  para: '<circle cx="7" cy="7" r="2.3"/><circle cx="17" cy="7" r="2.3"/><circle cx="7" cy="17" r="2.3"/><circle cx="17" cy="17" r="2.3"/>',
  surr: '<path d="M12 21c-4 0-6-3-6-6.5S8.5 8.5 12 8.5s6 2.5 6 6-2 6.5-6 6.5z"/><path d="M7.5 9L12 4l4.5 5"/>',
  panc: '<path d="M3.5 14.5c2-3 6-4.5 10-4 3 .3 5.5-1 7-2.5.5 2-.5 5-3.5 6.5-4 2-9 2-13.5 0z"/>',
  gona: '<ellipse cx="6.5" cy="13" rx="3.5" ry="2.5"/><ellipse cx="17.5" cy="13" rx="3.5" ry="2.5"/><path d="M10 13c1-4 3-4 4 0"/>',
  meta: '<path d="M3 9c5-3 13-4 18-2-.5 6-5 11-10.5 11C7 18 4 13.5 3 9z"/>',
};
const TC = { b: ['#b27c4f', '#8a5a33'], a: ['#97a3af', '#66727e'], o: ['#c9a24a', '#94721f'] };
function medal(b, on, sz) {
  const c = TC[b.t] || TC.b, g = on ? (b.gc || c[1]) : 'currentColor';
  return `<svg class="md${on ? ' on' : ''}" width="${sz}" height="${sz}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="21.5" fill="${on ? c[0] : 'none'}" fill-opacity="${on ? '.14' : '0'}" stroke="${on ? c[0] : 'currentColor'}" stroke-width="2.4"${on ? '' : ' stroke-dasharray="3 3.2"'}/>
   <circle cx="24" cy="24" r="17" fill="none" stroke="${on ? c[0] : 'currentColor'}" stroke-opacity=".45" stroke-width="1"/><g transform="translate(12 12)" fill="none" stroke="${g}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${GLY[b.ic] || ''}</g></svg>`;
}
function pNotify(id) { pnQ.push(id); if (pnQ.length > 4) pnQ.splice(0, pnQ.length - 4); if (!pnT) pnNext(); }
function pnNext() {
  let el = $('bdgN'); const id = pnQ.shift();
  if (!id) { pnT = null; if (el) el.classList.remove('on'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'bdgN'; el.className = 'bdgN'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  const b = pDef(id);
  el.innerHTML = `${medal(b, true, 34)}<a class="bdgN-t" href="#/passeport"><b>Badge obtenu</b><span>${esc(b.name)} · ${esc(b.tier)}</span></a><button type="button" class="bdgN-x" aria-label="Fermer">✕</button>`;
  el.querySelector('.bdgN-x').onclick = () => { clearTimeout(pnT); pnT = null; pnQ = []; el.classList.remove('on'); };
  el.classList.add('on'); clearTimeout(pnT); pnT = setTimeout(pnNext, 2000);
}
const fdate = t => { try { return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
function bodyMap(op, sel) {
  const g = (o, inner, lab) => { const O = ORGANS.find(x => x[0] === o); return `<g class="gl${sel === o ? ' sel' : ''}" data-o="${o}" role="button" tabindex="0" aria-label="${esc(O[1])} : ${lab}" style="--oc:${O[2]}" fill="${O[2]}" fill-opacity="${op[o].toFixed(2)}" stroke="${O[2]}">${inner}</g>`; };
  const L = o => op['l_' + o];
  return `<svg class="pm-b" viewBox="0 0 200 290" role="group" aria-label="Carte des glandes">
   <g class="bd" fill="none" stroke="currentColor" stroke-width="1.2"><ellipse cx="100" cy="38" rx="23" ry="27"/>
    <path d="M89 63v13c-16 2-31 8-38 18-5 8-5 30-1 62 3 26 7 52 10 78l3 26h74l3-26c3-26 7-52 10-78 4-32 4-54-1-62-7-10-22-16-38-18V63"/>
    <ellipse cx="80" cy="200" rx="8" ry="13"/><ellipse cx="120" cy="200" rx="8" ry="13"/></g>
   ${g('hypo', '<path d="M100 32v9" fill="none"/><circle cx="100" cy="46" r="5"/><circle cx="100" cy="44" r="14" fill="transparent" stroke="none"/>', L('hypo'))}
   ${g('thyr', '<ellipse cx="94.5" cy="91" rx="5" ry="9"/><ellipse cx="105.5" cy="91" rx="5" ry="9"/><rect x="85" y="78" width="30" height="26" fill="transparent" stroke="none"/>', L('thyr'))}
   ${g('para', '<circle cx="86.5" cy="84" r="2.6"/><circle cx="113.5" cy="84" r="2.6"/><circle cx="86.5" cy="98" r="2.6"/><circle cx="113.5" cy="98" r="2.6"/>', L('para'))}
   ${g('meta', '<path d="M54 132c14-6 36-8 50-4-1 13-12 24-28 25-10 0-17-9-22-21z"/>', L('meta'))}
   ${g('panc', '<path d="M96 168c6-5 16-7 26-6 6 .5 11-1 14-3 1 4-1 8-6 10-9 3-23 3-34-1z"/>', L('panc'))}
   ${g('surr', '<path d="M72 189l8-9 8 9z"/><path d="M112 189l8-9 8 9z"/>', L('surr'))}
   ${g('gona', '<ellipse cx="86" cy="252" rx="7" ry="4.5"/><ellipse cx="114" cy="252" rx="7" ry="4.5"/><rect x="74" y="242" width="52" height="20" fill="transparent" stroke="none"/>', L('gona'))}
  </svg>`;
}
function pRevise(C) {
  if (C.cards.length) { local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: C.m, year: String(C.y), cours: [C.k], star: 'all', status: 'all', pos: 0, retry: null, rlab: null, ser: null })); return go('cartes'); }
  local.set('qrocrine_qcm_state', Object.assign(local.get('qrocrine_qcm_state', {}), { spe: C.m, year: String(C.y), cours: [C.k], star: 'all', status: 'all', kind: 'all', pos: 0, retry: null, rlab: null, ser: null })); go('qcm');
}
let pSel = null;
function vPass() {
  const P = pQuiet() || pNew(), S = pStats(P, isQ);
  const shown = pCourses(false), sk = new Set(shown.map(C => C.k));
  pAll().forEach(C => { if (!sk.has(C.k) && P.b['c:' + C.k]) shown.push(C); });
  const cst = new Map(shown.map(C => [C.k, courseState(C, progress)]));
  const per = {}; ORGANS.forEach(([o]) => { const cs = shown.filter(C => C.org === o); per[o] = { cs, done: cs.filter(C => P.b['c:' + C.k]).length, pc: cs.length ? cs.reduce((s, C) => s + (P.b['c:' + C.k] ? 1 : cst.get(C.k).pc), 0) / cs.length : 0 }; });
  const orgs = ORGANS.filter(([o]) => per[o].cs.length);
  if (!pSel || !per[pSel] || !per[pSel].cs.length) pSel = (orgs.slice().sort((a, b) => per[b[0]].pc - per[a[0]].pc)[0] || ORGANS[0])[0];
  const op = {}; ORGANS.forEach(([o]) => { op[o] = per[o].cs.length ? .1 + .85 * per[o].pc : .05; op['l_' + o] = `${per[o].done} cours terminé${per[o].done > 1 ? 's' : ''} sur ${per[o].cs.length}`; });
  const nb = BADGES.filter(B => P.b[B.id]).length, nc = shown.filter(C => P.b['c:' + C.k]).length;
  const fams = [...new Set(BADGES.map(B => B.fam))];
  const item = B => { const on = !!P.b[B.id], st = bState(B, S), d = pDef(B.id);
    return `<div class="bdg${on ? ' on' : ''}">${medal(d, on, 46)}<div class="bdg-t"><b>${esc(d.name)}</b> <span class="bdg-r t-${B.t}">${d.tier}</span><div class="muted sm">${esc(B.txt)}</div>
     ${on ? `<div class="sm bdg-d">Obtenu le ${fdate(P.b[B.id].at)}</div>` : `<div class="pbar" aria-hidden="true"><i style="width:${Math.round(100 * st.cur / st.max)}%"></i></div><div class="muted sm">${esc(st.lab)}</div>`}</div></div>`; };
  app.innerHTML = `<a href="#/profil" class="back">← Profil</a><h2>Mon parcours</h2>
   <p class="muted" style="margin-top:-4px">${nb} badge${nb > 1 ? 's' : ''} sur ${BADGES.length} · ${nc} cours terminé${nc > 1 ? 's' : ''} sur ${shown.length}</p>
   <div class="card tile pmap"><div class="pm-w">${bodyMap(op, pSel)}<div class="pm-c" role="group" aria-label="Organes">${orgs.map(([o, n, c]) => `<button type="button" class="pm-o${o === pSel ? ' on' : ''}" data-o="${o}" style="--oc:${c}" aria-pressed="${o === pSel}"><i></i>${esc(n)}<span>${per[o].done}/${per[o].cs.length}</span></button>`).join('')}</div></div>
    <div id="pmD"></div><p class="muted sm" style="margin:10px 0 0">Chaque glande se colore à mesure que tu avances dans ses cours. Un cours est terminé quand toutes ses QROC sont vues et au moins 70 % de ses QCM réussis.</p></div>
   <div class="sect">Badges</div>${fams.map(f => `<div class="card tile bfam"><div class="bfam-h">${esc(f)}</div><div class="bgrid">${BADGES.filter(B => B.fam === f).map(item).join('')}</div></div>`).join('')}
   <p class="muted sm" style="margin-top:14px">Tes badges sont gardés sur cet appareil${DEMO ? '' : ' et avec ton compte'}. Un badge obtenu ne se perd jamais, même si tu remets ta progression à zéro. Chaque question n'est comptée qu'une fois ; la maîtrise se calcule sur ton premier essai.</p>`;
  const detail = () => { const O = ORGANS.find(x => x[0] === pSel), cs = per[pSel].cs;
    $('pmD').innerHTML = `<div class="pm-h" style="--oc:${O[2]}">${esc(O[1])} · ${per[pSel].done} cours terminé${per[pSel].done > 1 ? 's' : ''} sur ${cs.length}</div><div class="pm-l">${cs.map(C => { const on = !!P.b['c:' + C.k], s = cst.get(C.k);
      return `<div class="pmc${on ? ' on' : ''}">${medal(pDef('c:' + C.k), on, 34)}<div class="pmc-t"><b>${esc(C.name)}</b><div class="muted sm">${MODS[C.m][0]} · ${YR(C.y)}${on ? ` · terminé le ${fdate(P.b['c:' + C.k].at)}` : ''}</div>${on ? '' : `<div class="pbar" aria-hidden="true"><i style="width:${Math.round(100 * s.pc)}%;background:${O[2]}"></i></div><div class="muted sm">${esc(s.lab)}</div>`}</div><button type="button" class="btn pmc-g" data-k="${esc(C.k)}">Réviser</button></div>`; }).join('')}</div>`;
    $('pmD').querySelectorAll('.pmc-g').forEach(b => b.onclick = () => pRevise(shown.find(C => C.k === b.dataset.k))); };
  const pick = o => { if (!per[o] || !per[o].cs.length) return; pSel = o;
    app.querySelectorAll('.gl').forEach(x => x.classList.toggle('sel', x.dataset.o === o));
    app.querySelectorAll('.pm-o').forEach(x => { x.classList.toggle('on', x.dataset.o === o); x.setAttribute('aria-pressed', x.dataset.o === o); }); detail(); };
  app.querySelectorAll('.gl').forEach(x => { x.onclick = () => pick(x.dataset.o); x.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(x.dataset.o); } }; });
  app.querySelectorAll('.pm-o').forEach(x => x.onclick = () => pick(x.dataset.o));
  detail();
  if (!RM()) { const gs = [...app.querySelectorAll('.gl')]; gs.forEach(x => { x.dataset.f = x.getAttribute('fill-opacity'); x.setAttribute('fill-opacity', '.05'); });
    requestAnimationFrame(() => requestAnimationFrame(() => gs.forEach(x => x.setAttribute('fill-opacity', x.dataset.f)))); }
}
function vStats() {
  const L = local.get(uk('qrocrine_log'), []), H = local.get(uk('qrocrine_exams'), []);
  const ready = Object.keys(MODS).filter(m => CARDS.some(c => c.m === m)).map(m => { const p = readiness(m); return `<div class="card tile rdy" style="--c:${MODS[m][1]}"><h3 style="color:var(--c)">${MODS[m][0]}</h3><div class="ggw">${gauge(p)}<div class="gg-t"><b>${Math.round(p)} %</b><span>${rLab(p)}</span></div></div></div>`; }).join('');
  // évolution 30 jours
  const days = []; for (let i = 29; i >= 0; i--) days.push(dstr(new Date(midnight() - i * DAY)));
  const by = {}; L.forEach(e => { const o = by[e.d] || (by[e.d] = { n: 0, ok: 0 }); o.n++; if (e.ok) o.ok++; });
  const mx = Math.max(5, ...days.map(d => (by[d] || {}).n || 0)), W = 300, Hh = 90, bw = W / 30;
  const bars = days.map((d, i) => { const o = by[d] || { n: 0, ok: 0 }, h = o.n / mx * (Hh - 10); return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(Hh - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" class="ev-b"><title>${d.split('-').reverse().slice(0, 2).join('/')} : ${o.n} question${o.n > 1 ? 's' : ''}${o.n ? `, ${pct(o.ok, o.n)} % de réussite` : ''}</title></rect>`; }).join('');
  const pts = days.map((d, i) => { const o = by[d]; return o && o.n ? `${(i * bw + bw / 2).toFixed(1)},${(Hh - o.ok / o.n * (Hh - 10)).toFixed(1)}` : null; }).filter(Boolean);
  const last7 = days.slice(-7).reduce((s, d) => { const o = by[d]; if (o) { s.n += o.n; s.ok += o.ok; } return s; }, { n: 0, ok: 0 });
  const prev7 = days.slice(-14, -7).reduce((s, d) => { const o = by[d]; if (o) { s.n += o.n; s.ok += o.ok; } return s; }, { n: 0, ok: 0 });
  const evo = `<div class="card tile"><h3>Les 30 derniers jours</h3>
   <svg class="ev" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="Questions par jour et taux de réussite">${bars}${pts.length > 1 ? `<polyline points="${pts.join(' ')}" class="ev-l"/>` : ''}</svg>
   <div class="legend"><span><i class="dot" style="background:var(--caramel)"></i>questions par jour</span><span><i class="dot" style="background:var(--ok)"></i>taux de réussite</span></div>
   <div class="legend"><span>7 derniers jours : <b>${last7.n}</b> question${last7.n > 1 ? 's' : ''}${last7.n ? `, <b>${pct(last7.ok, last7.n)} %</b> de réussite` : ''}</span>${prev7.n ? `<span>semaine précédente : <b>${prev7.n}</b>, ${pct(prev7.ok, prev7.n)} %</span>` : ''}</div>
   ${L.length ? '' : '<p class="muted" style="margin:0">Le suivi commence avec tes prochaines réponses.</p>'}</div>`;
  // par cours
  const row = (lab, ids, href) => { const c = counts(ids), seen = c.ok + c.ko; return `<div class="sr"${href ? ` data-k="${href}"` : ''}><span class="sr-l">${esc(lab)}</span>${barHTML(c)}<span class="sr-n">${seen ? pct(c.ok, seen) + ' %' : '—'}<small>${c.ok}/${c.ko}/${c.n - seen}</small></span></div>`; };
  const mods = Object.keys(MODS).filter(m => CARDS.some(c => c.m === m)).map(m => {
    const yrs = [1, 2].map(y => { const cy = CARDS.filter(c => c.m === m && c.y === y); if (!cy.length) return ''; const c = counts(cy.map(x => x.id)), seen = c.ok + c.ko;
      return `<div class="legend"><span>${YR(y)} : <b>${seen ? pct(c.ok, seen) : 0} %</b> de réussite</span><span>couverture <b>${pct(seen, c.n)} %</b></span></div>`; }).join('');
    let ks = Object.keys(KO).filter(k => KO[k].m === m);
    const rate = k => { const c = counts(CARDS.filter(x => x.k === k).map(x => x.id)), s = c.ok + c.ko; return s ? c.ok / s : 2; };
    ks.sort(stSort === 'weak' ? (a, b) => rate(a) - rate(b) || ordK(KO[a]) - ordK(KO[b]) : (a, b) => ordK(KO[a]) - ordK(KO[b]));
    return `<div class="card tile modc" style="--c:${MODS[m][1]}"><div class="mhead"><h3>${MODS[m][0]}</h3></div>${yrs}<div class="srs">${ks.map(k => row(KO[k].cn, CARDS.filter(c => c.k === k).map(c => c.id), k)).join('')}</div></div>`;
  }).join('');
  const ths = []; CASES.forEach(c => { const k = thKey(c); if (!ths.includes(k)) ths.push(k); });
  const mks = [...new Set(QCMS.map(c => c.k))].sort((a, b) => ordK(QCMS.find(c => c.k === a)) - ordK(QCMS.find(c => c.k === b)));
  const qcmT = QCMS.length ? `<div class="card tile"><h3>QCM par cours</h3>${(() => { const c = counts(QCMS.map(x => x.id)), seen = c.ok + c.ko; return `<div class="legend"><span>Réussite : <b>${seen ? pct(c.ok, seen) : 0} %</b></span><span>couverture <b>${pct(seen, c.n)} %</b></span></div>`; })()}<div class="srs">${mks.map(k => { const o = QCMS.find(c => c.k === k); return row(SHORT[o.m] + ' · ' + o.cn, QCMS.filter(c => c.k === k).map(c => c.id), 'm|' + k); }).join('')}</div></div>` : '';
  const dos = `<div class="card tile"><h3>Dossiers cliniques par thème</h3><div class="srs">${ths.map(k => row(SHORT[k.split('|')[0]] + ' · ' + k.split('|')[1], CASES.filter(c => thKey(c) === k).flatMap(caseIds))).join('')}</div></div>`;
  const hx = H.slice(-12), hp = hx.length > 1 ? hx.map((e, i) => `${(10 + i * (280 / (hx.length - 1))).toFixed(1)},${(80 - e.note / 20 * 70).toFixed(1)}`).join(' ') : '';
  const exs = `<div class="card tile"><h3>Examens blancs</h3>${H.length ? `${hp ? `<svg class="ev" viewBox="0 0 300 90" role="img" aria-label="Évolution des notes"><line x1="0" x2="300" y1="45" y2="45" class="ev-m"/><polyline points="${hp}" class="ev-l"/>${hx.map((e, i) => `<circle cx="${(10 + i * (280 / (hx.length - 1))).toFixed(1)}" cy="${(80 - e.note / 20 * 70).toFixed(1)}" r="3" class="ev-p"><title>${e.note.toFixed(1).replace('.', ',')} / 20</title></circle>`).join('')}</svg>` : ''}
    <div class="exh">${H.slice().reverse().slice(0, 10).map(e => `<div class="exh-r"><span>${fmtDate(e.at)} · ${esc(e.lab)}</span><b>${e.note.toFixed(1).replace('.', ',')} / 20</b></div>`).join('')}</div>`
    : '<p class="muted" style="margin:0">Aucun examen blanc pour l\'instant.</p>'}<div class="cta" style="justify-content:flex-start"><a class="btn" href="#/examen">${H.length ? 'Nouvel examen blanc' : 'Faire un examen blanc'}</a></div></div>`;
  app.innerHTML = `<a class="back" href="#/accueil">← Accueil</a><h2>Tableau de bord</h2>${scoped() ? `<div class="muted" style="margin:-6px 0 6px">${parcBadge()}</div>` : ''}
   <div class="sect" style="margin-top:6px">Prêt pour l'examen ?</div><div class="grid2">${ready}</div>
   <div class="sect">Régularité</div><div class="grid2">${evo}${exs}</div>
   <div class="sect">Réussite par cours</div><div class="ctrl"><select id="stS" aria-label="Ordre" style="max-width:300px"><option value="prog">Ordre du programme</option><option value="weak">Les plus fragiles d'abord</option></select></div>
   <p class="muted" style="font-size:calc(14px*var(--fz,1));margin:0 0 10px">Pourcentage de réussite sur les cartes déjà jugées · chiffres : sues / à revoir / jamais vues. Touche un cours pour le travailler.</p>
   <div class="grid2">${mods}</div><div style="margin-top:14px">${qcmT}</div><div style="margin-top:14px">${dos}</div>`;
  $('stS').value = stSort; $('stS').onchange = e => { stSort = e.target.value; vStats(); };
  app.querySelectorAll('.sr[data-k]').forEach(r => r.onclick = () => { if (r.dataset.k.startsWith('m|')) { const k = r.dataset.k.slice(2), o = QCMS.find(c => c.k === k); local.set('qrocrine_qcm_state', Object.assign(local.get('qrocrine_qcm_state', {}), { spe: o.m, year: String(o.y), cours: [k], star: 'all', status: 'all', kind: 'all', pos: 0, retry: null })); return go('qcm'); } const o = KO[r.dataset.k]; local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: o.m, year: String(o.y), cours: [o.k], star: 'all', status: 'all', pos: 0, retry: null })); go('cartes'); });
}

/* ───────── Examen blanc ───────── */
const PRESETS = {
  dt: { lab: 'DEMS — épreuve théorique', sub: '100 QROC · 4 h', type: 'q', nq: 100, nd: 0, dur: 240, year: 'all' },
  dp: { lab: 'DEMS — épreuve pratique', sub: '4 cas cliniques · 4 h', type: 'd', nq: 0, nd: 4, dur: 240, year: 'all' },
  a1: { lab: 'Examen de 1re année', sub: '40 QROC · 2 h', type: 'q', nq: 40, nd: 0, dur: 120, year: '1' },
  cu: { lab: 'Examen personnalisé', sub: 'Tes cours, ta durée' } };
let es = null, exTimer = null;
const exKey = () => uk('qrocrine_exam');
const propDur = (nq, nd, nm) => Math.max(15, Math.ceil((nq * 2.4 + nd * 60 + (nm || 0) * 1.5) / 15) * 15);
const hm = m => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const exPoolC = s => s.type === 'd' ? [] : CARDS.filter(c => (s.spe === 'all' || c.m === s.spe) && (s.year === 'all' || c.y === +s.year) && (!s.cours.length || s.cours.includes(c.k)));
const exPoolD = s => s.type === 'q' ? [] : CASES.filter(c => (s.spe === 'all' || c.m === s.spe) && (!s.th.length || s.th.includes(thKey(c))));
const exPoolM = s => QCMS.filter(c => c.o.length && (s.spe === 'all' || c.m === s.spe) && (s.year === 'all' || c.y === +s.year) && (!s.cours.length || s.cours.includes(c.k)));
const exColl = it => it.t === 'c' ? CARDS : it.t === 'm' ? QCMS : CASES;
const ansd = (E, k) => Array.isArray(E.ans[k]) ? E.ans[k].length > 0 : !!(E.ans[k] || '').trim();
const caseOff = E => E.nq + (E.nm || 0);
function pickCards(pool, n, auto) {
  n = Math.min(n, pool.length); if (!auto) return shuf(pool).slice(0, n);
  const by = {}; pool.forEach(c => (by[c.k] = by[c.k] || []).push(c));
  const q = Object.keys(by).map(k => { const x = n * by[k].length / pool.length; return { k, x, f: Math.floor(x) }; });
  let r = n - q.reduce((s, o) => s + o.f, 0); q.slice().sort((a, b) => (b.x - b.f) - (a.x - a.f)).forEach(o => { if (r > 0) { o.f++; r--; } });
  const out = [];
  q.forEach(o => { out.push(...shuf(by[o.k]).slice(0, o.f)); });
  return shuf(out);
}
function pickCases(pool, n, auto) {
  n = Math.min(n, pool.length); if (!auto) return shuf(pool).slice(0, n);
  const by = {}; pool.forEach(c => (by[thKey(c)] = by[thKey(c)] || []).push(c)); Object.keys(by).forEach(k => by[k] = shuf(by[k]));
  const out = [], ks = shuf(Object.keys(by)); while (out.length < n) ks.forEach(k => { if (out.length < n && by[k].length) out.push(by[k].shift()); });
  return out;
}
const exItemKeys = it => it.t === 'c' || it.t === 'm' ? [it.id] : caseIds(CASES.find(c => c.id === it.id) || { qs: [] });
const exAllKeys = E => E.items.flatMap(exItemKeys);
const pLab = k => k === 'a1' && scoped() ? PARC_LONG[PARC] : PRESETS[k].lab;
function vExam() {
  clearInterval(exTimer);
  let E = local.get(exKey(), null);
  if (E && E.items && E.items.some(it => !exColl(it).some(x => x.id === it.id))) { local.set(exKey(), null); E = null; toast('Ton examen blanc en cours ne correspond plus à ton parcours : il a été réinitialisé.', 4200); }
  if (E && E.phase === 'run') return exRun(E);
  if (E && E.phase === 'corr') return exCorr(E);
  if (E && E.phase === 'done') return exDone(E);
  exSetup();
}
function multiPanel(P, title, help, groups, sel, onOk) {
  P.innerHTML = `<div class="cp-top"><b>${title}</b><span class="muted">${help}</span>
    <div class="cp-act"><button type="button" class="btn" data-a="all">Tout cocher</button><button type="button" class="btn" data-a="none">Tout décocher</button><button type="button" class="btn pri" data-a="ok">Valider</button></div></div>`
    + groups.map((G, gi) => `<div class="cp-g"><label class="cp-gh"><input type="checkbox" data-g="${gi}"> ${esc(G.g)}</label>
      ${G.items.map(o => `<label class="cp-i"><input type="checkbox" data-k="${esc(o.k)}"${sel.includes(o.k) ? ' checked' : ''}> <span>${esc(o.l)}</span><span class="n">${o.n}</span></label>`).join('')}</div>`).join('');
  const boxes = () => [...P.querySelectorAll('input[data-k]')];
  const syncG = () => P.querySelectorAll('input[data-g]').forEach(g => { const ks = groups[+g.dataset.g].items.map(o => o.k), b = boxes().filter(x => ks.includes(x.dataset.k)); g.checked = b.every(x => x.checked); g.indeterminate = !g.checked && b.some(x => x.checked); });
  P.querySelectorAll('input[data-g]').forEach(g => g.onchange = () => { const ks = groups[+g.dataset.g].items.map(o => o.k); boxes().forEach(x => { if (ks.includes(x.dataset.k)) x.checked = g.checked; }); });
  boxes().forEach(x => x.onchange = syncG); syncG();
  P.querySelector('[data-a=all]').onclick = () => { boxes().forEach(x => x.checked = true); syncG(); };
  P.querySelector('[data-a=none]').onclick = () => { boxes().forEach(x => x.checked = false); syncG(); };
  P.querySelector('[data-a=ok]').onclick = () => { const c = boxes().filter(x => x.checked).map(x => x.dataset.k); P.hidden = true; onOk(c.length === boxes().length ? [] : c); };
}
function exSetup() {
  es = Object.assign({ preset: 'cu', spe: 'all', year: 'all', cours: [], th: [], type: 'm', nq: 20, nd: 1, nm: 0, auto: true, dur: 0, durMan: false }, local.get(uk('qrocrine_exam_setup'), {}));
  if (!Array.isArray(es.cours)) es.cours = []; if (!Array.isArray(es.th)) es.th = [];
  if (scoped()) { es.spe = 'all'; es.year = 'all'; if (!['a1', 'cu'].includes(es.preset)) es.preset = 'cu'; }
  const H = local.get(uk('qrocrine_exams'), []);
  const save = () => local.set(uk('qrocrine_exam_setup'), es);
  const draw = () => {
    const pc = exPoolC(es), pd = exPoolD(es), wq = es.type !== 'd', wd = es.type !== 'q';
    const nq = wq ? Math.min(es.nq, pc.length) : 0, nd = wd ? Math.min(es.nd, pd.length) : 0;
    const pm = exPoolM(es), wm = es.preset === 'cu' && pm.length > 0, nm = wm ? Math.min(es.nm || 0, pm.length) : 0;
    if (!es.durMan) es.dur = propDur(nq, nd, nm);
    const ksAll = Object.keys(KO).filter(k => (es.spe === 'all' || KO[k].m === es.spe) && (es.year === 'all' || KO[k].y === +es.year));
    es.cours = es.cours.filter(k => ksAll.includes(k));
    const thAll = []; CASES.forEach(c => { if ((es.spe === 'all' || c.m === es.spe) && !thAll.includes(thKey(c))) thAll.push(thKey(c)); }); es.th = es.th.filter(k => thAll.includes(k));
    $('exBody').innerHTML = `<div class="card tile">
     ${scoped() ? `<div class="muted" style="font-size:calc(14.5px*var(--fz,1))">Programme : <b style="color:var(--ink)">${esc(PARC_LAB[PARC])}</b></div>` : ''}<label style="margin:0"${scoped() ? ' hidden' : ''}>Modules</label><div class="chips"${scoped() ? ' hidden' : ''}>${[['all', 'Endocrino + Diabéto'], ['endo', 'Endocrinologie'], ['diab', 'Diabétologie']].map(([k, l]) => `<button type="button" class="chip${es.spe === k ? ' on' : ''}" data-spe="${k}">${l}</button>`).join('')}</div>
     <label style="margin:0">Type d'épreuve</label><div class="chips">${[['q', 'QROC seules'], ['d', 'Cas cliniques seuls'], ['m', 'QROC + cas cliniques']].map(([k, l]) => `<button type="button" class="chip${es.type === k ? ' on' : ''}" data-ty="${k}">${l}</button>`).join('')}</div>
     ${wq ? `<div class="exrow"><div><label>Nombre de QROC</label><input type="number" id="exNq" min="0" max="${pc.length}" value="${nq}" inputmode="numeric"><div class="muted sm">${pc.length} disponibles</div></div>
       <div${scoped() ? ' hidden' : ''}><label>Année</label><select id="exY"><option value="all">Toutes les années</option><option value="1">1re année</option><option value="2">2e année</option></select></div></div>
       <label>Cours</label><button type="button" class="sel" id="exCo">${es.cours.length === 0 ? 'Tous les cours' : es.cours.length === 1 ? esc(KO[es.cours[0]].cn) : es.cours.length + ' cours sélectionnés'}</button><div class="card cpanel" id="exCP" hidden></div>` : ''}
     ${wd ? `<div class="exrow"><div><label>Nombre de cas cliniques</label><input type="number" id="exNd" min="0" max="${pd.length}" value="${nd}" inputmode="numeric"><div class="muted sm">${pd.length} disponibles</div></div></div>
       <label>Thèmes des cas cliniques</label><button type="button" class="sel" id="exTh">${es.th.length === 0 ? 'Tous les thèmes' : es.th.length === 1 ? esc(es.th[0].split('|')[1]) : es.th.length + ' thèmes sélectionnés'}</button><div class="card cpanel" id="exTP" hidden></div>` : ''}
     ${wm ? `<div class="exrow"><div><label>Nombre de QCM</label><input type="number" id="exNm" min="0" max="${pm.length}" value="${nm}" inputmode="numeric"><div class="muted sm">${pm.length} disponibles · corrigés automatiquement (réponse exacte)</div></div></div>` : ''}
     <label class="sw"><input type="checkbox" id="exAuto"${es.auto ? ' checked' : ''}> <span><b>Laisser le site composer l'examen</b><br><span class="muted">Questions réparties selon la taille de chaque cours, et cas cliniques répartis entre les thèmes. Sinon, tirage entièrement au hasard dans ta sélection.</span></span></label></div>
     <div class="sect">Durée</div><div class="card tile">
      <div class="muted" style="font-size:calc(15px*var(--fz,1))">Durée proposée : <b style="color:var(--ink)">${hm(propDur(nq, nd, nm))}</b> (environ 2,4 min par QROC, 1 min 30 par QCM et 1 h par cas clinique). Tu peux l'ajuster.</div>
      <div class="durc"><button type="button" class="btn" id="exM">− 15 min</button><div class="durv"><input type="number" id="exDur" min="5" max="600" step="5" value="${es.dur}" inputmode="numeric"> <span>min</span><div class="muted sm">${hm(es.dur)}</div></div><button type="button" class="btn" id="exP">+ 15 min</button></div>
      ${es.durMan && es.dur !== propDur(nq, nd, nm) ? '<button type="button" class="btn ghost" id="exR" style="align-self:flex-start">Revenir à la durée proposée</button>' : ''}</div>
     <div class="cta" style="margin-top:16px"><button class="btn pri big" id="exGo"${nq + nd + nm ? '' : ' disabled'}>Commencer l'examen · ${[nq ? nq + ' QROC' : '', nm ? nm + ' QCM' : '', nd ? nd + ' cas clinique' + (nd > 1 ? 's' : '') : ''].filter(Boolean).join(' + ') || 'aucune question'}</button></div>`;
    app.querySelectorAll('.pres button').forEach(b => b.classList.toggle('on', b.dataset.p === es.preset));
    const custom = () => { es.preset = 'cu'; };
    $('exBody').querySelectorAll('[data-spe]').forEach(b => b.onclick = () => { es.spe = b.dataset.spe; custom(); save(); draw(); });
    $('exBody').querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { es.type = b.dataset.ty; if (es.type !== 'd' && !es.nq) es.nq = 20; if (es.type !== 'q' && !es.nd) es.nd = 1; es.durMan = false; custom(); save(); draw(); });
    if (wq) {
      $('exNq').onchange = e => { es.nq = Math.max(0, Math.min(pc.length, +e.target.value || 0)); es.durMan = false; custom(); save(); draw(); };
      $('exY').value = es.year; $('exY').onchange = e => { es.year = e.target.value; custom(); save(); draw(); };
      $('exCo').onclick = () => { const P = $('exCP'); P.hidden = !P.hidden; if (P.hidden) return;
        const groups = []; ksAll.sort((a, b) => ordK(KO[a]) - ordK(KO[b])).forEach(k => { const g = MODS[KO[k].m][0] + ' · ' + YR(KO[k].y); let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, items: [] }); G.items.push({ k, l: KO[k].cn, n: CARDS.filter(c => c.k === k).length }); });
        multiPanel(P, 'Cours de l\'examen', 'Coche un ou plusieurs cours. Rien de coché = tous les cours.', groups, es.cours, v => { es.cours = v; es.durMan = false; custom(); save(); draw(); }); };
    }
    if (wd) {
      $('exNd').onchange = e => { es.nd = Math.max(0, Math.min(pd.length, +e.target.value || 0)); es.durMan = false; custom(); save(); draw(); };
      $('exTh').onclick = () => { const P = $('exTP'); P.hidden = !P.hidden; if (P.hidden) return;
        const groups = []; thAll.sort((a, b) => thOrd(CASES.find(c => thKey(c) === a)) - thOrd(CASES.find(c => thKey(c) === b))).forEach(k => { const g = MODS[k.split('|')[0]][0]; let G = groups.find(x => x.g === g); if (!G) groups.push(G = { g, items: [] }); G.items.push({ k, l: k.split('|')[1], n: CASES.filter(c => thKey(c) === k).length }); });
        multiPanel(P, 'Thèmes des cas cliniques', 'Coche un ou plusieurs thèmes. Rien de coché = tous les thèmes.', groups, es.th, v => { es.th = v; es.durMan = false; custom(); save(); draw(); }); };
    }
    if (wm) $('exNm').onchange = e => { es.nm = Math.max(0, Math.min(pm.length, +e.target.value || 0)); es.durMan = false; save(); draw(); };
    $('exAuto').onchange = e => { es.auto = e.target.checked; save(); };
    const setDur = v => { es.dur = Math.max(5, Math.min(600, Math.round(v))); es.durMan = true; save(); draw(); };
    $('exM').onclick = () => setDur(es.dur - 15); $('exP').onclick = () => setDur(es.dur + 15);
    $('exDur').onchange = e => setDur(+e.target.value || es.dur);
    const R = $('exR'); if (R) R.onclick = () => { es.durMan = false; save(); draw(); };
    $('exGo').onclick = () => exStart(pickCards(pc, nq, es.auto), pickCases(pd, nd, es.auto), shuf(pm).slice(0, nm));
  };
  app.innerHTML = `<h2>Examen blanc</h2><p class="muted" style="margin-top:0">Une épreuve chronométrée dans les conditions de l'examen : tu réponds par écrit sans voir les corrections, puis tu te corriges question par question pour obtenir ta note sur 20.</p>
   <div class="sect" style="margin-top:8px">Choisir un modèle</div>
   <div class="pres">${Object.entries(PRESETS).filter(([k]) => !scoped() || k === 'a1' || k === 'cu').map(([k, p]) => `<button type="button" class="card" data-p="${k}"><b>${esc(pLab(k))}</b><span>${p.sub}</span></button>`).join('')}</div>
   <div class="sect">Composer l'épreuve</div><div id="exBody"></div>
   ${H.length ? `<div class="sect">Mes examens blancs</div><div class="card tile exh">${H.slice().reverse().slice(0, 15).map(e => `<div class="exh-r"><span>${fmtDate(e.at)} · ${esc(e.lab)}<small class="muted"> · ${e.n} questions · ${hm(Math.round(e.used / 60000))}</small></span><b>${e.note.toFixed(1).replace('.', ',')} / 20</b></div>`).join('')}<a class="muted lnk" href="#/stats">Voir l'évolution dans le tableau de bord</a></div>` : ''}`;
  app.querySelectorAll('.pres button').forEach(b => b.onclick = () => {
    const p = PRESETS[b.dataset.p]; es.preset = b.dataset.p;
    if (b.dataset.p !== 'cu') Object.assign(es, { spe: 'all', cours: [], th: [], type: p.type, nq: p.nq || es.nq, nd: p.nd || es.nd, year: p.year, dur: p.dur, durMan: true, auto: true });
    save(); draw(); $('exBody').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  draw();
}
function exStart(cs0, cd0, cm0) {
  cm0 = cm0 || [];
  if (!cs0.length && !cd0.length && !cm0.length) return toast('Aucune question dans cette sélection');
  const lab = es.preset !== 'cu' ? pLab(es.preset) : `Examen personnalisé (${[cs0.length ? cs0.length + ' QROC' : '', cm0.length ? cm0.length + ' QCM' : '', cd0.length ? cd0.length + ' cas' : ''].filter(Boolean).join(' + ')})`;
  const E = { lab, items: cs0.map(c => ({ t: 'c', id: c.id })).concat(cm0.map(c => ({ t: 'm', id: c.id })), cd0.map(c => ({ t: 'd', id: c.id }))), ans: {}, flag: {}, marks: {}, start: Date.now(), dur: es.dur, cur: 0, phase: 'run', warned: false, nq: cs0.length, nm: cm0.length, nd: cd0.length };
  local.set(exKey(), E); exRun(E); toTop();
}
function exRun(E) {
  clearInterval(exTimer);
  const N = E.items.length; if (E.cur >= N) E.cur = 0;
  const it = E.items[E.cur], keys = exAllKeys(E), answered = keys.filter(k => ansd(E, k)).length;
  const save = () => local.set(exKey(), E);
  let body;
  if (it.t === 'c') {
    const c = CARDS.find(x => x.id === it.id) || { q: '(question retirée)', m: 'endo' };
    body = `<div class="card qcard exq" style="--c:${MODS[c.m][1]}"><div class="qtop"><span class="spe">QROC ${E.cur + 1}</span><span class="theme">${MODS[c.m][0]}</span>${E.flag[E.cur] ? '<span class="tag">Marquée pour revoir</span>' : ''}</div>
     <div class="qtext">${qhtml(c.q)}</div><textarea class="exa" data-k="${esc(it.id)}" placeholder="Ta réponse">${esc(E.ans[it.id] || '')}</textarea></div>`;
  } else if (it.t === 'm') {
    const c = QCMS.find(x => x.id === it.id) || { q: '(question retirée)', m: 'endo', o: [] }, cas = casOf(c), sel = Array.isArray(E.ans[it.id]) ? E.ans[it.id] : [];
    body = `${cas ? `<details class="card mcas" style="--c:${MODS[c.m][1]}"><summary>Cas clinique · ${esc(cas.title)}</summary><div class="vig-b">${fmt(cas.v)}</div></details>` : ''}${c.pre ? `<div class="card mpre">${inl(c.pre)}</div>` : ''}
     <div class="card qcard exq" style="--c:${MODS[c.m][1]}"><div class="qtop"><span class="spe">QCM ${E.cur - E.nq + 1}</span><span class="theme">${MODS[c.m][0]}</span>${E.flag[E.cur] ? '<span class="tag">Marquée pour revoir</span>' : ''}</div>
     <div class="qtext">${qhtml(c.q)}</div><div class="mopts exm" data-k="${esc(it.id)}">${c.o.map((o, i) => `<button type="button" class="mo${sel.includes(i) ? ' sel' : ''}" data-i="${i}" aria-pressed="${sel.includes(i)}"><span class="ml">${LET[i]}</span><span class="mt">${inl(o)}</span></button>`).join('')}</div></div>`;
  } else {
    const c = CASES.find(x => x.id === it.id) || { title: '', v: '', qs: [], m: 'endo', th: '' };
    body = `<div style="--c:${MODS[c.m][1]}"><div class="card vig"><div class="muted" style="font-size:calc(14px*var(--fz,1))">Cas clinique ${E.cur - caseOff(E) + 1} sur ${E.nd} · ${MODS[c.m][0]}${E.flag[E.cur] ? ' · <b>marqué pour revoir</b>' : ''}</div><h2>${esc(c.title)}</h2>${fmt(c.v)}${figBtns(c, 'v')}</div>
     ${c.qs.map((q, j) => { const k = `d:${c.id}:${j}`, sel = Array.isArray(E.ans[k]) ? E.ans[k] : []; return `${q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : ''}<div class="card q"><div class="qh"><div class="qn">${j + 1}</div><div class="qt">${qhtml(q.q)}${q.o && q.o.length ? `<div class="dqhint">${q.t === 'qcs' ? 'QCS · une seule bonne réponse.' : 'QCM · une ou plusieurs réponses justes.'}</div>` : ''}</div></div>${figBtns(c, j)}${q.o && q.o.length ? `<div class="mopts exm" data-k="${k}">${q.o.map((o, x) => `<button type="button" class="mo${sel.includes(x) ? ' sel' : ''}" data-i="${x}" aria-pressed="${sel.includes(x)}"><span class="ml">${LET[x]}</span><span class="mt">${inl(o)}</span></button>`).join('')}</div>` : `<textarea class="exa" data-k="${k}" placeholder="Ta réponse">${esc(E.ans[k] || '')}</textarea>`}</div>`; }).join('')}</div>`;
  }
  const grid = E.items.map((x, i) => { const ks = exItemKeys(x), a = ks.filter(k => ansd(E, k)).length; return `<button type="button" data-i="${i}" class="${i === E.cur ? 'cur ' : ''}${a === ks.length ? 'ans ' : a ? 'part ' : ''}${E.flag[i] ? 'flg' : ''}">${x.t === 'c' ? i + 1 : x.t === 'm' ? 'Q' + (i - E.nq + 1) : 'C' + (i - caseOff(E) + 1)}</button>`; }).join('');
  app.innerHTML = `<div class="card exbar"><div class="ex-t" id="exT">--:--</div><div class="ex-p muted">${it.t !== 'd' ? `Question ${E.cur + 1} / ${N}` : `Écran ${E.cur + 1} / ${N}`} · ${answered}/${keys.length} réponses</div>
    <div class="ex-b"><button class="btn" id="exG" type="button">Grille</button><button class="btn" id="exF" type="button">Terminer</button></div></div>
   <div class="card cpanel exgrid" id="exGr" hidden><div class="muted sm" style="margin-bottom:8px">Vert : répondu · orange : marqué pour revoir · Q : QCM · C : cas cliniques</div><div class="egb">${grid}</div></div>
   <div class="card tile hidden" id="exConf"><b>Terminer l'examen maintenant ?</b><span class="muted">${keys.length - answered} question${keys.length - answered > 1 ? 's' : ''} sans réponse. Tu passeras ensuite à la correction.</span><div class="cta" style="justify-content:flex-start"><button class="btn pri" id="exYes" type="button">Terminer et corriger</button><button class="btn" id="exNo" type="button">Continuer l'examen</button></div></div>
   <div id="exS">${body}</div>
   <div class="pn ex-pn"><button class="btn" id="exPv" type="button"${E.cur ? '' : ' disabled'}>← Précédente</button><button class="btn${E.flag[E.cur] ? ' on' : ''}" id="exMk" type="button">${E.flag[E.cur] ? 'Marquée ✓' : 'Marquer pour revoir'}</button><button class="btn" id="exNx" type="button"${E.cur < N - 1 ? '' : ' disabled'}>Suivante →</button></div>`;
  app.querySelectorAll('.exa').forEach(t => t.oninput = () => { E.ans[t.dataset.k] = t.value; save(); });
  app.querySelectorAll('.exm').forEach(w => w.querySelectorAll('.mo').forEach(b => b.onclick = () => { const k = w.dataset.k, i = +b.dataset.i, a = Array.isArray(E.ans[k]) ? E.ans[k].slice() : [];
    const j = a.indexOf(i); if (j >= 0) a.splice(j, 1); else a.push(i); a.sort(); E.ans[k] = a; save(); b.classList.toggle('sel', a.includes(i)); b.setAttribute('aria-pressed', a.includes(i));
    const n = exAllKeys(E).filter(x => ansd(E, x)).length, pe = app.querySelector('.ex-p'); if (pe) pe.textContent = pe.textContent.replace(/\d+\/\d+ réponses/, `${n}/${exAllKeys(E).length} réponses`); }));
  const goI = i => { save(); E.cur = i; save(); exRun(E); toTop(); };
  $('exPv').onclick = () => goI(E.cur - 1); $('exNx').onclick = () => goI(E.cur + 1);
  $('exMk').onclick = () => { if (E.flag[E.cur]) delete E.flag[E.cur]; else E.flag[E.cur] = 1; save(); exRun(E); };
  $('exG').onclick = () => { $('exGr').hidden = !$('exGr').hidden; };
  $('exGr').querySelectorAll('button[data-i]').forEach(b => b.onclick = () => goI(+b.dataset.i));
  $('exF').onclick = () => { $('exConf').classList.remove('hidden'); $('exConf').scrollIntoView({ block: 'center' }); };
  $('exNo').onclick = () => $('exConf').classList.add('hidden');
  $('exYes').onclick = () => exFinish(E, false);
  const T = $('exT');
  const tick = () => {
    if (!document.body.contains(T)) return clearInterval(exTimer);
    const left = E.start + E.dur * 60000 - Date.now();
    if (left <= 0) { clearInterval(exTimer); return exFinish(E, true); }
    const s = Math.ceil(left / 1000); T.textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    T.classList.toggle('warn', left <= 600000);
    if (left <= 600000 && !E.warned) { E.warned = true; save(); toast('Plus que 10 minutes', 4000); }
  };
  tick(); exTimer = setInterval(tick, 1000);
}
function exFinish(E, auto) {
  clearInterval(exTimer); E.phase = 'corr'; E.ended = Math.min(Date.now(), E.start + E.dur * 60000);
  E.items.filter(it => it.t === 'm').forEach(it => { if (E.marks[it.id]) return; const q = QCMS.find(x => x.id === it.id); if (!q) return; exMark(E, it.id, mExact(Array.isArray(E.ans[it.id]) ? E.ans[it.id] : [], q.c) ? 'ok' : 'ko'); });
  E.items.filter(it => it.t === 'd').forEach(it => { const c = CASES.find(x => x.id === it.id); if (!c) return; c.qs.forEach((q, j) => { const k = `d:${c.id}:${j}`; if (!q.o || !q.o.length || E.marks[k]) return; exMark(E, k, mExact(Array.isArray(E.ans[k]) ? E.ans[k] : [], q.c) ? 'ok' : 'ko'); }); });
  local.set(exKey(), E);
  if (auto) toast('Temps écoulé : l\'examen est terminé.', 4000);
  exCorr(E); toTop();
}
function exMark(E, k, v) {
  const prev = E.marks[k];
  if (prev === v) { delete E.marks[k]; setStatus(k, null); }
  else { E.marks[k] = v; setStatus(k, v); if (!k.startsWith('d:')) srsUpdate(k, v); if (!prev) { bumpDaily(); pHit(k, v === 'ok'); }
    const c = k.startsWith('d:') ? CASES.find(x => x.id === k.split(':')[1]) : (CARDS.find(x => x.id === k) || QCMS.find(x => x.id === k)); if (c) logJ(k.startsWith('d:') ? 'd:' + c.th : c.k, v === 'ok'); }
  local.set(exKey(), E);
}
function exQA(E, k, q, a, src, ro, fo) {
  const u = (E.ans[k] || '').trim(), m = E.marks[k];
  return `<div class="card q exc${m ? ' r-' + m : ''}" data-k="${esc(k)}"><div class="qt">${qhtml(q)}</div>
   <div class="exu"><div class="muted sm">Ta réponse</div>${u ? esc(u).replace(/\n/g, '<br>') : '<i class="muted">Pas de réponse</i>'}</div>
   <div class="ansd" style="display:block"><div class="muted sm" style="margin-bottom:4px">Correction</div>${fmt(a)}${fo ? figBtns(fo, 'a', true) : ''}<div class="src">${esc(src || '')}</div>${fiBtn(fo)}</div>
   ${ro ? '' : `<div class="qa"><span class="muted sm">L'essentiel y est ?</span><div class="self"><button type="button" class="sb ok${m === 'ok' ? ' on' : ''}" title="Juste">✓</button><button type="button" class="sb ko${m === 'ko' ? ' on' : ''}" title="Faux ou insuffisant">✗</button></div></div>`}</div>`;
}
function exList(E, filt, ro) {
  let h = '', n = 0;
  E.items.forEach(it => {
    if (it.t === 'c') { const c = CARDS.find(x => x.id === it.id); if (!c || (filt && !filt(c.id))) return; n++; h += `<div class="muted sm exl">QROC ${E.items.indexOf(it) + 1} · ${esc(c.cn)}</div>` + exQA(E, c.id, c.q, c.a, c.src, ro, c); }
    else if (it.t === 'm') { const c = QCMS.find(x => x.id === it.id); if (!c || (filt && !filt(c.id))) return; n++; h += `<div class="muted sm exl">QCM ${E.items.indexOf(it) - E.nq + 1} · ${esc(c.cn)}</div>` + exQcm(E, c); }
    else { const c = CASES.find(x => x.id === it.id); if (!c) return; const ks = caseIds(c).filter(k => !filt || filt(k)); if (!ks.length) return;
      h += `<div class="sect" style="margin-top:18px">Cas clinique · ${esc(c.title)}</div><details class="card exv"><summary>Relire l'énoncé</summary>${fmt(c.v)}${figBtns(c, 'v')}</details>`;
      c.qs.forEach((q, j) => { const k = `d:${c.id}:${j}`; if (filt && !filt(k)) return; n++; h += (q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : '') + figBtns(c, j) + (q.o && q.o.length ? exDq(E, k, q, j) : exQA(E, k, `${j + 1}. ${q.q}`, q.a, q.src, ro, q)) + figBtns(c, j, true); }); }
  });
  return { h, n };
}
function exDq(E, k, q, j) {
  const sel = Array.isArray(E.ans[k]) ? E.ans[k] : [], ex = mExact(sel, q.c), good = sel.filter(i => q.c.includes(i)).length;
  return `<div class="card q exc${E.marks[k] ? ' r-' + E.marks[k] : ''}" data-m="1" data-k="${esc(k)}"><div class="qt">${qhtml(`${j + 1}. ${q.q}`)}</div>
   <div class="mopts">${q.o.map((o, i) => { const on = sel.includes(i), ok = q.c.includes(i), cl = on && ok ? 'good' : on ? 'bad' : ok ? 'miss' : 'dim'; return `<div class="mo ${cl}"><span class="ml">${LET[i]}</span><span class="mt">${inl(o)}</span><span class="mk">${on && ok ? '✓' : on ? '✗' : ok ? 'à cocher' : ''}</span></div>`; }).join('')}</div>
   <div class="mverd ${ex ? 'ok' : 'ko'}">${!sel.length ? 'Pas de réponse' : ex ? 'Juste' : `Faux — ${good}/${q.c.length} bonne${q.c.length > 1 ? 's' : ''} réponse${q.c.length > 1 ? 's' : ''}`} · corrigé automatiquement</div>
   <div class="ansd" style="display:block">${fmt(q.a)}<div class="src">${esc(q.src || '')}</div>${fiBtn(q)}</div></div>`;
}
function exQcm(E, c) {
  const sel = Array.isArray(E.ans[c.id]) ? E.ans[c.id] : [], ex = mExact(sel, c.c), good = sel.filter(i => c.c.includes(i)).length, cas = casOf(c);
  return `<div class="card q exc${E.marks[c.id] ? ' r-' + E.marks[c.id] : ''}" data-m="1">${cas ? `<details class="exv"><summary>Cas clinique · ${esc(cas.title)}</summary>${fmt(cas.v)}</details>` : ''}${c.pre ? `<div class="mpre" style="padding:0 0 6px">${inl(c.pre)}</div>` : ''}<div class="qt">${qhtml(c.q)}</div>
   <div class="mopts">${c.o.map((o, i) => { const on = sel.includes(i), ok = c.c.includes(i), cl = on && ok ? 'good' : on ? 'bad' : ok ? 'miss' : 'dim'; return `<div class="mo ${cl}"><span class="ml">${LET[i]}</span><span class="mt">${inl(o)}</span><span class="mk">${on && ok ? '✓' : on ? '✗' : ok ? 'à cocher' : ''}</span></div>`; }).join('')}</div>
   <div class="mverd ${ex ? 'ok' : 'ko'}">${!sel.length ? 'Pas de réponse' : ex ? 'Juste' : `Faux — ${good}/${c.c.length} bonne${c.c.length > 1 ? 's' : ''} réponse${c.c.length > 1 ? 's' : ''}`} · corrigé automatiquement</div>
   ${c.e ? `<div class="ansd" style="display:block">${fmt(c.e)}</div>` : ''}<div class="src">${esc(c.src || '')}</div>${fiBtn(c)}</div>`;
}
function exCorr(E) {
  const keys = exAllKeys(E), L = exList(E, null, false);
  const upd = () => { const n = keys.filter(k => E.marks[k]).length; $('exC').textContent = `${n} / ${keys.length} corrigées`; };
  app.innerHTML = `<h2>Correction</h2><p class="muted" style="margin-top:0">${esc(E.lab)}. Compare ta réponse à la correction et juge-toi avec honnêteté : ✓ si l'essentiel attendu y est, ✗ sinon.</p>
   <div class="card exbar"><b id="exC"></b><div class="ex-b"><button class="btn" type="button" id="exNa">Sans réponse → ✗</button><button class="btn pri" type="button" id="exNote">Voir ma note</button></div></div>
   <div class="card tile hidden" id="exConf"><b id="exCt"></b><div class="cta" style="justify-content:flex-start"><button class="btn pri" type="button" id="exYes">Oui, voir ma note</button><button class="btn" type="button" id="exNo">Continuer la correction</button></div></div>
   <div id="exL">${L.h}</div><div class="cta" style="margin-top:14px"><button class="btn pri big" type="button" id="exNote2">Voir ma note</button></div>`;
  const bind = () => app.querySelectorAll('.exc:not([data-m])').forEach(el => el.querySelectorAll('.sb').forEach(b => b.onclick = () => {
    const k = el.dataset.k, v = b.classList.contains('ok') ? 'ok' : 'ko'; exMark(E, k, v); const m = E.marks[k];
    el.classList.remove('r-ok', 'r-ko'); if (m) el.classList.add('r-' + m); el.querySelector('.sb.ok').classList.toggle('on', m === 'ok'); el.querySelector('.sb.ko').classList.toggle('on', m === 'ko'); upd(); }));
  bind(); upd();
  $('exNa').onclick = () => { let n = 0; keys.forEach(k => { if (!ansd(E, k) && !E.marks[k]) { exMark(E, k, 'ko'); n++; } }); toast(n ? `${n} question${n > 1 ? 's' : ''} sans réponse marquée${n > 1 ? 's' : ''} ✗` : 'Aucune question sans réponse à marquer'); exCorr(E); };
  const fin = () => { const left = keys.filter(k => !E.marks[k]).length; if (!left) return exClose(E);
    $('exCt').textContent = `${left} question${left > 1 ? 's' : ''} non corrigée${left > 1 ? 's' : ''} : elle${left > 1 ? 's seront comptées' : ' sera comptée'} comme fausse${left > 1 ? 's' : ''}.`; $('exConf').classList.remove('hidden'); $('exConf').scrollIntoView({ block: 'center' }); };
  $('exNote').onclick = fin; $('exNote2').onclick = fin; $('exNo').onclick = () => $('exConf').classList.add('hidden');
  $('exYes').onclick = () => { keys.forEach(k => { if (!E.marks[k]) exMark(E, k, 'ko'); }); exClose(E); };
}
function exScore(E) {
  const ck = E.items.filter(i => i.t === 'c').map(i => i.id), mk = E.items.filter(i => i.t === 'm').map(i => i.id), dk = E.items.filter(i => i.t === 'd').flatMap(exItemKeys);
  const ok = a => a.filter(k => E.marks[k] === 'ok').length, all = ck.concat(mk, dk);
  return { all: all.length, ok: ok(all), note: all.length ? ok(all) / all.length * 20 : 0, cq: ck.length, cok: ok(ck), mq: mk.length, mok: ok(mk), dq: dk.length, dok: ok(dk) };
}
function exClose(E) {
  E.phase = 'done'; const S = exScore(E);
  const H = local.get(uk('qrocrine_exams'), []); H.push({ at: Date.now(), d: today(), lab: E.lab, note: S.note, n: S.all, ok: S.ok, used: (E.ended || Date.now()) - E.start }); local.set(uk('qrocrine_exams'), H.slice(-100));
  local.set(exKey(), E); exDone(E); toTop();
}
function exDone(E) {
  const S = exScore(E), f = n => n.toFixed(1).replace('.', ','), used = Math.round(((E.ended || Date.now()) - E.start) / 60000);
  const grp = {}; E.items.forEach(it => { exItemKeys(it).forEach(k => { let lab;
    if (it.t === 'c') { const c = CARDS.find(x => x.id === it.id); lab = c ? SHORT[c.m] + ' · ' + c.cn : '?'; } else if (it.t === 'm') { const c = QCMS.find(x => x.id === it.id); lab = c ? 'QCM · ' + c.cn : '?'; } else { const c = CASES.find(x => x.id === it.id); lab = c ? 'Cas cliniques · ' + c.th : '?'; }
    const g = grp[lab] || (grp[lab] = { n: 0, ok: 0 }); g.n++; if (E.marks[k] === 'ok') g.ok++; }); });
  const rows = Object.keys(grp).sort((a, b) => grp[a].ok / grp[a].n - grp[b].ok / grp[b].n).map(l => `<div class="sr"><span class="sr-l">${esc(l)}</span><div class="bar"><i style="width:${pct(grp[l].ok, grp[l].n)}%;background:var(--ok)"></i><i style="width:${100 - pct(grp[l].ok, grp[l].n)}%;background:var(--ko)"></i></div><span class="sr-n">${grp[l].ok}/${grp[l].n}</span></div>`).join('');
  const koC = E.items.filter(i => i.t === 'c' && E.marks[i.id] !== 'ok').map(i => i.id), nko = S.all - S.ok;
  const adv = S.note >= 14 ? 'Très bon niveau. Vise maintenant la régularité sur l\'ensemble du programme.' : S.note >= 10 ? 'La moyenne est là. Reprends tes erreurs tant qu\'elles sont fraîches, puis refais un examen sur les cours les plus fragiles.' : 'Base encore fragile : relis les corrections, travaille cours par cours, puis refais un examen blanc.';
  app.innerHTML = `<h2>Résultat</h2><div class="card qcard end bilan"><div class="muted">${esc(E.lab)}</div>
    <div class="bil"><b>${f(S.note)}</b><span>sur 20</span></div>
    ${[S.cq, S.mq, S.dq].filter(Boolean).length > 1 ? `<div class="legend" style="justify-content:center">${S.cq ? `<span>QROC : <b>${f(S.cok / S.cq * 20)} / 20</b> (${S.cok}/${S.cq})</span>` : ''}${S.mq ? `<span>QCM : <b>${f(S.mok / S.mq * 20)} / 20</b> (${S.mok}/${S.mq})</span>` : ''}${S.dq ? `<span>Cas cliniques : <b>${f(S.dok / S.dq * 20)} / 20</b> (${S.dok}/${S.dq})</span>` : ''}</div>` : `<div class="muted">${S.ok} réponse${S.ok > 1 ? 's' : ''} juste${S.ok > 1 ? 's' : ''} sur ${S.all}</div>`}
    <div class="muted">Temps utilisé : ${hm(used)} sur ${hm(E.dur)}</div><p style="margin:4px 0 0">${adv}</p>
    <div class="cta">${nko ? `<button class="btn pri" type="button" id="exErr">Revoir mes erreurs (${nko})</button>` : ''}${koC.length ? `<button class="btn" type="button" id="exQ">Retravailler ces QROC en cartes</button>` : ''}<button class="btn" type="button" id="exNew">Nouvel examen</button></div></div>
   <div class="sect">Détail par cours et par thème</div><div class="card tile srs">${rows}</div>
   <div id="exE"></div>`;
  const e = $('exErr'); if (e) e.onclick = () => { if ($('exE').innerHTML) { $('exE').innerHTML = ''; return; } const L = exList(E, k => E.marks[k] !== 'ok', true); $('exE').innerHTML = `<div class="sect">Mes erreurs</div>${L.h}`; $('exE').scrollIntoView({ behavior: 'smooth' }); };
  const q = $('exQ'); if (q) q.onclick = () => { local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { retry: koC, rlab: 'Erreurs de l\'examen', pos: 0 })); keepRetry = true; go('cartes'); };
  $('exNew').onclick = () => { local.set(exKey(), null); exSetup(); toTop(); };
}

/* ───────── Profil ───────── */
function vProfile() {
  const cc = counts(CARDS.map(c => c.id)), dc = counts(CASES.flatMap(caseIds));
  const P = planGet();
  const favs = Object.keys(notes).filter(id => notes[id] && (notes[id].fav || notes[id].body) && idInScope(id));
  app.innerHTML = `<h2>Mon profil</h2><div class="card tile">
   <div><b>${esc(drName())}</b><div class="muted">${esc(user.email || '')}</div></div>
   <div class="legend"><span><b>${cc.ok}</b> QROC sues</span><span><b>${cc.ko}</b> à revoir</span><span><b>${dc.ok}</b> questions de dossiers réussies</span></div>
   <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/parametres">Paramètres</a><a class="btn" href="#/passeport">Mon parcours · badges</a><a class="btn" href="#/stats">Tableau de bord</a><a class="btn" href="#/examen">Examen blanc</a><a class="btn" href="#/guide">▶ Guide vidéo</a></div></div>
   <div class="sect">Planning jusqu'à l'examen</div><div class="card tile">
   <label class="sw"><input type="checkbox" id="plOn"${P.on ? ' checked' : ''}> <span><b>Activer mon planning</b><br><span class="muted">Indique la date de ton examen : le site répartit les cours qui restent à travailler jour par jour, et garde les 7 derniers jours pour la révision globale.</span></span></label>
   <div id="plF"${P.on ? '' : ' hidden'}>
    <label for="plD">Date de l'examen</label><input type="date" id="plD" value="${esc(P.date || '')}" min="${today()}" style="max-width:220px">
    <label${scoped() ? ' hidden' : ''}>Modules à couvrir</label><div class="chk"${scoped() ? ' hidden' : ''}>${Object.keys(MODS).map(m => `<label><input type="checkbox" class="plM" value="${m}"${P.mods.includes(m) ? ' checked' : ''}> ${MODS[m][0]}</label>`).join('')}</div>
    <label${scoped() ? ' hidden' : ''}>Années</label><div class="chk"${scoped() ? ' hidden' : ''}>${[1, 2].map(y => `<label><input type="checkbox" class="plY" value="${y}"${P.years.includes(y) ? ' checked' : ''}> ${YR(y)}</label>`).join('')}</div>
    <div class="cta" style="justify-content:flex-start;margin-top:10px"><button class="btn pri" id="plS">Enregistrer le planning</button></div>
    <div id="plR" class="muted" style="font-size:calc(15px*var(--fz,1))">${planSummary()}</div></div></div>
   <div class="sect">Mes favoris et notes</div><div class="card tile" id="favL">${favs.length ? favList(favs) : '<p class="muted" style="margin:0">Aucun favori pour l\'instant. Touche « ♡ Favori » ou « Ma note » sous une question pour la retrouver ici.</p>'}</div>
   <div class="sect">Progression</div><div class="card tile">
   <p class="muted" style="margin:0">Remettre à zéro efface définitivement les « sue » et « à revoir » choisis.</p>
   <div class="cta" style="justify-content:flex-start"><button class="btn" id="rC">Remettre les QROC à zéro</button><button class="btn" id="rD">Remettre les dossiers à zéro</button></div>
   <div id="conf" class="hidden"><span id="confT"></span> <button class="btn pri" id="yes">Oui, effacer</button> <button class="btn" id="no">Annuler</button></div></div>
   ${ADMIN ? `<div class="sect">Administration</div><div class="card tile"><div><b>Signalements d'erreurs</b><div class="muted sm">Les erreurs signalées par les utilisateurs sous les questions. Toi seule les vois.</div></div><div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/signalements">Voir les signalements</a></div></div>` : ''}
   <div class="sect">Compte</div><div class="card tile"><div class="cta" style="justify-content:flex-start">
   ${DEMO ? '' : '<a class="btn" href="#/nouveau-mdp">Changer mon mot de passe</a>'}<button class="btn" id="out">Se déconnecter</button></div></div>
   <p class="muted" style="font-size:calc(14px*var(--fz,1));margin-top:18px">Contenu : version du ${esc(DATA.version || '')} · ${CARDS.length} QROC · ${CASES.length} dossiers${scoped() ? ' dans ton parcours' : ''}.</p>`;
  $('plOn').onchange = e => { const p = planGet(); p.on = e.target.checked; planSet(p); $('plF').hidden = !p.on; $('plR').innerHTML = planSummary(); toast(p.on ? 'Planning activé' : 'Planning désactivé'); };
  $('plS').onclick = () => { const p = planGet(); p.date = $('plD').value; p.mods = [...app.querySelectorAll('.plM:checked')].map(x => x.value); p.years = [...app.querySelectorAll('.plY:checked')].map(x => +x.value);
    if (!p.date) return toast('Indique la date de ton examen'); if (!scoped() && (!p.mods.length || !p.years.length)) return toast('Choisis au moins un module et une année');
    if (scoped()) { p.mods = [PARC === 'e1' ? 'endo' : 'diab']; p.years = [1]; }
    planSet(p); $('plR').innerHTML = planSummary(); toast('Planning enregistré'); };
  bindFavList($('favL'));
  let what = null;
  const ask = (w, t) => { what = w; $('confT').textContent = t; $('conf').classList.remove('hidden'); };
  $('rC').onclick = () => ask('c', 'Effacer ta progression sur les QROC ?'); $('rD').onclick = () => ask('d:', 'Effacer ta progression sur les dossiers ?');
  $('no').onclick = () => $('conf').classList.add('hidden');
  $('yes').onclick = async () => { await resetProgress(what === 'c' ? 'c' : 'd:'); if (what === 'c') { local.set(uk('qrocrine_srs'), {}); local.set(uk('qrocrine_milestones'), {}); syncReset(['qrocrine_srs', 'qrocrine_milestones']); } toast('Progression effacée'); vProfile(); };
  $('out').onclick = async () => { if (DEMO) { local.set('qrocrine_demo_user', null); user = null; } else { await sb.auth.signOut(); user = null; } local.set('qrocrine_last_user', null); progress = {}; notes = {}; PARC = null; CARDS = ALL_CARDS; CASES = ALL_CASES; buildKO(); go(''); };
}

/* ───────── Paramètres : affichage, Pomodoro, mode garde, révision, parcours ───────── */
const PREF_D = { pomo: { w: 25, s: 5, l: 15, n: 4, snd: true }, garde: { n: 10, min: 10 } };
const prefRaw = () => local.get(uk('qrocrine_prefs'), {}) || {};
const prefs = () => { const p = prefRaw(); return { pomo: Object.assign({}, PREF_D.pomo, p.pomo), garde: Object.assign({}, PREF_D.garde, p.garde) }; };
function prefSet(k, v) { if (!user) return; const p = prefRaw(); p[k] = v && typeof v === 'object' ? Object.assign({}, p[k], v) : v; local.set(uk('qrocrine_prefs'), p); }
/* thème et taille du texte suivent le compte d'un appareil à l'autre */
function prefRead() { if (!user) return; const p = prefRaw(), r = readGet();
  if (p.th === undefined && p.fs === undefined) { prefSet('th', r.th); prefSet('fs', r.fs); prefSet('ff', r.ff); return; }
  if ((p.th && p.th !== r.th) || (p.fs && +p.fs !== +r.fs) || (p.ff && p.ff !== r.ff)) { local.set('qrocrine_read', Object.assign(r, p.th ? { th: p.th } : {}, p.fs ? { fs: +p.fs } : {}, p.ff ? { ff: p.ff } : {})); readApply(); } }
/* police choisie : téléchargée d'abord, appliquée ensuite, pour éviter tout saut du texte */
async function fontSet(v) { const f = FONTS[v];
  if (f && document.fonts && document.fonts.load) { try { await Promise.race([Promise.all([400, 700].map(w => document.fonts.load(`${w} 16px "${v === 'atk' ? 'Atkinson Hyperlegible' : 'Literata'}"`))), new Promise(r => setTimeout(r, 4000))]); } catch (e) { } }
  readSet({ ff: v }); prefSet('ff', v); }
const fsOk = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone === true;
const isIOS = () => /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function fsToggle(on) { const d = document.documentElement;
  try { if (on && !fsOn()) await (d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen()); else if (!on && fsOn()) await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); }
  catch (e) { toast('Le plein écran a été refusé par le navigateur'); } }
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { const c = $('fsOn'); if (c) c.checked = fsOn(); }));
const gardeTxt = () => { const G = prefs().garde; return `${G.n} questions mélangées, ${G.min} minutes`; };

/* Minuteur Pomodoro : repères horaires enregistrés, il continue d'une page à l'autre et après un rechargement */
let poT = null, poAC = null;
const POK = () => uk('qrocrine_pomo');
const poGet = () => user ? local.get(POK(), null) : null;
const poDur = (ph, P) => (ph === 'work' ? P.w : ph === 'short' ? P.s : P.l) * 60000;
const poLab = ph => ph === 'work' ? 'Travail' : ph === 'long' ? 'Grande pause' : 'Pause';
function poNext(s, P) { if (s.ph === 'work') { s.n = (s.n || 0) + 1; s.ph = s.n % P.n === 0 ? 'long' : 'short'; } else s.ph = 'work'; s.end += poDur(s.ph, P); }
function poUnlock() { try { if (!poAC) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) poAC = new AC(); } if (poAC && poAC.state === 'suspended') poAC.resume(); } catch (e) { } }
document.addEventListener('pointerdown', () => { if (poAC && poAC.state === 'suspended' && poGet()) poAC.resume().catch(() => { }); }, { passive: true });
function poSignal(ph, P, loud) {
  toast(ph === 'work' ? `C'est reparti : ${P.w} minutes de travail.` : ph === 'long' ? `${P.n} séances faites. Grande pause de ${P.l} minutes.` : `Pause de ${P.s} minutes. Lève les yeux de l'écran.`, 5000);
  if (!loud || !P.snd) return;
  try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) { }
  try { poUnlock(); if (!poAC) return; const t0 = poAC.currentTime + .02;
    (ph === 'work' ? [523.25, 659.25] : [659.25, 523.25]).forEach((f, i) => { const o = poAC.createOscillator(), g = poAC.createGain(), s = t0 + i * .32;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.16, s + .03); g.gain.exponentialRampToValueAtTime(.0001, s + .6);
      o.connect(g); g.connect(poAC.destination); o.start(s); o.stop(s + .65); }); } catch (e) { }
}
function poTick() {
  const el = $('pomo'); if (!el) return; let s = poGet();
  if (s && s.pz == null && s.end <= Date.now()) {
    const P = prefs().pomo;
    if (Date.now() - s.end > 36e5) { local.set(POK(), null); s = null; toast('Minuteur Pomodoro arrêté après une longue absence'); }
    else { let k = 0; while (s.end <= Date.now() && k++ < 60) poNext(s, P); local.set(POK(), s); poSignal(s.ph, P, Date.now() - (s.end - poDur(s.ph, P)) < 9e4); poCtl(); }
  }
  if (!s) { el.hidden = true; $('poM').hidden = true; clearInterval(poT); poT = null; return; }
  const left = s.pz != null ? s.pz : s.end - Date.now(), t = Math.max(0, Math.ceil(left / 1000));
  el.hidden = false; el.className = 'pomo ' + (s.ph === 'work' ? 'w' : 'b') + (s.pz != null ? ' pz' : '');
  el.querySelector('.po-l').textContent = s.pz != null ? 'En pause' : poLab(s.ph);
  el.querySelector('.po-t').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function poUI() { poTick(); if (poGet()) { if (!poT) poT = setInterval(poTick, 1000); } else { clearInterval(poT); poT = null; } poCtl(); }
function poStart() { const P = prefs().pomo; poUnlock(); local.set(POK(), { ph: 'work', end: Date.now() + poDur('work', P), n: 0, pz: null }); poUI(); toast(`Pomodoro lancé : ${P.w} minutes de travail.`); }
function poStop() { local.set(POK(), null); poUI(); }
function poPause() { const s = poGet(); if (!s) return; if (s.pz != null) { s.end = Date.now() + s.pz; s.pz = null; } else s.pz = Math.max(0, s.end - Date.now()); local.set(POK(), s); poUI(); }
function poSkip() { const s = poGet(); if (!s) return; const P = prefs().pomo, pz = s.pz != null; s.end = Date.now(); poNext(s, P); s.end = Date.now() + poDur(s.ph, P); s.pz = pz ? poDur(s.ph, P) : null; local.set(POK(), s); poUI(); toast(`${poLab(s.ph)} : ${poDur(s.ph, P) / 60000} minutes.`); }
/* commandes : menu du minuteur et bloc de la page Paramètres */
function poCtl() {
  const s = poGet(), m = $('poM');
  if (m) m.innerHTML = s ? `<div class="po-h">${s.pz != null ? 'En pause' : poLab(s.ph)} · séance ${Math.min((s.n || 0) + (s.ph === 'work' ? 1 : 0), 99)}</div><button type="button" data-a="p">${s.pz != null ? 'Reprendre' : 'Mettre en pause'}</button><button type="button" data-a="s">${s.ph === 'work' ? 'Passer à la pause' : 'Reprendre le travail'}</button><button type="button" data-a="x">Arrêter le minuteur</button><a href="#/parametres" data-a="r">Réglages</a>` : '';
  const c = $('poC'); if (c) { c.hidden = !s; c.innerHTML = s ? `<button class="btn" type="button" data-a="p">${s.pz != null ? 'Reprendre' : 'Mettre en pause'}</button><button class="btn" type="button" data-a="s">${s.ph === 'work' ? 'Passer à la pause' : 'Reprendre le travail'}</button>` : ''; }
  const on = $('poOn'); if (on) on.checked = !!s;
}
function poAct(a) { if (a === 'p') poPause(); else if (a === 's') poSkip(); else if (a === 'x') poStop(); }
(() => {
  const b = $('pomo'), m = $('poM'); if (!b || !m) return;
  const close = () => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); };
  b.onclick = e => { e.stopPropagation(); poCtl(); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); };
  m.onclick = e => { const x = e.target.closest('[data-a]'); if (!x) return; if (x.dataset.a !== 'r') poAct(x.dataset.a); close(); };
  document.addEventListener('click', e => { if (!m.hidden && !m.contains(e.target) && e.target !== b) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { close(); b.focus(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poTick(); });
})();

function vSettings() {
  const RD = readGet(), P = prefs(), PO = P.pomo, G = P.garde;
  const sel = (id, vals, cur, suf) => `<select id="${id}">${vals.map(v => `<option value="${v}"${+cur === v ? ' selected' : ''}>${v}${suf}</option>`).join('')}</select>`;
  app.innerHTML = `<a class="back" href="#/profil">← Profil</a><h2>Paramètres</h2>
   <div class="sect">Affichage</div><div class="card tile">
    <label style="margin:0">Thème</label><div class="seg" id="rdT">${[['light', 'Clair'], ['sepia', 'Sépia'], ['dark', 'Sombre'], ['auto', 'Automatique']].map(([v, l]) => `<button type="button" data-v="${v}" class="${RD.th === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="muted sm">Sépia : fond crème et texte brun, plus doux pour les yeux sur de longues séances. Automatique suit le réglage clair ou sombre de ton téléphone ou de ton ordinateur.</div>
    <label style="margin:8px 0 0">Police</label><div class="seg" id="rdP">${[['std', 'Standard', ''], ['atk', 'Très lisible', 'Atkinson Hyperlegible'], ['serif', 'Lecture', 'Literata']].map(([v, l, f]) => `<button type="button" data-v="${v}" class="${RD.ff === v ? 'on' : ''}"${f ? ` title="${f}"` : ''}>${l}</button>`).join('')}</div>
    <div class="muted sm">Très lisible : lettres bien distinctes, pensée pour les lecteurs fatigués ou malvoyants. Lecture : police à empattements, comme un livre.</div>
    <label style="margin:8px 0 0">Taille du texte</label><div class="seg" id="rdF">${[['1', 'Normal'], ['1.12', 'Grand'], ['1.25', 'Très grand']].map(([v, l]) => `<button type="button" data-v="${v}" class="${String(RD.fs) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label style="margin:8px 0 0">Plein écran</label>
    ${standalone() ? '<div class="muted sm">QROCrine est déjà ouvert comme une application, en plein écran.</div>'
    : fsOk() && !isIOS() ? `<label class="sw" style="margin-top:0"><input type="checkbox" id="fsOn"${fsOn() ? ' checked' : ''}> <span>Masquer les barres du navigateur pendant la révision</span></label>`
    : isIOS() ? '<div class="muted sm">Sur iPhone, Safari ne permet pas le plein écran d\'une page. Installe l\'appli QROCrine (section Application, plus bas) : elle s\'ouvre en plein écran depuis son icône.</div>'
    : '<div class="muted sm">Ce navigateur ne permet pas le plein écran. Tu peux installer QROCrine comme une application depuis le menu du navigateur.</div>'}
    <label class="sw" style="margin-top:10px"><input type="checkbox" id="sfxOn"${sfxOn() ? ' checked' : ''}> <span><b>Effets sonores</b><br><span class="muted">Petit déclic sur les boutons, bref signal pour une bonne réponse, son sourd pour une mauvaise. Volume doux, réglé par le volume de l'appareil ; sur iPhone, le bouton silence les coupe aussi.</span></span></label></div>
   <div class="sect">Application</div><div class="card tile" id="instB">${instBlk()}</div>
   <div class="sect">Minuteur Pomodoro</div><div class="card tile">
    <label class="sw"><input type="checkbox" id="poOn"${poGet() ? ' checked' : ''}> <span><b>Travailler en Pomodoro</b><br><span class="muted">Des séances de travail entrecoupées de pauses, avec une pause plus longue toutes les ${PO.n} séances. Le minuteur reste en haut de l'écran et ne bloque jamais les questions.</span></span></label>
    <div class="pogrid"><label>Travail${sel('poW', [15, 20, 25, 30, 40, 50], PO.w, ' min')}</label><label>Pause${sel('poS', [3, 5, 10], PO.s, ' min')}</label>
     <label>Grande pause${sel('poL', [10, 15, 20, 30], PO.l, ' min')}</label><label>Grande pause après${sel('poN', [2, 3, 4, 5, 6], PO.n, ' séances')}</label></div>
    <label class="sw"><input type="checkbox" id="poSnd"${PO.snd ? ' checked' : ''}> <span>Petit signal sonore et vibration à chaque changement</span></label>
    <div class="cta" id="poC" style="justify-content:flex-start" hidden></div></div>
   <div class="sect">Mode garde</div><div class="card tile">
    <div class="muted">Une série courte de QROC tirées au hasard, en temps limité, comme une question posée en garde.</div>
    <div class="pogrid"><label>Questions${sel('gN', [5, 10, 15, 20], G.n, ' questions')}</label><label>Durée${sel('gM', [5, 10, 15, 20], G.min, ' min')}</label></div>
    <div class="cta" style="justify-content:flex-start"><button class="btn pri" type="button" id="gGo">Lancer le mode garde</button></div></div>
   <div class="sect">Mon parcours</div><div class="card tile">
    <div>Tu prépares : <b>${esc(PARC_LONG[PARC] || '')}</b></div>
    <div class="seg" id="pcS">${['e1', 'd1', 'dems'].map(v => `<button type="button" data-v="${v}" class="${PARC === v ? 'on' : ''}">${PARC_LAB[v]}</button>`).join('')}</div>
    <div class="muted" style="font-size:calc(14px*var(--fz,1))">Ta progression est conservée quel que soit le parcours : seules les questions affichées changent.</div>
    <div id="pcC" class="hidden"><span id="pcCt"></span> <button class="btn pri" id="pcYes">Confirmer</button> <button class="btn" id="pcNo">Annuler</button></div></div>
   <div class="sect">Réglages de révision</div><div class="card tile">
   <label for="goal" style="margin:0">Objectif du jour (questions de QROC et de dossiers)</label>
   <select id="goal" style="max-width:260px"><option value="10">10 questions</option><option value="20">20 questions</option><option value="40">40 questions</option></select>
   <label class="sw"><input type="checkbox" id="srs"${srsOn() ? ' checked' : ''}> <span><b>Activer la révision espacée</b><br><span class="muted">Les cartes marquées « à revoir » reviennent après 1 jour, puis 3 jours, puis 7 jours, dans « À revoir aujourd'hui ».</span></span></label></div>
`;
  $('rdF').querySelectorAll('button').forEach(b => b.onclick = () => { readSet({ fs: +b.dataset.v }); $('rdF').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
  $('rdT').querySelectorAll('button').forEach(b => b.onclick = () => { readSet({ th: b.dataset.v }); $('rdT').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
  $('goal').value = String(goalN()); $('goal').onchange = e => { local.set(uk('qrocrine_goal'), +e.target.value); toast('Objectif enregistré'); };
  $('srs').onchange = e => { local.set(uk('qrocrine_srs_on'), e.target.checked); if (e.target.checked) srsSeed(); toast(e.target.checked ? 'Révision espacée activée' : 'Révision espacée désactivée'); };
  let pcTo = null;
  $('pcS').querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.v === PARC) { $('pcC').classList.add('hidden'); return; } pcTo = b.dataset.v; $('pcCt').textContent = `Passer au parcours « ${PARC_LONG[pcTo]} » ? Ta progression est conservée.`; $('pcC').classList.remove('hidden'); });
  $('pcNo').onclick = () => $('pcC').classList.add('hidden');
  $('pcYes').onclick = async () => { if (!pcTo) return; $('pcYes').disabled = true; await parcSet(pcTo); toast('Parcours : ' + PARC_LAB[pcTo]); vSettings(); toTop(); };
  $('rdT').querySelectorAll('button').forEach(b => b.addEventListener('click', () => prefSet('th', b.dataset.v)));
  $('rdP').querySelectorAll('button').forEach(b => b.onclick = async () => { $('rdP').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); await fontSet(b.dataset.v); });
  const fz = $('fsOn'); if (fz) fz.onchange = () => fsToggle(fz.checked);
  const sx = $('sfxOn'); if (sx) sx.onchange = () => { prefSet('sfx', sx.checked); clearTimeout(sfxClk); sfxClk = null; if (sx.checked) sfx('ok'); };
  $('rdF').querySelectorAll('button').forEach(b => b.addEventListener('click', () => prefSet('fs', +b.dataset.v)));
  const poSave = () => { prefSet('pomo', { w: +$('poW').value, s: +$('poS').value, l: +$('poL').value, n: +$('poN').value, snd: $('poSnd').checked }); };
  ['poW', 'poS', 'poL', 'poN'].forEach(id => $(id).onchange = () => { poSave(); toast('Durées enregistrées, appliquées dès la prochaine séance'); });
  $('poSnd').onchange = () => { poSave(); if ($('poSnd').checked) { poUnlock(); poSignal('work', prefs().pomo, true); } };
  $('poOn').onchange = e => { if (e.target.checked) poStart(); else { poStop(); toast('Minuteur arrêté'); } };
  $('poC').onclick = e => { const x = e.target.closest('[data-a]'); if (x) poAct(x.dataset.a); };
  poCtl();
  const gSave = () => { prefSet('garde', { n: +$('gN').value, min: +$('gM').value }); toast('Mode garde : ' + gardeTxt()); };
  $('gN').onchange = gSave; $('gM').onchange = gSave;
  $('gGo').onclick = () => startGarde('all');
  instBind();
}
/* ───────── Signalements (administratrice) ───────── */
let rpF = 'todo';
const itemLab = id => { if (id.startsWith('d:')) { const [, cid, j] = id.split(':'), c = ALL_CASES.find(x => x.id === cid); return c ? `Dossier · ${c.title} · question ${+j + 1}` : 'Dossier'; }
  if (QIDS.has(id)) { const q = ALL_QCM.find(x => x.id === id); if (q && !q.cn) setK(q); return q ? `QCM · ${q.cn}` : 'QCM'; }
  const c = ALL_CARDS.find(x => x.id === id); if (c && !c.cn) setK(c); return c ? `QROC · ${c.cn}` : 'Question retirée'; };
const itemA = id => { if (id.startsWith('d:')) { const [, cid, j] = id.split(':'), c = ALL_CASES.find(x => x.id === cid), q = c && c.qs[+j]; return q ? fmt(q.a) + (q.src ? `<div class="src">${esc(q.src)}</div>` : '') : ''; }
  if (QIDS.has(id)) { const q = ALL_QCM.find(x => x.id === id); if (!q) return ''; return `<ul>${q.o.map((o, i) => `<li>${q.c.includes(i) ? '<b>✓</b> ' : ''}${LET[i]}. ${inl(o)}</li>`).join('')}</ul>${q.e ? fmt(q.e) : ''}${q.src ? `<div class="src">${esc(q.src)}</div>` : ''}`; }
  const c = ALL_CARDS.find(x => x.id === id); return c ? fmt(c.a) + figBtns(c, 'a', true) + (c.src ? `<div class="src">${esc(c.src)}</div>` : '') : ''; };
async function rpLoad() {
  if (DEMO) return local.get('qrocrine_reports', []).slice().reverse();
  const { data, error } = await sb.from('reports').select('id,item_id,motif,body,done,created_at').order('created_at', { ascending: false }).limit(1000);
  if (error) throw error; return data;
}
async function rpSet(id, patch) {
  if (DEMO) { const R = local.get('qrocrine_reports', []); const i = R.findIndex(x => x.id === id); if (i >= 0) { if (patch === null) R.splice(i, 1); else Object.assign(R[i], patch); } local.set('qrocrine_reports', R); return; }
  const q = patch === null ? sb.from('reports').delete().eq('id', id) : sb.from('reports').update(patch).eq('id', id);
  const { error } = await q; if (error) throw error;
}
async function vReports() {
  if (!ADMIN) { app.innerHTML = `<div class="card tile empty"><h2 style="margin:0">Page réservée</h2><p class="muted" style="margin:0">Seule l'administratrice du site peut lire les signalements.</p><div class="cta" style="justify-content:flex-start"><a class="btn" href="#/profil">Retour au profil</a></div></div>`; return; }
  app.innerHTML = `<a class="back" href="#/profil">← Profil</a><h2>Signalements</h2><div id="rpL"><div class="spin" role="status" aria-label="Chargement"></div></div>`;
  let L; try { L = await rpLoad(); } catch (e) { if (location.hash !== '#/signalements') return; $('rpL').innerHTML = `<div class="card tile empty"><p class="muted" style="margin:0">Impossible de charger les signalements. Vérifie ta connexion puis réessaie.</p><div class="cta" style="justify-content:flex-start"><button class="btn" type="button" id="rpR">Réessayer</button></div></div>`; $('rpR').onclick = vReports; return; }
  if (location.hash !== '#/signalements') return;
  const draw = () => {
    const nT = L.filter(r => !r.done).length, nD = L.length - nT, S = L.filter(r => rpF === 'all' || (rpF === 'todo' ? !r.done : r.done));
    $('rpL').innerHTML = `<div class="seg" id="rpS" style="margin-bottom:12px">${[['todo', `À traiter (${nT})`], ['done', `Traités (${nD})`], ['all', 'Tous']].map(([k, l]) => `<button type="button" data-k="${k}" class="${rpF === k ? 'on' : ''}" aria-pressed="${rpF === k}">${l}</button>`).join('')}</div>`
      + (S.length ? S.map(r => `<div class="card rp${r.done ? ' done' : ''}" data-id="${r.id}"><div class="rp-h"><span class="tag">${esc(r.motif)}</span><span class="muted sm">${fmtDate(r.created_at)}</span></div>
        <div class="muted sm rp-l">${esc(itemLab(r.item_id))}</div><div class="rp-q">${qhtml(itemQ(r.item_id))}</div>
        ${r.body ? `<div class="rp-b">${esc(r.body).replace(/\n/g, '<br>')}</div>` : '<div class="muted sm">Sans précision.</div>'}
        <details class="rp-a"><summary>Voir la réponse actuelle</summary><div class="ansd">${itemA(r.item_id)}</div></details>
        <div class="rp-x"><button type="button" class="btn${r.done ? '' : ' pri'} rp-d">${r.done ? 'Remettre à traiter' : 'Marquer comme traité'}</button><button type="button" class="btn ghost rp-del">Supprimer</button></div></div>`).join('')
        : `<div class="card tile empty"><p class="muted" style="margin:0">${rpF === 'todo' ? 'Aucun signalement à traiter.' : rpF === 'done' ? 'Aucun signalement traité.' : 'Aucun signalement pour l\'instant.'}</p></div>`);
    $('rpS').querySelectorAll('button').forEach(b => b.onclick = () => { rpF = b.dataset.k; draw(); });
    $('rpL').querySelectorAll('.rp').forEach(el => {
      const id = +el.dataset.id, r = L.find(x => +x.id === id);
      el.querySelector('.rp-d').onclick = async e => { e.target.disabled = true; try { await rpSet(id, { done: !r.done }); r.done = !r.done; toast(r.done ? 'Signalement traité' : 'Signalement remis à traiter'); draw(); } catch (x) { e.target.disabled = false; toast('Modification impossible'); } };
      el.querySelector('.rp-del').onclick = async e => { if (e.target.dataset.c !== '1') { e.target.dataset.c = '1'; e.target.textContent = 'Confirmer la suppression'; e.target.classList.remove('ghost'); return; }
        e.target.disabled = true; try { await rpSet(id, null); L = L.filter(x => +x.id !== id); toast('Signalement supprimé'); draw(); } catch (x) { e.target.disabled = false; toast('Suppression impossible'); } };
    });
  };
  draw();
}
function favList(ids) {
  const fq = ids.filter(id => !id.startsWith('d:') && !QIDS.has(id)).sort((a, b) => CARDS.findIndex(c => c.id === a) - CARDS.findIndex(c => c.id === b));
  const fm = ids.filter(id => QIDS.has(id)).sort((a, b) => QCMS.findIndex(c => c.id === a) - QCMS.findIndex(c => c.id === b));
  const fd = ids.filter(id => id.startsWith('d:'));
  const row = id => { const n = notes[id], d = id.startsWith('d:'), m = QIDS.has(id), c = d ? CASES.find(x => x.id === id.split(':')[1]) : m ? QCMS.find(x => x.id === id) : CARDS.find(x => x.id === id); if (!c) return '';
    const lab = d ? `Dossier · ${esc(c.title)} · question ${+id.split(':')[2] + 1}` : m ? `QCM · ${esc(c.cn)}` : `QROC · ${esc(c.cn)}`;
    return `<div class="fv"><div class="fv-h"><span class="muted">${n.fav ? '♥ ' : ''}${lab}</span><button type="button" class="btn fv-o" data-id="${esc(id)}">Ouvrir</button></div><div class="fv-q">${esc(itemQ(id).slice(0, 180))}${itemQ(id).length > 180 ? '…' : ''}</div>${n.body ? `<div class="fv-n">${esc(n.body).replace(/\n/g, '<br>')}</div>` : ''}</div>`; };
  return (fq.filter(id => notes[id].fav).length ? `<div class="cta" style="justify-content:flex-start;margin-bottom:4px"><button class="btn pri" type="button" id="fvAll">Réviser mes QROC favorites (${fq.filter(id => notes[id].fav).length})</button></div>` : '') + fq.map(row).join('') + (fm.filter(id => notes[id].fav).length ? `<div class="cta" style="justify-content:flex-start;margin:8px 0 4px"><button class="btn" type="button" id="fvAllM">Réviser mes QCM favoris (${fm.filter(id => notes[id].fav).length})</button></div>` : '') + fm.map(row).join('') + fd.map(row).join('');
}
function bindFavList(root) {
  const all = $('fvAll'); if (all) all.onclick = () => { local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { spe: 'all', year: 'all', cours: [], star: 'all', status: 'fav', pos: 0, retry: null })); go('cartes'); };
  const allM = $('fvAllM'); if (allM) allM.onclick = () => { local.set('qrocrine_qcm_state', Object.assign(local.get('qrocrine_qcm_state', {}), { spe: 'all', year: 'all', cours: [], star: 'all', status: 'fav', kind: 'all', pos: 0, retry: null })); go('qcm'); };
  root.querySelectorAll('.fv-o').forEach(b => b.onclick = () => {
    const id = b.dataset.id;
    if (id.startsWith('d:')) { sessionStorage.setItem('qrocrine_focus', id); location.hash = '#/dossier/' + id.split(':')[1]; return; }
    if (QIDS.has(id)) { const idm = Object.keys(notes).filter(x => QIDS.has(x) && notes[x] && (notes[x].fav || notes[x].body) && idInScope(x)).sort((a, c) => QCMS.findIndex(o => o.id === a) - QCMS.findIndex(o => o.id === c));
      local.set('qrocrine_qcm_state', Object.assign(local.get('qrocrine_qcm_state', {}), { retry: idm, rlab: 'Mes favoris', pos: Math.max(0, idm.indexOf(id)) })); mKeep = true; go('qcm'); return; }
    const ids = Object.keys(notes).filter(x => !x.startsWith('d:') && notes[x] && (notes[x].fav || notes[x].body) && idInScope(x)).sort((a, c) => CARDS.findIndex(o => o.id === a) - CARDS.findIndex(o => o.id === c));
    local.set('qrocrine_cards_state', Object.assign(local.get('qrocrine_cards_state', {}), { retry: ids, rlab: 'Mes favoris', pos: Math.max(0, ids.indexOf(id)) })); keepRetry = true; go('cartes');
  });
}


/* ───────── Outils : calculateurs ───────── */
const num = v => { const x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : NaN; };
const nf = (x, d = 1) => isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d }) : '—';
const KD = [['g', 'v', 'o'], ['g', 'v', 'o'], ['v', 'o', 'r'], ['o', 'r', 'r'], ['r', 'r', 'r'], ['r', 'r', 'r']];
const KDL = { g: 'risque faible', v: 'risque modérément augmenté', o: 'risque élevé', r: 'risque très élevé' };
const CALCS = [
 { grp: 'Urgences métaboliques', id: 'ta', t: 'Trou anionique', f: 'TA = Na⁺ − (Cl⁻ + HCO₃⁻)',
   ins: [['na', 'Na⁺', ['mmol/L']], ['cl', 'Cl⁻', ['mmol/L']], ['hco', 'HCO₃⁻', ['mmol/L']]],
   run: v => { const r = v.na - (v.cl + v.hco); if (!isFinite(r)) return null;
     return { r: `${nf(r)} <small>mmol/L</small>`, l: r > 12 ? 'hi' : 'ok', i: r > 12 ? '<b>Élevé (> 12)</b> : acidose métabolique à trou anionique élevé (corps cétoniques, lactates…).' : 'Normal (≤ 12 mmol/L).' }; } },
 { grp: 'Urgences métaboliques', id: 'osm', t: 'Osmolalité plasmatique calculée', f: 'Efficace = 2 × Na⁺ + glycémie (mmol/L) · Totale = efficace + urée (mmol/L) · glycémie g/L × 5,55 ; urée g/L × 16,6',
   ins: [['na', 'Na⁺', ['mmol/L']], ['gly', 'Glycémie', ['g/L', 'mmol/L']], ['ur', 'Urée (facultatif)', ['g/L', 'mmol/L']]],
   run: (v, u) => { const g = u.gly === 'g/L' ? v.gly * 5.55 : v.gly; const ef = 2 * v.na + g; if (!isFinite(ef)) return null;
     const ur = isFinite(v.ur) ? (u.ur === 'g/L' ? v.ur * 16.6 : v.ur) : NaN, to = ef + ur;
     return { r: `${nf(ef, 0)} <small>mOsm/kg (efficace)</small>${isFinite(to) ? `<div class="c-r2">Totale : ${nf(to, 0)} mOsm/kg</div>` : ''}`, l: ef > 320 ? 'hi' : 'ok',
       i: ef > 320 ? '<b>État hyperosmolaire</b> : osmolalité efficace > 320 mOsm/kg.' : 'Pas d\'hyperosmolarité : osmolalité efficace ≤ 320 mOsm/kg.' }; } },
 { grp: 'Urgences métaboliques', id: 'nac', t: 'Natrémie corrigée', f: 'Na⁺ corrigée = Na⁺ mesurée + 1,6 × (glycémie en g/L − 1)',
   ins: [['na', 'Na⁺ mesurée', ['mmol/L']], ['gly', 'Glycémie', ['g/L', 'mmol/L']]],
   run: (v, u) => { const g = u.gly === 'g/L' ? v.gly : v.gly / 5.55; const r = v.na + 1.6 * (g - 1); if (!isFinite(r)) return null;
     return { r: `${nf(r)} <small>mmol/L</small>`, l: r < 135 || r > 145 ? 'hi' : 'ok', i: r < 135 ? '<b>Hyponatrémie vraie</b> (natrémie corrigée < 135).' : r > 145 ? '<b>Hypernatrémie</b> (> 145) : déshydratation intracellulaire.' : (v.na < 135 ? 'Natrémie corrigée normale (135–145) : l\'hyponatrémie mesurée est liée à l\'hyperglycémie (pseudo-hyponatrémie de dilution).' : 'Natrémie corrigée normale (135–145).') }; } },
 { grp: 'Insuline et nutrition', id: 'ins', t: 'Dose d\'insuline', f: 'Ratio insuline/glucides = 500 / DTQ · Facteur de sensibilité = 1 800 / DTQ (mg/dL par UI) · Bolus = glucides / ratio + (glycémie − cible) / FS',
   ins: [['pds', 'Poids', ['kg']], ['dtq', 'Dose totale journalière (si connue)', ['UI/j']], ['ukg', 'Sinon : dose estimée', ['UI/kg/j']], ['glu', 'Glucides du repas', ['g']], ['gly', 'Glycémie avant le repas', ['g/L']], ['cib', 'Cible', ['g/L']]],
   def: { ukg: '0,5', cib: '1,20' },
   run: v => { const dtq = isFinite(v.dtq) && v.dtq > 0 ? v.dtq : (v.pds > 0 && v.ukg > 0 ? v.pds * v.ukg : NaN); if (!isFinite(dtq)) return null;
     const ra = 500 / dtq, fs = 1800 / dtq, fsg = fs / 100;
     const br = isFinite(v.glu) && v.glu > 0 ? v.glu / ra : NaN, bc = isFinite(v.gly) && isFinite(v.cib) ? Math.max(0, (v.gly - v.cib) / fsg) : NaN;
     const tot = (isFinite(br) ? br : 0) + (isFinite(bc) ? bc : 0), r05 = x => Math.round(x * 2) / 2;
     return { r: `<div class="c-kv"><span>DTQ</span><b>${nf(dtq)} UI/j</b>${!(v.dtq > 0) ? '<em>estimée</em>' : ''}<span>Ratio</span><b>1 UI pour ${nf(ra)} g</b><span>Sensibilité</span><b>1 UI ↓ ${nf(fs, 0)} mg/dL (${nf(fsg, 2)} g/L)</b>${isFinite(br) ? `<span>Bolus repas</span><b>${nf(br)} UI</b>` : ''}${isFinite(bc) ? `<span>Correction</span><b>${nf(bc)} UI</b>` : ''}${isFinite(br) || isFinite(bc) ? `<span>Total proposé</span><b class="c-tot">${nf(r05(tot))} UI</b>` : ''}</div>`,
       l: 'n', i: 'À adapter à l\'activité physique et à l\'autosurveillance.' }; } },
 { grp: 'Insuline et nutrition', id: 'cg', t: 'Charge glycémique', f: 'CG = glucides disponibles (g) × IG / 100',
   ins: [['glu', 'Glucides disponibles', ['g']], ['ig', 'Index glycémique', ['']]],
   run: v => { const r = v.glu * v.ig / 100; if (!isFinite(r)) return null;
     return { r: nf(r), l: r >= 20 ? 'hi' : r > 10 ? 'mid' : 'ok', i: r >= 20 ? '<b>Charge glycémique élevée</b> (≥ 20).' : r > 10 ? 'Charge glycémique <b>modérée</b> (11–19).' : 'Charge glycémique <b>faible</b> (≤ 10).' }; } },
 { grp: 'Rein, foie, poids', id: 'dfg', t: 'DFGe (CKD-EPI 2021) et stade KDIGO', f: 'DFGe = 142 × min(Scr/κ ; 1)^α × max(Scr/κ ; 1)^−1,200 × 0,9938^âge × 1,012 (femme) · κ = 0,7 (F) / 0,9 (H) · α = −0,241 (F) / −0,302 (H) · Scr en mg/dL',
   ins: [['cr', 'Créatinine', ['mg/L', 'µmol/L', 'mg/dL']], ['age', 'Âge', ['ans']], ['sx', 'Sexe', null, ['Femme', 'Homme']], ['rac', 'RAC (facultatif)', ['mg/g', 'mg/mmol']]],
   run: (v, u) => { const scr = u.cr === 'mg/L' ? v.cr / 10 : u.cr === 'µmol/L' ? v.cr / 88.4 : v.cr; if (!(scr > 0) || !(v.age > 0)) return null;
     const F = u.sx !== 'Homme', k = F ? 0.7 : 0.9, a = F ? -0.241 : -0.302;
     const e = 142 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, v.age) * (F ? 1.012 : 1);
     const gi = e >= 90 ? 0 : e >= 60 ? 1 : e >= 45 ? 2 : e >= 30 ? 3 : e >= 15 ? 4 : 5, G = ['G1', 'G2', 'G3a', 'G3b', 'G4', 'G5'][gi];
     const rac = isFinite(v.rac) ? (u.rac === 'mg/mmol' ? v.rac * 8.84 : v.rac) : NaN, ai = isFinite(rac) ? (rac < 30 ? 0 : rac <= 300 ? 1 : 2) : -1;
     const grid = `<div class="kd" role="img" aria-label="Carte de risque KDIGO"><span></span>${['A1', 'A2', 'A3'].map(x => `<span class="kd-h">${x}</span>`).join('')}${KD.map((row, i) => `<span class="kd-h">${['G1', 'G2', 'G3a', 'G3b', 'G4', 'G5'][i]}</span>${row.map((c, j) => `<span class="kd-c kd-${c}${i === gi && j === ai ? ' on' : ''}${i === gi && ai < 0 ? ' row' : ''}"></span>`).join('')}`).join('')}</div>`;
     const lv = ai >= 0 ? KD[gi][ai] : null;
     return { r: `${nf(e, 0)} <small>mL/min/1,73 m²</small><div class="c-r2">Stade <b>${G}${ai >= 0 ? ' ' + ['A1', 'A2', 'A3'][ai] : ''}</b>${lv ? ` · ${KDL[lv]}` : ''}</div>${grid}`,
       l: lv ? { g: 'ok', v: 'mid', o: 'hi', r: 'bad' }[lv] : (gi >= 2 ? 'hi' : 'ok'),
       i: `G1 ≥ 90 · G2 60–89 · G3a 45–59 · G3b 30–44 · G4 15–29 · G5 < 15. A1 < 30 · A2 30–300 · A3 > 300 mg/g.${ai < 0 ? ' Ajoute le RAC pour situer le patient sur la carte.' : ''}` }; } },
 { grp: 'Rein, foie, poids', id: 'fib', t: 'FIB-4', f: 'FIB-4 = (âge × ASAT) / (plaquettes en G/L × √ALAT)',
   ins: [['age', 'Âge', ['ans']], ['asat', 'ASAT', ['UI/L']], ['alat', 'ALAT', ['UI/L']], ['pl', 'Plaquettes', ['G/L', '/mm³']]],
   run: (v, u) => { const pl = u.pl === '/mm³' ? v.pl / 1000 : v.pl; const r = v.age * v.asat / (pl * Math.sqrt(v.alat)); if (!isFinite(r) || !(pl > 0)) return null;
     return { r: nf(r, 2), l: r > 2.67 ? 'bad' : r >= 1.3 ? 'mid' : 'ok',
       i: r > 2.67 ? '<b>> 2,67 : risque élevé de fibrose avancée</b> → avis hépatologique (+ élastométrie).' : r >= 1.3 ? '<b>1,3–2,67 : zone intermédiaire</b> → élastométrie (VCTE/FibroScan).' : '<b>< 1,3 : risque faible</b> de fibrose avancée → refaire le FIB-4 dans 1 à 3 ans.' }; } },
 { grp: 'Rein, foie, poids', id: 'imc', t: 'IMC et classe d\'obésité', f: 'IMC = poids (kg) / taille² (m)',
   ins: [['pds', 'Poids', ['kg']], ['tl', 'Taille', ['m', 'cm']]],
   run: (v, u) => { const t = u.tl === 'cm' ? v.tl / 100 : v.tl; const r = v.pds / (t * t); if (!isFinite(r) || !(t > 0)) return null;
     const c = r < 18.5 ? ['Maigreur', 'mid'] : r < 25 ? ['Corpulence normale', 'ok'] : r < 30 ? ['Surpoids', 'mid'] : r < 35 ? ['Obésité classe I', 'hi'] : r < 40 ? ['Obésité classe II', 'hi'] : ['Obésité classe III (≥ 40)', 'bad'];
     return { r: `${nf(r)} <small>kg/m²</small>`, l: c[1], i: `<b>${c[0]}</b> · Maigreur < 18,5 · Normal 18,5–24,9 · Surpoids 25–29,9 · Obésité I 30–34,9 · II 35–39,9 · III ≥ 40.` }; } }
];
function vTools() {
  const grps = [...new Set(CALCS.map(c => c.grp))];
  app.innerHTML = `<h2>Outils</h2><p class="muted" style="margin-top:-4px">Calculateurs cliniques. Saisis les valeurs du patient : le résultat et son interprétation s'affichent tout de suite. Rien n'est enregistré.</p>
  <div class="chips" id="tNav">${grps.map((g, i) => `<button class="chip" data-i="${i}">${esc(g)}</button>`).join('')}</div>` +
  grps.map((g, gi) => `<div class="sect" id="tg${gi}">${esc(g)}</div><div class="tgrid">${CALCS.filter(c => c.grp === g).map(c => `<div class="card calc" data-c="${c.id}"><h3>${esc(c.t)}</h3>
   <div class="cin">${c.ins.map(([k, lab, units, opts]) => opts ? `<label class="cfld"><span>${esc(lab)}</span><select data-k="${k}" data-u="1">${opts.map(o => `<option>${o}</option>`).join('')}</select></label>`
     : `<label class="cfld"><span>${esc(lab)}</span><span class="cio"><input inputmode="decimal" autocomplete="off" data-k="${k}" value="${esc((c.def || {})[k] || '')}">${units.length > 1 ? `<select data-u="${k}" aria-label="Unité">${units.map(x => `<option>${x}</option>`).join('')}</select>` : units[0] ? `<em>${units[0]}</em>` : ''}</span></label>`).join('')}</div>
   <div class="cout" aria-live="polite"><div class="c-r muted">Résultat</div><div class="c-i"></div></div><div class="cf">${esc(c.f)}</div></div>`).join('')}</div>`).join('');
  app.querySelectorAll('#tNav .chip').forEach(b => b.onclick = () => $('tg' + b.dataset.i).scrollIntoView({ behavior: 'smooth', block: 'start' }));
  app.querySelectorAll('.calc').forEach(el => {
    const c = CALCS.find(x => x.id === el.dataset.c);
    const up = () => {
      const v = {}, u = {};
      el.querySelectorAll('input[data-k]').forEach(i => v[i.dataset.k] = num(i.value));
      el.querySelectorAll('select[data-u]').forEach(s => { if (s.dataset.u === '1') u[s.dataset.k] = s.value; else u[s.dataset.u] = s.value; });
      let r = null; try { r = c.run(v, u); } catch (e) { r = null; }
      const o = el.querySelector('.cout');
      o.className = 'cout' + (r ? ' lv-' + r.l : '');
      o.innerHTML = r ? `<div class="c-r">${r.r}</div><div class="c-i">${r.i}</div>` : '<div class="c-r muted">Résultat</div><div class="c-i muted">Complète les champs.</div>';
    };
    el.querySelectorAll('input,select').forEach(i => { i.oninput = up; i.onchange = up; }); up();
  });
}

/* ───────── Fiches : ouvertes dans l'appli, même sans connexion ─────────
   Sur iPhone, une appli installée ouvre les liens dans une fenêtre Safari à part, qui n'a pas les fichiers enregistrés.
   La fiche s'ouvre donc ici : les PDF sont dessinés page par page (PDF.js), la page HTML s'affiche telle quelle. */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
let pdfLib = null;
async function pdfLoad() {
  if (pdfLib) return pdfLib;
  const [L, W] = await Promise.all([import(PDFJS + 'pdf.min.mjs'), import(PDFJS + 'pdf.worker.min.mjs')]);
  globalThis.pdfjsWorker = { WorkerMessageHandler: W.WorkerMessageHandler }; // lecture dans la page, sans fichier « worker » séparé
  L.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  return (pdfLib = L);
}
let fvPrev = null, fvDoc = null;
function fvClose() { const o = $('fv'); if (!o) return; o.remove(); document.documentElement.classList.remove('fiv-on'); document.removeEventListener('keydown', fvKey); if (fvDoc) { try { fvDoc.destroy(); } catch (e) { } fvDoc = null; } if (fvPrev && fvPrev.focus) fvPrev.focus({ preventScroll: true }); }
function fvKey(e) { if (e.key === 'Escape') fvClose(); }
async function fvOpen(href, title) {
  fvClose(); fvPrev = document.activeElement;
  const o = document.createElement('div'); o.id = 'fv'; o.className = 'fiv'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title || 'Fiche');
  o.innerHTML = `<div class="fiv-h"><button type="button" class="fiv-x" aria-label="Fermer la fiche">✕</button><b>${esc(title || 'Fiche')}</b><a class="fiv-dl" href="${esc(href)}" download="${esc(fiName(href))}" aria-label="Télécharger la fiche" title="Télécharger la fiche"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg></a><span class="fiv-z" hidden><button type="button" data-z="-1" aria-label="Réduire">−</button><button type="button" data-z="1" aria-label="Agrandir">+</button></span></div><div class="fiv-b" id="fvB"><div class="spin" role="status" aria-label="Chargement"></div></div>`;
  document.body.appendChild(o); document.documentElement.classList.add('fiv-on');
  o.querySelector('.fiv-x').onclick = fvClose; document.addEventListener('keydown', fvKey); o.querySelector('.fiv-x').focus({ preventScroll: true });
  const B = $('fvB');
  if (!/\.pdf$/i.test(href)) { B.innerHTML = `<iframe class="fiv-f" src="${esc(href)}" title="${esc(title || 'Fiche')}"></iframe>`; const f = B.querySelector('iframe'); f.addEventListener('load', () => { try { if (window.qrProtect) window.qrProtect(f.contentDocument); } catch (e) { } }); return; }
  try {
    const L = await pdfLoad(); if (!$('fv')) return;
    const res = await fetch(href); if (!res.ok) throw new Error('fiche');
    const doc = await L.getDocument({ data: new Uint8Array(await res.arrayBuffer()), isEvalSupported: false }).promise; if (!$('fv')) { doc.destroy(); return; }
    fvDoc = doc; B.innerHTML = ''; B.classList.add('pdf');
    const W = Math.min(B.clientWidth - 16, 900), dpr = Math.min(window.devicePixelRatio || 1, 2.5), ZS = [1, 1.5, 2, 3]; let zi = 0;
    const io = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; io.unobserve(en.target); drawPg(en.target); }), { root: B, rootMargin: '600px 600px' });
    async function drawPg(c) {
      // netteté selon le zoom, sans dépasser la mémoire d'image d'un iPhone (≈ 12 millions de points par page)
      try { const pg = await doc.getPage(+c.dataset.p), v0 = pg.getViewport({ scale: 1 }); let s = (W * ZS[zi] / v0.width) * dpr;
        s = Math.min(s, Math.sqrt(12e6 / (v0.width * v0.height))); const v = pg.getViewport({ scale: s });
        c.width = Math.floor(v.width); c.height = Math.floor(v.height);
        await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; c.classList.add('ok'); } catch (e) { }
    }
    const p1 = await doc.getPage(1), r = p1.getViewport({ scale: 1 });
    for (let i = 1; i <= doc.numPages; i++) {
      const c = document.createElement('canvas'); c.className = 'fiv-p'; c.dataset.p = i; c.setAttribute('aria-label', `Page ${i} sur ${doc.numPages}`);
      c.style.aspectRatio = `${r.width} / ${r.height}`; c.style.width = W + 'px'; B.appendChild(c); io.observe(c);
    }
    const zb = o.querySelector('.fiv-z'); zb.hidden = false;
    const zUp = () => { zb.children[0].disabled = zi === 0; zb.children[1].disabled = zi === ZS.length - 1; };
    zUp(); zb.onclick = e => { const b = e.target.closest('[data-z]'); if (!b) return; const n = Math.max(0, Math.min(ZS.length - 1, zi + +b.dataset.z)); if (n === zi) return;
      const cx = (B.scrollLeft + B.clientWidth / 2) / B.scrollWidth, cy = (B.scrollTop + B.clientHeight / 2) / B.scrollHeight; zi = n; zUp();
      B.classList.toggle('zm', zi > 0); B.querySelectorAll('canvas').forEach(c => { c.style.width = (W * ZS[zi]) + 'px'; c.classList.remove('ok'); io.unobserve(c); io.observe(c); });
      B.scrollLeft = cx * B.scrollWidth - B.clientWidth / 2; B.scrollTop = cy * B.scrollHeight - B.clientHeight / 2; };
  } catch (e) {
    if (!$('fv')) return;
    B.innerHTML = `<div class="card tile empty" style="margin:16px"><p style="margin:0">${navigator.onLine ? 'Cette fiche ne s\'affiche pas ici.' : 'Cette fiche n\'est pas encore enregistrée sur ce téléphone. Ouvre-la une fois avec du réseau : elle restera disponible ensuite.'}</p>${navigator.onLine ? `<div class="cta" style="justify-content:flex-start"><a class="btn pri" href="${esc(href)}" target="_blank" rel="noopener">Ouvrir la fiche</a></div>` : ''}</div>`;
  }
}
document.addEventListener('click', e => {
  const l = e.target.closest && e.target.closest('a.fiche[href]'); if (!l || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); e.stopPropagation(); fvOpen(l.getAttribute('href'), (l.textContent || '').trim());
}, true);

/* ───────── Installer l'appli : gratuit, sans App Store ni Play Store ─────────
   iPhone et iPad : Partager → Sur l'écran d'accueil → Ajouter (carte illustrée, montrée une fois, retrouvable dans Paramètres).
   Android et ordinateur : bouton « Installer » du navigateur (événement beforeinstallprompt). */
let instEv = null;
const isMob = () => isIOS() || /Android/i.test(navigator.userAgent);
const iosOther = () => /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
const isAnd = () => /Android/i.test(navigator.userAgent) && !isIOS();
const instCan = () => !standalone() && (isIOS() || isAnd() || !!instEv);
/* Appli Android (fichier .apk publié sur GitHub, hors Play Store) : lien stable vers la dernière version */
const APK = 'https://github.com/qrocrine/qrocrine.github.io/releases/latest/download/QROCrine.apk';
const apkSteps = () => `<ol class="inst-s"><li><span><b>Télécharge</b> le fichier QROCrine.apk.<br><span class="muted sm">Si Chrome prévient que ce type de fichier peut être dangereux, touche <b>Télécharger quand même</b>.</span></span></li>
  <li><span><b>Ouvre-le</b> depuis la notification ou tes Téléchargements. Si Android le demande, touche <b>Paramètres</b> et active <b>Autoriser cette source</b>, puis reviens.</span></li>
  <li><span>Touche <b>Installer</b>, puis <b>Ouvrir</b>.<br><span class="muted sm">Si Play Protect affiche « Appli inconnue », touche <b>Plus de détails</b> puis <b>Installer quand même</b>.</span></span></li></ol>
  <div class="muted sm">Ensuite, connecte-toi une fois avec internet : l'appli garde ta session, tes questions, les fiches et les figures, même sans connexion.</div>`;
const apkBtn = (big) => `<a class="btn pri${big ? ' big' : ''}" id="apkD" href="${APK}" rel="noopener">Télécharger l'appli Android</a>`;
const SVI = { share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M8.5 10H6.5a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5h-2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>' };
function instBlk() {
  if (window.QROCRINE_APP === 'android') { const v = (navigator.userAgent.match(/QROCrineAndroid\/([\d.]+)/) || [])[1];
    return `<div><b>Appli Android QROCrine${v ? ' ' + esc(v) : ''}</b></div><div class="muted sm">Les questions et le contenu se mettent à jour tout seuls. Si une nouvelle version de l'appli est annoncée, télécharge-la ici : elle s'installe par-dessus, sans perdre ta progression.</div><div class="cta" style="justify-content:flex-start"><a class="btn" href="${APK}" rel="noopener">Télécharger la dernière version</a></div>`; }
  if (standalone()) return '<div><b>QROCrine est installée sur cet appareil.</b></div><div class="muted sm">Elle s\'ouvre depuis son icône, en plein écran. Les questions restent disponibles sans connexion ; ta progression se synchronise dès que le réseau revient.</div>';
  const why = '<div class="muted sm">Gratuit, sans App Store ni Play Store : une icône sur ton écran d\'accueil, QROCrine en plein écran, et les questions même sans connexion.</div>';
  if (isIOS()) return `<div><b>Installer l'appli sur ton ${/iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : 'iPhone'}</b></div>${why}<div class="cta" style="justify-content:flex-start"><button class="btn pri" type="button" id="instO">Voir comment faire</button></div>`;
  if (isAnd()) return `<div><b>Installer l'appli Android</b></div><div class="muted sm">Gratuite, hors Play Store : QROCrine en plein écran depuis son icône, et les questions même sans connexion. Une nouvelle version s'installe par-dessus, sans perdre ta progression.</div><div class="cta" style="justify-content:flex-start">${apkBtn()}</div>${apkSteps()}${instEv ? '<div class="muted sm">Ou, sans rien télécharger, la version web :</div><div class="cta" style="justify-content:flex-start;margin-top:0"><button class="btn" type="button" id="instO">Installer la version web</button></div>' : ''}`;
  if (instEv) return `<div><b>Installer l'appli</b></div>${why}<div class="cta" style="justify-content:flex-start"><button class="btn pri" type="button" id="instO">Installer</button></div>`;
  return `<div><b>Installer l'appli</b></div>${why}<div class="muted sm">Dans le menu du navigateur (⋮ ou ☰), choisis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.</div>`;
}
function instBind() { const b = $('instO'); if (b) b.onclick = () => isIOS() ? instSheet() : instPrompt(); const d = $('apkD'); if (d) d.onclick = () => local.set('qrocrine_inst', 1); }
function instRefresh() { const b = $('instB'); if (b) { b.innerHTML = instBlk(); instBind(); } }
async function instPrompt() {
  if (!instEv) return; const ev = instEv; instClose();
  try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') instEv = null; } catch (e) { }
  local.set('qrocrine_inst', 1); instRefresh();
}
let instFocus = null;
function instClose() { const o = $('inst'); if (!o) return; o.remove(); document.removeEventListener('keydown', instKey); if (instFocus && instFocus.focus) instFocus.focus(); }
function instKey(e) { if (e.key === 'Escape') instClose(); }
function instSheet() {
  if ($('inst') || !instCan()) return; local.set('qrocrine_inst', 1);
  const ios = isIOS(), o = document.createElement('div');
  o.id = 'inst'; o.className = 'inst'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'instT');
  const s1 = iosOther() ? 'Touche <b>Partager</b>, en haut à droite à côté de l\'adresse.' : 'Touche <b>Partager</b>, en bas de Safari.<br><span class="muted sm">Si tu ne le vois pas : touche d\'abord <b>⋯</b> en bas à droite.</span>';
  o.innerHTML = `<div class="card inst-in"><button type="button" class="inst-x" aria-label="Fermer">✕</button>
   <div class="inst-h"><img src="icon-192.png" alt=""><div><b id="instT">Installer l'appli QROCrine</b><span class="muted sm">${isAnd() ? 'Gratuite, hors Play Store' : 'Gratuit, sans App Store'} : une icône sur ton écran d'accueil, en plein écran, et les questions même sans connexion.</span></div></div>
   ${ios ? `<ol class="inst-s"><li><span class="inst-i">${SVI.share}</span><span>${s1}</span></li>
     <li><span class="inst-i">${SVI.plus}</span><span>Choisis <b>Sur l'écran d'accueil</b>.<br><span class="muted sm">Fais défiler la liste vers le bas si besoin.</span></span></li>
     <li><span class="inst-i inst-t">Ajouter</span><span>Touche <b>Ajouter</b> en haut à droite.<br><span class="muted sm">Laisse « Ouvrir comme app web » activé s'il apparaît.</span></span></li></ol>
     <div class="muted sm">Ensuite, ouvre QROCrine depuis sa nouvelle icône et connecte-toi une fois, avec du réseau : l'appli garde ensuite ta session et tes questions, même hors connexion. Tu retrouves ces étapes dans Paramètres.</div>
     <div class="cta"><button class="btn" type="button" id="instL">Plus tard</button></div>`
   : isAnd() ? `${apkSteps()}<div class="cta">${apkBtn(true)}<button class="btn" type="button" id="instL">Plus tard</button></div><div class="muted sm" style="margin-top:8px">Tu retrouves ce bouton et ces étapes dans Paramètres.</div>`
   : `<div class="cta"><button class="btn pri big" type="button" id="instG">Installer</button><button class="btn" type="button" id="instL">Plus tard</button></div><div class="muted sm" style="margin-top:8px">Tu retrouves ce bouton dans Paramètres.</div>`}</div>`;
  instFocus = document.activeElement; document.body.appendChild(o);
  o.onclick = e => { if (e.target === o) instClose(); };
  o.querySelector('.inst-x').onclick = instClose; $('instL').onclick = instClose;
  const g = $('instG'); if (g) g.onclick = instPrompt;
  const d = $('apkD'); if (d) d.onclick = () => local.set('qrocrine_inst', 1);
  document.addEventListener('keydown', instKey); o.querySelector('.inst-x').focus({ preventScroll: true });
}
/* montrée une seule fois, sur la page d'accueil ou de présentation, jamais en pleine révision */
let instTo = null;
function instAuto() {
  clearTimeout(instTo); if (local.get('qrocrine_inst', 0) || !isMob() || !instCan()) return;
  instTo = setTimeout(() => { if (/^#?\/?(accueil)?$/.test(location.hash) && !$('upd') && !document.querySelector('.figlb') && instCan() && !local.get('qrocrine_inst', 0)) instSheet(); }, 2500);
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; instRefresh(); instAuto(); });
window.addEventListener('appinstalled', () => { instEv = null; local.set('qrocrine_inst', 1); instClose(); instRefresh(); toast('QROCrine est installée : retrouve-la sur ton écran d\'accueil.', 4000); });

/* ───────── Démarrage ───────── */
readApply();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) window.addEventListener('load', () => {
  navigator.serviceWorker.register('sw.js').catch(() => { });
  /* fiches et figures des dossiers gardées sur l'appareil pour réviser sans connexion (sauf mode économie de données) */
  const sd = navigator.connection && navigator.connection.saveData;
  if (!sd) navigator.serviceWorker.ready.then(r => setTimeout(() => { if (r.active) r.active.postMessage({ type: 'warm' }); }, 8000)).catch(() => { });
});
(async () => {
  const last = local.get('qrocrine_last_user', null), saved = DEMO ? null : (tokUser() || (last && !navigator.onLine ? last : null));
  // réseau lent ou absent : on n'attend pas le serveur si une session est déjà enregistrée sur l'appareil
  try { await Promise.race([ibOnce(), new Promise((_, no) => setTimeout(() => no(new Error('lent')), saved ? 1500 : 12000))]); } catch (e) {
    if (saved) user = user || saved;
    else { app.innerHTML = '<div class="card auth"><h2>Connexion impossible</h2><p class="muted">Le serveur ne répond pas. Vérifie ta connexion internet puis réessaie.</p><div class="cta"><button class="btn pri" type="button" onclick="location.reload()">Réessayer</button></div></div>'; return; }
  }
  if (!DEMO && !user && saved) user = saved;
  if (!DEMO && user && user !== last) local.set('qrocrine_last_user', { id: user.id, email: user.email, user_metadata: user.user_metadata || {} });
  loadLocal(); prefRead(); route(); offUI();
  /* puis synchronisation en arrière-plan ; on redessine seulement les pages de bilan, sans bouger le défilement */
  const h0 = location.hash, u0 = user && user.id;
  if (!DEMO && !sb) { try { await ibOnce(); } catch (e) { } }
  if (u0 && !user) return route();
  try { await loadRemote(); } catch (e) { }
  prefRead();
  const ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
  if (user && user.id === u0 && location.hash === h0 && !typing && /^#?\/?(accueil|stats|profil|dossiers)?$/.test(location.hash)) { const y = scrollY; route(); window.scrollTo(0, y); }
})();
/* Nouvelle version du site ou des questions : proposée, jamais imposée en pleine révision */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'update' || $('upd')) return;
  const b = document.createElement('div'); b.id = 'upd'; b.className = 'card upd'; b.setAttribute('role', 'status');
  b.innerHTML = '<span>Une mise à jour de QROCrine est prête.</span><button class="btn pri" type="button" id="updGo">Actualiser</button><button class="btn" type="button" id="updX" aria-label="Plus tard">Plus tard</button>';
  document.body.appendChild(b); $('updGo').onclick = () => location.reload(); $('updX').onclick = () => b.remove();
});
