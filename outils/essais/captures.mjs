/* SHUKIK : photographie toujours les mêmes moments, pour comparer avant et après.
   node captures.mjs --vers=DOSSIER [--taille=390x844] [--echelle=2] [--vues=plateau,but0] [--adresse='?qualite=0'] [--racine=AUTRE_COPIE] */
import fs from 'node:fs';
import path from 'node:path';
import { args, taille, servir, navigateur, page, RACINE } from './commun.mjs';
const o = args(), vers = path.resolve(o.vers || 'sortie'); fs.mkdirSync(vers, { recursive: true });
// nom : [événement joué par la scène, secondes à laisser passer, variante de but]
const but = (v, t) => [{ type: 'goal', player: 0, how: 'shot', score: [1, 0] }, t, v];
const VUES = {
  plateau: [null, .5], zone: [{ type: 'move', player: 0, from: { row: 6, lane: -1 }, to: { row: 8, lane: 0 }, how: 'pass' }, 2],
  interception: [{ type: 'steal', player: 0, how: 'steal' }, .45], tir: [{ type: 'shot', player: 0 }, .7],
  but0: but(0, 1), but1: but(1, 1), but2: but(2, 1), filet0: but(0, 2.2), fete0: but(0, 4.2), fete1: but(1, 4.6), fete2: but(2, 5.2),
  arret: [{ type: 'saved', player: 1, how: 'card', ball: { row: 8, lane: 0 } }, .8], carton: [{ type: 'yellow', player: 1, count: 1 }, .9],
  des: [{ type: 'diceReady', kind: 'penalty', attacker: 0 }, 1.2], victoire: [{ type: 'over', winner: 0, score: [2, 1] }, 2.4]
};
const srv = await servir(o.racine ? path.resolve(o.racine) : RACINE), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), +(o.echelle || 2));
await p.goto(srv.url + (typeof o.adresse === 'string' ? o.adresse : ''));
await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i, null, { timeout: 30000 }); await p.waitForTimeout(1500);
const voulues = typeof o.vues === 'string' ? o.vues.split(',') : ['accueil', 'joueurs'].concat(Object.keys(VUES)), photo = n => p.screenshot({ path: path.join(vers, n + '.jpg'), type: 'jpeg', quality: 90 });
if (voulues.includes('accueil')) await photo('accueil');
if (voulues.includes('joueurs')) { await p.getByRole('button', { name: 'Jouer', exact: true }).click(); await p.waitForTimeout(900); await photo('joueurs'); }
await p.evaluate(() => {
  const S = SHUKIK, f = S.Avatar.presets('f'), m = S.Avatar.presets('m'); S.Menus.show('aucun');
  S.Scene.joueurs([f[0], m[0]]); S.Scene.setMode('match'); S.Scene.setInsets({ top: 70, bottom: Math.round(innerHeight * .33) });
});
await p.waitForTimeout(700);
for (const n of voulues) {
  const v = VUES[n]; if (!v) continue;
  const info = await p.evaluate(async v => {
    const s = SHUKIK.Scene, i = s._i, d = i._dbg; if (!d) return '2d';
    d.manual(true); s.reset({ row: 8, lane: 0 }); i._variant = v[2] == null ? null : v[2];
    if (v[0] === null) s.reset({ row: 5, lane: 1 }); else if (v[0].type === 'move' || v[0].type === 'steal') s.reset({ row: 6, lane: -1 });
    if (v[0]) s.play(v[0]);
    const t = ms => new Promise(r => setTimeout(r, ms)); // les promesses des cinématiques avancent entre deux images
    for (let k = 0; k < v[1] * 60; k++) { d.step(1 / 60); await Promise.resolve(); if (k % 4 === 0) await t(0); }
    d.step(0); return JSON.stringify(d.info());
  }, v);
  await photo(n); console.log(n, info);
}
console.log(erreurs.length ? 'ERREURS\n' + [...new Set(erreurs)].join('\n') : 'aucune erreur');
await nav.close(); srv.fermer(); process.exit(erreurs.length ? 1 : 0);
