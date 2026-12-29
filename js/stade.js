/* =====================================================================
   SHUKIK : les tribunes, le toit et les projecteurs, dessinés à l'encre.
   Toute la structure tient dans une seule planche (bandes horizontales qui se répètent) :
   un seul maillage par tribune, donc un seul appel de dessin.

   S.Stade.creer(THREE, { Geo, cv, FT, seeded, W, L, MX, MZ, scene, publicStade })
     -> { stands: [{ g, ax, s, d }], maj(lumiere) }
   Repère d'une tribune : elle regarde vers +z, son plan avant est en z = 0, elle recule vers -z.
   ===================================================================== */
(function (S) {
  'use strict';
  const ENCRE = '#060a18', PU = 20; // la planche fait 20 unités de large
  // bandes de la planche : [haut, hauteur] en pixels sur 1024
  const B = { panneaux: [0, 128], bandeau: [136, 128], rampe: [272, 64], treillis: [344, 128], sieges: [480, 64], mur: [552, 128], toit: [688, 160], banderoles: [856, 128], uni: [996, 16] };

  function planche(g, w, h, FT, seeded) {
    const R = seeded(2026); g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
    const bande = (n, f) => { const b = B[n]; g.save(); g.beginPath(); g.rect(0, b[0] - 4, w, b[1] + 8); g.clip(); g.translate(0, b[0]); f(b[1]); g.restore(); };
    const plume = (x0, y0, x1, y1, e, c) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * e / 2, ny = dx / l * e / 2; g.fillStyle = c || ENCRE; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + dx * .4 + nx, y0 + dy * .4 + ny); g.lineTo(x1, y1); g.lineTo(x0 + dx * .4 - nx, y0 + dy * .4 - ny); g.fill(); };
    const mot = (t, x, y, px, c, bord) => { g.font = FT(px); g.textAlign = 'center'; g.textBaseline = 'middle'; if (bord) { g.lineWidth = px * .16; g.strokeStyle = bord; g.strokeText(t, x, y); } g.fillStyle = c; g.fillText(t, x, y); };
    // éclats blancs, comme sur les bandeaux des cartes
    const eclats = (x, y, l, n, c) => { for (let i = 0; i < n; i++) { const a = x + R() * l, b = y + (R() - .5) * 62, m = 20 + R() * 78, e = 5 + R() * 15; g.fillStyle = c; g.beginPath(); g.moveTo(a, b + e * .5); g.lineTo(a + m * .45, b - e); g.lineTo(a + m * .4, b - e * .2); g.lineTo(a + m, b - e * 1.5); g.lineTo(a + m * .62, b + e * .5); g.lineTo(a + m * .66, b + e * .1); g.closePath(); g.fill(); } };

    bande('panneaux', H => { // quatre panneaux de bord de terrain
      [['#0d43bd', '#fff'], ['#0a1a4a', '#fff'], ['#0d43bd', '#fff'], ['#c90d18', '#fff']].forEach((p, i) => {
        const x = i * 512; g.fillStyle = p[0]; g.fillRect(x, -4, 512, H + 8); g.fillStyle = 'rgba(0,0,20,.28)'; g.fillRect(x, H * .74, 512, H * .3);
        g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(x + 30, H + 4); g.lineTo(x + 92, -4); g.lineTo(x + 126, -4); g.lineTo(x + 64, H + 4); g.fill();
        mot('SHUKIK', x + 262, H * .53, 104, p[1], 'rgba(4,8,30,.85)'); [[60, 1], [452, -1]].forEach(k => plume(x + k[0], H * .9, x + k[0] + 34, H * .12, 13, '#fff'));
        g.fillStyle = ENCRE; g.fillRect(x - 3, -4, 6, H + 8);
      }); g.fillStyle = ENCRE; g.fillRect(0, -4, w, 11); g.fillRect(0, H - 8, w, 12); g.fillStyle = '#6f95e8'; g.fillRect(0, 7, w, 4);
    });
    bande('bandeau', H => {
      const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#2b62d8'); f.addColorStop(.25, '#1a49b6'); f.addColorStop(.72, '#143c9c'); f.addColorStop(.73, '#0c2768'); f.addColorStop(1, '#0a1f55'); g.fillStyle = f; g.fillRect(0, -4, w, H + 8);
      for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * H * .7; plume(x, y, x + 20 + R() * 60, y - 6 + R() * 4, 2, 'rgba(6,16,60,.55)'); }
      [130, 660, 1190, 1660].forEach((x, i) => { eclats(x, H * .38, 270, 9, 'rgba(120,165,255,.75)'); eclats(x, H * .38, 270, 9, '#f4f8ff'); });
      mot('SHUKIK', 540, H * .39, 78, '#fff', '#08184a'); mot('SHUKIK', 1564, H * .39, 78, '#fff', '#08184a');
      g.fillStyle = '#a9c5ff'; g.fillRect(0, 2, w, 5); g.fillStyle = ENCRE; g.fillRect(0, -4, w, 6); g.fillRect(0, H * .72, w, 4); g.fillRect(0, H - 7, w, 11);
      for (let x = 0; x < w; x += 128) { g.fillRect(x, H * .72, 3, H * .3); }
    });
    bande('rampe', H => { // garde-corps, fond transparent
      const l = (y, e, c) => { g.fillStyle = ENCRE; g.fillRect(0, y - e / 2 - 2.5, w, e + 5); g.fillStyle = c; g.fillRect(0, y - e / 2, w, e); };
      for (let x = 0; x < w; x += 64) { g.fillStyle = ENCRE; g.fillRect(x + 28, 4, 12, H + 4); g.fillStyle = '#7f93c4'; g.fillRect(x + 31, 4, 5, H + 4); } l(28, 3, '#6b7eac'); l(46, 3, '#56689a'); l(9, 7, '#c4d2f4');
    });
    bande('treillis', H => { // poutre en treillis, fond transparent
      const t = (x0, y0, x1, y1, e) => { g.strokeStyle = ENCRE; g.lineWidth = e + 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = '#46567f'; g.lineWidth = e; g.stroke(); g.strokeStyle = '#7f91bd'; g.lineWidth = e * .3; g.beginPath(); g.moveTo(x0 - 2, y0); g.lineTo(x1 - 2, y1); g.stroke(); };
      for (let x = 0; x < w; x += 128) { t(x, 12, x + 64, H - 12, 7); t(x + 64, H - 12, x + 128, 12, 7); t(x + 64, 12, x + 64, H - 12, 5); } t(-20, 12, w + 20, 12, 13); t(-20, H - 12, w + 20, H - 12, 13);
    });
    bande('sieges', H => {
      g.fillStyle = '#0a1330'; g.fillRect(0, -4, w, H + 8); const p = w / 32;
      for (let i = 0; i < 32; i++) { const x = i * p; g.fillStyle = ENCRE; g.beginPath(); g.moveTo(x + 5, H + 4); g.lineTo(x + 6, 12); g.quadraticCurveTo(x + p / 2, -4, x + p - 6, 12); g.lineTo(x + p - 5, H + 4); g.fill(); g.fillStyle = i % 7 === 3 ? '#1d3f98' : '#234cb0'; g.beginPath(); g.moveTo(x + 10, H + 4); g.lineTo(x + 11, 16); g.quadraticCurveTo(x + p / 2, 2, x + p - 11, 16); g.lineTo(x + p - 10, H + 4); g.fill(); g.fillStyle = '#142e74'; g.fillRect(x + p * .6, 14, p * .2, H); plume(x + 18, 18, x + p * .5, 14, 4, '#7ea2f2'); }
    });
    bande('mur', H => { // coursive : piliers, ouvertures chaudes, rampes de néons
      g.fillStyle = '#0d1734'; g.fillRect(0, -4, w, H + 8); for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * H; plume(x, y, x + 6 + R() * 10, y + 18 + R() * 20, 1.6, 'rgba(2,5,18,.6)'); }
      for (let x = 0; x < w; x += 256) { g.fillStyle = '#1b2a55'; g.fillRect(x, -4, 30, H + 8); g.fillStyle = ENCRE; g.fillRect(x + 30, -4, 9, H + 8); g.fillRect(x - 3, -4, 4, H + 8); const f = g.createLinearGradient(0, 10, 0, H); f.addColorStop(0, 'rgba(255,196,110,.55)'); f.addColorStop(.5, 'rgba(190,110,50,.16)'); f.addColorStop(1, 'rgba(120,60,40,0)'); g.fillStyle = f; g.fillRect(x + 70, 8, 150, H); g.fillStyle = '#fff3d2'; [78, 152].forEach(k => { g.fillRect(x + k, 16, 62, 9); }); g.fillStyle = '#ffb657'; [78, 152].forEach(k => { g.fillRect(x + k - 3, 25, 68, 4); }); }
      g.fillStyle = ENCRE; g.fillRect(0, -4, w, 9);
    });
    bande('toit', H => { // verrière : le ciel passe entre les pannes ; seul le fond du toit, au-dessus des gradins, reste plein
      const plein = H * .74; g.fillStyle = '#1a2645'; g.fillRect(0, plein, w, H); for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#162040' : '#1d2a4c'; g.fillRect(x, plein, 32, H); g.fillStyle = 'rgba(5,9,24,.85)'; g.fillRect(x, plein, 2.5, H); }
      for (let i = 0; i < 160; i++) { const x = R() * w, y = plein + R() * H * .26; plume(x, y, x + 3, y + 10 + R() * 20, 2.2, 'rgba(4,8,22,.75)'); }
      for (let x = 0; x < w; x += 256) { g.fillStyle = ENCRE; g.fillRect(x, -4, 26, plein + 6); g.fillStyle = '#33426b'; g.fillRect(x + 6, -4, 9, plein + 6); } // chevrons
      for (let k = 0; k < 4; k++) { const y = 6 + k * 36; g.fillStyle = ENCRE; g.fillRect(0, y - 3, w, 13); g.fillStyle = '#55669a'; g.fillRect(0, y, w, 5); }
    });
    bande('banderoles', H => {
      [['#f2f5fd', '#0d2f8c', 'SHUKIK'], ['#0d3fb0', '#ffffff', 'ALLEZ LES BLEUS'], ['#f2f5fd', '#14182a', 'ALLEZ LES BLANCS'], ['#c90d18', '#ffffff', 'SHUKIK']].forEach((p, i) => {
        const x = i * 512; g.fillStyle = ENCRE; g.fillRect(x, -4, 512, H + 8); g.fillStyle = p[0]; g.beginPath(); g.moveTo(x + 8, 8); g.quadraticCurveTo(x + 256, 14, x + 504, 8); g.lineTo(x + 502, H - 10); g.quadraticCurveTo(x + 256, H - 3, x + 10, H - 9); g.fill();
        for (let k = 0; k < 9; k++) { const a = x + 30 + k * 54 + R() * 14; plume(a, 9, a + 8, 34 + R() * 30, 5, 'rgba(10,18,60,.35)'); plume(a + 20, H - 9, a + 16, H - 40 - R() * 24, 5, 'rgba(10,18,60,.30)'); }
        mot(p[2], x + 256, H * .54, p[2].length > 8 ? 66 : 96, p[1]);
      });
    });
    g.fillStyle = '#fff'; g.fillRect(0, B.uni[0] - 8, w, B.uni[1] + 20);
  }

  function creer(T, o) {
    const W = o.W, L = o.L, MX = o.MX, MZ = o.MZ, stands = [];
    const tex = o.cv(2048, 1024, (g, w, h) => planche(g, w, h, o.FT, o.seeded), { font: true }); tex.wrapS = T.RepeatWrapping;
    const mat = new T.MeshBasicMaterial({ map: tex, vertexColors: true, side: T.DoubleSide, alphaTest: .5 });
    const V = (n, k) => 1 - (B[n][0] + B[n][1] * (1 - k)) / 1024; // k : 0 bas de la bande, 1 haut
    // halo rond et grande étoile à huit branches
    const halo = o.cv(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,246,1)'); r.addColorStop(.20, 'rgba(255,240,196,1)'); r.addColorStop(.34, 'rgba(255,176,82,.62)'); r.addColorStop(.62, 'rgba(255,128,38,.16)'); r.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const etoile = o.cv(256, 256, g => {
      const r = g.createRadialGradient(128, 128, 2, 128, 128, 120); r.addColorStop(0, 'rgba(255,250,228,1)'); r.addColorStop(.10, 'rgba(255,214,140,.85)'); r.addColorStop(.3, 'rgba(255,150,60,.30)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .12, l = i % 3 === 0 ? 124 : i % 3 === 1 ? 66 : 88, e = i % 3 === 0 ? 4.2 : 2.2; g.save(); g.rotate(a); const f = g.createLinearGradient(0, 0, l, 0); f.addColorStop(0, 'rgba(255,250,225,1)'); f.addColorStop(.5, 'rgba(255,206,130,.8)'); f.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, -e); g.lineTo(l, 0); g.lineTo(0, e); g.fill(); g.restore(); }
    });
    const pts = (m, t) => new T.PointsMaterial({ map: m, size: t, transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: 0xffe6bd });
    const mAmpoule = pts(halo, 1.9), mEtoile = pts(etoile, 13), mNeon = pts(halo, 2.4); mNeon.color.set(0xb98a50);

    // profil : trois étages, le premier rang de chacun, le pas en profondeur et en hauteur
    const BAS = { d: 1.35, y: 1.25, n: 8, pd: .98, py: .62 }, MIL = { d: 8.3, y: 9.35, n: 7, pd: .95, py: .74 }, HAUT = { d: 14.4, y: 17.2 };
    const R = o.seeded(31415), rnd = (a, b) => a + (b - a) * R(), allee = x => Math.abs((x + 203) % 14 - 7) < .52;

    [['x', L / 2 + MZ, W / 2 + MX, 1], ['x', L / 2 + MZ, W / 2 + MX, -1], ['z', W / 2 + MX, L / 2 + MZ, -1], ['z', W / 2 + MX, L / 2 + MZ, 1]].forEach((s, si) => {
      const h = s[1], g = new T.Group(), q = new o.Geo();
      // bande horizontale entre deux profils, coins en onglet ; k0, k1 : portion de la bande du dessin
      const seg = (d0, y0, d1, y1, n, c, k0, k1, u) => { const a = h + d0, b = h + d1, v0 = V(n, k0 == null ? 0 : k0), v1 = V(n, k1 == null ? 1 : k1), du = u || 0; q.quad([-a, y0, -d0], [a, y0, -d0], [b, y1, -d1], [-b, y1, -d1], c || '#fff', [[-a / PU + du, v0], [a / PU + du, v0], [b / PU + du, v1], [-b / PU + du, v1]]); };
      const uni = (d0, y0, d1, y1, c) => seg(d0, y0, d1, y1, 'uni', c, .5, .5);
      const plat = (p0, p1, p2, p3, n, c, u0, u1) => q.quad(p0, p1, p2, p3, c, [[u0, V(n, 0)], [u1, V(n, 0)], [u1, V(n, 1)], [u0, V(n, 1)]]);
      const teinte = k => { const v = Math.round(255 * k); return '#' + [v * .92, v * .95, Math.min(255, v * 1.08)].map(e => Math.round(e).toString(16).padStart(2, '0')).join(''); };

      // panneaux et coursive du bas
      seg(0, 0, 0, 1.25, 'panneaux', '#ffffff', 0, 1, si * .25); uni(0, 1.25, .95, 1.2, '#1b2647');
      const gradins = (E, l0, l1) => { // sièges devant chaque rang, marche derrière, escaliers
        for (let r = 0; r < E.n; r++) {
          const d = E.d + r * E.pd, y = E.y + r * E.py, k = l0 + (l1 - l0) * r / (E.n - 1), sd = d - .30;
          seg(sd, y - .32, sd - .02, y + .30, 'sieges', teinte(k)); uni(sd, y + .02, sd + E.pd, y + E.py - .31, k > .6 ? '#0c1531' : '#080e24');
          const hx = h + d; for (let x = Math.ceil((-hx + 1) / 14) * 14 - 0; x < hx; x += 14) { const c = teinte(k * .42); [0].forEach(() => { q.quad([x - .5, y - .32, -sd + .03], [x + .5, y - .32, -sd + .03], [x + .5, y + .06, -sd + .03], [x - .5, y + .06, -sd + .03], c, [0, 0, 0, 0].map(() => [.5, V('uni', .5)])); q.quad([x - .5, y + .06, -sd + .035], [x + .5, y + .06, -sd + .035], [x + .5, y + .14, -sd + .03], [x - .5, y + .14, -sd + .03], teinte(k * .9), [0, 0, 0, 0].map(() => [.5, V('uni', .5)])); }); }
        }
      };
      gradins(BAS, .95, .62); gradins(MIL, .62, .42);
      seg(.92, 1.2, .92, 2.0, 'rampe', '#ffffff');
      // coursive entre le bas et le milieu, plafond, bandeau
      seg(9.0, 6.1, 9.0, 8.2, 'mur', '#ffffff'); uni(9.0, 8.2, 7.5, 7.5, '#0a1126');
      seg(7.5, 7.35, 7.5, 8.95, 'bandeau', '#ffffff'); seg(7.55, 8.95, 7.55, 9.7, 'rampe', '#c6d0ea');
      uni(7.5, 8.95, 8.1, 8.98, '#131c3a');
      // coursive entre le milieu et le haut
      seg(15.0, 14.2, 15.0, 16.0, 'mur', '#b9c2dc'); uni(15.0, 16.0, 13.6, 15.4, '#080e20');
      seg(13.6, 15.25, 13.6, 16.75, 'bandeau', '#c9d3ee', 0, 1, .5); seg(13.65, 16.75, 13.65, 17.4, 'rampe', '#8f9cc0'); uni(13.6, 16.75, 21.4, 23.4, '#070c1c');
      // fente de ciel, poteaux, toit
      uni(21.4, 23.4, 21.4, 24.1, '#0a1024'); seg(21.35, 24.1, 21.35, 24.8, 'rampe', '#5d6a92');
      const hp = h + 21.3; for (let x = -Math.floor(hp / 7) * 7; x <= hp; x += 7) plat([x - .3, 23.4, -21.3], [x + .3, 23.4, -21.3], [x + .3, 28, -21.3], [x - .3, 28, -21.3], 'uni', '#0b1228', .5, .5);
      seg(22, 27.4, 5.2, 31.6, 'toit', '#ffffff'); uni(22, 27.4, 22, 27.9, '#1a2340');
      const ht = h + 6; for (let x = -Math.floor((ht + 9) / 7) * 7 + 3.5; x <= ht + 9; x += 7) { // fermes en treillis, dans la profondeur
        const da = Math.max(5.4, Math.abs(x) - h + .3), t = d => 31.55 - (d - 5.2) * .25; if (da > 20) continue;
        q.quad([x, t(da) - 1.7, -da], [x, t(21) - .9, -21], [x, t(21) + .1, -21], [x, t(da), -da], '#aab6d6', [[0, V('treillis', 0)], [(21 - da) / 13, V('treillis', 0)], [(21 - da) / 13, V('treillis', 1)], [0, V('treillis', 1)]]);
      }
      seg(5.15, 30.5, 5.15, 32.7, 'treillis', '#dbe3f8'); seg(6.6, 30.1, 6.6, 31.3, 'treillis', '#8b98bd'); uni(5.15, 30.5, 6.6, 30.1, '#131b36');
      // banderoles accrochées aux garde-corps
      const pose = (x, d, y, l, i, c) => plat([x - l / 2, y, -d], [x + l / 2, y, -d], [x + l / 2, y + l * .20, -d], [x - l / 2, y + l * .20, -d], 'banderoles', c, i / 4 + .001, (i + 1) / 4 - .001);
      const campDe = x => (s[0] === 'z' ? (s[3] < 0 ? 1 : 0) : (x * s[3] > 0 ? 0 : 1));
      for (let x = -h + 5, i = si; x < h - 3; x += 9.6 + rnd(0, 3), i++) pose(x, .88, 1.16, 4.4, i % 3 === 0 ? 0 : campDe(x) ? 1 : 2, '#ffffff');
      for (let x = -h + 1, i = si; x < h + 4; x += 12 + rnd(0, 5), i++) pose(x, 7.46, 8.72, 5, i % 3 === 0 ? 3 : campDe(x) ? 1 : 0, '#c9d2ea');
      const m = new T.Mesh(q.build(), mat); m.frustumCulled = false; g.add(m);

      // public : les blancs derrière le but des blancs, les bleus en face, moitié-moitié sur les côtés
      if (o.publicStade) {
        const places = [], rang = (E, l0, l1) => { for (let r = 0; r < E.n; r++) { const d = E.d + r * E.pd, hw = h + d - .5; for (let x = -hw + (r % 2) * .3; x <= hw; x += .61) { const al = ((x % 14) + 14) % 14; if (al < .75 || al > 13.25 || R() < .02) continue; places.push({ x: x, y: E.y + r * E.py - .22, z: -d, camp: campDe(x + rnd(-1.5, 1.5)), ombre: l0 + (l1 - l0) * r / (E.n - 1) }); } } };
        rang(BAS, 1, .68); rang(MIL, .60, .36); g.add(o.publicStade.gradin(places));
        const l = []; for (let k = 0; k < 3; k++) { // tout en haut : des bandes de foule serrée
          const d0 = HAUT.d + k * 2.25, y0 = HAUT.y + k * 1.95 - .3, d1 = d0 + 1.5, y1 = y0 + 2.75, a = h + d0, b = h + d1, dec = k * .37 + si * .21, u = x => x / 36 + dec, om = [.40 - k * .08, .30 - k * .07];
          (s[0] === 'z' ? [[-1, 1]] : [[-1, 0], [0, 1]]).forEach(e => l.push({ a: [e[0] * a, y0, -d0], b: [e[1] * a, y0, -d0], c: [e[1] * b, y1, -d1], d: [e[0] * b, y1, -d1], camp: campDe(e[0] + e[1] || .1), ombre: om, u0: u(e[0] * a), u1: u(e[1] * a), u2: u(e[0] * b), u3: u(e[1] * b), v: [k / 3, (k + 1) / 3] }));
        }
        g.add(o.publicStade.bande(l));
      }
      // projecteurs : chapelet d'ampoules, quelques grandes étoiles, néons des coursives
      const nuage = (l, mt) => { const a = new T.BufferGeometry(); a.setAttribute('position', new T.Float32BufferAttribute(l, 3)); const p = new T.Points(a, mt); p.frustumCulled = false; p.renderOrder = 5; g.add(p); };
      const am = [], et = [], ne = []; for (let x = -h - 4.4; x <= h + 4.4; x += 1.15) am.push(x, 31.0, -5.0);
      for (let x = -h + 3 + si * 1.7; x < h + 3; x += s[0] === 'x' ? 17 : 14) et.push(x, 31.0, -4.9);
      for (let x = -h - 8; x < h + 8; x += 2.56) { ne.push(x, 7.86, -8.7); if (Math.abs(x * 2) % 3 < 1.6) ne.push(x, 15.75, -14.7); }
      nuage(am, mAmpoule); nuage(et, mEtoile); nuage(ne, mNeon);

      if (s[0] === 'x') { g.position.x = s[3] * s[2]; g.rotation.y = s[3] > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else { g.position.z = s[3] * s[2]; g.rotation.y = s[3] < 0 ? 0 : Math.PI; }
      o.scene.add(g); stands.push({ g: g, ax: s[0], s: s[3], d: s[2] });
    });
    return { stands: stands, maj(lum) { mat.color.setScalar(.45 + .55 * lum); } };
  }
  S.Stade = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
