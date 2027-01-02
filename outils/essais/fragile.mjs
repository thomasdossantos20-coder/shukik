/* SHUKIK : cas difficiles. Carte graphique perdue puis retrouvée en plein match, mouvement réduit, rotation de l'écran.
   node fragile.mjs --vers=DOSSIER */
import fs from 'node:fs';
import path from 'node:path';
import { args, servir, navigateur, page } from './commun.mjs';
const o = args(), vers = path.resolve(o.vers || 'sortie'); fs.mkdirSync(vers, { recursive: true });
const srv = await servir(), nav = await navigateur(), dit = {}; let mauvais = 0;
for (const calme of [false, true]) {
  const { p, erreurs } = await page(nav, { width: 390, height: 844 }, 2), nom = calme ? 'calme' : 'normal'; if (calme) await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url); await p.waitForFunction(() => window.SHUKIK && SHUKIK.Scene && SHUKIK.Scene._i); await p.waitForTimeout(1200);
  await p.evaluate(() => { const A = SHUKIK.Avatar; SHUKIK.Menus.show('aucun'); SHUKIK.Match.start({ mode: 'cpu', format: 'express', seed: 5, starter: 0, players: [{ name: 'Un', avatar: A.presets('f')[0] }, { name: 'Deux', avatar: A.presets('m')[0] }] }); }); await p.waitForTimeout(5000);
  await p.screenshot({ path: path.join(vers, nom + '-1.jpg'), type: 'jpeg', quality: 85 });
  const img = () => p.evaluate(() => { const d = SHUKIK.Scene._i._dbg, c = document.createElement('canvas'); c.width = c.height = 32; d.raw(); c.getContext('2d').drawImage(d.canvas, 0, 0, 32, 32); const x = c.getContext('2d').getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < x.length; i += 4) s += x[i] + x[i + 1] + x[i + 2]; return Math.round(s / 3072); });
  const avant = await img(); await p.evaluate(() => SHUKIK.Scene._i._dbg.lose()); await p.waitForTimeout(900); await p.evaluate(() => SHUKIK.Scene._i._dbg.restore()); await p.waitForTimeout(1800);
  const apres = await img(); await p.screenshot({ path: path.join(vers, nom + '-2-carte-retrouvee.jpg'), type: 'jpeg', quality: 85 });
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(900); await p.screenshot({ path: path.join(vers, nom + '-3-couche.jpg'), type: 'jpeg', quality: 85 });
  const e = [...new Set(erreurs)].filter(x => !/Context (Lost|Restored)|CONTEXT_LOST/i.test(x)), ok = avant > 20 && Math.abs(avant - apres) < 12 && !e.length; if (!ok) mauvais++;
  dit[nom] = { luminosite: [avant, apres], sorte: await p.evaluate(() => SHUKIK.Scene.kind), erreurs: e, ok };
}
console.log(JSON.stringify(dit, null, 1)); await nav.close(); srv.fermer(); process.exit(mauvais ? 1 : 0);
