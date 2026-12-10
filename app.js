/* QROCrine — application. */
const CFG = window.QROCRINE_CONFIG || {};
const DATA = window.QROCRINE_DATA || { cartes: [], dossiers: [] };
const CARDS = DATA.cartes, CASES = DATA.dossiers;
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;

const MODS = { endo: ['Endocrinologie', 'var(--endo)'], diab: ['Diabétologie', 'var(--diab)'] };
const PROG = DATA.programme || { endo: { 1: [], 2: [] }, diab: { 1: [], 2: [] } };
const YR = y => y === 1 ? '1re année' : '2e année';
function setK(o) { o.m = o.k[0] === 'e' ? 'endo' : 'diab'; o.y = +o.k[1]; o.ci = +o.k.split('-')[1]; o.cn = PROG[o.m][o.y][o.ci]; }
const ordK = o => (o.m === 'endo' ? 0 : 1000) + o.y * 100 + o.ci;
CARDS.forEach(setK);
const THEMES = { endo: ['Puberté et croissance', 'Hypophyse', 'Thyroïde', 'Surrénales', 'Phosphocalcique', 'Gonades'],
  diab: ['Urgences métaboliques', 'Hypoglycémies', 'Formes particulières de diabète', 'Diabète de type 1 au quotidien', 'Diabète de type 2 : prise en charge', 'Complications chroniques', 'Pied diabétique', 'Obésité et risque cardio-métabolique', 'Diabète et grossesse', 'Situations particulières'] };
const thOrd = c => (c.m === 'endo' ? 0 : 100) + Math.max(0, THEMES[c.m].indexOf(c.th));
CASES.forEach((c, i) => c._o = i); CASES.sort((a, b) => thOrd(a) - thOrd(b) || a._o - b._o);
const STARS = n => '★'.repeat(n || 1) + '<span class="off">' + '★'.repeat(3 - (n || 1)) + '</span>';
const qhtml = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

const $ = id => document.getElementById(id);
const app = $('app');
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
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
    if (/^\*\*[^*]+\*\*\s*:?$/.test(l.trim())) { o += '<div class="h">' + inl(l.trim().replace(/^\*\*|\*\*\s*:?$/g, '')) + '</div>'; i++; continue; }
    if (l.trim()) o += '<p>' + inl(l) + '</p>'; i++;
  }
  return o;
}
let tt; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2200); }
const local = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };

/* ───────── Backend : Supabase ou démo ───────── */
let sb = null, user = null, progress = {};
const pkey = () => 'qrocrine_progress_' + (user ? user.id : 'anon');
async function initBackend() {
  if (DEMO) { user = local.get('qrocrine_demo_user', null); return; }
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  const { data } = await sb.auth.getSession();
  user = data.session ? data.session.user : null;
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') { location.hash = '#/nouveau-mdp'; return; }
    const u = session ? session.user : null;
    if ((u && u.id) !== (user && user.id)) { user = u; loadProgress().then(route); }
  });
}
async function loadProgress() {
  progress = user ? local.get(pkey(), {}) : {};
  if (!user || DEMO) return;
  const all = {}; let from = 0;
  while (true) {
    const { data, error } = await sb.from('progress').select('item_id,status').range(from, from + 999);
    if (error) { toast('Progression hors ligne'); return; }
    data.forEach(r => all[r.item_id] = r.status);
    if (data.length < 1000) break; from += 1000;
  }
  progress = all; local.set(pkey(), progress);
}
async function setStatus(id, v) {
  if (v) progress[id] = v; else delete progress[id];
  local.set(pkey(), progress);
  if (DEMO || !user) return;
  const r = v ? await sb.from('progress').upsert({ user_id: user.id, item_id: id, status: v, updated_at: new Date().toISOString() })
    : await sb.from('progress').delete().eq('user_id', user.id).eq('item_id', id);
  if (r.error) toast('Enregistrement impossible, réessaie');
}
async function resetProgress(prefix) {
  const ids = Object.keys(progress).filter(k => prefix === null || (prefix === 'd:' ? k.startsWith('d:') : !k.startsWith('d:')));
  ids.forEach(k => delete progress[k]); local.set(pkey(), progress);
  if (!DEMO && user && ids.length) {
    for (let i = 0; i < ids.length; i += 200) await sb.from('progress').delete().eq('user_id', user.id).in('item_id', ids.slice(i, i + 200));
  }
}
const displayName = () => user ? ((user.user_metadata && user.user_metadata.full_name) || user.name || (user.email || '').split('@')[0]) : '';

