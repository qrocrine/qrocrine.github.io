/* QROCrine — badges (« Mon parcours »). Logique pure, sans écran : testée à part (tests/passeport.test.mjs).
   Données d'une personne, gardées sur l'appareil et avec son compte (clé qrocrine_pass) :
   q[id] = [tentatives, premier essai juste (1/0), drapeaux]  drapeaux : 1 = déjà fausse une fois, 2 = reprise et réussie après une erreur
   d[jour] = 1 : jour où au moins une question a été validée
   cs[dossier] = 1 : dossier clinique terminé (toutes ses questions validées)
   b[badge] = { at, r } : badge obtenu (date, règle) ; jamais retiré. */

export const ORGANS = [
  ['hypo', 'Hypophyse', '#7a5ea8'],
  ['thyr', 'Thyroïde', '#2c7f8e'],
  ['para', 'Parathyroïdes', '#4a8a58'],
  ['surr', 'Surrénales', '#b0742f'],
  ['panc', 'Pancréas', '#3a6db0'],
  ['gona', 'Gonades', '#a5546d'],
  ['meta', 'Métabolisme et nutrition', '#6f7a34'],
];

/* Rattachement d'un cours à un organe, à partir de son module et de son intitulé. Un cours qui n'entre nulle part va dans « Métabolisme ». */
export function organOf(m, name) {
  const n = String(name || '').toLowerCase();
  if (m === 'diab') {
    if (/nutrition|alimentaire|obésit|dyslipid|cardio-métabolique|dyskali|anémie|malabsorp|glomérulo|ecg|antibio|reins et médic/.test(n)) return 'meta';
    if (/ménopause|contracep/.test(n)) return 'gona';
    return 'panc';
  }
  if (/hypophys|prolactin|acromégal|insipide|vasopress|neuroendocrinienne|croissance|antéhypophys/.test(n)) return 'hypo';
  if (/phosphocalc|parathyro|calcém|ostéopor|rachit|ostéomal/.test(n)) return 'para';
  if (/thyro|goitr|iod|basedow/.test(n)) return 'thyr';
  if (/surrén|cortic|aldost|phéochrom|hta d'origine/.test(n)) return 'surr';
  if (/gastro-intestin|neuroendocrines/.test(n)) return 'panc';
  if (/ovai|ovari|pubert|testicul|différenciation sexuelle|gonad|gynécomast|cryptorch|érectil|aménorr|ménopause|infertilit|contracep/.test(n)) return 'gona';
  return 'meta';
}

export const BADGES = [
  { id: 'p1', fam: 'Persévérance', t: 'b', n: 50, ic: 'pers', txt: '50 questions traitées, QROC et QCM, justes ou fausses' },
  { id: 'p2', fam: 'Persévérance', t: 'a', n: 250, ic: 'pers', txt: '250 questions traitées, QROC et QCM, justes ou fausses' },
  { id: 'p3', fam: 'Persévérance', t: 'o', n: 1000, ic: 'pers', txt: '1 000 questions traitées, QROC et QCM, justes ou fausses' },
  { id: 'r1', fam: 'Régularité', t: 'b', n: 3, w: 7, ic: 'reg', txt: '3 jours de travail dans une même semaine, pas forcément d\'affilée' },
  { id: 'r2', fam: 'Régularité', t: 'a', n: 12, w: 30, ic: 'reg', txt: '12 jours de travail dans un même mois, pas forcément d\'affilée' },
  { id: 'r3', fam: 'Régularité', name: 'Retour', t: 'b', ic: 'ret', txt: 'Reprendre après au moins 2 semaines de pause' },
  { id: 'm1', fam: 'Maîtrise en QCM', t: 'b', n: 50, pct: 70, ic: 'mai', txt: '70 % de QCM justes au premier essai, sur au moins 50 QCM' },
  { id: 'm2', fam: 'Maîtrise en QCM', t: 'a', n: 200, pct: 80, ic: 'mai', txt: '80 % de QCM justes au premier essai, sur au moins 200 QCM' },
  { id: 'm3', fam: 'Maîtrise en QCM', t: 'o', n: 500, pct: 85, ic: 'mai', txt: '85 % de QCM justes au premier essai, sur au moins 500 QCM' },
  { id: 'v1', fam: 'Revanche', t: 'b', n: 10, ic: 'rev', txt: '10 erreurs reprises et réussies plus tard' },
  { id: 'v2', fam: 'Revanche', t: 'a', n: 50, ic: 'rev', txt: '50 erreurs reprises et réussies plus tard' },
  { id: 'd1', fam: 'Dossiers cliniques', t: 'b', n: 5, ic: 'dos', txt: '5 dossiers cliniques terminés' },
  { id: 'd2', fam: 'Dossiers cliniques', t: 'a', n: 25, ic: 'dos', txt: '25 dossiers cliniques terminés' },
];
export const TIER = { b: 'Bronze', a: 'Argent', o: 'Or' };

export const pNew = () => ({ v: 1, q: {}, d: {}, cs: {}, b: {} });
export function pFix(P) {
  const o = P && typeof P === 'object' ? P : {};
  return { v: 1, q: o.q && typeof o.q === 'object' ? o.q : {}, d: o.d && typeof o.d === 'object' ? o.d : {}, cs: o.cs && typeof o.cs === 'object' ? o.cs : {}, b: o.b && typeof o.b === 'object' ? o.b : {} };
}

/* Une réponse validée. Rouvrir ou actualiser une question n'appelle pas cette fonction ; refaire une question ajoute une tentative sans créer de nouvelle question. */
export function pRecord(P, id, ok, day) {
  let r = P.q[id];
  if (!r) r = P.q[id] = [0, ok ? 1 : 0, 0];
  r[0]++;
  if (!ok) r[2] |= 1; else if (r[2] & 1) r[2] |= 2;
  if (day) P.d[day] = 1;
  return P;
}

/* Questions déjà faites avant les badges (statut enregistré) : ajoutées une seule fois, avec leur résultat enregistré. */
export function pBackfill(P, progress, days, caseIds) {
  let ch = false;
  for (const id in progress || {}) {
    const s = progress[id]; if ((s !== 'ok' && s !== 'ko') || P.q[id]) continue;
    P.q[id] = [1, s === 'ok' ? 1 : 0, s === 'ko' ? 1 : 0]; ch = true;
  }
  (days || []).forEach(d => { if (d && !P.d[d]) { P.d[d] = 1; ch = true; } });
  for (const cid in caseIds || {}) {
    if (P.cs[cid]) continue; const ks = caseIds[cid];
    if (ks.length && ks.every(k => progress[k] === 'ok' || progress[k] === 'ko')) { P.cs[cid] = 1; ch = true; }
  }
  return ch;
}

/* Fusion entre deux appareils : on garde toujours le plus avancé, aucun badge ne se perd. */
export function pMerge(a, b) {
  const A = pFix(a), B = pFix(b), o = pNew();
  for (const id of new Set([...Object.keys(A.q), ...Object.keys(B.q)])) {
    const x = A.q[id], y = B.q[id];
    o.q[id] = !x ? y.slice() : !y ? x.slice() : [Math.max(x[0], y[0]), x[1], (x[2] | y[2])];
  }
  Object.assign(o.d, B.d, A.d); Object.assign(o.cs, B.cs, A.cs);
  for (const id of new Set([...Object.keys(A.b), ...Object.keys(B.b)])) {
    const x = A.b[id], y = B.b[id]; o.b[id] = !x ? y : !y ? x : ((y.at || 0) < (x.at || 0) ? y : x);
  }
  return o;
}

const dnum = s => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
/* Plus grand nombre de jours actifs dans une fenêtre de w jours consécutifs. */
export function bestWindow(days, w) {
  const n = days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).map(dnum).sort((x, y) => x - y);
  let best = 0, i = 0;
  for (let j = 0; j < n.length; j++) { while (n[j] - n[i] >= w) i++; best = Math.max(best, j - i + 1); }
  return best;
}
/* Un retour : une journée de travail après au moins 14 jours sans activité, avec du travail avant la pause. */
export function hasReturn(days) {
  const n = days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).map(dnum).sort((x, y) => x - y);
  for (let j = 1; j < n.length; j++) if (n[j] - n[j - 1] > 14) return true;
  return false;
}

