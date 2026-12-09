/* QROCrine — application. */
const CFG = window.QROCRINE_CONFIG || {};
const DATA = window.QROCRINE_DATA || { cartes: [], dossiers: [] };
const CARDS = DATA.cartes, CASES = DATA.dossiers;
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;

const MODS = {
  endo: ['Endocrino', 'var(--endo)'], diab: ['Diabéto', 'var(--diab)'], obe: ['Obésités', 'var(--obe)'],
  ther: ['Thérapeutiques', 'var(--ther)'], ckm: ['CKM', 'var(--ckm)'], ap: ['Activité physique', 'var(--ap)'], nut: ['Nutrition', 'var(--nut)']
};
const CAT = { diab: ['Diabétologie', 'var(--diab)'], gross: ['Grossesse', 'var(--gross)'], ckm: ['Cardio-métabolique', 'var(--ckm)'], endo: ['Endocrinologie', 'var(--endo)'] };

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
   <div class="card feat"><div class="ico">🍪</div><b>Des QROC à croquer</b><span>Une notion par carte, réponse détaillée et source. Filtre par module, thème ou cartes à revoir.</span></div>
   <div class="card feat"><div class="ico">🩺</div><b>Des dossiers cliniques</b><span>Des cas d'examen corrigés pas à pas, à partir des cours et des recommandations.</span></div>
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
  const mods = Object.keys(MODS).map(k => { const c = counts(CARDS.filter(x => x.p === k).map(x => x.id)); return `<div class="mod"><span>${MODS[k][0]}</span>${barHTML(c)}<span class="n">${c.ok}/${c.n}</span></div>`; }).join('');
  app.innerHTML = `<div class="hello"><img src="logo.svg" alt=""><div><h1 style="margin:0">Bonjour ${esc(displayName())}</h1><div class="muted">Quelques QROC aujourd'hui ?</div></div></div>
  <div class="grid2">
   <div class="card tile"><h3>QROC</h3><div><span class="big">${cc.ok}</span> <span class="muted">/ ${cc.n} sues</span></div>${barHTML(cc)}
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i><b>${cc.ok}</b> sues</span><span><i class="dot" style="background:var(--ko)"></i><b>${cc.ko}</b> à revoir</span><span><b>${cc.n - cc.ok - cc.ko}</b> jamais vues</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/cartes" id="goNew">Continuer</a>${cc.ko ? `<a class="btn" href="#/cartes" id="goKo">Revoir mes ${cc.ko} ratées</a>` : ''}</div></div>
   <div class="card tile"><h3>Dossiers cliniques</h3><div><span class="big">${dc.ok}</span> <span class="muted">/ ${dc.n} questions réussies</span></div>${barHTML(dc)}
    <div class="legend"><span><b>${CASES.filter(c => counts(caseIds(c)).ok + counts(caseIds(c)).ko > 0).length}</b> dossiers commencés sur ${CASES.length}</span></div>
    <div class="cta" style="justify-content:flex-start"><a class="btn pri" href="#/dossiers">Ouvrir les dossiers</a></div></div>
  </div>
  <div class="sect">Progression par module</div><div class="card tile"><div class="mods">${mods}</div></div>`;
  const k = $('goKo'); if (k) k.onclick = () => { const s = local.get('qrocrine_cards_state', {}); local.set('qrocrine_cards_state', Object.assign(s, { status: 'ko', pos: 0 })); };
}

