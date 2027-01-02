/* SHUKIK : filme les buts image par image, et donne leur durée.
   node film.mjs --vers=DOSSIER [--buts=geste.fin.fete,...] [--comment=shot|penalty|freekick|shootout] [--arret : le gardien sauve] [--pas=.15] [--taille=390x844] [--largeur=150]
   Une planche par but. Durées en secondes de jeu : tir (jusqu'au suspense), but (jusqu'au filet), total de la scène. */
import fs from 'node:fs';
import path from 'node:path';
import { args, taille, servir, navigateur, page } from './commun.mjs';
const o = args(), vers = path.resolve(o.vers || 'sortie'), pas = +(o.pas || .15), L = +(o.largeur || 150); fs.mkdirSync(vers, { recursive: true });
const srv = await servir(), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), 1); await p.goto(srv.url); await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i); await p.waitForTimeout(1200);
await p.evaluate(() => { const A = SHUKIK.Avatar; SHUKIK.Menus.show('aucun'); SHUKIK.Scene.joueurs([A.presets('f')[0], A.presets('m')[0]]); SHUKIK.Scene.setMode('match'); SHUKIK.Scene.setInsets({ top: 70, bottom: Math.round(innerHeight * .33) }); SHUKIK.Scene._i._dbg.manual(true); });
for (const b of String(o.buts || '0.0.0,1.1.1,2.2.2').split(',')) {
  const r = await p.evaluate(async ([b, pas, how, L, arret]) => {
    const [g, f, c] = b.split('.').map(Number), s = SHUKIK.Scene, i = s._i, d = i._dbg, t0 = ms => new Promise(r => setTimeout(r, ms)), H = Math.round(L * innerHeight / innerWidth), im = [], reperes = [];
    s.reset({ row: 8, lane: 0 }); i._geste = g; i._variant = f; i._fin = f; i._fete = c; let t = 0; const ecoute = e => reperes.push(e.detail + ' ' + t.toFixed(2)); addEventListener('shukik:cue', ecoute);
    const jouer = async ev => { let fini = false; const a = t; s.play(ev).then(() => { fini = true; }); while (!fini && t - a < 9) { d.step(1 / 60); t += 1 / 60; if (im.length * pas <= t) { const k = document.createElement('canvas'); k.width = L; k.height = H; const x = k.getContext('2d'); x.drawImage(d.canvas, 0, 0, L, H); x.drawImage(d.over, 0, 0, L, H); x.fillStyle = '#fff'; x.font = 'bold 12px sans-serif'; x.fillText(t.toFixed(2), 4, H - 6); im.push(k); } await t0(0); } return t - a; };
    const tir = how === 'shot' ? await jouer({ type: 'shot', player: 0 }) : 0, but = await jouer(arret ? { type: 'saved', player: 1, how: how === 'shot' ? 'card' : how, ball: { row: 8, lane: 0 } } : { type: how === 'shootout' ? 'shootoutShot' : 'goal', player: 0, how: how, result: 'goal', score: [1, 0], tally: [1, 0], shots: [[true], []] }); removeEventListener('shukik:cue', ecoute);
    const n = Math.max(8, Math.min(12, Math.ceil(im.length / 3))), P = document.createElement('canvas'); P.width = n * (L + 3); P.height = Math.ceil(im.length / n) * (H + 3); const x = P.getContext('2d'); im.forEach((k, j) => x.drawImage(k, j % n * (L + 3), Math.floor(j / n) * (H + 3)));
    return { tir: +tir.toFixed(2), scene: +but.toFixed(2), reperes: reperes.join(', '), url: P.toDataURL('image/jpeg', .85) };
  }, [b, pas, o.comment || 'shot', L, !!o.arret]);
  fs.writeFileSync(path.join(vers, b + '.jpg'), Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; console.log(b, JSON.stringify(r));
}
if (erreurs.length) console.log('ERREURS\n' + [...new Set(erreurs)].join('\n')); await nav.close(); srv.fermer(); process.exit(erreurs.length ? 1 : 0);