export function pStats(P, isQcm) {
  let treated = 0, qcmN = 0, qcmOk = 0, rev = 0, att = 0;
  for (const id in P.q) {
    const r = P.q[id]; att += r[0]; if (r[2] & 2) rev++;
    if (id.startsWith('d:')) continue;
    treated++; if (isQcm(id)) { qcmN++; qcmOk += r[1] ? 1 : 0; }
  }
  const days = Object.keys(P.d);
  return { treated, att, qcmN, qcmOk, rev, cases: Object.keys(P.cs).length, days, w7: bestWindow(days, 7), w30: bestWindow(days, 30), ret: hasReturn(days) };
}

/* État d'un badge : obtenu ou non, et progression lisible. */
export function bState(B, S) {
  switch (B.id[0]) {
    case 'p': return { ok: S.treated >= B.n, cur: Math.min(S.treated, B.n), max: B.n, lab: `${Math.min(S.treated, B.n)}/${B.n} questions` };
    case 'r': if (B.id === 'r3') return { ok: S.ret, cur: S.ret ? 1 : 0, max: 1, lab: 'Se débloque quand tu reprends après une pause' };
      { const v = B.w === 7 ? S.w7 : S.w30; return { ok: v >= B.n, cur: Math.min(v, B.n), max: B.n, lab: `Meilleur : ${Math.min(v, B.n)}/${B.n} jours sur ${B.w === 7 ? '7' : '30'} jours` }; }
    case 'm': { const pc = S.qcmN ? Math.round(S.qcmOk * 1000 / S.qcmN) / 10 : 0, ok = S.qcmN >= B.n && S.qcmOk * 100 >= B.pct * S.qcmN;
      return { ok, cur: Math.min(S.qcmN, B.n), max: B.n, lab: S.qcmN < B.n ? `${S.qcmN}/${B.n} QCM · ${String(pc).replace('.', ',')} % justes` : `${String(pc).replace('.', ',')} % justes · il faut ${B.pct} %` }; }
    case 'v': return { ok: S.rev >= B.n, cur: Math.min(S.rev, B.n), max: B.n, lab: `${Math.min(S.rev, B.n)}/${B.n} erreurs reprises` };
    case 'd': return { ok: S.cases >= B.n, cur: Math.min(S.cases, B.n), max: B.n, lab: `${Math.min(S.cases, B.n)}/${B.n} dossiers` };
  }
  return { ok: false, cur: 0, max: 1, lab: '' };
}

