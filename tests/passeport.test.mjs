// Tests des badges (cahier des charges, section 10). Lancer : node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { pNew, pFix, pRecord, pBackfill, pMerge, pStats, pEval, bState, courseState, bestWindow, hasReturn, organOf, BADGES } from '../passeport.js';

const isQcm = id => id.startsWith('m');
const S = P => pStats(P, isQcm);
const B = id => BADGES.find(b => b.id === id);

test('une question fausse validée augmente bien le compteur d\'effort', () => {
  const P = pNew(); pRecord(P, 'c1', false, '2026-12-11');
  assert.equal(S(P).treated, 1); assert.equal(S(P).att, 1);
});

test('rouvrir ou refaire une question ne crée pas de nouvelle question unique', () => {
  const P = pNew();
  pRecord(P, 'c1', false, '2026-12-11'); pRecord(P, 'c1', true, '2026-12-11'); pRecord(P, 'c1', true, '2026-12-12');
  assert.equal(S(P).treated, 1);
  assert.equal(S(P).att, 3, 'les nouvelles tentatives sont enregistrées à part');
});

test('premier essai gardé pour la maîtrise, revanche après une erreur corrigée', () => {
  const P = pNew(); pRecord(P, 'm1', false); pRecord(P, 'm1', true);
  const s = S(P); assert.equal(s.qcmN, 1); assert.equal(s.qcmOk, 0); assert.equal(s.rev, 1);
  pRecord(P, 'm1', true); assert.equal(S(P).rev, 1, 'une même erreur ne compte qu\'une fois');
});

test('les badges de maîtrise exigent le nombre minimal de réponses', () => {
  const P = pNew(); for (let i = 0; i < 49; i++) pRecord(P, 'm' + i, true);
  assert.equal(bState(B('m1'), S(P)).ok, false, '49 QCM justes à 100 % ne suffisent pas');
  pRecord(P, 'm49', true); assert.equal(bState(B('m1'), S(P)).ok, true);
  const Q = pNew(); for (let i = 0; i < 50; i++) pRecord(Q, 'm' + i, i < 34); // 68 %
  assert.equal(bState(B('m1'), S(Q)).ok, false);
  const R = pNew(); for (let i = 0; i < 50; i++) pRecord(R, 'm' + i, i < 35); // 70 % pile
  assert.equal(bState(B('m1'), S(R)).ok, true);
});

test('persévérance : 50 questions uniques, justes ou fausses', () => {
  const P = pNew(); for (let i = 0; i < 50; i++) pRecord(P, 'c' + i, i % 2 === 0, '2026-12-11');
  const fresh = pEval(P, isQcm, [], {}, 1); assert.ok(fresh.includes('p1')); assert.ok(!fresh.includes('p2'));
  const Q = pNew(); for (let i = 0; i < 60; i++) pRecord(Q, 'c1', true); assert.ok(!pEval(Q, isQcm, [], {}, 1).includes('p1'), 'refaire une question ne gonfle pas le compte');
});

test('les dossiers ne comptent pas comme QROC/QCM, mais comptent pour la revanche', () => {
  const P = pNew(); pRecord(P, 'd:x:0', false); pRecord(P, 'd:x:0', true);
  assert.equal(S(P).treated, 0); assert.equal(S(P).rev, 1);
});

test('régularité : jours non consécutifs dans une semaine, dans un mois, et retour', () => {
  assert.equal(bestWindow(['2026-12-01', '2026-12-04', '2026-12-07'], 7), 3);
  assert.equal(bestWindow(['2026-12-01', '2026-12-04', '2026-12-08'], 7), 2);
  const m = []; for (let i = 1; i <= 30; i += 2) m.push('2026-11-' + String(i).padStart(2, '0'));
  assert.equal(bestWindow(m, 30), 15);
  assert.equal(hasReturn(['2026-11-01', '2026-11-15']), false, '13 jours sans activité : pas encore un retour');
  assert.equal(hasReturn(['2026-11-01', '2026-11-16']), true, '14 jours sans activité puis reprise');
  assert.equal(hasReturn(['2026-11-16']), false);
});

test('dossiers terminés : 5 puis 25', () => {
  const P = pNew(); for (let i = 0; i < 5; i++) P.cs['x' + i] = 1;
  const f = pEval(P, isQcm, [], {}, 1); assert.ok(f.includes('d1')); assert.ok(!f.includes('d2'));
});

