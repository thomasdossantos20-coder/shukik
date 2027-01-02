/* =====================================================================
   SHUKIK : l'encre des joueurs 3D. Une seule planche pour tous les personnages :
   canal rouge = trait (0 : encre), canal vert = ombre des plis et des muscles (0 : ombre), canal bleu = crêtes
   éclairées (moitié : lumière ; 0 : visage, déjà ombré). Le matériau en tire deux ombres franches, des éclats
   satinés, des hachures à la limite de l'ombre et un liseré ambre venu des projecteurs. Rien ne dépasse .96.

   S.Encre.planche(cv, seeded) -> texture    S.Encre.habiller(materiau, texture)
   S.Encre.zone(nom)(u, v) -> coordonnées dans la planche (u : tour du membre, .75 = devant ; v : 0 bas, 1 haut)
   ===================================================================== */
(function (S) {
  'use strict';
  const Z = { torse: [0, 0, 1024, 384], short: [0, 388, 508, 184], cuisse: [516, 388, 248, 184], manche: [772, 388, 248, 184], bras: [0, 580, 248, 184], avant: [256, 580, 248, 184], bas: [516, 580, 248, 184], meche: [772, 580, 248, 184], crampon: [0, 772, 248, 120], visage: [256, 772, 120, 120], main: [388, 772, 184, 120], cou: [580, 772, 248, 120], peau: [836, 772, 60, 60] };
  const zone = n => { const z = Z[n]; return (u, v) => [(z[0] + u * z[2]) / 1024, 1 - (z[1] + (1 - v) * z[3]) / 1024]; };

  function dessine(g, seeded) {
    const R = seeded(606), J = '#00ffff', O = 'rgb(255,0,255)', L = 'rgb(255,255,128)', al = (a, b) => a + (b - a) * R(); // J : trait (rouge à 0) ; O : ombre (vert à 0) ; L : lumière (bleu à moitié)
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'darken';
    let z, W, H; const dans = (n, f) => { z = Z[n]; W = z[2]; H = z[3]; g.save(); g.beginPath(); g.rect(z[0], z[1], W, H); g.clip(); g.translate(z[0], z[1]); f(); g.restore(); };
    const tours = f => [-W, 0, W].forEach(o => { g.save(); g.translate(o, 0); f(); g.restore(); }); // la planche fait le tour du membre
    // trait de plume : fin, plein, fin
    const trait = (x0, y0, cx, cy, x1, y1, e, c) => { const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1, a = nx / l * e, b = ny / l * e; g.fillStyle = c || J; tours(() => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx + a, cy + b, x1, y1); g.quadraticCurveTo(cx - a, cy - b, x0, y0); g.fill(); }); };
    // tache fermée aux bords nets : suite de points, courbes douces sauf aux pointes (3e valeur à 1)
    const forme = (p, c) => { g.fillStyle = c || O; tours(() => { const n = p.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.beginPath(); let q = p[0][2] ? p[0] : m(p[n - 1], p[0]); g.moveTo(q[0], q[1]); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; if (a[2]) g.lineTo(a[0], a[1]); q = b[2] ? b : m(a, b); if (a[2]) g.lineTo(q[0], q[1]); else g.quadraticCurveTo(a[0], a[1], q[0], q[1]); } g.fill(); }); };
    // pli : creux d'ombre d'un côté (s), crête satinée de l'autre, trait d'encre au fond, parfois dédoublé
    const pli = (x0, y0, cx, cy, x1, y1, e, s) => {
      s = s || 1; const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1, a = nx / l * s, b = ny / l * s;
      trait(x0, y0, cx + a * e * 3.6, cy + b * e * 3.6, x1, y1, e * 3.7 + 2, O); trait(x0 + (x1 - x0) * .12 - a * e, y0 + (y1 - y0) * .12 - b * e, cx - a * (e * 3.4 + 2), cy - b * (e * 3.4 + 2), x1 - (x1 - x0) * .1 - a * e, y1 - (y1 - y0) * .1 - b * e, e * 2.1 + 1, L);
      trait(x0, y0, cx, cy, x1, y1, e * 1.05); if (e > 2 && R() < .6) trait(x0 + (cx - x0) * .7 + a * 4, y0 + (cy - y0) * .7 + b * 4, cx + a * 7, cy + b * 7, cx + (x1 - cx) * .7 + a * 6, cy + (y1 - cy) * .7 + b * 6, .6);
    };
    const hach = (x, y, dx, dy, n, l, e, px, py) => { px = px == null ? .42 : px; py = py == null ? 1 : py; for (let i = 0; i < n; i++) { const k = (1 - Math.abs(i / (n - 1) - .5) * 1.1) * al(.75, 1.15), a = x + i * dx, b = y + i * dy; trait(a, b, a + l * (px * .5 + .06) * k, b + l * py * .5 * k, a + l * px * k, b + l * py * k, e); } };

    dans('torse', () => { // u : +x à 0 et 1, dos à .25, -x à .5, devant à .75
      [[0, 1, 0], [.5, -1, 0], [.5, 1, 1], [1, -1, 1]].forEach(s => { // plis en éventail depuis les aisselles : vers l'épaule, le cœur, la taille
        const x = s[0] * W, d = s[1];
        forme([[x - 4 * d, 140, 1], [x + 20 * d, 176], [x + 12 * d, 214], [x + 34 * d, 236, 1], [x + 14 * d, 262], [x + 24 * d, 300, 1], [x + 6 * d, 330], [x - 4 * d, 352, 1]]);
        [[6, 158, 44, 122, 92, 104, 2.6], [4, 168, 62, 146, 126, 138, 3.4], [6, 182, 66, 178, 140, 198, 3.8], [4, 198, 52, 210, 118, 250, 4], [8, 214, 36, 248, 78, 300, 3.6], [2, 236, 16, 276, 36, 322, 2.8], [30, 190, 60, 202, 84, 222, 1.8], [46, 156, 80, 150, 108, 160, 1.7], [54, 232, 84, 262, 104, 292, 2]].forEach(a => { const o = al(-5, 5); pli(x + d * a[0], a[1], x + d * (a[2] + o), a[3] + al(-5, 5), x + d * (a[4] + al(-10, 10)), a[5] + al(-7, 7), a[6], d); });
      });
      [.25, .75].forEach((c, k) => { const x = c * W; // taille : le tissu casse et bouffe au-dessus du short
        for (let i = 0; i < 9; i++) { const a = x + (i / 8 - .5) * 400 + al(-16, 16), y = al(286, 338), q = a < x ? 1 : -1; pli(a, y, a + q * al(18, 44), y - al(8, 26), a + q * al(50, 104), y - al(-8, 20), al(1.6, 3.4), -q); }
        for (let i = 0; i < 6; i++) { const a = x + al(-150, 150); pli(a, al(366, 382), a + al(-6, 6), 346, a + al(-16, 16), al(312, 330), al(1.2, 2.2), i & 1 ? 1 : -1); }
        [-1, 1].forEach(q => {
          forme(k ? [[x + q * 100, 150, 1], [x + q * 74, 176], [x + q * 50, 184, 1], [x + q * 84, 190]] : [[x + q * 104, 84, 1], [x + q * 66, 128], [x + q * 92, 190, 1], [x + q * 86, 136]]); // pectoraux, omoplates
          pli(x + q * 110, 92, x + q * 88, 106, x + q * 74, 130, 1.6, q); pli(x + q * 40, 238, x + q * 58, 262, x + q * 52, 296, 1.9, q);
          [[150, 74, 128, 118, 84, 168, 2.6], [176, 92, 128, 168, 78, 214, 3], [150, 186, 112, 236, 92, 318, 3.1], [70, 222, 78, 262, 96, 312, 2.3], [196, 196, 172, 240, 160, 300, 2.6], [118, 130, 100, 160, 72, 182, 1.5]].forEach((a, i) => pli(x + q * (a[0] + al(-8, 8)), a[1] + al(-6, 6), x + q * a[2], a[3], x + q * (a[4] + al(-8, 8)), a[5] + al(-10, 10), a[6], i & 1 ? q : -q)); // longs plis tendus de l'épaule à la taille
          if (!k) pli(x + q * 8, 268, x + q * 26, 284, x + q * 20, 318, 1.9, q);
          hach(x + q * 100, 150, -q * 5, 5, 7, 16, .9, q * .5, .8); hach(x + q * 60, 306, q * 6, -2, 7, 15, .8, q * .6, .7); hach(x + q * 124, 236, q * 3, 6, 6, 14, .8, q * .8, .5);
        });
        pli(x - 104, 262, x - 40, 246, x + 26, 274, 2.5, -1); pli(x + 92, 300, x + 40, 272, x - 18, 300, 2.3, 1); pli(x - 30, 322, x - 4, 300, x + 40, 318, 1.9, 1);
        for (let i = 0; i < 26; i++) { const a = x + al(-210, 210), y = al(70, 350); trait(a, y, a + al(2, 7), y + al(-3, 3), a + al(6, 14), y + al(-6, 8), al(.4, .8)); } // éraflures de plume
      });
      g.fillStyle = O; g.globalAlpha = .7; g.fillRect(0, 372, W, 12); g.globalAlpha = 1;
    });
    dans('short', () => { // plis depuis l'entrejambe et la ceinture
      [0, .5, 1].forEach(c => [-1, 1].forEach(d => { const x = c * W; [[4, 30, 40, 44, 92, 40, 3.2], [4, 46, 36, 74, 84, 96, 3.8], [4, 62, 22, 104, 54, 146, 3.4], [2, 84, 8, 126, 20, 168, 2.4], [30, 20, 60, 24, 96, 14, 2]].forEach(a => pli(x + d * a[0], a[1], x + d * (a[2] + al(-5, 5)), a[3] + al(-5, 5), x + d * (a[4] + al(-10, 10)), a[5] + al(-8, 8), a[6], d)); }));
      for (let i = 0; i < 12; i++) { const x = (i + R()) / 12 * W, s = al(-20, 20); pli(x, al(112, 150), x + s, al(90, 110), x + s * 1.6, al(40, 74), al(1.2, 2.6), i & 1 ? 1 : -1); }
      hach(60, 120, 5, 3, 8, 16, .9); hach(310, 118, 5, 3, 8, 16, .9); hach(200, 60, 5, 3, 7, 14, .8);
      trait(0, 166, W / 2, 168, W, 166, .9);
    });
    dans('manche', () => { // manche : plis qui tournent autour du bras
      [[.5, 1], [1, -1], [0, 1], [.5, -1]].forEach(s => { const x = s[0] * W, d = s[1]; [[2, 154, 22, 122, 60, 108, 3], [2, 122, 26, 82, 58, 60, 3.2], [8, 88, 22, 54, 44, 34, 2.4], [22, 168, 40, 148, 72, 150, 2], [34, 124, 52, 112, 62, 88, 1.6], [50, 176, 54, 156, 50, 134, 1.6]].forEach(a => pli(x + d * a[0], a[1], x + d * a[2], a[3] + al(-5, 5), x + d * (a[4] + al(-6, 6)), a[5] + al(-6, 6), a[6], d)); });
      hach(30, 104, 5, 2, 7, 14, .9); hach(158, 100, 5, 2, 7, 14, .9); hach(92, 70, 4, 3, 6, 13, .8);
    });
    dans('bras', () => { // y = 0 : haut du bras ; biceps devant (.75), triceps derrière (.25), sillon sur les côtés
      const x = .75 * W, y = .25 * W;
      forme([[x + 30, 20, 1], [x + 46, 76], [x + 30, 128], [x + 8, 166, 1], [x + 52, 138], [x + 62, 74]]); forme([[x - 30, 34, 1], [x - 42, 86], [x - 26, 132], [x - 6, 164, 1], [x - 46, 140], [x - 58, 84]]);
      trait(x + 30, 22, x + 46, 84, x + 10, 160, 1.9); trait(x - 31, 40, x - 42, 92, x - 10, 158, 1.5); trait(x - 8, 40, x + 2, 84, x - 4, 122, 7, L); trait(x - 12, 168, x, 174, x + 14, 167, 1.3);
      forme([[y, 62, 1], [y + 16, 104], [y + 4, 150, 1], [y - 14, 104]]); trait(y - 26, 24, y - 34, 84, y - 6, 132, 1.9); trait(y + 26, 24, y + 32, 84, y + 8, 130, 1.6); trait(y - 18, 44, y - 14, 78, y - 20, 104, 5, L); trait(y + 16, 40, y + 18, 70, y + 14, 92, 4, L);
      hach(x + 40, 60, -1, 9, 7, 13, .8, .7, .5); hach(y + 30, 70, -1, 9, 6, 12, .8, .7, .5);
    });
    dans('avant', () => { // y = 0 : coude ; longs muscles qui s'effilent vers les tendons du poignet
      [.75, .25].forEach((c, k) => { const x = c * W, d = k ? -1 : 1;
        forme([[x + d * 26, 2, 1], [x + d * 44, 54], [x + d * 24, 112], [x + d * 8, 176, 1], [x + d * 34, 126], [x + d * 62, 58]]); forme([[x - d * 34, 14, 1], [x - d * 24, 60], [x - d * 20, 120, 1], [x - d * 44, 76]]);
        trait(x + d * 24, 2, x + d * 42, 60, x + d * 8, 168, 1.8); trait(x - d * 32, 10, x - d * 20, 64, x - d * 14, 132, 1.5); trait(x - d * 4, 12, x + d * 10, 50, x - d * 2, 104, 6.5, L); trait(x + d * 4, 120, x + d * 3, 148, x + d * 2, 180, .9); trait(x - d * 8, 126, x - d * 6, 150, x - d * 8, 180, .9); hach(x + d * 34, 44, -d, 9, 7, 12, .8, d * .7, .5); });
    });
    dans('cuisse', () => { // y = 0 : haut ; le quadriceps tombe en goutte au-dessus du genou
      const x = .75 * W, y = .25 * W;
      forme([[x + 24, 18, 1], [x + 44, 74], [x + 46, 124], [x + 16, 158, 1], [x + 34, 166], [x + 64, 132], [x + 60, 66]]); forme([[x - 26, 30, 1], [x - 42, 84], [x - 46, 128], [x - 18, 162, 1], [x - 38, 170], [x - 64, 136], [x - 58, 76]]);
      trait(x + 24, 22, x + 46, 96, x + 15, 156, 2.1); trait(x - 26, 34, x - 46, 104, x - 17, 160, 1.9); trait(x + 6, 34, x + 16, 90, x + 4, 132, 1.3); trait(x - 8, 26, x - 2, 76, x - 10, 124, 8, L); trait(x + 26, 86, x + 32, 116, x + 20, 138, 4.5, L); trait(x - 30, 96, x - 34, 122, x - 24, 142, 4, L);
      trait(x - 18, 164, x, 152, x + 18, 163, 1.6); forme([[x - 20, 168, 1], [x, 156], [x + 20, 168, 1], [x, 163]]);
      forme([[y - 2, 30, 1], [y + 12, 100], [y + 2, 184, 1], [y - 12, 110]]); trait(y - 24, 6, y - 14, 92, y - 26, 182, 1.9); trait(y + 24, 6, y + 14, 92, y + 26, 182, 1.9); trait(y - 34, 50, y - 28, 94, y - 34, 132, 5, L); trait(y + 34, 50, y + 30, 94, y + 34, 132, 5, L);
      hach(x + 44, 78, -1, 8, 8, 14, .9, .7, .5); hach(x - 54, 92, 1, 8, 7, 13, .9, .7, .5); hach(y - 8, 70, 0, 10, 8, 12, .8, .7, .5);
    });
    dans('bas', () => { const y = .25 * W, x = .75 * W; // chaussette : mollet derrière, tibia devant, plis tassés à la cheville
      forme([[y + 28, 20, 1], [y + 48, 64], [y + 12, 128, 1], [y + 60, 84]]); forme([[y - 28, 20, 1], [y - 48, 64], [y - 12, 128, 1], [y - 62, 84]]); trait(y - 28, 18, y - 48, 72, y - 12, 126, 1.7); trait(y + 28, 18, y + 48, 72, y + 12, 126, 1.7); trait(y, 22, y + 5, 62, y, 104, 7, L);
      trait(x + 5, 12, x + 10, 80, x + 3, 146, 6, L); forme([[x - 12, 8, 1], [x - 14, 80], [x - 8, 150, 1], [x - 30, 86]]); trait(x - 12, 10, x - 16, 84, x - 8, 142, 1);
      for (let i = 0; i < 13; i++) { const a = (i + R()) / 13 * W, b = al(128, 180), q = i & 1 ? 1 : -1; pli(a, b, a + q * 16, b + al(-9, 3), a + q * al(28, 54), b + al(-7, 7), al(1.1, 2.4), q); }
      for (let i = 0; i < 40; i++) { const a = i / 40 * W; trait(a, 0, a, 10, a + al(-1, 1), al(14, 24), .55); } hach(y + 34, 50, 1, 8, 7, 13, .8, .7, .5); hach(x - 26, 60, 0, 9, 7, 12, .8, .7, .5);
    });
    dans('meche', () => { // mèche : brins serrés, anneau de lumière brisé, racine et dessous dans l'ombre
      for (let i = 0; i < 13; i++) { const x = (i + R() * .7) / 13 * W; trait(x, 184, x + al(-8, 8), 92, x + al(-6, 6), al(-20, 70), al(1, 3)); }
      g.fillStyle = O; g.fillRect(0, 140, W, 44); for (let i = 0; i < 17; i++) { const x = (i + R()) / 17 * W; trait(x, 146, x, 122, x + al(-3, 3), al(70, 112), al(3, 7), O); }
      for (let i = 0; i < 14; i++) { const x = (i + R()) / 14 * W; trait(x, al(104, 128), x + al(-3, 3), 84, x + al(-4, 4), al(36, 64), al(2, 5.5), L); } for (let i = 0; i < 10; i++) { const x = al(0, W); trait(x, al(24, 36), x, 16, x, 2, al(1, 2), L); }
    });
    dans('visage', () => { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffff00'; g.fillRect(-4, -4, 128, 128); }); // canal bleu à 0 : les ombres sont déjà dans le dessin
    g.globalCompositeOperation = 'darken';
    dans('main', () => { [.25, .75].forEach(c => { const x = c * W; for (let i = 0; i < 4; i++) { const a = x - 20 + i * 13; trait(a, 100, a + 2, 72, x - 6 + i * 4, 36, .9); trait(a + 5, 98, a + 6, 76, x - 3 + i * 4, 46, 2.4, O); trait(a - 2, 106, a + 3, 100, a + 8, 106, 1.3); trait(a + 1, 99, a + 3, 95, a + 6, 99, 2, L); } forme([[x + 30, 104, 1], [x + 40, 70], [x + 28, 30, 1], [x + 52, 66]]); }); trait(W * .46, 104, W * .5, 70, W * .46, 30, 1.2); });
    dans('cou', () => { const x = .75 * W, y = .25 * W; // muscles obliques du cou, pomme d'Adam, ombre du menton en haut
      forme([[0, 0, 1], [W, 0, 1], [W, 34, 1], [x + 40, 46], [x, 58], [x - 40, 46], [0, 34, 1]]); [-1, 1].forEach(d => { forme([[x + d * 46, 20, 1], [x + d * 30, 70], [x + d * 8, 118, 1], [x + d * 22, 66]]); trait(x + d * 46, 18, x + d * 26, 72, x + d * 7, 118, 2.2); trait(x + d * 50, 50, x + d * 38, 84, x + d * 24, 112, 4, L); trait(y + d * 22, 4, y + d * 14, 60, y + d * 30, 116, 1.5); hach(x + d * 18, 56, d * 3, 5, 6, 12, .7, d * .7, .6); });
      trait(x - 5, 62, x + 9, 72, x - 2, 84, 1.3); trait(x + 3, 62, x + 9, 72, x + 2, 82, 3, L);
    });
    dans('crampon', () => { const x = .75 * W; // y = 0 : pointe ; lacets sur le dessus, coutures sur les côtés
      for (let i = 0; i < 5; i++) { const a = 34 + i * 9; trait(x - 17, a + 3, x, a - 2, x + 17, a + 4, 1.5); trait(x - 15, a, x, a - 5, x + 15, a + 1, 1.5, L); trait(x - 17, a + 6, x, a + 2, x + 17, a + 7, 1.9, O); } trait(x - 20, 30, x - 25, 56, x - 17, 84, 1.1); trait(x + 20, 30, x + 25, 56, x + 17, 84, 1.1);
      trait(x - 54, 30, x - 10, 12, x, 14, 1); trait(x + 54, 30, x + 10, 12, x, 14, 1); [-1, 1].forEach(d => { trait(x + d * 30, 44, x + d * 50, 58, x + d * 60, 86, 1.1); trait(x + d * 34, 70, x + d * 46, 92, x + d * 62, 100, 1.1); trait(x + d * 30, 16, x + d * 44, 30, x + d * 50, 54, 5, L); forme([[x + d * 62, 10, 1], [x + d * 54, 50], [x + d * 62, 112, 1]]); hach(x + d * 48, 66, d, 6, 5, 9, .7, d * .8, .4); });
      trait(0, 104, W / 2, 98, W, 104, 1.2);
    });
  }

  function habiller(m, tex) {
    m.onBeforeCompile = s => {
      s.uniforms.uEncre = { value: tex };
      s.vertexShader = 'attribute vec2 aEncre; varying vec2 vEnc; varying vec3 vRepos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEnc = aEncre; vRepos = position;');
      s.fragmentShader = 'varying vec2 vEnc; varying vec3 vRepos; uniform sampler2D uEncre;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 en = texture2D(uEncre, vEnc, -.8).rgb, di = diffuseColor.rgb, vue = normalize(vViewPosition), sol = directionalLights[0].direction;
        float vis = step(.2505, vEnc.x) * step(vEnc.x, .366) * step(.13, vEnc.y) * step(vEnc.y, .245), che = step(.752, vEnc.x) * step(.25, vEnc.y) * step(vEnc.y, .436);
        float peau = max(max(step(.5, vEnc.x) * step(vEnc.x, .75) * step(.44, vEnc.y) * step(vEnc.y, .622), step(vEnc.x, .495) * step(.25, vEnc.y) * step(vEnc.y, .436)), step(.376, vEnc.x) * step(.125, vEnc.y) * step(vEnc.y, .247));
        float lu = (1. - vis) * clamp((1. - en.b) * 2., 0., 1.), blanc = smoothstep(.35, .8, min(di.r, min(di.g, di.b))), fin = length(fwidth(vEnc)) * 1024., loin = smoothstep(1.2, 4., fin); // fin : taille d'un point de la planche à l'écran
        peau *= 1. - blanc; // gants blancs
        float pres = 1. - smoothstep(9., 20., fin); // de loin (plateau), les plis s'effacent et les aplats restent francs
        float nl = dot(normal, sol) + ((en.g - 1.) * .62 + lu * .10) * mix(.35, 1., pres), w = clamp(fwidth(nl) * .8, .008, .06);
        float a1 = smoothstep(.16 - w, .16 + w, nl), a2 = smoothstep(-.34 - w, -.34 + w, nl);
        vec3 omb = mix(mix(mix(vec3(.50, .54, .72), vec3(.76, .58, .44), smoothstep(.2, .6, di.r - di.b)), vec3(.57, .59, .71), blanc), vec3(.70, .53, .47), peau); // tissu : ombre froide, ambrée sur le jaune ; peau : l'ombre des avatars
        omb = mix(omb, vec3(.62, .60, .68), che);
        vec3 jour = di * mix(1., .86, blanc), co = mix(mix(jour * omb * omb, jour * omb, a2), jour, a1);
        float dm = dot(normal, normalize(sol + vue + vec3(1e-4))) + lu * .11, sa = smoothstep(.0, .035, dm - mix(.955, .972, peau)) * a1 + lu * a1 * .55; // tissu satiné, peau en sueur : éclats aux bords nets
        co = mix(co, mix(min(di * 1.22 + .035, vec3(.95)), di * vec3(1.16, 1.14, 1.10) + .035, peau), clamp(sa, 0., 1.) * mix(.35, 1., pres) * (1. - che));
        co = mix(co, di * 1.9 + vec3(.055, .030, .012), lu * che * mix(.25, 1., a1) * .8); // anneau de lumière dans les cheveux
        co = mix(co, di * mix(.86, 1., a1), vis); // visage : les ombres sont déjà dans le dessin
        float ha = vRepos.x * 46. + vRepos.y * 96. + vRepos.z * 38., fi = fwidth(ha), li = fract(sin(floor(ha) * 12.9898) * 43758.5453); // hachures à la main, à la limite de l'ombre
        float lo = abs(fract((vRepos.x * 1.9 - vRepos.y * .6 + vRepos.z * 2.3) * 5. + li) - .5) * 2., ep = .30 * (1. - a1) * smoothstep(-.26 + li * .24, .15, nl) * smoothstep(.12, .5, lo), tr = abs(fract(ha) - .5) * 2.;
        co = mix(co, co * vec3(.20, .17, .26), (1. - smoothstep(ep - fi, ep + fi, tr)) * step(.03, ep) * smoothstep(.5, .2, fi) * .75 * (1. - vis) * (1. - che));
        float bo = 1. - max(0., dot(normal, vue)); // liseré des projecteurs
        co += mix(vec3(1., .55, .20), vec3(.22, .48, .90), smoothstep(.15, .45, di.b - di.r)) * smoothstep(.58, .66, bo) * smoothstep(.02, .30, normal.y) * (.46 - .30 * che) * (1. - .55 * blanc);
        co = clamp(co, vec3(0.), vec3(.96)) * mix(vec3(.05, .05, .09), vec3(1.), smoothstep(.18 + .14 * loin, .72 + .22 * loin, en.r)); // rien de blanc au-dessus de 1 : pas de halo
        outgoingLight = co;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'encre'; return m;
  }
  S.Encre = {
    zone: zone, habiller: habiller,
    planche(T, cv, seeded) { const t = cv(2048, 2048, g => { g.setTransform(2, 0, 0, 2, 0, 0); dessine(g, seeded); }); t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; }
  };
})(window.SHUKIK = window.SHUKIK || {});
