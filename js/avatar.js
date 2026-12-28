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

  /* ---------- outils de dessin ---------- */
  // trait de plume : fin aux deux bouts, épais au milieu
  function plume(x1, y1, cx, cy, x2, y2, w, fill) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
    return '<path fill="' + (fill || INK) + '" d="M' + f(x1) + ' ' + f(y1) + 'Q' + f(cx + nx) + ' ' + f(cy + ny) + ' ' + f(x2) + ' ' + f(y2) +
      'Q' + f(cx - nx) + ' ' + f(cy - ny) + ' ' + f(x1) + ' ' + f(y1) + 'Z"/>';
  }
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
      const x = cx + Math.cos(a) * rx * w, y = cy + Math.sin(a) * ry * w;
      d += (i ? 'A' + r + ' ' + r + ' 0 0 1 ' : 'M') + f(x) + ' ' + f(y);
    }
    return d;
  }
  // hasard stable : le même avatar est toujours dessiné pareil
  const alea = function (i) { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  // mèches fines qui partent du sommet du crâne : encre et filets de lumière alternés
  function reflets(c, cx, y, rx, creux, n) {
    let o = ''; const m = n * 4;
    for (let i = 0; i <= m; i++) {
      const u = i / m * 2 - 1 + (alea(i) - .5) * .06, a = alea(i + 40), b = alea(i + 90), lum = i % 3 === 1;
      const x0 = cx + u * rx * .5, y0 = y - 24 + u * u * creux * .5 + a * 10, x1 = cx + u * rx * 1.22, y1 = y + u * u * creux + 26 + b * 40;
      o += lum ? plume(x0 + u * rx * .16, y0 + 9, cx + u * rx * .98, y + u * u * creux * .7, cx + u * rx * 1.08, y + u * u * creux + 14 + b * 16, 2 + a * 2.6, c)
        : plume(x0, y0, cx + u * rx * 1.02, y + u * u * creux * .6 - 4, x1, y1, 1.1 + a * 1.3);
    }
    return o;
  }
  // hachures à la plume : n traits parallèles de (x, y), pas (px, py), direction (dx, dy)
  function hachures(x, y, px, py, dx, dy, n, w, c) {
    let o = '';
    for (let i = 0; i < n; i++) { const k = .72 + alea(i + n) * .5, X = x + px * i, Y = y + py * i; o += plume(X, Y, X + dx * k * .5 + dy * .06, Y + dy * k * .5 - dx * .06, X + dx * k, Y + dy * k, w || 1.5, c); }
    return o;
  }
  function corde(d, w, H) { // tresse, dread
    return '<g fill="none" stroke-linecap="round"><path d="' + d + '" stroke="' + INK + '" stroke-width="' + (w + 6) + '"/>' +
      '<path d="' + d + '" stroke="' + H[0] + '" stroke-width="' + w + '"/>' +
      '<path d="' + d + '" stroke="' + H[1] + '" stroke-width="' + w + '" stroke-linecap="butt" stroke-dasharray="3 ' + f(w * .72) + '"/>' +
      '<path d="' + d + '" stroke="' + H[2] + '" stroke-width="' + f(w * .22) + '" stroke-linecap="butt" stroke-dasharray="' + f(w * .4) + ' ' + f(w * .72 + 3 - w * .4) + '"/></g>';
  }
  // masse de cheveux : aplat, ombre et reflets découpés dedans, encrage
  function masse(d, H, dedans, dessus, ep) {
    const id = 'av' + (++serie);
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' +
      '<path d="' + d + '" fill="' + H[0] + '"/><g clip-path="url(#' + id + ')">' + (dedans || '') + '</g>' +
      '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (ep || 5) + '" stroke-linejoin="miter" stroke-miterlimit="5"/>' + (dessus || '');
  }
  const aplat = function (d, c) { return '<path d="' + d + '" fill="' + c + '"/>'; };

  /* ---------- coiffures ----------
     Chaque coupe renvoie { dos, face, frange } ; frange = contour qui porte son ombre sur le front. */
  const COUPES = {
    /* --- hommes --- */
    pics: function (H) {
      const d = meches([[140, 212], [116, 214, -.12], [126, 182, .22], [98, 192, -.12], [114, 154, .22], [84, 158, -.12], [108, 122, .22], [82, 116, -.12], [116, 90, .22], [98, 70, -.1], [136, 62, .22], [130, 38, -.08], [168, 44, .2], [176, 20, -.05], [196, 38, .12], [228, 22, .2], [226, 42, -.1], [264, 38, .22], [256, 58, -.1], [296, 72, .22], [280, 86, -.1], [318, 114, .22], [292, 118, -.1], [318, 154, .22], [290, 148, -.1], [304, 192, .2], [276, 176, -.1], [262, 212, .1],
        [256, 152, .06], [243, 158], [238, 126, .06], [217, 166], [212, 118, .06], [184, 168], [184, 122, .06], [157, 156], [158, 128, .06], [143, 162], [143, 146]], .1);
      return { frange: d, dos: '', face: masse(d, H,
        aplat(meches([[90, 170], [120, 100], [150, 122], [140, 150], [150, 210], [90, 210]], .05), H[1]) +
        aplat(meches([[262, 210], [262, 140], [246, 118], [300, 92], [330, 170]], .05), H[1]) +
        aplat('M150 134L184 100L176 140L212 98L210 142L246 104L240 150L262 128L262 190L140 190Z', H[1]) +
        reflets(H[2], 202, 66, 92, 46, 9),
        plume(170, 62, 164, 84, 170, 104, 4) + plume(206, 56, 208, 80, 200, 104, 4) + plume(240, 62, 246, 80, 238, 104, 4) + plume(134, 84, 134, 98, 144, 112, 3) + plume(268, 84, 270, 100, 260, 114, 3)) };
    },
    epis: function (H) { // blond ébouriffé, comme le 8 des cartes
      const d = meches([[141, 196], [122, 196, -.1], [130, 168, .2], [104, 172, -.1], [118, 142, .2], [92, 138, -.1], [114, 114, .2], [94, 98, -.1], [124, 84, .2], [116, 56, -.08], [146, 58, .2], [148, 28, -.05], [172, 42, .18], [188, 16, -.05], [200, 38, .14], [226, 20, .2], [226, 42, -.1], [260, 34, .2], [252, 54, -.1], [288, 62, .2], [272, 78, -.1], [306, 96, .2], [284, 106, -.1], [310, 134, .2], [284, 136, -.1], [298, 170, .2], [274, 160, -.1], [260, 196, .1],
        [254, 154], [240, 172], [234, 136, .06], [228, 152], [220, 128, .06], [196, 160], [190, 124, .06], [172, 150], [166, 126, .06], [148, 166], [146, 144]], .15);
      return { frange: d, dos: '', face: masse(d, H,
        aplat(meches([[80, 180], [116, 116], [146, 140], [146, 210], [80, 210]], .08), H[1]) +
        aplat(meches([[258, 210], [262, 146], [250, 120], [320, 100], [320, 200]], .05), H[1]) +
        aplat('M146 150L168 108L170 146L192 104L198 150L222 106L228 148L246 112L262 160L140 180Z', H[1]) + reflets(H[2], 200, 62, 86, 44, 9),
        plume(150, 70, 142, 92, 152, 110, 3) + plume(180, 52, 176, 80, 186, 100, 4) + plume(218, 52, 222, 78, 212, 100, 4) + plume(252, 66, 256, 86, 246, 106, 3)) };
    },
    rideau: function (H) { // raie au milieu, longues mèches
      const d = meches([[136, 226, .1], [122, 190], [114, 130], [128, 72], [170, 44], [206, 40], [240, 46], [278, 78], [288, 134], [278, 192], [264, 228], [264, 178, -.1], [256, 196], [252, 148, -.05], [240, 172, .1], [226, 120, .12], [208, 88, .1], [190, 122, .1], [160, 176, .14], [154, 146, -.04], [146, 198, .1], [140, 176, -.05]], .14);
      return { frange: d, dos: aplat(meches([[126, 120], [118, 210], [140, 244], [260, 244], [284, 206], [276, 120]], .08), H[1]), face: masse(d, H,
        aplat('M208 84L188 128L156 180L148 150L176 108Z M208 84L230 124L242 176L254 150L236 106Z', H[1]) + aplat('M110 150L136 140L140 230L110 230Z M292 150L268 140L262 232L292 232Z', H[1]) +
        reflets(H[2], 204, 74, 72, 38, 8, 26),
        plume(206, 44, 212, 64, 208, 88, 4) + plume(180, 60, 156, 84, 146, 130, 4) + plume(232, 62, 258, 88, 264, 134, 4) + plume(192, 62, 178, 88, 168, 124, 3)) };
    },
    degrade: function (H, P) { // côtés dégradés, dessus en vanilles
      const cote = 'M137 180L133 140C133 104 154 82 200 80C246 82 268 104 268 140L264 180L254 150L250 122L228 112L176 112L152 122L147 150Z';
      const haut = meches([[142, 116], [130, 92], [142, 84], [132, 62], [154, 66], [154, 40], [172, 54], [182, 30], [196, 48], [212, 28], [222, 50], [242, 36], [244, 62], [266, 56], [260, 80], [274, 92], [260, 118],
        [250, 126], [240, 110], [228, 124], [218, 108], [204, 122], [192, 108], [178, 124], [168, 110], [154, 126]], .2);
      return { frange: haut, dos: '', face: aplat(cote, H[1]) + '<path d="' + cote + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
        '<path d="M139 176L146 150L143 132M262 176L255 150L258 132" fill="none" stroke="' + P[1] + '" stroke-width="5" stroke-linecap="round"/>' +
        masse(haut, H, aplat('M130 110L160 96L176 112L196 94L214 112L236 94L272 104L262 140L136 140Z', H[1]) + reflets(H[2], 202, 72, 56, 14, 7, 18),
          plume(166, 62, 160, 78, 166, 92, 4) + plume(196, 56, 198, 74, 192, 92, 4) + plume(228, 58, 234, 74, 228, 92, 4)) };
    },
    rase: function (H, P) {
      const d = 'M138 176L133 142C130 96 160 70 200 70C242 70 270 96 267 142L263 176L255 152L254 128L238 108L164 108L148 128L146 152Z';
      return { frange: '', dos: '', face: masse(d, H, aplat('M128 180L128 120L156 104L150 150L142 180Z M272 180L272 116L246 104L252 150L262 180Z M164 108L238 108L230 98L172 98Z', H[1]) +
        aplat('M168 86Q200 76 234 88L226 92Q200 84 176 91Z', H[2])) +
        '<path d="M142 132L150 124M258 132L250 124" stroke="' + P[0] + '" stroke-width="3"/>' };
    },
    dreads: function (H) {
      let dos = '', face = '';
      [[150, 80, 96, 110, 88, 232], [148, 84, 108, 130, 112, 250], [250, 80, 308, 110, 312, 236], [254, 84, 292, 130, 290, 252], [160, 70, 116, 100, 132, 262], [244, 70, 288, 100, 270, 262]].forEach(function (a) {
        dos += corde('M' + a[0] + ' ' + a[1] + 'Q' + a[2] + ' ' + a[3] + ' ' + a[4] + ' ' + a[5], 17, H);
      });
      const cap = 'M137 150C124 96 160 60 202 60C246 60 278 98 265 150L252 122L226 108L202 104L176 108L150 122Z';
      face += masse(cap, H, aplat('M137 150L150 122L176 108L202 104L226 108L252 122L265 150L262 116L230 92L172 92L140 116Z', H[1]) + reflets(H[2], 202, 80, 48, 16, 6, 16));
      [[196, 66, 142, 66, 124, 188], [206, 66, 262, 64, 280, 190], [190, 62, 150, 92, 146, 152], [214, 62, 254, 88, 258, 154], [200, 60, 214, 100, 232, 134], [204, 58, 176, 88, 170, 130]].forEach(function (a) {
        face += corde('M' + a[0] + ' ' + a[1] + 'Q' + a[2] + ' ' + a[3] + ' ' + a[4] + ' ' + a[5], 16, H);
      });
      return { frange: 'M140 110H262V136H140Z', dos: dos, face: face };
    },
    boucles: function (H) {
      const haut = mousse(202, 116, 84, 74, 150, 390, 13, 19);
      const d = haut + 'L262 172' + 'A13 13 0 0 1 250 150A14 14 0 0 1 240 130A15 15 0 0 1 218 140A15 15 0 0 1 192 134A15 15 0 0 1 168 142A15 15 0 0 1 152 146A13 13 0 0 1 142 174Z';
      let boucle = '';
      [[150, 84], [176, 66], [206, 60], [236, 68], [262, 92], [140, 116], [170, 98], [202, 92], [234, 100], [266, 126], [186, 120], [218, 120], [252, 134], [150, 138]].forEach(function (p, i) {
        boucle += '<path d="M' + (p[0] - 10) + ' ' + (p[1] + 5) + 'A11 11 0 1 1 ' + (p[0] + 7) + ' ' + (p[1] + 8) + '" fill="none" stroke="' + (i % 3 ? INK : H[2]) + '" stroke-width="' + (i % 3 ? 3.5 : 6) + '" stroke-linecap="round"/>';
      });
      return { frange: d, dos: '', face: masse(d, H, aplat('M110 130Q136 150 150 124Q170 148 190 122Q212 146 232 120Q252 140 296 110L290 200L110 200Z', H[1]) + boucle) };
    },
    chignon: function (H) { // cheveux tirés, chignon haut
      const cap = meches([[138, 172], [128, 128], [144, 82], [202, 56, .2], [260, 82, .2], [274, 128], [263, 172], [254, 130, 0], [232, 106, -.1], [202, 96, -.1], [170, 106, -.1], [148, 130, -.1]], .12);
      const chi = meches([[172, 66], [160, 46], [173, 26], [204, 19], [235, 27], [246, 47], [232, 67], [202, 74]], .16);
      return { frange: '', dos: masse(chi, H, aplat('M150 44Q200 70 252 36L252 80L150 80Z', H[1]) + aplat('M180 32Q204 22 222 33L204 36Z', H[2]), plume(170, 40, 204, 58, 238, 38, 5) + plume(184, 28, 206, 42, 226, 28, 3)),
        face: masse(cap, H, aplat('M138 172L148 130L170 106L202 96L232 106L254 130L263 172L270 130L236 88L166 88L132 130Z', H[1]) + reflets(H[2], 202, 72, 50, 22, 7, 16),
          plume(196, 62, 164, 78, 150, 122, 4) + plume(200, 62, 188, 80, 184, 98, 4) + plume(208, 62, 226, 80, 232, 102, 4) + plume(212, 62, 246, 82, 256, 124, 4)) +
          plume(168, 104, 156, 124, 164, 142, 4) };
    },

    /* --- femmes --- */
    queue: function (H) { // queue-de-cheval haute
      const q = meches([[222, 70], [250, 28], [300, 26], [342, 64], [352, 122], [376, 170], [350, 168], [366, 226], [330, 204], [324, 256], [300, 208], [290, 160], [292, 112], [262, 84]], .16);
      const cap = meches([[140, 216], [130, 176], [122, 130], [140, 78], [202, 48, .2], [258, 76, .2], [280, 130], [272, 176], [262, 218], [260, 168, -.08], [250, 160], [246, 128, .06], [226, 160], [220, 120, .06], [196, 156], [192, 118, .06], [168, 158], [162, 126, .06], [148, 176], [146, 156]], .12);
      return { frange: cap, dos: masse(q, H, aplat(meches([[270, 80], [316, 100], [312, 170], [330, 260], [280, 220], [270, 120]], .05), H[1]) + plume(284, 40, 330, 60, 336, 150, 3.4, H[2]) + plume(276, 50, 314, 76, 318, 170, 2.6, H[2]) + plume(300, 44, 346, 80, 350, 160, 2.2, H[2]) + plume(290, 60, 306, 120, 334, 210, 1.6) + plume(300, 60, 330, 120, 348, 176, 1.6),
        plume(270, 56, 318, 70, 326, 150, 5) + plume(300, 120, 316, 160, 322, 214, 4) + plume(330, 110, 340, 150, 352, 200, 4)) +
        '<ellipse cx="244" cy="66" rx="15" ry="20" transform="rotate(38 244 66)" fill="#f40612" stroke="' + INK + '" stroke-width="5"/>',
        face: masse(cap, H, aplat('M146 160L164 112L170 160L192 104L198 158L222 106L228 160L246 112L264 200L140 200Z', H[1]) + reflets(H[2], 200, 74, 64, 34, 8, 24),
          plume(236, 62, 180, 62, 148, 118, 4) + plume(238, 64, 206, 74, 192, 118, 4) + plume(240, 66, 234, 90, 222, 116, 3) + plume(246, 68, 266, 96, 268, 150, 4)) };
    },
    carre: function (H) { // carré net, frange droite
      const dos = meches([[128, 90], [104, 150], [98, 222], [112, 262, .1], [136, 250], [200, 236, 0], [266, 250], [290, 262, .1], [304, 222], [298, 150], [274, 90]], .1);
      const d = meches([[122, 250, .1], [106, 206], [106, 126], [140, 66], [202, 44, .16], [264, 66, .16], [298, 126], [296, 206], [280, 250], [266, 200, -.12], [262, 158, 0], [250, 158, .1], [247, 138, 0], [240, 158, .1], [221, 156, .1], [218, 132, 0], [210, 157, .1], [192, 156, .1], [188, 134, 0], [181, 157, .1], [160, 158, .1], [156, 140, 0], [150, 160, .1], [141, 158, .1], [138, 200, -.05]], .1);
      return { frange: d, dos: aplat(dos, H[1]) + '<path d="' + dos + '" fill="none" stroke="' + INK + '" stroke-width="5"/>', face: masse(d, H,
        aplat('M138 128L262 128L268 170L136 170Z M100 170L132 160L136 260L100 260Z M304 170L272 160L268 260L304 260Z', H[1]) + reflets(H[2], 202, 84, 76, 34, 8),
        plume(202, 48, 176, 72, 170, 126, 4) + plume(206, 48, 232, 70, 236, 126, 4) + plume(134, 150, 124, 190, 128, 228, 4) + plume(272, 150, 282, 190, 276, 228, 4)) };
    },
    afro: function (H) {
      const g = mousse(202, 122, 118, 104, 140, 400, 18, 24) + 'Z';
      let b = '';
      [[118, 110], [138, 72], [172, 46], [212, 36], [252, 54], [284, 90], [296, 130], [112, 150], [150, 104], [190, 74], [232, 82], [266, 116], [282, 160], [128, 176]].forEach(function (p, i) {
        b += '<path d="M' + (p[0] - 12) + ' ' + (p[1] + 6) + 'A12 12 0 1 1 ' + (p[0] + 9) + ' ' + (p[1] + 8) + '" fill="none" stroke="' + (i % 2 ? H[1] : H[2]) + '" stroke-width="6" stroke-linecap="round"/>';
      });
      const front = 'M136 176A12 12 0 0 1 143 154A13 13 0 0 1 148 132A14 14 0 0 1 164 116A15 15 0 0 1 188 108A15 15 0 0 1 214 107A15 15 0 0 1 238 115A14 14 0 0 1 254 132A13 13 0 0 1 259 154A12 12 0 0 1 265 176';
      return { frange: '', dos: masse(g, H, aplat('M84 130Q120 190 160 150L250 150Q290 180 322 120L330 240L80 240Z', H[1]) + b),
        face: aplat(front + 'L272 160L284 120L252 74L202 62L150 74L120 120L130 160Z', H[0]) + aplat(front + 'L274 140A15 15 0 0 0 262 112A15 15 0 0 0 240 94A15 15 0 0 0 212 86A15 15 0 0 0 184 88A15 15 0 0 0 158 98A15 15 0 0 0 138 116A15 15 0 0 0 128 144Z', H[1]) + '<path d="' + front + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' };
    },
    tresses: function (H) { // tresses plaquées, longues tresses
      let dos = '', face = '';
      [[250, 96, 316, 130, 312, 330], [150, 96, 88, 130, 94, 330], [250, 100, 298, 150, 288, 350], [152, 100, 106, 150, 116, 350], [246, 104, 278, 180, 264, 330], [156, 104, 126, 180, 140, 330]].forEach(function (a) {
        dos += corde('M' + a[0] + ' ' + a[1] + 'Q' + a[2] + ' ' + a[3] + ' ' + a[4] + ' ' + a[5], 15, H);
      });
      const cap = 'M138 168C122 98 156 56 202 56C250 56 280 100 264 168L255 134L236 110L202 100L168 110L148 134Z';
      face = masse(cap, H, aplat('M138 168L148 134L168 110L202 100L236 110L255 134L264 168L272 120L236 86L166 86L132 120Z', H[1]) +
        ['M202 58V100', 'M196 58Q172 70 168 110', 'M208 58Q232 70 236 110', 'M190 60Q148 74 148 134', 'M214 60Q256 74 255 134'].map(function (q, i) {
          return '<path d="' + q + '" fill="none" stroke="' + H[2] + '" stroke-width="7" stroke-dasharray="4 5"/>';
        }).join(''),
        ['M184 58Q158 68 157 122', 'M220 58Q246 68 246 122', 'M198 58Q186 76 184 104', 'M206 58Q218 76 220 104'].map(function (q) {
          return '<path d="' + q + '" fill="none" stroke="' + INK + '" stroke-width="3.5"/>';
        }).join(''));
      face += corde('M150 118Q128 150 134 262', 13, H) + corde('M254 118Q276 150 270 262', 13, H) +
        '<path d="M129 236H139M265 236H275" stroke="#ffdc55" stroke-width="9"/>';
      return { frange: '', dos: dos, face: face };
    },
    longue: function (H) { // cheveux longs ondulés, raie de côté
      const dos = meches([[140, 80], [104, 130], [96, 200], [78, 262], [98, 258], [84, 326], [116, 306], [126, 344], [152, 300], [250, 300], [278, 346], [290, 306], [322, 324], [304, 260], [326, 262], [306, 200], [300, 130], [262, 80]], .14);
      const d = meches([[134, 262, .14], [112, 210, .1], [118, 176, -.1], [108, 126], [136, 70], [184, 44], [226, 42, .16], [272, 68, .2], [296, 124, .14], [286, 176, .1], [294, 214, -.1], [272, 264, .1], [274, 214, -.14], [260, 178, .1], [252, 150, -.05], [226, 116, .12], [184, 74, .1], [170, 116, .1], [148, 168, .1], [140, 190, -.05], [146, 226, .1]], .14);
      return { frange: d, dos: masse(dos, H, aplat('M120 150H280V360H120Z', H[1]), plume(108, 200, 98, 250, 108, 296, 5) + plume(296, 200, 306, 250, 294, 296, 5)),
        face: masse(d, H, aplat('M184 74L226 116L252 150L262 190L280 260L270 140L230 92Z M100 196L130 180L142 260L100 260Z', H[1]) + reflets(H[2], 208, 82, 78, 44, 8),
          plume(188, 52, 246, 70, 268, 150, 5) + plume(182, 56, 146, 82, 134, 150, 4) + plume(122, 180, 128, 210, 122, 238, 4) + plume(280, 184, 272, 210, 282, 240, 4)) };
    },
    courte: function (H) { // courte, grande mèche balayée
      const d = meches([[140, 204], [118, 206, -.1], [128, 174, .2], [102, 172, -.1], [116, 140, .2], [96, 124, -.1], [122, 102, .2], [114, 74, -.1], [146, 70, .2], [156, 38, -.06], [186, 48, .2], [222, 24, .2], [226, 46, -.1], [266, 44, .2], [260, 68, -.1], [298, 88, .2], [280, 104, -.1], [308, 138, .2], [282, 142, -.1], [296, 182, .2], [270, 172, -.1], [260, 208, .1],
        [256, 168, .04], [250, 184, .12], [236, 150, .06], [214, 172, .14], [196, 128, .1], [180, 106, .08], [166, 134, .12], [146, 160, .1], [146, 176, -.05]], .13);
      return { frange: d, dos: '', face: masse(d, H, aplat('M180 104L200 132L216 176L230 140L250 188L262 150L270 210L300 180L290 120L240 100Z M104 176L132 140L146 210L104 210Z', H[1]) + reflets(H[2], 204, 68, 84, 44, 8),
        plume(180, 60, 168, 82, 178, 108, 4) + plume(192, 58, 222, 84, 236, 142, 5) + plume(214, 54, 250, 84, 256, 150, 4) + plume(150, 80, 138, 104, 142, 132, 3)) };
    },
    macarons: function (H) { // deux chignons hauts
      const bun = function (x, s) {
        const d = meches([[x - 38, 66], [x - 30, 34], [x, 21], [x + 32, 34], [x + 38, 64], [x + 18, 92], [x - 18, 92]], .16);
        return masse(d, H, aplat('M' + (x - 44) + ' 62Q' + x + ' 92 ' + (x + 44) + ' 54V100H' + (x - 44) + 'Z', H[1]) + aplat('M' + (x - 20) + ' 32Q' + x + ' 18 ' + (x + 18) + ' 30L' + x + ' 36Z', H[2]),
          plume(x - 28, 60, x - 6, 26, x + 22, 40, 5) + plume(x + 24, 66, x, 80, x - 12, 52, 4) + plume(x - 22, 80, x - 30 * s, 100, x + 22, 82, 3));
      };
      const d = meches([[136, 238, .1], [130, 190], [120, 130], [144, 78], [202, 58, .2], [258, 78, .2], [282, 130], [272, 190], [266, 238], [258, 186, -.1], [254, 144, 0], [238, 164, .1], [226, 124, .06], [203, 92, .1], [178, 124, .1], [164, 164, .1], [150, 144, .05], [146, 186, 0]], .12);
      return { frange: d, dos: bun(130, 1) + bun(272, -1), face: masse(d, H, aplat('M203 92L178 124L164 166L148 146L176 104Z M203 92L226 124L240 166L256 146L232 104Z M120 180L140 170L140 240L120 240Z M284 180L262 170L264 240L284 240Z', H[1]) + reflets(H[2], 202, 78, 62, 32, 8, 20),
        plume(202, 60, 206, 76, 203, 92, 4) + plume(160, 74, 144, 104, 148, 140, 4) + plume(244, 74, 262, 104, 256, 140, 4)) };
    }
  };
  const PAR_GENRE = {
    f: ['queue', 'carre', 'afro', 'tresses', 'longue', 'courte', 'macarons', 'boucles'],
    m: ['pics', 'epis', 'rideau', 'degrade', 'rase', 'dreads', 'boucles', 'chignon']
  };

  /* ---------- visage ---------- */
  const T = 5; // le visage est légèrement tourné vers la droite
  const VISAGE = {
    m: 'M136 140C134 166 137 186 141 202L148 221L176 248Q188 257 203 258Q217 257 228 248L253 221L260 202C264 186 266 166 264 140C264 98 235 76 200 76C165 76 136 98 136 140Z',
    mcarre: 'M134 140C132 166 134 188 138 206L145 228L174 251Q188 258 203 258Q218 258 230 251L257 228L264 206C267 188 268 166 266 140C266 98 236 76 200 76C164 76 134 98 134 140Z',
    mfin: 'M139 140C137 166 140 186 145 202L154 220L182 251Q192 261 203 262Q213 261 223 251L247 220L255 202C260 186 262 166 261 140C261 98 233 76 200 76C167 76 139 98 139 140Z',
    f: 'M140 142C137 170 140 190 149 207L158 219C170 233 182 244 194 252Q203 257 212 251C226 242 237 231 246 218L253 206C261 190 263 170 260 142C259 100 234 78 200 78C166 78 141 100 140 142Z',
    fcarre: 'M138 142C135 170 138 192 146 210L156 225C168 238 181 247 193 253Q203 257 213 252C227 245 239 236 249 223L256 208C263 192 265 170 262 142C261 100 234 78 200 78C166 78 139 100 138 142Z'
  };

  function oeil(c, s, P, humeur) {
    const R = REGARDS[c.regard] || REGARDS.franc, fem = c.genre === 'f', Y = YEUX[c.yeux] || YEUX.brun;
    const cx = 200 + T + s * (s > 0 ? 28.5 : 31), cy = 175, e = s > 0 ? .88 : 1.03;
    const X = function (u) { return f(cx + s * u * e); }, V = function (v) { return f(cy + v); };
    const pt = function (u, v) { return X(u) + ' ' + V(v); };
    let out = '';
    const cil = fem ? 1 : 0;

    /* sourcil : lame épaisse côté nez */
    let bi = -14 + R.s * .7, bo = -23 - R.s * .5, ep = fem ? 5.4 : 10.5; if (!fem) { bi += 3.5; bo += 1; } else { bi += 1.5; }
    if (humeur === 'joie') { bi = -23; bo = -23; }
    if (humeur === 'triste') { bi = -26; bo = -14; }
    const arc = humeur === 'triste' ? 0 : 6;
    const sour = '<path fill="' + (c.teinte === 'platine' || c.teinte === 'blond' ? TEINTES[c.teinte][1] : INK) + '"' + (c.teinte === 'platine' || c.teinte === 'blond' ? ' stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"' : '') +
      ' d="M' + pt(-19, bi - ep / 2) + 'L' + pt(-17, bi + ep / 2) + 'Q' + pt(6, (bi + bo) / 2 - arc + ep / 2) + ' ' + pt(24, bo + 5) + 'Q' + pt(8, (bi + bo) / 2 - arc - ep * .9) + ' ' + pt(-19, bi - ep / 2) + 'Z"/>';

    if (humeur === 'joie') { // yeux rieurs
      out += '<path fill="' + INK + '" d="M' + pt(-17, 6) + 'Q' + pt(-2, -17) + ' ' + pt(18, 3) + 'L' + pt(22, 3) + 'Q' + pt(0, -28) + ' ' + pt(-17, 6) + 'Z"/>';
      if (cil) out += plume(+X(13), +V(-3), +X(20), +V(-7), +X(25), +V(-8), 4) + plume(+X(17), +V(1), +X(23), +V(-1), +X(28), +V(-1), 4);
      out += plume(+X(-9), +V(12), +X(2), +V(8), +X(12), +V(11), 2, P[1]);
      return out + sour;
    }
    const haut = (fem ? -11.5 : -8) - R.h * .7 + (humeur === 'triste' ? 4 : 0), bas = (fem ? 9.5 : 6.6) + R.b;
    const ci = 5 - (humeur === 'triste' ? 4 : 0), co = (fem ? -5 : -5) - R.p + (humeur === 'triste' ? 6 : 0);
    const blanc = 'M' + pt(-15, ci) + 'Q' + pt(-9, haut) + ' ' + pt(4, haut) + 'Q' + pt(15, haut + 1) + ' ' + pt(19, co) + 'Q' + pt(16, bas) + ' ' + pt(3, bas) + 'Q' + pt(-9, bas) + ' ' + pt(-15, ci) + 'Z';
    const id = 'av' + (++serie), ix = cx + 1.5, iy = cy - 1 + (humeur === 'triste' ? 5 : 0), rx = fem ? 8.6 : 6.9, ry = fem ? 11 : 8.8;
    out += '<clipPath id="' + id + '"><path d="' + blanc + '"/></clipPath><path d="' + blanc + '" fill="#fff"/><g clip-path="url(#' + id + ')">' +
      '<ellipse cx="' + f(ix) + '" cy="' + f(iy) + '" rx="' + rx + '" ry="' + ry + '" fill="' + Y[0] + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M' + f(ix - rx) + ' ' + f(iy - 1) + 'Q' + f(ix) + ' ' + f(iy + 4) + ' ' + f(ix + rx) + ' ' + f(iy - 1) + 'V' + f(iy - ry - 4) + 'H' + f(ix - rx) + 'Z" fill="' + Y[1] + '"/>' +
      '<ellipse cx="' + f(ix) + '" cy="' + f(iy - .5) + '" rx="' + f(rx * .42) + '" ry="' + f(ry * .46) + '" fill="' + INK + '"/>' +
      '<path d="M' + pt(-18, ci - 4) + 'Q' + pt(-4, haut + 5) + ' ' + pt(20, co + 1) + 'L' + pt(20, -30) + 'L' + pt(-18, -30) + 'Z" fill="' + INK + '" opacity=".28"/>' +
      '<ellipse cx="' + f(ix - 2.8) + '" cy="' + f(iy - 3.4) + '" rx="2.5" ry="2.9" fill="#fff"/><circle cx="' + f(ix + 3.8) + '" cy="' + f(iy + 5) + '" r="1.3" fill="#fff"/></g>';
    /* paupière haute : trait large qui file vers la tempe */
    out += '<path fill="' + INK + '" d="M' + pt(-18, ci + 3) + 'Q' + pt(-10, haut - 1) + ' ' + pt(4, haut) + 'Q' + pt(14, haut + 1) + ' ' + pt(19, co + 3) + 'L' + pt(24, co - 1) + 'Q' + pt(17, haut - 5) + ' ' + pt(4, haut - 5.5) + 'Q' + pt(-11, haut - 5) + ' ' + pt(-18, ci + 3) + 'Z"/>';
    if (cil) out += '<path fill="' + INK + '" d="M' + pt(12, haut) + 'L' + pt(23, haut - 5) + 'L' + pt(18, haut + 4) + 'L' + pt(29, haut + 3) + 'L' + pt(20, co + 4) + 'Z"/>';
    out += plume(+X(18), +V(co + 6), +X(13), +V(bas + 2), +X(1), +V(bas + .5), 3.4);
    if (humeur !== 'triste') out += plume(+X(-9), +V(haut - 6), +X(4), +V(haut - 11), +X(17), +V(haut - 6), 1.8, P[1]);
    if (humeur === 'triste') out += plume(+X(-8), +V(bas + 6), +X(3), +V(bas + 9), +X(13), +V(bas + 5), 2.4, P[1]);
    return out + sour;
  }

  function bouche(c, P, humeur) {
    const x = 200 + T, fem = c.genre === 'f';
    if (humeur === 'joie') {
      const id = 'av' + (++serie), d = 'M' + (x - 23) + ' 217Q' + x + ' 224 ' + (x + 21) + ' 216Q' + (x + 18) + ' 241 ' + (x - 1) + ' 242Q' + (x - 20) + ' 241 ' + (x - 23) + ' 217Z';
      return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath><path d="' + d + '" fill="#6b0b14"/><g clip-path="url(#' + id + ')"><path d="M' + (x - 30) + ' 210H' + (x + 30) + 'V225Q' + x + ' 231 ' + (x - 30) + ' 225Z" fill="#fff"/><ellipse cx="' + (x + 1) + '" cy="243" rx="12" ry="8" fill="#f0575c"/></g>' +
        '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linejoin="round"/>' + plume(x - 27, 213, x - 25, 218, x - 20, 219, 3) + plume(x + 25, 212, x + 23, 217, x + 18, 218, 3);
    }
    if (humeur === 'triste') {
      return plume(x - 15, 232, x - 2, 221, x + 15, 231, 4.6) + plume(x - 6, 239, x, 236, x + 7, 239, 3, P[1]);
    }
    const mal = c.regard === 'malicieux' ? 4 : 0;
    let s = fem ? plume(x - 14, 226, x + 1, 230, x + 16, 224 - mal, 3.8) : plume(x - 17, 229, x + 1, 226 + mal, x + 19, 227 - mal, 4.6) + plume(x + 17, 224 - mal, x + 21, 227 - mal, x + 20, 231 - mal, 2.4);
    if (fem) s = '<path fill="' + (c.peau === 'ebene' || c.peau === 'brune' ? '#b2473f' : '#e0705f') + '" d="M' + (x - 11) + ' 227Q' + x + ' 225 ' + (x + 13) + ' 225Q' + (x + 2) + ' 236 ' + (x - 11) + ' 226Z"/>' + s;
    else s += aplat('M' + (x - 9) + ' 237Q' + (x + 1) + ' 234 ' + (x + 11) + ' 236Q' + (x + 1) + ' 243 ' + (x - 9) + ' 237Z', P[1]);
    return s;
  }

  /* ---------- accessoires ---------- */
  function barbe(H, P) {
    const d = 'M137 176L148 221L176 248Q188 257 203 258Q217 257 228 248L253 221L263 176L256 196Q246 208 232 210Q218 205 205 209Q190 205 178 211Q160 209 146 197Z';
    return aplat(d, H[1]) + '<path d="M184 226Q204 218 226 224Q206 240 184 226Z" fill="' + P[1] + '"/>' + aplat('M160 214L170 224L164 222Z M176 236L186 243L178 241Z M238 220L232 232L230 226Z', H[2]);
  }
  function bouc(H) {
    return aplat('M190 243Q205 236 219 242L212 258Q204 266 196 258Z M182 217Q205 209 228 215L222 219Q205 215 188 221Z', H[1]);
  }
  function bandeau(coul) {
    const d = 'M127 128Q200 92 275 126L273 146Q200 112 131 149Z';
    return '<path d="' + d + '" fill="' + coul[0] + '"/><path d="M127 128L131 149Q146 140 160 134L154 116Q140 120 127 128Z" fill="' + coul[1] + '"/><path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>';
  }
  function lunettes() {
    const g = 'M145 161L194 165L190 191Q172 203 152 190Z', r = 'M216 165L263 160L258 188Q238 202 221 191Z';
    return '<path d="' + g + r + '" fill="#cfe6ff" opacity=".3"/><path d="M153 165L164 166L156 184Z M225 167L234 166L226 184Z" fill="#fff" opacity=".85"/>' +
      '<path d="' + g + r + 'M194 170Q205 164 216 170M145 163L136 168" fill="none" stroke="' + INK + '" stroke-width="5.5" stroke-linejoin="round"/>';
  }

  /* ---------- maillot ---------- */
  function buste(c, P, team) {
    const fem = c.genre === 'f';
    const M = team ? ['#1a50d2', '#0b2776', '#ffffff', '#ffffff'] : ['#f6f4f1', '#b3b7c6', INK, INK]; // tissu, ombre, liseré, numéro
    const n = fem ? 21 : 35, ep = fem ? 22 : 0;
    const X = function (x) { return x < 200 ? x + ep : x - ep; };
    const cou = 'M' + (200 - n) + ' 214L' + (200 - n - 1) + ' 268Q' + (190 - n) + ' 290 ' + (178 - n) + ' 298L200 340L' + (222 + n) + ' 298Q' + (210 + n) + ' 290 ' + (201 + n) + ' 268L' + (200 + n) + ' 214Z';
    const col = 176 - n * .55, cor = 224 + n * .55;
    const corps = 'M' + X(34) + ' 404C' + X(36) + ' 356 ' + X(50) + ' 334 ' + X(88) + ' 320L' + f(col) + ' 285L202 330L' + f(cor) + ' 285L' + X(312) + ' 320C' + X(350) + ' 334 ' + X(364) + ' 356 ' + X(366) + ' 404Z';
    const id = 'av' + (++serie);
    return aplat(cou, P[0]) + aplat('M' + (200 - n) + ' 214H' + (200 + n) + 'L' + (201 + n) + ' 274L214 296L' + (192 - n * .3) + ' 284L' + (196 - n * .8) + ' 308L' + (182 - n) + ' 298L' + (199 - n) + ' 264Z', P[1]) +
      '<path d="' + cou + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
      (fem ? hachures(182, 268, 3, 4, 18, 8, 5, 1.4) : plume(172, 262, 180, 286, 197, 312, 4) + plume(232, 262, 226, 288, 209, 312, 4) + hachures(168, 262, 3, 5, 24, 10, 7, 1.8)) +
      plume(196, 318, 192, 304, 180, 294, 3.6) + plume(208, 318, 212, 304, 224, 294, 3.6) +
      '<clipPath id="' + id + '"><path d="' + corps + '"/></clipPath><path d="' + corps + '" fill="' + M[0] + '"/><g clip-path="url(#' + id + ')">' +
      aplat('M20 404V320L' + X(98) + ' 318L' + X(84) + ' 352L' + X(112) + ' 340L' + X(98) + ' 404Z', M[1]) +
      aplat('M' + f(col) + ' 285L202 330L190 344L' + f(col - 14) + ' 306L' + X(122) + ' 312Z', M[1]) +
      aplat('M' + X(318) + ' 404L' + X(306) + ' 366L' + X(326) + ' 344L' + X(330) + ' 404Z M' + X(290) + ' 330L' + X(262) + ' 344L' + X(296) + ' 340Z', M[1]) +
      '<path d="M' + f(col - 8) + ' 282L202 338L' + f(cor + 8) + ' 282" fill="none" stroke="' + M[2] + '" stroke-width="' + (team ? 13 : 14) + '"/>' +
      (team ? '<path d="M' + f(col - 16) + ' 290L202 349L' + f(cor + 16) + ' 290" fill="none" stroke="' + INK + '" stroke-width="3"/>' : '') +
      '<path d="M' + X(92) + ' 316Q' + X(74) + ' 352 ' + X(82) + ' 410M' + X(308) + ' 316Q' + X(326) + ' 352 ' + X(318) + ' 410" fill="none" stroke="' + INK + '" stroke-width="' + (team ? 13 : 8) + '"/>' +
      (team ? '<path d="M' + X(92) + ' 316Q' + X(74) + ' 352 ' + X(82) + ' 410M' + X(308) + ' 316Q' + X(326) + ' 352 ' + X(318) + ' 410" fill="none" stroke="#fff" stroke-width="7"/>' : '') +
      plume(X(112), 334, X(128), 356, X(120), 384, 4) + plume(X(286), 334, X(274), 354, X(284), 380, 4) + plume(X(150), 318, X(162), 330, X(166), 348, 3) + plume(X(250), 318, X(240), 330, X(236), 346, 3) + plume(X(60), 356, X(66), 374, X(60), 396, 4) + plume(X(344), 356, X(338), 374, X(344), 396, 4) +
      hachures(X(97), 350, 1, 9, 20, -6, 5, 1.7, team ? '#061742' : INK) + hachures(X(292), 352, 3, 8, 22, -9, 6, 1.5, team ? '#061742' : INK) +
      plume(X(130), 316, X(150), 340, X(146), 372, 3) + plume(X(270), 318, X(256), 342, X(262), 372, 3) + plume(X(118), 392, X(140), 380, X(160), 384, 3) +
      '<text x="203" y="396" text-anchor="middle" font-family="\'Barlow Condensed\',\'Arial Narrow\',Impact,sans-serif" font-weight="800" font-style="italic" font-size="62" fill="' + M[3] + '">' + (parseInt(c.num, 10) || 10) + '</text></g>' +
      '<path d="' + corps + '" fill="none" stroke="' + INK + '" stroke-width="5.5" stroke-linejoin="round"/>';
  }

  /* ---------- assemblage ---------- */
  function svg(cfg, opt) {
    opt = opt || {};
    const c = Object.assign({ genre: 'm', peau: 'peche', coupe: 'pics', teinte: 'noir', regard: 'franc', yeux: 'brun', acc: [], num: 10 }, cfg || {});
    const P = PEAUX[c.peau] || PEAUX.peche, H = TEINTES[c.teinte] || TEINTES.noir, humeur = opt.mood || 'normal', team = opt.team ? 1 : 0;
    const acc = c.acc || [], a = function (n) { return acc.indexOf(n) >= 0; };
    const coupe = (COUPES[c.coupe] || COUPES.pics)(H, P);
    const incl = humeur === 'triste' ? 7 : humeur === 'joie' ? -6 : (c.genre === 'f' ? -4 : -3);
    const fem = c.genre === 'f', idv = 'av' + (++serie), v = VISAGE[c.genre + (c.trait || '')] || VISAGE[c.genre] || VISAGE.m;
    const tour = '<g transform="translate(200 ' + (humeur === 'triste' ? 281 : 276) + ') rotate(' + incl + ') scale(1.07) translate(-200 -258)">';

    const oreille = function (s) {
      const X = function (u) { return 200 + s * u; };
      const d = 'M' + X(61) + ' 166Q' + X(79) + ' 156 ' + X(78) + ' 178Q' + X(76) + ' 200 ' + X(58) + ' 206Z';
      return aplat(d, s < 0 ? P[1] : P[0]) + '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' + plume(X(66), 172, X(74), 172, X(68), 190, 3) +
        (a('boucles') ? '<circle cx="' + X(66) + '" cy="209" r="6" fill="#ffdc55" stroke="' + INK + '" stroke-width="3.5"/>' : '');
    };

    let tete = oreille(-1) + oreille(1) + '<clipPath id="' + idv + '"><path d="' + v + '"/></clipPath>' + aplat(v, P[0]) + '<g clip-path="url(#' + idv + ')">';
    /* ombre franche côté gauche + menton, puis ombre portée de la frange */
    tete += aplat('M130 120H153Q145 158 152 184L166 206L158 210Q168 232 194 246L188 266H130Z', P[1]) +
      aplat('M270 130H259Q262 172 252 198L247 214L224 240L214 262H222L272 222Z', P[2]);
    if (!fem) tete += aplat('M252 196L236 214L232 232L246 218Z', P[1]) + hachures(151, 186, 3.4, 5.2, 15, 9, 7, 1.7) + hachures(238, 214, -1.6, 5, 11, -7, 4, 1.4);
    else tete += hachures(150, 192, 3.2, 5, 9, 6, 4, 1.3);
    if (coupe.frange) tete += '<path d="' + coupe.frange + '" fill="' + P[1] + '" transform="translate(-2 9)"/>';
    else tete += aplat('M130 110Q200 84 272 110V132Q236 112 202 110Q166 112 148 142L130 160Z', P[1]);
    if (a('bandeau')) tete += aplat('M130 140Q200 112 272 138V148Q200 122 140 158Z', P[1]);
    tete += '</g>';
    if (a('barbe')) tete += barbe(H, P); if (a('bouc')) tete += bouc(H);
    /* pommettes et nez */
    tete += aplat('M236 196L250 190L246 203Z', P[2]) + aplat('M' + (203 + T) + ' 184L' + (207 + T) + ' 200L' + (202 + T) + ' 199Z', P[2]);
    tete += '<path fill="' + P[1] + '" d="M' + (190 + T) + ' 207L' + (203 + T) + ' 211L' + (212 + T) + ' 205L' + (204 + T) + ' 215Z"/>' + plume(196 + T, 207.5, 202 + T, 211, 208 + T, 206, 2.8) +
      aplat('M' + (193 + T) + ' 166L' + (197 + T) + ' 190L' + (189 + T) + ' 206L' + (199 + T) + ' 208L' + (201 + T) + ' 190Z', P[1]) + (fem ? '' : plume(203 + T, 170, 206 + T, 188, 211 + T, 201, 2.4) + plume(192 + T, 156, 194 + T, 162, 193 + T, 168, 2));
    if (humeur === 'joie') {
      const r = c.peau === 'ebene' || c.peau === 'brune' ? '#b4442f' : '#ff6f61';
      tete += [[158, 0], [166, 1], [174, 2], [234, 0], [242, 1], [250, 2]].map(function (p) { return plume(p[0] + 3, 200, p[0] + 1, 204, p[0] - 2, 208, 2.6, r); }).join('');
    }
    if (a('rousseur')) tete += '<g fill="' + P[1] + '">' + [[160, 203], [168, 199], [172, 207], [181, 202], [226, 202], [234, 207], [240, 199], [247, 204]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.3"/>'; }).join('') + '</g>';
    tete += oeil(c, -1, P, humeur) + oeil(c, 1, P, humeur) + bouche(c, P, humeur);
    if (a('pansement')) tete += '<g transform="rotate(-14 236 210)"><rect x="222" y="203" width="29" height="12" rx="5" fill="#fff" stroke="' + INK + '" stroke-width="3.4"/><path d="M232 204V214M241 204V214" stroke="' + INK + '" stroke-width="2"/></g>';
    if (a('noir')) tete += aplat('M150 203L182 206L180 212L152 209Z M228 206L258 202L257 208L229 212Z', INK); // traits anti-reflet
    if (a('lunettes')) tete += lunettes();
    if (humeur === 'triste') tete += '<path d="M250 176Q262 194 254 201Q245 206 241 197Q241 190 250 176Z" fill="#bfe3ff" stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round"/><path d="M247 194Q247 199 251 199" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
    tete += '<path d="' + v + '" fill="none" stroke="' + INK + '" stroke-width="5.5" stroke-linejoin="round"/>' + coupe.face;
    if (a('bandeau')) tete += bandeau(c.teinte === 'rouge' || c.teinte === 'roux' ? ['#ffffff', '#c4ccdb'] : ['#f40612', '#9c0510']);

    return '<svg class="avatar" xmlns="http://www.w3.org/2000/svg" viewBox="' + (opt.cadre === 'visage' ? '58 22 284 284' : '5 9 390 390') + '" width="100%" height="100%" aria-hidden="true" focusable="false">' +
      tour + (coupe.dos || '') + '</g>' + buste(c, P, team) + tour + tete + '</g></svg>';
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
