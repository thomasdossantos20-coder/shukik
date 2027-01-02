/* =====================================================================
   SHUKIK : les tribunes, le toit et les projecteurs, dessinés à l'encre.
   Toute la structure tient dans une seule planche (bandes horizontales qui se répètent) :
   un seul maillage par tribune. Tout ce qui se répète en volume (lampes, néons, fermes du toit,
   entrées des gradins, sièges des bancs) est instancié : un appel de dessin par famille.

   S.Stade.creer(THREE, { Geo, cv, FT, seeded, W, L, MX, MZ, scene, publicStade })
     -> { stands: [{ g, ax, s, d }], projecteurs: [{ x, y, z, dx, dy, dz }], maj(lumiere), niveau(0 tout .. 3 au plus léger) }
   Ce qui éclaire porte material.userData.eclat : js/rendu.js le multiplie pour le halo.
   projecteurs : les grandes rampes du toit, en coordonnées monde, direction vers le terrain.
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
    bande('toit', H => { // sous-face pleine : tôle nervurée, pannes, et la lueur des rampes près du bord (en haut de la bande)
      const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#5a5a66'); f.addColorStop(.10, '#34476f'); f.addColorStop(.45, '#1c2b50'); f.addColorStop(1, '#0c1530'); g.fillStyle = f; g.fillRect(0, -4, w, H + 8);
      for (let x = 0; x < w; x += 32) { if ((x / 32) % 2) { g.fillStyle = 'rgba(4,9,28,.20)'; g.fillRect(x, -4, 32, H + 8); } g.fillStyle = 'rgba(4,8,24,.75)'; g.fillRect(x, -4, 2.5, H + 8); g.fillStyle = 'rgba(150,180,235,.16)'; g.fillRect(x + 3, -4, 2, H + 8); }
      for (let i = 0; i < 220; i++) { const x = R() * w, y = R() * H; plume(x, y, x + 3, y + 8 + R() * 22, 2, 'rgba(3,6,20,.5)'); }
      for (let k = 0; k < 5; k++) { const y = 10 + k * 32; g.fillStyle = ENCRE; g.fillRect(0, y - 2, w, 9); g.fillStyle = ['#8b93ad', '#5d6e9b', '#43547f', '#303f66', '#22304f'][k]; g.fillRect(0, y, w, 3.5); }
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
    mat.onBeforeCompile = s => { // vu du ciel (plateau), le toit s'efface : il ne cache jamais les gradins
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (!gl_FrontFacing && vMapUv.y < ' + (1 - B.toit[0] / 1024).toFixed(5) + ' && vMapUv.y > ' + (1 - (B.toit[0] + B.toit[1]) / 1024).toFixed(5) + ') discard;');
    };
    // ce qui éclaire. Le plateau baisse les panneaux par uLum, jamais par material.color : celle-ci appartient à rendu.js
    const uLum = { value: 1 }, mPanneau = new T.MeshBasicMaterial({ map: tex }), mLampe = new T.MeshBasicMaterial({ color: '#fff3da' }), mTube = new T.MeshBasicMaterial({ color: '#ffdca0' });
    mPanneau.userData.eclat = 1.8; mLampe.userData.eclat = 4.5; mTube.userData.eclat = 2.5;
    mPanneau.onBeforeCompile = s => { s.uniforms.uLum = uLum; s.fragmentShader = 'uniform float uLum;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= uLum;'); };
    const V = (n, k) => 1 - (B[n][0] + B[n][1] * (1 - k)) / 1024; // k : 0 bas de la bande, 1 haut
    // halo rond et grande étoile à huit branches
    const halo = o.cv(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,246,1)'); r.addColorStop(.20, 'rgba(255,240,196,1)'); r.addColorStop(.34, 'rgba(255,176,82,.62)'); r.addColorStop(.62, 'rgba(255,128,38,.16)'); r.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const etoile = o.cv(256, 256, g => {
      const r = g.createRadialGradient(128, 128, 2, 128, 128, 120); r.addColorStop(0, 'rgba(255,250,228,1)'); r.addColorStop(.10, 'rgba(255,214,140,.85)'); r.addColorStop(.3, 'rgba(255,150,60,.30)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .12, l = i % 3 === 0 ? 124 : i % 3 === 1 ? 66 : 88, e = i % 3 === 0 ? 4.2 : 2.2; g.save(); g.rotate(a); const f = g.createLinearGradient(0, 0, l, 0); f.addColorStop(0, 'rgba(255,250,225,1)'); f.addColorStop(.5, 'rgba(255,206,130,.8)'); f.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, -e); g.lineTo(l, 0); g.lineTo(0, e); g.fill(); g.restore(); }
    });
    const pts = (m, t) => new T.PointsMaterial({ map: m, size: t, transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: 0xffe6bd });
    const mAmpoule = pts(halo, 1.5), mEtoile = pts(etoile, 12), mNeon = pts(halo, 2.4); mNeon.color.set(0xa87a44);

    /* volumes répétés : une forme par famille, ombrée une fois pour toutes selon sa normale (lumière venue d'en bas et de devant) */
    const uniUV = [.5, V('uni', .5)], modeler = (q, dessous) => {
      const g = q.build(), n = g.attributes.normal, c = g.attributes.color, u = g.attributes.uv; for (let i = 0; i < n.count; i++) { const k = Math.max(.22, .62 - n.getY(i) * dessous + n.getZ(i) * .22 + n.getX(i) * .10); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); u.setXY(i, uniUV[0], uniUV[1]); } return g;
    };
    const auToit = d => 31.55 - (d - 5.2) * .25, ferme = (() => { // poutre à trois membrures, arquée sous le toit
      const q = new o.Geo(), n = 8, P = k => { const d = 5.6 + k * 15.4 / n, h = .55 + 1.25 * Math.sin(Math.PI * (.12 + .80 * k / n)); return { d: d, a: auToit(d) - .12, b: auToit(d) - h }; }, c = { color: '#566489' }, f = { color: '#36436a' };
      const ligne = (x, v, r) => { const l = []; for (let k = 0; k <= n; k++) { const p = P(k); l.push([x, p[v], -p.d, r]); } q.tube(l, 4, c); };
      ligne(0, 'a', .10); ligne(-.28, 'b', .085); ligne(.28, 'b', .085);
      for (let k = 0; k < n; k++) { const p = P(k), r = P(k + 1); [-.28, .28].forEach(x => q.tube(k % 2 ? [[x, p.b, -p.d, .05], [0, r.a, -r.d, .05]] : [[0, p.a, -p.d, .05], [x, r.b, -r.d, .05]], 3, f)); }
      return modeler(q, .45);
    })();
    const entree = (() => { // entrée de gradin : murs de béton en biseau, ouverture sombre, lueur chaude
      const q = new o.Geo(), pan = (a, b, c, d, t) => q.quad(a, b, c, d, t, [uniUV, uniUV, uniUV, uniUV]), x = 1.25, y0 = -.45, y1 = 1.95, z1 = -3.1;
      pan([-x, y0, 0], [-.85, y0, 0], [-.85, y1, 0], [-x, y1, 0], '#424f78'); pan([.85, y0, 0], [x, y0, 0], [x, y1, 0], [.85, y1, 0], '#424f78'); pan([-x, y1 - .38, .01], [x, y1 - .38, .01], [x, y1, .01], [-x, y1, .01], '#5b6b9a'); // cadre
      pan([-.85, y0, -.5], [.85, y0, -.5], [.85, y1, -.5], [-.85, y1, -.5], '#150f16'); pan([-.6, .95, -.49], [.6, .95, -.49], [.6, 1.45, -.49], [-.6, 1.45, -.49], '#8a5a2c'); pan([-.45, 1.38, -.48], [.45, 1.38, -.48], [.45, 1.48, -.48], [-.45, 1.48, -.48], '#ffe3ae');
      pan([-x, y1, 0], [x, y1, 0], [x, y1 + .25, z1], [-x, y1 + .25, z1], '#3b476b'); [-1, 1].forEach(s => pan([s * x, y0, 0], [s * x, y0, z1], [s * x, y1 + .25, z1], [s * x, y1, 0], '#2a3454'));
      return q.build();
    })();
    const capot = new T.CylinderGeometry(.40, .26, .34, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.16), verre = new T.CircleGeometry(.33, 12), tube = new T.BoxGeometry(1.5, .07, .07), siege = modeler(new o.Geo().box(0, .28, 0, .46, .12, .46, '#4a78e6').box(0, .66, -.20, .46, .72, .10, '#4a78e6'), -.35);
    const mCapot = new T.MeshBasicMaterial({ color: '#1b2544', side: T.DoubleSide }), fins = []; // fins : ce que les niveaux légers retirent
    const M4 = new T.Matrix4(), _p = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3();
    const repeter = (g, geo, m, liste) => { // liste : [x, y, z, inclinaison, tour, échelle, échelle en profondeur]
      if (!liste.length) return null; const a = new T.InstancedMesh(geo, m, liste.length); liste.forEach((l, i) => a.setMatrixAt(i, M4.compose(_p.set(l[0], l[1], l[2]), _q.setFromEuler(_e.set(l[3] || 0, l[4] || 0, 0, 'YXZ')), _s.set(l[5] || 1, l[5] || 1, l[6] || l[5] || 1)))); g.add(a); return a;
    };
    const projecteurs = [];

    // profil : trois étages, le premier rang de chacun, le pas en profondeur et en hauteur
    const BAS = { d: 1.35, y: 1.25, n: 8, pd: .98, py: .62 }, MIL = { d: 8.3, y: 9.35, n: 7, pd: .95, py: .74 }, HAUT = { d: 14.4, y: 17.2 };
    const R = o.seeded(31415), rnd = (a, b) => a + (b - a) * R();

    [['x', L / 2 + MZ, W / 2 + MX, 1], ['x', L / 2 + MZ, W / 2 + MX, -1], ['z', W / 2 + MX, L / 2 + MZ, -1], ['z', W / 2 + MX, L / 2 + MZ, 1]].forEach((s, si) => {
      const h = s[1], g = new T.Group(), q = new o.Geo();
      // bande horizontale entre deux profils, coins en onglet ; k0, k1 : portion de la bande du dessin
      const seg = (d0, y0, d1, y1, n, c, k0, k1, u) => { const a = h + d0, b = h + d1, v0 = V(n, k0 == null ? 0 : k0), v1 = V(n, k1 == null ? 1 : k1), du = u || 0; q.quad([-a, y0, -d0], [a, y0, -d0], [b, y1, -d1], [-b, y1, -d1], c || '#fff', [[-a / PU + du, v0], [a / PU + du, v0], [b / PU + du, v1], [-b / PU + du, v1]]); };
      const uni = (d0, y0, d1, y1, c) => seg(d0, y0, d1, y1, 'uni', c, .5, .5);
      const plat = (p0, p1, p2, p3, n, c, u0, u1) => q.quad(p0, p1, p2, p3, c, [[u0, V(n, 0)], [u1, V(n, 0)], [u1, V(n, 1)], [u0, V(n, 1)]]);
      const teinte = k => { const v = Math.round(255 * k); return '#' + [v * .92, v * .95, Math.min(255, v * 1.08)].map(e => Math.round(e).toString(16).padStart(2, '0')).join(''); };

      // panneaux et coursive du bas
      const pq = new o.Geo(), tunnel = s[0] === 'x' && s[3] > 0, panneau = (x0, x1) => pq.quad([x0, 0, 0], [x1, 0, 0], [x1, 1.25, 0], [x0, 1.25, 0], '#ffffff', [[x0 / PU + si * .25, V('panneaux', 0)], [x1 / PU + si * .25, V('panneaux', 0)], [x1 / PU + si * .25, V('panneaux', 1)], [x0 / PU + si * .25, V('panneaux', 1)]]);
      if (tunnel) { panneau(-h, -2.1); panneau(2.1, h); } else panneau(-h, h); uni(0, 1.25, .95, 1.2, '#1b2647'); g.add(new T.Mesh(pq.build(), mPanneau));
      const gradins = (E, l0, l1) => { // sièges devant chaque rang, marche derrière, escaliers
        for (let r = 0; r < E.n; r++) {
          const d = E.d + r * E.pd, y = E.y + r * E.py, k = l0 + (l1 - l0) * r / (E.n - 1), sd = d - .30;
          seg(sd, y - .32, sd - .02, y + .30, 'sieges', teinte(k)); uni(sd, y + .02, sd + E.pd, y + E.py - .31, k > .6 ? '#0c1531' : '#080e24');
          const hx = h + d; for (let x = Math.ceil((-hx + 1) / 14) * 14 - 0; x < hx; x += 14) { const c = teinte(k * .42); [0].forEach(() => { q.quad([x - .5, y - .32, -sd + .03], [x + .5, y - .32, -sd + .03], [x + .5, y + .06, -sd + .03], [x - .5, y + .06, -sd + .03], c, [0, 0, 0, 0].map(() => [.5, V('uni', .5)])); q.quad([x - .5, y + .06, -sd + .035], [x + .5, y + .06, -sd + .035], [x + .5, y + .14, -sd + .03], [x - .5, y + .14, -sd + .03], teinte(k * .9), [0, 0, 0, 0].map(() => [.5, V('uni', .5)])); }); }
        }
      };
      gradins(BAS, .95, .34); gradins(MIL, .62, .26);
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
      const fe = []; for (let x = 3.5; x < h + 4.5; x += 7) { fe.push([x, 0, 0], [-x, 0, 0]); } // fermes du toit ; une en diagonale dans chaque angle
      if (s[0] === 'z') [-1, 1].forEach(k => fe.push([k * h, 0, 0, 0, -k * Math.PI / 4, 1, 1.414]));
      fins.push({ m: repeter(g, ferme, mat, fe), q: 3 });
      seg(5.15, 30.5, 5.15, 32.7, 'treillis', '#dbe3f8'); seg(6.6, 30.1, 6.6, 31.3, 'treillis', '#8b98bd'); uni(5.15, 30.5, 6.6, 30.1, '#131b36');
      // banderoles accrochées aux garde-corps
      const pose = (x, d, y, l, i, c) => plat([x - l / 2, y, -d], [x + l / 2, y, -d], [x + l / 2, y + l * .20, -d], [x - l / 2, y + l * .20, -d], 'banderoles', c, i / 4 + .001, (i + 1) / 4 - .001);
      // le long de la touche : tunnel des joueurs et bancs des deux équipes
      const campDe = x => (s[0] === 'z' ? (s[3] < 0 ? 1 : 0) : (x * s[3] > 0 ? 0 : 1));
      for (let x = -h + 5, i = si; x < h - 3; x += 9.6 + rnd(0, 3), i++) pose(x, .88, 1.16, 4.4, i % 3 === 0 ? 0 : campDe(x) ? 1 : 2, '#ffffff');
      for (let x = -h + 1, i = si; x < h + 4; x += 12 + rnd(0, 5), i++) pose(x, 7.46, 8.72, 5, i % 3 === 0 ? 3 : campDe(x) ? 1 : 0, '#c9d2ea');
      if (tunnel) {
        const pan = (a, b, c, d, t, n, u0, u1) => plat(a, b, c, d, n || 'uni', t, u0 || .5, u1 || .5), x = 2.1, y = 2.75, z = 1.7, F = .03;
        pan([-x, 0, F], [x, 0, F], [x, y, F], [-x, y, F], '#120d14'); ['#1c1216', '#2c1a18', '#45291b', '#6b4324', '#94622f'].forEach((c, i) => { const a = 1.3, v = .1 + i * .36; pan([-a, v, F + .01], [a, v, F + .01], [a, v + .36, F + .01], [-a, v + .36, F + .01], c); }); pan([-1.1, 1.9, F + .02], [1.1, 1.9, F + .02], [1.1, 2.0, F + .02], [-1.1, 2.0, F + .02], '#ffe3ae');
        [-1, 1].forEach(k => { pan([k * 1.8, 0, z], [k * 1.8, 0, F], [k * 1.8, y, F], [k * 1.8, y, z], '#33261f'); pan([k * x, 0, F], [k * x, 0, z], [k * x, y, z], [k * x, y, F], '#132a6c'); pan([k * 1.8, 0, z], [k * x, 0, z], [k * x, y, z], [k * 1.8, y, z], '#2d5bd0'); });
        pan([-x, y - .62, z + .02], [x, y - .62, z + .02], [x, y, z + .02], [-x, y, z + .02], '#ffffff', 'banderoles', .751, .999); pan([-x, y, z], [x, y, z], [x, y + .1, F], [-x, y + .1, F], '#1d49b8');
        const si = []; [-7.6, 7.6].forEach(c => { // banc : fond, deux joues, toit arrondi, deux rangées de sièges
          const a = c - 3.4, b = c + 3.4, P = [[.06, 0], [.06, 1.5], [.22, 1.95], [.6, 2.16], [1.15, 2.1], [1.15, 2.0]];
          for (let i = 0; i < 5; i++) pan([a, P[i][1], P[i][0]], [b, P[i][1], P[i][0]], [b, P[i + 1][1], P[i + 1][0]], [a, P[i + 1][1], P[i + 1][0]], ['#0f1c46', '#1b3c92', '#264fb2', '#4670d2', '#0a1126'][i]);
          [a, b].forEach(k => pan([k, 0, .06], [k, 0, .95], [k, 2.05, 1.1], [k, 2.05, .25], '#1a3a92')); pan([a, .02, .06], [b, .02, .06], [b, .02, 1.15], [a, .02, 1.15], '#0a1126');
          [[.56, 2.17, .66], [1.1, 2.02, 1.17], [.04, 1.44, .2]].forEach(e => pan([a - .03, e[1] - .035, e[2]], [b + .03, e[1] - .035, e[2]], [b + .03, e[1] + .035, e[2]], [a - .03, e[1] + .035, e[2]], ENCRE)); // traits d'encre
          for (let i = 0; i <= 4; i++) { const k = a + 6.8 * i / 4; pan([k - .035, 0, 1.17], [k + .035, 0, 1.17], [k + .035, 2.05, 1.17], [k - .035, 2.05, 1.17], i % 4 ? '#8fb2ff' : ENCRE); }
          for (let i = 0; i < 9; i++) si.push([a + .45 + i * .74, .05, .58]);
        }); repeter(g, siege, mat, si);
      }
      const m = new T.Mesh(q.build(), mat); g.add(m);

      // public : les blancs derrière le but des blancs, les bleus en face, moitié-moitié sur les côtés
      if (o.publicStade) {
        const places = [], rang = (E, l, seul) => { for (let r = 0; r < E.n; r++) { const d = E.d + r * E.pd, hw = h + d - .5, om = l[r]; for (let x = -hw + (r % 2) * .3; x <= hw; x += .61) { const al = ((x % 14) + 14) % 14; if (al < .75 || al > 13.25 || R() < .02 || seul && r < 4 && Math.abs(al - 7) < 1.55 || tunnel && !seul && r < 3 && Math.abs(x) < 2.5) continue; places.push({ x: x, y: E.y + r * E.py - .22, z: -d, camp: campDe(x + rnd(-1.5, 1.5)), ombre: om }); } } };
        // bas du stade en pleine lumière ; l'ombre gagne sous le balcon, puis vers le haut
        rang(BAS, [1, 1, .97, .92, .84, .70, .52, .36]); rang(MIL, [.74, .70, .62, .53, .44, .34, .25], true); g.add(o.publicStade.gradin(places));
        if (o.publicStade.agites) { const a = o.publicStade.agites(places); g.add(a); fins.push({ m: a, q: 2 }); }
        const l = []; for (let k = 0; k < 3; k++) { // tout en haut : des bandes de foule serrée
          const d0 = HAUT.d + k * 2.25, y0 = HAUT.y + k * 1.95 - .3, d1 = d0 + 1.5, y1 = y0 + 2.75, a = h + d0, b = h + d1, dec = k * .37 + si * .21, u = x => x / 36 + dec, om = [.34 - k * .07, .22 - k * .05];
          (s[0] === 'z' ? [[-1, 1]] : [[-1, 0], [0, 1]]).forEach(e => l.push({ a: [e[0] * a, y0, -d0], b: [e[1] * a, y0, -d0], c: [e[1] * b, y1, -d1], d: [e[0] * b, y1, -d1], camp: campDe(e[0] + e[1] || .1), ombre: om, u0: u(e[0] * a), u1: u(e[1] * a), u2: u(e[0] * b), u3: u(e[1] * b), v: [k / 3, (k + 1) / 3] }));
        }
        g.add(o.publicStade.bande(l));
      }
      // projecteurs : chapelet d'ampoules, quelques grandes étoiles, néons des coursives
      const nuage = (l, mt) => { const a = new T.BufferGeometry(); a.setAttribute('position', new T.Float32BufferAttribute(l, 3)); const p = new T.Points(a, mt); p.frustumCulled = false; p.renderOrder = 5; g.add(p); };
      const am = [], et = [], ne = [], la = [], tu = [], en = [], rampes = s[0] === 'x' ? [-19.5, -6.5, 6.5, 19.5] : [-10.5, 0, 10.5], pente = .62;
      for (let x = -h - 4.2; x <= h + 4.2; x += 1.2) { // chapelet du bord du toit, plus serré et plus gros aux rampes
        const pr = rampes.some(r => Math.abs(x - r) < 1.7); la.push([x, 31.15, -4.95, pente, 0, pr ? 1.25 : .9]); am.push(x, 31.15, -4.8); if (pr) la.push([x, 30.35, -4.9, pente, 0, 1.25], [x + .6, 31.95, -5, pente, 0, 1.1]);
      }
      rampes.forEach(x => { et.push(x, 31.1, -4.6); });
      for (let x = -h - 8; x < h + 8; x += 2.56) { ne.push(x, 7.86, -8.7); tu.push([x, 7.98, -8.72]); if (Math.abs(x * 2) % 3 < 1.6) { ne.push(x, 15.75, -14.7); tu.push([x, 15.84, -14.72]); } }
      for (let x = Math.ceil((-h - 6) / 14) * 14 + 7; x < h + 7; x += 14) en.push([x, 9.35, -7.95]); // entre deux escaliers
      repeter(g, verre, mLampe, la); fins.push({ m: repeter(g, capot, mCapot, la), q: 3 }); repeter(g, tube, mTube, tu); repeter(g, entree, mat, en);
      nuage(am, mAmpoule); nuage(et, mEtoile); nuage(ne, mNeon);

      if (s[0] === 'x') { g.position.x = s[3] * s[2]; g.rotation.y = s[3] > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else { g.position.z = s[3] * s[2]; g.rotation.y = s[3] < 0 ? 0 : Math.PI; }
      g.updateMatrixWorld(true); rampes.forEach(x => { const p = new T.Vector3(x, 31.1, -4.8).applyMatrix4(g.matrixWorld), d = new T.Vector3(-p.x * 1.15, -p.y, -p.z * .72).normalize(); projecteurs.push({ x: p.x, y: p.y, z: p.z, dx: d.x, dy: d.y, dz: d.z }); });
      o.scene.add(g); stands.push({ g: g, ax: s[0], s: s[3], d: s[2] });
    });
    return {
      stands: stands, projecteurs: projecteurs,
      maj(lum) { mat.color.setScalar(.45 + .55 * lum); uLum.value = .55 + .45 * lum; },
      niveau(q) { fins.forEach(f => { if (f.m) f.m.visible = q < f.q; }); } // 2 : sans drapeaux ni flashs ; 3 : sans fermes ni capots
    };
  }
  S.Stade = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
