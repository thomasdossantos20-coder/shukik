/* =====================================================================
   SHUKIK : avatars dessinés en SVG, dans le style des cartes (encre, hachures, ombres franches).
   S.Avatar.presets('f'|'m') -> cfg[]      S.Avatar.random('f'|'m') -> cfg
   S.Avatar.svg(cfg, {team:0|1, mood:'normal'|'joie'|'triste', cadre:'visage'?}) -> chaîne SVG
   cadre:'visage' resserre sur la tête, pour les petites tailles (moins de 60 px)
   cfg = { genre, peau, trait, coupe, teinte, regard, yeux, acc:[...], num }
   Repère : 400 x 400, axe du visage x = 200, yeux y = 174, menton y = 252.
   ===================================================================== */
(function (S) {
  'use strict';

  const INK = '#0d0e12';
  const PEAUX = { // base, ombre, lumière
    claire:  ['#f7cfae', '#c98a66', '#ffeedd'],
    peche:   ['#efb98c', '#bd7a50', '#ffe0c0'],
    doree:   ['#dd9f6c', '#a4633a', '#f9cda0'],
    caramel: ['#bf8050', '#814a28', '#e4ae7e'],
    brune:   ['#8d5736', '#552f17', '#bd835a'],
    ebene:   ['#65402b', '#371e10', '#96664a']
  };
  const TEINTES = { // base, ombre, reflet
    noir:    ['#1f1c1f', '#0c0b0e', '#94664a'],
    brun:    ['#3d251a', '#1c0f0a', '#a86a42'],
    chatain: ['#74482a', '#3b2011', '#cf9560'],
    blond:   ['#dcb56a', '#90652b', '#fbe9b8'],
    roux:    ['#b4491f', '#5f1e0a', '#f0935a'],
    platine: ['#d9dce4', '#8a92a8', '#ffffff'],
    rouge:   ['#a0141d', '#4c050b', '#ea5a50'],
    nuit:    ['#1c2a52', '#0b1127', '#6d8fd6']
  };
  const YEUX = {
    brun: ['#8a4a1e', '#3a1b08'], noisette: ['#b3762a', '#553008'], vert: ['#3f9b4a', '#123f1c'],
    bleu: ['#2f8bff', '#0b2f86'], gris: ['#7d8ba6', '#2b3448'], noir: ['#4a3128', '#160c08']
  };
  // ouverture (haut, bas), pente vers l'extérieur, pente du sourcil
  const REGARDS = {
    franc:     { h: 0,  b: 0,  p: 0,  s: 0 },
    percant:   { h: -3, b: -2, p: 3,  s: 3 },
    doux:      { h: 2,  b: 1,  p: -2, s: -4 },
    malicieux: { h: -2, b: 0,  p: 1,  s: -1 }
  };

  let serie = 0;
  const f = function (n) { return Math.round(n * 10) / 10; };
  const AMBRE = '#ffb765'; // lumière des projecteurs, en haut à droite, comme sur les cartes
  const memo = {};
  const mel = function (a, b, k) { // mélange de deux couleurs
    const c = a + b + k; if (memo[c]) return memo[c];
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); let o = 0;
    [16, 8, 0].forEach(function (s) { const u = x >> s & 255, v = y >> s & 255; o |= Math.round(u + (v - u) * k) << s; });
    return memo[c] = '#' + (o + 16777216).toString(16).slice(1);
  };

  /* ---------- outils de dessin ---------- */
  const aplat = function (d, c, plus) { return '<path d="' + d + '" fill="' + c + '"' + (plus || '') + '/>'; };
  const ligne = function (d, c, w, plus) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (plus || '') + '/>'; };
  // trait de plume : fin aux deux bouts, épais au milieu
  // (points écrits à la suite du départ, sans zéro ni espace inutile : le dessin pèse un tiers de moins)
  function trace(x, y, l) {
    const X = f(x), Y = f(y); let d = 'M' + X + ' ' + Y + 'q', px = X, py = Y;
    for (let i = 0; i < l.length; i += 2) {
      [f(l[i] - px), f(l[i + 1] - py)].forEach(function (v, k) { const t = ('' + v).replace(/^(-?)0\./, '$1.'); d += (i || k) && t[0] !== '-' ? ' ' + t : t; });
      if (i % 4 === 2) { px = f(l[i]); py = f(l[i + 1]); }
    }
    return d + 'z';
  }
  function pd(x1, y1, cx, cy, x2, y2, w) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
    return trace(x1, y1, [cx + nx, cy + ny, x2, y2, cx - nx, cy - ny, x1, y1]);
  }
  // griffe : large au départ, effilée à l'arrivée
  function gd(x1, y1, cx, cy, x2, y2, w) {
    const dx = cx - x1, dy = cy - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    return trace(x1 + nx, y1 + ny, [cx + nx * .6, cy + ny * .6, x2, y2, cx - nx * .6, cy - ny * .6, x1 - nx, y1 - ny]);
  }
  const plume = function (x1, y1, cx, cy, x2, y2, w, c) { return aplat(pd(x1, y1, cx, cy, x2, y2, w), c || INK); };
  const griffe = function (x1, y1, cx, cy, x2, y2, w, c) { return aplat(gd(x1, y1, cx, cy, x2, y2, w), c || INK); };
  // contour en mèches : points [x, y, courbure], courbure > 0 = bombé vers l'extérieur (sens horaire)
  function meches(pts, k, ouvert) {
    k = k == null ? .12 : k;
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    const n = pts.length + (ouvert ? 0 : 1);
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1], b = pts[i % pts.length], c = b[2] == null ? k : b[2];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      d += 'Q' + f((a[0] + b[0]) / 2 + dy * c) + ' ' + f((a[1] + b[1]) / 2 - dx * c) + ' ' + f(b[0]) + ' ' + f(b[1]);
    }
    return d + (ouvert ? '' : 'Z');
  }
  // contour moutonné (cheveux bouclés) : arcs entre points répartis sur une ellipse
  function mousse(cx, cy, rx, ry, a0, a1, n, r) {
    let d = '';
    for (let i = 0; i <= n; i++) {
      const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180, w = i % 2 ? 1.04 : .98;
      d += (i ? 'A' + r + ' ' + r + ' 0 0 1 ' : 'M') + f(cx + Math.cos(a) * rx * w) + ' ' + f(cy + Math.sin(a) * ry * w);
    }
    return d;
  }
  // hasard stable : le même avatar est toujours dessiné pareil
  const alea = function (i) { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  // morceau t0..t1 d'une courbe p0, c, p1
  function bout(q, t0, t1) {
    const P = function (t) { const e = 1 - t; return [e * e * q[0] + 2 * e * t * q[2] + t * t * q[4], e * e * q[1] + 2 * e * t * q[3] + t * t * q[5]]; };
    const a = P(t0), b = P(t1), m = P((t0 + t1) / 2); return [a[0], a[1], 2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2, b[0], b[1]];
  }
  // hachures à la plume : n traits parallèles de (x, y), pas (px, py), direction (dx, dy)
  function hachures(x, y, px, py, dx, dy, n, w, c) {
    let o = '';
    for (let i = 0; i < n; i++) { const k = .72 + alea(i + n) * .5, X = x + px * i, Y = y + py * i; o += pd(X, Y, X + dx * k * .5 + dy * .06, Y + dy * k * .5 - dx * .06, X + dx * k, Y + dy * k, w || 1.2); }
    return aplat(o, c || INK);
  }

  /* ---------- cheveux ---------- */
  const mi = function (H) { return mel(H[0], H[1], .5); };
  // les six points de la courbe d'une mèche : de la racine vers le contour, en retombant
  const chute = function (cx, cy, x, y) { return [cx + (x - cx) * .1, cy, cx + (x - cx) * .9, cy + (y - cy) * .3, x, y]; };
  /* Encrage d'une masse de cheveux d'après son contour : chaque creux devient un trait qui remonte vers la racine,
     chaque pointe reçoit ses brins ; un anneau de lumière brisé passe au milieu, plus vif du côté des projecteurs.
     o : n brins, g graine, a [début, fin] de l'anneau, c courbe(cx, cy, x, y), m intensité */
  function brins(pts, cx, cy, H, o) {
    o = o || {}; const g = o.g || 0, n = o.n || 54, an = o.a || [.34, .66], cb = o.c || chute, m = pts.length, L = []; let tot = 0;
    let encre = '', creux = '', sombre = '', demi = '', clair = '', vif = '', reste = '';
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(l); tot += l; }
    const ajoute = function (q, t0, t1, w, gr) { const b = bout(q, t0, t1); return (gr ? gd : pd)(b[0], b[1], b[2], b[3], b[4], b[5], w); };
    for (let i = 0; i < n; i++) {
      let s = (i + alea(i + g) * .8) / n * tot, k = 0; while (s > L[k] && k < m - 1) s -= L[k++];
      const a = pts[k], b = pts[(k + 1) % m], t = s / L[k], x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, u = alea(i + g + 50), v = alea(i + g + 90), q = cb(cx + (v - .5) * (o.e || 30), cy + (u - .5) * (o.e || 30) * .55, x, y), dr = Math.max(0, Math.min(1, (x - 120) / 170));
      if (Math.hypot(x - cx, y - cy) < 16) continue;
      if (i % 3 === 0) sombre += ajoute(q, .42 + u * .2, 1, 3 + v * 4.5);
      demi += ajoute(q, .12 + u * .16, .7 + v * .25, 1.6 + v * 2.2);
      const dh = y < cy + 22 ? .2 : 0; // mèches dressées : la lumière monte vers la pointe
      if (i % 4 !== 1) clair += ajoute(q, an[0] + dh + (u - .5) * .16, Math.min(.97, an[1] + dh + (v - .5) * .26), 1.1 + u * 1.7 + dr * .6);
      if (o.b && i % 2) reste += ajoute(q, o.b[0] + (u - .5) * .1, Math.min(.98, o.b[1] + (v - .5) * .1), 1 + v * 1.3); // second reflet, plus bas
      if (y < cy + 50 && dr > .45 && i % 4) clair += ajoute(q, .55 + u * .2, .9 + v * .08, .9 + u * 1.2); // pointes éclairées
      if (i % 2 && dr > .3) vif += ajoute(q, an[0] + .08 + u * .06, an[1] - .1 + v * .06, .8 + dr * 1.1);
      encre += ajoute(q, .04 + u * .5, .8 + v * .2, .5 + u * .75);
    }
    for (let i = 0; i < m; i++) { // creux et pointes
      const a = pts[(i + m - 1) % m], b = pts[i], c = pts[(i + 1) % m], ax = b[0] - a[0], ay = b[1] - a[1], bx = c[0] - b[0], by = c[1] - b[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (Math.hypot(b[0] - cx, b[1] - cy) < 22) continue; const q = cb(cx, cy, b[0], b[1]), e = (ax * by - ay * bx) / (la * lb || 1);
      if (e < -.25) { const r = bout(q, .46 - alea(i + g) * .2, 1); creux += gd(r[4], r[5], r[2], r[3], r[0], r[1], 4.2 + alea(i + g + 7) * 1.8); }
      else if (e > .5 || (e > 0 && ax * bx + ay * by < 0)) { sombre += ajoute(q, .7, 1, 4); encre += ajoute(q, .52, .97, 1.2); }
    }
    return aplat(demi, mel(H[0], H[2], .2)) + aplat(sombre, mi(H)) + (reste ? aplat(reste, mel(H[0], H[2], .42)) : '') + aplat(clair, mel(H[0], H[2], o.m || .72)) + aplat(vif, mel(H[2], '#ffe9c8', .4)) + aplat(encre + creux, mel(INK, H[1], .25));
  }
  // cheveux fous qui s'échappent du contour, dorés du côté des projecteurs ; lim : plus bas, rien ne dépasse
  function folles(pts, cx, cy, n, g, lim, H) {
    let e = '', l = ''; const m = pts.length; lim = lim || 130;
    for (let i = 0, k = 0; i < n * 3 && k < n; i++) {
      const j = Math.floor(alea(i + g + 300) * m), a = pts[j], b = pts[(j + 1) % m], t = alea(i + g + 340), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      if (y > lim || y < 24 || (Math.abs(x - 200) < 58 && y > 84)) continue; k++;
      const d = Math.hypot(x - cx, y - cy) || 1, ux = (x - cx) / d, uy = (y - cy) / d, r = 9 + alea(i + g + 380) * 13, s = ux < -.2 ? 1 : ux > .2 ? -1 : alea(i + g + 420) < .5 ? -1 : 1, z = alea(i + g + 460) * 9, h = Math.min(d * .7, 34);
      // la mèche part de la masse, la suit, puis rebique
      const X = x + ux * r + uy * s * z, Y = Math.max(13, y + uy * r - ux * s * z), xc = x + ux * r * .2 - uy * s * 7, yc = y + uy * r * .2 + ux * s * 7;
      e += pd(x - ux * h, y - uy * h, xc, yc, X, Y, 1.5); if (x > 190) l += pd(x - ux * h * .8, y - uy * h * .8, xc, yc, X, Y, .75);
    }
    return aplat(e, mel(INK, H[1], .3)) + aplat(l, AMBRE);
  }
  // masse de cheveux : aplat, ombres et brins découpés dedans, liseré des projecteurs en haut à droite, contour plein et délié
  function masse(d, H, dedans, dessus, ep) {
    const id = 'av' + (++serie), cl = ' clip-path="url(#' + id + ')"';
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' + aplat(d, INK, ' transform="translate(-1 2)"') + '<g' + cl + '>' + aplat('M0 0H400V400H0Z', H[1]) + aplat('M186 -20H420V150L300 168L268 120L216 74Z', mel(AMBRE, H[2], .25)) +
      '<g transform="translate(-2.4 3.2)"' + cl + '>' + aplat(d, H[0]) + (dedans || '') + '</g></g>' + '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (ep || 3.3) + '" stroke-linejoin="miter" stroke-miterlimit="5"/>' + (dessus || '');
  }
  const ombre = function (d, H) { return aplat(d, mi(H), ' transform="translate(0 -11)"') + aplat(d, H[1]); }; // deux tons francs
  // coupe en mèches : contour, ombres, encrage, cheveux fous
  function tignasse(pts, k, H, o) {
    const d = meches(pts, k); return { d: d, t: masse(d, H, (o.ombre ? ombre(o.ombre, H) : '') + brins(pts, o.x || 202, o.y || 72, H, o), o.folles ? folles(pts, o.x || 202, o.y || 72, o.folles, o.g || 0, o.lim, H) : '', o.ep) };
  }
  // tresse ou dread : perles d'encre, torsades et reflets le long de la courbe q
  function corde(q, w, H, dread) {
    const d = 'M' + q[0] + ' ' + q[1] + 'Q' + q[2] + ' ' + q[3] + ' ' + q[4] + ' ' + q[5], P = function (t) { return bout(q, t, t); }, pas = dread ? w * .64 : w * .76;
    let l = 0, a = [q[0], q[1]]; for (let i = 1; i <= 12; i++) { const b = P(i / 12); l += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; }
    const n = Math.max(3, Math.round(l / pas)); let e = '', c = '', s = '';
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, p = P(t), r = P(Math.min(1, t + .03)), o = P(Math.max(0, t - .03)), L = Math.hypot(r[0] - o[0], r[1] - o[1]) || 1, tx = (r[0] - o[0]) / L, ty = (r[1] - o[1]) / L, nx = -ty, ny = tx, h = w * .52, z = i % 2 ? 1 : -1;
      const A = [p[0] + nx * h * z - tx * pas * .5, p[1] + ny * h * z - ty * pas * .5], B = [p[0] - nx * h * (dread ? 1 : .2) * z + tx * pas * .5, p[1] - ny * h * (dread ? 1 : .2) * z + ty * pas * .5];
      e += gd(A[0], A[1], p[0] + tx * 2, p[1] + ty * 2, B[0], B[1], dread ? 1.8 : 2.6);
      if (!dread || i % 2) c += pd(p[0] - nx * h * .15 - tx * 2, p[1] - ny * h * .15 - ty * 2, p[0] - nx * h * .5, p[1] - ny * h * .5, p[0] - nx * h * .62 + tx * pas * .4, p[1] - ny * h * .62 + ty * pas * .4, 1.3);
      if (dread) s += pd(p[0] + nx * h * .9 - tx * pas * .4, p[1] + ny * h * .9 - ty * pas * .4, p[0] + nx * h * .3, p[1] + ny * h * .3, p[0] + nx * h * .8 + tx * pas * .5, p[1] + ny * h * .8 + ty * pas * .5, 1.6);
    }
    const perle = function (c, W) { return '<path d="' + d + '" stroke="' + c + '" stroke-width="' + f(W) + '"' + (dread ? '' : ' stroke-dasharray=".1 ' + f(pas) + '"') + '/>'; };
    return '<g fill="none" stroke-linecap="round">' + perle(INK, w + 4.6) + (dread ? '' : '<path d="' + d + '" stroke="' + INK + '" stroke-width="' + (w + 1) + '"/>') + perle(H[0], w) + '</g>' + aplat(s, H[1]) + aplat(c, mel(H[0], H[2], .85)) + aplat(e, INK);
  }
  // boucles serrées : spirales encrées, lumière en haut à droite, ombre en bas à gauche ; z = [cx, cy, rx, ry]
  function bouclettes(z, n, r, H, g) {
    let e = '', c = '', s = '', v = '', b = '';
    for (let i = 0; i < n; i++) {
      const k = Math.sqrt((i + .5) / n), t = i * 2.39996 + alea(i + g) * .5, x = z[0] + Math.cos(t) * k * z[2], y = z[1] + Math.sin(t) * k * z[3], R = r * (.78 + alea(i + g + 30) * .5), m = alea(i + g + 60) < .5 ? 1 : 0, S = m ? 1 : -1, L = Math.cos(t + .9) * k;
      const arc = function (R, dx, dy) { return 'M' + f(x - R * S + dx) + ' ' + f(y + R * .2 + dy) + 'A' + f(R) + ' ' + f(R * .92) + ' 0 1 ' + m + ' ' + f(x + R * .55 * S + dx) + ' ' + f(y + R * .75 + dy); };
      b += pd(x - R * .9, y + R * .5, x, y + R * 1.9, x + R * .9, y + R * .5, R * .35);
      e += arc(R, 0, 0) + 'A' + f(R * .5) + ' ' + f(R * .5) + ' 0 1 ' + m + ' ' + f(x - R * .1 * S) + ' ' + f(y - R * .1);
      if (L > -.45) c += arc(R * .76, .6, -.6); else s += arc(R * .74, 0, 1);
      if (L > .25 && i % 2) v += 'M' + f(x - R * .3) + ' ' + f(y - R * .62) + 'Q' + f(x + R * .3) + ' ' + f(y - R * .8) + ' ' + f(x + R * .62) + ' ' + f(y - R * .1);
    }
    const w = r / 12; return aplat(b, mi(H)) + ligne(s, mi(H), f(3.4 * w)) + ligne(c, mel(H[0], H[2], .5), f(3 * w)) + ligne(v, mel(H[2], '#ffe9c8', .25), f(2.2 * w)) + ligne(e, mel(INK, H[1], .2), f(1.9 * w));
  }
  // petites boucles détachées sur le pourtour
  function frisottis(z, a0, a1, n, r, g, H) {
    let e = '', l = '';
    for (let i = 0; i < n; i++) {
      const a = (a0 + (a1 - a0) * (i + alea(i + g) * .7) / n) * Math.PI / 180, x = z[0] + Math.cos(a) * z[2], y = z[1] + Math.sin(a) * z[3], R = r * (.6 + alea(i + g + 20) * .7), m = i % 2, q = Math.cos(a) < -.2 ? 0 : 1;
      const d = 'M' + f(x - Math.cos(a) * 3) + ' ' + f(y - Math.sin(a) * 3) + 'A' + f(R) + ' ' + f(R) + ' 0 ' + q + ' ' + m + ' ' + f(x + Math.cos(a + (m ? .9 : -.9)) * R * 1.3) + ' ' + f(y + Math.sin(a + (m ? .9 : -.9)) * R * 1.3); e += d; if (Math.cos(a) > -.1) l += d;
    }
    return ligne(e, mel(INK, H[1], .3), 2.6) + ligne(l, mel(AMBRE, H[2], .4), 1);
  }
  // chignon : pelote de mèches enroulées
  function pelote(x, y, rx, ry, H, g, s) {
    const p = []; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 - 1.2, w = i % 2 ? 1.03 : .97; p.push([x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w]); }
    const d = meches(p, .14); let e = '', c = '', o = '', v = '';
    for (let i = 0; i < 15; i++) {
      const k = (i + .5) / 15, a = alea(i + g), b = alea(i + g + 30), h = y - ry * .95 + k * ry * 2, W = rx * Math.sqrt(Math.max(.05, 1 - Math.pow((h - y) / ry, 2))), q = [x - W * s, h + 5, x, h - 15 * (1 - k) - 5 + 17 * k, x + W * s * .95, h - 8 + 8 * k], t = bout(q, a * .3, .72 + b * .28), u = bout(q, s > 0 ? .5 : .16, (s > 0 ? .72 : .38) + b * .14);
      e += pd.apply(0, t.concat(.7 + a)); if (i % 3) c += pd.apply(0, u.concat(1.6 + b * 1.6)); if (i % 3 === 1) o += pd.apply(0, bout(q, 0, .4 + a * .3).concat(4)); if (i % 2 && k < .7) v += pd.apply(0, bout(u, .3, .8).concat(1));
    }
    return masse(d, H, ombre('M' + (x - rx - 6) + ' ' + y + 'Q' + (x - 4) + ' ' + (y + ry * .9) + ' ' + (x + rx + 6) + ' ' + (y + ry * .25) + 'V' + (y + ry + 12) + 'H' + (x - rx - 6) + 'Z', H) + aplat(o, mi(H)) + aplat(c, mel(H[0], H[2], .8)) + aplat(v, mel(H[2], '#ffe9c8', .4)) + aplat(e, mel(INK, H[1], .25)),
      folles(p, x, y, 4, g, y + 4, H) + griffe(x - rx * .7, y + ry * .55, x, y + ry * .9, x + rx * .75, y + ry * .2, 3));
  }

  /* ---------- coiffures ----------
     Chaque coupe renvoie { dos, face, frange } ; frange = contour qui porte son ombre sur le front. */
  const COUPES = {
    /* --- hommes --- */
    pics: function (H) {
      const t = tignasse([[140, 212], [116, 214, -.12], [126, 182, .22], [98, 192, -.12], [114, 154, .22], [84, 158, -.12], [108, 122, .22], [82, 116, -.12], [116, 90, .22], [98, 70, -.1], [136, 62, .22], [130, 38, -.08], [168, 44, .2], [176, 20, -.05], [196, 38, .12], [228, 22, .2], [226, 42, -.1], [264, 38, .22], [256, 58, -.1], [296, 72, .22], [280, 86, -.1], [318, 114, .22], [292, 118, -.1], [318, 154, .22], [290, 148, -.1], [304, 192, .2], [276, 176, -.1], [262, 212, .1],
        [256, 152, .06], [243, 158], [238, 126, .06], [217, 166], [212, 118, .06], [184, 168], [184, 122, .06], [157, 156], [158, 128, .06], [143, 162], [143, 146]], .1, H, { n: 74, g: 1, e: 62, y: 84, folles: 16,
        ombre: 'M90 170Q96 130 122 104L152 126L142 150L150 214H90ZM262 214V144L246 122L300 96L332 170L300 214ZM150 138L184 108L176 144L212 106L210 146L246 110L240 154L262 132V190H140Z' });
      return { frange: t.d, dos: '', face: t.t };
    },
    epis: function (H) { // blond ébouriffé, comme le 8 des cartes
      const t = tignasse([[141, 196], [122, 196, -.1], [130, 168, .2], [104, 172, -.1], [118, 142, .2], [92, 138, -.1], [114, 114, .2], [94, 98, -.1], [124, 84, .2], [116, 56, -.08], [146, 58, .2], [148, 28, -.05], [172, 42, .18], [188, 16, -.05], [200, 38, .14], [226, 20, .2], [226, 42, -.1], [260, 34, .2], [252, 54, -.1], [288, 62, .2], [272, 78, -.1], [306, 96, .2], [284, 106, -.1], [310, 134, .2], [284, 136, -.1], [298, 170, .2], [274, 160, -.1], [260, 196, .1],
        [254, 154], [240, 172], [234, 136, .06], [228, 152], [220, 128, .06], [196, 160], [190, 124, .06], [172, 150], [166, 126, .06], [148, 166], [146, 144]], .15, H, { n: 74, g: 5, e: 62, y: 80, folles: 18,
        ombre: 'M80 180L116 126L148 146L146 212H80ZM258 212L262 152L252 128L322 104V200ZM146 154L168 116L170 150L192 112L198 154L222 114L228 152L246 120L262 164L140 184Z' });
      return { frange: t.d, dos: '', face: t.t };
    },
    rideau: function (H) { // raie au milieu, longues mèches
      const p = [[136, 226, .1], [122, 190], [114, 130], [128, 72], [170, 44], [206, 40], [240, 46], [278, 78], [288, 134], [278, 192], [264, 228], [264, 178, -.1], [256, 196], [252, 148, -.05], [240, 172, .1], [226, 120, .12], [208, 88, .1], [190, 122, .1], [160, 176, .14], [154, 146, -.04], [146, 198, .1], [140, 176, -.05]];
      const t = tignasse(p, .14, H, { n: 66, g: 9, b: [.76, .93], x: 206, y: 50, folles: 10, lim: 200, a: [.36, .6], ombre: 'M208 94L190 134L156 186L146 156L172 118ZM208 94L230 134L243 184L256 156L238 116ZM108 158L138 150L142 234H108ZM294 158L266 150L260 236H294Z' });
      const q = [[126, 120], [118, 210], [140, 244], [260, 244], [284, 206], [276, 120]];
      return { frange: t.d, dos: aplat(meches(q, .08), H[1]) + aplat(pd(128, 180, 130, 220, 146, 244, 3) + pd(272, 180, 272, 220, 256, 244, 3), mi(H)), face: t.t + griffe(206, 90, 203, 66, 207, 44, 4) };
    },
    degrade: function (H, P) { // côtés dégradés, dessus en vanilles
      const cote = 'M137 180L133 140C133 104 154 82 200 80C246 82 268 104 268 140L264 180L254 150L250 122L228 112L176 112L152 122L147 150Z', id = 'av' + (++serie);
      const pts = [[142, 116], [130, 92], [142, 84], [132, 62], [154, 66], [154, 40], [172, 54], [182, 30], [196, 48], [212, 28], [222, 50], [242, 36], [244, 62], [266, 56], [260, 80], [274, 92], [260, 118], [250, 126], [240, 110], [228, 124], [218, 108], [204, 122], [192, 108], [178, 124], [168, 110], [154, 126]];
      const t = tignasse(pts, .2, H, { n: 60, g: 13, y: 96, folles: 8, lim: 100, a: [.3, .72], c: function (cx, cy, x, y) { return [cx + (x - cx) * .45, cy + (y - cy) * .1, cx + (x - cx) * .8, cy + (y - cy) * .5, x, y]; }, ombre: 'M128 118L160 106L176 122L196 104L214 122L236 104L274 114L262 140H136Z' });
      let poils = ''; for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, y = 124 + alea(i) * 54, x = 200 + s * (51 + alea(i + 70) * 15 + (y < 140 ? 4 : 0)); poils += pd(x, y, x + s, y + 3, x + s * 1.5, y + 6, .6); }
      return { frange: t.d, dos: '', face: '<clipPath id="' + id + '"><path d="' + cote + '"/></clipPath>' + aplat(cote, H[1]) + '<g clip-path="url(#' + id + ')">' + aplat('M128 142Q140 136 152 140V184H128ZM272 142Q260 136 248 140V184H272Z', mel(H[1], P[1], .38)) + aplat('M128 162Q140 156 152 160V184H128ZM272 162Q260 156 248 160V184H272Z', mel(H[1], P[1], .68)) + aplat(poils, H[1]) + '</g>' +
        ligne('M137 180L133 140C133 126 136 116 142 108M264 180L268 140C268 126 265 116 259 108', INK, 3.4) + aplat(gd(147, 150, 146, 164, 138, 180, 3) + gd(254, 150, 255, 164, 263, 180, 3), INK) + t.t };
    },
    rase: function (H, P) {
      const d = 'M138 176L133 142C130 96 160 70 200 70C242 70 270 96 267 142L263 176L255 152L254 128L238 108L164 108L148 128L146 152Z', c = mel(H[0], H[2], .5); let e = '', l = '', v = '';
      for (let i = 0; i < 190; i++) { // cheveux ras : semis de petits traits qui suivent le crâne
        const a = (alea(i) * 2 - 1) * 1.5, k = .5 + .56 * Math.sqrt(alea(i + 200)), x = 200 + Math.sin(a) * 68 * k, y = 146 - Math.cos(a) * 76 * k, s = Math.sin(a) * 5, t = pd(x, y, x + s * .5, y + 2, x + s, y + 3 + alea(i + 30) * 4, .55 + alea(i + 60) * .5);
        if (i % 3 === 0) e += t; else if (i % 3 === 1 && y < 118) l += t; if (x > 205 && y < 104 && i % 2) v += t;
      }
      return { frange: '', dos: '', face: masse(d, H, aplat('M128 180V116L158 100L150 150L142 184ZM272 180V112L246 100L252 150L262 184ZM160 112H242L230 99H172Z', H[1]) + aplat(pd(160, 98, 200, 72, 244, 96, 5) + pd(176, 104, 210, 94, 240, 106, 2), mel(H[0], H[2], .24)) + aplat(l, c) + aplat(v, mel(H[2], '#ffe9c8', .3)) + aplat(e, INK), '', 3.4) +
        aplat('M147 128l9 -9 1.6 1.6 -8.6 9ZM255 128l-9 -9 -1.6 1.6 8.6 9Z', P[0]) + aplat(pd(150, 126, 156, 110, 166, 107, 1) + pd(252, 126, 246, 110, 236, 107, 1), P[1]) };
    },
    dreads: function (H) {
      let dos = '', face = '';
      [[150, 80, 96, 110, 88, 232], [148, 84, 108, 130, 112, 250], [250, 80, 308, 110, 312, 236], [254, 84, 292, 130, 290, 252], [160, 70, 116, 100, 132, 262], [244, 70, 288, 100, 270, 262]].forEach(function (a) { dos += corde(a, 16, [mi(H), H[1], mel(H[1], H[2], .6)], 1); });
      const cap = [[137, 150], [134, 96], [168, 64], [202, 60], [240, 66], [270, 100], [265, 150], [252, 122], [226, 108], [202, 104], [176, 108], [150, 122]];
      face += masse(meches(cap, .1), H, ombre('M137 156L150 128L176 114L202 110L226 114L252 128L265 156L266 120L230 98H172L136 120Z', H) + brins(cap, 202, 62, H, { n: 40, g: 17, a: [.3, .7] }));
      [[196, 66, 142, 66, 124, 188], [206, 66, 262, 64, 280, 190], [190, 62, 150, 92, 146, 152], [214, 62, 254, 88, 258, 154], [200, 60, 214, 100, 232, 134], [204, 58, 176, 88, 170, 130], [198, 60, 176, 78, 150, 120], [208, 60, 236, 76, 250, 122]].forEach(function (a) { face += corde(a, 14.5, H, 1); });
      return { frange: 'M140 110H262V136H140Z', dos: dos, face: face };
    },
    boucles: function (H) {
      const haut = mousse(202, 116, 84, 74, 150, 390, 19, 14);
      const d = haut + 'L262 172' + 'A13 13 0 0 1 250 150A14 14 0 0 1 240 130A15 15 0 0 1 218 140A15 15 0 0 1 192 134A15 15 0 0 1 168 142A15 15 0 0 1 152 146A13 13 0 0 1 142 174Z';
      return { frange: d, dos: frisottis([202, 116, 87, 77], 170, 372, 24, 8, 21, H), face: masse(d, H, ombre('M110 138Q136 156 150 132Q170 154 190 130Q212 152 232 128Q252 146 296 118L290 200H110Z', H) + bouclettes([202, 112, 88, 76], 78, 11, H, 3)) };
    },
    chignon: function (H) { // cheveux tirés, chignon haut
      const cap = [[138, 172], [128, 128], [144, 82], [202, 56, .2], [260, 82, .2], [274, 128], [263, 172], [254, 130, 0], [232, 106, -.1], [202, 96, -.1], [170, 106, -.1], [148, 130, -.1]];
      const t = tignasse(cap, .12, H, { n: 84, g: 23, x: 202, y: 52, folles: 5, a: [.4, .68], ombre: 'M138 180L148 138L170 114L202 104L232 114L254 138L263 180L272 130L238 98H164L130 130Z', c: function (cx, cy, x, y) { return [cx + (x - cx) * .16, cy, cx + (x - cx) * .8, cy + (y - cy) * .3, x, y]; } });
      return { frange: '', dos: pelote(203, 46, 42, 28, H, 31, 1), face: t.t + griffe(170, 105, 155, 122, 163, 146, 2.6) + griffe(236, 107, 250, 120, 246, 140, 2) + plume(186, 99, 176, 106, 172, 120, 1.1) };
    },

    /* --- femmes --- */
    queue: function (H) { // queue-de-cheval haute
      const q = [[222, 70], [250, 28], [300, 26], [342, 64], [352, 122], [376, 170], [350, 168], [366, 226], [330, 204], [324, 256], [300, 208], [290, 160], [292, 112], [262, 84]], dq = meches(q, .16);
      const suit = function (cx, cy, x, y) { const u = Math.max(0, Math.min(1, (x - 262) / 114)); return y < 130 ? [cx, cy, 250 + u * 60, 40 - u * 20, x, y] : [cx, cy, 300 + u * 82, 4 + (1 - u) * 50, x, y]; };
      const t = tignasse([[140, 216], [130, 176], [122, 130], [140, 78], [202, 48, .2], [258, 76, .2], [280, 130], [272, 176], [262, 218], [260, 168, -.08], [250, 160], [246, 128, .06], [226, 160], [220, 120, .06], [196, 156], [192, 118, .06], [168, 158], [162, 126, .06], [148, 176], [146, 156]], .12, H, { n: 78, g: 27, x: 226, y: 58, folles: 7, a: [.4, .66], ombre: 'M146 170L164 122L170 168L192 114L198 164L222 116L228 166L246 122L264 206L138 206Z' });
      return { frange: t.d, dos: masse(dq, H, ombre('M262 90Q312 92 304 170L334 270L284 236L262 120Z', H) + brins(q, 246, 64, H, { n: 70, g: 33, a: [.3, .58], c: suit }), folles(q, 260, 100, 9, 41, 240, H)) +
        '<g transform="rotate(38 244 66)">' + aplat('M230 66A14.5 19.5 0 1 0 259 66A14.5 19.5 0 1 0 230 66Z', INK) + aplat('M232.500 66A12 17 0 1 0 256.500 66A12 17 0 1 0 232.500 66Z', '#f40612') + aplat('M233 72Q244 88 256 72Q252 84 244 84Q236 84 233 72Z', '#9c0510') + plume(240, 52, 237, 64, 240, 78, 1.2, '#7c040c') + plume(247, 50, 250, 64, 247, 80, 1.2, '#7c040c') + plume(251, 54, 254, 62, 253, 70, 1.2, '#ff8a72') + '</g>', face: t.t };
    },
    carre: function (H) { // carré net, frange droite
      const dos = meches([[128, 90], [104, 150], [98, 222], [112, 262, .1], [136, 250], [200, 236, 0], [266, 250], [290, 262, .1], [304, 222], [298, 150], [274, 90]], .1);
      const t = tignasse([[122, 250, .1], [106, 206], [106, 126], [140, 66], [202, 44, .16], [264, 66, .16], [298, 126], [296, 206], [280, 250], [266, 200, -.12], [262, 158, 0], [250, 158, .1], [247, 138, 0], [240, 158, .1], [221, 156, .1], [218, 132, 0], [210, 157, .1], [192, 156, .1], [188, 134, 0], [181, 157, .1], [160, 158, .1], [156, 140, 0], [150, 160, .1], [141, 158, .1], [138, 200, -.05]], .1, H, { n: 92, g: 35, b: [.76, .93], y: 50, folles: 6, lim: 120, a: [.42, .6], ombre: 'M134 140H266L270 180H132ZM98 180L134 170L138 268H98ZM306 180L270 170L266 268H306Z' });
      let bas = ''; for (let i = 0; i < 16; i++) { const x = i < 8 ? 106 + i * 3.6 : 268 + (i - 8) * 3.8; bas += pd(x, 214 + alea(i) * 14, x + 1, 234, x + (x < 200 ? 3 : -3), 254, .8); }
      return { frange: t.d, dos: aplat(dos, H[1]) + aplat(bas, mel(H[1], H[2], .4)) + ligne(dos, INK, 3.6), face: t.t };
    },
    afro: function (H) {
      const g = mousse(202, 122, 118, 104, 140, 400, 30, 14) + 'Z';
      const front = 'M136 176A12 12 0 0 1 143 154A13 13 0 0 1 148 132A14 14 0 0 1 164 116A15 15 0 0 1 188 108A15 15 0 0 1 214 107A15 15 0 0 1 238 115A14 14 0 0 1 254 132A13 13 0 0 1 259 154A12 12 0 0 1 265 176', id = 'av' + (++serie), dv = front + 'L276 160L286 120L254 72L202 60L148 72L118 120L128 160Z';
      return { frange: '', dos: frisottis([202, 122, 121, 107], 148, 392, 38, 8, 43, H) + masse(g, H, ombre('M84 140Q120 200 160 160H250Q290 190 322 130L330 244H80Z', H) + bouclettes([202, 116, 126, 110], 126, 11.8, H, 11)),
        face: '<clipPath id="' + id + '"><path d="' + dv + '"/></clipPath><g clip-path="url(#' + id + ')">' + aplat(dv, mi(H)) + aplat(front + 'L276 150A15 15 0 0 0 262 120A15 15 0 0 0 240 102A15 15 0 0 0 212 94A15 15 0 0 0 184 96A15 15 0 0 0 158 106A15 15 0 0 0 138 124A15 15 0 0 0 128 154Z', H[1]) + bouclettes([202, 96, 96, 76], 58, 11, [mi(H), H[1], mel(H[0], H[2], .7)], 17) + '</g>' + ligne(front, INK, 3.4) };
    },
    tresses: function (H) { // tresses plaquées, longues tresses
      let dos = '', face = '';
      [[250, 96, 316, 130, 312, 330], [150, 96, 88, 130, 94, 330], [250, 100, 298, 150, 288, 350], [152, 100, 106, 150, 116, 350], [246, 104, 278, 180, 264, 330], [156, 104, 126, 180, 140, 330]].forEach(function (a) { dos += corde(a, 14, H); });
      const cap = meches([[138, 168], [130, 104], [160, 64], [202, 56], [244, 64], [274, 104], [264, 168], [255, 134, 0], [236, 110, 0], [202, 100, 0], [168, 110, 0], [148, 134, 0]], .1);
      face = masse(cap, H, ombre('M138 176L148 142L168 118L202 108L236 118L255 142L264 176L272 126L236 96H166L132 126Z', H) +
        [[190, 60, 142, 76, 143, 142], [195, 58, 164, 72, 161, 118], [202, 57, 186, 76, 184, 108], [203, 57, 202, 80, 202, 104], [206, 57, 220, 76, 221, 108], [211, 58, 242, 72, 244, 120], [216, 60, 262, 78, 260, 142]].map(function (q) { return corde(q, 9.5, H); }).join(''));
      face += corde([150, 118, 128, 150, 134, 262], 12.5, H) + corde([254, 118, 276, 150, 270, 262], 12.5, H) +
        [134, 270].map(function (x) { return aplat('M' + (x - 8) + ' 230Q' + x + ' 234 ' + (x + 8) + ' 230V242Q' + x + ' 246 ' + (x - 8) + ' 242Z', INK) + aplat('M' + (x - 6) + ' 233Q' + x + ' 236 ' + (x + 6) + ' 233V240Q' + x + ' 243 ' + (x - 6) + ' 240Z', '#e9b53a') + aplat('M' + (x + 1) + ' 235L' + (x + 5) + ' 234V240L' + (x + 1) + ' 241Z', '#fff0b0'); }).join('');
      return { frange: '', dos: dos, face: face };
    },
    longue: function (H) { // cheveux longs ondulés, raie de côté
      const q = [[140, 80], [104, 130], [96, 200], [78, 262], [98, 258], [84, 326], [116, 306], [126, 344], [152, 300], [250, 300], [278, 346], [290, 306], [322, 324], [304, 260], [326, 262], [306, 200], [300, 130], [262, 80]];
      const t = tignasse([[134, 262, .14], [112, 210, .1], [118, 176, -.1], [108, 126], [136, 70], [184, 44], [226, 42, .16], [272, 68, .2], [296, 124, .14], [286, 176, .1], [294, 214, -.1], [272, 264, .1], [274, 214, -.14], [260, 178, .1], [252, 150, -.05], [226, 116, .12], [184, 74, .1], [170, 116, .1], [148, 168, .1], [140, 190, -.05], [146, 226, .1]], .14, H, { n: 84, g: 45, b: [.76, .93], x: 186, y: 52, folles: 9, lim: 180, a: [.36, .6], ombre: 'M184 84L226 126L252 160L262 200L282 270L272 150L230 104ZM98 206L130 190L144 270H98Z' });
      return { frange: t.d, dos: masse(meches(q, .14), H, ombre('M118 160H282V372H118Z', H) + brins(q, 200, 84, H, { n: 64, g: 51, a: [.5, .78], m: .6, c: function (cx, cy, x, y) { const s = x < 200 ? -1 : 1; return [cx + s * 40, cy, x + s * 16 * Math.sin(y * .05), cy + (y - cy) * .55, x, y]; } })), face: t.t };
    },
    courte: function (H) { // courte, grande mèche balayée
      const t = tignasse([[140, 204], [118, 206, -.1], [128, 174, .2], [102, 172, -.1], [116, 140, .2], [96, 124, -.1], [122, 102, .2], [114, 74, -.1], [146, 70, .2], [156, 38, -.06], [186, 48, .2], [222, 24, .2], [226, 46, -.1], [266, 44, .2], [260, 68, -.1], [298, 88, .2], [280, 104, -.1], [308, 138, .2], [282, 142, -.1], [296, 182, .2], [270, 172, -.1], [260, 208, .1],
        [256, 168, .04], [250, 184, .12], [236, 150, .06], [214, 172, .14], [196, 128, .1], [180, 106, .08], [166, 134, .12], [146, 160, .1], [146, 176, -.05]], .13, H, { n: 78, g: 55, e: 62, x: 184, y: 78, folles: 14, ombre: 'M180 114L200 142L216 184L230 150L250 196L262 160L270 218L302 186L290 130L242 112ZM102 184L134 150L148 218H102Z' });
      return { frange: t.d, dos: '', face: t.t };
    },
    macarons: function (H) { // deux chignons hauts
      const t = tignasse([[136, 238, .1], [130, 190], [120, 130], [144, 78], [202, 58, .2], [258, 78, .2], [282, 130], [272, 190], [266, 238], [258, 186, -.1], [254, 144, 0], [238, 164, .1], [226, 124, .06], [203, 92, .1], [178, 124, .1], [164, 164, .1], [150, 144, .05], [146, 186, 0]], .12, H, { n: 76, g: 61, b: [.76, .93], x: 203, y: 62, folles: 5, a: [.36, .6], ombre: 'M203 100L178 132L164 172L148 152L176 112ZM203 100L226 132L240 172L256 152L232 112ZM118 188L142 178V246H118ZM286 188L262 178L264 246H286Z' });
      return { frange: t.d, dos: pelote(130, 57, 37, 35, H, 63, 1) + pelote(272, 57, 37, 35, H, 67, 1), face: t.t + griffe(203, 93, 205, 78, 202, 61, 4) };
    }
  };
  const PAR_GENRE = {
    f: ['queue', 'carre', 'afro', 'tresses', 'longue', 'courte', 'macarons', 'boucles'],
    m: ['pics', 'epis', 'rideau', 'degrade', 'rase', 'dreads', 'boucles', 'chignon']
  };

  /* ---------- visage ---------- */
  const T = 5; // le visage est légèrement tourné vers la droite
  const VISAGE = {
    m: 'M136 140C134 166 137 186 141 202L148 222L176 249Q188 258 203 259Q217 258 228 249L253 221L260 202C264 186 266 166 264 140C264 98 235 76 200 76C165 76 136 98 136 140Z',
    mcarre: 'M134 140C132 166 134 188 138 206L145 229L174 252Q188 259 203 259Q218 259 230 252L257 228L264 206C267 188 268 166 266 140C266 98 236 76 200 76C164 76 134 98 134 140Z',
    mfin: 'M139 140C137 166 140 186 145 202L154 221L182 252Q192 262 203 263Q213 262 223 252L247 220L255 202C260 186 262 166 261 140C261 98 233 76 200 76C167 76 139 98 139 140Z',
    f: 'M140 142C137 170 140 190 149 207L158 219C170 233 182 244 194 252Q203 257 212 251C226 242 237 231 246 218L253 206C261 190 263 170 260 142C259 100 234 78 200 78C166 78 141 100 140 142Z',
    fcarre: 'M138 142C135 170 138 192 146 210L156 225C168 238 181 247 193 253Q203 257 213 252C227 245 239 236 249 223L256 208C263 192 265 170 262 142C261 100 234 78 200 78C166 78 139 100 138 142Z'
  };
  // tons de peau : base, lumière, trois ombres franches, éclat
  const tons = function (P) { return { b: P[0], l: P[2], o1: mel(P[0], P[1], .5), o2: P[1], o3: mel(P[1], '#14060a', .42), e: mel(P[2], '#ffffff', .4) }; };

  function oeil(c, s, P, humeur) {
    const R = REGARDS[c.regard] || REGARDS.franc, fem = c.genre === 'f', Y = YEUX[c.yeux] || YEUX.brun, K = tons(P), blond = c.teinte === 'platine' || c.teinte === 'blond';
    const cx = 200 + T + s * (s > 0 ? 28.5 : 31), cy = 175, e = s > 0 ? .88 : 1.03, triste = humeur === 'triste';
    const X = function (u) { return f(cx + s * u * e); }, V = function (v) { return f(cy + v); };
    const pt = function (u, v) { return X(u) + ' ' + V(v); };
    const gr = function (a, b, c, d, g, h, w) { return gd(+X(a), +V(b), +X(c), +V(d), +X(g), +V(h), w); }, pl = function (a, b, c, d, g, h, w) { return pd(+X(a), +V(b), +X(c), +V(d), +X(g), +V(h), w); };
    let out = '';

    /* sourcil : lame épaisse côté nez, poils visibles aux deux bouts */
    let bi = -14 + R.s * .7, bo = -23 - R.s * .5, ep = fem ? 5 : 9.6; if (!fem) { bi += 3.5; bo += 1; } else { bi += 1.5; }
    if (humeur === 'joie') { bi = -23; bo = -23; }
    if (triste) { bi = -26; bo = -14; }
    const arc = triste ? 0 : 6, bm = (bi + bo) / 2 - arc, CS = blond ? TEINTES[c.teinte][1] : mel(INK, (TEINTES[c.teinte] || TEINTES.noir)[0], .35);
    const poil = gr(-19, bi + ep * .3, -18, bi - ep * .3, -14.5, bi - ep * .75, 2.2) + gr(-15, bi + ep * .2, -13, bi - ep * .4, -8, bi - ep * .72 - arc * .3, 2.2);
    const lame = 'M' + pt(-19, bi - ep * .4) + 'L' + pt(-17.5, bi + ep * .5) + 'Q' + pt(6, bm + ep / 2) + ' ' + pt(25, bo + 5) + 'Q' + pt(8, bm - ep * .85) + ' ' + pt(-19, bi - ep * .4) + 'Z';
    const sour = (blond ? ligne(lame, INK, 1.8) : '') + aplat(lame + poil, CS) + aplat(pl(-13, bi + ep * .05, 4, bm + ep * .02, 17, bo + 2.6, fem ? .6 : 1), mel(CS, (TEINTES[c.teinte] || TEINTES.noir)[2], .5));

    if (humeur === 'joie') { // yeux rieurs
      out += aplat('M' + pt(-20, 1) + 'Q' + pt(0, -24) + ' ' + pt(22, -3) + 'L' + pt(20, 4) + 'Q' + pt(0, -14) + ' ' + pt(-17, 7) + 'Z', K.o1) + aplat('M' + pt(-17, 6) + 'Q' + pt(-2, -17) + ' ' + pt(18, 3) + 'L' + pt(23, 2) + 'Q' + pt(1, -27) + ' ' + pt(-17, 6) + 'Z', INK);
      out += aplat(fem ? gr(12, -7, 20, -8, 27, -13, 3.4) + gr(16, -3, 23, -4, 30, -6, 3.2) + gr(18, 1, 23, 1, 28, 1, 2.6) : gr(16, -2, 22, -1, 27, -3, 3) + gr(17, 2, 21, 3, 25, 3, 2), INK);
      return out + aplat(pl(-11, 11, 2, 6.5, 13, 10, 1.3) + pl(-6, 15, 3, 12, 11, 14, .9), K.o2) + aplat(pl(-10, -17, 3, -23, 15, -16, 1.1), K.o2) + sour;
    }
    const haut = (fem ? -11.5 : -8.4) - R.h * .7 + (triste ? 4 : 0), bas = (fem ? 9.5 : 6.6) + R.b;
    const ci = 5 - (triste ? 4 : 0), co = -5 - R.p + (triste ? 6 : 0);
    /* orbite : l'arcade porte son ombre, plus dense côté nez */
    if (!triste) out += aplat('M' + pt(-20, bi + 2) + 'Q' + pt(4, bm + 4) + ' ' + pt(22, bo + 6) + 'L' + pt(25, co - 1) + 'Q' + pt(12, haut - 7) + ' ' + pt(-4, haut - 5) + 'L' + pt(-18, ci + 3) + 'L' + pt(-24, ci + 4) + 'Z', K.o1) + aplat('M' + pt(-20, bi + 2) + 'L' + pt(-8, bi + 3) + 'Q' + pt(-13, haut + 1) + ' ' + pt(-18, ci + 2) + 'L' + pt(-23, ci + 1) + 'Z', K.o2);
    else out += aplat('M' + pt(-20, -14) + 'Q' + pt(2, -20) + ' ' + pt(22, -8) + 'L' + pt(24, co) + 'Q' + pt(6, haut - 7) + ' ' + pt(-18, ci + 1) + 'Z', K.o1);
    const blanc = 'M' + pt(-15, ci) + 'Q' + pt(-9, haut) + ' ' + pt(4, haut) + 'Q' + pt(15, haut + 1) + ' ' + pt(19, co) + 'Q' + pt(16, bas) + ' ' + pt(3, bas) + 'Q' + pt(-9, bas) + ' ' + pt(-15, ci) + 'Z';
    const id = 'av' + (++serie), ix = cx + 1.5, iy = cy - 1 + (triste ? 5 : 0), rx = fem ? 8.8 : 7.1, ry = fem ? 11.2 : 9, Yc = mel(Y[0], '#ffffff', .42);
    const oval = function (a, b, x, y) { return 'M' + f(ix - a + (x || 0)) + ' ' + f(iy + (y || 0)) + 'a' + f(a) + ' ' + f(b) + ' 0 1 0 ' + f(a * 2) + ' 0a' + f(a) + ' ' + f(b) + ' 0 1 0 ' + f(-a * 2) + ' 0Z'; };
    let fib = ''; for (let i = 0; i < 9; i++) { const a = (i / 8 * 200 - 10) * Math.PI / 180; fib += pd(ix + Math.cos(a) * rx * .45, iy + Math.sin(a) * ry * .45, ix + Math.cos(a) * rx * .7, iy + Math.sin(a) * ry * .7, ix + Math.cos(a) * rx * .93, iy + Math.sin(a) * ry * .93, .55); }
    out += '<clipPath id="' + id + '"><path d="' + blanc + '"/></clipPath>' + aplat(blanc, '#f7f5f4') + '<g clip-path="url(#' + id + ')">' +
      aplat('M' + pt(-18, 12) + 'L' + pt(-15, ci - 1) + 'Q' + pt(-9, ci) + ' ' + pt(-6, 12) + 'Z', '#d9a49a') + aplat(oval(rx + 1.4, ry + 1.2), INK) + aplat(oval(rx - .5, ry - .7), Y[0]) +
      aplat('M' + f(ix - rx * .9) + ' ' + f(iy + ry * .25) + 'Q' + f(ix) + ' ' + f(iy + ry * .55) + ' ' + f(ix + rx * .9) + ' ' + f(iy + ry * .1) + 'Q' + f(ix + rx * .5) + ' ' + f(iy + ry) + ' ' + f(ix) + ' ' + f(iy + ry * .92) + 'Q' + f(ix - rx * .6) + ' ' + f(iy + ry * .9) + ' ' + f(ix - rx * .9) + ' ' + f(iy + ry * .25) + 'Z', Yc) +
      aplat(fib, Y[1]) + aplat('M' + f(ix - rx) + ' ' + f(iy - .5) + 'Q' + f(ix) + ' ' + f(iy + 3.4) + ' ' + f(ix + rx) + ' ' + f(iy - 1.5) + 'V' + f(iy - ry - 4) + 'H' + f(ix - rx) + 'Z', Y[1]) +
      aplat(oval(rx * .42, ry * .44, 0, -.4), '#08070a') + aplat('M' + pt(-20, ci - 2) + 'Q' + pt(-6, haut + 6.5) + ' ' + pt(6, haut + 5.5) + 'Q' + pt(15, haut + 6) + ' ' + pt(22, co + 3) + 'V' + V(-30) + 'H' + X(-20) + 'Z', '#1a1526', ' opacity=".38"') +
      aplat('M' + f(ix - 5) + ' ' + f(iy - 4.4) + 'q2.200 -2.600 4.600 -1.500q1.100 2.700 -.700 4.900q-2.900 .800 -3.900 -3.400Z', '#fff') + aplat(oval(1.35, 1.5, rx * .5, ry * .48), '#fff') + aplat(pd(ix + rx * .25, iy + ry * .78, ix + rx * .7, iy + ry * .7, ix + rx * .86, iy + ry * .2, 1), mel(AMBRE, Yc, .4)) + '</g>';
    /* paupière haute : trait large qui file vers la tempe */
    out += aplat('M' + pt(-18, ci + 3.5) + 'Q' + pt(-11, haut - .5) + ' ' + pt(4, haut + .3) + 'Q' + pt(14, haut + 1) + ' ' + pt(19, co + 3) + 'L' + pt(25.5, co - 2.5) + 'Q' + pt(17, haut - 5) + ' ' + pt(4, haut - (fem ? 5.6 : 5)) + 'Q' + pt(-11, haut - 4) + ' ' + pt(-18, ci + 3.5) + 'Z', INK);
    out += aplat(fem ? gr(8, haut - 2, 14, haut - 5, 18, haut - 10, 3.2) + gr(13, haut, 21, haut - 4, 26, haut - 8, 3.8) + gr(16, haut + 3, 24, haut + 1, 31, haut - 3, 4) + gr(17, co + 1, 24, co + 1, 30, co - 1, 3) + gr(2, haut - 3, 5, haut - 6, 7, haut - 9, 1.8) : gr(14, haut + 1, 21, haut - 1, 26, haut - 5, 2.6) + gr(17, co, 23, co - 1, 28, co - 3, 2.4), INK);
    out += aplat(pl(19, co + 5, 14, bas + 2, 0, bas + .7, 1.7) + (fem ? gr(15, bas - 2, 18, bas + .5, 20, bas + 2, 1.5) + gr(10, bas, 12, bas + 2, 13, bas + 4, 1.3) : ''), INK) + aplat(pl(-14, ci + 3, -8, bas + .5, 1, bas + 1, .8), K.o3);
    if (!triste) out += aplat(pl(-12, haut - 3.5, 3, haut - 11.5, 19, haut - 6, fem ? 1.1 : .9), K.o3) + aplat(pl(-13, bas + 3, -2, bas + 8, 12, bas + 4.5, 1.5), K.o1) + aplat(pl(-16, ci + 6, -10, bas + 5.5, -1, bas + 6.5, .7), K.o2);
    else out += aplat(pl(-9, bas + 5, 3, bas + 9, 14, bas + 4, 1.8), K.o2) + aplat(pl(-10, haut - 5, 3, haut - 8, 17, haut - 1, 1), K.o3);
    return out + sour;
  }

  function nez(P, fem) { // arête, ailes, narines, éclat
    const K = tons(P), q = function (d, c) { return aplat(d, c, ' transform="translate(5 0)"'); };
    return q(fem ? 'M195 170Q197 186 195 196L190 204Q194 209 201 209L201 198Q198 186 198 170Z' : 'M192 162Q197 178 195 190L188 203Q191 210 201 210.500L202 196Q198 180 198 160Z', K.o1) +
      q(fem ? 'M190.500 204Q196 206 201 205Q206 205 209 203L204 211.500Q198 213 190.500 204Z' : 'M188 203Q191 207 196 206Q201 208 206 205Q210 204 212.500 201L212 206L204 214Q193 214 188 203Z', K.o2) +
      q(fem ? gd(191, 205, 194, 208, 199, 208.5, 1.8) + gd(203.5, 208.6, 206, 207.6, 208, 205, 1.7) : gd(189, 205, 193, 208.6, 199, 208.8, 2.6) + gd(203.5, 209, 207, 208.4, 211, 204.5, 2.4) + gd(187.5, 203, 186.5, 199, 190, 196, 1.7) + gd(212.5, 202, 213, 198.5, 210.5, 196.5, 1.5), INK) +
      (fem ? '' : q(pd(197, 166, 199.5, 180, 196.5, 192, .8) + pd(187, 160, 189, 164, 188, 169, .9), K.o3)) +
      q('M203 178Q204.500 188 204.500 195L202.800 195.600Q203 187 203 178Z', P[2]) + q('M201 199.500Q204 197 206.500 199.500Q206 203 203 203Q200.500 202.500 201 199.500Z', K.e);
  }

  function bouche(c, P, humeur) {
    const x = 200 + T, fem = c.genre === 'f', K = tons(P), foncee = c.peau === 'ebene' || c.peau === 'brune';
    if (humeur === 'joie') {
      const id = 'av' + (++serie), d = 'M' + (x - 23) + ' 217Q' + (x - 1) + ' 223 ' + (x + 21) + ' 216Q' + (x + 18) + ' 241 ' + (x - 1) + ' 242Q' + (x - 20) + ' 241 ' + (x - 23) + ' 217Z';
      return aplat('M' + (x - 12) + ' 246Q' + x + ' 251 ' + (x + 12) + ' 245Q' + x + ' 242 ' + (x - 12) + ' 246Z', K.o2) + '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' + aplat(d, '#5a0a13') + '<g clip-path="url(#' + id + ')">' + aplat('M' + (x - 30) + ' 210H' + (x + 30) + 'V224.500Q' + x + ' 231 ' + (x - 30) + ' 225Z', '#fbf9f6') + aplat('M' + (x - 30) + ' 210H' + (x - 12) + 'Q' + (x - 14) + ' 222 ' + (x - 8) + ' 230H' + (x - 30) + 'Z', '#c9cbd8') +
        ligne('M' + (x - 9) + ' 218V228M' + (x + .5) + ' 219V229M' + (x + 10) + ' 218V228', '#b9b6c2', .9) + aplat('M' + (x - 13) + ' 244Q' + (x - 8) + ' 232 ' + (x + 1) + ' 235Q' + (x + 10) + ' 232 ' + (x + 13) + ' 244Z', '#e2555c') + plume(x + 2, 237, x + 7, 236, x + 10, 240, 1.2, '#ff9a95') + '</g>' +
        ligne(d, INK, 2.8) + aplat(gd(x - 22, 218, x - 27, 217, x - 28, 211, 3) + gd(x + 20, 217, x + 25, 216, x + 26, 210, 3), INK) + aplat(pd(x - 32, 207, x - 35, 217, x - 30, 226, 1.3) + pd(x + 29, 206, x + 32, 215, x + 28, 224, 1.2), K.o2);
    }
    if (humeur === 'triste') {
      return aplat('M' + (x - 11) + ' 235Q' + x + ' 228 ' + (x + 11) + ' 234Q' + x + ' 241 ' + (x - 11) + ' 235Z', fem ? mel(P[0], '#c9473f', .4) : K.o1) + aplat(pd(x - 16, 234, x - 2, 220.5, x + 16, 233, 2.6) + gd(x - 14, 231, x - 18, 234, x - 19, 238, 2) + gd(x + 14, 230, x + 18, 233, x + 19, 237, 2), INK) + aplat(pd(x - 10, 241, x, 237, x + 11, 240, 1.7), K.o2) + aplat(pd(x - 6, 247, x + 1, 244, x + 8, 247, .8), K.o3);
    }
    const mal = c.regard === 'malicieux' ? 4 : 0, levre = fem ? (foncee ? '#a8433c' : mel(P[0], '#d2483f', .55)) : mel(P[0], foncee ? '#7c2f28' : '#b4523c', .34);
    if (fem) return aplat('M' + (x - 12.5) + ' 227Q' + (x - 5) + ' 221.800 ' + (x - 1) + ' 223.600Q' + (x + 3) + ' 221.400 ' + (x + 14) + ' ' + f(225 - mal * .7) + 'Q' + (x + 2) + ' 230 ' + (x - 12.5) + ' 227Z', mel(levre, '#3a0812', .3)) + aplat('M' + (x - 11) + ' 227.500Q' + x + ' 229.500 ' + (x + 13) + ' ' + f(226 - mal * .7) + 'Q' + (x + 8) + ' 235.500 ' + (x + 1) + ' 235.500Q' + (x - 6) + ' 235 ' + (x - 11) + ' 227.500Z', levre) +
      aplat(pd(x + 1, 231.6, x + 5, 231.2, x + 8, 229.8, .9), mel(levre, '#ffffff', .6)) + aplat(pd(x - 15, 226, x + 1, 230.6, x + 16, 224.5 - mal, 1.3) + gd(x + 14, 226 - mal * .8, x + 17, 225 - mal, x + 18, 222 - mal, 1.7), INK) + aplat(pd(x - 7, 239, x + 1, 237.4, x + 9, 238.4, 1.2), K.o2);
    return aplat('M' + (x - 14) + ' 228Q' + (x - 5) + ' 223.600 ' + x + ' 225.200Q' + (x + 5) + ' 223.400 ' + (x + 16) + ' ' + f(226.5 - mal) + 'Q' + (x + 2) + ' 230 ' + (x - 14) + ' 228Z', mel(levre, '#200608', .36)) + aplat('M' + (x - 12) + ' 229Q' + (x + 1) + ' 230 ' + (x + 14) + ' ' + f(228 - mal) + 'Q' + (x + 7) + ' 235 ' + (x + 1) + ' 235Q' + (x - 6) + ' 235 ' + (x - 12) + ' 229Z', levre) +
      aplat(pd(x + 1, 231.8, x + 5, 231.6, x + 9, 230.4, .7), K.l) + aplat(pd(x - 18, 229, x + 1, 226.4 + mal, x + 20, 227 - mal, 1.9) + gd(x - 14, 228.3, x - 18, 228.6, x - 20.5, 230, 1.7) + gd(x + 16, 227.6 - mal, x + 20, 226.8 - mal, x + 21.5, 224.5 - mal, 1.7), INK) +
      aplat('M' + (x - 10) + ' 238.500Q' + (x + 1) + ' 235.800 ' + (x + 12) + ' 237.600Q' + (x + 1) + ' 244 ' + (x - 10) + ' 238.500Z', K.o2) + aplat(pd(x - 5, 252, x + 1, 250, x + 7, 252, .6), K.o3);
  }

  /* ---------- accessoires ---------- */
  function barbe(H, P) {
    const d = 'M137 176L148 221L176 248Q188 257 203 258Q217 257 228 248L253 221L263 176L256 196Q246 208 232 210Q218 205 205 209Q190 205 178 211Q160 209 146 197Z'; let e = '', l = '', b = '';
    for (let i = 0; i < 74; i++) { // poils : de la joue vers le menton
      const u = alea(i) * 2 - 1, v = alea(i + 90), x = 202 + u * 56, h = 210 + Math.abs(u) * Math.abs(u) * -14, y = h + v * (46 - Math.abs(u) * 30), k = pd(x, y, x - u * 2 + 1, y + 4, x - u * 6, y + 7 + alea(i + 40) * 4, .7); if (i % 3) e += k; else if (x > 176) l += k;
    }
    for (let i = 0; i < 17; i++) { const u = i / 16 * 2 - 1, x = 202 + u * 52, y = 211 - Math.pow(Math.abs(u), 2.4) * 15 + (Math.abs(u) < .15 ? -1 : 0); b += gd(x, y + 4, x + u, y, x + u * 3.5, y - 4, 2.4); }
    return aplat(d + b, H[1]) + aplat('M150 210L160 216Q182 210 203 214Q226 210 246 210L238 224Q222 232 203 230Q176 232 158 222Z', mi(H)) + aplat(e, mel(INK, H[1], .4)) + aplat(l, mel(H[0], H[2], .55)) + aplat('M184 226Q194 220 205 221.500Q217 219.500 226 224Q214 238 205 238Q194 238 184 226Z', P[1]);
  }
  function bouc(H) {
    let e = ''; for (let i = 0; i < 12; i++) { const x = 191 + i * 2.3; e += pd(x, 243 + alea(i) * 2, x + .5, 250, x + (204 - x) * .25, 257 + alea(i + 5) * 4, .7); }
    return aplat('M190 243Q205 236 219 242L212 258Q204 267 196 258ZM181 217.500Q192 211 204 213.500Q217 210.500 229 215.500L224 220Q216 216 205 218Q194 216 187 221.500Z', H[1]) + aplat(e, mel(H[1], H[2], .38)) + aplat(pd(184, 218, 192, 214, 202, 215, .6) + pd(208, 215, 218, 213.5, 225, 217, .6), mel(H[1], H[2], .4));
  }
  function bandeau(coul) {
    const d = 'M127 128Q200 92 275 126L273 146Q200 112 131 149Z', n = coul[1], cl = mel(coul[0], '#ffffff', .45);
    return aplat(d, INK, ' transform="translate(-1 3)"') + aplat(d, coul[0]) + aplat('M127 128L131 149Q150 138 172 131L168 124Q150 130 146 138Q140 132 136 124ZM131 149Q200 112 273 146L273 141Q200 107 131 144Z', n) + aplat(pd(182, 113, 214, 105, 250, 115, 1.8), cl) +
      aplat(pd(140, 126, 146, 132, 147, 141, 1) + pd(158, 117, 163, 124, 163, 133, .9) + pd(262, 123, 258, 130, 260, 139, 1) + pd(247, 118, 244, 123, 246, 130, .7), mel(n, INK, .5)) + ligne(d, INK, 3.6);
  }
  function lunettes() {
    const g = 'M145 161L194 165L190 191Q172 203 152 190Z', r = 'M216 165L263 160L258 188Q238 202 221 191Z', m = 'M194 170Q205 164 216 170M145 163L136 168';
    return ligne(g + r, INK, 5, ' opacity=".28" transform="translate(-1 4)"') + aplat(g + r, '#cfe6ff', ' opacity=".2"') + aplat('M152 166L166 167L155 187L151 183ZM170 167.500L174 168L160 191L157 189.500ZM224 168L236 166.500L226 187L223 185ZM240 166L243.500 165.600L231 191L228 190Z', '#fff', ' opacity=".62"') +
      ligne(g + r + m, INK, 5) + ligne('M149 163.500L190 167M219 167.500L259 163M198 167.500Q205 164.500 212 167.500', '#8d93a6', 1.1);
  }

  /* ---------- maillot ---------- */
  function buste(c, P, team, lum) {
    const fem = c.genre === 'f', K = tons(P), M = team ? { b: '#1a50d2', l: '#4d80f2', o1: '#123a9f', o2: '#0a2268', t: '#ffffff', n: '#ffffff', e: '#05113c' } : { b: '#eeecee', l: '#ffffff', o1: '#c6c8d6', o2: '#9297ad', t: '#17181f', n: INK, e: INK };
    const n = fem ? 21 : 35, ep = fem ? 22 : 0, X = function (x) { return x < 200 ? x + ep : x - ep; };
    const cou = 'M' + (200 - n) + ' 214L' + (200 - n - 1) + ' 268Q' + (190 - n) + ' 290 ' + (178 - n) + ' 298L200 340L' + (222 + n) + ' 298Q' + (210 + n) + ' 290 ' + (201 + n) + ' 268L' + (200 + n) + ' 214Z';
    const col = f(176 - n * .55), cor = f(224 + n * .55), id = 'av' + (++serie), idc = 'av' + (++serie);
    const corps = 'M' + X(33) + ' 404C' + X(34) + ' 352 ' + X(50) + ' 331 ' + X(90) + ' 318Q' + X(132) + ' 306 ' + col + ' 284L202 330L' + cor + ' 284Q' + X(268) + ' 306 ' + X(310) + ' 318C' + X(350) + ' 331 ' + X(366) + ' 352 ' + X(367) + ' 404Z';
    let o1 = '', o2 = '', en = '', cl = '';
    const pli = function (a, b, d, e, g, h, w, doux) { // pli : large ombre, creux sombre, trait d'encre, crête satinée ; doux : sans encre
      a = X(a); d = X(d); g = X(g); const nx = (h - b) / (Math.hypot(g - a, h - b) || 1), ny = (g - a) / (Math.hypot(g - a, h - b) || 1), s = ny < 0 ? -1 : 1, k = function (v, q) { return q * s * v; };
      o1 += pd(a, b, d - k(nx, w * 2.6), e + k(ny, w * 2.6), g, h, w * 2.5); if (doux) return;
      o2 += pd(a, b, d - k(nx, w * .9), e + k(ny, w * .9), a + (g - a) * .82, b + (h - b) * .82, w * 1.2); en += pd(a, b, d, e, g, h, w * .62); cl += pd(a + (d - a) * .5, b + (e - b) * .5, d + k(nx, w * 1.7), e - k(ny, w * 1.7), g, h, w * .7);
    };
    [[98, 338, 118, 318, 150, 312, 2.2], [102, 346, 134, 326, 172, 336, 2.9], [98, 356, 132, 352, 160, 372, 3.1], [103, 366, 118, 376, 128, 402, 2.7], [96, 374, 102, 390, 100, 406, 1.8], [134, 340, 148, 340, 158, 350, 1.3], [126, 372, 142, 378, 150, 398, 1.6],
      [88, 344, 68, 340, 52, 352, 2.3], [84, 356, 64, 358, 42, 378, 2.6], [82, 370, 70, 376, 56, 398, 2.2], [80, 388, 74, 394, 68, 406, 1.5], [70, 326, 58, 334, 50, 346, 1.4],
      [302, 340, 282, 322, 254, 318, 2], [298, 350, 268, 334, 236, 342, 2.5], [303, 360, 274, 360, 250, 380, 2.8], [298, 372, 284, 380, 276, 404, 2.3], [270, 350, 256, 350, 246, 360, 1.2],
      [313, 348, 332, 344, 348, 358, 2], [316, 360, 336, 364, 356, 384, 2.3], [318, 376, 330, 382, 342, 402, 1.9], [332, 328, 344, 338, 350, 350, 1.2],
      [184, 346, 174, 352, 166, 352, 1.1], [222, 346, 232, 354, 240, 354, 1]].forEach(function (a) { pli.apply(0, a); });
    [[150, 396, 200, 380, 250, 398, 2.6], [140, 360, 168, 352, 186, 356, 2.2], [262, 372, 240, 362, 222, 366, 2]].forEach(function (a) { pli.apply(0, a.concat(1)); });
    for (let i = 0; i < 14; i++) { const g = i % 2, x = g ? 250 + alea(i) * 46 : 104 + alea(i) * 46, y = 320 + alea(i + 20) * 70, s = g ? -1 : 1; en += pd(X(x), y, X(x) + s * 7, y - 3 + alea(i + 40) * 5, X(x) + s * (9 + alea(i + 60) * 8), y + 2 + alea(i + 80) * 8, .5); }
    const couture = 'M' + X(92) + ' 314Q' + X(75) + ' 352 ' + X(83) + ' 410M' + X(308) + ' 314Q' + X(325) + ' 352 ' + X(317) + ' 410';
    /* cou : ombre du menton, muscles, clavicules */
    return '<clipPath id="' + idc + '"><path d="' + cou + '"/></clipPath>' + aplat(cou, K.b) + '<g clip-path="url(#' + idc + ')">' +
      aplat('M' + (196 - n) + ' 210H' + (206 + n) + 'L' + (203 + n) + ' 268Q' + (214 + n * .2) + ' 284 212 302L206 312L' + (200 - n * .2) + ' 296L' + (196 - n * .7) + ' 312L' + (170 - n) + ' 300Z', K.o1) +
      aplat('M' + (196 - n) + ' 210H' + (206 + n) + 'L' + (202 + n) + ' 256Q' + (200 + n * .4) + ' 266 ' + (204 + n * .1) + ' 280L' + (194 - n * .2) + ' 272L' + (192 - n * .6) + ' 300L' + (172 - n) + ' 300Z', K.o2) + aplat('M' + (196 - n) + ' 210H' + (206 + n) + 'V250Q' + (200 + n * .3) + ' 262 200 262Q' + (190 - n * .5) + ' 262 ' + (196 - n) + ' 246Z', K.o3) +
      aplat('M' + (203 + n * .6) + ' 272Q' + (204 + n * .5) + ' 292 214 308L220 306Q' + (208 + n * .7) + ' 290 ' + (208 + n * .6) + ' 268Z', K.l) +
      (fem ? aplat(pd(184, 262, 189, 290, 198, 314, 1.3) + pd(217, 262, 214, 290, 206, 314, 1.1), K.o3) : aplat(pd(171, 258, 180, 288, 197, 318, 2.1) + pd(232, 258, 226, 290, 208, 318, 1.9), INK) + aplat('M198 276Q206 272 210 281Q208 290 203 291Q198 286 198 276Z', K.o1) + aplat(pd(209, 276, 212, 284, 205, 292, 1), K.o3) + aplat(pd(206, 277, 208.5, 281, 207, 286, .9), K.l)) +
      aplat(pd(200, 320, 190, 305, 174, 300, 1.8) + pd(206, 320, 214, 305, 230, 300, 1.6), K.o3) + aplat(pd(200, 316, 191, 301, 176, 296, 1.2) + pd(208, 316, 216, 301, 230, 296, 1.5), K.l) + aplat(pd(202.5, 314, 201.5, 322, 202, 332, 1), K.o3) + hachures(170 + (fem ? 12 : 0), 264, 2.6, 4.4, fem ? 12 : 17, 8, fem ? 5 : 8, .9, K.o3) +
      ligne('M' + (200 + n) + ' 214L' + (201 + n) + ' 268Q' + (210 + n) + ' 290 ' + (222 + n) + ' 298', AMBRE, 3.4, ' opacity=".85"') + '</g>' + ligne(cou, INK, 3.4) +
      /* tissu */
      '<clipPath id="' + id + '"><path d="' + corps + '"/></clipPath>' + aplat(corps, INK, ' transform="translate(-1.500 -1)"') + aplat(corps, M.b) + '<g clip-path="url(#' + id + ')">' +
      aplat('M20 404V326L' + X(66) + ' 326Q' + X(54) + ' 346 ' + X(62) + ' 356L' + X(50) + ' 372L' + X(70) + ' 384L' + X(62) + ' 404ZM' + X(92) + ' 318Q' + X(108) + ' 332 ' + X(100) + ' 346L' + X(120) + ' 352L' + X(104) + ' 368L' + X(122) + ' 384L' + X(108) + ' 404H' + X(82) + 'Q' + X(76) + ' 352 ' + X(92) + ' 318ZM' + col + ' 284L202 330L206 340L186 342L' + f(+col - 16) + ' 306L' + X(126) + ' 314ZM' + X(304) + ' 404L' + X(294) + ' 380L' + X(306) + ' 360L' + X(296) + ' 346L' + X(312) + ' 336V404Z', M.o1) +
      aplat('M20 404V350L' + X(46) + ' 342Q' + X(38) + ' 366 ' + X(50) + ' 404ZM' + X(88) + ' 334Q' + X(98) + ' 350 ' + X(92) + ' 362L' + X(104) + ' 376L' + X(96) + ' 404H' + X(82) + 'ZM' + f(+col + 2) + ' 288L200 334L190 334L' + f(+col - 10) + ' 300Z', M.o2) +
      aplat('M' + X(268) + ' 310Q' + X(292) + ' 318 ' + X(300) + ' 332Q' + X(280) + ' 322 ' + X(262) + ' 322ZM' + X(322) + ' 326Q' + X(346) + ' 334 ' + X(354) + ' 356Q' + X(340) + ' 342 ' + X(322) + ' 338ZM' + X(140) + ' 312L' + X(154) + ' 306L' + X(160) + ' 320L' + X(150) + ' 322Z', M.l) +
      aplat(o1, M.o1) + aplat(o2, M.o2) + aplat(cl, M.l) +
      '<text x="203" y="396" text-anchor="middle" font-family="\'Barlow Condensed\',\'Arial Narrow\',Impact,sans-serif" font-weight="800" font-style="italic" font-size="62" fill="' + M.n + '">' + (parseInt(c.num, 10) || 10) + '</text>' +
      aplat(en, M.e) + hachures(X(100), 378, 3, 4, 13, -7, 6, .8, M.e) + hachures(X(286), 366, 2, 5, 13, -7, 5, .75, M.e) + hachures(X(44), 362, 1, 5, 11, 4, 7, .8, M.e) +
      ligne(couture, INK, team ? 9.5 : 6) + (team ? ligne(couture, '#fff', 5.4) + ligne('M' + X(90) + ' 320Q' + X(74) + ' 354 ' + X(81) + ' 410', '#aab6da', 2.4) : ligne(couture, '#4d5060', 1)) +
      ligne('M' + f(+col - 9) + ' 279L202 339L' + f(+cor + 9) + ' 279', INK, 18) + ligne('M' + f(+col - 9) + ' 279L202 339L' + f(+cor + 9) + ' 279', M.t, 12.5) + ligne('M' + f(+col - 7) + ' 283L202 341', team ? '#aab6da' : '#3b3d49', team ? 5 : 1.1) + ligne('M206 336L' + f(+cor + 11) + ' 281M203 332L' + f(+cor + 4) + ' 281', team ? '#cfd8ee' : '#5a5d6c', 1) +
      '<path d="' + corps + '" fill="none" stroke="url(#' + lum + ')" stroke-width="8"/></g>' + ligne(corps, INK, 3.8);
  }

  /* ---------- assemblage ---------- */
  function svg(cfg, opt) {
    opt = opt || {};
    const c = Object.assign({ genre: 'm', peau: 'peche', coupe: 'pics', teinte: 'noir', regard: 'franc', yeux: 'brun', acc: [], num: 10 }, cfg || {});
    const P = PEAUX[c.peau] || PEAUX.peche, H = TEINTES[c.teinte] || TEINTES.noir, K = tons(P), humeur = opt.mood || 'normal', team = opt.team ? 1 : 0;
    const acc = c.acc || [], a = function (n) { return acc.indexOf(n) >= 0; };
    const coupe = (COUPES[c.coupe] || COUPES.pics)(H, P);
    const incl = humeur === 'triste' ? 7 : humeur === 'joie' ? -6 : (c.genre === 'f' ? -4 : -3);
    const fem = c.genre === 'f', idv = 'av' + (++serie), lum = 'av' + (++serie), froid = 'av' + (++serie), v = VISAGE[c.genre + (c.trait || '')] || VISAGE[c.genre] || VISAGE.m;
    const tour = '<g transform="translate(200 ' + (humeur === 'triste' ? 281 : 276) + ') rotate(' + incl + ') scale(1.07) translate(-200 -258)">';
    const fondu = function (id, coul, x1, x2, o) { return '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="0" x2="' + x2 + '" y2="0"><stop offset="0" stop-color="' + coul + '" stop-opacity="0"/><stop offset="1" stop-color="' + coul + '" stop-opacity="' + o + '"/></linearGradient>'; };

    const oreille = function (s) {
      const X = function (u) { return 200 + s * u; };
      const d = 'M' + X(61) + ' 166Q' + X(79) + ' 156 ' + X(78) + ' 178Q' + X(76) + ' 200 ' + X(58) + ' 206Z';
      return aplat(d, s < 0 ? K.o1 : K.b) + aplat('M' + X(60) + ' 168Q' + X(70) + ' 164 ' + X(72) + ' 174Q' + X(66) + ' 178 ' + X(69) + ' 186Q' + X(66) + ' 198 ' + X(58) + ' 204Z', s < 0 ? K.o2 : K.o1) + aplat(pd(X(64), 170, X(74), 166, X(72), 182, 1.5) + pd(X(65), 178, X(70), 182, X(66), 192, 1.5), s < 0 ? K.o3 : K.o2) +
        (s > 0 ? ligne('M' + X(70) + ' 163Q' + X(77.5) + ' 166 ' + X(75.5) + ' 182Q' + X(73) + ' 196 ' + X(66) + ' 201', AMBRE, 1.9) : '') + ligne(d, INK, 3.4) +
        (a('boucles') ? '<circle cx="' + X(66) + '" cy="209" r="6.2" fill="#e9b53a" stroke="' + INK + '" stroke-width="2.6"/>' + aplat(pd(X(62.5), 210, X(65), 214, X(69.5), 211.5, 1.6), '#8d5a12') + '<circle cx="' + (X(66) + 1.6) + '" cy="207" r="1.700" fill="#fff6cf"/>' : '');
    };

    let tete = oreille(-1) + oreille(1) + '<clipPath id="' + idv + '"><path d="' + v + '"/></clipPath>' + aplat(v, K.b) + '<g clip-path="url(#' + idv + ')">';
    /* ombres franches : tempe, joue et mâchoire à gauche, creux de joue à droite, menton ; puis l'ombre portée de la frange */
    tete += aplat('M126 110H162Q150 138 154 160L150 178Q154 190 168 196L' + (fem ? '164 206Q170 226 192 246' : '178 204L166 214Q172 234 194 250') + 'L198 266H126Z', K.o1) + aplat('M126 120H146Q143 156 146 182Q150 196 161 202L156 214Q166 236 188 254L184 268H126Z', K.o2) +
      '<g data-bord="1">' + aplat('M272 130H258Q261 172 251 196L246 212L226 238L214 262H222L272 222Z', K.l) + '</g>' +
      (fem ? aplat('M254 194L240 210L230 228L240 222Z', K.o1) : aplat('M256 186L238 207L229 230L220 244L236 238L256 212Z', K.o1) + aplat('M253 198L241 213L235 229L246 218Z', K.o2)) + aplat('M182 250Q203 242 224 249L214 266H190Z', K.o1) + aplat('M192 246Q204 241 215 245.500Q205 250 192 246Z', K.l);
    if (!fem) tete += hachures(154, 184, 2.6, 4, 15, 8, 10, .95, K.o3) + hachures(240, 208, -1.4, 3.6, 11, -7, 7, .85, K.o3) + aplat(pd(150, 222, 158, 236, 172, 246, 1.2), K.o3);
    else tete += hachures(152, 192, 2.6, 3.8, 10, 6, 6, .8, K.o3);
    if (coupe.frange) tete += aplat(coupe.frange, K.o1, ' transform="translate(-4 16)"') + aplat(coupe.frange, K.o2, ' transform="translate(-2 9)"') + aplat(coupe.frange, K.o3, ' transform="translate(-1 3.500)"');
    else tete += aplat('M126 110Q200 84 276 110V138Q236 120 202 118Q164 120 152 152L128 176Z', K.o1) + aplat('M126 110Q200 84 276 110V130Q236 111 202 109Q164 111 147 142L128 164Z', K.o2) + aplat('M210 124Q232 124 246 138Q232 134 212 136Z', K.l);
    if (a('bandeau')) tete += aplat('M126 140Q200 112 276 138V156Q200 128 140 166Z', K.o1) + aplat('M126 140Q200 112 276 138V149Q200 122 138 159Z', K.o2);
    tete += '<g data-bord="1"><path d="' + v + '" fill="none" stroke="url(#' + froid + ')" stroke-width="6"/><path d="' + v + '" fill="none" stroke="url(#' + lum + ')" stroke-width="7"/></g></g>';
    if (a('barbe')) tete += barbe(H, P); if (a('bouc')) tete += bouc(H);
    /* pommettes et nez */
    tete += aplat('M230 198Q244 196 253 186Q251 202 242 208Q238 200 230 198Z', K.l) + aplat('M238 198.500Q246 196 250.500 191Q249 199 243.500 202.500Z', K.e) + nez(P, fem);
    if (humeur === 'joie') {
      const r = c.peau === 'ebene' || c.peau === 'brune' ? '#b4442f' : '#ff6f61'; let d = '';
      [158, 164, 170, 176, 232, 238, 244, 250].forEach(function (x, i) { d += pd(x + 3, 198 + (i % 2), x + 1, 203, x - 2, 208 + (i % 2), 1.3); }); tete += aplat(d, r);
    }
    if (a('rousseur')) { let d = ''; [[158, 203], [163, 198], [168, 205], [172, 199], [177, 206], [181, 201], [166, 210], [190, 200], [224, 203], [229, 198], [233, 206], [238, 200], [243, 207], [247, 201], [217, 199]].forEach(function (p, i) { const r = 1.2 + alea(i) * .9; d += 'M' + f(p[0] - r) + ' ' + p[1] + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(r * 2) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-r * 2) + ' 0Z'; }); tete += aplat(d, mel(P[1], P[0], .12)); }
    tete += oeil(c, -1, P, humeur) + oeil(c, 1, P, humeur) + bouche(c, P, humeur);
    if (a('pansement')) tete += '<g transform="rotate(-14 236 210)"><rect x="221" y="205" width="29" height="12" rx="5" fill="' + K.o2 + '"/><rect x="222" y="203" width="29" height="12" rx="5" fill="#f6efe4" stroke="' + INK + '" stroke-width="2.600"/>' + aplat('M224 211Q236 214 249 211L247 214H226Z', '#cfc2b2') + '<rect x="231" y="204.400" width="11" height="9.200" fill="#fff"/><path d="M231 204V214M242 204V214" stroke="#8d7f72" stroke-width="1.200"/><path d="M226 207.500h.1M226 211h.1M247 207.500h.1M247 211h.1M234.500 207.500h.1M238.500 207.500h.1M234.500 211h.1M238.500 211h.1" stroke="#a08f80" stroke-width="1.400" stroke-linecap="round"/></g>';
    if (a('noir')) tete += aplat('M149 202.500Q166 203 183 205.500L180 212.500Q166 212 152 209.500ZM227 205.500Q243 204.500 259 201.500L257 208.500Q243 212 229 212.500Z', INK) + aplat(pd(156, 205, 167, 205.6, 177, 207.6, .7) + pd(234, 207.6, 244, 206.8, 253, 204.6, .7), '#565a68'); // traits anti-reflet
    if (a('lunettes')) tete += lunettes();
    if (humeur === 'triste') tete += aplat('M250 176Q262 194 254 201Q245 206 241 197Q241 190 250 176Z', '#a9d4ff') + aplat('M250 184Q257 196 252 200Q247 202 244 198Q250 196 250 184Z', '#6ea9ec') + ligne('M250 176Q262 194 254 201Q245 206 241 197Q241 190 250 176Z', INK, 2.4) + aplat(pd(246.5, 189, 244, 194, 245.5, 198, 1.5), '#fff');
    tete += '<path d="' + v + '" fill="none" stroke="' + INK + '" stroke-width="3.400" stroke-linejoin="round"/>' + coupe.face;
    if (a('bandeau')) tete += bandeau(c.teinte === 'rouge' || c.teinte === 'roux' ? ['#ffffff', '#c4ccdb'] : ['#f40612', '#9c0510']);

    return '<svg class="avatar" xmlns="http://www.w3.org/2000/svg" viewBox="' + (opt.cadre === 'visage' ? '58 22 284 284' : '5 9 390 390') + '" width="100%" height="100%" aria-hidden="true" focusable="false"><defs>' + fondu(lum, AMBRE, 226, 256, .95) + fondu(froid, '#86a6ff', 158, 140, .45) + '</defs>' +
      tour + (coupe.dos || '') + '</g>' + buste(c, P, team, lum) + tour + tete + '</g></svg>';
  }

  /* ---------- préréglages ---------- */
  const PRESETS = {
    f: [
      { peau: 'peche',   coupe: 'queue',    teinte: 'brun',    regard: 'franc',     yeux: 'noisette', acc: ['pansement'], num: 10 },
      { peau: 'ebene',   trait: 'carre', coupe: 'afro',     teinte: 'noir',    regard: 'percant',   yeux: 'noir',     acc: ['bandeau', 'boucles'], num: 9 },
      { peau: 'claire',  coupe: 'courte',   teinte: 'roux',    regard: 'malicieux', yeux: 'vert',     acc: ['rousseur'], num: 7 },
      { peau: 'doree',   coupe: 'carre',    teinte: 'noir',    regard: 'percant',   yeux: 'gris',     acc: [], num: 8 },
      { peau: 'brune',   trait: 'carre', coupe: 'tresses',  teinte: 'brun',    regard: 'doux',      yeux: 'brun',     acc: ['boucles'], num: 11 },
      { peau: 'claire',  coupe: 'longue',   teinte: 'blond',   regard: 'franc',     yeux: 'bleu',     acc: [], num: 14 },
      { peau: 'caramel', coupe: 'macarons', teinte: 'rouge',   regard: 'malicieux', yeux: 'brun',     acc: ['noir'], num: 6 },
      { peau: 'caramel', trait: 'carre', coupe: 'boucles',  teinte: 'chatain', regard: 'doux',      yeux: 'noisette', acc: ['lunettes'], num: 4 }
    ],
    m: [
      { peau: 'doree',   trait: 'fin', coupe: 'pics',    teinte: 'noir',    regard: 'percant',   yeux: 'brun',     acc: [], num: 10 },
      { peau: 'doree',   coupe: 'epis',    teinte: 'blond',   regard: 'percant',   yeux: 'bleu',     acc: [], num: 8 },
      { peau: 'ebene',   trait: 'carre', coupe: 'degrade', teinte: 'noir',    regard: 'percant',   yeux: 'noir',     acc: ['bouc'], num: 9 },
      { peau: 'claire',  trait: 'fin', coupe: 'rideau',  teinte: 'nuit',    regard: 'doux',      yeux: 'gris',     acc: [], num: 7 },
      { peau: 'brune',   trait: 'carre', coupe: 'dreads',  teinte: 'brun',    regard: 'malicieux', yeux: 'noisette', acc: ['bandeau'], num: 11 },
      { peau: 'caramel', coupe: 'boucles', teinte: 'brun',    regard: 'franc',     yeux: 'vert',     acc: [], num: 17 },
      { peau: 'peche',   coupe: 'chignon', teinte: 'chatain', regard: 'percant',   yeux: 'noisette', acc: ['barbe'], num: 4 },
      { peau: 'caramel', trait: 'carre', coupe: 'rase',    teinte: 'noir',    regard: 'franc',     yeux: 'brun',     acc: ['lunettes'], num: 6 }
    ]
  };
  ['f', 'm'].forEach(function (g) { PRESETS[g].forEach(function (c) { c.genre = g; }); });

  const pioche = function (t) { return t[Math.floor(Math.random() * t.length)]; };
  function random(genre, sauf) {
    const g = genre === 'f' ? 'f' : 'm', peau = pioche(Object.keys(PEAUX)), acc = [];
    const foncee = peau === 'brune' || peau === 'ebene' || peau === 'caramel';
    const coupe = pioche(PAR_GENRE[g].filter(function (n) { return n !== sauf; }));
    let teinte = pioche(foncee ? ['noir', 'noir', 'brun', 'chatain', 'rouge', 'platine'] : ['noir', 'brun', 'chatain', 'blond', 'roux', 'platine', 'nuit', 'rouge']);
    if (coupe === 'rase' && teinte !== 'brun') teinte = 'noir'; // court et clair, on dirait un bonnet
    const r = Math.random();
    if (r < .16) acc.push('lunettes'); else if (r < .34) acc.push('bandeau'); else if (r < .46) acc.push('pansement'); else if (r < .56) acc.push('noir');
    if (!foncee && Math.random() < .3) acc.push('rousseur');
    if (g === 'f' && Math.random() < .4) acc.push('boucles');
    if (g === 'm' && teinte !== 'platine' && Math.random() < .3) acc.push(pioche(['barbe', 'bouc']));
    return { genre: g, peau: peau, trait: pioche(g === 'm' ? ['', 'carre', 'fin'] : ['', 'carre']), coupe: coupe, teinte: teinte, regard: pioche(Object.keys(REGARDS)),
      yeux: pioche(foncee ? ['brun', 'noisette', 'noir', 'vert'] : Object.keys(YEUX)), acc: acc, num: 2 + Math.floor(Math.random() * 18) };
  }

  const presets = function (g) { return PRESETS[g === 'f' ? 'f' : 'm'].map(function (c) { return JSON.parse(JSON.stringify(c)); }); };
  // un avatar relu du stockage : valeurs connues seulement ; sans couleur de peau (ancienne sauvegarde), le préréglage de même coupe
  const ACC = ['pansement', 'bandeau', 'boucles', 'rousseur', 'noir', 'lunettes', 'barbe', 'bouc'];
  function propre(cfg) {
    const g = cfg && cfg.genre === 'f' ? 'f' : 'm', l = presets(g), a = function (t, v, d) { return Object.prototype.hasOwnProperty.call(t, v) ? v : d; };
    const base = l.find(function (p) { return cfg && p.coupe === cfg.coupe; }) || l[0];
    if (!cfg || PAR_GENRE[g].indexOf(cfg.coupe) < 0 || !a(PEAUX, cfg.peau)) return base;
    return { peau: cfg.peau, trait: cfg.trait && VISAGE[g + cfg.trait] ? cfg.trait : '', coupe: cfg.coupe, teinte: a(TEINTES, cfg.teinte, 'noir'), regard: a(REGARDS, cfg.regard, 'franc'), yeux: a(YEUX, cfg.yeux, 'brun'),
      acc: (Array.isArray(cfg.acc) ? cfg.acc : []).filter(function (x) { return ACC.indexOf(x) >= 0; }), num: Math.max(1, Math.min(99, parseInt(cfg.num, 10) || 10)), genre: g };
  }
  const cle = function (c) { const p = propre(c); return [p.genre, p.peau, p.trait, p.coupe, p.teinte, p.regard, p.yeux, p.acc.join('+'), p.num].join('/'); };

  S.Avatar = { svg: svg, img: svg, random: random, presets: presets, propre: propre, cle: cle };
})(window.SHUKIK = window.SHUKIK || {});