test('badge de cours : toutes les QROC vues et au moins 70 % des QCM réussis', () => {
  const C = { k: 'e1-5', name: 'Maladie de Basedow', cards: ['a', 'b'], qcms: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10'] };
  const pr = { a: 'ok', b: 'ko' }; for (let i = 1; i <= 6; i++) pr['m' + i] = 'ok';
  assert.equal(courseState(C, pr).ok, false, '6/10 QCM');
  pr.m7 = 'ok'; assert.equal(courseState(C, pr).ok, true, '7/10 QCM et toutes les QROC vues');
  delete pr.b; assert.equal(courseState(C, pr).ok, false, 'une QROC jamais vue');
  assert.equal(courseState({ k: 'x', name: 'vide', cards: [], qcms: [] }, {}).ok, false);
});

test('un badge obtenu ne disparaît pas, même si la progression est remise à zéro', () => {
  const C = { k: 'e1-5', name: 'Basedow', cards: ['a'], qcms: [] }, P = pNew();
  assert.deepEqual(pEval(P, isQcm, [C], { a: 'ok' }, 5), ['c:e1-5']);
  assert.deepEqual(pEval(P, isQcm, [C], {}, 6), []); assert.equal(P.b['c:e1-5'].at, 5);
  const M = pMerge(P, pNew()); assert.ok(M.b['c:e1-5'], 'la fusion avec un autre appareil le garde');
  const M2 = pMerge(pNew(), P); assert.ok(M2.b['c:e1-5']);
});

test('progression et badges restent après actualisation (aller-retour JSON) et fusion entre appareils', () => {
  const A = pNew(); pRecord(A, 'c1', true, '2026-12-01'); A.b.p1 = { at: 10, r: 'x' };
  const B2 = pNew(); pRecord(B2, 'c1', false, '2026-12-02'); pRecord(B2, 'c2', true, '2026-12-02'); B2.b.p1 = { at: 7, r: 'x' };
  const reloaded = pFix(JSON.parse(JSON.stringify(A))); assert.deepEqual(reloaded, A);
  const M = pMerge(A, B2);
  assert.equal(Object.keys(M.q).length, 2); assert.equal(M.b.p1.at, 7, 'date la plus ancienne gardée');
  assert.deepEqual(Object.keys(M.d).sort(), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(pMerge(M, M), M, 'fusionner deux fois ne change rien');
  assert.deepEqual(pFix(null), pNew()); assert.deepEqual(pMerge(null, undefined), pNew(), 'données absentes ou abîmées : rien ne casse');
});

test('reprise de l\'historique : ajouté une seule fois', () => {
  const P = pNew(), pr = { c1: 'ok', m1: 'ko', 'd:x:0': 'ok', 'd:x:1': 'ko' };
  assert.equal(pBackfill(P, pr, ['2026-12-01'], { x: ['d:x:0', 'd:x:1'] }), true);
  assert.equal(pBackfill(P, pr, ['2026-12-01'], { x: ['d:x:0', 'd:x:1'] }), false, 'deuxième passage : rien de nouveau');
  assert.deepEqual(P.q.c1, [1, 1, 0]); assert.deepEqual(P.q.m1, [1, 0, 1]); assert.equal(P.cs.x, 1);
  pRecord(P, 'c1', true); pBackfill(P, pr, [], {}); assert.equal(P.q.c1[0], 2, 'une question déjà suivie n\'est pas réécrite');
});

test('les badges verrouillés affichent une condition compréhensible', () => {
  const s = S(pNew());
  for (const b of BADGES) { assert.ok(b.txt.length > 10, b.id); assert.ok(bState(b, s).lab.length > 5, b.id); assert.equal(bState(b, s).ok, false, b.id); }
  assert.equal(BADGES.length, 13);
});

test('rattachement des cours aux organes', () => {
  assert.equal(organOf('endo', 'Maladie de Basedow'), 'thyr');
  assert.equal(organOf('endo', 'Hyperprolactinémies, prolactinomes'), 'hypo');
  assert.equal(organOf('endo', 'Hyperparathyroïdie'), 'para');
  assert.equal(organOf('endo', 'Insuffisances surrénaliennes'), 'surr');
  assert.equal(organOf('endo', 'Pubertés précoces'), 'gona');
  assert.equal(organOf('diab', 'Néphropathie diabétique'), 'panc');
  assert.equal(organOf('diab', 'Les obésités'), 'meta');
  assert.equal(organOf('endo', 'Génétique et biologie moléculaire en endocrinologie'), 'meta');
});
