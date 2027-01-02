/* SHUKIK : un but tel que le joueur le voit (scène, bandeau du regard, case « But ! »), en temps réel, avec sa durée totale.
   node but-ecran.mjs --vers=DOSSIER [--but=geste.fin.fete] [--taille=390x844] [--pas=250] [--racine=AUTRE_COPIE] */
import fs from 'node:fs';
import path from 'node:path';
import { args, taille, servir, navigateur, page } from './commun.mjs';
const o = args(), vers = path.resolve(o.vers || 'sortie'); fs.mkdirSync(vers, { recursive: true });
const srv = await servir(o.racine && path.resolve(o.racine)), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), 1);
await p.goto(srv.url); await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i); await p.waitForTimeout(1200);
await p.evaluate(b => { const S = SHUKIK, A = S.Avatar, [g, f, c] = b.split('.').map(Number), i = S.Scene._i; i._geste = g; i._fin = f; i._fete = c; S.Menus.show('aucun');
  const vrai = S.createGame; S.createGame = x => { const G = vrai(x), st = G.start; G.start = () => { const e = st(), s = G.state; s.active = s.possession = 0; s.ball = { row: 8, lane: 0 }; s.phase = 'turn'; s.hands[0] = [{ id: 901, type: 'tir' }, { id: 902, type: 'move1' }]; s.hands[1] = [{ id: 903, type: 'move1' }]; s.sabot.forEach(k => { k.type = 'move1'; }); return [{ type: 'halfStart', half: 1, player: 0, hands: [s.hands[0].slice(), s.hands[1].slice()], sabot: 20 }, { type: 'turn', player: 0, attacking: true }, { type: 'move', player: 0, from: { row: 7, lane: 1 }, to: { row: 8, lane: 0 }, how: 'pass' }]; }; return G; };
  S.Match.start({ mode: 'cpu', format: 'express', seed: 3, starter: 0, players: [{ name: 'Léa', avatar: A.presets('f')[0] }, { name: 'Ilyes', avatar: A.presets('m')[0] }] }); }, o.but || '0.0.3');
await p.waitForFunction(() => document.querySelector('.m[data-etat=attente]'), null, { timeout: 15000 }); await p.waitForTimeout(600);
await p.evaluate(() => { window.__t = { a: performance.now(), m: {} }; addEventListener('shukik:cue', e => { __t.m[e.detail] = Math.round(performance.now() - __t.a); }); document.querySelector('.m-carte[data-id="901"]').click(); document.querySelector('.m-actions [data-a=play]').click(); });
const t0 = Date.now(), im = []; let duree = 0; while (Date.now() - t0 < 12000) { const f = path.join(vers, String(im.length).padStart(2, '0') + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 70 }); im.push(f); const fini = await p.evaluate(() => { const c = document.querySelector('.fb-case'); if (c) __t.vu = 1; return __t.vu && !c ? Math.round(performance.now() - __t.a) : 0; }); if (fini) { duree = fini; break; } await p.waitForTimeout(Math.max(0, im.length * +(o.pas || 250) - (Date.now() - t0))); }
console.log(JSON.stringify({ du_clic_a_la_reprise_ms: duree, reperes_ms: await p.evaluate(() => __t.m), images: im.length, erreurs })); await nav.close(); srv.fermer(); process.exit(erreurs.length || !duree ? 1 : 0);