/* Cours : toutes ses QROC vues, et au moins 70 % de ses QCM réussis. */
export function courseState(C, progress) {
  const seen = C.cards.filter(id => progress[id] === 'ok' || progress[id] === 'ko').length;
  const okq = C.qcms.filter(id => progress[id] === 'ok').length;
  const need = Math.ceil(C.qcms.length * 0.7);
  const ok = (C.cards.length + C.qcms.length) > 0 && seen === C.cards.length && okq >= need;
  const parts = [];
  if (C.cards.length) parts.push(seen / C.cards.length);
  if (C.qcms.length) parts.push(need ? Math.min(1, okq / need) : 1);
  const pc = parts.length ? parts.reduce((x, y) => x + y, 0) / parts.length : 0;
  return { ok, seen, okq, need, pc, lab: [C.cards.length ? `QROC vues ${seen}/${C.cards.length}` : '', C.qcms.length ? `QCM réussis ${okq}/${C.qcms.length} (il en faut ${need})` : ''].filter(Boolean).join(' · ') };
}

/* Attribue les badges atteints. Renvoie la liste des nouveaux ; un badge obtenu reste à vie. */
export function pEval(P, isQcm, courses, progress, now) {
  const S = pStats(P, isQcm), fresh = [];
  for (const B of BADGES) if (!P.b[B.id] && bState(B, S).ok) { P.b[B.id] = { at: now, r: B.txt }; fresh.push(B.id); }
  for (const C of courses || []) {
    const id = 'c:' + C.k; if (P.b[id]) continue;
    if (courseState(C, progress).ok) { P.b[id] = { at: now, r: 'Cours terminé : ' + C.name }; fresh.push(id); }
  }
  return fresh;
}
