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
  interception: [{ type: 'steal', player: 0, how: 'steal' }, .45], tir: [{ type: 'shot', player: 0 }, .7], envol: [{ type: 'shot', player: 0 }, 1.0],
  but0: but(0, 1), but1: but(1, 1), but2: but(2, 1), filet0: but(0, 2.2), fete0: but(0, 2.5), fete1: but(1, 2.5), fete2: but(2, 2.7), fete5: but(5, 3.1),
  arret: [{ type: 'saved', player: 1, how: 'card', ball: { row: 8, lane: 0 } }, .8], carton: [{ type: 'yellow', player: 1, count: 1 }, .9],
  des: [{ type: 'diceReady', kind: 'penalty', attacker: 0 }, 1.2], victoire: [{ type: 'over', winner: 0, score: [2, 1] }, 2.4],
  desTireur: [{ type: 'diceAttack', kind: 'penalty', attacker: 0, attack: [5, 3] }, 1.9], desGardien: [{ type: 'diceDefense', kind: 'penalty', attacker: 0, attack: [6, 1], defense: 4, result: 'saved' }, 1.9],
  sifflet: [{ type: 'steal', player: 0, how: 'foul' }, .6], horsjeu: [{ type: 'steal', player: 0, how: 'offside' }, .95]
};
// gros plans : [vue de départ, objet visé, décalage de la caméra, angle, décalage du point visé]
const PRES = {
  pBallon: ['victoire', 'ballon', [-.15, .25, 1.15], 40], pBallonBas: ['victoire', 'ballon', [.9, -.12, -.6], 40], pBallonPlateau: ['plateau', 'ballon', [0, 4, 3.4], 34], pCoupe: ['victoire', 'cup', [-.2, .35, 1.5], 36, [0, .32, 0]],
  pPoteau: ['plateau', 'but0', [-2.6, .5, 2.2], 42, [-4.2, .7, 0]], pLucarne: ['plateau', 'but0', [-2.9, 1.7, 1.8], 46, [-4, 3, 0]], pFilet: ['plateau', 'but0', [-.6, 1.5, -3.4], 40, [0, 1.5, -1.6]], pFiletLoin: ['plateau', 'but0', [0, 3, 22], 24, [0, 1.5, 0]],
  pDes: ['desTireur', 'de0', [.9, 2.3, 2.6], 44, [.7, 0, 0]], pDeBleu: ['desGardien', 'de2', [-.7, 1.9, 2.1], 40, [0, 0, 0]], pFanion: ['plateau', 'fanion0', [.4, 1.5, 2.6], 40, [0, 1.6, 0]],
  pSifflet: ['sifflet', 'sifflet', [.35, .05, .6], 40], pCarton: ['carton', 'yellow', [.2, 0, .9], 40], pDrapeau: ['horsjeu', 'flag', [-1.9, .1, .5], 40]
};
const srv = await servir(o.racine ? path.resolve(o.racine) : RACINE), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), +(o.echelle || 2));
await p.goto(srv.url + (typeof o.adresse === 'string' ? o.adresse : ''));
await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i, null, { timeout: 30000 }); await p.waitForTimeout(1500);
const voulues = typeof o.vues === 'string' ? o.vues.split(',') : ['accueil', 'joueurs'].concat(Object.keys(VUES), Object.keys(PRES)), photo = n => p.screenshot({ path: path.join(vers, n + '.jpg'), type: 'jpeg', quality: 90 });
if (voulues.includes('accueil')) await photo('accueil');
if (voulues.includes('joueurs')) { await p.getByRole('button', { name: 'Jouer', exact: true }).click(); await p.waitForTimeout(900); await photo('joueurs'); }
await p.evaluate(() => {
  const S = SHUKIK, f = S.Avatar.presets('f'), m = S.Avatar.presets('m'); S.Menus.show('aucun');
  S.Scene.joueurs([f[0], m[0]]); S.Scene.setMode('match'); S.Scene.setInsets({ top: 70, bottom: Math.round(innerHeight * .33) });
});
await p.waitForTimeout(700);
for (const n of voulues) {
  const gros = PRES[n], v = VUES[gros ? gros[0] : n]; if (!v) continue;
  const info = await p.evaluate(async ([v, gros]) => {
    const s = SHUKIK.Scene, i = s._i, d = i._dbg; if (!d) return '2d';
    d.manual(true); s.reset({ row: 8, lane: 0 }); i._variant = i._fin = i._fete = v[2] == null ? null : v[2]; i._geste = 2; // toujours le même geste et la même fête, pour comparer
    if (v[0] === null) s.reset({ row: 5, lane: 1 }); else if (v[0].type === 'move' || v[0].type === 'steal') s.reset({ row: 6, lane: -1 });
    if (v[0]) s.play(v[0]);
    const t = ms => new Promise(r => setTimeout(r, ms)); // les promesses des cinématiques avancent entre deux images
    for (let k = 0; k < v[1] * 60; k++) { d.step(1 / 60); await Promise.resolve(); if (k % 4 === 0) await t(0); }
    d.step(gros || !v[0] ? 0 : 1 / 60);
    if (gros) { // la caméra va voir l'objet de tout près, sans les traits de vitesse
      const o = d.scene.getObjectByName(gros[1]); o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, k = gros[4] || [0, 0, 0], c = [0, 1, 2].map(i => e[12 + i] + k[i]);
      d.cam.position.set(c[0] + gros[2][0], c[1] + gros[2][1], c[2] + gros[2][2]); d.cam.up.set(0, 1, 0); d.cam.fov = gros[3]; d.cam.lookAt(c[0], c[1], c[2]); d.cam.updateProjectionMatrix(); d.cam.updateMatrixWorld(true);
      d.over.getContext('2d').clearRect(0, 0, 9999, 9999); d.raw();
    }
    return JSON.stringify(Object.assign({ des: d.dice().join() }, d.info()));
  }, [v, gros]);
  await photo(n); console.log(n, info);
}
console.log(erreurs.length ? 'ERREURS\n' + [...new Set(erreurs)].join('\n') : 'aucune erreur');
await nav.close(); srv.fermer(); process.exit(erreurs.length ? 1 : 0);