/* ───────── Routage ───────── */
const AUTH_ROUTES = ['accueil', 'cartes', 'dossiers', 'dossier', 'profil'];
function route() {
  const h = location.hash.replace(/^#\/?/, ''); const [r, arg] = h.split('/');
  document.body.classList.toggle('authed', !!user);
  $('nav').classList.toggle('hidden', !user); $('tabbar').classList.toggle('hidden', !user);
  document.querySelectorAll('[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === (r === 'dossier' ? 'dossiers' : r)));
  if (!user && AUTH_ROUTES.includes(r)) return go('connexion');
  if (user && (!r || r === 'connexion' || r === 'inscription')) return go('accueil');
  window.scrollTo(0, 0);
  ({ '': vLanding, connexion: vLogin, inscription: vSignup, 'mot-de-passe': vForgot, 'nouveau-mdp': vNewPass,
     accueil: vHome, cartes: vCards, dossiers: vCases, dossier: () => vCase(arg), profil: vProfile }[r] || vLanding)();
}
const go = r => { if (location.hash === '#/' + r) route(); else location.hash = '#/' + r; };
window.addEventListener('hashchange', route);

/* ───────── Pages publiques ───────── */
function vLanding() {
  app.innerHTML = `<section class="hero"><img src="logo.svg" alt="Logo QROCrine">
  <div class="wm"><b>QROC</b><span>rine</span></div><div class="slogan">Endocrino · Diabéto</div>
  <p>Révision en endocrinologie-diabétologie : ${CARDS.length} QROC et ${CASES.length} dossiers cliniques, avec ta progression personnelle sur téléphone et ordinateur.</p>
  <div class="cta"><a class="btn pri big" href="#/inscription">Créer mon compte</a><a class="btn big" href="#/connexion">Se connecter</a></div></section>
  <div class="feats">
   <div class="card feat"><div class="ico">🍪</div><b>Des QROC à croquer</b><span>Une notion par carte, réponse détaillée et source. Rangées par cours du programme, avec une priorité de 1 à 3 étoiles.</span></div>
   <div class="card feat"><div class="ico">🩺</div><b>Des dossiers cliniques</b><span>Des cas cliniques corrigés pas à pas, classés par grands thèmes.</span></div>
   <div class="card feat"><div class="ico">📈</div><b>Ta progression</b><span>Chaque compte garde ses cartes sues et à revoir, synchronisées entre tes appareils.</span></div>
  </div>
  <div class="card free">Gratuit, sans publicité, sans but lucratif : pour le partage de la science entre collègues.</div>`;
}
function authForm(title, fields, btn, extra) {
  return `<div class="card auth">${DEMO ? '<div class="demo">Mode démo : aucun serveur n\'est encore branché. Ton compte et ta progression restent sur cet appareil.</div>' : ''}
  <h2>${title}</h2><form id="f">${fields}<button class="btn pri" type="submit" id="sub">${btn}</button></form><div class="msg" id="msg"></div>${extra || ''}</div>`;
}
const showMsg = (t, ok) => { const m = $('msg'); m.textContent = t; m.className = 'msg on ' + (ok ? 'ok' : 'err'); };
const busy = b => { const s = $('sub'); if (s) s.disabled = b; };
function frErr(e) {
  const m = (e && e.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Confirme d\'abord ton adresse e-mail (lien reçu par mail).';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cet e-mail.';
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
  $('f').onsubmit = async e => {
    e.preventDefault(); if (DEMO) return showMsg('Indisponible en mode démo.');
    busy(true); const { error } = await sb.auth.resetPasswordForEmail($('em').value.trim(), { redirectTo: location.origin + location.pathname });
    busy(false); if (error) return showMsg(frErr(error)); showMsg('Si ce compte existe, un lien vient d\'être envoyé par e-mail.', true);
  };
}
function vNewPass() {
  app.innerHTML = authForm('Nouveau mot de passe', `<label for="pw">Nouveau mot de passe</label><input type="password" id="pw" minlength="6" required>`, 'Enregistrer');
  $('f').onsubmit = async e => {
    e.preventDefault(); if (DEMO) return; busy(true);
    const { error } = await sb.auth.updateUser({ password: $('pw').value }); busy(false);
    if (error) return showMsg(frErr(error)); toast('Mot de passe modifié'); go('accueil');
  };
}

/* ───────── Accueil ───────── */
function counts(items) { let ok = 0, ko = 0; items.forEach(id => { if (progress[id] === 'ok') ok++; else if (progress[id] === 'ko') ko++; }); return { ok, ko, n: items.length }; }
const caseIds = c => c.qs.map((q, j) => `d:${c.id}:${j}`);
function barHTML(c) { return `<div class="bar"><i style="width:${c.ok / c.n * 100}%;background:var(--ok)"></i><i style="width:${c.ko / c.n * 100}%;background:var(--ko)"></i></div>`; }
function vHome() {
  const cc = counts(CARDS.map(c => c.id)), dc = counts(CASES.flatMap(caseIds));
  const mods = Object.keys(MODS).map(m => {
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
  app.innerHTML = `<div class="hello"><img src="logo.svg" alt=""><div><h1 style="margin:0">Bonjour ${esc(displayName())}</h1><div class="muted">Quelques QROC aujourd'hui ?</div></div></div>
  <div class="grid2">
   <div class="card tile"><h3>QROC</h3><div><span class="big">${cc.ok}</span> <span class="muted">/ ${cc.n} sues</span></div>${barHTML(cc)}
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i><b>${cc.ok}</b> sues</span><span><i class="dot" style="background:var(--ko)"></i><b>${cc.ko}</b> à revoir</span><span><b>${cc.n - cc.ok - cc.ko}</b> jamais vues</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/cartes" id="goNew">Continuer</a>${cc.ko ? `<a class="btn" href="#/cartes" id="goKo">Revoir mes ${cc.ko} ratées</a>` : ''}</div></div>
   <div class="card tile"><h3>Dossiers cliniques</h3><div><span class="big">${dc.ok}</span> <span class="muted">/ ${dc.n} questions réussies</span></div>${barHTML(dc)}
    <div class="legend"><span><b>${CASES.filter(c => counts(caseIds(c)).ok + counts(caseIds(c)).ko > 0).length}</b> dossiers commencés sur ${CASES.length}</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/dossiers">Ouvrir les dossiers</a></div></div>
  </div>
  <div class="sect">Progression par module</div><div class="grid2">${mods}</div>`;
  app.querySelectorAll('a.sub').forEach(a => a.onclick = () => { const s = local.get('qrocrine_cards_state', {}); const o = CARDS.find(x => x.k === a.dataset.k);
    local.set('qrocrine_cards_state', Object.assign(s, { spe: o.m, year: String(o.y), cours: [o.k], status: 'all', pos: 0 })); });
  const k = $('goKo'); if (k) k.onclick = () => { const s = local.get('qrocrine_cards_state', {}); local.set('qrocrine_cards_state', Object.assign(s, { status: 'ko', pos: 0 })); };
}

/* ───────── QROC ───────── */
let cs, list = [], open = false, done = false, draft = '';
function vCards() {
  cs = Object.assign({ spe: 'all', year: 'all', cours: 'all', star: 'all', status: 'all', q: '', shuffle: false, seed: 1, write: false, pos: 0 }, local.get('qrocrine_cards_state', {}));
  if (!MODS[cs.spe]) cs.spe = 'all';
  if (!Array.isArray(cs.cours)) cs.cours = (cs.cours && cs.cours !== 'all') ? [cs.cours] : []; if (!['all', '1', '2'].includes(cs.year)) cs.year = 'all';
  cs.q = ''; open = false; done = false; draft = '';
  app.innerHTML = `<div class="stats"><div class="card stat ok"><b id="sOk">0</b><span>sues</span></div><div class="card stat ko"><b id="sKo">0</b><span>à revoir</span></div><div class="card stat"><b id="sNew">0</b><span>jamais vues</span></div></div>
  <div class="chips" id="chips">${[['all', 'Tout'], ...Object.keys(MODS).map(k => [k, MODS[k][0]])].map(([k, v]) => `<button class="chip${cs.spe === k ? ' on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="ctrl"><select id="fYear" aria-label="Année"><option value="all">Toutes les années</option><option value="1">1re année</option><option value="2">2e année</option></select>
   <button type="button" class="sel" id="fCours" aria-label="Cours"></button></div>
  <div class="card cpanel" id="cPanel" hidden></div>
  <div class="ctrl"><select id="fStar" aria-label="Priorité"><option value="all">Toutes les priorités</option><option value="3">★★★ seulement</option><option value="2">★★ et ★★★</option></select>
   <select id="fStatus" aria-label="Statut"><option value="all">Toutes les cartes</option><option value="new">Jamais vues</option><option value="ko">À revoir</option><option value="ok">Sues</option></select></div>
  <div class="ctrl"><input type="search" id="fSearch" placeholder="Rechercher (ex. Kallmann, FIB-4, finérénone)">
   <button class="tog${cs.shuffle ? ' on' : ''}" id="shuffle">Mélanger</button><button class="tog${cs.write ? ' on' : ''}" id="write">Écrire ma réponse</button></div>
  <div class="meta"><span id="count"></span><span id="score"></span></div><div class="bar" id="bar" style="margin-bottom:12px"></div>
  <div id="stage"></div>
  <div class="pn"><button class="btn" id="prev">← Précédente</button><button class="btn" id="next">Suivante →</button></div>`;
  document.querySelectorAll('#chips .chip').forEach(b => b.onclick = () => { cs.spe = b.dataset.v; document.querySelectorAll('#chips .chip').forEach(x => x.classList.toggle('on', x === b)); themes(); refilter(); });
  $('fYear').value = cs.year; $('fYear').onchange = e => { cs.year = e.target.value; themes(); refilter(); };
  $('fCours').onclick = () => { const pn = $('cPanel'); pn.hidden = !pn.hidden; if (!pn.hidden) coursPanel(); };
  $('fStar').value = cs.star || 'all'; $('fStar').onchange = e => { cs.star = e.target.value; refilter(); };
  $('fStatus').value = cs.status; $('fStatus').onchange = e => { cs.status = e.target.value; refilter(); };
  let tm; $('fSearch').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { cs.q = e.target.value; refilter(); }, 180); };
  $('shuffle').onclick = () => { cs.shuffle = !cs.shuffle; cs.seed = Math.floor(Math.random() * 1e5) + 1; $('shuffle').classList.toggle('on', cs.shuffle); refilter(); };
  $('write').onclick = () => { cs.write = !cs.write; $('write').classList.toggle('on', cs.write); render(); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
  themes(); build(); render();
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
  list = baseCards().filter(c => (!cs.cours.length || cs.cours.includes(c.k)) && (cs.star === 'all' || (c.s || 1) >= +cs.star) && (cs.status === 'all' || (cs.status === 'new' ? !progress[c.id] : progress[c.id] === cs.status))
    && (!q || norm(c.q + ' ' + c.a.replace(/\*\*/g, '') + ' ' + c.cn).includes(q)));
  if (cs.shuffle) { const r = rnd(cs.seed); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[list[i], list[j]] = [list[j], list[i]]; } }
  if (cs.pos >= list.length) cs.pos = 0;
}
function refilter() { cs.pos = 0; open = false; done = false; draft = ''; build(); render(); }
function render() {
  if (!$('stage')) return;
  local.set('qrocrine_cards_state', Object.assign({}, cs, { q: '' }));
  const b = counts(baseCards().map(c => c.id)); $('sOk').textContent = b.ok; $('sKo').textContent = b.ko; $('sNew').textContent = b.n - b.ok - b.ko;
  const n = list.length, lc = counts(list.map(c => c.id));
  $('bar').innerHTML = n ? `<i style="width:${lc.ok / n * 100}%;background:var(--ok)"></i><i style="width:${lc.ko / n * 100}%;background:var(--ko)"></i>` : '';
  $('score').textContent = (lc.ok + lc.ko) ? `${Math.round(lc.ok / (lc.ok + lc.ko) * 100)} % de réussite` : '';
  $('count').textContent = n ? (done ? `${n} cartes terminées` : `Carte ${cs.pos + 1} sur ${n}`) : '0 carte';
  $('prev').disabled = !n || done || cs.pos === 0; $('next').disabled = !n || done || cs.pos === n - 1;
  const st = $('stage');
  if (!n) { st.innerHTML = '<div class="card qcard end"><h2>Aucune carte</h2><p class="muted">Aucune carte ne correspond à ces filtres.</p></div>'; return; }
  if (done) {
    st.innerHTML = `<div class="card qcard end"><img src="logo.svg" alt=""><h2>Série croquée !</h2><p class="muted">${lc.ok} sues · ${lc.ko} à revoir</p>
     <div class="cta">${lc.ko ? '<button class="btn pri" id="goKo">Revoir les ratées</button>' : ''}<button class="btn" id="again">Recommencer</button></div></div>`;
    if (lc.ko) $('goKo').onclick = () => { cs.status = 'ko'; $('fStatus').value = 'ko'; refilter(); };
    $('again').onclick = () => { cs.pos = 0; done = false; open = false; render(); }; return;
  }
  const c = list[cs.pos], s = progress[c.id], m = MODS[c.m];
  st.innerHTML = `<div class="card qcard" style="--c:${m[1]}">
   <div class="qtop"><span class="stars" title="Priorité">${STARS(c.s)}</span><span class="spe">${m[0]} · ${YR(c.y)}</span><span class="theme">${esc(c.cn)}</span>${c.tag ? `<span class="tag">${esc(c.tag)}</span>` : ''}${s ? `<span class="st ${s}">${s === 'ok' ? 'Sue' : 'À revoir'}</span>` : ''}</div>
   <div class="qtext" id="qtext">${qhtml(c.q)}</div>
   ${cs.write ? `<textarea id="draft" placeholder="Écris ta réponse avant de retourner la carte…">${esc(draft)}</textarea>` : ''}
   ${open ? `<div class="ans">${fmt(c.a)}</div><div class="src">${esc(c.src)}</div>
     <div class="judge"><button class="j-ok" id="jOk">✓ Je savais</button><button class="j-ko" id="jKo">✗ À revoir</button></div>${cmBox(c.id)}`
      : `<div class="reveal"><button class="btn pri big" id="flip">Voir la réponse</button></div>`}</div>`;
  if (!open) $('flip').onclick = flip; $('qtext').onclick = flip;
  if (cs.write) $('draft').oninput = e => draft = e.target.value;
  if (open) { $('jOk').onclick = () => judge('ok'); $('jKo').onclick = () => judge('ko'); bindCm(st); }
}
function flip() { if (!list.length || done) return; open = !open; render(); }
function move(d) { if (!list.length || done) return; const n = cs.pos + d; if (n < 0 || n >= list.length) return; cs.pos = n; open = false; draft = ''; render(); }
function judge(v) {
  const c = list[cs.pos]; setStatus(c.id, v); open = false; draft = '';
  if (cs.status !== 'all' && cs.status !== v) { build(); if (cs.pos >= list.length) { done = list.length > 0; cs.pos = Math.max(0, list.length - 1); } }
  else if (cs.pos < list.length - 1) cs.pos++; else done = true;
  render();
}
document.addEventListener('keydown', e => {
  if (!$('stage')) return; const tg = e.target.tagName; if (tg === 'TEXTAREA' || tg === 'INPUT' || tg === 'SELECT') return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1);
  else if (open && e.key === '1') judge('ok'); else if (open && e.key === '2') judge('ko');
});
let x0 = null;
document.addEventListener('touchstart', e => { if ($('stage') && $('stage').contains(e.target)) x0 = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 70) move(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });

/* ───────── Dossiers ───────── */
let caseFilter = 'all';
function vCases() {
  let h = `<h2>Dossiers cliniques</h2><div class="chips">${[['all', 'Tous'], ...Object.entries(MODS).map(([k, v]) => [k, v[0]])].map(([k, v]) => `<button class="chip${caseFilter === k ? ' on' : ''}" data-f="${k}">${v}</button>`).join('')}</div>`;
  let last = '';
  CASES.forEach((c, i) => {
    if (caseFilter !== 'all' && c.m !== caseFilter) return;
    const sec = (caseFilter === 'all' ? MODS[c.m][0] + ' · ' : '') + c.th; if (sec !== last) { h += `<div class="sect">${esc(sec)}</div>`; last = sec; }
    const p = counts(caseIds(c));
    h += `<div class="card case" style="--c:${MODS[c.m][1]}" data-id="${c.id}"><div class="num">${i + 1}</div><div class="t"><b>${esc(c.title)}</b><div class="tags">${c.tags.map(t => `<span class="ctag">${esc(t)}</span>`).join('')}</div></div>
     <div class="prog">${p.ok + p.ko ? p.ok + '/' + p.n : ''}<div class="mini"><i style="width:${p.ok / p.n * 100}%"></i></div></div></div>`;
  });
  app.innerHTML = h;
  app.querySelectorAll('.chip').forEach(b => b.onclick = () => { caseFilter = b.dataset.f; vCases(); });
  app.querySelectorAll('.case').forEach(b => b.onclick = () => location.hash = '#/dossier/' + b.dataset.id);
}
function vCase(id) {
  const i = CASES.findIndex(c => c.id === id); if (i < 0) return go('dossiers');
  const c = CASES[i], col = MODS[c.m][1];
  let h = `<div style="--c:${col}"><a class="back" href="#/dossiers">← Tous les dossiers</a>
   <div class="card vig"><div class="muted" style="font-size:14px">Dossier ${i + 1} · ${MODS[c.m][0]} · ${esc(c.th)}</div><h2>${esc(c.title)}</h2>${fmt(c.v)}</div>
   <div class="tools"><button class="btn" id="all">Tout révéler</button><button class="btn" id="none">Tout masquer</button><button class="btn" id="reset">Réinitialiser ce dossier</button></div>`;
  c.qs.forEach((q, j) => {
    const k = `d:${c.id}:${j}`, r = progress[k];
    h += `${q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : ''}
    <div class="card q${r ? ' r-' + r : ''}" data-k="${k}"><div class="qh"><div class="qn">${j + 1}</div><div class="qt">${qhtml(q.q)}</div></div>
     <div class="qa"><button class="btn pri sh">Voir la réponse</button><div class="self"><button class="sb ok${r === 'ok' ? ' on' : ''}" title="Su">✓</button><button class="sb ko${r === 'ko' ? ' on' : ''}" title="À revoir">✗</button></div></div>
     <div class="ansd">${fmt(q.a)}<div class="src">${esc(q.src)}</div>${cmBox(k)}</div></div>`;
  });
  h += `<div class="pn"><button class="btn" id="prevC" ${i ? '' : 'disabled'}>← Dossier précédent</button><button class="btn" id="nextC" ${i < CASES.length - 1 ? '' : 'disabled'}>Dossier suivant →</button></div></div>`;
  app.innerHTML = h;
  app.querySelectorAll('.q').forEach(el => {
    const k = el.dataset.k, b = el.querySelector('.sh');
    b.onclick = () => { el.classList.toggle('open'); b.textContent = el.classList.contains('open') ? 'Masquer' : 'Voir la réponse'; };
    el.querySelectorAll('.sb').forEach(s => s.onclick = () => {
      const v = s.classList.contains('ok') ? 'ok' : 'ko'; const nv = progress[k] === v ? null : v; setStatus(k, nv);
      el.classList.remove('r-ok', 'r-ko'); if (nv) el.classList.add('r-' + nv);
      el.querySelector('.sb.ok').classList.toggle('on', nv === 'ok'); el.querySelector('.sb.ko').classList.toggle('on', nv === 'ko');
    });
  });
  bindCm(app);
  const setAll = o => app.querySelectorAll('.q').forEach(el => { el.classList.toggle('open', o); el.querySelector('.sh').textContent = o ? 'Masquer' : 'Voir la réponse'; });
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

/* ───────── Profil ───────── */
function vProfile() {
  const cc = counts(CARDS.map(c => c.id)), dc = counts(CASES.flatMap(caseIds));
  app.innerHTML = `<h2>Mon profil</h2><div class="card tile">
   <div><b>${esc(displayName())}</b><div class="muted">${esc(user.email || '')}</div></div>
   <div class="legend"><span><b>${cc.ok}</b> QROC sues</span><span><b>${cc.ko}</b> à revoir</span><span><b>${dc.ok}</b> questions de dossiers réussies</span></div></div>
   <div class="sect">Progression</div><div class="card tile">
   <p class="muted" style="margin:0">Remettre à zéro efface définitivement les « sue » et « à revoir » choisis.</p>
   <div class="cta" style="justify-content:flex-start"><button class="btn" id="rC">Remettre les QROC à zéro</button><button class="btn" id="rD">Remettre les dossiers à zéro</button></div>
   <div id="conf" class="hidden"><span id="confT"></span> <button class="btn pri" id="yes">Oui, effacer</button> <button class="btn" id="no">Annuler</button></div></div>
   <div class="sect">Compte</div><div class="card tile"><div class="cta" style="justify-content:flex-start">
   ${DEMO ? '' : '<a class="btn" href="#/nouveau-mdp">Changer mon mot de passe</a>'}<button class="btn" id="out">Se déconnecter</button></div></div>
   <p class="muted" style="font-size:14px;margin-top:18px">Contenu : version du ${esc(DATA.version || '')} · ${CARDS.length} QROC · ${CASES.length} dossiers.</p>`;
  let what = null;
  const ask = (w, t) => { what = w; $('confT').textContent = t; $('conf').classList.remove('hidden'); };
  $('rC').onclick = () => ask('c', 'Effacer ta progression sur les QROC ?'); $('rD').onclick = () => ask('d:', 'Effacer ta progression sur les dossiers ?');
  $('no').onclick = () => $('conf').classList.add('hidden');
  $('yes').onclick = async () => { await resetProgress(what === 'c' ? 'c' : 'd:'); toast('Progression effacée'); vProfile(); };
  $('out').onclick = async () => { if (DEMO) { local.set('qrocrine_demo_user', null); user = null; } else { await sb.auth.signOut(); user = null; } progress = {}; go(''); };
}

/* ───────── Démarrage ───────── */
(async () => {
  try { await initBackend(); } catch (e) { app.innerHTML = '<div class="card auth"><h2>Connexion impossible</h2><p class="muted">Le serveur ne répond pas. Vérifie ta connexion internet puis recharge la page.</p></div>'; return; }
  await loadProgress(); route();
})();