/* ───────── QROC ───────── */
let cs, list = [], open = false, done = false, draft = '';
function vCards() {
  cs = Object.assign({ spe: 'all', theme: 'all', status: 'all', q: '', shuffle: false, seed: 1, write: false, pos: 0 }, local.get('qrocrine_cards_state', {}));
  cs.q = ''; open = false; done = false; draft = '';
  app.innerHTML = `<div class="stats"><div class="card stat ok"><b id="sOk">0</b><span>sues</span></div><div class="card stat ko"><b id="sKo">0</b><span>à revoir</span></div><div class="card stat"><b id="sNew">0</b><span>jamais vues</span></div></div>
  <div class="chips" id="chips">${[['all', 'Tout'], ...Object.keys(MODS).map(k => [k, MODS[k][0]])].map(([k, v]) => `<button class="chip${cs.spe === k ? ' on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="ctrl"><select id="fTheme" aria-label="Thème"></select>
   <select id="fStatus" aria-label="Statut"><option value="all">Toutes les cartes</option><option value="new">Jamais vues</option><option value="ko">À revoir</option><option value="ok">Sues</option></select></div>
  <div class="ctrl"><input type="search" id="fSearch" placeholder="Rechercher (ex. Kallmann, FIB-4, finérénone)">
   <button class="tog${cs.shuffle ? ' on' : ''}" id="shuffle">Mélanger</button><button class="tog${cs.write ? ' on' : ''}" id="write">Écrire ma réponse</button></div>
  <div class="meta"><span id="count"></span><span id="score"></span></div><div class="bar" id="bar" style="margin-bottom:12px"></div>
  <div id="stage"></div>
  <div class="pn"><button class="btn" id="prev">← Précédente</button><button class="btn" id="next">Suivante →</button></div>`;
  document.querySelectorAll('#chips .chip').forEach(b => b.onclick = () => { cs.spe = b.dataset.v; document.querySelectorAll('#chips .chip').forEach(x => x.classList.toggle('on', x === b)); themes(); refilter(); });
  $('fTheme').onchange = e => { cs.theme = e.target.value; refilter(); };
  $('fStatus').value = cs.status; $('fStatus').onchange = e => { cs.status = e.target.value; refilter(); };
  let tm; $('fSearch').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { cs.q = e.target.value; refilter(); }, 180); };
  $('shuffle').onclick = () => { cs.shuffle = !cs.shuffle; cs.seed = Math.floor(Math.random() * 1e5) + 1; $('shuffle').classList.toggle('on', cs.shuffle); refilter(); };
  $('write').onclick = () => { cs.write = !cs.write; $('write').classList.toggle('on', cs.write); render(); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
  themes(); build(); render();
}
function baseCards() { return CARDS.filter(c => cs.spe === 'all' || c.p === cs.spe); }
function themes() {
  const ts = [...new Set(baseCards().map(c => c.t))]; if (!ts.includes(cs.theme)) cs.theme = 'all';
  $('fTheme').innerHTML = '<option value="all">Tous les thèmes</option>' + ts.map(t => `<option value="${esc(t)}"${t === cs.theme ? ' selected' : ''}>${esc(t)}</option>`).join('');
}
function rnd(seed) { let s = seed; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function build() {
  const q = norm(cs.q.trim());
  list = baseCards().filter(c => (cs.theme === 'all' || c.t === cs.theme) && (cs.status === 'all' || (cs.status === 'new' ? !progress[c.id] : progress[c.id] === cs.status))
    && (!q || norm(c.q + ' ' + c.a.replace(/\*\*/g, '') + ' ' + c.t).includes(q)));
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
  const c = list[cs.pos], s = progress[c.id], m = MODS[c.p] || ['', 'var(--brand)'];
  st.innerHTML = `<div class="card qcard" style="--c:${m[1]}">
   <div class="qtop"><span class="spe">${m[0]} · Q${c.n}</span><span class="theme">${esc(c.t)}</span>${c.tag ? `<span class="tag">${esc(c.tag)}</span>` : ''}${s ? `<span class="st ${s}">${s === 'ok' ? 'Sue' : 'À revoir'}</span>` : ''}</div>
   <p class="qtext" id="qtext">${esc(c.q)}</p>
   ${cs.write ? `<textarea id="draft" placeholder="Écris ta réponse avant de retourner la carte…">${esc(draft)}</textarea>` : ''}
   ${open ? `<div class="ans">${fmt(c.a)}</div><div class="src">${esc(c.src)}</div>
     <div class="judge"><button class="j-ok" id="jOk">✓ Je savais</button><button class="j-ko" id="jKo">✗ À revoir</button></div>`
      : `<div class="reveal"><button class="btn pri big" id="flip">Voir la réponse</button></div>`}</div>`;
  if (!open) $('flip').onclick = flip; $('qtext').onclick = flip;
  if (cs.write) $('draft').oninput = e => draft = e.target.value;
  if (open) { $('jOk').onclick = () => judge('ok'); $('jKo').onclick = () => judge('ko'); }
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
  let h = `<h2>Dossiers cliniques</h2><div class="chips">${[['all', 'Tous'], ...Object.entries(CAT).map(([k, v]) => [k, v[0]])].map(([k, v]) => `<button class="chip${caseFilter === k ? ' on' : ''}" data-f="${k}">${v}</button>`).join('')}</div>`;
  let last = '';
  CASES.forEach((c, i) => {
    if (caseFilter !== 'all' && c.cat !== caseFilter) return;
    if (c.cat !== last) { h += `<div class="sect">${CAT[c.cat][0]}</div>`; last = c.cat; }
    const p = counts(caseIds(c));
    h += `<div class="card case" style="--c:${CAT[c.cat][1]}" data-id="${c.id}"><div class="num">${i + 1}</div><div class="t"><b>${esc(c.title)}</b><div class="tags">${c.tags.map(t => `<span class="ctag">${esc(t)}</span>`).join('')}</div></div>
     <div class="prog">${p.ok + p.ko ? p.ok + '/' + p.n : ''}<div class="mini"><i style="width:${p.ok / p.n * 100}%"></i></div></div></div>`;
  });
  app.innerHTML = h;
  app.querySelectorAll('.chip').forEach(b => b.onclick = () => { caseFilter = b.dataset.f; vCases(); });
  app.querySelectorAll('.case').forEach(b => b.onclick = () => location.hash = '#/dossier/' + b.dataset.id);
}
function vCase(id) {
  const i = CASES.findIndex(c => c.id === id); if (i < 0) return go('dossiers');
  const c = CASES[i], col = CAT[c.cat][1];
  let h = `<div style="--c:${col}"><a class="back" href="#/dossiers">← Tous les dossiers</a>
   <div class="card vig"><div class="muted" style="font-size:14px">Dossier ${i + 1} · ${CAT[c.cat][0]}</div><h2>${esc(c.title)}</h2>${fmt(c.v)}</div>
   <div class="tools"><button class="btn" id="all">Tout révéler</button><button class="btn" id="none">Tout masquer</button><button class="btn" id="reset">Réinitialiser ce dossier</button></div>`;
  c.qs.forEach((q, j) => {
    const k = `d:${c.id}:${j}`, r = progress[k];
    h += `${q.pre ? `<div class="card" style="padding:10px 14px;margin-bottom:8px;font-style:italic">${inl(q.pre)}</div>` : ''}
    <div class="card q${r ? ' r-' + r : ''}" data-k="${k}"><div class="qh"><div class="qn">${j + 1}</div><div class="qt">${inl(q.q)}</div></div>
     <div class="qa"><button class="btn pri sh">Voir la réponse</button><div class="self"><button class="sb ok${r === 'ok' ? ' on' : ''}" title="Su">✓</button><button class="sb ko${r === 'ko' ? ' on' : ''}" title="À revoir">✗</button></div></div>
     <div class="ansd">${fmt(q.a)}<div class="src">${esc(q.src)}</div></div></div>`;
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
  const setAll = o => app.querySelectorAll('.q').forEach(el => { el.classList.toggle('open', o); el.querySelector('.sh').textContent = o ? 'Masquer' : 'Voir la réponse'; });
  $('all').onclick = () => setAll(true); $('none').onclick = () => setAll(false);
  $('reset').onclick = () => { caseIds(c).forEach(k => setStatus(k, null)); vCase(id); };
  $('prevC').onclick = () => location.hash = '#/dossier/' + CASES[i - 1].id; $('nextC').onclick = () => location.hash = '#/dossier/' + CASES[i + 1].id;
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
