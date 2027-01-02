/* SHUKIK : joue un match entier en touchant les vrais boutons, et signale erreurs, blocages et fluidité.
   node match.mjs [--mode=cpu|duo] [--format=express|complet] [--taille=390x844] [--vers=DOSSIER] [--adresse='?...'] [--racine=...] [--rapide] [--site=https://... : essayer la version en ligne] */
import fs from 'node:fs';
import path from 'node:path';
import { args, taille, servir, navigateur, page, RACINE } from './commun.mjs';
import { robot } from './robot.mjs';
const o = args(), vers = o.vers && path.resolve(o.vers); if (vers) fs.mkdirSync(vers, { recursive: true });
const srv = await servir(o.racine ? path.resolve(o.racine) : RACINE), nav = await navigateur(), { p, erreurs } = await page(nav, taille(o.taille), +(o.echelle || 2), +(o.graine || 7));
if (o.rapide) await p.addInitScript(() => localStorage.setItem('shukik.vitesse', '2'));
await p.goto((o.site || srv.url) + (typeof o.adresse === 'string' ? o.adresse : '')); await p.waitForFunction(() => document.querySelector('#menus button')); await p.waitForTimeout(800);
await p.getByRole('button', { name: 'Jouer', exact: true }).click(); await p.waitForTimeout(500);
if (o.mode === 'duo') await p.getByText('Même écran', { exact: true }).click();
if (o.format !== 'complet') await p.getByText('Express', { exact: true }).click();
for (let k = 0; k < 4 && !await p.getByText('Coup d’envoi').count(); k++) { // un écran par joueur : on suit le bouton principal, tout en bas
  const b = p.locator('#menus button.btn:visible').last(); await b.click({ timeout: 5000 }); await p.waitForTimeout(900);
}
await p.getByText('Coup d’envoi').click({ timeout: 8000 }); await p.waitForFunction(() => SHUKIK.Match.game, null, { timeout: 8000 });
await p.evaluate(robot);
const t0 = Date.now(); let n = 0, avant = -1, bouge = Date.now(), e;
for (;;) {
  await p.waitForTimeout(1000); e = await p.evaluate(() => ({ n: __r.n, fin: __r.fin, fps: __r.fps.slice(), half: SHUKIK.Match.game && SHUKIK.Match.game.state.half, score: SHUKIK.Match.game && SHUKIK.Match.game.state.score, err: __r.err }));
  if (e.n !== avant) { avant = e.n; bouge = Date.now(); }
  if (vers && n < 60 && n * 5000 < Date.now() - t0) await p.screenshot({ path: path.join(vers, 'match-' + String(n++).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 80 });
  if (e.fin) break;
  if (Date.now() - bouge > 45000) { erreurs.push('BLOQUÉ depuis 45 s, coup ' + e.n); if (vers) await p.screenshot({ path: path.join(vers, 'bloque.png') }); break; }
  if (Date.now() - t0 > 540000) { erreurs.push('match trop long'); break; }
}
await p.waitForTimeout(1500); if (vers) await p.screenshot({ path: path.join(vers, 'resultat.jpg'), type: 'jpeg', quality: 85 });
const f = e.fps.slice(2).sort((a, b) => a - b); erreurs.push(...e.err);
console.log(JSON.stringify({ mode: o.mode || 'cpu', taille: o.taille || '390x844', coups: e.n, secondes: Math.round((Date.now() - t0) / 1000), images_s: { mediane: f[f.length >> 1], pire5: f[Math.floor(f.length * .05)] }, termine: !!e.fin, erreurs: [...new Set(erreurs)] }, null, 1));
await nav.close(); srv.fermer(); process.exit(erreurs.length ? 1 : 0);
