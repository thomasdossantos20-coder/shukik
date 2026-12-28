/* =====================================================================
   SHUKIK : avatars, bustes façon manga de foot dessinés en SVG.
   S.Avatar.presets('f'|'m') -> cfg[]      S.Avatar.random('f'|'m') -> cfg
   S.Avatar.svg(cfg, {team:0|1, mood:'normal'|'joie'|'triste', cadre:'visage'?}) -> chaîne SVG
   cadre:'visage' resserre sur la tête, pour les petites tailles (moins de 60 px)
   cfg = { genre, peau, coupe, teinte, regard, yeux, acc:[...], num }
   Repère : 400 x 400, axe du visage x = 200, yeux y = 174, menton y = 252.
   ===================================================================== */
(function (S) {
  'use strict';

  const INK = '#0d0e12';
  const PEAUX = { // base, ombre, lumière
    claire:  ['#ffdcc2', '#e7a587', '#fff1e4'],
    peche:   ['#f9c8a0', '#d8906a', '#ffe3c8'],
    doree:   ['#e7ab77', '#ba7446', '#f8cb9d'],
    caramel: ['#c98a56', '#93552d', '#e3ad7c'],
    brune:   ['#99603c', '#653819', '#bd8259'],
    ebene:   ['#70432c', '#432413', '#97644a']
  };
  const TEINTES = { // base, ombre, reflet
    noir:    ['#252733', '#12131a', '#6d7fb8'],
    brun:    ['#4b2c1e', '#28140c', '#a8653c'],
    chatain: ['#8a5227', '#54290f', '#d99450'],
    blond:   ['#f3c64f', '#b87c1c', '#fff0ae'],
    roux:    ['#d8561f', '#8b2b0a', '#ffa25a'],
    platine: ['#e9ecf4', '#a3acc4', '#ffffff'],
    rouge:   ['#c4121f', '#6f0510', '#ff6a63'],
    nuit:    ['#1f3f9c', '#0f1f58', '#6fa2ff']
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
  // reflets : couronne de pointes le long du crâne
  function reflets(c, cx, y, rx, creux, n, h) {
    const L = [1, .5, .8, .35, 1.1, .55, .9, .45, .7], haut = [], bas = [], m = n * 2;
    for (let i = 0; i <= m; i++) {
      const u = i / m * 2 - 1, x = cx + u * rx, yy = y + u * u * creux, fin = i === 0 || i === m;
      haut.push(f(x + (i % 2 ? 2 : 0)) + ' ' + f(yy - (i % 2 ? h * .42 * L[(i + 3) % 9] : 0)));
      bas.push(f(x + u * (i % 2 ? h * .35 : 0)) + ' ' + f(yy + (fin ? 0 : i % 2 ? h * L[i % 9] : h * .16)));
    }
    // deux coupures dans la bande, pour la lumière
    const seg = function (a, b) { return 'M' + haut.slice(a, b + 1).join('L') + 'L' + bas.slice(a, b + 1).reverse().join('L') + 'Z'; };
    const k = Math.round(m * .56);
    return '<path fill="' + c + '" d="' + seg(0, k) + seg(Math.min(k + 2, m - 2), m) + '"/>';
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
      const d = meches([[139, 200], [130, 160], [98, 168], [119, 136], [82, 122], [118, 104], [94, 66], [136, 78], [130, 30], [166, 58], [186, 12], [204, 50], [242, 18], [240, 56], [290, 40], [268, 78], [318, 86], [280, 108], [316, 134], [280, 136], [298, 170], [270, 160], [261, 202],
        [256, 152, .06], [243, 158], [238, 126, .06], [217, 166], [212, 118, .06], [184, 168], [184, 122, .06], [157, 156], [158, 128, .06], [143, 162], [143, 146]], .1);
      return { frange: d, dos: '', face: masse(d, H,
        aplat(meches([[90, 170], [120, 100], [150, 122], [140, 150], [150, 210], [90, 210]], .05), H[1]) +
        aplat(meches([[262, 210], [262, 140], [246, 118], [300, 92], [330, 170]], .05), H[1]) +
        aplat('M150 134L184 100L176 140L212 98L210 142L246 104L240 150L262 128L262 190L140 190Z', H[1]) +
        reflets(H[2], 202, 78, 62, 26, 8, 24),
        plume(170, 62, 164, 84, 170, 104, 4) + plume(206, 56, 208, 80, 200, 104, 4) + plume(240, 62, 246, 80, 238, 104, 4) + plume(134, 84, 134, 98, 144, 112, 3) + plume(268, 84, 270, 100, 260, 114, 3)) };
    },
    epis: function (H) { // blond ébouriffé, comme le 8 des cartes
      const d = meches([[140, 190], [128, 168], [108, 182], [114, 156], [92, 158], [106, 134], [84, 126], [106, 112], [90, 88], [116, 90], [108, 58], [136, 68], [138, 36], [162, 54], [174, 24], [192, 46], [214, 20], [222, 46], [252, 28], [250, 56], [284, 52], [270, 76], [304, 86], [282, 102], [312, 120], [284, 128], [304, 154], [276, 150], [286, 182], [266, 166], [260, 194],
        [254, 154], [240, 172], [234, 136, .06], [228, 152], [220, 128, .06], [196, 160], [190, 124, .06], [172, 150], [166, 126, .06], [148, 166], [146, 144]], .15);
      return { frange: d, dos: '', face: masse(d, H,
        aplat(meches([[80, 180], [116, 116], [146, 140], [146, 210], [80, 210]], .08), H[1]) +
        aplat(meches([[258, 210], [262, 146], [250, 120], [320, 100], [320, 200]], .05), H[1]) +
        aplat('M146 150L168 108L170 146L192 104L198 150L222 106L228 148L246 112L262 160L140 180Z', H[1]) + reflets(H[2], 200, 70, 70, 30, 9, 24),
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
      return { frange: cap, dos: masse(q, H, aplat(meches([[270, 80], [316, 100], [312, 170], [330, 260], [280, 220], [270, 120]], .05), H[1]) + aplat('M286 42Q322 54 332 96L338 150L322 104Q312 66 286 42Z', H[2]),
        plume(270, 56, 318, 70, 326, 150, 5) + plume(300, 120, 316, 160, 322, 214, 4) + plume(330, 110, 340, 150, 352, 200, 4)) +
        '<ellipse cx="244" cy="66" rx="15" ry="20" transform="rotate(38 244 66)" fill="#f40612" stroke="' + INK + '" stroke-width="5"/>',
        face: masse(cap, H, aplat('M146 160L164 112L170 160L192 104L198 158L222 106L228 160L246 112L264 200L140 200Z', H[1]) + reflets(H[2], 200, 74, 64, 34, 8, 24),
          plume(236, 62, 180, 62, 148, 118, 4) + plume(238, 64, 206, 74, 192, 118, 4) + plume(240, 66, 234, 90, 222, 116, 3) + plume(246, 68, 266, 96, 268, 150, 4)) };
    },
    carre: function (H) { // carré net, frange droite
      const dos = meches([[128, 90], [104, 150], [98, 222], [112, 262, .1], [136, 250], [200, 236, 0], [266, 250], [290, 262, .1], [304, 222], [298, 150], [274, 90]], .1);
      const d = meches([[122, 250, .1], [106, 206], [106, 126], [140, 66], [202, 44, .16], [264, 66, .16], [298, 126], [296, 206], [280, 250], [266, 200, -.12], [262, 158, 0], [250, 158, .1], [247, 138, 0], [240, 158, .1], [221, 156, .1], [218, 132, 0], [210, 157, .1], [192, 156, .1], [188, 134, 0], [181, 157, .1], [160, 158, .1], [156, 140, 0], [150, 160, .1], [141, 158, .1], [138, 200, -.05]], .1);
      return { frange: d, dos: aplat(dos, H[1]) + '<path d="' + dos + '" fill="none" stroke="' + INK + '" stroke-width="5"/>', face: masse(d, H,
        aplat('M138 128L262 128L268 170L136 170Z M100 170L132 160L136 260L100 260Z M304 170L272 160L268 260L304 260Z', H[1]) + aplat('M124 122Q144 92 172 84L164 104Q146 108 132 134Z M184 80Q214 76 240 88L250 106Q222 92 188 98Z M258 96Q276 112 282 138L270 120Z', H[2]),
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
        face: masse(d, H, aplat('M184 74L226 116L252 150L262 190L280 260L270 140L230 92Z M100 196L130 180L142 260L100 260Z', H[1]) + aplat('M128 116Q146 82 172 72L162 98Q146 108 136 134Z M198 66Q248 72 270 110L262 118Q236 86 206 80Z M276 130Q286 158 278 182L272 150Z', H[2]),
          plume(188, 52, 246, 70, 268, 150, 5) + plume(182, 56, 146, 82, 134, 150, 4) + plume(122, 180, 128, 210, 122, 238, 4) + plume(280, 184, 272, 210, 282, 240, 4)) };
    },
    courte: function (H) { // courte, grande mèche balayée
      const d = meches([[140, 204], [128, 176], [112, 178], [120, 150], [104, 140], [122, 116], [118, 82], [146, 74], [160, 40], [190, 52], [216, 26, .16], [230, 50], [264, 42], [264, 72], [294, 80], [280, 106], [302, 130], [280, 144], [290, 172], [268, 172], [260, 208], [256, 168, .04], [250, 184, .12], [236, 150, .06], [214, 172, .14], [196, 128, .1], [180, 106, .08], [166, 134, .12], [146, 160, .1], [146, 176, -.05]], .13);
      return { frange: d, dos: '', face: masse(d, H, aplat('M180 104L200 132L216 176L230 140L250 188L262 150L270 210L300 180L290 120L240 100Z M104 176L132 140L146 210L104 210Z', H[1]) + reflets(H[2], 204, 74, 66, 32, 8, 24),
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
    m: 'M137 140C135 172 138 196 145 215L174 243Q187 254 203 255Q219 254 230 243L255 214C262 196 265 172 263 140C263 98 234 76 200 76C166 76 137 98 137 140Z',
    f: 'M139 142C136 172 139 194 149 210C160 226 178 241 193 251Q203 257 213 250C228 239 243 225 252 209C262 193 264 171 261 142C260 100 234 78 200 78C166 78 140 100 139 142Z'
  };

  function oeil(c, s, P, humeur) {
    const R = REGARDS[c.regard] || REGARDS.franc, fem = c.genre === 'f', Y = YEUX[c.yeux] || YEUX.brun;
    const cx = 200 + T + s * (s > 0 ? 28.5 : 31), cy = 175, e = s > 0 ? .88 : 1.03;
    const X = function (u) { return f(cx + s * u * e); }, V = function (v) { return f(cy + v); };
    const pt = function (u, v) { return X(u) + ' ' + V(v); };
    let out = '';
    const cil = fem ? 1 : 0;

    /* sourcil : lame épaisse côté nez */
    let bi = -14 + R.s * .7, bo = -23 - R.s * .5, ep = fem ? 4.6 : 8;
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
    const haut = (fem ? -14 : -11) - R.h + (humeur === 'triste' ? 4 : 0), bas = (fem ? 12 : 9.5) + R.b;
    const ci = 5 - (humeur === 'triste' ? 4 : 0), co = (fem ? -4 : -4) - R.p + (humeur === 'triste' ? 6 : 0);
    const blanc = 'M' + pt(-15, ci) + 'Q' + pt(-9, haut) + ' ' + pt(4, haut) + 'Q' + pt(15, haut + 1) + ' ' + pt(19, co) + 'Q' + pt(16, bas) + ' ' + pt(3, bas) + 'Q' + pt(-9, bas) + ' ' + pt(-15, ci) + 'Z';
    const id = 'av' + (++serie), ix = cx + 1.5, iy = cy - 1 + (humeur === 'triste' ? 5 : 0), rx = fem ? 10 : 8.8, ry = fem ? 13.5 : 11.5;
    out += '<clipPath id="' + id + '"><path d="' + blanc + '"/></clipPath><path d="' + blanc + '" fill="#fff"/><g clip-path="url(#' + id + ')">' +
      '<ellipse cx="' + f(ix) + '" cy="' + f(iy) + '" rx="' + rx + '" ry="' + ry + '" fill="' + Y[0] + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M' + f(ix - rx) + ' ' + f(iy - 1) + 'Q' + f(ix) + ' ' + f(iy + 4) + ' ' + f(ix + rx) + ' ' + f(iy - 1) + 'V' + f(iy - ry - 4) + 'H' + f(ix - rx) + 'Z" fill="' + Y[1] + '"/>' +
      '<ellipse cx="' + f(ix) + '" cy="' + f(iy - .5) + '" rx="' + f(rx * .42) + '" ry="' + f(ry * .46) + '" fill="' + INK + '"/>' +
      '<path d="M' + pt(-18, ci - 4) + 'Q' + pt(-4, haut + 5) + ' ' + pt(20, co + 1) + 'L' + pt(20, -30) + 'L' + pt(-18, -30) + 'Z" fill="' + INK + '" opacity=".28"/>' +
      '<ellipse cx="' + f(ix - 3.6) + '" cy="' + f(iy - 4.6) + '" rx="3.4" ry="3.9" fill="#fff"/><circle cx="' + f(ix + 3.8) + '" cy="' + f(iy + 5) + '" r="1.9" fill="#fff"/></g>';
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
    let s = plume(x - 17, 224, x + 1, 232, x + 19, 221 - mal, 4.4) + plume(x + 17, 219 - mal, x + 20, 220 - mal, x + 20, 225 - mal, 2.6);
    if (fem) s = '<path fill="' + (c.peau === 'ebene' || c.peau === 'brune' ? '#b2473f' : '#e0705f') + '" d="M' + (x - 11) + ' 226Q' + x + ' 224 ' + (x + 13) + ' 224Q' + (x + 2) + ' 237 ' + (x - 11) + ' 226Z"/>' + s;
    else s += plume(x - 7, 236, x + 1, 238, x + 9, 235, 3, P[1]);
    return s;
  }

  /* ---------- accessoires ---------- */
  function barbe(H, P) {
    const d = 'M138 172L145 215L174 243Q187 254 203 255Q219 254 230 243L255 214L263 172L256 196Q246 208 232 210Q218 205 205 209Q190 205 178 211Q160 209 146 197Z';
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
    const M = team ? ['#1557e6', '#0a2f96', '#ffffff', '#ffffff'] : ['#ffffff', '#c4ccdb', INK, INK]; // tissu, ombre, liseré, numéro
    const n = fem ? 20 : 29, ep = fem ? 22 : 0;
    const X = function (x) { return x < 200 ? x + ep : x - ep; };
    const cou = 'M' + (200 - n) + ' 214L' + (200 - n - 1) + ' 268Q' + (190 - n) + ' 290 ' + (178 - n) + ' 298L200 340L' + (222 + n) + ' 298Q' + (210 + n) + ' 290 ' + (201 + n) + ' 268L' + (200 + n) + ' 214Z';
    const col = 176 - n * .55, cor = 224 + n * .55;
    const corps = 'M' + X(34) + ' 404C' + X(36) + ' 356 ' + X(50) + ' 334 ' + X(88) + ' 320L' + f(col) + ' 285L202 330L' + f(cor) + ' 285L' + X(312) + ' 320C' + X(350) + ' 334 ' + X(364) + ' 356 ' + X(366) + ' 404Z';
    const id = 'av' + (++serie);
    return aplat(cou, P[0]) + aplat('M' + (200 - n) + ' 214H' + (200 + n) + 'L' + (201 + n) + ' 274L214 296L' + (192 - n * .3) + ' 284L' + (196 - n * .8) + ' 308L' + (182 - n) + ' 298L' + (199 - n) + ' 264Z', P[1]) +
      '<path d="' + cou + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
      plume(196, 318, 192, 304, 180, 294, 3.6) + plume(208, 318, 212, 304, 224, 294, 3.6) +
      '<clipPath id="' + id + '"><path d="' + corps + '"/></clipPath><path d="' + corps + '" fill="' + M[0] + '"/><g clip-path="url(#' + id + ')">' +
      aplat('M20 404V320L' + X(98) + ' 318L' + X(84) + ' 352L' + X(112) + ' 340L' + X(98) + ' 404Z', M[1]) +
      aplat('M' + f(col) + ' 285L202 330L190 344L' + f(col - 14) + ' 306L' + X(122) + ' 312Z', M[1]) +
      aplat('M' + X(318) + ' 404L' + X(306) + ' 366L' + X(326) + ' 344L' + X(330) + ' 404Z M' + X(290) + ' 330L' + X(262) + ' 344L' + X(296) + ' 340Z', M[1]) +
      '<path d="M' + f(col - 8) + ' 282L202 338L' + f(cor + 8) + ' 282" fill="none" stroke="' + M[2] + '" stroke-width="' + (team ? 13 : 12) + '"/>' +
      (team ? '<path d="M' + f(col - 16) + ' 290L202 349L' + f(cor + 16) + ' 290" fill="none" stroke="' + INK + '" stroke-width="3"/>' : '') +
      '<path d="M' + X(92) + ' 316Q' + X(74) + ' 352 ' + X(82) + ' 410M' + X(308) + ' 316Q' + X(326) + ' 352 ' + X(318) + ' 410" fill="none" stroke="' + INK + '" stroke-width="' + (team ? 13 : 8) + '"/>' +
      (team ? '<path d="M' + X(92) + ' 316Q' + X(74) + ' 352 ' + X(82) + ' 410M' + X(308) + ' 316Q' + X(326) + ' 352 ' + X(318) + ' 410" fill="none" stroke="#fff" stroke-width="7"/>' : '') +
      plume(X(112), 334, X(128), 356, X(120), 384, 4) + plume(X(286), 334, X(274), 354, X(284), 380, 4) + plume(X(150), 318, X(162), 330, X(166), 348, 3) + plume(X(250), 318, X(240), 330, X(236), 346, 3) + plume(X(60), 356, X(66), 374, X(60), 396, 4) + plume(X(344), 356, X(338), 374, X(344), 396, 4) +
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
    const idv = 'av' + (++serie), v = VISAGE[c.genre] || VISAGE.m;
    const tour = '<g transform="translate(200 ' + (humeur === 'triste' ? 281 : 276) + ') rotate(' + incl + ') scale(1.07) translate(-200 -258)">';

    const oreille = function (s) {
      const X = function (u) { return 200 + s * u; };
      const d = 'M' + X(61) + ' 166Q' + X(79) + ' 156 ' + X(78) + ' 178Q' + X(76) + ' 200 ' + X(58) + ' 206Z';
      return aplat(d, s < 0 ? P[1] : P[0]) + '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' + plume(X(66), 172, X(74), 172, X(68), 190, 3) +
        (a('boucles') ? '<circle cx="' + X(66) + '" cy="209" r="6" fill="#ffdc55" stroke="' + INK + '" stroke-width="3.5"/>' : '');
    };

    let tete = oreille(-1) + oreille(1) + '<clipPath id="' + idv + '"><path d="' + v + '"/></clipPath>' + aplat(v, P[0]) + '<g clip-path="url(#' + idv + ')">';
    /* ombre franche côté gauche + menton, puis ombre portée de la frange */
    tete += aplat('M130 120H152Q144 160 153 190L149 199Q164 226 192 243L186 262H130Z', P[1]);
    if (coupe.frange) tete += '<path d="' + coupe.frange + '" fill="' + P[1] + '" transform="translate(-2 9)"/>';
    else tete += aplat('M130 110Q200 84 272 110V132Q236 112 202 110Q166 112 148 142L130 160Z', P[1]);
    if (a('bandeau')) tete += aplat('M130 140Q200 112 272 138V148Q200 122 140 158Z', P[1]);
    tete += '</g>';
    if (a('barbe')) tete += barbe(H, P); if (a('bouc')) tete += bouc(H);
    /* pommettes et nez */
    tete += aplat('M236 196L250 190L246 203Z', P[2]) + aplat('M' + (203 + T) + ' 184L' + (207 + T) + ' 200L' + (202 + T) + ' 199Z', P[2]);
    tete += '<path fill="' + P[1] + '" d="M' + (190 + T) + ' 207L' + (203 + T) + ' 211L' + (212 + T) + ' 205L' + (204 + T) + ' 215Z"/>' + plume(196 + T, 207.5, 202 + T, 211, 208 + T, 206, 2.8) +
      plume(194 + T, 176, 197 + T, 190, 194 + T, 203, 2, P[1]);
    if (c.genre === 'f' || humeur === 'joie') {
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
      { peau: 'ebene',   coupe: 'afro',     teinte: 'noir',    regard: 'percant',   yeux: 'noir',     acc: ['bandeau', 'boucles'], num: 9 },
      { peau: 'claire',  coupe: 'courte',   teinte: 'roux',    regard: 'malicieux', yeux: 'vert',     acc: ['rousseur'], num: 7 },
      { peau: 'doree',   coupe: 'carre',    teinte: 'noir',    regard: 'percant',   yeux: 'gris',     acc: [], num: 8 },
      { peau: 'brune',   coupe: 'tresses',  teinte: 'brun',    regard: 'doux',      yeux: 'brun',     acc: ['boucles'], num: 11 },
      { peau: 'claire',  coupe: 'longue',   teinte: 'blond',   regard: 'franc',     yeux: 'bleu',     acc: [], num: 14 },
      { peau: 'caramel', coupe: 'macarons', teinte: 'rouge',   regard: 'malicieux', yeux: 'brun',     acc: ['noir'], num: 6 },
      { peau: 'caramel', coupe: 'boucles',  teinte: 'chatain', regard: 'doux',      yeux: 'noisette', acc: ['lunettes'], num: 4 }
    ],
    m: [
      { peau: 'doree',   coupe: 'pics',    teinte: 'noir',    regard: 'percant',   yeux: 'brun',     acc: [], num: 10 },
      { peau: 'peche',   coupe: 'epis',    teinte: 'blond',   regard: 'franc',     yeux: 'bleu',     acc: ['pansement'], num: 8 },
      { peau: 'ebene',   coupe: 'degrade', teinte: 'noir',    regard: 'percant',   yeux: 'noir',     acc: ['bouc'], num: 9 },
      { peau: 'claire',  coupe: 'rideau',  teinte: 'nuit',    regard: 'doux',      yeux: 'gris',     acc: [], num: 7 },
      { peau: 'brune',   coupe: 'dreads',  teinte: 'brun',    regard: 'malicieux', yeux: 'noisette', acc: ['bandeau'], num: 11 },
      { peau: 'caramel', coupe: 'boucles', teinte: 'brun',    regard: 'franc',     yeux: 'vert',     acc: [], num: 17 },
      { peau: 'peche',   coupe: 'chignon', teinte: 'chatain', regard: 'percant',   yeux: 'noisette', acc: ['barbe'], num: 4 },
      { peau: 'caramel', coupe: 'rase',    teinte: 'noir',    regard: 'franc',     yeux: 'brun',     acc: ['lunettes'], num: 6 }
    ]
  };
  ['f', 'm'].forEach(function (g) { PRESETS[g].forEach(function (c) { c.genre = g; }); });

  const pioche = function (t) { return t[Math.floor(Math.random() * t.length)]; };
  function random(genre) {
    const g = genre === 'f' ? 'f' : 'm', peau = pioche(Object.keys(PEAUX)), acc = [];
    const foncee = peau === 'brune' || peau === 'ebene' || peau === 'caramel';
    const coupe = pioche(PAR_GENRE[g]);
    const teinte = pioche(foncee ? ['noir', 'noir', 'brun', 'chatain', 'rouge', 'platine'] : ['noir', 'brun', 'chatain', 'blond', 'roux', 'platine', 'nuit', 'rouge']);
    const r = Math.random();
    if (r < .16) acc.push('lunettes'); else if (r < .34) acc.push('bandeau'); else if (r < .46) acc.push('pansement'); else if (r < .56) acc.push('noir');
    if (!foncee && Math.random() < .3) acc.push('rousseur');
    if (g === 'f' && Math.random() < .4) acc.push('boucles');
    if (g === 'm' && teinte !== 'platine' && Math.random() < .3) acc.push(pioche(['barbe', 'bouc']));
    return { genre: g, peau: peau, coupe: coupe, teinte: teinte, regard: pioche(Object.keys(REGARDS)),
      yeux: pioche(foncee ? ['brun', 'noisette', 'noir', 'vert'] : Object.keys(YEUX)), acc: acc, num: 2 + Math.floor(Math.random() * 18) };
  }

  S.Avatar = {
    svg: svg, random: random,
    presets: function (g) { return PRESETS[g === 'f' ? 'f' : 'm'].map(function (c) { return JSON.parse(JSON.stringify(c)); }); }
  };
})(window.SHUKIK = window.SHUKIK || {});
