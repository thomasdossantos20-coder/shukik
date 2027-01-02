/* =====================================================================
   SHUKIK : têtes des joueurs 3D, faites à partir des avatars.
   Le visage est celui de S.Avatar.svg (yeux, sourcils, bouche, barbe, lunettes), posé sur un crâne qui suit
   le même contour. Chaque coupe d'avatar a sa version en volume. Les liserés de bord (data-bord) sont retirés : ici, c'est la vraie lumière qui les fait.

   Repère : celui des avatars, en pixels. x vers la gauche du joueur (0 = axe), y vers le bas (76 sommet, 258 menton),
   z vers l'avant. UN pixel = K mètre.

   S.Tetes.batir(q, cfg, o)          crâne, oreilles et cheveux dans l'accumulateur q (Geo de js/scene.js)
   S.Tetes.visage(cfg, humeur, fn)   image du visage seul, fn(image) quand elle est prête
   S.Tetes.peindre(g, cfg, image)    peint la zone du visage dans la texture du joueur
   ===================================================================== */
(function (S) {
  'use strict';
  const PEAUX = { // base, ombre (mêmes teintes que les avatars)
    claire: ['#f7cfae', '#c98a66'], peche: ['#efb98c', '#bd7a50'], doree: ['#dd9f6c', '#a4633a'],
    caramel: ['#bf8050', '#814a28'], brune: ['#8d5736', '#552f17'], ebene: ['#65402b', '#371e10']
  };
  const TEINTES = { // base, ombre, reflet
    noir: ['#1f1c1f', '#0c0b0e', '#94664a'], brun: ['#3d251a', '#1c0f0a', '#a86a42'], chatain: ['#74482a', '#3b2011', '#cf9560'],
    blond: ['#dcb56a', '#90652b', '#fbe9b8'], roux: ['#b4491f', '#5f1e0a', '#f0935a'], platine: ['#d9dce4', '#8a92a8', '#ffffff'],
    rouge: ['#a0141d', '#4c050b', '#ea5a50'], nuit: ['#1c2a52', '#0b1127', '#6d8fd6']
  };
  const K = .00163, Y0 = 1.553, RAD = Math.PI / 180;
  const peau = c => PEAUX[c.peau] || PEAUX.peche, teinte = c => TEINTES[c.teinte] || TEINTES.noir, a = (c, n) => (c.acc || []).indexOf(n) >= 0;
  const monde = p => [p[0] * K, Y0 + (258 - p[1]) * K, p[2] * K];

  /* ---------- crâne ---------- */
  // y, demi-largeur (contour de l'avatar), profondeur devant, derrière
  const CRANE = [[76.5, 3, 3, 3], [79, 20, 22, 24], [87, 38, 42, 46], [101, 53, 59, 64], [122, 62, 69, 75], [146, 64, 72, 78], [166, 63.5, 71, 76], [184, 62, 71.5, 71], [198, 59.5, 72, 63], [210, 56, 71.5, 54], [221, 51.5, 70.5, 45], [232, 43, 69, 34], [242, 33, 66.5, 22], [250, 22, 63, 8], [256, 11, 56, -8], [258, 2, 46, -24]];
  const coupeA = (y, fem) => {
    let i = 0; while (i < CRANE.length - 2 && y > CRANE[i + 1][0]) i++;
    const p = CRANE[i], q = CRANE[i + 1], k = Math.max(0, Math.min(1, (y - p[0]) / (q[0] - p[0]))), r = [1, 2, 3].map(n => p[n] + (q[n] - p[n]) * k);
    if (fem && y > 195) r[0] *= 1 - .10 * Math.min(1, (y - 195) / 40);
    return r;
  };
  // point à l'angle th (0 : devant, positif vers la gauche du joueur), hauteur y, à la distance d de la peau
  const EXP = 2.25;
  const pt = (th, y, d, fem) => {
    const r = coupeA(y, fem), s = Math.sin(th), c = Math.cos(th), n = Math.pow(Math.pow(Math.abs(s), EXP) + Math.pow(Math.abs(c), EXP), -1 / EXP), haut = Math.max(0, (150 - y) / 74), e = d * Math.sqrt(Math.max(.1, 1 - haut * haut * .9)); // l'épaisseur suit l'arrondi du crâne
    return [(r[0] + e) * s * n, y - d * haut, ((c > 0 ? r[1] : r[2]) + e) * c * n];
  };
  // cheveux qui tombent : sous les joues, ils ne rentrent pas dans le cou
  const tombe = (th, y, d) => { const p = pt(th, Math.min(y, 186), d); if (y > 186) p[1] = y; return p; };

  // lisière des cheveux selon l'angle, en degrés depuis le devant
  const LISIERE = [[0, 110], [30, 111], [46, 122], [58, 146], [70, 172], [79, 174], [84, 150], [100, 152], [112, 188], [132, 212], [180, 216]];
  const lisiere = th => { const d = Math.abs(th) / RAD; let i = 0; while (i < LISIERE.length - 2 && d > LISIERE[i + 1][0]) i++; const p = LISIERE[i], q = LISIERE[i + 1]; return p[1] + (q[1] - p[1]) * Math.min(1, Math.max(0, (d - p[0]) / (q[0] - p[0]))); };

  /* ---------- visage peint ---------- */
  const VUE = [118, 66, 164, 202], cache = {}; // fenêtre du visage dans le dessin de l'avatar
  function visage(cfg, humeur, fn) {
    if (!S.Avatar) return;
    let cle; try { cle = S.Avatar.cle(cfg) + '|' + humeur; } catch (e) { return; }
    const e = cache[cle]; if (e) { if (e.pret) fn(e.im); else e.att.push(fn); return; }
    try {
      const doc = new DOMParser().parseFromString(S.Avatar.svg(cfg, { mood: humeur }), 'image/svg+xml'), svg = doc.documentElement, tete = svg.lastElementChild;
      const l = Array.from(tete.children), i0 = (tete.querySelectorAll('[data-bord]').forEach(n => n.remove()), l.findIndex(n => n.tagName === 'clipPath')), d = l[i0].firstElementChild.getAttribute('d');
      const i1 = l.findIndex((n, i) => i > i0 + 1 && n.getAttribute('d') === d && n.getAttribute('fill') === 'none'); // le contour ; après lui viennent les cheveux
      if (i0 < 0 || i1 < 0) return;
      let dedans = ''; const xs = new XMLSerializer(); l.slice(i0 + 2, i1).forEach((n, i) => { if (!i) n.removeAttribute('clip-path'); // la peau déborde du contour, les yeux non
        dedans += xs.serializeToString(n); });
      const im = new Image(), o = cache[cle] = { im: im, pret: false, att: [fn] };
      im.onload = () => { o.pret = true; o.att.forEach(f => f(im)); o.att = []; };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + VUE.join(' ') + '" width="' + VUE[2] * 3 + '" height="' + VUE[3] * 3 + '">' + dedans + '</svg>');
    } catch (err) { console.warn('Visage', err); }
  }
  // la zone (0, 0, w, h) reçoit la fenêtre VUE
  function peindre(g, w, h, cfg, im) {
    const P = peau(cfg); g.save(); g.fillStyle = P[0]; g.fillRect(0, 0, w, h); g.scale(w / VUE[2], h / VUE[3]); g.translate(-VUE[0], -VUE[1]);
    g.fillStyle = P[1]; g.fillRect(VUE[0], 60, 33, 150); g.fillRect(VUE[0], 60, VUE[2], 48);
    g.beginPath(); g.moveTo(118, 200); g.lineTo(158, 208); g.lineTo(176, 240); g.lineTo(203, 255); g.lineTo(228, 246); g.lineTo(250, 226); g.lineTo(282, 214); g.lineTo(282, 268); g.lineTo(118, 268); g.fill();
    if (im) g.drawImage(im, VUE[0], VUE[1], VUE[2], VUE[3]);
    else { g.fillStyle = '#0d0e12'; [174, 234].forEach(x => { g.fillRect(x - 17, 168, 34, 6); g.fillRect(x - 5, 170, 10, 14); }); g.fillRect(190, 226, 30, 4); }
    g.restore();
  }
  // coordonnées de texture d'un point du visage : à plat devant, déroulé sur les côtés
  function plan(th, y, fem) {
    const L = 48 * RAD, b = Math.abs(th), g = b < L ? Math.sin(b) : Math.sin(L) + (b - L) * Math.cos(L), n = Math.pow(Math.pow(Math.abs(Math.sin(Math.min(b, L))), EXP) + Math.pow(Math.cos(Math.min(b, L)), EXP), -1 / EXP);
    const x = 200 + (th < 0 ? -1 : 1) * Math.min(79, coupeA(y, fem)[0] * g * n);
    return [(x - VUE[0]) / VUE[2], (y - VUE[1]) / VUE[3]];
  }

  /* ---------- volume ---------- */
  function batir(q, cfg, o) {
    const T = o.T, R = o.R, E = o.enc, P = peau(cfg), H = teinte(cfg), fem = cfg.genre === 'f', B = 3, V = p => new T.Vector3(p[0], p[1], p[2]);
    /* crâne : le nez, l'arcade et les orbites sont modelés, le reste est dessiné */
    const nez = (x, y) => { const h = y < 160 ? 0 : y < 206 ? Math.pow((y - 160) / 46, 1.25) : Math.max(0, 1 - (y - 206) / 9); return (fem ? 9 : 11.5) * h * Math.exp(-Math.pow((x - 2) / (6 + h * 3.5), 2)); };
    const relief = (x, y) => nez(x, y) - 1 * Math.exp(-Math.pow((y - 174) / 11, 2)) * Math.exp(-Math.pow((Math.abs(x) - 30) / 15, 2)) + 2.2 * Math.exp(-Math.pow((y - 226) / 9, 2)) * Math.exp(-Math.pow(x / 14, 2)) + 2 * Math.exp(-Math.pow((y - 247) / 7, 2)) * Math.exp(-Math.pow(x / 13, 2));
    const YS = [76.5, 79, 87, 101, 122, 146, 160, 168, 176, 186, 196, 203, 207, 211, 216, 222, 229, 236, 243, 250, 256, 258], SEG = 34;
    const ang = i => { const t = i / SEG * 2 - 1; return Math.PI * (t < 0 ? -1 : 1) * Math.pow(Math.abs(t), 1.45); };
    const uv = o.uv, ev = E('visage');
    q.grille(YS.length, SEG, (j, i) => { const th = ang(i), p = pt(th, YS[j], 0, fem); if (Math.abs(th) < 1.3) p[2] += relief(p[0], YS[j]); return monde(p); }, { bone: B, centre: monde([0, 160, 0]), uv: (j, i) => { const t = plan(ang(i), YS[j], fem); return uv(t[0], t[1]); }, enc: () => ev(.5, .5) });
    [-1, 1].forEach(s => { // oreilles
      const e = monde([s * 67, 180, -4]); q.ball(e[0], e[1], e[2], 9 * K, 23 * K, 14 * K, { bone: B, color: P[0], enc: () => ev(.5, .5) }, 8);
      const c = monde([s * 74, 181, -1]); q.ball(c[0], c[1], c[2], 3 * K, 13 * K, 7 * K, { bone: B, color: P[1], enc: () => ev(.5, .5) }, 6);
      if (a(cfg, 'boucles')) { const b = monde([s * 71, 208, -2]); q.ball(b[0], b[1], b[2], 5 * K, 5.5 * K, 5 * K, { bone: B, color: '#ffdc55' }, 6); }
    });
    cheveux();
    if (a(cfg, 'bandeau')) { // par-dessus les cheveux
      const d = { afro: 9, boucles: 12, rase: 7, degrade: 6, dreads: 22 }[cfg.coupe] || 13, c = cfg.teinte === 'rouge' || cfg.teinte === 'roux' ? '#ffffff' : '#f40612', by = th => 124 + 12 * (1 - Math.cos(th)) / 2, prof = [[-9, -4], [-9, 0], [0, 1.5], [9, 0], [9, -4]];
      q.grille(5, 28, (j, i) => { const th = i / 28 * 2 * Math.PI - Math.PI; return monde(pt(th, by(th) + prof[j][0], d + prof[j][1])); }, { bone: B, centre: monde([0, 130, 0]), color: c });
    }

    /* ----- cheveux ----- */
    function cheveux() {
      const mat = E('meche'), C = c => new T.Color(c), h0 = C(H[0]), h1 = C(H[1]), h2 = C(H[2]).lerp(C(H[0]), cfg.teinte === 'noir' ? .82 : 0), rnd = (x, y) => x + (y - x) * R();
      const ton = () => h0.clone().lerp(R() < .5 ? h1 : h2, R() * .22);
      // mèche en feuille le long d'un chemin ch(0..1) en pixels, largeur w ; carre : bout coupé net
      const COUPES_A = [0, .16, .4, .68, .88, 1], PROFIL = [.5, .86, 1, .72, .36, .02], POINTE = [1, 1, .92, .68, .38, .02], NET = [.6, .9, 1, 1, .98, .9];
      const COUPES_L = [0, .05, .13, .25, .42, .64, .86, 1], PROFIL_L = [.5, .8, .96, 1, 1, .84, .44, .02], NET_L = [.6, .85, .96, 1, 1, 1, .98, .9];
      const CENTRE = [0, 146, -4];
      function meche(ch, w, m) {
        m = m || {}; const c0 = m.c || ton(), lum = m.lum == null ? R() < .32 : m.lum, pr = m.long ? (m.net ? NET_L : PROFIL_L) : m.net ? NET : m.pointe ? POINTE : PROFIL, d = new T.Vector3(), n = new T.Vector3(), l = new T.Vector3();
        const CA = m.long ? COUPES_L : COUPES_A, j0 = m.long ? 2 : 1, pts = CA.map(ch), cols = CA.map((k, j) => j < 1 ? c0.clone().lerp(h1, .75) : lum && (j === j0 || j === j0 + 1) ? c0.clone().lerp(h2, j > j0 ? .5 : .3) : c0);
        const rings = pts.map((p, j) => {
          const u = pts[Math.max(0, j - 1)], v = pts[Math.min(pts.length - 1, j + 1)]; d.set(v[0] - u[0], u[1] - v[1], v[2] - u[2]).normalize();
          const ce = m.centre || CENTRE; n.set(p[0] - ce[0], ce[1] - p[1], p[2] - ce[2]); if (p[1] > ce[1]) n.y *= .25; n.addScaledVector(d, -n.dot(d)); if (n.lengthSq() < 1e-4) n.set(0, 0, -1); n.normalize(); l.crossVectors(d, n).normalize();
          const e = w * pr[j] * K, f = e * (m.ep || .42); return { c: monde(p), u: [l.x * e, l.y * e, l.z * e], v: [n.x * f, n.y * f, n.z * f] };
        });
        q.rings(rings, 6, { bone: B, cols: cols, color: c0, enc: mat });
      }
      // calotte : suit le crâne à la distance d, rentre dans la peau à la lisière
      function calotte(d, coul, lis, raies) {
        const F = lis || lisiere, M = 9, N = 32; q.grille(M + 1, N, (j, i) => { const th = i / N * 2 * Math.PI - Math.PI, s = j / M, y = 77 + (F(th) - 77) * Math.pow(s, .85); return monde(pt(th, y, j === M ? -5 : (typeof d === 'function' ? d(th, s) : d) * (j === M - 1 ? .7 : 1) + (raies ? raies * (i & 1) : 0))); }, { bone: B, centre: monde([0, 140, 0]), color: coul || H[1], enc: (j, i) => mat(i / N * 3 % 1, .35 + .6 * (1 - j / M)) });
      }
      // sème n mèches sur le cuir chevelu
      function semis(n, f, y0, ex) { for (let i = 0; i < n; i++) { const th = ((i * 2.39996 + R() * .5) % (2 * Math.PI)) - Math.PI, l = lisiere(th), y = (y0 || 82) + (212 - (y0 || 82)) * Math.pow((i + .5) / n, ex || .85); if (y < l - 5) f(th, y, l); } }
      // mèche plaquée puis décollée : de (th, y) à (th + dt, y + L), distance d0 -> d1
      const file = (th, y, dt, L, d0, d1, w, m) => { const p = (m && m.p) || 1.7, on = (m && m.onde) || 0, f = R() * 6; meche(k => tombe(th + dt * Math.pow(k, (m && m.q) || 1.4) + on * Math.sin(k * 7 + f) * k, y + L * k, d0 + (d1 - d0) * Math.pow(k, p)), w, L > 90 ? Object.assign({ long: 1 }, m) : m); };
      // frange : n mèches de l'angle -s à s, pointes à la hauteur bas(i, x)
      const frange = (n, s, y, bas, w, dt, m) => { for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, th = x * s * RAD, b = bas(i, x); file(th * .72, y + 5 * Math.abs(x), th * .28 + dt * (.6 + R() * .8), b - y, 9, 8 + rnd(0, 4), w * rnd(.85, 1.15), Object.assign({ p: .8 }, m)); } };
      const boule = (p, r, c) => { const m = monde(p); q.ball(m[0], m[1], m[2], r * K, r * K * .94, r * K, { bone: B, color: c || ton(), enc: mat }, 8); };
      const corde = (ch, r, n) => { const p = []; for (let i = 0; i <= n; i++) { const m = monde(ch(i / n)); m.push(r * K * (i === n ? .35 : i & 1 ? 1.06 : .84)); p.push(m); } q.tube(p, 6, { bone: B, color: H[0], cols: p.map((_, i) => i & 1 ? h0 : h1.clone().lerp(h0, .3)), enc: mat }); };
      // chevelure en bataille : des mèches couchées en tuiles couvrent le crâne, puis de grandes pointes dressées en sortent
      const tuiles = (n, L, w, lev) => { for (let i = 0; i < n; i++) { // en rangs décalés, du sommet vers la nuque
        const u = (i + .5) / n, y = 78 + 118 * Math.pow(u, 1.25), th = ((i * 2.39996 + rnd(-.12, .12)) % 6.2832) - Math.PI, l = lisiere(th), ha = Math.min(1, (y - 76) / 62); if (y > l - 9 || (Math.abs(th) < .8 && y > 96)) continue;
        file(th, y, rnd(-.26, .26), Math.min(L * (.5 + .6 * ha) * rnd(.85, 1.2), l + 22 - y), 9, 11 + lev * (1.15 - .75 * ha) * rnd(.6, 1.3), w * rnd(.8, 1.2), { p: 2, pointe: true }); } };
      const pique = (n, L, w, bas) => semis(n, (th, y) => {
        if (y > (bas || 300) || (Math.abs(th) < 46 * RAD && y > 98)) return;
        const l = L * rnd(.7, 1.25), t0 = th + rnd(-.1, .1), bo = Math.min(1, Math.max(0, (y - 84) / 90)), le = .86 - .34 * bo, tb = .5 + .4 * bo, a = pt(t0, y, 4), b = pt(t0 + rnd(-.12, .12), y + 9, 4), n0 = V([a[0], (a[1] - 138) * 1.05, a[2] + 6]).normalize(), t = V([b[0] - a[0], b[1] - a[1], b[2] - a[2]]).normalize(); // dressées sur le dessus, couchées vers la nuque
        const c = [a[0] + n0.x * l * .62, a[1] + n0.y * l * .62, a[2] + n0.z * l * .62], e = [a[0] + n0.x * l * le + t.x * l * tb, a[1] + n0.y * l * le + t.y * l * tb, a[2] + n0.z * l * le + t.z * l * tb];
        meche(k => [0, 1, 2].map(i => (1 - k) * (1 - k) * a[i] + 2 * k * (1 - k) * c[i] + k * k * e[i]), w * rnd(.7, 1.2), { pointe: true, ep: .55 });
      }, 77.5, 1.1);
      switch (cfg.coupe) {
        case 'epis': calotte(9); tuiles(96, 50, 13.5, 16); pique(64, 46, 11.5); frange(13, 52, 90, i => (i & 1 ? 145 : 163) + rnd(-7, 6), 8, .16); break;
        case 'courte': calotte(9); tuiles(92, 54, 14.5, 15); pique(50, 44, 12); frange(8, 56, 88, (i, x) => 134 + 34 * (x + 1) / 2 + rnd(-5, 5), 12.5, .42); break;
        case 'rideau': {
          calotte(10);
          for (let i = 0; i < 30; i++) { const s = i & 1 ? 1 : -1, k = (i >> 1) / 14, th = s * (62 + 116 * k) * RAD; file(s * (8 + 150 * k) * RAD, 80 + 4 * R(), th - s * (8 + 150 * k) * RAD, rnd(118, 142), 10, rnd(15, 24), 13, { onde: .02, q: .7 }); }
          for (let i = 0; i < 12; i++) { const s = i & 1 ? 1 : -1, k = (i >> 1) / 5; file(s * 4 * RAD, 82 + 3 * k, s * (46 + 26 * k) * RAD, 78 + 44 * k + rnd(-6, 6), 10, 11 + 5 * k, 10.5, { p: .7, q: .62 }); } break;
        }
        case 'degrade': calotte(3); pique(150, 32, 11.5, 106); frange(9, 44, 90, () => 106 + rnd(-4, 6), 9, 0); break;
        case 'rase': calotte(3.2, H[0]); break;
        case 'dreads': calotte(5); for (let i = 0; i < 30; i++) { const th = (i / 30 * 2 - 1) * Math.PI, dv = Math.abs(th) / RAD, fin = dv < 48 ? rnd(116, 128) : dv < 75 ? rnd(196, 236) : rnd(226, 262); corde(k => tombe(th * (.55 + .45 * Math.min(1, k * 2)), 80 + (fin - 80) * k, 7 + (dv < 48 ? 3 : 10) * Math.sin(Math.min(1, k * 1.4) * Math.PI * .6)), 6.6, 9); } break;
        case 'tresses': calotte(4, H[0], null, 2.6); for (let i = 0; i < 16; i++) { const th = ((i + .5) / 16 * 2 - 1) * 112 * RAD + Math.PI, d = rnd(8, 16); corde(k => tombe(th, 150 + (rnd(318, 338) - 150) * k, 5 + d * k), 6.2, 15); } break;
        case 'boucles': calotte(18); semis(200, (th, y) => boule(pt(th, y, rnd(13, 23)), rnd(9.5, 15), R() < .16 ? h0.clone().lerp(h2, .45) : null), 77.5, 1.05); for (let i = 0; i < 9; i++) { const x = i / 4 - 1; boule(pt(x * 52 * RAD, 116 + rnd(0, 14) + 14 * Math.abs(x), 8), rnd(9, 12)); } break;
        case 'afro': calotte((th, s) => 34 - 14 * s); semis(200, (th, y) => { const f = Math.abs(th) < 50 * RAD && y > 96; boule(pt(th, y, f ? rnd(14, 24) : rnd(34, 44)), f ? 13 : rnd(16, 22), R() < .14 ? h0.clone().lerp(h2, .35) : null); }, 77.5, 1.05); break;
        case 'chignon': case 'macarons': {
          calotte(6.5, H[0], null, 1.2); const mac = cfg.coupe === 'macarons';
          for (let i = 0; i < 22; i++) { const s = i & 1 ? 1 : -1, k = (i >> 1) / 10; if (mac) file(s * 3 * RAD, 82, s * (40 + 130 * k) * RAD, 46 + 74 * Math.min(1, k * 2.2), 7, 8, 9); else { const th = s * (20 + 158 * k) * RAD, l = lisiere(th) - 8; file(th, l, 0, 84 - l, 6, 9, 9); } }
          (mac ? [[-47, 66, -12], [47, 66, -12]] : [[0, 56, -34]]).forEach(p => { boule(p, mac ? 27 : 25, h0); for (let i = 0; i < 9; i++) { const f = i / 9 * 6.283, r = mac ? 27 : 25; meche(k => { const g = f + k * 2.2, e = (.35 + .65 * k) * 1.5; return [p[0] + Math.cos(g) * Math.sin(e) * r, p[1] - Math.cos(e) * r, p[2] + Math.sin(g) * Math.sin(e) * r]; }, 8, { centre: p }); } });
          if (mac) for (let i = 0; i < 6; i++) { const s = i & 1 ? 1 : -1; file(s * (54 + 6 * (i >> 1)) * RAD, 104, s * 8 * RAD, rnd(96, 124), 7, 10, 8); } break;
        }
        case 'queue': {
          calotte(6.5, H[0], null, 1.2); const b = [16, 66, -56]; // attachée haut, elle retombe sur le côté
          for (let i = 0; i < 26; i++) { const s = i & 1 ? 1 : -1, k = (i >> 1) / 12, th = s * (34 + 145 * k) * RAD; meche(u => { const m = pt(th + (s * Math.PI - th) * .5 * u, lisiere(th) - 7 + (88 - lisiere(th)) * u, 9.5); return u < .99 ? [m[0] + (b[0] - m[0]) * u * u, m[1] + (b[1] + 8 - m[1]) * u * u, m[2] + (b[2] + 6 - m[2]) * u * u] : [b[0], b[1] + 6, b[2]]; }, 10, { net: true }); }
          for (let i = 0; i < 26; i++) { const f = i / 26 * 6.283, r = rnd(8, 26), x = Math.cos(f) * r, z = Math.sin(f) * r * .8, L = rnd(150, 235), y = rnd(-30, -12); meche(k => { const e = 1 - k; return [b[0] + 2 * e * k * 74 + k * k * 78 + x * Math.sin(Math.min(1, k * 1.5) * 1.9) + 8 * Math.sin(k * 5 + i), e * e * b[1] + 2 * e * k * (b[1] + y * 2.4) + k * k * (b[1] + L), b[2] - 2 * e * k * 40 - k * k * 30 + z * Math.sin(Math.min(1, k * 1.6) * 1.8)]; }, rnd(10, 14), { centre: [70, 150, -84], ep: .6 }); }
          const e = monde([18, 64, -58]); q.ball(e[0], e[1], e[2], 15 * K, 14 * K, 10 * K, { bone: B, color: '#f40612' }, 9);
          frange(8, 54, 92, i => (i & 1 ? 146 : 163) + rnd(-5, 4), 12, .10); [-1, 1].forEach(s => file(s * 60 * RAD, 118, s * 4 * RAD, 98, 7, 9, 8)); break;
        }
        case 'carre': case 'longue': {
          const lg = cfg.coupe === 'longue'; calotte(13, H[0]);
          for (let r = 0; r < 2; r++) for (let i = 0; i < 26; i++) { const s = i & 1 ? 1 : -1, k = ((i >> 1) + r * .5) / 12.6, th = s * (60 + 119 * k) * RAD, bas = lg ? (k < .22 ? rnd(262, 292) : rnd(312, 346)) : rnd(236, 244); const dep = k > .45 ? .97 : .8; file(th * dep, 79 + r * 4, th * (1 - dep), bas - 80, 12 + 3 * r, (lg ? 20 : 19) + 3 * r, lg ? 15 : 14, { net: !lg, onde: lg ? .055 : 0, p: .6 }); }
          if (lg) for (let i = 0; i < 12; i++) { const s = i % 3 ? 1 : -1, k = (i / 3 | 0) / 3; file(-6 * RAD, 82, (s > 0 ? 60 + 22 * k : -48 - 16 * k) * RAD, 74 + 78 * k, 11, 13, 12.5, { p: .6, q: .6 }); }
          else frange(11, 58, 86, () => rnd(152, 158), 11.5, 0, { net: true }); break;
        }
        default: calotte(9); tuiles(92, 54, 14.5, 18); pique(66, 58, 13); frange(13, 54, 88, i => (i & 1 ? 142 : 163) + rnd(-7, 6), 8.4, .06); // pics
      }
    }
  }

  S.Tetes = { batir: batir, visage: visage, peindre: peindre, peau: peau, teinte: teinte };
})(window.SHUKIK = window.SHUKIK || {});
