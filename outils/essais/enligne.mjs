/* SHUKIK : un match en ligne entre deux navigateurs, avec rechargement de la page de l'invité au milieu.
   Passe par les vrais relais publics du jeu : il faut internet. node enligne.mjs [--vers=DOSSIER] [--taille=390x844] */
import fs from 'node:fs';
import path from 'node:path';
import { args, taille, servir, navigateur, page } from './commun.mjs';
import { robot } from './robot.mjs';
const o = args(), vers = o.vers && path.resolve(o.vers); if (vers) fs.mkdirSync(vers, { recursive: true });
const srv = await servir(), nav = await Promise.all([navigateur(), navigateur()]), [A, B] = await Promise.all(nav.map(n => page(n, taille(o.taille), 1, 0))); // sans graine : deux téléphones différents
for (const x of [A, B]) await x.p.addInitScript(() => localStorage.setItem('shukik.vitesse', '2'));
const photo = async n => { if (vers) { await A.p.screenshot({ path: path.join(vers, n + '-hote.jpg'), type: 'jpeg', quality: 80 }); await B.p.screenshot({ path: path.join(vers, n + '-invite.jpg'), type: 'jpeg', quality: 80 }); } };
const etat = p => p.evaluate(() => { const g = SHUKIK.Match.game; return { fin: window.__r && __r.fin, n: window.__r ? __r.n : 0, err: window.__r ? __r.err : [], jeu: g && JSON.stringify([g.state.half, g.state.score, g.state.possession, g.state.sabot.length, g.state.ball, g.state.hands.map(h => h.map(c => c.id))]), score: g && g.state.score, half: g && g.state.half, sabot: g && g.state.sabot.length }; });
const fin = async (ok, dit) => { const erreurs = [...new Set(A.erreurs.concat(B.erreurs))]; console.log(JSON.stringify({ ok, dit, erreurs }, null, 1)); await Promise.all(nav.map(n => n.close())); srv.fermer(); process.exit(ok && !erreurs.length ? 0 : 1); };
await A.p.goto(srv.url); await A.p.waitForTimeout(1500); await A.p.getByRole('button', { name: 'Jouer', exact: true }).click(); await A.p.waitForTimeout(500);
await A.p.getByText('En ligne', { exact: true }).click(); await A.p.getByText('Express', { exact: true }).click(); await A.p.getByText('Créer un salon', { exact: true }).click(); await A.p.waitForTimeout(1500);
const lien = await A.p.evaluate(() => SHUKIK.Reseau.lien()); await B.p.goto(lien); await B.p.waitForTimeout(1500);
await B.p.locator('#menus button.btn:visible').first().click(); await B.p.waitForTimeout(3000); await photo('salon');
const go = async x => { for (let k = 0; k < 25 && !await x.p.evaluate(() => !!SHUKIK.Match.game); k++) { const b = x.p.getByText('Coup d’envoi'); if (await b.count()) await b.first().click({ timeout: 800 }).catch(() => {}); await x.p.waitForTimeout(700); } };
await Promise.all([go(A), go(B)]); if (!await A.p.evaluate(() => !!SHUKIK.Match.game) || !await B.p.evaluate(() => !!SHUKIK.Match.game)) { await photo('echec'); await fin(false, 'le match n’a pas démarré'); }
await Promise.all([A, B].map(x => x.p.evaluate(robot)));
const t0 = Date.now(); let recharge = 0, egal = 0, der = null, score = null;
for (;;) {
  await A.p.waitForTimeout(700); const a = await etat(A.p), b = await etat(B.p); if (a.jeu) { der = a; score = a.score; } if (a.jeu && a.jeu === b.jeu) egal++;
  if (!recharge && a.half === 1 && a.sabot < 11) { // au milieu de la première mi-temps
    const r0 = Date.now(); await B.p.reload(); await B.p.waitForFunction(() => window.SHUKIK && SHUKIK.Match && SHUKIK.Match.game && !document.querySelector('.m.reprise'), null, { timeout: 30000 }); recharge = Date.now() - r0; await B.p.waitForTimeout(700); await photo('reprise'); await B.p.evaluate(robot);
  }
  if (a.fin && b.fin) { await A.p.waitForTimeout(1200); await photo('fin'); await fin(recharge > 0 && egal > 5, { secondes: Math.round((Date.now() - t0) / 1000), reprise_ms: recharge, fois_ou_les_deux_jeux_etaient_identiques: egal, dernier_score: score, robot: a.err.concat(b.err) }); }
  if (Date.now() - t0 > 480000) { await photo('bloque'); await fin(false, { bloque: der, a, b }); }
}
