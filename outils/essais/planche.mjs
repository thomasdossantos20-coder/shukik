/* SHUKIK : réunit des images en une planche. node planche.mjs --vers=planche.jpg [--largeur=300] [--colonnes=6] image1 image2...
   Comparer deux dossiers de captures : node planche.mjs --vers=x.jpg --avant=DOSSIER --apres=DOSSIER [--vues=but0,plateau] */
import fs from 'node:fs';
import path from 'node:path';
import { args, navigateur } from './commun.mjs';
const o = args(), L = +(o.largeur || 300), im = f => 'data:image/' + (f.endsWith('png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64');
let L1 = process.argv.slice(2).filter(a => !a.startsWith('--')).map(f => [f, path.basename(f).replace(/\.\w+$/, '')]);
if (o.avant && o.apres) { const v = o.vues ? o.vues.split(',').map(x => x + '.jpg') : fs.readdirSync(o.apres).filter(f => /jpg$/.test(f) && fs.existsSync(path.join(o.avant, f))); L1 = v.flatMap(f => [[path.join(o.avant, f), f.slice(0, -4) + ' AVANT'], [path.join(o.apres, f), f.slice(0, -4) + ' APRÈS']]); }
const n = +(o.colonnes || Math.min(6, L1.length)), nav = await navigateur(), p = await nav.newPage({ viewport: { width: n * (L + 8) + 8, height: 400 } });
await p.setContent('<body style="margin:0;background:#15161b;color:#fff;font:700 13px sans-serif;padding:4px;display:grid;grid-template-columns:repeat(' + n + ',' + L + 'px);gap:8px">' + L1.map(x => '<div>' + x[1] + '<img style="width:100%;display:block" src="' + im(x[0]) + '"></div>').join(''));
await p.waitForTimeout(200); await p.screenshot({ path: o.vers || 'planche.jpg', type: 'jpeg', quality: 88, fullPage: true }); await nav.close();
