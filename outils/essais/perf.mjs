/* SHUKIK : temps de dessin d'une image, attente de la carte graphique comprise.
   node perf.mjs [--taille=390x844] [--echelle=2] [--adresse='?...'] [--racine=...]   -> millisecondes par image et par plan */
import path from 'node:path';
import { args, taille, servir, navigateur, page, RACINE } from './commun.mjs';
const o = args(), srv = await servir(o.racine ? path.resolve(o.racine) : RACINE), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), +(o.echelle || 2));
await p.goto(srv.url + (typeof o.adresse === 'string' ? o.adresse : '')); await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i, null, { timeout: 30000 }); await p.waitForTimeout(1200);
const r = await p.evaluate(async () => {
  const S = SHUKIK, s = S.Scene, i = s._i, d = i._dbg, out = {}, t = () => new Promise(r => setTimeout(r, 0)); S.Menus.show('aucun');
  s.joueurs([S.Avatar.presets('f')[0], S.Avatar.presets('m')[0]]); s.setMode('match'); s.setInsets({ top: 70, bottom: Math.round(innerHeight * .33) }); d.manual(true);
  const gl = d.canvas.getContext('webgl2') || d.canvas.getContext('webgl'), px = new Uint8Array(4), fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const [n, ev, sec] of [['plateau', null, .3], ['tir', { type: 'shot', player: 0 }, .6], ['but', { type: 'goal', player: 0, how: 'shot', score: [1, 0] }, 1], ['victoire', { type: 'over', winner: 0, score: [2, 1] }, 2]]) {
    s.reset({ row: 8, lane: 0 }); if (ev) s.play(ev); for (let k = 0; k < sec * 60; k++) { d.step(1 / 60); if (k % 4 === 0) await t(); }
    fin(); const m = []; for (let k = 0; k < 40; k++) { const a = performance.now(); d.step(1 / 240); fin(); m.push(performance.now() - a); } m.sort((a, b) => a - b); out[n] = { ms: +m[20].toFixed(2), pire: +m[37].toFixed(2), ...d.info() };
  }
  return out;
});
console.log(JSON.stringify(r, null, 1)); if (erreurs.length) console.log('ERREURS', erreurs); await nav.close(); srv.fermer();
