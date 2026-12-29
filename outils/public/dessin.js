/* =====================================================================
   SHUKIK : dessin des supporters du stade (outil de fabrication, pas chargé par le jeu).
   Ouvrir outils/public/index.html pour refaire assets/stade/public.webp et foule.webp.

   Chaque personnage est encré en canvas. Les couleurs ne sont pas peintes mais codées,
   pour que le jeu habille le même dessin de mille façons :
     rouge = lumière (0 encre, 1 plein jour)
     vert et bleu = matière : (0,0) neutre, (1,0) vêtement, (0,1) peau, (1,1) cheveux
   Repère d'un personnage : 160 x 232, axe x = 80, yeux y = 86, coupé à la taille.
   ===================================================================== */
(function () {
  'use strict';
  const N = [0, 0], C = [255, 0], P = [0, 255], H = [255, 255], TAU = Math.PI * 2;
  const col = (m, l) => 'rgb(' + Math.round(l * 255) + ',' + m[0] + ',' + m[1] + ')', ENCRE = 'rgb(0,0,0)';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  let g, simple = false, R = Math.random, EP = 1; // contexte, dessin simplifié, hasard, épaisseur d'encre
  const graine = s => () => { s = (s * 16807) % 2147483647; return (s & 0xffffff) / 0x1000000; };

  /* ---------- plume ---------- */
  // courbe passant par les points [x, y, coin?]
  function courbe(p, ferme, pas) {
    const n = p.length, out = [], m = ferme ? n : n - 1, q = pas || 8;
    const at = i => ferme ? p[(i + n) % n] : p[clamp(i, 0, n - 1)];
    for (let i = 0; i < m; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), kb = b[2] ? .12 : .5, kc = c[2] ? .12 : .5;
      const t0x = (c[0] - (b[2] ? b[0] : a[0])) * kb, t0y = (c[1] - (b[2] ? b[1] : a[1])) * kb, t1x = ((c[2] ? c[0] : d[0]) - b[0]) * kc, t1y = ((c[2] ? c[1] : d[1]) - b[1]) * kc;
      for (let j = 0; j < q; j++) { const t = j / q, t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2; out.push([h1 * b[0] + h2 * t0x + h3 * c[0] + h4 * t1x, h1 * b[1] + h2 * t0y + h3 * c[1] + h4 * t1y]); }
    }
    if (!ferme) out.push(p[n - 1]); return out;
  }
  function chemin(s) { g.beginPath(); s.forEach((e, i) => i ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1])); }
  function aplat(p, c, droit) { chemin(droit ? p : courbe(p, true)); g.closePath(); g.fillStyle = c; g.fill(); }
  // contour : plus gras du côté de l'ombre (en bas à droite)
  function contour(s, w, ferme) {
    w *= EP; g.strokeStyle = ENCRE; g.lineCap = 'round'; const n = s.length; let aire = 0; for (let i = 0; i < n; i++) { const a = s[i], b = s[(i + 1) % n]; aire += a[0] * b[1] - b[0] * a[1]; } const sg = aire > 0 ? 1 : -1;
    for (let i = 0; i < (ferme ? n : n - 1); i++) { const a = s[i], b = s[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, d = (dy * .45 - dx * .9) / l * sg; g.lineWidth = w * (.62 + .6 * clamp(d * .5 + .5, 0, 1)) * (.92 + .16 * Math.sin(i * .7)); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  // trait de plume : fin aux bouts
  function trait(p, w, c, bout) {
    const s = p.length > 2 ? courbe(p, false, 7) : [0, .2, .4, .6, .8, 1].map(k => [lerp(p[0][0], p[1][0], k), lerp(p[0][1], p[1][1], k)]), n = s.length - 1; g.strokeStyle = c || ENCRE; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, k = bout === 1 ? 1 - t * .9 : Math.pow(Math.sin(Math.PI * clamp(t, .06, .94)), .7); g.lineWidth = Math.max(.25, w * k * (c ? 1 : EP)); g.beginPath(); g.moveTo(s[i][0], s[i][1]); g.lineTo(s[i + 1][0], s[i + 1][1]); g.stroke(); }
  }
  // forme : aplat, intérieur découpé (ombres), encrage
  function forme(p, m, l, dedans, w) {
    const s = courbe(p, true); chemin(s); g.closePath(); g.fillStyle = col(m, l); g.fill();
    if (dedans) { g.save(); g.clip(); dedans(); g.restore(); } if (w !== 0) contour(s, w || 1.9, true); return s;
  }
  function hach(x, y, px, py, dx, dy, n, w) { if (simple) return; for (let i = 0; i < n; i++) { const k = .65 + R() * .6; trait([[x + px * i, y + py * i], [x + px * i + dx * k * .5 + dy * .06, y + py * i + dy * k * .5 - dx * .06], [x + px * i + dx * k, y + py * i + dy * k]], w || .9); } }

  /* ---------- membres ---------- */
  function membre(a, b, ra, rb, m, o) {
    o = o || {}; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux, bo = o.galbe == null ? 1.12 : o.galbe, pt = (t, r) => [a[0] + dx * t + nx * r, a[1] + dy * t + ny * r];
    const p = [pt(-.10, ra * .75), pt(.12, ra), pt(.42, lerp(ra, rb, .42) * bo), pt(.85, rb), pt(1.0, rb * .82), pt(1.0, -rb * .82), pt(.85, -rb), pt(.42, -lerp(ra, rb, .42) * bo), pt(.12, -ra), pt(-.10, -ra * .75)];
    const cote = nx * .5 + ny * .85 > 0 ? 1 : -1; // ombre franche du côté bas droit
    forme(p, m, o.l || 1, () => {
      aplat([pt(-.2, cote * ra * .15), pt(.3, cote * ra * .42), pt(.6, cote * rb * .2), pt(1.1, cote * rb * .3), pt(1.1, cote * ra * 2), pt(-.2, cote * ra * 2)], col(m, (o.l || 1) * .66));
      if (o.plis && !simple) for (let i = 0; i < o.plis; i++) { const t = .15 + .75 * (i + R() * .5) / o.plis, s = R() < .5 ? 1 : -1; trait([pt(t, s * ra), pt(t + .08, s * ra * .35), pt(t + .03, -s * ra * .25)], 1.3); }
      if (o.muscle && !simple) { trait([pt(.25, cote * ra * .35), pt(.5, cote * rb * .55), pt(.8, cote * rb * .3)], 1); }
    }, o.w);
  }
  function doigts(l) { l.forEach(d => { g.strokeStyle = ENCRE; g.lineCap = 'round'; g.lineWidth = d[4] + 2.4 * EP; g.beginPath(); g.moveTo(d[0], d[1]); g.lineTo(d[2], d[3]); g.stroke(); }); l.forEach(d => { g.strokeStyle = col(P, d[5] || 1); g.lineWidth = d[4]; g.beginPath(); g.moveTo(d[0], d[1]); g.lineTo(d[2], d[3]); g.stroke(); }); }
  function main(m, ang, type, s) { // ang : direction des doigts, s : côté du pouce
    g.save(); g.translate(m[0], m[1]); g.rotate(ang + Math.PI / 2);
    if (type === 'poing') {
      forme([[-6.5, 4], [-7.4, -3], [-5, -8.5], [1, -9.8], [6.4, -7.5], [7.4, -1], [6, 4.5], [0, 6]], P, 1, () => aplat([[2, 6], [3, -2], [8, -8], [10, 6]], col(P, .66)), 1.8);
      if (!simple) { [-3, .6, 4].forEach(x => trait([[x, -8.8], [x + .4, -5], [x, -1.6]], 1.2)); trait([[-6 * s, 1.5], [0, .2], [4.6 * s, -1]], 2.2); }
    } else if (type === 'ouverte') {
      const f = [[-4.6, -5, -9.4, -15.5, 3.1], [-1.6, -6, -3, -18.6, 3.2], [1.6, -6, 3.4, -18.2, 3.2], [4.5, -5, 9, -14.6, 2.8, .82]]; doigts(f.concat([[5.4 * s, 1.5, 12 * s, -5.4, 3.3]]));
      forme([[-6, 4], [-6.6, -3], [-4.8, -7.4], [0, -8.2], [4.8, -7.4], [6.6, -3], [5.4, 4.5], [0, 6.4]], P, 1, () => aplat([[1, 7], [3, -1], [8, -6], [9, 7]], col(P, .7)), 0);
      if (!simple) { trait([[-6.3, 3], [-6.8, -3], [-5.2, -7]], 1.3); trait([[6.2, 3.5], [6.6, -1], [6, -5]], 1.5); trait([[-4, -1.6], [0, -3], [4, -1.4]], .8); }
    } else if (type === 'plate') { // main posée ou qui applaudit
      forme([[-5, 5], [-5.6, -4], [-4.4, -14], [0, -17], [4.2, -14], [5.4, -4], [4.6, 5]], P, 1, () => aplat([[.6, 6], [2, -8], [4, -18], [8, -10], [7, 6]], col(P, .68)), 1.7);
      if (!simple) [-2, 1].forEach(x => trait([[x, -15], [x + .3, -9], [x, -4]], 1));
    }
    g.restore();
  }
  function bras(S, E, M, o) { // épaule, coude, main
    const long = o.manche === 'longue', a = Math.atan2(M[1] - E[1], M[0] - E[0]), k = o.fin || 1;
    membre(S, E, 11.5 * k, 8.8 * k, long ? C : P, { plis: long ? 3 : 0, muscle: !long });
    if (!long) { const t = .62, X = [lerp(S[0], E[0], t), lerp(S[1], E[1], t)]; membre(S, X, 13 * k, 12 * k, o.manche === 'nue' ? P : C, { plis: 2, galbe: 1 }); if (!simple && o.manche !== 'nue') { const u = Math.atan2(E[1] - S[1], E[0] - S[0]), nx = -Math.sin(u) * 11.5 * k, ny = Math.cos(u) * 11.5 * k; trait([[X[0] + nx - Math.cos(u) * 3.4, X[1] + ny - Math.sin(u) * 3.4], [X[0] - nx - Math.cos(u) * 3.4, X[1] - ny - Math.sin(u) * 3.4]], 2.2); } }
    membre(E, M, 8.6 * k, 5.6 * k, long ? C : P, { plis: long ? 3 : 0, muscle: !long, galbe: 1.18 });
    if (o.bracelet) { const X = [lerp(E[0], M[0], .82), lerp(E[1], M[1], .82)]; membre([lerp(E[0], M[0], .72), lerp(E[1], M[1], .72)], X, 6.8 * k, 6.6 * k, C, { galbe: 1, w: 1.5 }); }
    if (o.main) main([M[0] + Math.cos(a) * 5, M[1] + Math.sin(a) * 5], a + (o.tour || 0), o.main, o.pouce || 1);
  }

  /* ---------- cheveux ---------- */
  // repère de la tête : axe x = 0, yeux y = 0, crâne y = -31, menton y = 27
  function epis(n, a0, a1, rx, ry, cy, l, d) { // couronne de mèches pointues
    const p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) * Math.PI / 180, b = lerp(a0, a1, (i + .62) / n) * Math.PI / 180, k = l * (.7 + R() * .6); p.push([Math.cos(a) * rx, cy + Math.sin(a) * ry, 1]); if (i < n) p.push([Math.cos(b) * (rx + k) + (d || 0) * k * .5, cy + Math.sin(b) * (ry + k), 1]); } return p;
  }
  function frange(x0, x1, y0, y1, n, pente) { // de droite à gauche, pointes vers le bas
    const p = []; for (let i = 0; i <= n; i++) { const x = lerp(x1, x0, i / n); p.push([x, y0 - 2 + Math.abs(x) * .08, 1]); if (i < n) p.push([lerp(x1, x0, (i + .5) / n) + (pente || 0), y1 + (R() - .5) * 5, 1]); } return p;
  }
  function masse(p, o) { // aplat de cheveux, ombre en paquets, mèches d'encre et reflets
    o = o || {}; const cx = o.cx || 0, cy = o.cy == null ? -24 : o.cy, n = o.n || 22;
    forme(p, H, .56, () => {
      aplat([[5, -50], [30, -46], [44, 60], [10, 60], [15, 0], [8, -20]], col(H, .36));
      if (o.ras) return; for (let i = 0; i < n; i++) { const a = lerp(-200, 20, (i + R() * .8) / n) * Math.PI / 180, r0 = 4 + R() * 9, r1 = 21 + R() * 15, b = a + (R() - .5) * .3, lum = i % 3 === 1; if (simple && !lum) continue;
        const q = [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * .8], [cx + Math.cos(b) * (r0 + r1) * .55, cy - 3 + Math.sin(b) * (r0 + r1) * .55], [cx + Math.cos(b) * r1 * 1.1, cy + Math.sin(b) * r1 + (o.tombe == null ? 8 : o.tombe)]]; trait(q, lum ? 2.4 + R() : 1.2 + R() * .8, lum ? col(H, Math.cos(b) < .25 ? 1 : .72) : null); }
      if (o.dans) o.dans();
    }, o.w || 2.1);
  }
  const lisse = (x, y0, y1, n, w) => { for (let i = 0; i < n; i++) { const u = i / (n - 1), X = lerp(x[0], x[1], u); trait([[X, y0 + R() * 6], [X + (u - .5) * 3, (y0 + y1) / 2], [X + (u - .5) * 2, y1 - R() * 8]], i % 3 === 1 ? 1.9 : w || 1.2, i % 3 === 1 ? col(H, .9) : null); } };
  const boule = (l, r) => { l.forEach(e => { g.fillStyle = ENCRE; g.beginPath(); g.arc(e[0], e[1], r * (e[2] || 1) + 1.7 * EP, 0, TAU); g.fill(); }); l.forEach(e => { g.fillStyle = col(H, e[0] > 6 ? .4 : .56); g.beginPath(); g.arc(e[0], e[1], r * (e[2] || 1), 0, TAU); g.fill(); }); if (!simple) l.forEach((e, i) => { const q = r * (e[2] || 1), a = i * 1.9; g.strokeStyle = ENCRE; g.lineWidth = 1.1; g.beginPath(); g.arc(e[0], e[1], q * .72, a, a + 2.4); g.stroke(); if (i % 3 === 0) { g.strokeStyle = col(H, 1); g.lineWidth = 1.7; g.beginPath(); g.arc(e[0] - 1, e[1] - 1, q * .55, 3.4, 5); g.stroke(); } }); };

  const COUPES = { // dos : derrière la tête ; face : par-dessus le visage
    epis: { face: t => masse(epis(11, 172, 368, 20, 21, -13, 9).concat([[19, 4, 1], [16, -6, 1]], frange(-16, 15, -16, -4, 5, -2), [[-16, -6, 1], [-20, 5, 1]]), { n: 26 }) },
    hirsute: { dos: () => aplat(epis(9, 140, 400, 22, 24, -8, 10), col(H, .3)), face: () => masse(epis(12, 160, 380, 21, 22, -14, 12, .5).concat([[20, 10, 1], [16, -4, 1]], frange(-15, 15, -15, -1, 4, 3), [[-16, -4, 1], [-21, 11, 1]]), { n: 28 }) },
    court: { face: () => masse(epis(13, 178, 362, 18.6, 19, -14, 4.6).concat([[18.6, -3, 1], [16, -11, 1], [13, -19], [0, -22], [-13, -19], [-16, -11, 1], [-18.6, -3, 1]]), { n: 16, tombe: 0 }) },
    raie: { face: () => masse([[-19, -2, 1], [-21, -16], [-16, -31], [-2, -38], [13, -34], [21, -20], [19, -1, 1], [16, -12, 1], [10, -21], [-6, -26, 1], [-9, -16], [-16, -9, 1]], { cx: -7, cy: -30, n: 20 }) },
    meche: { face: () => masse([[-19, 3, 1], [-22, -14], [-17, -32], [-1, -40], [15, -34], [22, -17], [19, 3, 1], [16, -8, 1], [14, -18, 1], [8, -2, 1], [4, -14, 1], [-5, 1, 1], [-7, -13, 1], [-15, -1, 1], [-16, -10, 1]], { cx: 9, cy: -34, n: 24 }) },
    rase: { face: () => { masse([[-18.4, -2, 1], [-19, -16], [-13, -29], [0, -33.5], [13, -29], [19, -16], [18.4, -2, 1], [15.6, -13, 1], [11, -20], [0, -22], [-11, -20], [-15.6, -13, 1]], { ras: 1, w: 1.7 }); if (!simple) for (let i = 0; i < 26; i++) { const a = lerp(185, 355, R()) * Math.PI / 180, r = 13 + R() * 5; trait([[Math.cos(a) * r, -13 + Math.sin(a) * r], [Math.cos(a) * (r + 2.6), -13 + Math.sin(a) * (r + 2.6)]], .9); } } },
    chauve: { face: () => { [-1, 1].forEach(s => forme([[s * 18, 3, 1], [s * 21, -6], [s * 19, -17, 1], [s * 16, -10, 1]], H, s < 0 ? .7 : .45, null, 1.5)); trait([[-9, -27], [-3, -30], [4, -29]], 2.6, col(P, 1)); } },
    degarni: { face: () => { masse([[-18, 3, 1], [-22, -8], [-20, -24], [-9, -34], [5, -36], [18, -27], [22, -10], [18, 3, 1], [16, -9, 1], [13, -20, 1], [6, -26], [-6, -26], [-13, -20, 1], [-16, -9, 1]], { cx: 0, cy: -20, n: 18, tombe: -6 }); } },
    afro: { dos: () => { const l = []; for (let i = 0; i < 26; i++) { const a = lerp(140, 400, i / 25) * Math.PI / 180; l.push([Math.cos(a) * 25, -14 + Math.sin(a) * 24]); } boule(l, 7); }, face: () => { const l = []; for (let i = 0; i < 30; i++) { const a = lerp(178, 362, R()) * Math.PI / 180, r = 12 + R() * 13; l.push([Math.cos(a) * r * 1.02, -15 + Math.sin(a) * r]); } for (let i = 0; i < 6; i++) l.push([-14 + i * 5.6, -20 + (i % 2) * 2]); boule(l, 5.6); } },
    boucles: { face: () => { const l = []; for (let i = 0; i < 28; i++) { const a = lerp(176, 364, i / 27) * Math.PI / 180, r = 17 + (i % 3) * 3; l.push([Math.cos(a) * r, -13 + Math.sin(a) * r]); } for (let i = 0; i < 7; i++) l.push([-14 + i * 4.8, -17 + R() * 6]); for (let i = 0; i < 9; i++) l.push([-10 + R() * 20, -24 - R() * 6]); boule(l, 4.6); } },
    carre: { dos: () => forme([[-20, -10], [-25, 12], [-22, 27, 1], [-10, 23], [12, 23], [23, 27, 1], [25, 10], [20, -10]], H, .32, null, 2), face: () => { masse([[-17, 25, 1], [-24, 24, 1], [-25, 4], [-23, -18], [-14, -33], [1, -37], [16, -32], [23, -18], [25, 4], [24, 24, 1], [16, 25, 1], [19, 8], [16, -7, 1]].concat(frange(-16, 15, -8, -6, 7), [[-16, -7, 1], [-19, 8]]), { n: 26, tombe: 14 }); lisse([-23, -18], -8, 22, 5); } },
    long: { dos: () => forme([[-19, -14], [-26, 10], [-28, 46], [-20, 60, 1], [-12, 48, 1], [0, 54, 1], [12, 48, 1], [21, 60, 1], [28, 44], [26, 10], [19, -14]], H, .34, () => lisse([-26, 26], 6, 58, 12), 2), face: () => { masse([[-19, 34, 1], [-25, 40, 1], [-24, 8], [-23, -16], [-14, -33], [1, -37], [16, -32], [23, -16], [24, 8], [26, 40, 1], [18, 32, 1], [18, 4], [15, -12], [2, -28, 1], [-13, -13], [-18, 6]], { cx: 1, cy: -33, n: 24, tombe: 16 }); } },
    ondule: { dos: () => forme([[-18, -14], [-28, 2], [-25, 16], [-32, 30], [-26, 42], [-30, 56, 1], [-14, 50, 1], [0, 56, 1], [14, 50, 1], [30, 57, 1], [26, 42], [33, 28], [25, 14], [28, 2], [18, -14]], H, .34, () => lisse([-28, 28], 2, 56, 13), 2), face: () => { masse([[-18, 26, 1], [-28, 30], [-24, 14], [-28, 0], [-24, -20], [-12, -35], [4, -38], [19, -31], [26, -14], [27, 2], [24, 16], [29, 31], [19, 26, 1], [20, 8], [15, -10], [8, -20], [-4, -29, 1], [-10, -14], [-19, 4]], { cx: -4, cy: -34, n: 26, tombe: 14 }); } },
    queue: { dos: () => forme([[6, -32], [20, -38], [32, -26], [34, -4], [28, 20], [32, 34, 1], [20, 24], [18, 2], [16, -16]], H, .44, () => { for (let i = 0; i < 6; i++) trait([[14 + i * 2, -30], [22 + i * 2, -10], [22 + i * 1.6, 22]], i % 2 ? 2 : 1.3, i % 2 ? col(H, .85) : null); }, 2.1), face: () => { masse([[-18, 6, 1], [-22, -10], [-17, -29], [-2, -36], [14, -32], [21, -16], [18, 4, 1], [16, -9, 1], [11, -18, 1], [6, -6, 1], [2, -17, 1], [-6, -5, 1], [-9, -17, 1], [-15, -6, 1]], { cx: 12, cy: -28, n: 20, tombe: 4 }); forme([[9, -36], [15, -37], [18, -31], [12, -29]], C, 1, null, 1.4); } },
    chignon: { dos: () => forme([[-9, -40], [-6, -50], [3, -53], [11, -48], [12, -39], [4, -34]], H, .56, () => { trait([[-6, -42], [2, -49], [9, -42]], 1.5); trait([[-4, -46], [3, -51], [8, -47]], 2, col(H, 1)); }, 2.1), face: () => masse([[-18, 5, 1], [-20, -12], [-14, -30], [1, -36], [15, -30], [20, -12], [18, 5, 1], [16, -10, 1], [11, -21], [0, -25], [-11, -21], [-16, -10, 1]], { cx: 2, cy: -38, n: 20, tombe: 12 }) },
    tresses: { dos: () => [-1, 1].forEach(s => { for (let i = 0; i < 9; i++) { const y = 2 + i * 6.4, x = s * (22 + Math.sin(i * .6) * 3); forme([[x - 5, y], [x, y - 4.4], [x + 5, y], [x, y + 5]], H, i % 2 ? .5 : .66, null, 1.5); } }), face: () => { masse([[-18, 7, 1], [-22, -10], [-16, -29], [0, -36], [16, -29], [22, -10], [18, 7, 1], [15, -11], [1, -27, 1], [-15, -11]], { cx: 0, cy: -33, n: 20, tombe: 8 }); } },
    couettes: { dos: () => [-1, 1].forEach(s => forme([[s * 16, -22], [s * 28, -28], [s * 36, -14], [s * 33, 6], [s * 35, 18, 1], [s * 24, 8], [s * 20, -8]], H, s < 0 ? .56 : .42, () => { for (let i = 0; i < 4; i++) trait([[s * (18 + i * 2), -22], [s * (27 + i * 2), -10], [s * (27 + i * 2), 10]], 1.4, i % 2 ? col(H, .9) : null); }, 2)), face: () => masse([[-18, 4, 1], [-21, -12], [-15, -30], [0, -36], [15, -30], [21, -12], [18, 4, 1], [16, -6, 1]].concat(frange(-15, 15, -9, -7, 5), [[-16, -6, 1]]), { n: 20 }) },
    dreads: { dos: () => { for (let i = 0; i < 9; i++) { const x = -26 + i * 6.5; membre([x * .7, -16], [x * 1.1, 26 + (i % 3) * 5], 4.4, 3, H, { l: .5, galbe: 1, w: 1.6 }); } }, face: () => { for (let i = 0; i < 8; i++) { const a = lerp(188, 352, i / 7) * Math.PI / 180, x = Math.cos(a) * 21, y = -14 + Math.sin(a) * 10; membre([x * .3, -31], [x, y + 10], 5, 3.4, H, { l: .6, galbe: 1, w: 1.6 }); } } },
    iroquois: { face: () => { COUPES.rase.face(); masse(epis(6, 215, 325, 9, 17, -15, 13).concat([[8, -20, 1], [-8, -20, 1]]), { n: 12, tombe: -8 }); } }
  };
  const COIFFES = {
    casquette: (t, m) => { m = m || C; forme([[-20, -11, 1], [-21, -22], [-13, -35], [1, -39], [15, -34], [21, -22], [20, -11, 1], [0, -15]], m, 1, () => { aplat([[6, -40], [12, -28], [10, -8], [30, -8], [30, -40]], col(m, .66)); if (!simple) { trait([[1, -39], [-2, -27], [-1, -15]], 1.2); trait([[-12, -34], [-14, -24], [-12, -14]], 1); } }); forme([[-19, -12, 1], [-8, -17], [9, -17], [20, -12, 1], [24 + t * 6, -5], [12 + t * 9, -7], [-6 + t * 9, -7], [-21 + t * 5, -5]], m, .8, () => aplat([[-20, -7], [2, -11], [26, -8], [26, 0], [-24, 0]], col(m, .5)), 2.1); },
    bonnet: (t, m) => { m = m || C; forme([[-20, -10, 1], [-22, -24], [-13, -39], [1, -43], [15, -38], [22, -24], [20, -10, 1]], m, 1, () => { aplat([[6, -46], [12, -28], [10, -6], [30, -6], [30, -46]], col(m, .66)); if (!simple) for (let i = -3; i < 4; i++) trait([[i * 2, -42], [i * 5, -30], [i * 5.6, -18]], 1); }); forme([[-21, -8], [-22, -18], [0, -23], [22, -18], [21, -8], [0, -12]], N, .95, () => { aplat([[8, -24], [10, -6], [26, -6], [26, -24]], col(N, .62)); if (!simple) for (let i = -5; i < 6; i++) trait([[i * 3.7, -21], [i * 3.8, -11]], 1); }, 2); [[0, 0]].forEach(() => { g.fillStyle = ENCRE; g.beginPath(); g.arc(1, -45, 7.2, 0, TAU); g.fill(); g.fillStyle = col(N, .95); g.beginPath(); g.arc(1, -45, 5.4, 0, TAU); g.fill(); }); },
    bob: (t, m) => { m = m || N; forme([[-15, -20, 1], [-14, -36], [0, -40], [14, -36], [16, -20, 1]], m, .96, () => aplat([[6, -42], [8, -16], [24, -16], [24, -42]], col(m, .62))); forme([[-16, -22], [0, -25], [17, -22], [28, -7], [14, -11], [0, -12], [-14, -11], [-27, -7]], m, .86, () => { aplat([[-28, -6], [0, -14], [28, -8], [20, 0], [-24, 0]], col(m, .5)); aplat([[-17, -23], [0, -26], [18, -23], [18, -19], [0, -21.5], [-17, -19]], col(C, 1)); }, 2.1); },
    bandeau: () => forme([[-20, -12], [-19, -20], [0, -25], [19, -20], [20, -12], [0, -17]], C, 1, () => aplat([[8, -26], [9, -8], [26, -8], [26, -26]], col(C, .66)), 1.8),
    capuche: (t, m) => { forme([[-22, 24], [-27, 0], [-23, -26], [-9, -42], [6, -43], [22, -29], [27, -2], [22, 24], [17, 6], [17, -14], [9, -26], [-7, -26], [-17, -14], [-17, 6]], C, 1, () => { aplat([[6, -46], [16, -26], [18, 0], [16, 26], [34, 26], [34, -46]], col(C, .64)); if (!simple) { trait([[-22, -10], [-24, 4], [-20, 18]], 1.4); trait([[-14, -32], [-4, -38], [8, -37]], 1.3); } }, 2.2); }
  };

  /* ---------- tête ---------- */
  function tete(s, e) { // e : { h: humeur, x, y, r: inclinaison, t: rotation }
    const t = e.t || 0, F = s.f, jeune = s.age === 'enfant', vieux = s.age === 'vieux', k = (s.tete || 1), coupe = COUPES[s.coupe];
    g.save(); g.translate(e.x, e.y); g.rotate((e.r || 0) * Math.PI / 180); g.scale(k * (F ? .96 : 1), k);
    if (coupe && coupe.dos) coupe.dos(t);
    const m = s.mach || (F ? .8 : 1), ch = jeune ? 23 : F ? 25.5 : 27, cx = t * 4, bouche = e.h === 'crie' || e.h === 'joie' ? 2.4 : 0;
    // oreilles
    if (!s.cacheOreilles) [-1, 1].forEach(c => { if (c * t > .5) return; forme([[c * 17, -4], [c * 21.5, -7], [c * 22, 1], [c * 19.6, 8], [c * 16.5, 7]], P, c > 0 ? .72 : 1, () => { if (!simple) trait([[c * 18, -3], [c * 20, -2], [c * 18.6, 4]], 1.1); }, 1.6); if (F && !simple && s.boucle) { g.fillStyle = col(N, 1); g.beginPath(); g.arc(c * 20, 10, 1.9, 0, TAU); g.fill(); } });
    const visage = [[-18, -14], [-18.4, 2], [-16 * (m * .3 + .7) + cx * .4, 13], [-9.5 * m + cx, ch - 4 + bouche], [cx, ch + bouche], [9.5 * m + cx, ch - 4 + bouche], [16 * (m * .3 + .7) + cx * .4, 13], [18.4, 2], [18, -14], [12, -28], [0, -32], [-12, -28]];
    forme(visage, P, 1, () => {
      const o = col(P, .68); // ombre franche sur le côté droit, sous la frange, sous la pommette
      aplat([[11 + cx, -34, 1], [14, -14], [11.5 + cx, -3, 1], [15, 3, 1], [9 + cx, 10, 1], [10.5 + cx, 16], [3 + cx, ch + 4, 1], [24, ch + 4, 1], [24, -34, 1]], o);
      if (s.coupe !== 'chauve') aplat([[-20, -34], [20, -34], [20, -9], [8, -12], [-6, -10], [-20, -7]], o);
      if (!F && !jeune && !simple) { trait([[-14 + cx * .5, 8], [-10 + cx, 12], [-9 + cx, 17]], 1.2); hach(12 + cx * .6, 6, -.6, 2.6, -4, 3, 4, .9); }
      if (vieux && !simple) { trait([[-8 + cx, 9], [-10.5 + cx, 13], [-9.5 + cx, 18]], 1.4); trait([[8 + cx, 9], [10.5 + cx, 13], [9.5 + cx, 18]], 1.4); [-19, -22].forEach(y => trait([[-8, y], [0, y - 1.2], [8, y]], .9)); [-1, 1].forEach(c => { trait([[c * 13 + cx, 1], [c * 16 + cx * .6, -1]], .8); trait([[c * 13 + cx, 2.6], [c * 16 + cx * .6, 3.6]], .8); }); }
      if (jeune && !simple) [-1, 1].forEach(c => { hach(c * 11 + cx - 2, 8, 2, 0, -1.4, 3, 3, .8); });
      if (s.barbe) { // collier, moustache
        const b = col(H, .5), v = s.barbe; if (v !== 'moustache') aplat([[-19, 0, 1], [-15 + cx * .5, 8, 1], [-8 + cx, 9.5], [cx, 8.6], [8 + cx, 9.5], [15 + cx * .5, 8, 1], [19, 0, 1], [20, 34, 1], [-20, 34, 1]], b);
        else aplat([[-9 + cx, 12.5, 1], [-4 + cx, 8.6], [cx, 9.6], [4 + cx, 8.6], [9 + cx, 12.5, 1], [cx, 12.6]], b);
        if (v !== 'moustache') { aplat([[-6 + cx, 13], [cx, 11.6], [6 + cx, 13], [cx, 18 + bouche]], col(P, .86)); if (!simple) for (let i = 0; i < 16; i++) { const a = (R() * 2 - 1) * 14; trait([[a + cx * .8, 15 + R() * 4], [a * .92 + cx, 21 + R() * 5]], 1.2, i % 3 ? null : col(H, .9)); } }
      }
      if (s.mal && !simple) [-1, 1].forEach(c => { aplat([[c * 8 + cx, 6], [c * 14 + cx * .7, 5], [c * 14 + cx * .7, 7.6], [c * 8 + cx, 8.6]], col(C, 1)); aplat([[c * 8 + cx, 9.4], [c * 14 + cx * .7, 8.6], [c * 13.6 + cx * .7, 11], [c * 8.4 + cx, 12]], col(N, 1)); });
    }, 1.9);
    // yeux
    const ey = 0, dx = t * 5.4, fer = e.h === 'joie' || e.h === 'dodo';
    [-1, 1].forEach(c => {
      const w = 5.2 * (1 - c * t * .22) * (F || jeune ? 1.08 : 1), x = dx + c * 8.4 * (1 - Math.abs(t) * .06), hh = (F ? 3.9 : jeune ? 4.4 : 3.1) * (e.h === 'triste' ? .72 : e.h === 'crie' ? 1.12 : 1), p = e.h === 'triste' ? -1.4 : F ? .6 : 1.2;
      if (simple) { trait([[x - w, ey + c * p * .4], [x, ey - 1.6], [x + w, ey - c * p * .4]], 3.6, null, 0); if (!fer) { g.fillStyle = ENCRE; g.beginPath(); g.arc(x, ey + .8, 2.3, 0, TAU); g.fill(); } trait([[x - w - .6, ey - 7 + c * p], [x + w + .6, ey - 7 - c * p]], 2.8); return; }
      if (fer) { trait([[x - w, ey + 2], [x, ey - 3.6], [x + w, ey + 2]], 2.7); }
      else {
        aplat([[x - w, ey + (c > 0 ? 1 : -p * .5)], [x, ey - hh], [x + w, ey + (c < 0 ? 1 : -p * .5)], [x, ey + hh * .72]], col(N, 1));
        g.fillStyle = ENCRE; g.beginPath(); g.ellipse(x + dx * .08, ey - .2, w * .47, hh * .86, 0, 0, TAU); g.fill(); g.fillStyle = col(N, .45); g.beginPath(); g.ellipse(x + dx * .08, ey + hh * .36, w * .3, hh * .32, 0, 0, TAU); g.fill(); g.fillStyle = col(N, 1); g.beginPath(); g.arc(x - 1.2, ey - hh * .4, 1.15, 0, TAU); g.fill();
        trait([[x - c * (w + .4), ey + .6], [x - c * w * .2, ey - hh - .6], [x + c * (w + 1.6), ey - p]], F ? 3.2 : 2.8); trait([[x - w * .5, ey + hh * .8], [x + w * .7, ey + hh * .7]], .9); if (F) trait([[x + c * w, ey - p], [x + c * (w + 2.6), ey - p - 2.4]], 1.5);
      }
      const by = ey - (e.h === 'crie' ? 6.6 : e.h === 'joie' ? 10 : 8.2) - (F ? 1 : 0), pe = e.h === 'triste' ? -3 : e.h === 'crie' ? 2.8 : e.h === 'joie' ? -.4 : F ? .6 : 1.8;
      trait([[x - c * (w + .8), by + pe], [x + c * 1.4, by - 1.6], [x + c * (w + 1.8), by - pe * .2]], (F ? 2 : vieux ? 3.4 : 3.1), vieux ? col(H, .9) : null);
    });
    // nez
    const nx = dx * 1.15; if (!simple) { trait([[nx + 1.6, 1], [nx + 3 + t * 1.6, 7.4], [nx - .4, 9.2]], F ? 1.1 : 1.6); if (!F) aplat([[nx + 1.4, 1], [nx + 4.6 + t, 8], [nx + .4, 9.4]], col(P, .62)); }
    // bouche
    const by = jeune ? 14 : 15.4, bw = F ? 5 : 6.2, bx = cx * 1.25;
    if (e.h === 'crie') { forme([[bx - bw, by - 1.6], [bx, by - 3], [bx + bw, by - 1.6], [bx + bw * .8, by + 5], [bx, by + 7.6], [bx - bw * .8, by + 5]], P, .22, () => { aplat([[bx - bw, by - 3], [bx + bw, by - 3], [bx + bw * .8, by + .4], [bx - bw * .8, by + .4]], col(N, 1)); aplat([[bx - 3.4, by + 8], [bx, by + 3.6], [bx + 3.4, by + 8]], col(P, .6)); }, 1.6); }
    else if (e.h === 'joie') { forme([[bx - bw - 1, by - 2.4, 1], [bx, by - .8], [bx + bw + 1, by - 2.4, 1], [bx + bw * .6, by + 4], [bx, by + 5.6], [bx - bw * .6, by + 4]], P, .22, () => aplat([[bx - bw - 1, by - 3], [bx + bw + 1, by - 3], [bx + bw * .7, by + 1.4], [bx - bw * .7, by + 1.4]], col(N, 1)), 1.6); }
    else if (e.h === 'triste') trait([[bx - bw * .8, by + 2.4], [bx, by - .6], [bx + bw * .8, by + 2.4]], 1.9);
    else if (e.h === 'sourit') { trait([[bx - bw, by - 1.4], [bx, by + 1.6], [bx + bw, by - 1.8]], 2); }
    else trait([[bx - bw * .8, by], [bx, by - .5], [bx + bw * .9, by + .4]], 1.9);
    if (F && e.h !== 'crie' && e.h !== 'joie' && !simple) trait([[bx - 2, by + 3], [bx + 2, by + 3]], 1.1);
    if (coupe && coupe.face) coupe.face(t);
    if (s.lunettes) { const so = s.lunettes === 'soleil'; [-1, 1].forEach(c => { const x = dx + c * 8.6; const q = [[x - 6.6, -4.4], [x + 6.6, -4.4], [x + 6, 4.4], [x, 5.4], [x - 6, 4.4]]; if (so) { aplat(q, col(N, .1)); trait([[x - 4, -1], [x - 1, -3]], 2, col(N, .8)); } g.save(); contour(courbe(q, true), 2, true); g.restore(); }); trait([[dx - 2.4, -1.4], [dx + 2.4, -1.4]], 2.4); trait([[dx - 15, -2.6], [-18.6, -3.6]], 1.8); trait([[dx + 15, -2.6], [18.6, -3.6]], 1.8); }
    if (s.coiffe) COIFFES[s.coiffe](t, s.coiffeNeutre ? N : C);
    g.restore();
  }

  /* ---------- buste ---------- */
  function buste(s, h) { // h : épaules levées
    const w = s.ep, y = 132 - h, b = s.taille || w - 9, V = s.habit, cloth = C, nu = V === 'debardeur';
    // cou
    forme([[72, 104], [70, 120], [62, 127], [80, 140], [98, 127], [90, 120], [88, 104]], P, 1, () => { aplat([[66, 100], [94, 100], [96, 130], [84, 133], [80, 119], [70, 113]], col(P, .58)); }, 1.8);
    const pts = [[80 - (nu ? 17 : 13), 120 - h * .5], [80 - w * .62, y - 5], [80 - w, y + 3], [80 - w - 1, y + 20], [80 - b, 176], [80 - b - 2, 236, 1], [80 + b + 2, 236, 1], [80 + b, 176], [80 + w + 1, y + 20], [80 + w, y + 3], [80 + w * .62, y - 5], [80 + (nu ? 17 : 13), 120 - h * .5], [80 + 7, 131], [80, 135], [80 - 7, 131]];
    forme(pts, cloth, 1, () => {
      const o = col(cloth, .66), lon = 80 + b;
      if (V === 'raye') for (let x = 80 - w - 8, i = 0; x < 80 + w + 8; x += 11, i++) if (i % 2) aplat([[x, 100], [x + 11, 100], [x + 11, 240], [x, 240]], col(N, 1), true);
      if (V === 'veste' || V === 'manteau') { aplat([[70, 118, 1], [90, 118, 1], [97, 170], [96, 240, 1], [66, 240, 1], [64, 170]], col(N, .96)); }
      aplat([[80 + w * .5, 110, 1], [80 + w * .36, 140], [80 + b * .42, 165, 1], [80 + b * .62, 180], [80 + b * .3, 206, 1], [80 + b * .5, 240, 1], [lon + 30, 240, 1], [lon + 30, 110, 1]], V === 'raye' ? 'rgba(0,0,0,.34)' : o); // ombre franche
      aplat([[64, 126], [80, 142], [98, 126], [96, 146], [84, 152], [70, 140]], V === 'veste' || V === 'manteau' ? col(N, .6) : V === 'raye' ? 'rgba(0,0,0,.34)' : o);
      if (simple) { if (V === 'veste' || V === 'manteau') { trait([[69, 122], [63, 170], [66, 236]], 2.6); trait([[92, 122], [98, 170], [96, 236]], 2.6); } return; }
      // plis
      for (let i = 0; i < 7; i++) { const c = i % 2 ? 1 : -1, y0 = y + 22 + i * 8; trait([[80 + c * (w - 1), y0], [80 + c * (w * .62), y0 + 7 + R() * 4], [80 + c * w * (.26 + R() * .2), y0 + 3 + R() * 8]], 1.2 + R() * .9); }
      for (let i = 0; i < 4; i++) { const x = 80 + (R() - .5) * b * 1.5; trait([[x, 232], [x + 4, 216], [x + (R() - .5) * 16, 198 - R() * 14]], 1.2 + R() * .6); }
      hach(80 + b * .46, 150, 1.6, 6, 7, -4, 9, 1);
      if (V === 'maillot' || V === 'raye' || V === 'polo') { trait([[66, 124], [80, 141], [94, 124]], 3.2, col(N, 1)); trait([[64, 126], [80, 145], [96, 126]], 1.4); [-1, 1].forEach(c => trait([[80 + c * w * .55, y - 3], [80 + c * w * .72, y + 18], [80 + c * w * .62, y + 40]], 1.2)); if (V === 'maillot' && s.num) { g.save(); g.font = 'italic 800 34px "Barlow Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.fillStyle = col(N, 1); g.strokeStyle = ENCRE; g.lineWidth = 2; g.lineJoin = 'round'; g.strokeText(s.num, 79, 190); g.fillText(s.num, 79, 190); g.restore(); } if (V === 'polo') { trait([[80, 144], [80, 164]], 1.6); [150, 158].forEach(q => { g.fillStyle = ENCRE; g.beginPath(); g.arc(82.4, q, 1, 0, TAU); g.fill(); }); } }
      else if (V === 'sweat') { trait([[60, 122], [80, 148], [100, 122]], 2.4); trait([[74, 142], [72, 158], [74, 170]], 1.8, col(N, 1)); trait([[86, 142], [88, 160], [86, 173]], 1.8, col(N, 1)); trait([[56, 214], [64, 200], [96, 200], [104, 214]], 1.8); }
      else if (V === 'veste' || V === 'manteau') { [[-1, 69, 63], [1, 92, 98]].forEach(q => { trait([[q[1], 119], [q[2], 170], [q[2] + 2, 236]], 2.6); trait([[q[1], 121], [q[1] + q[0] * 13, 136], [q[1] + q[0] * 5, 146], [q[2], 166]], 2); }); hach(68, 150, 3, 5, 9, 2, 4, .9); }
      else if (V === 'doudoune') { [146, 164, 182, 200, 218].forEach(q => trait([[80 - w - 2, q], [80 - w * .4, q + 5], [80, q + 1], [80 + w * .4, q + 5], [80 + w + 2, q]], 2)); trait([[80, 136], [81, 236]], 2.2); }
      else if (V === 'debardeur') { trait([[62, 124], [70, 142], [80, 147], [90, 142], [98, 124]], 2); }
      else if (V === 'robe') { trait([[62, 126], [80, 150], [98, 126]], 2); trait([[50, 178], [80, 184], [110, 178]], 1.8); }
      else trait([[66, 125], [80, 139], [94, 125]], 2);
    }, 2.2);
    if (V === 'manteau' || V === 'sweat') [-1, 1].forEach(c => forme([[80 + c * 9, 116], [80 + c * 22, 118], [80 + c * 27, 130], [80 + c * 14, 142], [80 + c * 7, 132]], C, c > 0 ? .7 : 1, () => { if (!simple) trait([[80 + c * 12, 122], [80 + c * 20, 128], [80 + c * 13, 137]], 1.3); }, 1.9));
  }
  function bandes(p0, p1, e, n, texte) { // écharpe tendue entre deux points
    const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); g.save(); g.translate(p0[0], p0[1]); g.rotate(a);
    const hb = [[-9, -e], [l * .3, -e + 2.5], [l * .7, -e + 2.2], [l + 9, -e, 1], [l + 9, e, 1], [l * .7, e + 3.4], [l * .3, e + 3.6], [-9, e, 1]]; hb[0][2] = 1;
    forme(hb, N, 1, () => { for (let i = 0; i < n; i++) if (i % 2 === 0) aplat([[-9 + (l + 18) * i / n, -30], [-9 + (l + 18) * (i + 1) / n, -30], [-9 + (l + 18) * (i + 1) / n, 30], [-9 + (l + 18) * i / n, 30]], col(C, 1), true); if (texte) { aplat([[l * .17, -30], [l * .83, -30], [l * .83, 30], [l * .17, 30]], col(C, 1), true); if (!simple) { g.fillStyle = col(N, 1); g.font = 'italic 800 ' + (e * 1.75) + 'px "Barlow Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SHUKIK', l / 2, 2.6); } else { g.fillStyle = col(N, 1); g.fillRect(l * .27, -1, l * .46, 5); } } aplat([[-12, e * .5], [l * .5, e * .5 + 3.6], [l + 12, e * .5], [l + 12, 40], [-12, 40]], 'rgba(0,0,0,.26)'); }, 2);
    if (!simple) [[-9, -1], [l + 9, 1]].forEach(q => { for (let i = -2; i < 3; i++) trait([[q[0], i * e * .42], [q[0] + q[1] * 5.4, i * e * .46]], 1.4); }); g.restore();
  }
  function echarpeCou(s) {
    forme([[60, 122], [66, 114], [80, 124], [94, 114], [101, 122], [96, 136], [80, 143], [64, 136]], N, 1, () => { for (let i = 0; i < 7; i++) if (i % 2) aplat([[58 + i * 7, 108], [65 + i * 7, 108], [63 + i * 7, 148], [56 + i * 7, 148]], col(C, 1), true); aplat([[84, 112], [106, 112], [106, 148], [76, 148]], 'rgba(0,0,0,.32)'); }, 2);
    [[70, -3], [88, 4]].forEach((q, j) => forme([[q[0] - 6, 134], [q[0] + 6, 136], [q[0] + 6 + q[1], 190 - j * 12, 1], [q[0] - 7 + q[1], 188 - j * 12, 1]], N, 1, () => { for (let y = 138, i = 0; y < 196; y += 9, i++) if (i % 2) aplat([[50, y], [110, y + 2], [110, y + 11], [50, y + 9]], col(C, 1), true); aplat([[q[0] + 2, 130], [q[0] + 14, 130], [q[0] + 14, 200], [q[0] + 3, 200]], 'rgba(0,0,0,.3)'); }, 1.9));
  }
  function drapeau(M, ang) { // hampe tenue, étoffe qui claque
    g.save(); g.translate(M[0], M[1]); g.rotate(ang); g.strokeStyle = ENCRE; g.lineWidth = 4.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 26); g.lineTo(0, -62); g.stroke(); g.strokeStyle = col(N, .8); g.lineWidth = 2; g.stroke();
    forme([[0, -62, 1], [22, -67], [44, -58], [70, -64, 1], [66, -42], [72, -22, 1], [48, -18], [24, -26], [0, -20, 1]], C, 1, () => { aplat([[-4, -50], [24, -55], [46, -46], [76, -52], [76, -34], [46, -30], [24, -38], [-4, -34]], col(N, 1)); aplat([[24, -70], [32, -70], [36, -14], [26, -14]], 'rgba(0,0,0,.28)'); aplat([[56, -70], [66, -70], [66, -14], [54, -14]], 'rgba(0,0,0,.28)'); if (!simple) { trait([[23, -64], [28, -44], [25, -26]], 1.5); trait([[46, -56], [50, -40], [47, -20]], 1.5); } }, 2.1); g.restore();
  }

  /* ---------- attitudes ---------- */
  // calme / joie / peine ; chaque attitude place les bras, la tête et l'humeur
  const POSES = {
    croises(s) { buste(s, 0); cou(s); tete(s, { h: s.hum || 'neutre', x: 80 + s.t * 2, y: 86, t: s.t, r: s.r }); const o = bo(s), y = 176; bras([80 + s.ep - 3, 142], [80 + s.ep + 4, 180], [62, y - 4], Object.assign({}, o, { main: null })); bras([80 - s.ep + 3, 142], [80 - s.ep - 4, 182], [98, y + 6], Object.assign({}, o, { main: null })); main([102, y + 4], -.35, 'plate', 1); main([60, y - 4], Math.PI + .3, 'plate', 1); },
    genoux(s) { buste(s, 0); cou(s); [-1, 1].forEach(c => bras([80 + c * (s.ep - 3), 142], [80 + c * (s.ep + 7), 184], [80 + c * 24, 222], Object.assign(bo(s), { main: 'poing', pouce: -c }))); tete(s, { h: s.hum || 'neutre', x: 80 + s.t * 3, y: 87, t: s.t, r: s.r }); },
    bas(s) { [-1, 1].forEach(c => bras([80 + c * (s.ep - 2), 142], [80 + c * (s.ep + 5), 186], [80 + c * (s.ep + 2), 226], Object.assign(bo(s), {}))); buste(s, 0); cou(s); tete(s, { h: s.hum || 'neutre', x: 80 + s.t * 3, y: 86, t: s.t, r: s.r }); },
    menton(s) { buste(s, 0); cou(s); tete(s, { h: 'neutre', x: 80 + s.t * 2, y: 86, t: s.t, r: s.r }); bras([80 - s.ep + 3, 142], [80 - s.ep + 2, 188], [100, 186], Object.assign(bo(s), {})); bras([80 + s.ep - 3, 142], [80 + s.ep - 2, 182], [92, 124], Object.assign(bo(s), { main: 'poing', pouce: -1 })); },
    applaudit(s) { buste(s, 0); cou(s); tete(s, { h: s.hum || 'sourit', x: 80 + s.t * 3, y: 86, t: s.t, r: s.r }); bras([80 + s.ep - 3, 142], [80 + s.ep + 8, 180], [90, 166], Object.assign(bo(s), {})); bras([80 - s.ep + 3, 142], [80 - s.ep - 8, 180], [68, 166], Object.assign(bo(s), {})); main([86, 163], -Math.PI / 2 - .25, 'plate', 1); main([75, 163], -Math.PI / 2 + .3, 'plate', 1); if (!simple) { [[-1, 52], [1, 108]].forEach(q => [0, 1].forEach(i => trait([[q[1] + q[0] * i * 5, 148 - i * 3], [q[1] + q[0] * (i * 5 + 4), 141 - i * 2]], 1.5))); } },
    porteVoix(s) { buste(s, 4); cou(s); tete(s, { h: 'crie', x: 80, y: 84, t: s.t, r: s.r }); [-1, 1].forEach(c => { bras([80 + c * (s.ep - 3), 138], [80 + c * (s.ep + 12), 158], [80 + c * 22 + s.t * 4, 116], Object.assign(bo(s), {})); main([80 + c * 17 + s.t * 5, 106], -Math.PI / 2 - c * .5, 'plate', c); }); },
    telephone(s) { buste(s, 2); cou(s); tete(s, { h: 'sourit', x: 78, y: 87, t: s.t, r: s.r }); bras([80 - s.ep + 3, 142], [80 - s.ep - 4, 184], [66, 204], Object.assign(bo(s), {})); bras([80 + s.ep - 3, 140], [80 + s.ep + 14, 166], [112, 118], Object.assign(bo(s), { main: 'poing', pouce: -1 })); forme([[104, 84, 1], [119, 84, 1], [119, 112, 1], [104, 112, 1]], N, .16, () => aplat([[106, 87], [110, 87], [106, 100]], col(N, .55), true), 2); },
    echarpeBas(s) { buste(s, 0); tete(s, { h: s.hum || 'neutre', x: 80 + s.t * 2, y: 86, t: s.t, r: s.r }); [-1, 1].forEach(c => bras([80 + c * (s.ep - 3), 142], [80 + c * (s.ep + 9), 178], [80 + c * 36, 172], Object.assign(bo(s), {}))); bandes([42, 170], [118, 170], 9, 9, true); [-1, 1].forEach(c => main([80 + c * 39, 168], c > 0 ? -2.6 : -.5, 'poing', c)); },
    levesV(s) { const k = s.ep; [-1, 1].forEach(c => bras([80 + c * (k - 5), 130], [80 + c * (k + 11), 98], [80 + c * (k + 14), 56], Object.assign(bo(s), { main: 'ouverte', pouce: -c }))); buste(s, 8); cou(s); tete(s, { h: 'crie', x: 80 + s.t * 2, y: 83, t: s.t, r: s.r || -3 }); },
    poings(s) { const k = s.ep; bras([80 - k + 5, 130], [80 - k - 12, 102], [80 - k - 2, 60], Object.assign(bo(s), { main: 'poing', pouce: 1 })); bras([80 + k - 5, 130], [80 + k + 12, 100], [80 + k + 4, 54], Object.assign(bo(s), { main: 'poing', pouce: -1 })); buste(s, 8); cou(s); tete(s, { h: 'joie', x: 80 + s.t * 2, y: 83, t: s.t, r: s.r || 3 }); },
    poing(s) { const k = s.ep; bras([80 + k - 5, 130], [80 + k + 8, 94], [80 + k + 2, 48], Object.assign(bo(s), { main: 'poing', pouce: -1 })); buste(s, 5); cou(s); tete(s, { h: 'crie', x: 78, y: 84, t: s.t, r: -5 }); bras([80 - k + 3, 140], [80 - k - 9, 180], [58, 150], Object.assign(bo(s), { main: 'poing', pouce: 1 })); },
    echarpeHaut(s) { const k = s.ep; [-1, 1].forEach(c => bras([80 + c * (k - 5), 130], [80 + c * (k + 14), 96], [80 + c * (k + 13), 52], Object.assign(bo(s), {}))); buste(s, 8); tete(s, { h: 'joie', x: 80, y: 84, t: s.t, r: s.r }); bandes([80 - k - 13, 38], [80 + k + 13, 38], 10.5, 11, true); [-1, 1].forEach(c => main([80 + c * (k + 14), 40], -Math.PI / 2, 'poing', -c)); },
    drapeau(s) { const k = s.ep; buste(s, 6); bras([80 + k - 5, 132], [80 + k + 9, 120], [80 + k - 4, 82], Object.assign(bo(s), {})); drapeau([80 + k - 8, 74], -.5 - 0); main([80 + k - 6, 78], -Math.PI / 2, 'poing', -1); cou(s); tete(s, { h: 'crie', x: 74, y: 87, t: s.t, r: -4 }); bras([80 - k + 4, 134], [80 - k - 10, 104], [80 - k - 6, 66], Object.assign(bo(s), { main: 'poing', pouce: 1 })); },
    clapHaut(s) { const k = s.ep; [-1, 1].forEach(c => bras([80 + c * (k - 6), 130], [80 + c * (k + 6), 92], [80 + c * 11, 44], Object.assign(bo(s), {}))); main([88, 40], -Math.PI / 2 - .2, 'plate', 1); main([73, 40], -Math.PI / 2 + .25, 'plate', 1); buste(s, 8); cou(s); tete(s, { h: 'joie', x: 80, y: 88, t: s.t, r: s.r }); },
    mainsTete(s) { const k = s.ep; [-1, 1].forEach(c => bras([80 + c * (k - 5), 134], [80 + c * (k + 13), 98], [80 + c * 24, 68], Object.assign(bo(s), {}))); buste(s, 6); cou(s); tete(s, { h: s.coupe === 'chauve' ? 'crie' : 'triste', x: 80 + s.t * 2, y: 88, t: s.t, r: s.r }); [-1, 1].forEach(c => main([80 + c * 20, 63], c > 0 ? -2.5 : -.64, 'plate', c)); },
    cacheVisage(s) { buste(s, 0); cou(s); tete(s, { h: 'triste', x: 80, y: 92, t: 0, r: 3 }); [-1, 1].forEach(c => { bras([80 + c * (s.ep - 3), 140], [80 + c * (s.ep - 2), 176], [80 + c * 13, 128], Object.assign(bo(s), {})); main([80 + c * 9, 112], -Math.PI / 2 + c * .12, 'plate', -c); }); },
    baisse(s) { [-1, 1].forEach(c => bras([80 + c * (s.ep - 3), 146], [80 + c * (s.ep + 2), 190], [80 + c * (s.ep - 4), 228], Object.assign(bo(s), {}))); buste(s, -4); cou(s); tete(s, { h: 'triste', x: 80 + s.t * 5, y: 96, t: s.t * 1.2, r: s.t * 9 }); },
    front(s) { buste(s, 0); cou(s); tete(s, { h: 'triste', x: 79, y: 89, t: s.t, r: -5 }); bras([80 - s.ep + 3, 142], [80 - s.ep - 2, 184], [66, 214], Object.assign(bo(s), {})); bras([80 + s.ep - 3, 140], [80 + s.ep + 14, 126], [100, 78], Object.assign(bo(s), {})); main([94, 73], -2.75, 'plate', 1); },
    rale(s) { const k = s.ep; [-1, 1].forEach(c => bras([80 + c * (k - 3), 142], [80 + c * (k + 7), 176], [80 + c * (k + 21 - k * .25), 146], Object.assign(bo(s), { main: 'ouverte', pouce: -c, tour: c * .5 }))); buste(s, 5); cou(s); tete(s, { h: 'crie', x: 80, y: 86, t: s.t, r: s.r }); }
  };
  const bo = s => ({ manche: s.manche || 'courte', fin: s.fin || 1, bracelet: s.bracelet });
  const cou = s => { if (s.echarpe) echarpeCou(s); };

  /* ---------- les 28 supporters ----------
     f : femme · ep : demi-largeur d'épaules · t : tête tournée · p : [calme, joie, peine] */
  const GENS = [
    { coupe: 'epis', ep: 42, habit: 'maillot', num: '10', t: .3, p: ['genoux', 'levesV', 'mainsTete'] },
    { f: 1, coupe: 'queue', ep: 34, fin: .84, habit: 'maillot', num: '7', t: -.4, p: ['applaudit', 'poings', 'cacheVisage'], boucle: 1 },
    { coupe: 'raie', ep: 43, habit: 'veste', manche: 'longue', t: -.25, lunettes: 'vue', p: ['croises', 'poing', 'front'] },
    { f: 1, coupe: 'long', ep: 34, fin: .82, habit: 'tshirt', t: .35, p: ['bas', 'levesV', 'mainsTete'], cacheOreilles: 1 },
    { age: 'enfant', coupe: 'hirsute', ep: 33, fin: .86, habit: 'maillot', num: '9', t: .2, p: ['genoux', 'poings', 'baisse'], k: .78, tete: 1.17 },
    { coupe: 'chauve', barbe: 'collier', ep: 47, fin: 1.16, habit: 'raye', t: -.15, p: ['croises', 'levesV', 'mainsTete'], mach: 1.15 },
    { f: 1, coupe: 'afro', ep: 35, fin: .86, habit: 'debardeur', manche: 'nue', t: -.2, p: ['applaudit', 'clapHaut', 'rale'], boucle: 1 },
    { coupe: 'court', coiffe: 'casquette', ep: 42, habit: 'polo', t: .4, p: ['porteVoix', 'poing', 'front'] },
    { age: 'vieux', coupe: 'degarni', barbe: 'moustache', ep: 40, habit: 'manteau', manche: 'longue', echarpe: 1, t: .2, p: ['genoux', 'poing', 'baisse'], gris: 1 },
    { f: 1, coupe: 'carre', ep: 33, fin: .8, habit: 'sweat', manche: 'longue', t: .25, lunettes: 'vue', p: ['echarpeBas', 'echarpeHaut', 'cacheVisage'], cacheOreilles: 1 },
    { coupe: 'dreads', ep: 43, habit: 'tshirt', t: -.35, p: ['bas', 'clapHaut', 'mainsTete'], bracelet: 1 },
    { coupe: 'meche', ep: 41, habit: 'sweat', manche: 'longue', t: .3, p: ['telephone', 'levesV', 'front'] },
    { age: 'enfant', f: 1, coupe: 'couettes', ep: 30, fin: .78, habit: 'maillot', num: '8', t: -.2, p: ['applaudit', 'levesV', 'baisse'], k: .76, tete: 1.2, mal: 1 },
    { coupe: 'boucles', barbe: 'collier', ep: 44, habit: 'maillot', num: '6', t: -.3, p: ['porteVoix', 'poings', 'rale'] },
    { age: 'vieux', f: 1, coupe: 'chignon', ep: 35, fin: .88, habit: 'manteau', manche: 'longue', t: .15, lunettes: 'vue', p: ['genoux', 'clapHaut', 'cacheVisage'], gris: 1, boucle: 1 },
    { coupe: 'rase', ep: 46, fin: 1.12, habit: 'debardeur', manche: 'nue', t: .25, p: ['croises', 'drapeau', 'mainsTete'], mach: 1.1, bracelet: 1 },
    { f: 1, coupe: 'ondule', ep: 34, fin: .82, habit: 'veste', manche: 'longue', t: -.35, p: ['menton', 'poings', 'front'], cacheOreilles: 1 },
    { coupe: 'court', coiffe: 'bonnet', ep: 43, habit: 'doudoune', manche: 'longue', t: -.2, barbe: 'collier', p: ['bas', 'levesV', 'baisse'] },
    { f: 1, coupe: 'tresses', ep: 34, fin: .84, habit: 'maillot', num: '11', t: .3, p: ['echarpeBas', 'echarpeHaut', 'mainsTete'], mal: 1 },
    { coupe: 'hirsute', ep: 42, habit: 'raye', t: -.4, p: ['menton', 'poing', 'rale'], coiffe: 'bandeau' },
    { age: 'vieux', coupe: 'chauve', lunettes: 'vue', ep: 41, habit: 'polo', t: -.3, p: ['applaudit', 'levesV', 'front'], gris: 1 },
    { f: 1, coupe: 'court', ep: 35, fin: .86, habit: 'doudoune', manche: 'longue', t: .2, p: ['porteVoix', 'clapHaut', 'rale'], boucle: 1, echarpe: 1 },
    { coupe: 'epis', ep: 41, habit: 'tshirt', t: .45, lunettes: 'soleil', p: ['croises', 'poings', 'baisse'] },
    { age: 'enfant', coupe: 'raie', coiffe: 'casquette', ep: 32, fin: .84, habit: 'raye', t: .3, p: ['bas', 'poing', 'cacheVisage'], k: .8, tete: 1.15 },
    { f: 1, coupe: 'long', coiffe: 'bob', coiffeNeutre: 1, ep: 34, fin: .82, habit: 'tshirt', t: -.25, p: ['telephone', 'drapeau', 'cacheVisage'], cacheOreilles: 1 },
    { coupe: 'iroquois', ep: 44, fin: 1.08, habit: 'maillot', num: '4', t: .2, p: ['porteVoix', 'levesV', 'mainsTete'], mal: 1, bracelet: 1 },
    { coupe: 'raie', barbe: 'collier', ep: 45, fin: 1.06, habit: 'manteau', manche: 'longue', t: .35, echarpe: 1, p: ['bas', 'poing', 'front'] },
    { f: 1, coupe: 'boucles', coiffe: 'capuche', ep: 35, fin: .86, habit: 'sweat', manche: 'longue', t: -.15, p: ['menton', 'poings', 'baisse'], cacheOreilles: 1 }
  ];
  function supporter(ctx, i, humeur, x, y, w, detail) { // dessine dans une case de largeur w (hauteur w * 1.45)
    const s = GENS[i], e = w / 160, k = s.k || 1; g = ctx; simple = !detail; EP = detail ? 1.12 : 1.75; R = graine(i * 977 + humeur * 131 + 7);
    g.save(); g.beginPath(); g.rect(x, y, w, w * 1.45); g.clip(); g.translate(x, y); g.scale(e, e); g.translate(80, 232); g.scale(k * .97, k * .97); g.translate(-80, -232);
    POSES[s.p[humeur]](s); g.restore();
  }
  window.Dessin = { supporter: supporter, GENS: GENS, POSES: POSES };
})();
