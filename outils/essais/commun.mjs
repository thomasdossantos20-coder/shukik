/* SHUKIK : outils d'essai. Petit serveur local + Chrome sans fenêtre (carte graphique réelle).
   Installation, une fois : cd outils/essais && npm install */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

export function args() {
  const o = {}; process.argv.slice(2).forEach(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); if (m) o[m[1]] = m[2] === undefined ? true : m[2]; });
  return o;
}
export const taille = t => { const [w, h] = String(t || '390x844').split('x').map(Number); return { width: w, height: h }; };

export function servir(racine = RACINE) { // port libre choisi par le système : plusieurs essais peuvent tourner à la fois
  return new Promise(r => {
    const s = http.createServer((q, p) => {
      const f = path.join(racine, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
      if (!f.startsWith(racine + path.sep)) { p.writeHead(403); return p.end(); }
      fs.readFile(f, (e, d) => { if (e) { p.writeHead(404); return p.end(); } p.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); p.end(d); });
    });
    s.listen(0, '127.0.0.1', () => r({ url: 'http://127.0.0.1:' + s.address().port + '/', fermer: () => s.close() }));
  });
}
export const navigateur = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'].concat(process.platform === 'darwin' ? ['--use-angle=metal'] : []) });

export async function page(nav, vue, echelle = 2, graine = 7) {
  const c = await nav.newContext({ viewport: vue, deviceScaleFactor: echelle, hasTouch: true, isMobile: vue.width < 900 });
  const p = await c.newPage(), erreurs = [];
  p.on('pageerror', e => erreurs.push('erreur : ' + e.message));
  p.on('console', m => { if (/error|warning/.test(m.type()) && !/three(\.min)?\.js" are deprecated|favicon/.test(m.text())) erreurs.push(m.type() + ' : ' + m.text()); });
  if (graine) await p.addInitScript(g => { let a = g >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, graine);
  return { p, c, erreurs };
}
