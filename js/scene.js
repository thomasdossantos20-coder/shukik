/* =====================================================================
   SHUKIK : scène 3D (Three.js r160 UMD, window.THREE). Voir CONTRAT.md.
   Tout est modélisé en code. Secours automatique : scene-2d.js.
   Dimensions du terrain : uniquement S.BOARD / S.geo.

   Sommaire : 1 outils · 2 géométrie · 3 personnages · 4 stade · 5 balle, dés,
   accessoires · 6 effets 2D · 7 caméra · 8 vie du plateau · 9 cinématiques ·
   10 boucle · 11 API
   ===================================================================== */
(function (S) {
  'use strict';

  /* ============ 1. OUTILS ============ */
  const C = {
    noir: '#0a0a0c', encre: '#14161c', rouge: '#f40612', bleu: '#0b4bd8', blanc: '#ffffff',
    vert: '#4aa528', defense: '#0048ad', jaune: '#ffdc55', peau: ['#e8a878', '#c98455', '#8a5534', '#f0b98d']
  };
  const RAD = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = k => k * k * (3 - 2 * k);
  const outC = k => 1 - Math.pow(1 - k, 3);
  const outQ = k => 1 - Math.pow(1 - k, 4);
  const inC = k => k * k * k;
  const lin = k => k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function seeded(s) { return function () { s = (s * 16807) % 2147483647; return (s & 0xffffff) / 0xffffff; }; }

  /* Une cinématique = un contexte. dead : abandonnée ; skip : on file à la fin. */
  function Cx() { this.items = []; this.dead = false; this.skip = false; }
  Cx.prototype.T = function (dur, fn, ease) {
    const self = this; ease = ease || lin;
    if (this.dead) return new Promise(function () { });
    if (this.skip) { if (fn) fn(ease(1), 1); return Promise.resolve(); }
    if (fn) fn(ease(0), 0);
    return new Promise(function (res) { self.items.push({ t: 0, dur: dur || 1e-3, fn: fn, ease: ease, res: res }); });
  };
  Cx.prototype.wait = function (d) { return this.T(d); };
  Cx.prototype.update = function (dt) {
    const L = this.items; this.items = [];
    for (let i = 0; i < L.length; i++) {
      const it = L[i]; it.t += dt; const k = Math.min(1, it.t / it.dur);
      if (it.fn) it.fn(it.ease(k), k);
      if (k >= 1) it.res(); else this.items.push(it);
    }
  };
  Cx.prototype.flush = function () { this.skip = true; this.update(1e9); };

  /* ======================================================================
     Fabrique de la scène 3D
     ====================================================================== */
  function make3D(el) {
    const T = window.THREE;
    if (!T || !T.WebGLRenderer) throw new Error('Three.js absent');
    const V3 = T.Vector3;
    const v3 = (x, y, z) => new V3(x, y, z);
    const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    const G = S.geo, N = G.N(), ROWS = G.rows();
    const W = 22, D = clamp(40 / ROWS, 4, 5.4), L = ROWS * D;     // terrain
    const ZW = W / 2;                                              // largeur de la surface
    const GW = 8.4, GH = 3.2, GD = 2.4;                            // but
    const MX = 4.5, MZ = 8;                                        // dégagement avant les tribunes
    const CH = 1.33;                                               // échelle d'un joueur (1,80 -> 2,4)
    const BR = 0.3, BRB = 0.8;                                     // rayon de la balle : cinéma / plateau

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;touch-action:none';
    const renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('WebGL absent');
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const over = document.createElement('canvas');
    over.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    el.appendChild(canvas); el.appendChild(over);
    const o2 = over.getContext('2d');
    const arbitre = S.Arbitre ? S.Arbitre.creer(el, over) : null; // arbitre dessiné, entre le stade et les effets

    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(45, 1, 0.1, 400);

    const hemi = new T.HemisphereLight(0xdcebff, 0x9fb87a, 1.15); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff6e6, 3.0); scene.add(sun); scene.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    const SUN = v3(-0.55, 1.25, 0.5).normalize();
    function shadowBox(x, z, r) {
      const c = sun.shadow.camera;
      sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(SUN, 60);
      if (c._r !== r) { c._r = r; c.left = c.bottom = -r; c.right = c.top = r; c.near = 10; c.far = 110; c.updateProjectionMatrix(); }
    }

    /* ---- textures et matériaux ---- */
    const texs = [];
    function cv(w, h, draw, o) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); draw(g, w, h);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (o && o.repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
      if (o && o.font) texs.push(function () { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
      return t;
    }
    const FT = (px) => 'italic 800 ' + px + 'px "Barlow Condensed","Arial Narrow",Impact,sans-serif';
    const ramp = new T.DataTexture(new Uint8Array([112, 112, 112, 176, 176, 255, 255, 255]), 8, 1, T.RedFormat);
    ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;

    const uThick = { value: 0.0021 };
    function outlineMat(color, k) {
      const m = new T.MeshBasicMaterial({ color: color || C.noir, side: T.BackSide });
      m.onBeforeCompile = function (s) {
        s.uniforms.uThick = uThick;
        s.vertexShader = 'uniform float uThick;\n' + s.vertexShader.replace('#include <begin_vertex>',
          'float oD = clamp(length((modelViewMatrix * vec4(position,1.0)).xyz), 2.0, 80.0);\n' +
          'vec3 transformed = position + normal * uThick * oD * ' + (k || 1).toFixed(3) + ' / max(0.001, length(modelMatrix[0].xyz));');
      };
      m.customProgramCacheKey = function () { return 'ol' + (k || 1); };
      return m;
    }
    const OL = outlineMat(), OLball = outlineMat(C.noir, 1.1);
    const toon = o => new T.MeshToonMaterial(Object.assign({ gradientMap: ramp }, o));
    function outlined(geo, mat, ol) {
      const g = new T.Group(), a = new T.Mesh(geo, mat), b = new T.Mesh(geo, ol || OL);
      a.castShadow = true; g.add(a); g.add(b); g.body = a; return g;
    }

    /* ============ 2. GÉOMÉTRIE ============ */
    // Accumulateur : tubes et lofts, couleur par sommet, UV vers un atlas, poids d'os
    function Geo() { this.p = []; this.n = []; this.c = []; this.u = []; this.si = []; this.sw = []; this.i = []; }
    const _col = new T.Color();
    Geo.prototype.rings = function (R, seg, o) {
      // R : [{c:[x,y,z], u:[..], v:[..]}] ; point = c + u cosθ + v sinθ
      const base = this.p.length / 3, m = R.length, pos = [], tm = v3(), a = v3(), b = v3(), nn = v3(), ctr = v3();
      for (let j = 0; j < m; j++) for (let i = 0; i <= seg; i++) {
        const t = i / seg * TAU, co = Math.cos(t), si = Math.sin(t), r = R[j];
        pos.push(v3(r.c[0] + r.u[0] * co + r.v[0] * si, r.c[1] + r.u[1] * co + r.v[1] * si, r.c[2] + r.u[2] * co + r.v[2] * si));
      }
      const at = (j, i) => pos[j * (seg + 1) + i];
      const nor = (j, i, out) => {
        const t = i / seg * TAU, r = R[j];
        a.set(-r.u[0] * Math.sin(t) + r.v[0] * Math.cos(t), -r.u[1] * Math.sin(t) + r.v[1] * Math.cos(t), -r.u[2] * Math.sin(t) + r.v[2] * Math.cos(t)).normalize();
        b.subVectors(at(Math.min(m - 1, j + 1), i), at(Math.max(0, j - 1), i));
        out.crossVectors(b, a);
        if (out.lengthSq() < 1e-14) out.subVectors(at(j, i), ctr.fromArray(r.c));
        return out.normalize();
      };
      // orientation : vers l'extérieur au milieu du tube
      const mj = m >> 1; nor(mj, 0, nn); tm.subVectors(at(mj, 0), ctr.fromArray(R[mj].c));
      const flip = nn.dot(tm) < 0;
      const col = o.color ? _col.set(o.color) : null, cr = col ? col.r : 1, cg = col ? col.g : 1, cb = col ? col.b : 1;
      for (let j = 0; j < m; j++) for (let i = 0; i <= seg; i++) {
        const q = at(j, i); nor(j, i, nn); if (flip) nn.negate();
        this.p.push(q.x, q.y, q.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(cr, cg, cb);
        const uv = o.uv ? o.uv(1 - i / seg, j / (m - 1)) : [0.97, 0.03]; this.u.push(uv[0], uv[1]);
        const w = typeof o.bone === 'function' ? o.bone(q.y) : [o.bone || 0, 1, 0, 0];
        this.si.push(w[0], w[2], 0, 0); this.sw.push(w[1], w[3], 0, 0);
      }
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < seg; i++) {
        const k = base + j * (seg + 1) + i, l = k + seg + 1;
        if (flip) this.i.push(k, k + 1, l, k + 1, l + 1, l); else this.i.push(k, l, k + 1, k + 1, l, l + 1);
      }
      return this;
    };
    // loft vertical : sections [y, rx, rz, x, z]
    Geo.prototype.loft = function (sec, seg, o) {
      return this.rings(sec.map(s => ({ c: [s[3] || 0, s[0], s[4] || 0], u: [s[1], 0, 0], v: [0, 0, s[2]] })), seg, o);
    };
    Geo.prototype.ball = function (x, y, z, rx, ry, rz, o, seg) {
      const s = [], n = 5;
      for (let j = 0; j <= n; j++) { const a = -Math.PI / 2 + Math.PI * j / n, c = Math.max(0.02, Math.cos(a)); s.push([y + ry * Math.sin(a), rx * c, rz * c, x, z]); }
      return this.loft(s, seg || 8, o);
    };
    // tube le long d'une ligne brisée : pts [[x,y,z,r]..]
    Geo.prototype.tube = function (pts, seg, o) {
      const R = [], d = v3(), u = v3(), w = v3();
      for (let j = 0; j < pts.length; j++) {
        const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
        d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        u.set(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(); w.crossVectors(d, u);
        const r = pts[j][3], f = o.flat || 1;
        R.push({ c: pts[j], u: [u.x * r, u.y * r, u.z * r], v: [w.x * r * f, w.y * r * f, w.z * r * f] });
      }
      return this.rings(R, seg, o);
    };
    Geo.prototype.box = function (x, y, z, sx, sy, sz, color) { // boîte (sans os) pour les décors
      const g = new T.BoxGeometry(sx, sy, sz), b = this.p.length / 3, P = g.attributes.position, Q = g.attributes.normal, c = _col.set(color);
      for (let i = 0; i < P.count; i++) {
        this.p.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); this.n.push(Q.getX(i), Q.getY(i), Q.getZ(i));
        this.c.push(c.r, c.g, c.b); this.u.push(0, 0); this.si.push(0, 0, 0, 0); this.sw.push(1, 0, 0, 0);
      }
      for (let i = 0; i < g.index.count; i++) this.i.push(g.index.getX(i) + b);
      g.dispose(); return this;
    };
    Geo.prototype.quad = function (a, b, c, d, color, uv) {
      const k = this.p.length / 3, n = v3().subVectors(v3(b[0], b[1], b[2]), v3(a[0], a[1], a[2])).cross(v3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(), q = _col.set(color || '#fff');
      [a, b, c, d].forEach((e, i) => { this.p.push(e[0], e[1], e[2]); this.n.push(n.x, n.y, n.z); this.c.push(q.r, q.g, q.b); const t = uv ? uv[i] : [0, 0]; this.u.push(t[0], t[1]); this.si.push(0, 0, 0, 0); this.sw.push(1, 0, 0, 0); });
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
    };
    Geo.prototype.build = function (skin) {
      const g = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n);
      g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.u, 2));
      if (skin) { g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
      g.setIndex(this.i); return g;
    };

    /* ============ 3. PERSONNAGES ============ */
    // Os : position de repos, parent. Le personnage regarde +z ; sa droite est en -x.
    const BONES = [
      ['hips', 0, .95, 0, -1], ['spine', 0, 1.06, 0, 0], ['chest', 0, 1.26, 0, 1], ['head', 0, 1.53, 0, 2],
      ['shR', -.215, 1.43, 0, 2], ['elR', -.215, 1.14, 0, 4], ['haR', -.215, .885, 0, 5],
      ['shL', .215, 1.43, 0, 2], ['elL', .215, 1.14, 0, 7], ['haL', .215, .885, 0, 8],
      ['hiR', -.098, .92, 0, 0], ['knR', -.098, .50, 0, 10], ['anR', -.098, .09, 0, 11],
      ['hiL', .098, .92, 0, 0], ['knL', .098, .50, 0, 13], ['anL', .098, .09, 0, 14]
    ];
    const KITS = {
      blanc: { base: '#fbfcff', trim: C.encre, num: C.encre, fold: 'rgba(60,72,110,.55)', shoe: '#ffffff', shoe2: '#d3121c' },
      bleu: { base: '#0f4fdc', trim: '#ffffff', num: '#ffffff', fold: 'rgba(3,16,80,.65)', shoe: '#23262f', shoe2: '#ffffff' },
      vert: { base: '#2f9423', trim: C.encre, num: '#ffffff', fold: 'rgba(5,50,8,.65)', shoe: '#ffffff', shoe2: C.encre },
      arbitre: { base: '#ffd21f', trim: C.encre, num: C.encre, fold: 'rgba(120,80,0,.5)', shoe: '#20222a', shoe2: '#ffffff', shorts: '#1b1e27' }
    };
    function atlas(kit, num, skin, hair, joy) {
      return cv(512, 512, function (g) {
        const R = seeded(num * 97 + 7);
        g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
        // torse : 0,0,512,200. dos centré en u=.25, devant en u=.75
        g.fillStyle = kit.base; g.fillRect(0, 0, 512, 200);
        g.strokeStyle = kit.fold; g.lineCap = 'round';
        for (let i = 0; i < 26; i++) { // plis encrés
          const x = R() * 512, y = 105 + R() * 90, s = (R() - .5) * 46; g.lineWidth = 1 + R() * 2.4;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * .3, y - 16, x + s, y - 24 - R() * 24); g.stroke();
        }
        g.fillStyle = kit.trim; g.fillRect(0, 192, 512, 8); g.fillRect(0, 0, 512, 16);
        [0, 256, 512].forEach(x => { g.fillRect(x - 5, 60, 10, 140); });
        g.fillStyle = kit.num; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.save(); g.translate(128, 92); g.scale(1.0, 1); g.font = '800 118px "Barlow Condensed","Arial Narrow",Impact,sans-serif'; g.fillText(num || '', 0, 6); g.restore();
        g.font = '800 44px "Barlow Condensed","Arial Narrow",Impact,sans-serif'; g.fillText(num || '', 384, 84);
        // tête : 0,200,512,200 ; visage centré en x=384
        const X = 384, Y = 200;
        g.fillStyle = skin; g.fillRect(0, Y, 512, 200);
        g.fillStyle = 'rgba(70,20,5,.22)'; g.beginPath(); g.moveTo(X - 62, Y + 96); g.lineTo(X - 30, Y + 150); g.lineTo(X - 66, Y + 186); g.fill();
        g.beginPath(); g.moveTo(X + 62, Y + 96); g.lineTo(X + 30, Y + 150); g.lineTo(X + 66, Y + 186); g.fill();
        [-1, 1].forEach(s => {
          const e = X + s * 27, y = Y + 104;
          g.fillStyle = '#fff'; g.beginPath(); g.moveTo(e - s * 17, y + 3); g.lineTo(e + s * 17, y - 9); g.lineTo(e + s * 14, y + 8); g.lineTo(e - s * 9, y + 11); g.fill();
          g.fillStyle = '#5a2a10'; g.beginPath(); g.ellipse(e - s * 1, y + 2, 7, 8.5, 0, 0, TAU); g.fill();
          g.fillStyle = C.noir; g.beginPath(); g.arc(e - s * 1, y + 2, 4, 0, TAU); g.fill();
          g.fillStyle = '#fff'; g.fillRect(e - 4, y - 3, 3, 3);
          g.strokeStyle = C.noir; g.lineWidth = 5; g.beginPath(); g.moveTo(e - s * 19, y + 1); g.lineTo(e + s * 19, y - 11); g.stroke();
          g.lineWidth = 2; g.beginPath(); g.moveTo(e - s * 8, y + 12); g.lineTo(e + s * 13, y + 9); g.stroke();
          g.strokeStyle = hair; g.lineWidth = 8; g.beginPath();
          if (joy) { g.moveTo(e - s * 17, y - 25); g.quadraticCurveTo(e + s * 4, y - 36, e + s * 21, y - 22); g.stroke(); return; }
          g.moveTo(e - s * 18, y - 14); g.lineTo(e + s * 20, y - 27); g.stroke();
          g.strokeStyle = C.noir; g.lineWidth = 2; g.beginPath(); g.moveTo(e - s * 19, y - 10); g.lineTo(e + s * 6, y - 18); g.stroke();
        });
        g.strokeStyle = 'rgba(60,15,5,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X + 4, Y + 112); g.lineTo(X + 8, Y + 130); g.lineTo(X - 2, Y + 133); g.stroke();
        if (joy) { // grand cri de joie
          g.fillStyle = '#7a0f14'; g.strokeStyle = C.noir; g.lineWidth = 4; g.beginPath(); g.moveTo(X - 23, Y + 143); g.quadraticCurveTo(X, Y + 149, X + 23, Y + 143); g.quadraticCurveTo(X + 17, Y + 172, X, Y + 173); g.quadraticCurveTo(X - 17, Y + 172, X - 23, Y + 143); g.fill(); g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.moveTo(X - 19, Y + 146); g.quadraticCurveTo(X, Y + 151, X + 19, Y + 146); g.lineTo(X + 15, Y + 154); g.quadraticCurveTo(X, Y + 158, X - 15, Y + 154); g.fill();
        } else { g.strokeStyle = C.noir; g.lineWidth = 4; g.beginPath(); g.moveTo(X - 15, Y + 153); g.quadraticCurveTo(X, Y + 149, X + 17, Y + 155); g.stroke(); }
        // short : 0,400,256,90
        g.fillStyle = kit.shorts || kit.base; g.fillRect(0, 400, 300, 90);
        g.fillStyle = kit.trim; g.fillRect(0, 482, 300, 8); g.fillRect(0, 400, 14, 90); g.fillRect(286, 400, 14, 90); g.fillRect(143, 400, 14, 90);
        g.strokeStyle = kit.fold; for (let i = 0; i < 9; i++) { const x = R() * 300; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, 410); g.quadraticCurveTo(x + 8, 440, x - 8, 470); g.stroke(); }
      }, { font: true });
    }
    const A = (x, y, w, h) => (u, v) => [(x + u * w) / 512, 1 - (y + (1 - v) * h) / 512];

    function makeChar(o) {
      const kit = KITS[o.kit], skin = o.skin, q = new Geo(), R = seeded(o.seed || 11), gk = o.kit === 'vert';
      const wT = y => y < 1.0 ? [0, 1, 0, 0] : y < 1.16 ? [0, 1 - (y - 1) / .16, 1, (y - 1) / .16] : y < 1.32 ? [1, 1 - (y - 1.16) / .16, 2, (y - 1.16) / .16] : [2, 1, 0, 0];
      // buste héroïque : épaules larges, taille fine
      q.loft([[.855, .168, .128], [.90, .165, .122], [1.0, .150, .112], [1.10, .156, .114], [1.22, .182, .126], [1.34, .205, .134], [1.42, .196, .122], [1.475, .135, .095], [1.505, .078, .072], [1.507, .02, .02]], 18, { bone: wT, uv: A(0, 0, 512, 200) });
      q.loft([[1.47, .058, .06, 0, -.004], [1.57, .052, .056, 0, .004]], 10, { bone: 3, color: skin });
      // bassin
      q.loft([[.80, .03, .03], [.815, .13, .105], [.90, .162, .120], [.95, .15, .112]], 14, { bone: 0, color: kit.shorts || kit.base });
      // tête
      const H0 = 1.56;
      q.loft([[H0 - .004, .012, .015, 0, .045], [H0 + .004, .034, .040, 0, .036], [H0 + .03, .056, .068, 0, .022], [H0 + .07, .073, .087, 0, .010], [H0 + .12, .081, .097, 0, .003], [H0 + .17, .083, .101, 0, 0], [H0 + .22, .074, .092, 0, -.003], [H0 + .26, .045, .058, 0, -.004], [H0 + .272, .008, .01, 0, -.004]], 18, { bone: 3, uv: A(0, 200, 512, 200) });
      q.ball(-.083, H0 + .115, -.006, .014, .03, .02, { bone: 3, color: skin }, 6); q.ball(.083, H0 + .115, -.006, .014, .03, .02, { bone: 3, color: skin }, 6);
      q.tube([[0, H0 + .135, .094, .008], [0, H0 + .10, .116, .013], [0, H0 + .088, .098, .010]], 5, { bone: 3, color: skin });
      // cheveux
      const hc = o.hair, hy = H0 + .165;
      q.loft([[H0 + .015, .050, .030, 0, -.052], [H0 + .06, .074, .052, 0, -.050], [H0 + .13, .090, .080, 0, -.034], [H0 + .19, .092, .098, 0, -.014], [H0 + .245, .076, .088, 0, -.006], [H0 + .285, .045, .052, 0, -.006], [H0 + .295, .006, .006, 0, -.006]], 12, { bone: 3, color: hc });
      if (o.style === 'boucles') {
        for (let i = 0; i < 40; i++) { const a = R() * TAU, e = R() * 1.45, x = Math.cos(a) * Math.cos(e), z = Math.sin(a) * Math.cos(e), y = Math.sin(e); if (z > .5 && y < .45) continue; q.ball(x * .098, hy + .01 + y * .125 - (z < -.3 ? .03 : 0), z * .104 - .008, .034, .034, .034, { bone: 3, color: hc }, 6); }
      } else {
        const n = o.style === 'court' ? 40 : 64, len = o.style === 'court' ? .058 : .092;
        for (let i = 0; i < n; i++) { // mèches
          const a = i * 2.399 + R() * .5, e = -.75 + 2.2 * (i / n) + R() * .15;
          let x = Math.cos(a) * Math.cos(e), z = Math.sin(a) * Math.cos(e), y = Math.sin(e);
          if (z > .30 && y < .42 || y < -.2 && z > -.1) continue;
          const bx = x * .082, by = hy + y * .118, bz = z * .094 - .008, ll = len * (.75 + R() * .6);
          const dx = x * .85 + (R() - .5) * .7, dy = y * .5 + (y > .75 ? .10 : -.42), dz = z * .8 - .12 + (R() - .5) * .6, dl = Math.hypot(dx, dy, dz) / ll;
          q.tube([[bx - x * .02, by - y * .02, bz - z * .02, .032], [bx + dx / dl * .45, by + dy / dl * .45 + .008, bz + dz / dl * .45, .024], [bx + dx / dl, by + dy / dl - .012, bz + dz / dl, .002]], 5, { bone: 3, color: hc });
        }
        for (let i = 0; i < 6; i++) { // frange
          const x = -.062 + i * .025, s = (R() - .5) * .03;
          q.tube([[x * .9, H0 + .255, .058, .026], [x * 1.12 + s * .5, H0 + .218, .106, .021], [x * 1.2 + s, H0 + .148 + R() * .022, .110, .002]], 5, { bone: 3, color: hc });
        }
      }
      // bras et jambes
      [[-1, 4, 10], [1, 7, 13]].forEach(function (s) {
        const x = s[0] * .215, b = s[1], h = s[2], lx = s[0] * .098;
        q.ball(x - s[0] * .012, 1.425, 0, .082, .078, .080, { bone: b, color: kit.base }, 10);
        q.loft([[1.245, .080, .084, x], [1.30, .078, .082, x], [1.40, .074, .078, x], [1.44, .05, .05, x]], 10, { bone: b, color: kit.base });
        q.loft([[1.222, .081, .085, x], [1.250, .083, .087, x]], 10, { bone: b, color: kit.trim });
        const arm = gk ? kit.base : skin;
        q.loft([[1.12, .040, .042, x], [1.17, .046, .048, x], [1.23, .050, .054, x], [1.30, .046, .05, x]], 9, { bone: b, color: arm });
        q.ball(x, 1.14, 0, .041, .042, .043, { bone: b + 1, color: arm }, 8);
        q.loft([[.895, .027, .024, x], [.94, .032, .029, x], [1.03, .045, .043, x], [1.10, .044, .044, x], [1.15, .037, .039, x]], 9, { bone: b + 1, color: arm });
        if (o.band && s[0] < 0) q.loft([[.915, .036, .033, x], [.95, .038, .035, x]], 9, { bone: b + 1, color: '#fff' });
        if (gk) { // gros gants
          q.loft([[.885, .046, .044, x], [.945, .044, .042, x]], 9, { bone: b + 1, color: C.rouge });
          q.ball(x, .83, .006, .058, .062, .036, { bone: b + 2, color: '#f6f7fa' }, 9);
          for (let f = 0; f < 4; f++) q.tube([[x - .042 + f * .028, .80, .008, .017], [x - .050 + f * .033, .745, .012, .019], [x - .052 + f * .034, .715, .014, .008]], 6, { bone: b + 2, color: '#f6f7fa' });
          q.tube([[x + -s[0] * .04, .845, .02, .017], [x + -s[0] * .078, .81, .034, .018], [x + -s[0] * .088, .79, .038, .006]], 6, { bone: b + 2, color: '#f6f7fa' });
        } else {
          q.ball(x, .843, .008, .036, .046, .040, { bone: b + 2, color: skin }, 8);
          q.tube([[x - s[0] * .02, .865, .025, .014], [x - s[0] * .03, .83, .042, .013], [x - s[0] * .022, .805, .04, .006]], 5, { bone: b + 2, color: skin });
        }
        // cuisse, short, genou, chaussette, crampons
        q.loft([[.655, .112, .118, lx * 1.12], [.74, .106, .115, lx * 1.06], [.85, .094, .112, lx * .98], [.93, .078, .10, lx * .9], [.95, .02, .02, lx * .9]], 12, { bone: h, uv: A(0, 400, 300, 90) });
        q.loft([[.655, .112, .118, lx * 1.12], [.658, .06, .06, lx * 1.1]], 12, { bone: h, color: '#40465c' });
        q.loft([[.49, .054, .058, lx], [.56, .062, .068, lx, .004], [.66, .076, .084, lx, .004], [.74, .082, .09, lx]], 11, { bone: h, color: skin });
        q.ball(lx, .50, .010, .053, .058, .058, { bone: h + 1, color: skin }, 9);
        const so = kit.sock || kit.base;
        q.loft([[.40, .057, .060, lx, -.006], [.45, .054, .058, lx]], 11, { bone: h + 1, color: skin });
        q.loft([[.09, .040, .043, lx, -.004], [.16, .043, .047, lx, -.006], [.27, .061, .068, lx, -.014], [.35, .064, .070, lx, -.012], [.425, .058, .062, lx, -.004], [.43, .045, .045, lx, -.004]], 11, { bone: h + 1, color: so });
        [[.385, .064, .070], [.350, .068, .075]].forEach(r => q.loft([[r[0], r[1], r[2], lx, -.010], [r[0] + .017, r[1] - .001, r[2] - .001, lx, -.009]], 11, { bone: h + 1, color: kit.trim }));
        q.ball(lx, .095, -.004, .043, .045, .046, { bone: h + 2, color: so }, 8);
        q.rings([[-.075, .035, .020, .062], [-.066, .044, .038, .064], [-.02, .049, .052, .070], [.05, .049, .042, .058], [.11, .050, .032, .049], [.165, .038, .024, .042], [.19, .012, .010, .036]].map(r => ({ c: [lx, r[3], r[0]], u: [r[1], 0, 0], v: [0, r[2], 0] })), 10, { bone: h + 2, color: kit.shoe });
        q.rings([[-.078, .030, .010, .026], [-.05, .046, .013, .026], [.08, .051, .013, .026], [.17, .034, .011, .028], [.195, .010, .006, .030]].map(r => ({ c: [lx, r[3], r[0]], u: [r[1], 0, 0], v: [0, r[2], 0] })), 8, { bone: h + 2, color: kit.shoe2 });
        [[-.028, -.05], [.028, -.05], [-.03, .05], [.03, .05], [-.02, .125], [.02, .125]].forEach(c => q.tube([[lx + c[0], .024, c[1], .011], [lx + c[0], .004, c[1], .007], [lx + c[0], .001, c[1], .001]], 5, { bone: h + 2, color: kit.shoe2 }));
      });

      const geo = q.build(true), grp = new T.Group(), b = {}, list = BONES.map(function (B) { const x = new T.Bone(); x.name = B[0]; b[B[0]] = x; return x; });
      BONES.forEach(function (B, i) { const p = B[4]; list[i].position.set(B[1] - (p < 0 ? 0 : BONES[p][1]), B[2] - (p < 0 ? 0 : BONES[p][2]), B[3] - (p < 0 ? 0 : BONES[p][3])); (p < 0 ? grp : list[p]).add(list[i]); });
      ['hips', 'spine', 'chest'].forEach(n => { b[n].rotation.order = 'ZYX'; });
      ['shR', 'shL', 'hiR', 'hiL'].forEach(n => { b[n].rotation.order = 'XZY'; });
      b.head.rotation.order = 'YXZ';
      grp.updateMatrixWorld(true);
      const sk = new T.Skeleton(list);
      const calm = atlas(kit, o.num, skin, hc), glad = o.team >= 0 ? atlas(kit, o.num, skin, hc, true) : calm, mat = toon({ map: calm, vertexColors: true });
      const m1 = new T.SkinnedMesh(geo, mat), m2 = new T.SkinnedMesh(geo, OL);
      m1.castShadow = true; m1.frustumCulled = m2.frustumCulled = false;
      grp.add(m1); grp.add(m2); m1.bind(sk); m2.bind(sk);
      const blob = new T.Mesh(blobGeo, blobMat); blob.visible = false; blob.renderOrder = 1; scene.add(blob);
      scene.add(grp);
      return { g: grp, b: b, blob: blob, joy: v => { mat.map = v ? glad : calm; }, team: o.team, gk: gk, num: o.num, pose: new Float32Array(NP), x: 0, z: 0, y: 0, yaw: 0, air: false, auto: false, home: { x: 0, z: 0 }, ph: R() * 6, loop: null, vis: true, sp: 0, lt: 0 };
    }
    const blobGeo = new T.CircleGeometry(.62, 20).rotateX(-Math.PI / 2), blobMat = new T.MeshBasicMaterial({ color: 0x0b2a08, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });

    /* ---- poses, en degrés. flex + = vers l'avant ---- */
    const NP = 23;
    function P(o) {
      const a = o.aR || [0, 8, 20], b = o.aL || [0, 8, 20], c = o.lR || [0, 4, 6, 0], d = o.lL || [0, 4, 6, 0];
      return [o.y || 0, o.rx || 0, o.ry || 0, o.rz || 0, o.sp || 0, o.st || 0, o.ss || 0, o.hx || 0, o.hy || 0, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], c[3] || 0, d[0], d[1], d[2], d[3] || 0];
    }
    const POSE = {
      idle: P({ sp: 7, aR: [6, 16, 38], aL: [2, 18, 30], lR: [9, 9, 16], lL: [2, 10, 12], hx: -4 }),
      ready: P({ sp: 30, hx: -26, aR: [42, 40, 45], aL: [42, 40, 45], lR: [50, 24, 78, 12], lL: [50, 24, 78, 12] }),
      wind: P({ rx: -4, sp: 2, st: -26, hx: 12, aR: [-48, 34, 30], aL: [35, 88, 14], lR: [-62, 10, 92, -30], lL: [22, 6, 26] }),
      strike: P({ rx: 4, sp: 22, st: 16, hx: 10, aR: [-30, 60, 24], aL: [10, 92, 10], lR: [38, 2, 14, -40], lL: [-6, 10, 20] }),
      follow: P({ rx: -10, sp: 26, st: 30, hx: 2, aR: [-55, 52, 18], aL: [28, 96, 12], lR: [88, -4, 8, -30], lL: [-18, 8, 10] }),
      settle: P({ rx: 0, sp: 18, st: 10, hx: -8, aR: [-20, 44, 40], aL: [18, 62, 30], lR: [30, 6, 34], lL: [-14, 8, 18] }),
      stand: P({ sp: 2, aR: [-22, 40, 88], aL: [-22, 40, 88], lR: [4, 11, 6], lL: [-2, 11, 6], hx: 4 }), // mains aux hanches
      wall: P({ sp: 10, hx: 12, aR: [26, -12, 34], aL: [26, -12, 34], lR: [2, 4, 6], lL: [2, 4, 6] }),
      wallUp: P({ y: .3, sp: 4, aR: [26, -12, 34], aL: [26, -12, 34], lR: [6, 3, 30, -40], lL: [6, 3, 40, -40] }),
      dive: P({ sp: -6, hx: -14, aR: [172, 8, 6], aL: [174, 8, 8], lR: [-14, 8, 28, -40], lL: [34, 10, 82, -30] }),
      crouch: P({ sp: 38, hx: -30, aR: [-30, 30, 30], aL: [-30, 30, 30], lR: [70, 16, 110, 20], lL: [60, 16, 105, 20] }),
      hold: P({ sp: 24, hx: -10, aR: [78, -14, 70], aL: [78, -14, 70], lR: [70, 10, 100], lL: [60, 10, 100] }),
      punch: P({ sp: 6, hx: -16, aR: [168, 2, 4], aL: [40, 30, 90], lR: [-20, 8, 30, -40], lL: [50, 8, 90, -30] }),
      arc: P({ sp: -24, hx: -30, aR: [178, 4, 2], aL: [150, 26, 30], lR: [-24, 8, 40, -40], lL: [-10, 10, 60, -40] }),
      blown: P({ sp: 34, hx: -10, aR: [80, 34, 20], aL: [84, 34, 20], lR: [66, 18, 30], lL: [54, 18, 40] }),
      tackle: P({ rx: -58, sp: 26, st: 14, hx: 18, aR: [-58, 40, 8], aL: [14, 78, 24], lR: [34, 4, 6, 20], lL: [38, 30, 104, 0] }),
      tumble: P({ rx: 40, sp: 22, hx: -20, aR: [96, 40, 30], aL: [84, 48, 30], lR: [-30, 12, 60, -30], lL: [30, 12, 80, -20] }),
      saut: P({ sp: -4, hx: -6, aR: [118, 34, 46], aL: [118, 34, 46], lR: [26, 12, 58, -30], lL: [-6, 12, 66, -36] }),
      siu: P({ sp: -13, hx: -14, aR: [-34, 32, 3], aL: [-34, 32, 3], lR: [3, 25, 5], lL: [3, 25, 5] }), // jambes écartées, bras jetés vers le bas et l'arrière
      siuBas: P({ sp: 10, hx: -16, aR: [-46, 36, 8], aL: [-46, 36, 8], lR: [32, 27, 54, 16], lL: [32, 27, 54, 16] }),
      sad: P({ sp: 26, hx: 34, aR: [10, 8, 12], aL: [10, 8, 12], lR: [4, 7, 8], lL: [4, 7, 8] }),
      sadHands: P({ sp: 4, hx: 14, aR: [140, 42, 128], aL: [140, 42, 128], lR: [4, 9, 8], lL: [0, 9, 8] }),
      knees: P({ rx: -6, sp: -12, hx: -8, aR: [34, 112, 22], aL: [34, 112, 22], lR: [22, 18, 124, -40], lL: [22, 18, 124, -40] }),
      fist: P({ sp: -8, st: 14, hx: 2, aR: [174, 8, 8], aL: [24, 24, 108], lR: [70, 8, 96, -30], lL: [-20, 8, 44, -40] }),
      vee: P({ sp: -8, hx: -20, aR: [168, 26, 10], aL: [168, 26, 10], lR: [6, 10, 10], lL: [-4, 10, 10] }),
      whistle: P({ sp: 4, hx: -4, st: 8, aR: [66, -30, 118], aL: [84, 10, 4], lR: [6, 12, 8], lL: [-4, 12, 8] }),
      card: P({ sp: -4, st: 10, hx: -8, aR: [172, 6, 4], aL: [-18, 34, 84], lR: [6, 11, 8], lL: [-4, 11, 8] }),
      flag: P({ sp: -2, hx: -6, aR: [176, 4, 2], aL: [4, 10, 10], lR: [4, 7, 5], lL: [-2, 7, 5] }),
      cup: P({ sp: -12, hx: -16, aR: [166, 12, 14], aL: [166, 12, 14], lR: [6, 11, 10], lL: [-4, 11, 10] })
    };
    function runPose(ph, o) {
      const s = Math.sin(ph), c = Math.cos(ph); o = o || {};
      return P({
        y: .03 + Math.abs(c) * .05, rx: o.rx == null ? 8 : o.rx, sp: o.sp == null ? 14 : o.sp, st: 14 * s, hx: -16,
        aR: o.aR || [-52 * s, 16, 82], aL: o.aL || [52 * s, 16, 82],
        lR: [14 + 54 * s, 3, 18 + 84 * Math.max(0, c), -14], lL: [14 - 54 * s, 3, 18 + 84 * Math.max(0, -c), -14]
      });
    }
    function idlePose(t) { const p = POSE.idle.slice(), s = Math.sin(t * 2.6); p[4] += s * 2; p[9] += s * 4; p[12] -= s * 4; p[17] += s * 4 + 4; p[21] += s * 4 + 4; p[15] += s * 2 + 2; p[19] += s * 2 + 2; return p; }
    function readyPose(t) { const p = POSE.ready.slice(), s = Math.sin(t * 5); p[17] += s * 5; p[21] += s * 5; p[15] += s * 3; p[19] += s * 3; p[10] += s * 5; p[13] += s * 5; return p; }
    function cheerPose(t) { const p = POSE.vee.slice(), s = Math.abs(Math.sin(t * 7)); p[0] = s * .28; p[17] = 10 + (1 - s) * 40; p[21] = 10 + (1 - s) * 40; p[15] = 6 + (1 - s) * 20; p[19] = 4 + (1 - s) * 20; p[11] = 10 + s * 20; p[14] = 10 + s * 20; return p; }
    const mix = (a, b, k) => { const r = new Array(NP); for (let i = 0; i < NP; i++) r[i] = a[i] + (b[i] - a[i]) * k; return r; };
    function clip(keys, k) { // [[t,pose]..]
      let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
      const a = keys[i], b = keys[i + 1] || a; return mix(a[1], b[1], b === a ? 1 : smooth(clamp((k - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1)));
    }
    function setPose(c, p) { for (let i = 0; i < NP; i++) c.pose[i] = p[i]; }
    function easePose(c, p, k) { for (let i = 0; i < NP; i++) c.pose[i] += (p[i] - c.pose[i]) * k; }
    let charK = CH * 1.35, charKTo = charK;
    function applyChar(c) {
      const g = c.g; g.visible = c.vis; c.blob.visible = c.vis && blobs; if (!c.vis) return;
      const p = c.pose, b = c.b, r = RAD;
      g.position.set(c.x, c.y, c.z); g.rotation.y = c.yaw; g.scale.setScalar(charK * (c.k || 1));
      b.hips.rotation.set(p[1] * r, p[2] * r, p[3] * r);
      b.spine.rotation.set(p[4] * .5 * r, p[5] * .5 * r, p[6] * .5 * r); b.chest.rotation.set(p[4] * .5 * r, p[5] * .5 * r, p[6] * .5 * r);
      b.head.rotation.set(p[7] * r, p[8] * r, 0);
      b.shR.rotation.set(-p[9] * r, 0, -p[10] * r); b.elR.rotation.x = -p[11] * r;
      b.shL.rotation.set(-p[12] * r, 0, p[13] * r); b.elL.rotation.x = -p[14] * r;
      b.hiR.rotation.set(-p[15] * r, 0, -p[16] * r); b.knR.rotation.x = p[17] * r; b.anR.rotation.x = -p[18] * r;
      b.hiL.rotation.set(-p[19] * r, 0, p[20] * r); b.knL.rotation.x = p[21] * r; b.anL.rotation.x = -p[22] * r;
      let h = .95;
      if (!c.air) {
        const leg = (f, a, k) => { const q = (f - p[1]) * r; return .42 * Math.cos(q) * Math.cos(a * r) + .41 * Math.cos(q - k * r); };
        h = Math.max(leg(p[15], p[16], p[17]), leg(p[19], p[20], p[21]), .06) + .12;
      }
      b.hips.position.y = h + p[0];
      if (blobs) { c.blob.position.set(c.x, .03, c.z); c.blob.scale.setScalar(charK * (c.k || 1) * .62); }
    }

    /* ============ 4. STADE ============ */
    const cellRect = c => {
      if (c.row === 0) return { x0: -2.6, x1: 2.6, z0: -2.6, z1: 2.6 };
      const z1 = L / 2 - (c.row - 1) * D, z0 = z1 - D, end = c.row === 1 || c.row === ROWS;
      if (end) return c.lane === 0 ? { x0: -ZW / 2, x1: ZW / 2, z0: z0, z1: z1 } : c.lane < 0 ? { x0: -W / 2, x1: -ZW / 2, z0: z0, z1: z1 } : { x0: ZW / 2, x1: W / 2, z0: z0, z1: z1 };
      return c.lane < 0 ? { x0: -W / 2, x1: 0, z0: z0, z1: z1 } : c.lane > 0 ? { x0: 0, x1: W / 2, z0: z0, z1: z1 } : { x0: -W / 4, x1: W / 4, z0: z0, z1: z1 };
    };
    const cellPos = c => { const r = cellRect(c); return v3((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); };

    (function sky() {
      const t = cv(2048, 1024, function (g, w, h) {
        const gr = g.createLinearGradient(0, 0, 0, h * .56);
        gr.addColorStop(0, '#0631b8'); gr.addColorStop(.45, '#0d55e0'); gr.addColorStop(.8, '#2f8bff'); gr.addColorStop(1, '#8fd0ff');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const R = seeded(4242);
        // traînées de nuages au pinceau, qui convergent vers le zénith
        g.lineCap = 'round';
        for (let i = 0; i < 30; i++) {
          const x = (i + R() * .9) / 30 * w, y0 = h * (.455 - R() * .15), len = h * (.07 + R() * .17), tilt = Math.sin(x / w * TAU * 3) * 120 + (R() - .5) * 80, big = .6 + R() * .8, L0 = Math.hypot(tilt, len), ux = tilt / L0, uy = -len / L0, ph = R() * 9;
          for (let pass = 0; pass < 2; pass++) for (let s = 0; s < 150 * big; s++) {
            const k = R(), env = Math.sin(Math.PI * Math.min(1, k * 1.15 + .04)) * (.55 + .45 * Math.sin(k * 11 + ph)); if (env < .12) continue;
            const off = (R() + R() + R() - 1.5) * 26 * big * env, l = (10 + R() * 42) * big * (.5 + env), px = x + ux * L0 * k - uy * off, py = y0 + uy * L0 * k + ux * off, jit = (R() - .5) * .35;
            g.strokeStyle = pass ? '#ffffff' : 'rgba(150,208,255,.8)'; g.lineWidth = (pass ? .8 : 1.6) + R() * 3.4 * env * big;
            g.beginPath(); g.moveTo(px + (pass ? 0 : 4), py + (pass ? 0 : 3)); g.lineTo(px + (ux - uy * jit) * l, py + (uy + ux * jit) * l); g.stroke();
          }
        }
      });
      const m = new T.Mesh(new T.SphereGeometry(180, 40, 20), new T.MeshBasicMaterial({ map: t, side: T.BackSide, depthWrite: false, fog: false }));
      m.renderOrder = -10; m.position.y = -6; scene.add(m);
    })();

    const chalk = new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    let zoneMats = [];
    (function pitch() {
      const gw = W + 2 * MX + 4, gl = L + 2 * MZ + 8 * D;
      const tex = cv(256, 1024, function (g, w, h) {
        const X = x => (x + gw / 2) / gw * w, Z = z => (z + gl / 2) / gl * h;
        g.fillStyle = '#3f9a26'; g.fillRect(0, 0, w, h);
        for (let r = -6; r < ROWS + 6; r++) for (let l = -1; l < 1; l++) { // tonte en damier : lit les cases
          g.fillStyle = ((r + l) & 1) ? '#58b532' : '#46a32a';
          g.fillRect(Math.round(X(l < 0 ? -gw / 2 : 0)), Math.round(Z(-L / 2 + r * D)), w / 2 + 1, Math.ceil(D / gl * h) + 1);
        }
      });
      const grain = cv(256, 256, function (g, w, h) { // brins d'herbe encrés, répétés
        g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); const R = seeded(77);
        for (let i = 0; i < 1500; i++) {
          const x = R() * w, y = R() * h, l = 9 + R() * 20, d = (R() - .5) * 7, q = R();
          g.strokeStyle = q < .30 ? 'rgba(60,60,60,.60)' : q < .55 ? 'rgba(255,255,255,.75)' : 'rgba(165,165,165,.7)'; g.lineWidth = .8 + R() * 1.6;
          for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { if (x + ox * w < -30 || x + ox * w > w + 30 || y + oy * h < -30 || y + oy * h > h + 30) continue; g.beginPath(); g.moveTo(x + ox * w, y + oy * h); g.lineTo(x + ox * w + d, y + oy * h - l); g.stroke(); }
        }
      }, { repeat: true });
      const m = new T.MeshLambertMaterial({ map: tex });
      m.onBeforeCompile = function (s) {
        s.uniforms.uGrain = { value: grain };
        s.vertexShader = 'varying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = position.xz;');
        s.fragmentShader = 'varying vec2 vG; uniform sampler2D uGrain;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float gr = texture2D(uGrain, vG*vec2(.42,.34)).r; diffuseColor.rgb *= gr*1.85;');
      };
      const ground = new T.Mesh(new T.PlaneGeometry(gw, gl).rotateX(-Math.PI / 2), m); ground.receiveShadow = true; scene.add(ground);
      const far = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#101a35' })); far.position.y = -.06; scene.add(far);

      // tracés à la craie : quads nets à toute distance
      const q = new Geo(), Y = .012, line = (x0, z0, x1, z1, w, c) => {
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2, ex = dx / l * w / 2, ez = dz / l * w / 2;
        q.quad([x0 + nx - ex, Y, z0 + nz - ez], [x1 + nx + ex, Y, z1 + nz + ez], [x1 - nx + ex, Y, z1 - nz + ez], [x0 - nx - ex, Y, z0 - nz - ez], c || '#ffffff');
      };
      const arc = (cx, cz, r, a0, a1, w) => { const n = 40; for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n), o = r + w / 2, k = r - w / 2; q.quad([cx + Math.cos(b) * k, Y, cz + Math.sin(b) * k], [cx + Math.cos(b) * o, Y, cz + Math.sin(b) * o], [cx + Math.cos(a) * o, Y, cz + Math.sin(a) * o], [cx + Math.cos(a) * k, Y, cz + Math.sin(a) * k], '#fff'); } };
      const TH = .17, th = .11, soft = '#dff3d2';
      const ZF = S.BOARD.freeKickRows + 1; // profondeur de la zone de coup franc, ligne de la surface comprise
      for (let r = ZF + 1; r < ROWS - ZF; r++) if (r !== N) line(-W / 2, L / 2 - r * D, W / 2, L / 2 - r * D, th, soft);
      line(0, L / 2 - ZF * D, 0, -L / 2 + ZF * D, th, soft);
      line(-W / 2, 0, W / 2, 0, TH);
      line(-W / 2, -L / 2, W / 2, -L / 2, TH); line(-W / 2, L / 2, W / 2, L / 2, TH); line(-W / 2, -L / 2, -W / 2, L / 2, TH); line(W / 2, -L / 2, W / 2, L / 2, TH);
      arc(0, 0, 2.6, 0, TAU, TH); arc(0, 0, .16, 0, TAU, .3);
      [-1, 1].forEach(s => {
        const z = s * L / 2, zi = z - s * D;
        line(-ZW / 2, z, -ZW / 2, zi, TH * 1.25); line(ZW / 2, z, ZW / 2, zi, TH * 1.25); line(-ZW / 2, zi, ZW / 2, zi, TH * 1.25);
        line(-W / 2, z - s * ZF * D, W / 2, z - s * ZF * D, TH, '#ffffff'); // bord de la zone de coup franc
        [-1, 1].forEach(k => { const a = s > 0 ? (k > 0 ? Math.PI : 1.5 * Math.PI) : (k > 0 ? Math.PI / 2 : 0); arc(k * W / 2, z, 1.2, a, a + Math.PI / 2, .13); });
      });
      const lines = new T.Mesh(q.build(), chalk); lines.receiveShadow = false; lines.renderOrder = 2; scene.add(lines);

      // SHUKIK-ZONE : une par camp, lisible par celui qui l'attaque
      const zt = cv(1024, Math.round(1024 * D / ZW), function (g, w, h) {
        g.fillStyle = 'rgba(232,6,18,.86)'; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(150,0,8,.75)'; // les deux lames du S
        g.beginPath(); g.moveTo(w, 0); g.lineTo(w * .52, h * .20); g.quadraticCurveTo(w * .2, h * .30, 0, h * .62); g.lineTo(0, h * .40); g.quadraticCurveTo(w * .2, h * .1, w * .55, 0); g.fill();
        g.beginPath(); g.moveTo(0, h); g.lineTo(w * .48, h * .80); g.quadraticCurveTo(w * .8, h * .70, w, h * .38); g.lineTo(w, h * .60); g.quadraticCurveTo(w * .8, h * .9, w * .45, h); g.fill();
        g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = h * .46; g.font = FT(fs);
        const tw = g.measureText('SHUKIK-ZONE').width; fs *= Math.min(1.25, w * .90 / tw); g.font = FT(fs);
        g.lineJoin = 'round'; g.lineWidth = fs * .16; g.strokeStyle = C.noir; g.strokeText('SHUKIK-ZONE', w / 2, h * .53); g.fillStyle = '#fff'; g.fillText('SHUKIK-ZONE', w / 2, h * .53);
      }, { font: true });
      [0, 1].forEach(p => {
        const z = S.geo.zoneOf(1 - p), c = cellPos(z), r = cellRect(z);
        const mt = new T.MeshBasicMaterial({ map: zt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
        const mm = new T.Mesh(new T.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2), mt); mm.position.set(c.x, .008, c.z); mm.rotation.y = p ? Math.PI : 0; mm.renderOrder = 1; scene.add(mm); zoneMats.push(mt);
      });
      // zone de coup franc : un seul aplat autour de la surface, coins compris
      const ft = cv(128, 128, function (g) { g.fillStyle = 'rgba(247,160,45,.60)'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(255,205,110,.42)'; g.lineWidth = 15; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64 - 20, 148); g.lineTo(i * 64 + 148 - 20, -20); g.stroke(); } }, { repeat: true });
      const fq = new Geo();
      for (let r = 1; r <= ROWS; r++) [-1, 1].forEach(l => {
        const c = { row: r, lane: l }; if (!S.geo.isFreeKick(c, 0) && !S.geo.isFreeKick(c, 1)) return; const k = cellRect(c), y = .006, u = 1 / 2.6;
        fq.quad([k.x0, y, k.z1], [k.x1, y, k.z1], [k.x1, y, k.z0], [k.x0, y, k.z0], '#fff', [[k.x0 * u, -k.z1 * u], [k.x1 * u, -k.z1 * u], [k.x1 * u, -k.z0 * u], [k.x0 * u, -k.z0 * u]]);
      });
      if (fq.p.length) { const fm = new T.Mesh(fq.build(), new T.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); fm.renderOrder = 1; scene.add(fm); }
    })();

    /* ---- buts ---- */
    // balle posée dans la surface défendue par p : on dégage la vue (gardien décalé, but transparent)
    function ballInZone(p) { return bcell.lane === 0 && bcell.row === (p === 0 ? 1 : S.geo.rows()); }
    const goals = [0, 1].map(function (p) {
      const g = new T.Group(); g.position.z = (p ? 1 : -1) * L / 2; g.rotation.y = p ? Math.PI : 0; scene.add(g);
      const q = new Geo(), w = GW / 2, r = .105, white = { color: '#ffffff' };
      q.tube([[-w, 0, 0, r], [-w, GH, 0, r]], 10, white); q.tube([[w, 0, 0, r], [w, GH, 0, r]], 10, white);
      q.tube([[-w - r, GH, 0, r], [w + r, GH, 0, r]], 10, white);
      [-w, w].forEach(x => { q.tube([[x, GH, 0, .05], [x, GH - .1, -1.2, .05], [x, .05, -GD, .05]], 6, { color: '#c9d2e2' }); q.tube([[x, .05, 0, .05], [x, .05, -GD, .05]], 6, { color: '#c9d2e2' }); });
      q.tube([[-w, .05, -GD, .05], [w, .05, -GD, .05]], 6, { color: '#c9d2e2' });
      g.add(outlined(q.build(), toon({ vertexColors: true })));
      // filet déformable
      const pos = [], uv = [], idx = [], U = 1 / .33, patch = (nx, ny, f) => {
        const b = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = f(i / nx, j / ny); pos.push(e[0], e[1], e[2]); uv.push(e[3] * U, e[4] * U); }
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = b + j * (nx + 1) + i; idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
      };
      const prof = [[0, GH], [-1.2, GH - .1], [-GD, .05]], pl = [0, 1.2, 1.2 + Math.hypot(GD - 1.2, GH - .15)];
      const along = k => { const s = k * pl[2], i = s < pl[1] ? 0 : 1, t = (s - pl[i]) / (pl[i + 1] - pl[i]); return [lerp(prof[i][0], prof[i + 1][0], t), lerp(prof[i][1], prof[i + 1][1], t), s]; };
      patch(26, 16, (a, b) => { const e = along(b); return [lerp(-w, w, a), e[1], e[0], a * GW, e[2]]; });
      [-w, w].forEach(x => patch(5, 8, (a, b) => { const y = b * GH, zb = y > GH - .1 ? 0 : lerp(-GD, -1.2, clamp((y - .05) / (GH - .15), 0, 1)); return [x, y, a * zb, a * GD, y]; }));
      const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ng.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); ng.setIndex(idx);
      const nm = new T.MeshBasicMaterial({ map: netTex(), transparent: true, side: T.DoubleSide, depthWrite: false }), net = new T.Mesh(ng, nm); net.renderOrder = 6; net.frustumCulled = false; g.add(net);
      return { g: g, geo: ng, rest: new Float32Array(pos), mat: nm, amp: 0, v: 0, hit: v3(), live: false };
    });
    function netTex() {
      if (netTex.t) return netTex.t;
      return netTex.t = cv(64, 64, function (g) { g.strokeStyle = 'rgba(20,24,34,.55)'; g.lineWidth = 10; g.strokeRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(0, 0, 64, 64); g.fillStyle = '#fff'; [[0, 0], [64, 0], [0, 64], [64, 64]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 7, 0, TAU); g.fill(); }); }, { repeat: true });
    }
    function hitNet(p, x, y, power) { const n = goals[p]; n.hit.set(x, y, -GD * .8); n.amp = power; n.v = 0; n.live = true; n.t = 0; }
    function updateNet(n, dt) {
      if (!n.live) return; n.t += dt;
      const a = n.amp * Math.exp(-n.t * 1.7) * (n.t < .07 ? n.t / .07 : .55 + .45 * Math.cos((n.t - .07) * 13)), P0 = n.rest, A0 = n.geo.attributes.position, q = A0.array, h = n.hit;
      for (let i = 0; i < q.length; i += 3) {
        const dx = P0[i] - h.x, dy = P0[i + 1] - h.y, d2 = dx * dx + dy * dy, depth = clamp(-P0[i + 2] / 1.2, 0, 1), w = Math.exp(-d2 / 2.6) * depth;
        q[i] = P0[i] - dx * w * a * .22; q[i + 1] = P0[i + 1] - dy * w * a * .22 + Math.sin(n.t * 18 + dx * 2) * w * .05 * a; q[i + 2] = P0[i + 2] - w * a * 1.5;
      }
      A0.needsUpdate = true; if (n.t > 3.2) n.live = false;
    }

    /* ---- drapeaux de corner ---- */
    const flags = [];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
      const g = new T.Group(); g.position.set(s[0] * W / 2, 0, s[1] * L / 2);
      const q = new Geo(); q.tube([[0, 0, 0, .06], [0, 2.1, 0, .06], [0, 2.14, 0, .02]], 7, { color: '#ffffff' }); q.tube([[0, 0, 0, .068], [0, .28, 0, .068]], 7, { color: C.encre }); g.add(outlined(q.build(), toon({ vertexColors: true })));
      const fg = new T.PlaneGeometry(.95, .68, 6, 2); fg.translate(.475, 1.74, 0);
      const f = new T.Mesh(fg, new T.MeshBasicMaterial({ color: C.rouge, side: T.DoubleSide })); f.castShadow = true; g.add(f); f.rotation.y = s[0] > 0 ? .5 : 2.6;
      scene.add(g); flags.push({ geo: fg, x: Float32Array.from(fg.attributes.position.array), ph: flags.length });
    });

    /* ---- tribunes : profil extrudé, coins en onglet, foule instanciée ---- */
    const stands = [], uCrowd = { uT: { value: 0 }, uEx: { value: 0 }, uMap: { value: null } };
    (function () {
      const crowdTex = cv(256, 64, function (g) { // 4 silhouettes : R maillot, G peau, B encre
        for (let k = 0; k < 4; k++) {
          const x = k * 64 + 32, up = k > 1; g.lineCap = 'round'; g.lineJoin = 'round';
          const body = () => { g.beginPath(); g.moveTo(x - 17, 64); g.lineTo(x - 15, 40); g.quadraticCurveTo(x, 30, x + 15, 40); g.lineTo(x + 17, 64); g.closePath(); };
          const arms = () => { g.beginPath(); if (up) { g.moveTo(x - 15, 43); g.lineTo(x - 22, 12 + (k === 3 ? 8 : 0)); g.moveTo(x + 15, 43); g.lineTo(x + 21, 9); } else { g.moveTo(x - 16, 44); g.lineTo(x - 19, 62); g.moveTo(x + 16, 44); g.lineTo(x + 19, 62); } };
          g.strokeStyle = '#000'; g.lineWidth = 12; arms(); g.stroke(); g.lineWidth = 5; body(); g.stroke(); g.fillStyle = '#000'; g.beginPath(); g.arc(x, 23, 13.5, 0, TAU); g.fill();
          g.strokeStyle = up ? '#0f0' : '#f00'; g.lineWidth = 7; arms(); g.stroke(); g.fillStyle = '#f00'; body(); g.fill(); g.fillStyle = '#0f0'; g.beginPath(); g.arc(x, 25, 10.5, 0, TAU); g.fill();
          g.fillStyle = '#000'; g.beginPath(); g.arc(x, 20, 11, Math.PI, TAU); g.fill();
        }
      });
      crowdTex.colorSpace = T.NoColorSpace; uCrowd.uMap.value = crowdTex;
      const cm = new T.ShaderMaterial({
        uniforms: uCrowd, side: T.DoubleSide,
        vertexShader: 'attribute vec3 aCol; attribute vec4 aInfo; uniform float uT,uEx; varying vec2 vUv; varying vec3 vCol; varying float vSh; varying float vSk;\nvoid main(){ float ph=aInfo.x; float ac=step(aInfo.z,uEx); float j=abs(sin(uT*(1.4+ph*1.2+ac*4.5)+ph*6.2831))*(.05+ac*.5); vec4 w=instanceMatrix*vec4(position,1.); w.y+=j; float f=aInfo.y+ac*2.; vUv=vec2((uv.x+f)*.25,uv.y); vCol=aCol; vSh=aInfo.w; vSk=fract(ph*7.); gl_Position=projectionMatrix*modelViewMatrix*w; }',
        fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; varying vec3 vCol; varying float vSh; varying float vSk;\nvoid main(){ vec4 t=texture2D(uMap,vUv); if(t.a<.45) discard; t.rgb/=max(t.a,.01); vec3 sk=mix(vec3(.94,.70,.50),vec3(.45,.27,.17),step(.7,vSk)); vec3 c=vec3(.05,.06,.12)+t.r*vCol+t.g*sk; gl_FragColor=vec4(min(c,1.)*vSh,1.); }'
      });
      const pg = new T.PlaneGeometry(1.5, 1.6); pg.translate(0, .55, 0); pg.rotateX(-.5);
      const boardTex = cv(1024, 96, function (g, w, h) {
        const bl = [['#0b4bd8', '#fff', 'SHUKIK'], ['#0a0a0c', '#f40612', 'SHUKIK'], ['#ffffff', '#f40612', 'SHUKIK'], ['#f40612', '#ffffff', 'SHUKIK']], cw = w / 4;
        bl.forEach((b, i) => { g.fillStyle = b[0]; g.fillRect(i * cw, 0, cw + 1, h); g.fillStyle = b[1]; g.font = FT(84); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b[2], i * cw + cw / 2, h * .54); g.beginPath(); g.moveTo(i * cw + 4, h - 6); g.lineTo(i * cw + 46, 10); g.lineTo(i * cw + 24, h - 6); g.fill(); g.beginPath(); g.moveTo(i * cw + cw - 4, 6); g.lineTo(i * cw + cw - 46, h - 10); g.lineTo(i * cw + cw - 24, 6); g.fill(); });
        g.fillStyle = C.noir; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
      }, { repeat: true, font: true });
      const fascTex = cv(1024, 64, function (g, w, h) {
        g.fillStyle = '#0a3fd0'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a2f9e'; g.fillRect(0, h - 14, w, 14); const R = seeded(9); g.fillStyle = '#fff';
        for (let i = 0; i < 26; i++) { const x = R() * w, y = 8 + R() * 36, l = 26 + R() * 74; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + l, y - 6); g.lineTo(x + l * .5, y + 9); g.fill(); }
        g.font = FT(46); g.textBaseline = 'middle'; g.fillText('SHUKIK', 120, h * .45); g.fillText('SHUKIK', 632, h * .45);
      }, { repeat: true, font: true });
      const star = cv(128, 128, function (g) {
        const r = g.createRadialGradient(64, 64, 2, 64, 64, 60); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.14, 'rgba(255,244,205,1)'); r.addColorStop(.3, 'rgba(255,176,70,.55)'); r.addColorStop(1, 'rgba(255,140,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
        g.fillStyle = 'rgba(255,236,190,.9)'; [[1, 0], [0, 1]].forEach(d => { g.beginPath(); g.moveTo(64 - d[0] * 62, 64 - d[1] * 62); g.lineTo(64 + d[1] * 3.4, 64 + d[0] * 3.4); g.lineTo(64 + d[0] * 62, 64 + d[1] * 62); g.lineTo(64 - d[1] * 3.4, 64 - d[0] * 3.4); g.fill(); });
      });
      const flat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
      const tones = ['#1257e0', '#0b46c4', '#2f7cff', '#ffffff', '#f3f6ff', '#e9eefc', '#0a2a7c', '#f40612', '#ffdc55', '#191c26', '#5aa9ff', '#d8e2f7'];
      const R = seeded(31415);
      // [côté, demi-longueur, distance du plan avant, angle]
      [['x', L / 2 + MZ, W / 2 + MX, -Math.PI / 2, 1], ['x', L / 2 + MZ, W / 2 + MX, Math.PI / 2, -1], ['z', W / 2 + MX, L / 2 + MZ, 0, -1], ['z', W / 2 + MX, L / 2 + MZ, Math.PI, 1]].forEach(function (s, si) {
        const h = s[1], g = new T.Group(), q = new Geo(); // repère local : face vers +z, le plan avant en z=0, profondeur vers -z
        const seg = (d0, y0, d1, y1, c) => q.quad([-(h + d0), y0, -d0], [h + d0, y0, -d0], [h + d1, y1, -d1], [-(h + d1), y1, -d1], c);
        seg(0, 1.15, .7, 1.15, '#2a3350');
        seg(.7, 1.3, 9, 6.6, '#1a3a8e'); seg(9, 6.6, 9, 7.6, '#0a1230'); seg(9, 7.6, 7.2, 7.6, '#070d22');
        seg(7.2, 9.3, 16, 16, '#173480'); seg(16, 16, 16, 20.4, '#11307e');
        seg(16.6, 20.4, 3.2, 23.2, '#16223f'); seg(3.2, 23.2, 3.2, 24.3, '#5e6f95'); seg(3.2, 24.3, 16.6, 22, '#33415f');
        for (let i = 1; i < 8; i++) { // marches
          const d = .7 + i * 1.04, y = 1.3 + i * .66; seg(d, y + .02, d + .16, y + .05, '#22356f');
          const d2 = 7.2 + i * 1.1, y2 = 9.3 + i * .84; seg(d2, y2 + .02, d2 + .16, y2 + .05, '#22356f');
        }
        for (let x = -h - 2; x <= h + 2; x += 5.2) { // charpente du toit
          q.box(x, 22.1, -9.4, .22, .5, 13.4, '#3f5180'); q.box(x, 18.4, -15.6, .5, 5, .5, '#0c1c4c');
        }
        for (let k = 0; k < 4; k++) seg(4.6 + k * 3.2, 22.4 - k * .68, 5.0 + k * 3.2, 22.3 - k * .68, '#5a6c9c');
        const ms = new T.Mesh(q.build(), flat); g.add(ms);
        const bq = new Geo(), rep = 2 * h / 18; bq.quad([-h, 0, 0], [h, 0, 0], [h, 1.2, 0], [-h, 1.2, 0], '#fff', [[0, 0], [rep, 0], [rep, 1], [0, 1]]); g.add(new T.Mesh(bq.build(), new T.MeshBasicMaterial({ map: boardTex, side: T.DoubleSide })));
        const fh = h + 7.2, fr = 2 * fh / 26, fq = new Geo(); fq.quad([-fh, 7.6, -7.2], [fh, 7.6, -7.2], [fh, 9.3, -7.2], [-fh, 9.3, -7.2], '#fff', [[0, 0], [fr, 0], [fr, 1], [0, 1]]); g.add(new T.Mesh(fq.build(), new T.MeshBasicMaterial({ map: fascTex, side: T.DoubleSide })));
        // foule
        const M = [], cols = [], info = [];
        for (let t = 0; t < 2; t++) for (let r = 0; r < 8; r++) {
          const d = t ? 7.6 + r * 1.06 : 1.0 + r * 1.0, y = t ? 9.55 + r * .81 : 1.45 + r * .635, hw = h + d - .6;
          for (let x = -hw; x <= hw; x += 1.06) {
            if (Math.abs((x + 200) % 14 - 7) < .62 || R() < .05) continue; // allées, places vides
            M.push(x + rnd(-.16, .16), y, -d); const c = _col.set(tones[Math.floor(R() * tones.length)]).convertLinearToSRGB(); cols.push(c.r, c.g, c.b);
            info.push(R(), R() < .5 ? 0 : 1, .08 + R() * .8, (t ? .92 : 1.02) - r * .045);
          }
        }
        const n = M.length / 3, im = new T.InstancedMesh(pg.clone(), cm, n), mt = new T.Matrix4();
        for (let i = 0; i < n; i++) { mt.makeTranslation(M[i * 3], M[i * 3 + 1], M[i * 3 + 2]); im.setMatrixAt(i, mt); }
        im.geometry.setAttribute('aCol', new T.InstancedBufferAttribute(new Float32Array(cols), 3)); im.geometry.setAttribute('aInfo', new T.InstancedBufferAttribute(new Float32Array(info), 4)); im.frustumCulled = false; g.add(im);
        // projecteurs
        const lp = []; for (let x = -h; x <= h; x += 3.4) lp.push(x, 23.0, -3.0);
        const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
        g.add(new T.Points(lg, new T.PointsMaterial({ map: star, size: 6.5, transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: 0xffe2b0 })));
        if (s[0] === 'x') { g.position.x = s[4] * s[2]; g.rotation.y = s[4] > 0 ? -Math.PI / 2 : Math.PI / 2; }
        else { g.position.z = s[4] * s[2]; g.rotation.y = s[4] < 0 ? 0 : Math.PI; }
        scene.add(g); stands.push({ g: g, ax: s[0], s: s[4], d: s[2] });
      });
    })();
    let excite = 0, exciteTo = 0;

    /* ============ 5. BALLE, DÉS, ACCESSOIRES ============ */
    const ball = { pos: v3(0, BRB, 0), spin: v3(), r: BRB, rTo: BRB, follow: null, vis: true };
    (function () {
      const f = (1 + Math.sqrt(5)) / 2, V = [], F = [];
      [[0, 1, f], [1, f, 0], [f, 0, 1]].forEach(b => { for (let a = -1; a <= 1; a += 2) for (let c = -1; c <= 1; c += 2) { const q = b.slice(); let k = 0; for (let i = 0; i < 3; i++) if (q[i]) { q[i] *= k ? c : a; k++; } V.push(v3(q[0], q[1], q[2]).normalize()); } });
      const g3 = 1 / f; for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) { for (let c = -1; c <= 1; c += 2) F.push(v3(a, b, c).normalize()); F.push(v3(0, a * f, b * g3).normalize(), v3(a * f, b * g3, 0).normalize(), v3(b * g3, 0, a * f).normalize()); }
      // l'icosaèdre (V) et le dodécaèdre (F) doivent être duaux : on vérifie l'orientation
      const best = F[0], dots = V.map(v => v.dot(best)).sort((a, b) => b - a); if (dots[0] - dots[2] > .02) V.forEach(v => { const t = v.x; v.x = v.z; v.z = t; });
      const tex = cv(512, 256, function (g, w, h) {
        const im = g.createImageData(w, h), d = im.data, q = v3();
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const th = (y + .5) / h * Math.PI, ph = (x + .5) / w * TAU; q.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
          let p1 = 0, h1 = 0, h2 = 0; for (let i = 0; i < 12; i++) p1 = Math.max(p1, q.dot(V[i])); for (let i = 0; i < 20; i++) { const e = q.dot(F[i]); if (e > h1) { h2 = h1; h1 = e; } else if (e > h2) h2 = e; }
          p1 /= 2.32744; h1 /= 2.26728; h2 /= 2.26728; const dk = p1 - h1; let c;
          if (dk > .0008) c = 16; else if (h1 - Math.max(h2, p1) < .0052) c = 92; else c = 252;
          const i = (y * w + x) * 4; d[i] = d[i + 1] = c; d[i + 2] = c + (c > 200 ? 3 : 6); d[i + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      });
      ball.g = outlined(new T.SphereGeometry(1, 28, 20), toon({ map: tex, emissive: 0x333333 }), OLball); scene.add(ball.g);
      ball.blob = new T.Mesh(blobGeo, blobMat); ball.blob.renderOrder = 1; scene.add(ball.blob);
    })();
    // anneau de possession sous la balle
    const ring = new T.Mesh(new T.RingGeometry(1.0, 1.28, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); ring.renderOrder = 3; scene.add(ring);
    const ring2 = new T.Mesh(new T.RingGeometry(1.28, 1.42, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: C.noir, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); ring2.renderOrder = 3; ring.add(ring2);

    // traînée de balle : ruban à trois traits
    const TR = 30, trail = { on: false, pts: [], w: 1 };
    (function () {
      const g = new T.BufferGeometry(), idx = [], uv = []; for (let i = 0; i < TR; i++) { uv.push(0, i / (TR - 1), 1, i / (TR - 1)); if (i < TR - 1) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(TR * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const t = cv(64, 128, function (c, w, h) { [[8, 5], [30, 12], [54, 6]].forEach(s => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); c.fillStyle = gr; c.beginPath(); c.moveTo(s[0], h); c.lineTo(s[0] - s[1] / 2, 0); c.lineTo(s[0] + s[1] / 2, 0); c.fill(); }); });
      trail.m = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: T.DoubleSide })); trail.m.frustumCulled = false; trail.m.renderOrder = 7; trail.m.visible = false; scene.add(trail.m);
    })();
    const _a = v3(), _b = v3(), _c = v3(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _m = new T.Matrix4(), _e = new T.Euler();
    function updateTrail() {
      const m = trail.m;
      if (trail.on) { trail.pts.unshift(ball.pos.clone()); if (trail.pts.length > TR) trail.pts.length = TR; } else if (trail.pts.length) trail.pts.length = Math.max(0, trail.pts.length - 2);
      m.visible = trail.pts.length > 2; if (!m.visible) return;
      const a = m.geometry.attributes.position, p = trail.pts, n = p.length;
      for (let i = 0; i < TR; i++) {
        const j = Math.min(i, n - 1), c = p[j], d = p[Math.min(n - 1, j + 1)], e = p[Math.max(0, j - 1)];
        _a.subVectors(e, d); if (_a.lengthSq() < 1e-8) _a.set(0, 0, 1); _b.subVectors(cam.position, c); _c.crossVectors(_a, _b).normalize().multiplyScalar(ball.r * .95 * trail.w * (1 - i / TR * .55));
        a.setXYZ(i * 2, c.x - _c.x, c.y - _c.y, c.z - _c.z); a.setXYZ(i * 2 + 1, c.x + _c.x, c.y + _c.y, c.z + _c.z);
      }
      a.needsUpdate = true;
    }

    /* ---- dés ---- */
    const FACE = { 3: v3(1, 0, 0), 4: v3(-1, 0, 0), 1: v3(0, 1, 0), 6: v3(0, -1, 0), 2: v3(0, 0, 1), 5: v3(0, 0, -1) };
    const dice = (function () {
      const g = new T.BoxGeometry(1, 1, 1, 6, 6, 6), P0 = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv, r = .17, vals = [3, 4, 1, 6, 2, 5], nf = 49;
      for (let i = 0; i < P0.count; i++) {
        _a.fromBufferAttribute(P0, i); _b.set(clamp(_a.x, -.5 + r, .5 - r), clamp(_a.y, -.5 + r, .5 - r), clamp(_a.z, -.5 + r, .5 - r)); _c.subVectors(_a, _b).normalize(); _a.copy(_b).addScaledVector(_c, r); P0.setXYZ(i, _a.x, _a.y, _a.z); Q.setXYZ(i, _c.x, _c.y, _c.z);
        const f = Math.floor(i / nf); U.setXY(i, (f % 3 + U.getX(i)) / 3, 1 - (Math.floor(f / 3) + 1 - U.getY(i)) / 2);
      }
      const pip = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
      const tx = (bg, ink) => cv(384, 256, function (c) { c.fillStyle = bg; c.fillRect(0, 0, 384, 256); vals.forEach((v, f) => { const x = f % 3 * 128 + 64, y = Math.floor(f / 3) * 128 + 64; pip[v].forEach(p => { c.fillStyle = v === 1 && bg === '#ffffff' ? C.rouge : ink; c.beginPath(); c.arc(x + p[0] * 31, y + p[1] * 31, v === 1 ? 22 : 14.5, 0, TAU); c.fill(); }); }); });
      const mw = toon({ map: tx('#ffffff', C.noir) }), mb = toon({ map: tx('#0a56d6', '#ffffff') });
      return [mw, mw, mb].map(m => { const d = outlined(g, m, outlineMat(C.noir, 1.3)); d.visible = false; scene.add(d); return { g: d, on: false }; });
    })();
    const DS = 1.15;
    function hideDice() { dice.forEach(d => { d.g.visible = false; }); }

    /* ---- accessoires tenus en main ---- */
    const props = {};
    (function () {
      const pl = (w, h, c) => { const g = new Geo(); g.box(0, 0, 0, w, h, .012, c); return outlined(g.build(), toon({ vertexColors: true }), outlineMat(C.noir, 1.2)); };
      props.yellow = pl(.15, .21, '#ffd900'); props.red = pl(.15, .21, C.rouge); [props.yellow, props.red].forEach(m => { m.position.set(0, -.15, .02); });
      const fl = new T.Group(), q = new Geo(); q.tube([[0, .06, 0, .013], [0, -.5, 0, .013]], 6, { color: '#22252e' }); fl.add(outlined(q.build(), toon({ vertexColors: true })));
      const ft = cv(64, 64, function (g) { g.fillStyle = '#ffdc55'; g.fillRect(0, 0, 64, 64); g.fillStyle = C.rouge; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); g.strokeStyle = C.noir; g.lineWidth = 4; g.strokeRect(0, 0, 64, 64); });
      const fg = new T.PlaneGeometry(.42, .34, 8, 2); fg.translate(.21, -.34, 0); props.flagGeo = fg; props.flagRest = Float32Array.from(fg.attributes.position.array);
      fl.add(new T.Mesh(fg, new T.MeshBasicMaterial({ map: ft, side: T.DoubleSide }))); fl.position.set(0, -.04, 0); props.flag = fl;
      const cu = new Geo(); cu.loft([[0, .001, .001], [.0, .075, .075], [.05, .07, .07], [.07, .025, .025], [.14, .02, .02], [.17, .05, .05], [.24, .105, .105], [.36, .12, .12], [.40, .135, .135], [.40, .11, .11], [.30, .085, .085], [.26, .01, .01]], 16, { color: '#ffc61a' });
      [-1, 1].forEach(s => cu.tube([[s * .10, .24, 0, .012], [s * .19, .28, 0, .013], [s * .19, .36, 0, .013], [s * .12, .385, 0, .012]], 6, { color: '#ffb000' }));
      props.cup = outlined(cu.build(), toon({ vertexColors: true, emissive: 0x3a2400 })); props.cup.visible = false; scene.add(props.cup);
      Object.keys(props).forEach(k => { if (props[k].isGroup) props[k].visible = false; });
    })();

    /* ---- confettis, éclats, herbe de premier plan ---- */
    const NC = 170, conf = [], confM = new T.InstancedMesh(new T.PlaneGeometry(.17, .28), new T.MeshBasicMaterial({ side: T.DoubleSide }), NC); confM.frustumCulled = false; confM.visible = false; scene.add(confM);
    (function () { const cs = ['#ffffff', C.rouge, '#0b4bd8', '#ffdc55', '#ffffff', C.rouge]; for (let i = 0; i < NC; i++) { conf.push({ p: v3(), v: v3(), r: rnd(0, 6), w: rnd(-9, 9), l: 0 }); confM.setColorAt(i, new T.Color(cs[i % cs.length])); } })();
    function confetti(at, n, spread, up) { let c = 0; for (let i = 0; i < NC && c < n; i++) if (conf[i].l <= 0) { const f = conf[i]; f.p.copy(at).add(_a.set(rnd(-1, 1) * spread, rnd(0, 1), rnd(-1, 1) * spread)); f.v.set(rnd(-4, 4), rnd(.5, 1) * up, rnd(-4, 4)); f.l = rnd(2.2, 3.8); c++; } }
    const NS = 46, shards = [], shM = new T.InstancedMesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.05, -.03, 0, .05, -.03, 0, 0, .62, 0], 3)), new T.MeshBasicMaterial({ side: T.DoubleSide }), NS); shM.frustumCulled = false; shM.visible = false; scene.add(shM);
    for (let i = 0; i < NS; i++) { shards.push({ p: v3(), v: v3(), l: 0, m: 1 }); shM.setColorAt(i, new T.Color('#fff')); }
    function burst(at, dir, n, cols, sp) { let c = 0; for (let i = 0; i < NS && c < n; i++) if (shards[i].l <= 0) { const f = shards[i]; f.p.copy(at); f.v.set(dir.x + rnd(-.8, .8), dir.y + rnd(0, 1), dir.z + rnd(-.8, .8)).normalize().multiplyScalar(rnd(.4, 1) * sp); f.l = f.m = rnd(.25, .55); shM.setColorAt(i, _col.set(cols[c % cols.length])); c++; } shM.instanceColor.needsUpdate = true; }
    function updateParts(dt) {
      let on = false;
      for (let i = 0; i < NC; i++) { const f = conf[i]; if (f.l > 0) { on = true; f.l -= dt; f.v.y -= 7 * dt; f.v.multiplyScalar(1 - 1.7 * dt); f.p.addScaledVector(f.v, dt); if (f.p.y < .05) { f.p.y = .05; f.v.set(0, 0, 0); f.w = 0; } f.r += f.w * dt; _q.setFromEuler(_e.set(f.r, f.r * .7, f.r * 1.3)); _m.compose(f.p, _q, _c.setScalar(Math.min(1, f.l * 2))); } else _m.makeScale(0, 0, 0); confM.setMatrixAt(i, _m); }
      if (on || confM.visible) confM.instanceMatrix.needsUpdate = true; confM.visible = on; on = false;
      for (let i = 0; i < NS; i++) { const f = shards[i]; if (f.l > 0) { on = true; f.l -= dt; f.v.y -= 9 * dt; f.p.addScaledVector(f.v, dt); _q.setFromUnitVectors(_a.set(0, 1, 0), _b.copy(f.v).normalize()); const k = f.l / f.m; _m.compose(f.p, _q, _c.set(k, clamp(f.v.length() * .12, .3, 1.8) * k, k)); } else _m.makeScale(0, 0, 0); shM.setMatrixAt(i, _m); }
      if (on || shM.visible) shM.instanceMatrix.needsUpdate = true; shM.visible = on;
    }
    const NT = 1300, tuft = new T.InstancedMesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.022, 0, 0, .022, 0, 0, .03, .17, 0], 3)), new T.MeshBasicMaterial({ side: T.DoubleSide }), NT); tuft.frustumCulled = false; tuft.visible = false; scene.add(tuft);
    (function () { const cs = ['#2c7416', '#3f9a26', '#58b532', '#6cc43c', '#245f12']; for (let i = 0; i < NT; i++) { const r = Math.sqrt(Math.random()) * 9.5, a = Math.random() * TAU; _q.setFromEuler(_e.set(rnd(-.4, .4), rnd(0, 6), rnd(-.5, .5))); _m.compose(_a.set(Math.cos(a) * r, 0, Math.sin(a) * r), _q, _c.set(1, rnd(.45, 1.15), 1)); tuft.setMatrixAt(i, _m); tuft.setColorAt(i, new T.Color(cs[i % cs.length])); } })();

    /* ---- effectifs ---- */
    const teams = [
      [{ num: 10, hair: '#33190f', style: 'pics', skin: C.peau[0] }, { num: 8, hair: '#e0b254', style: 'pics', skin: C.peau[3], band: true }, { num: 17, hair: '#1a1210', style: 'boucles', skin: C.peau[1] }],
      [{ num: 9, hair: '#1d1a20', style: 'court', skin: C.peau[1] }, { num: 8, hair: '#2a1610', style: 'boucles', skin: C.peau[0] }, { num: 6, hair: '#15131a', style: 'pics', skin: C.peau[2], band: true }]
    ].map((t, p) => t.map((o, i) => makeChar(Object.assign({ kit: p ? 'bleu' : 'blanc', team: p, seed: 101 + p * 37 + i * 13 }, o))));
    const keepers = [makeChar({ kit: 'vert', num: 1, team: 0, hair: '#5a2a14', style: 'pics', skin: C.peau[0], seed: 71 }), makeChar({ kit: 'vert', num: 1, team: 1, hair: '#17141a', style: 'court', skin: C.peau[1], seed: 83 })];
    const ref = makeChar({ kit: 'arbitre', num: 0, team: -1, hair: '#241a16', style: 'court', skin: C.peau[0], seed: 55 }), lines = makeChar({ kit: 'arbitre', num: 0, team: -1, hair: '#6b4526', style: 'court', skin: C.peau[3], seed: 59 });
    ref.vis = lines.vis = false;
    ref.b.haR.add(props.yellow); ref.b.haR.add(props.red); lines.b.haR.add(props.flag);
    const chars = teams[0].concat(teams[1], keepers, [ref, lines]);
    const players = teams[0].concat(teams[1], keepers);

    /* ============ 6. EFFETS 2D ============ */
    const fx = []; let ovDirty = false, OW = 1, OH = 1, shake = 0;
    function addFx(f) { f.t = 0; if (RM && f.k !== 'title') return f; fx.push(f); return f; }
    const flash = (a, d, c) => addFx({ k: 'flash', a: a, d: d || .16, c: c || '255,255,255' });
    const radial = (at, d, o) => addFx(Object.assign({ k: 'radial', at: at, d: d, a: .9, n: 70, inner: .33 }, o));
    const streak = (d, ang, o) => addFx(Object.assign({ k: 'streak', d: d, ang: ang, a: .85, n: 22 }, o));
    const bolt = (at, d) => addFx({ k: 'bolt', at: at, d: d });
    const pow = (at, d, r, c) => addFx({ k: 'pow', at: at, d: d, r: r || .17, c: c || '#fff', rot: rnd(0, 1) });
    const bump = a => { if (!RM) shake = Math.max(shake, a); };
    function proj(v) { if (typeof v === 'function') v = v(); if (v.ecran) return v.ecran; _a.copy(v).project(cam); return [(_a.x * .5 + .5) * OW, (-.5 * _a.y + .5) * OH, _a.z < 1]; }
    function stepFx(dt) { for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.t >= f.d || f.off) fx.splice(i, 1); } }
    function drawFx() {
      if (!fx.length) { if (ovDirty) { o2.clearRect(0, 0, OW, OH); ovDirty = false; } return; }
      o2.clearRect(0, 0, OW, OH); ovDirty = true; const g = o2, M = Math.max(OW, OH), m = Math.min(OW, OH);
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i], k = f.t / f.d;
        const fade = Math.min(1, k * 8) * Math.min(1, (1 - k) * 4);
        if (f.k === 'flash') { g.fillStyle = 'rgba(' + f.c + ',' + (f.a * (1 - k)) + ')'; g.fillRect(0, 0, OW, OH); }
        else if (f.k === 'radial') { // traits de concentration
          const c = proj(f.at), R = seeded(1 + Math.floor(f.t * 22) * 7919 + 13); g.globalAlpha = f.a * fade;
          for (let j = 0; j < f.n; j++) { const a = R() * TAU, w = .004 + R() * .020, r0 = m * (f.inner + R() * .34) * (OW < OH ? 1.15 : 1), r1 = M * 1.5; g.fillStyle = f.ink && R() < .35 ? C.noir : '#fff'; g.beginPath(); g.moveTo(c[0] + Math.cos(a) * r0, c[1] + Math.sin(a) * r0); g.lineTo(c[0] + Math.cos(a - w) * r1, c[1] + Math.sin(a - w) * r1); g.lineTo(c[0] + Math.cos(a + w) * r1, c[1] + Math.sin(a + w) * r1); g.fill(); }
        } else if (f.k === 'streak') { // traits de vitesse
          const R = seeded(3 + Math.floor(f.t * 20) * 104729 + 7), ca = Math.cos(f.ang), sa = Math.sin(f.ang); g.globalAlpha = f.a * fade; g.fillStyle = '#fff';
          for (let j = 0; j < f.n; j++) { let v = R() * 2 - 1; v = Math.sign(v) * (.25 + .75 * Math.abs(v)); const u = (R() - .5) * M * 1.3, l = M * (.12 + R() * .5), h = 1 + R() * m * .008, x = OW / 2 + ca * u - sa * v * M * .55, y = OH / 2 + sa * u + ca * v * M * .55; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca * l - sa * h, y + sa * l + ca * h); g.lineTo(x + ca * l * .8 + sa * h, y + sa * l * .8 - ca * h); g.fill(); }
        } else if (f.k === 'bolt') { // éclair d'interception
          const c = proj(f.at), R = seeded(5 + Math.floor(f.t * 14) * 977); g.globalAlpha = fade; g.lineJoin = 'miter';
          for (let b = 0; b < 3; b++) {
            const a0 = -Math.PI / 2 + (b - 1) * .75 + (R() - .5) * .3, len = m * (b === 1 ? .95 : .62), pts = [], n = 6;
            for (let j = 0; j <= n; j++) { const d = len * (1 - j / n), o = j && j < n ? (j % 2 ? 1 : -1) * m * (.035 + R() * .04) : 0; pts.push([c[0] + Math.cos(a0) * d - Math.sin(a0) * o, c[1] + Math.sin(a0) * d + Math.cos(a0) * o]); }
            const poly = w => { g.beginPath(); for (let j = 0; j <= n; j++) { const q = w * (j / n * .85 + .15) * (j === n ? 0 : 1); g.lineTo(pts[j][0] - q, pts[j][1]); } for (let j = n; j >= 0; j--) { const q = w * (j / n * .85 + .15) * (j === n ? 0 : 1); g.lineTo(pts[j][0] + q, pts[j][1]); } g.closePath(); };
            const w = m * (b === 1 ? .034 : .020); poly(w); g.lineWidth = m * .020; g.strokeStyle = C.noir; g.stroke(); g.fillStyle = '#8a55ff'; g.fill(); poly(w * .5); g.fillStyle = '#fff'; g.fill();
          }
        } else if (f.k === 'eclairs') { // coup de sifflet : trois éclairs, comme sur la carte Faute
          const c = proj(f.at), R = seeded(9 + Math.floor(f.t * 14) * 331), ec = m * .30 * outC(Math.min(1, k * 3)); g.globalAlpha = fade;
          [[-.95, 1], [-.45, 1.15], [.08, .72]].forEach(b => {
            const a = b[0] + (R() - .5) * .12, L = ec * b[1], w = m * .020, ux = Math.cos(a), uy = Math.sin(a), q = (d, o) => [c[0] + ux * (m * .045 + d * L) - uy * o * w, c[1] + uy * (m * .045 + d * L) + ux * o * w];
            const pts = [q(0, 0), q(.46, -1.5), q(.42, -.1), q(1, -.5), q(.52, 1.3), q(.56, .2)]; g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.lineJoin = 'miter'; g.lineWidth = m * .014; g.strokeStyle = '#d5121e'; g.stroke(); g.fillStyle = '#fff'; g.fill();
          });
        } else if (f.k === 'pow') { // étoile d'impact
          const c = proj(f.at), s = m * f.r * (.55 + .6 * outC(Math.min(1, k * 2.2))), R = seeded(17), star = (q, col) => { g.fillStyle = col; g.beginPath(); for (let j = 0; j < 26; j++) { const a = j / 26 * TAU + f.rot, r = (j & 1 ? .46 : .8 + R() * .5) * q; g.lineTo(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); } g.fill(); };
          g.globalAlpha = Math.min(1, (1 - k) * 3); star(s * 1.16, C.noir); star(s, f.c); star(s * .55, '#fff');
        }
        g.globalAlpha = 1;
      }
    }

    /* ============ 7. CAMÉRA ============ */
    // une pose : p position, t visée, vf champ vertical mini, hf champ horizontal mini, sy décalage écran
    let CW = 1, CHh = 1, insets = { top: 0, bottom: 0 }, az = 0, azA = null, fit = null, clock = 0;
    const cur = { p: v3(0, 40, 40), t: v3(), vf: 30, sy: 0, roll: 0 }, from = { p: v3(), t: v3(), vf: 30, sy: 0, roll: 0 };
    let shotCam = null, shotT = 0, blend = null, view = 'board';
    const aspect = () => CW / CHh;
    const freeSy = k => { const f = CHh - insets.top - insets.bottom; return (1 - 2 * (insets.top + f / 2) / CHh) * (k == null ? 1 : k); };
    function fovOf(vf, hf) { const v = hf ? 2 * Math.atan(Math.tan(hf * RAD / 2) / aspect()) / RAD : 0; return clamp(Math.max(vf, v), 10, 88); }
    const tmp = new T.PerspectiveCamera(30, 1, .1, 500);
    function boardFit() {
      const key = [CW, CHh, insets.top, insets.bottom].join(); if (fit && fit.key === key) return fit;
      const fh = Math.max(80, CHh - insets.top - insets.bottom), ratio = fh / CW, s = clamp(ratio * W / L * 1.06, .46, .90), pitch = Math.asin(s), vf = 26;
      const pts = []; [-1, 1].forEach(a => { pts.push([a * (W / 2 + .5), 0, L / 2 + .5], [a * (W / 2 + .5), 0, -L / 2 - .5], [a * GW / 2, GH, -L / 2], [a * GW / 2, 0, L / 2 + GD]); });
      tmp.fov = vf; tmp.aspect = aspect(); let lo = 15, hi = 260, mid = 0;
      const box = d => { tmp.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d); tmp.lookAt(0, 0, 0); tmp.updateProjectionMatrix(); tmp.updateMatrixWorld(true); let x = 0, y0 = 9, y1 = -9; pts.forEach(q => { _a.set(q[0], q[1], q[2]).project(tmp); if (_a.z > 1 || _a.z < -1) x = 99; x = Math.max(x, Math.abs(_a.x)); y0 = Math.min(y0, _a.y); y1 = Math.max(y1, _a.y); }); mid = (y0 + y1) / 2; return x * CW / 2 <= CW / 2 - 6 && (y1 - y0) * CHh / 2 <= fh - 8; };
      for (let i = 0; i < 26; i++) { const d = (lo + hi) / 2; if (box(d)) hi = d; else lo = d; } box(hi);
      return fit = { key: key, d: hi, pitch: pitch, vf: vf, sy: freeSy() - mid };
    }
    let zoom = 0; // petit coup de zoom sur le plateau
    function boardPose(o) { const f = boardFit(), d = f.d * (1 - zoom * .06); o.p.set(Math.sin(az) * Math.cos(f.pitch) * d, Math.sin(f.pitch) * d, Math.cos(az) * Math.cos(f.pitch) * d); o.t.set(0, 0, 0); o.vf = f.vf; o.sy = f.sy; o.roll = 0; }
    function menuPose(o) { const a = clock * .07 + .7, r = 13.5 + Math.sin(clock * .11) * 2; o.p.set(Math.sin(a) * r, 2.1 + Math.sin(clock * .13) * .9, Math.cos(a) * r); o.t.set(-Math.sin(a) * 5, 5.2, -Math.cos(a) * 5); o.vf = fovOf(46, 44); o.sy = 0; o.roll = 0; }
    const want = { p: v3(), t: v3(), vf: 30, sy: 0, roll: 0 };
    function setCam(fn, dur) { // fn(t) -> {p,t,vf,hf,roll} en coordonnées monde, ou null = plateau
      from.p.copy(cur.p); from.t.copy(cur.t); from.vf = cur.vf; from.sy = cur.sy; from.roll = cur.roll;
      if (RM && dur > .3) dur = .3; blend = dur ? { t: 0, d: dur } : null; shotCam = fn; shotT = 0;
    }
    function updateCam(dt) {
      if (azA) { azA.t += dt; const k = Math.min(1, azA.t / azA.d); az = lerp(azA.a, azA.b, smooth(k)); if (k >= 1) { az = azA.b; azA = null; } }
      shotT += dt;
      if (shotCam) { const q = shotCam(shotT); want.p.copy(q.p); want.t.copy(q.t); want.vf = fovOf(q.vf || 40, q.hf); want.roll = q.roll || 0; want.sy = freeSy(.8); }
      else if (mode === 'menu') menuPose(want); else boardPose(want);
      if (blend) {
        blend.t += dt; const k = Math.min(1, blend.t / blend.d), e = smooth(k);
        cur.p.lerpVectors(from.p, want.p, e); cur.p.y += Math.sin(e * Math.PI) * Math.min(6, from.p.distanceTo(want.p) * .06);
        cur.t.lerpVectors(from.t, want.t, e); cur.vf = lerp(from.vf, want.vf, e); cur.sy = lerp(from.sy, want.sy, e); cur.roll = lerp(from.roll, want.roll, e); if (k >= 1) blend = null;
      } else { cur.p.copy(want.p); cur.t.copy(want.t); cur.vf = want.vf; cur.sy = want.sy; cur.roll = want.roll; }
      cam.position.copy(cur.p); if (cam.position.y < .16) cam.position.y = .16;
      if (shake > .002) { const s = shake * Math.min(1, cur.p.distanceTo(cur.t) * .05 + .3); cam.position.x += Math.sin(clock * 71) * s; cam.position.y += Math.sin(clock * 89 + 1) * s * .8; shake *= Math.exp(-dt * 6.5); } else shake = 0;
      cam.fov = cur.vf; cam.aspect = aspect(); cam.up.set(0, 1, 0); cam.lookAt(cur.t); if (cur.roll) cam.rotateZ(cur.roll * RAD);
      uThick.value = (view === 'board' ? 1.25 : 2.1) * clamp(Math.min(CW, CHh) / 420, .8, 1.5) * 2 * Math.tan(cur.vf * RAD / 2) / CHh; // contour constant en pixels
      cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] -= cur.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(true);
      stands.forEach(s => { const c = (s.ax === 'x' ? cam.position.x : cam.position.z) * s.s; s.g.visible = c < s.d - .15; });
    }

    /* ============ 8. VIE DU PLATEAU ============ */
    let mode = 'off', bcell = { row: 0, lane: 0 }, poss = 0, cxCur = null, queue = [], speed = 1, hold = null, shot = null, blobs = false, celeb = null;
    const other = p => 1 - p;
    /* ---- mode Stratège : les joueurs tiennent les cases du moteur ---- */
    let pions = null; const socles = [];
    function poserSocles() {
      if (!socles.length) for (let i = 0; i < 6; i++) {
        const g = new T.Group(), rond = (r, c, y, o) => { const m = new T.Mesh(new T.CircleGeometry(r, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.position.y = y; m.renderOrder = 2; g.add(m); };
        rond(1.72, C.noir, .012, .85); rond(1.5, i < 3 ? '#ffffff' : '#1f6bff', .014, .92); g.visible = false; g.neuf = true; scene.add(g); socles.push(g);
      }
      socles.forEach((g, i) => { const c = pions && pions.pions[i < 3 ? 0 : 1][i % 3]; g.actif = !!c; if (c) { const q = cellPos(c); if (g.neuf) g.position.set(q.x, 0, q.z); g.neuf = false; g.but = q; } else g.neuf = true; });
    }
    function majSocles(dt) { const on = view === 'board', k = 1 - Math.exp(-dt * 9); socles.forEach(g => { g.visible = on && g.actif; if (g.but) { g.position.x += (g.but.x - g.position.x) * k; g.position.z += (g.but.z - g.position.z) * k; } }); }
    function formationStratege() {
      const b = cellPos(bcell);
      [0, 1].forEach(q => {
        const t = teams[q], l = pions.pions[q], h = q === poss && q === pions.poss ? pions.porteur : -1, reste = t.slice(), ordre = [];
        const prendre = c => { let k = 0, d = 1e9; reste.forEach((x, i) => { const e = Math.hypot(x.x - c.x, x.z - c.z) + (x.hors ? 500 : 0); if (e < d) { d = e; k = i; } }); return reste.splice(k, 1)[0]; };
        if (h >= 0) { const c = prendre(b), dir = q === 0 ? -1 : 1; c.home.x = b.x - (b.x > 1 ? -1 : 1) * 1.55; c.home.z = b.z - dir * .7; c.hors = false; ordre.push(c); }
        l.forEach((x, i) => { if (i === h) return; const p = cellPos(x), c = prendre(p); c.home.x = p.x; c.home.z = p.z; c.hors = false; ordre.push(c); });
        reste.forEach(c => { c.hors = true; if (view === 'board') c.vis = false; });
        ordre.concat(reste).forEach((c, i) => { t[i] = c; if (!c.hors && view === 'board') c.vis = true; });
      });
      keepers.forEach((k, p) => { k.home.x = ballInZone(p) ? 3.1 : clamp(b.x * .18, -2.6, 2.6); k.home.z = (p === 0 ? 1 : -1) * (L / 2 - .75); });
    }
    function setPawns(o, muet) { // muet : on retient les places, l'animation en cours s'en sert
      pions = o || null; poserSocles(); if (!o) { players.forEach(c => { c.hors = false; }); return; }
      if (muet) return; bcell = { row: o.balle.row, lane: o.balle.lane };
      if (view === 'board') { ballToCell(.35); setPoss(o.poss); }
    }
    const engagement = () => (pions ? { row: pions.balle.row, lane: pions.balle.lane } : { row: 0, lane: 0 });
    function formation() {
      if (pions) return formationStratege();
      const b = cellPos(bcell), a = teams[poss], d = teams[1 - poss], dir = poss === 0 ? -1 : 1, sx = b.x > 1 ? -1 : 1, X = W / 2 - 1.1, Z = L / 2 - .9;
      const set = (c, x, z) => { c.home.x = clamp(x, -X, X); c.home.z = clamp(z, -Z, Z); };
      set(a[0], b.x - 2.1 * sx, b.z - dir * .55); // à côté de la balle, jamais devant
      set(a[1], sx * W * .27, b.z + dir * D * .95); set(a[2], (b.x || -sx * 3) * .9 - sx * 2.2, b.z - dir * D * 1.35);
      set(d[0], b.x * .72 + sx * 1.7, b.z + dir * 2.9); set(d[1], sx * W * .36, b.z + dir * D * 1.75); set(d[2], -sx * W * .16, b.z + dir * D * 1.7);
      keepers.forEach((k, p) => { k.home.x = ballInZone(p) ? 3.1 : clamp(b.x * .18, -2.6, 2.6); k.home.z = (p === 0 ? 1 : -1) * (L / 2 - .75); });
      for (let n = 0; n < 8; n++) for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { // on s'écarte
        const p = players[i].home, q = players[j].home; let dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l > 2.5) continue; if (l < .01) { dx = 1; l = 1; }
        const m = (2.5 - l) / 2 / l, ki = players[i].gk ? 0 : 1, kj = players[j].gk ? 0 : 1; p.x = clamp(p.x - dx * m * ki, -X, X); p.z = clamp(p.z - dz * m * ki, -Z, Z); q.x = clamp(q.x + dx * m * kj, -X, X); q.z = clamp(q.z + dz * m * kj, -Z, Z);
      }
      players.forEach(c => { if (c.gk) return; const dx = c.home.x - b.x, dz = c.home.z - b.z, l = Math.hypot(dx, dz), m = 1.7; if (l < m) { const k = l < .01 ? 0 : m / l; c.home.x = b.x + (k ? dx * k : -dir * 0 + m); c.home.z = b.z + dz * k; } });
    }
    function toHomes() { players.forEach(c => { c.x = c.home.x; c.z = c.home.z; c.y = 0; }); }
    const turnTo = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };
    function autoChar(c, dt) {
      const dx = c.home.x - c.x, dz = c.home.z - c.z, l = Math.hypot(dx, dz), sp = Math.max(c.sp, 5), k = 1 - Math.exp(-dt * 12);
      if (l > .08) {
        const st = Math.min(l, sp * dt); c.x += dx / l * st; c.z += dz / l * st;
        if (l > .5 && !(c.gk && l < 4)) { c.ph += dt * clamp(sp * 1.3, 9, 17); c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), k); easePose(c, runPose(c.ph), k); return; }
      } else c.sp = 0;
      c.ph += dt; c.yaw = turnTo(c.yaw, Math.atan2(ball.pos.x - c.x, ball.pos.z - c.z), k * .7);
      easePose(c, c.gk ? readyPose(c.ph * .5) : idlePose(c.ph), k * .8);
    }
    function hurry(t) { players.forEach(c => { if (c.auto) c.sp = Math.max(6, Math.hypot(c.home.x - c.x, c.home.z - c.z) / t); }); }

    // retour à la vue plateau (fluide, sans bloquer le jeu)
    function goBoard(dur) {
      if (shot || view !== 'board') { shot = null; hold = null; celeb = null; }
      if (arbitre) arbitre.cacher(); view = 'board'; hideDice(); hideProps(); trail.on = false; ref.vis = lines.vis = false; tuft.visible = false; exciteTo = .12;
      fx.forEach(f => { if (f.k === 'radial' || f.k === 'streak') f.off = true; });
      players.forEach(c => { c.joy(false); c.vis = true; c.auto = true; c.loop = null; c.air = false; c.y = 0; c.k = 1; c.ph = Math.random() * 6; });
      ball.vis = true; ball.follow = null; ball.rTo = BRB; charKTo = CH * 1.35; ball.spin.set(0, 0, 0);
      formation(); hurry(.7); setCam(null, dur == null ? .7 : dur);
      if (dur === 0) { charK = charKTo; ball.r = ball.rTo; toHomes(); }
    }
    let glide = null;
    function ballToCell(d) { const c = cellPos(bcell); if (d && ball.vis && !asleep()) { ball.follow = null; glide = { t: 0, d: d, a: ball.pos.clone(), b: c }; return; } glide = null; ball.pos.set(c.x, ball.r, c.z); }
    function ensureBoard() { glide = null; if (view !== 'board') { ballToCell(); goBoard(.6); } }

    /* ---- cases cibles ---- */
    let targets = [], tcb = null; const tm = [];
    const tFill = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), tEdge = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), tInk = new T.MeshBasicMaterial({ color: C.noir, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    function clearTargets() { targets = []; tcb = null; tm.forEach(m => { scene.remove(m); m.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }); tm.length = 0; canvas.style.cursor = ''; }
    function setTargets(cells, cb) {
      clearTargets(); if (!cells || !cells.length) return;
      if (!cxCur && view !== 'board') ensureBoard();
      targets = cells.map(c => ({ row: c.row, lane: c.lane })); tcb = cb;
      targets.forEach(function (c) {
        const r = cellRect(c), p = cellPos(c), w = (r.x1 - r.x0) / 2 - .18, h = (r.z1 - r.z0) / 2 - .18, g = new T.Group(); g.position.set(p.x, .02, p.z);
        const fr = (t, m, o, ro) => { const q = new Geo(), a = w - o, b = h - o, x = a - t, z = b - t;[[-a, -b, a, -z], [-a, z, a, b], [-a, -z, -x, z], [x, -z, a, z]].forEach(e => q.quad([e[0], 0, e[3]], [e[2], 0, e[3]], [e[2], 0, e[1]], [e[0], 0, e[1]], '#fff')); const n = new T.Mesh(q.build(), m); n.renderOrder = ro; g.add(n); };
        const f = new T.Mesh(new T.PlaneGeometry(w * 2, h * 2).rotateX(-Math.PI / 2), tFill); f.renderOrder = 3; g.add(f);
        fr(.52, tInk, -.08, 4); fr(.34, tEdge, 0, 5);
        // chevron dans le sens de l'attaque du joueur en bas d'écran
        const q = new Geo(), u = Math.min(w, h) * .62, k = u * .42; const chev = (s, y) => { q.quad([-u * s, y, k * s], [0, y, -k * s], [0, y, -k * s + u * .55 * s], [-u * s, y, k * s + u * .55 * s], '#fff'); q.quad([0, y, -k * s], [u * s, y, k * s], [u * s, y, k * s + u * .55 * s], [0, y, -k * s + u * .55 * s], '#fff'); }; chev(1, .01);
        const cm = new T.Mesh(q.build(), tEdge); cm.renderOrder = 5; cm.rotation.y = view0 ? Math.PI : 0; g.chev = cm; g.add(cm); scene.add(g); tm.push(g);
      });
    }
    let view0 = 0;
    function updateTargets() { if (!tm.length) return; const s = .5 + .5 * Math.sin(clock * 6), on = view === 'board'; tFill.opacity = .30 + .28 * s; tEdge.opacity = 1; tm.forEach(g => { g.visible = on; g.chev.position.z = (view0 ? 1 : -1) * s * .4; }); }
    function pick(x, y) {
      if (!targets.length || view !== 'board') return null; const r = el.getBoundingClientRect();
      _a.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1, .5).unproject(cam).sub(cam.position).normalize(); if (_a.y > -.01) return null;
      const t = -cam.position.y / _a.y, px = cam.position.x + _a.x * t, pz = cam.position.z + _a.z * t, margin = Math.max(1.6, 26 / (CW / (2 * Math.tan(cam.fov * RAD / 2) * aspect() * cam.position.length()))); let best = null, bd = margin;
      targets.forEach(c => { const q = cellRect(c), d = Math.hypot(Math.max(q.x0 - px, 0, px - q.x1), Math.max(q.z0 - pz, 0, pz - q.z1)); if (d < bd) { bd = d; best = c; } }); return best;
    }
    let down = null;
    const onDown = e => { if (e.isPrimary === false) { down = null; return; } down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; };
    const onUp = e => { const d = down; down = null; if (!d || e.pointerId !== d.id || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 900) return; const c = pick(e.clientX, e.clientY); if (c && tcb) { const f = tcb; pow(cellPos(c).setY(.1), .22, .09); f({ row: c.row, lane: c.lane }); } };
    const onMove = e => { if (e.pointerType === 'mouse' && targets.length) canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : ''; };
    const onCancel = () => { down = null; };
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp); el.addEventListener('pointermove', onMove); el.addEventListener('pointercancel', onCancel);

    /* ============ 9. CINÉMATIQUES ============
       Tout est écrit dans le repère de l'attaquant : but en z=0, terrain vers +z,
       droite de l'écran = +x quand on regarde le but. fr(p) convertit en monde. */
    const cue = n => { try { window.dispatchEvent(new CustomEvent('shukik:cue', { detail: n })); } catch (e) { } };
    const DUR = RM ? .6 : 1;
    function fr(p) {
      const s = p === 0 ? 1 : -1;
      return {
        p: p, s: s, v: (x, y, z) => v3(s * x, y, s * (z - L / 2)), dir: (x, y, z) => v3(s * x, y, s * z),
        put: (c, x, z, yaw) => { c.x = s * x; c.z = s * (z - L / 2); if (yaw != null) c.yaw = yaw + (s > 0 ? 0 : Math.PI); },
        lx: w => s * w.x, lz: w => s * w.z + L / 2,
        cam: (fn, d) => setCam(t => { const q = fn(t); return { p: v3(s * q.p[0], q.p[1], s * (q.p[2] - L / 2)), t: v3(s * q.t[0], q.t[1], s * (q.t[2] - L / 2)), vf: q.vf, hf: q.hf, roll: q.roll }; }, d)
      };
    }
    function cine(x, z, r) { // passe en échelle cinéma ; centre d'intérêt en monde
      if (arbitre) arbitre.cacher(); view = 'cine'; glide = null; charK = charKTo = CH; ball.r = ball.rTo = BR; ball.follow = null; hold = null; hideDice(); hideProps(); tuft.visible = quality < 3; tuft.position.set(x, 0, z); focus.set(x, 0, z); focusR = r || 13;
      ref.vis = lines.vis = false; players.forEach(c => { c.joy(false); c.auto = false; c.vis = false; c.loop = null; c.air = false; c.y = 0; c.k = 1; });
    }
    const focus = v3(); let focusR = 13;
    function hideProps() { props.yellow.visible = props.red.visible = props.flag.visible = props.cup.visible = false; }
    function actor(c, fn) { c.vis = true; c.auto = false; c.loop = fn || null; c.lt = Math.random() * 3; return c; }
    const loopRun = (sx, sz, o) => (c, dt) => { c.ph += dt * 14; c.x += sx * dt; c.z += sz * dt; setPose(c, runPose(c.ph, o)); };
    const loopOf = f => (c, dt) => { c.lt += dt; easePose(c, f(c.lt), 1 - Math.exp(-dt * 14)); };
    function hands(c, out) { c.g.updateMatrixWorld(true); c.b.haR.getWorldPosition(out); c.b.haL.getWorldPosition(_b); return out.add(_b).multiplyScalar(.5); }

    const SPOT = { shot: 10.5, penalty: 8.5, shootout: 8.5, freekick: 13 };
    // met en place tireur, gardien, figurants. renvoie le décor du tir
    function stageShot(p, kind) {
      const F = fr(p), a = teams[p], d = teams[1 - p], gk = keepers[1 - p], bz = SPOT[kind], c = F.v(0, 0, bz - 3); cine(c.x, c.z, 15);
      const st = actor(a[0]); actor(gk, loopOf(readyPose)); F.put(gk, 0, .5, 0); setPose(gk, POSE.ready);
      ball.vis = true; ball.pos.copy(F.v(0, BR, bz)); ball.spin.set(0, 0, 0);
      if (kind === 'shot') { // ça revient de partout
        const r = (c, x, z, sx) => { actor(c, loopRun(F.s * sx, F.s * -2.4)); F.put(c, x, z, Math.PI + (x > 0 ? .5 : -.5)); };
        r(d[0], -4.6, bz + .6, .9); r(d[1], 5.8, bz - 3.6, -.8); r(a[1], -7.2, bz - 4.5, .3);
      } else if (kind === 'freekick') {
        d.forEach((c, i) => { actor(c, loopOf(() => POSE.wall)); F.put(c, -1.35 + i * 1.08, bz - 5.6, 0); setPose(c, POSE.wall); });
        actor(a[1], loopOf(idlePose)); F.put(a[1], 6.2, bz - 4.5, Math.PI + .4);
      } else { [d[0], d[1], a[1], a[2]].forEach((c, i) => { actor(c, loopOf(idlePose)); F.put(c, [-7.5, 7.5, -6.2, 6.3][i], bz + 4.6 + (i % 2), Math.PI); }); }
      return { p: p, F: F, st: st, gk: gk, a: a, d: d, bz: bz, kind: kind };
    }
    // course d'élan puis frappe ; la promesse se résout à l'impact
    async function kick(cx, s, d1) {
      const F = s.F, st = s.st, bz = s.bz, x0 = .20, z0 = bz + 3.6, z1 = bz + .86;
      st.loop = null; const ph0 = Math.PI * -.9;
      await cx.T((d1 || .40) * DUR, (e, k) => { F.put(st, x0, lerp(z0, z1 + .55, k), Math.PI + .12 * (1 - k)); const r = runPose(ph0 + k * 8.2, { sp: 16 }); setPose(st, k < .72 ? r : mix(r, POSE.wind, smooth((k - .72) / .28))); });
      await cx.T(.17 * DUR, (e, k) => { F.put(st, x0, lerp(z1 + .55, z1, k), Math.PI); setPose(st, k < .35 ? POSE.wind : mix(POSE.wind, POSE.strike, inC((k - .35) / .65))); });
      cue('frappe'); const b = ball.pos.clone(); flash(.5, .11); pow(b, .26, .20); radial(() => ball.pos, .34, { ink: true, inner: .26, n: 95 }); bump(.32);
      burst(b, F.dir(0, .5, .5), 26, ['#ffffff', C.noir, '#2c7416', '#58b532'], 9);
      if (s.kind === 'freekick') s.d.forEach(c => { c.loop = null; cx.T(.45, (e, k) => { setPose(c, mix(POSE.wall, POSE.wallUp, Math.sin(k * Math.PI))); }); });
      cx.T(.45 * DUR, (e, k) => { setPose(st, clip([[0, POSE.strike], [.3, POSE.follow], [.55, POSE.follow], [1, POSE.settle]], k)); st.y = Math.sin(Math.min(1, k * 1.4) * Math.PI) * .16; });
    }
    function camBehind(s, dur) { // derrière le tireur, au ras du sol (cadrage de la carte Tir)
      const b = s.bz; s.F.cam(t => ({ p: [-1.15 + t * .10, .62, b + 4.6 - Math.min(t, 1) * .75], t: [.35, 1.55, b - 6], hf: 42, vf: 44, roll: -5 }), dur);
    }
    const shotSide = ev => (ev && ev.tir && ev.tir.side) || (Math.random() < .5 ? -1 : 1); // en duel, le côté choisi par le tireur

    async function doShot(cx, ev) {
      const s = stageShot(ev.player, 'shot'); s.side = shotSide(ev); shot = s; exciteTo = .55; camBehind(s, .22);
      await kick(cx, s, .36);
      // la balle part puis se suspend au ralenti
      const F = s.F, bz = s.bz, sd = s.side; trail.on = true; trail.w = 1.2; ball.spin.set(-9, 5, 0).multiplyScalar(1);
      const path = q => F.v(sd * .9 * q, BR + 1.75 * Math.sin(q * 1.35), lerp(bz, 2.2, q)); s.path = path;
      await cx.T(.15 * DUR, (e, k) => { ball.pos.copy(path(.36 * e)); }, outC);
      cue('suspense');
      s.q = .36; ball.spin.set(-5, 2, 0);
      F.cam(t => { const z = F.lz(ball.pos), x = F.lx(ball.pos); return { p: [x - sd * (1.5 - t * .05), ball.pos.y - .55, z + 2.7 - Math.min(t, 4) * .10], t: [x + sd * .55, ball.pos.y + .20, z - 5], hf: 44, vf: 42, roll: -sd * 6 }; }, .16);
      s.fx = radial(() => ball.pos, 60, { a: .62, n: 60, inner: .40 });
      hold = dt => { s.q += dt * .018 + (.56 - s.q) * dt * .55; ball.pos.copy(path(Math.min(.66, s.q))); };
      s.gk.loop = (c, dt) => { c.lt += dt; c.x += F.s * sd * dt * .10; easePose(c, mix(POSE.ready, POSE.crouch, .35), 1 - Math.exp(-dt * 6)); };
      players.forEach(c => { if (c !== s.st && c !== s.gk && c.vis) c.loop = (c, dt) => { c.ph += dt * 1.6; setPose(c, runPose(c.ph)); }; });
      await cx.wait(.42 * DUR);
    }
    function endSuspense(s) { if (s.fx) s.fx.off = true; hold = null; }

    async function ensureShot(cx, p, kind, ev) { // tir déjà suspendu, ou séquence complète (penalty, coup franc, tirs au but)
      if (shot && shot.p === p && shot.path) { endSuspense(shot); return shot; }
      let s = shot && shot.p === p && shot.ready ? shot : null;
      if (!s) { s = stageShot(p, SPOT[kind] ? kind : 'shot'); }
      hideDice(); s.side = shotSide(ev); shot = s; exciteTo = .5; camBehind(s, .22); s.st.loop = null;
      await kick(cx, s, .42); trail.on = true; trail.w = 1.1; ball.spin.set(-24, 8, 0); return s;
    }
    const arcTo = (s, a, b, h) => q => { const r = a.clone().lerp(b, q); r.y += Math.sin(q * Math.PI) * h; return r; };

    let lastV = -1, buts = 0; // le premier but de la partie a toujours droit au saut
    async function doGoal(cx, ev) {
      const p = ev.player, s = await ensureShot(cx, p, ev.how, ev), F = s.F, gk = s.gk, sd = s.side; let v = Math.floor(Math.random() * 3); if (v === lastV) v = (v + 1) % 3; const saut = ev.how !== 'shootout' && (buts++ === 0 || Math.random() < .5); if (api3._variant != null) v = api3._variant % 3; if (ev.tir) v = ev.tir.side === 0 ? 2 : v % 2; lastV = v;
      const end = [[sd * (GW / 2 - .55), GH - .5, -1.25], [sd * (GW / 2 - .45), .34, -1.9], [sd * .35, 1.75, -1.85]][v], a = ball.pos.clone(), b = F.v(end[0], end[1], end[2]), wall = s.kind === 'freekick' ? 1.6 : [.55, .05, .12][v], path = arcTo(s, a, b, wall);
      ball.spin.set(-30, 12 * sd, 0); gk.loop = null; const gx0 = F.lx({ x: gk.x });
      const gd = ev.tir ? (ev.tir.sides.indexOf(-ev.tir.side || 1) >= 0 ? -ev.tir.side || 1 : ev.tir.side === 0 ? -1 : 0) : v === 2 ? 0 : sd; // plongeon trop court, ou gardien soufflé
      const keeper = k => {
        if (v === 2 && !ev.tir) { gk.air = k > .55; setPose(gk, clip([[0, POSE.ready], [.45, POSE.arc], [1, POSE.blown]], k)); gk.pose[1] = -clamp((k - .5) * 2, 0, 1) * 42; F.put(gk, lerp(gx0, .2, k), .5 - outC(clamp((k - .5) * 2, 0, 1)) * 1.7, 0); gk.y = Math.sin(clamp((k - .5) * 2, 0, 1) * Math.PI) * .7; return; }
        const e = outC(k); gk.air = k > .12; setPose(gk, clip([[0, POSE.ready], [.18, POSE.crouch], [.5, POSE.dive], [1, POSE.dive]], k)); gk.pose[3] = -gd * smooth(clamp(k * 2, 0, 1)) * (v ? 86 : 64); F.put(gk, gx0 + gd * 1.75 * e, .45, 0); gk.y = v ? -.95 * smooth(k) : Math.sin(k * Math.PI * .75) * .75 - .1;
      };
      const fast = .17 * DUR;
      if (s.path) F.cam(t => ({ p: [F.lx(ball.pos) * .55 - sd * .5, ball.pos.y * .6 + .5, F.lz(ball.pos) + 3.2], t: [end[0] * .6, 1.5, -2], hf: 52, vf: 46, roll: sd * 5 }), .08);
      cx.T(.62 * DUR, (e, k) => keeper(k));
      cx.wait(fast * .55).then(() => { // derrière le filet
        F.cam(t => ({ p: [end[0] * .40 - sd * .5, v === 1 ? .5 : .8, -5.5 - Math.min(t, .8) * .35], t: [end[0] * .9, v === 1 ? 1.35 : 1.95, 1.2], hf: v === 2 ? 40 : 46, vf: 40, roll: -sd * 7 }), 0);
      });
      await cx.T(fast, e => { ball.pos.copy(path(e)); }, lin);
      hitNet(p, end[0], end[1], v === 2 ? 1.25 : 1); cue('but'); flash(.8, .16); bump(.5); pow(ball.pos.clone(), .22, .16); radial(() => b, .6, { inner: .30, n: 90 }); exciteTo = 1; excite = 1;
      confetti(F.v(-6, 1, -5), 45, 2, 15); confetti(F.v(6, 1, -5), 45, 2, 15);
      const b2 = F.v(end[0], v === 1 ? .34 : end[1] * .86, end[2] - 1.0);
      cx.T(.10, e => { ball.pos.lerpVectors(b, b2, e); }, outC).then(() => { ball.spin.set(-6, 0, 0); const y0 = ball.pos.y; const z2 = F.v(end[0] * .97, BR, -1.6); const f0 = ball.pos.clone(); cx.T(.55, e => { ball.pos.lerpVectors(f0, z2, e); ball.pos.y = lerp(y0, BR, e * e); }, lin); });
      await cx.wait(.66 * DUR); trail.on = false;
      // célébration
      const c = saut && api3._variant == null || api3._variant === 3 ? 3 : v; celeb = { p: p, v: c }; await celebrate(cx, s, c);
    }
    async function celebrate(cx, s, v) {
      const F = s.F, st = s.st, mates = s.a.filter(c => c !== st), sd = s.side, ang = sd * .55; st.loop = null; st.y = 0; st.air = false; s.d.forEach(c => { c.vis = true; c.loop = loopOf(() => POSE.sadHands); });
      st.joy(true); mates.forEach(m => m.joy(true)); let x = sd * 1.2, z = 11; const vx = Math.sin(ang), vz = Math.cos(ang), yaw = ang;
      F.put(st, x, z, yaw); mates.forEach((m, i) => { actor(m, loopRun(F.s * vx * 5.4, F.s * vz * 5.4, { aR: [150, 30, 20], aL: [150, 30, 20], sp: 6 })); F.put(m, x + (i ? 2.1 : -2.1) * vz - vx * (3.2 + i), z - (i ? 2.1 : -2.1) * vx - vz * (3.2 + i), yaw); });
      s.d.forEach((c, i) => F.put(c, [-6, 5.4, -2.6][i], [6.4, 5.2, 3][i], [.4, -.3, 0][i])); F.put(s.gk, 0, .7, 0); s.gk.y = 0; s.gk.air = false; s.gk.loop = loopOf(() => POSE.sad); setPose(s.gk, POSE.sad);
      const q = F.v(x, 0, z); focus.copy(q); tuft.position.copy(q);
      confetti(F.v(x, 5, z + 1), 80, 4.5, 6); exciteTo = 1;
      const a0 = -sd * .62, a1 = v === 3 ? 0 : sd * .38, dur = (v === 3 ? 1.95 : 1.45) * DUR, low = v === 1 ? .55 : v === 3 ? .42 : .62, rad = v === 1 ? 3.5 : v === 3 ? 5 : 3.9;
      F.cam(t => { const k = outC(Math.min(1, t / 1.9)), a = yaw + lerp(a0, a1, k), X = F.lx({ x: st.x }), Z = F.lz({ z: st.z }), y = v === 1 ? 1.05 : v === 3 ? 1.3 + st.y * .5 : 1.62 + st.y * .7; return { p: [X + Math.sin(a) * (rad - k * .5), low + k * .25, Z + Math.cos(a) * (rad - k * .5)], t: [X - vx * .3, y, Z - vz * .3], hf: 40, vf: 42, roll: sd * 5 * (1 - k) }; }, 0);
      radial(() => _c.set(st.x, 1.7 + st.y, st.z), .8, { inner: .42, a: .7, n: 60 });
      s.mates = mates;
      if (v === 0) await cx.T(dur, (e, k) => { st.ph += .23; const w = 86 + Math.sin(k * 9) * 5; F.put(st, x + vx * 5.4 * dur * k, z + vz * 5.4 * dur * k, yaw + Math.sin(k * 5) * .10); setPose(st, runPose(k * dur * 14, { sp: 6, aR: [14, w, 6], aL: [14, w, 6] })); st.pose[6] = Math.sin(k * 5) * 14; });
      else if (v === 1) await cx.T(dur, (e, k) => { const g = outC(k); F.put(st, x + vx * 5.2 * g, z + vz * 5.2 * g, yaw); setPose(st, k < .22 ? mix(runPose(k * 20), POSE.knees, smooth(k / .22)) : POSE.knees); st.pose[10] += Math.sin(k * 22) * 5; st.pose[13] += Math.sin(k * 22) * 5; if (k > .2 && k < .7 && Math.random() < .5) burst(_c.set(st.x, .1, st.z).clone(), F.dir(-vx, .6, -vz), 2, ['#58b532', '#fff', C.noir], 5); });
      else if (v === 3) { // course, saut avec un tour complet, réception bras ouverts pendant que le stade crie
        const t1 = .30, t2 = .66; let pose = false;
        await cx.T(dur, (e, k) => {
          const g = Math.min(1, k / t2), d = 3.2 * g; let tour = 0;
          if (k < t1) { const q = k / t1; setPose(st, mix(runPose(k * dur * 15), POSE.crouch, smooth(clamp((q - .72) / .28, 0, 1)))); st.y = 0; st.air = false; }
          else if (k < t2) { const j = (k - t1) / (t2 - t1); st.air = true; st.y = Math.sin(j * Math.PI) * 1.05; tour = smooth(j) * TAU; setPose(st, j < .55 ? mix(POSE.crouch, POSE.saut, outC(Math.min(1, j * 3))) : mix(POSE.saut, POSE.siuBas, smooth((j - .55) / .45))); }
          else {
            const j = clamp((k - t2) / .13, 0, 1); st.air = false; st.y = 0; setPose(st, mix(POSE.siuBas, POSE.siu, outC(j)));
            if (!pose) { pose = true; cue('siu'); bump(.42); flash(.45, .12); radial(() => _c.set(st.x, 1.5, st.z), .9, { inner: .44, a: .8, n: 80 }); burst(_c.set(st.x, .1, st.z).clone(), F.dir(0, 1, 0), 22, ['#58b532', '#2c7416', '#fff'], 5); confetti(F.v(x + vx * d, 5, z + vz * d), 50, 4, 6); }
          }
          F.put(st, x + vx * d, z + vz * d, yaw + tour);
        });
        st.y = 0; st.air = false;
      }
      else await cx.T(dur, (e, k) => { const g = Math.min(1, k / .28); F.put(st, x + vx * 1.8 * g, z + vz * 1.8 * g, yaw); if (k < .28) setPose(st, mix(runPose(k * 22), POSE.crouch, smooth(clamp((g - .5) * 2, 0, 1)))); else { const j = (k - .28) / .72; setPose(st, mix(POSE.crouch, POSE.fist, outC(Math.min(1, j * 3.2)))); st.air = true; st.y = Math.sin(Math.pow(j, .62) * Math.PI) * 1.25; if (j > .97) { st.air = false; st.y = 0; } } });
      if (v === 0) st.loop = loopRun(F.s * vx * 4, F.s * vz * 4, { sp: 6, aR: [14, 88, 6], aL: [14, 88, 6] }); else st.loop = loopOf(v === 1 ? () => POSE.knees : v === 3 ? () => POSE.siu : cheerPose);
    }

    async function doSaved(cx, ev) {
      const gkTeam = ev.player, p = 1 - gkTeam, kind = ev.how === 'card' || ev.how === 'deflect' ? 'shot' : ev.how, s = await ensureShot(cx, p, kind, ev), mil = ev.tir && ev.tir.side === 0, pen = mil ? .12 : 1;
      if (ev.how === 'deflect') return tipOver(cx, s);
      const F = s.F, gk = s.gk, sd = s.side, a = ball.pos.clone(), box = mil || (api3._variant != null ? api3._variant === 1 : Math.random() < .34), high = Math.random() < .5; gk.loop = null; cue('plongeon');
      const gx0 = F.lx({ x: gk.x }), far = mil ? .15 : 1.55, H = high ? .62 : .1; let gk1 = 0; const hp = v3();
      const pose = k => { gk1 = k; gk.air = k > .14; const f = box ? POSE.punch : POSE.dive; setPose(gk, clip([[0, POSE.ready], [.2, POSE.crouch], [.62, f], [1, f]], k)); if (box && sd > 0) { const q = gk.pose; for (let i = 0; i < 3; i++) { const t = q[9 + i]; q[9 + i] = q[12 + i]; q[12 + i] = t; } } gk.pose[3] = -sd * smooth(clamp(k * 1.7, 0, 1)) * (box ? 48 : 72) * pen; F.put(gk, gx0 + sd * far * outC(k), .5 + k * .5, -sd * .12 * k); gk.y = Math.sin(clamp(k, 0, 1) * Math.PI * .62) * H; };
      const look = { x: 0, y: 1.5 }; F.cam(t => { look.x = lerp(look.x, F.lx({ x: gk.x }) + sd * 1.15, .22); look.y = lerp(look.y, clamp(1.45 + gk.y * .75, .75, 2), .14); return { p: [look.x - sd * (1.9 - Math.min(t, 1.4) * .3), .55, 4.7 - Math.min(t, 1.2) * .35], t: [look.x, look.y, .4], hf: 42, vf: 42, roll: sd * 7 }; }, .10);
      streak(.42, sd > 0 ? .12 : Math.PI - .12, { n: 30 });
      await cx.T(.34 * DUR, (e, k) => { pose(k); applyChar(gk); hands(gk, hp); if (box) { gk.b[sd > 0 ? 'haL' : 'haR'].getWorldPosition(hp); } hp.y -= .02; ball.pos.lerpVectors(a, hp, k * k); });
      cue('arret'); trail.on = false; flash(.7, .15); bump(.34); pow(ball.pos.clone(), .20, .11); radial(() => ball.pos, .5, { inner: .28, ink: true }); burst(ball.pos.clone(), F.dir(0, .4, 1), 18, ['#fff', '#ffdc55', C.noir], 7); exciteTo = .9;
      if (box) { const b0 = ball.pos.clone(); ball.spin.set(20, 10, 0); cx.T(.95 * DUR, (e, k) => { ball.pos.lerpVectors(b0, F.v(sd * 1.1, 0, 5.6), k); ball.pos.y = Math.max(BR, b0.y + Math.sin(k * Math.PI) * 1.9 - k * (b0.y - BR)); }); }
      else ball.follow = out => { hands(gk, out); out.add(_a.set(0, -.02, 0)); };
      await cx.wait(.16 * DUR);
      await cx.T(.40 * DUR, (e, k) => { gk.pose[3] = -sd * lerp(box ? 48 : 72, 84, k) * pen; gk.y = lerp(H * .92, mil ? 0 : -.98, e); F.put(gk, gx0 + sd * (far + .55 * k), 1.0, -sd * .12); }, inC);
      bump(.16); burst(_c.set(gk.x, .1, gk.z).clone(), F.dir(0, 1, 0), 12, ['#58b532', '#2c7416', C.noir], 4);
      const p0 = Array.from(gk.pose);
      await cx.T(.46 * DUR, (e, k) => { setPose(gk, mix(p0, POSE.hold, e)); gk.pose[3] = lerp(p0[3], 0, e); gk.y = lerp(mil ? 0 : -.98, 0, e); if (k > .5) { gk.air = false; gk.y = 0; } }, smooth);
      gk.loop = loopOf(() => POSE.hold);
      await cx.wait(.12 * DUR);
    }
    // du bout des gants, au-dessus de la barre
    async function tipOver(cx, s) {
      const F = s.F, gk = s.gk, sd = s.side, a = ball.pos.clone(), hp = v3(), gx0 = F.lx({ x: gk.x }); gk.loop = null; cue('plongeon');
      F.cam(t => ({ p: [-sd * 2.6, .6, 4.9 - Math.min(t, 1.5) * .4], t: [sd * .55, 2.45 - smooth(clamp((t - .5) / .6, 0, 1)) * .7, 0], hf: 38, vf: 44, roll: sd * 7 }), .10);
      streak(.40, sd > 0 ? -.5 : Math.PI + .5, { n: 26 });
      const pose = k => { gk.air = k > .2; setPose(gk, clip([[0, POSE.ready], [.25, POSE.crouch], [.75, POSE.arc], [1, POSE.arc]], k)); gk.pose[3] = -sd * 26 * smooth(k); F.put(gk, gx0 + sd * .55 * outC(k), .62, 0); gk.y = outC(clamp((k - .2) / .8, 0, 1)) * .62; if (sd > 0) { const q = gk.pose; for (let i = 0; i < 3; i++) { const t = q[9 + i]; q[9 + i] = q[12 + i]; q[12 + i] = t; } } };
      await cx.T(.36 * DUR, (e, k) => { pose(k); applyChar(gk); gk.b[sd > 0 ? 'haL' : 'haR'].getWorldPosition(hp); hp.y += .24; ball.pos.lerpVectors(a, hp, k * k); });
      cue('arret'); flash(.6, .14); bump(.3); pow(ball.pos.clone(), .24, .14); radial(() => ball.pos, .5, { inner: .28, ink: true }); burst(ball.pos.clone(), F.dir(0, 1, 0), 16, ['#fff', '#ffdc55', C.noir], 7); exciteTo = .85;
      const b0 = ball.pos.clone(), b1 = F.v(sd * 1.9, 2.2, -6.2); ball.spin.set(-14, 6, 0);
      cx.T(.85 * DUR, (e, k) => { ball.pos.lerpVectors(b0, b1, k); ball.pos.y += Math.sin(k * Math.PI) * 2.0; });
      await cx.T(.62 * DUR, (e, k) => { gk.y = .62 * (1 - k * k) + .1 * Math.sin(k * Math.PI); gk.pose[3] = -sd * lerp(26, 14, k); if (k > .92) gk.air = false; });
      trail.on = false; const p0 = Array.from(gk.pose); gk.y = 0; await cx.T(.3 * DUR, e => { setPose(gk, mix(p0, POSE.crouch, e)); }, smooth); await cx.wait(.12);
    }

    /* ---- dés ---- */
    async function doReady(cx, ev) {
      const s = stageShot(ev.attacker, ev.kind), F = s.F, st = s.st, b = s.bz; shot = s; s.ready = true; exciteTo = .3; cue('sifflet');
      F.put(st, .2, b + 3.6, Math.PI); st.loop = loopOf(() => POSE.stand); setPose(st, POSE.stand);
      F.cam(t => ({ p: [-1.9 + Math.sin(t * .4) * .35, 1.25, b + 9.6 - outC(Math.min(1, t)) * 1.1], t: [.35, 1.45, b - 5], hf: 42, vf: 38 }), .6);
      await cx.wait(.95 * DUR);
    }
    async function doDice(cx, ev) {
      let s = shot && shot.ready && shot.p === ev.attacker ? shot : null; if (!s) { s = stageShot(ev.attacker, ev.kind); s.ready = true; shot = s; F0(s); }
      function F0(s) { s.F.put(s.st, .2, s.bz + 3.6, Math.PI); s.st.loop = loopOf(() => POSE.stand); setPose(s.st, POSE.stand); }
      const F = s.F, cz = s.bz + 1.2, two = ev.attack.length > 1, vals = [ev.attack[0], two ? ev.attack[1] : null, ev.defense], X = two ? [-2.0, -.55, 1.8] : [-1.45, 0, 1.45];
      F.put(s.st, 3.9, s.bz + .2, Math.PI - .9); // le tireur s'écarte pour laisser lire les dés
      F.cam(t => ({ p: [0, 7.4 - Math.min(t, 1.5) * .35, cz + 4.9 - Math.min(t, 1.5) * .25], t: [0, .1, cz - .1], hf: 45, vf: 34 }), .32); ball.pos.copy(F.v(0, BR, s.bz - 1.6)); cue('des');
      const q0 = new T.Quaternion(), run = dice.map(function (d, i) {
        if (vals[i] == null) { d.g.visible = false; return null; }
        d.g.visible = true; d.g.scale.setScalar(DS); const end = F.v(X[i], 0, cz + rnd(-.12, .12) + (i === 1 ? .15 : 0)), dx = rnd(-.35, .35) + (i === 2 ? .3 : -.2), dir = F.dir(dx, 0, -1).normalize(), fin = new T.Quaternion().setFromUnitVectors(FACE[vals[i]], v3(0, 1, 0));
        // yaw final : on garde le dé presque droit face caméra
        q0.setFromAxisAngle(v3(0, 1, 0), rnd(-.32, .32) + (F.s > 0 ? 0 : Math.PI)); fin.premultiply(q0);
        return { d: d, end: end, dir: dir, fin: fin, ax: v3(0, 1, 0).cross(dir).normalize(), ax2: v3(rnd(-1, 1), .3, rnd(-1, 1)).normalize(), dist: 6.8, turns: rnd(8.5, 10.5), t2: rnd(2, 4), b: rnd(1.2, 1.9), lag: i * .07 };
      });
      const put = (r, k) => { // k=1 : exactement la valeur de l'événement
        const e = 1 - Math.pow(1 - k, 2.4), m = r.d.g; m.quaternion.copy(r.fin); _q.setFromAxisAngle(r.ax, -r.turns * (1 - e)); _q2.setFromAxisAngle(r.ax2, -r.t2 * Math.pow(1 - e, 2)); m.quaternion.premultiply(_q2).premultiply(_q);
        _m.makeRotationFromQuaternion(m.quaternion); const E = _m.elements, h = DS * (.5 * (Math.abs(E[1]) + Math.abs(E[5]) + Math.abs(E[9])) - .17 * (Math.abs(E[1]) + Math.abs(E[5]) + Math.abs(E[9]) - 1)), hop = Math.abs(Math.cos(Math.pow(k, .8) * Math.PI * 3.5)) * r.b * Math.pow(1 - k, 1.6);
        m.position.copy(r.end).addScaledVector(r.dir, -r.dist * (1 - e)); m.position.y = h + hop;
      };
      await cx.T(1.16 * DUR, (e, k) => run.forEach(r => { if (r) put(r, clamp((k * 1.16 - r.lag) / (1.16 - .14), 0, 1)); }));
      run.forEach(r => { if (r) { r.d.g.quaternion.copy(r.fin); r.d.g.position.copy(r.end).setY(DS / 2); } }); bump(.08);
      // le meilleur côté bondit
      const win = ev.result === 'goal' ? [0, 1] : ev.result === 'saved' ? [2] : [0, 1, 2];
      await cx.T(.26, (e, k) => run.forEach((r, i) => { if (r && win.indexOf(i) >= 0) { r.d.g.position.y = DS / 2 + Math.sin(k * Math.PI) * .5; r.d.g.scale.setScalar(DS * (1 + .14 * Math.sin(k * Math.PI))); } }));
      await cx.wait(.42);
    }

    /* ---- interception, faute, hors-jeu ---- */
    async function doSteal(cx, ev) {
      const p = ev.player; if (ev.how === 'foul') { await doWhistle(cx, 1); setPoss(p); return; } if (ev.how === 'offside') { await doOffside(cx); setPoss(p); return; }
      const b = cellPos(bcell), dir = p === 0 ? -1 : 1, th = teams[p][0], vi = teams[1 - p][0], lim = v3(clamp(b.x, -W / 2 + 2, W / 2 - 2), 0, clamp(b.z, -L / 2 + 5, L / 2 - 5)); // F : le voleur attaque vers dir
      cine(lim.x, lim.z, 10); actor(th); actor(vi); ball.pos.copy(lim).setY(BR); ball.vis = true; exciteTo = .6;
      const sd = b.x > 0 ? -1 : 1; // la caméra se place côté terrain
      vi.yaw = Math.atan2(sd * .15, -dir); vi.x = lim.x - sd * .15; const yawT = Math.atan2(-sd * 1, dir * .25); th.yaw = yawT;
      setCam(t => ({ p: v3(lim.x + sd * (3.6 - t * .5), .55, lim.z + dir * (3.0 - t * .5)), t: v3(lim.x - sd * .15, 1.0, lim.z - dir * .2), hf: 40, vf: 42, roll: sd * dir * 7 }), .16);
      players.forEach(c => { if (c !== th && c !== vi && !c.gk) { actor(c, loopRun(0, (c.team === p ? -1 : 1) * dir * 2)); c.x = lim.x - sd * rnd(6, 9); c.z = lim.z + rnd(-5, 5); c.yaw = Math.atan2(lim.x - c.x, lim.z - c.z); } });
      const fx0 = lim.x + sd * 4.2, fz0 = lim.z - dir * .6; let kv = 0;
      streak(.34, sd * dir > 0 ? Math.PI - .15 : .15, { n: 20 });
      const viRun = k => { vi.z = lim.z + dir * lerp(3.0, .95, k); setPose(vi, runPose(2 + k * 5)); };
      await cx.T(.34 * DUR, (e, k) => { viRun(k); kv = outC(k); th.x = lerp(fx0, lim.x + sd * 1.35, k); th.z = lerp(fz0, lim.z - dir * .12, k); setPose(th, k < .35 ? mix(runPose(k * 16), POSE.tackle, smooth(k / .35)) : POSE.tackle); });
      cue('interception'); bolt(() => ball.pos, .36); flash(.75, .13); bump(.32); pow(ball.pos.clone(), .24, .16, '#d9c6ff'); burst(ball.pos.clone(), v3(-sd, .6, 0), 24, ['#58b532', C.noir, '#fff', '#2c7416'], 8);
      const b0 = ball.pos.clone(), b1 = v3(lim.x - sd * 1.6, .9, lim.z + dir * 1.9); ball.spin.set(12, 8, 6); trail.on = true; trail.w = .8;
      cx.T(.5 * DUR, (e, k) => { ball.pos.lerpVectors(b0, b1, k); ball.pos.y = BR + Math.sin(k * Math.PI) * 1.3; });
      await cx.T(.50 * DUR, (e, k) => { const g = outC(k); th.x = lim.x + sd * lerp(1.35, .15, g); setPose(vi, mix(runPose(7), POSE.tumble, smooth(Math.min(1, k * 2.4)))); vi.air = true; vi.y = Math.sin(Math.min(1, k * 1.3) * Math.PI) * .55 - k * .55; vi.pose[1] = lerp(8, 74, k); vi.z = lim.z + dir * lerp(.95, -.5, k); });
      trail.on = false; setPoss(p);
    }
    // l'arbitre des cartes, au premier plan ; le modèle 3D simple prend le relais si l'image n'est pas encore chargée
    async function doArbitre(cx, nom, teinte) {
      const A = S.Arbitre.SCENES[nom], pt = { ecran: [OW / 2, OH / 2, true] }; let siffle = false;
      ref.vis = lines.vis = false; ball.vis = false; hideProps(); streak(.26, nom === 'horsjeu' ? .1 : Math.PI - .1, { n: 26 });
      await cx.T(A.duree * DUR, (e, k) => {
        const t = k * A.duree, f = arbitre.montrer(nom, RM ? A.tSignal + .2 : t, insets, shake > .01 ? Math.sin(clock * 71) * shake * 22 : 0); if (f) pt.ecran = [f.foyer[0], f.foyer[1], true];
        if (!siffle && t >= A.tSignal) { siffle = true; cue(A.repere); radial(() => pt, .55, { inner: .20, ink: true, n: 76 }); flash(.5, .14, teinte); bump(.28); if (nom === 'faute' || nom === 'fin') addFx({ k: 'eclairs', at: () => pt, d: .5 }); }
      });
      arbitre.cacher(); ball.vis = true;
    }
    const arbitrePret = nom => arbitre && arbitre.pret(nom);
    async function doWhistle(cx, n) {
      const b = cellPos(bcell), x = clamp(b.x, -W / 2 + 3, W / 2 - 3), z = clamp(b.z, -L / 2 + 6, L / 2 - 6), s = view0 ? -1 : 1; cine(x, z, 9); ball.vis = false; actor(ref); ref.x = x; ref.z = z; ref.yaw = s > 0 ? .15 : Math.PI + .15; setPose(ref, runPose(0));
      setCam(t => ({ p: v3(x + s * (1.0 - t * .3), 1.35 + t * .1, z + s * (3.5 - t * .35)), t: v3(x + s * .05, 1.72, z), hf: 36, vf: 40, roll: -6 }), .16);
      teams[0].concat(teams[1]).slice(0, 5).forEach((c, i) => { actor(c, loopOf(idlePose)); c.x = x + s * (-6 + i * 3); c.z = z - s * (5 + i % 2 * 2); c.yaw = Math.atan2(x - c.x, z - c.z); });
      if (arbitrePret(n > 1 ? 'fin' : 'faute')) return doArbitre(cx, n > 1 ? 'fin' : 'faute');
      await cx.T(.22 * DUR, (e) => setPose(ref, mix(runPose(1), POSE.whistle, e)), outC);
      for (let i = 0; i < n; i++) { cue(n > 2 ? 'sifflet_fin' : 'sifflet'); radial(() => _c.set(ref.x, 2.12, ref.z), .5, { inner: .26, ink: true, n: 60 }); bump(.12); await cx.T(.34 * DUR, (e, k) => { setPose(ref, POSE.whistle); ref.pose[7] = -4 - Math.sin(k * Math.PI) * 9; ref.pose[12] = 84 + Math.sin(k * 20) * 3; }); }
      await cx.wait(.34 * DUR); ball.vis = true;
    }
    async function doOffside(cx) {
      const b = cellPos(bcell), z = clamp(b.z, -L / 2 + 5, L / 2 - 5), sd = view0 ? -1 : 1, x = sd * (W / 2 + 1); cine(x, z, 9); ball.vis = false; actor(lines); lines.x = x; lines.z = z; lines.yaw = -sd * Math.PI / 2; props.flag.visible = true;
      setCam(t => ({ p: v3(x - sd * (4.0 - t * .3), .9 + t * .15, z + 1.6 - t * .5), t: v3(x, 2.15, z), hf: 40, vf: 44, roll: sd * 5 }), .16);
      if (arbitrePret('horsjeu')) return doArbitre(cx, 'horsjeu', '255,220,85');
      await cx.T(.30 * DUR, e => { setPose(lines, mix(runPose(e * 4), P({ sp: 6, aR: [-20, 12, 10], lR: [8, 6, 10], lL: [0, 6, 8] }), e)); });
      cue('sifflet'); const p0 = Array.from(lines.pose); await cx.T(.20 * DUR, e => setPose(lines, mix(p0, POSE.flag, e)), outQ);
      radial(() => _c.set(lines.x, 3.3, lines.z), .55, { inner: .30, ink: true, n: 66 }); flash(.4, .12, '255,220,85'); bump(.2);
      await cx.T(.70 * DUR, (e, k) => { setPose(lines, POSE.flag); lines.pose[10] = 4 + Math.sin(k * 22) * 9 * (1 - k); }); ball.vis = true;
    }
    async function doCard(cx, ev, red) {
      const x = 0, z = clamp(cellPos(bcell).z, -L / 2 + 7, L / 2 - 7), s = view0 ? -1 : 1, bad = teams[ev.player][red ? 0 : 1], pr = red ? props.red : props.yellow;
      cine(x, z, 8); ball.vis = false; actor(ref); ref.x = x + s * .75; ref.z = z; ref.yaw = (s > 0 ? 0 : Math.PI) - s * .25; pr.visible = true;
      actor(bad, loopOf(() => POSE.sad)); bad.x = x - s * 1.15; bad.z = z - s * .35; bad.yaw = Math.atan2(ref.x - bad.x, ref.z - bad.z); setPose(bad, POSE.sad);
      setCam(t => ({ p: v3(x + s * (.25 - t * .12), 1.0 + t * .12, z + s * (4.5 - outC(Math.min(1, t)) * .7)), t: v3(x - s * .05, 1.95, z), hf: 44, vf: 44, roll: 4 }), .16);
      if (arbitrePret(red ? 'rouge' : 'jaune')) { bad.vis = false; return doArbitre(cx, red ? 'rouge' : 'jaune', red ? '244,6,18' : '255,220,85'); }
      await cx.T(.24 * DUR, e => setPose(ref, mix(P({ sp: 10, aR: [-30, 14, 80] }), P({ sp: 8, aR: [40, 10, 120] }), e)));
      cue('carton'); const p0 = Array.from(ref.pose); await cx.T(.14 * DUR, e => setPose(ref, mix(p0, POSE.card, e)), outQ);
      const at = v3(); radial(() => { ref.b.haR.getWorldPosition(at); return at; }, .7, { inner: .24, ink: true, n: 84 }); flash(.55, .16, red ? '244,6,18' : '255,220,85'); bump(.3);
      await cx.T((red ? .85 : .72) * DUR, (e, k) => { setPose(ref, POSE.card); ref.pose[9] = 172 + Math.sin(k * 26) * 4 * (1 - k); }); ball.vis = true;
    }

    /* ---- fin de match ---- */
    async function doOver(cx, ev) {
      const w = ev.winner == null ? 0 : ev.winner, a = teams[w], l = teams[1 - w]; cine(0, 0, 11); ball.vis = true; ball.pos.set(.95, BR, 1.0); exciteTo = 1; excite = 1;
      a.concat(keepers[w]).forEach((c, i) => { c.joy(true); actor(c, i ? loopOf(cheerPose) : loopOf(t => { const q = POSE.cup.slice(), s = Math.sin(t * 5); q[9] += s * 8; q[12] += s * 8; return q; })); const X = [0, -1.55, 1.6, -.5][i], Z = [.5, -.3, -.4, -1.9][i]; c.x = X; c.z = Z; c.yaw = X * .16; c.lt = i * .7; setPose(c, POSE.vee); });
      l.forEach((c, i) => { actor(c, loopOf(() => i === 1 ? POSE.sadHands : POSE.sad)); c.x = [-6, 5.6, 7.4][i]; c.z = [-6, -7, -4][i]; c.yaw = [.5, -.4, 2][i]; setPose(c, POSE.sad); });
      props.cup.visible = true; props.cup.scale.setScalar(CH * 1.25); hold = dt => { hands(a[0], props.cup.position); props.cup.position.y -= .02; props.cup.rotation.y += dt; if (Math.random() < dt * 3) confetti(_c.set(rnd(-4, 4), 6.5, rnd(-2, 3)), 9, 2, 3); };
      confetti(v3(-4, 1, 0), 60, 1.5, 15); confetti(v3(4, 1, 0), 60, 1.5, 15); flash(.7, .3); radial(() => _c.set(0, 2.4, .5), 1.2, { inner: .42, n: 80 }); cue('victoire');
      setCam(t => { const k = outC(Math.min(1, t / 2.4)), an = lerp(-.75, .1, k) + (RM ? 0 : Math.sin(t * .25) * .22), r = 6.6 - k * .9; return { p: v3(Math.sin(an) * r, .75 + k * .35, Math.cos(an) * r), t: v3(0, 2.0, 0), hf: 44, vf: 42, roll: -4 * (1 - k) }; }, .3);
      await cx.wait(2.7 * DUR);
    }

    /* ---- plateau ---- */
    function setPoss(p) { if (p !== 0 && p !== 1) return; poss = p; ring.material.color.set(p ? '#1f6bff' : '#ffffff'); ring2.material.color.set(p ? '#ffffff' : C.noir); if (view === 'board') { formation(); hurry(.55); } }
    async function doMove(cx, ev) {
      ensureBoard(); const p = ev.player, A0 = cellPos(ev.from), B = cellPos(ev.to), steal = ev.how === 'steal' || ev.how === 'carry', dist = A0.distanceTo(B); ball.follow = null; ball.pos.set(A0.x, ball.r, A0.z); poss = p; setPoss(p);
      const t = teams[p], dirn = Math.atan2(B.x - A0.x, B.z - A0.z), st = t[0];
      if (steal) { // le voleur porte la balle lui-même
        cue('passe'); bcell = { row: ev.to.row, lane: ev.to.lane }; formation(); hurry(.6); st.auto = false; trail.on = true; trail.w = .6; const x0 = st.x, z0 = st.z;
        await cx.T(clamp(.35 + dist * .03, .4, .7) * DUR, (e, k) => { ball.pos.set(lerp(A0.x, B.x, e), ball.r + Math.abs(Math.sin(k * 14)) * .25, lerp(A0.z, B.z, e)); st.ph += .3; st.x = lerp(x0, ball.pos.x - Math.sin(dirn) * 1.4, Math.min(1, k * 4)); st.z = lerp(z0, ball.pos.z - Math.cos(dirn) * 1.4, Math.min(1, k * 4)); st.yaw = dirn; setPose(st, runPose(st.ph)); }, smooth);
        trail.on = false; st.auto = true; st.sp = 7; bump(.1); return;
      }
      // frappe du passeur, puis le receveur le plus proche prend le relais
      st.auto = false; st.yaw = dirn; st.x = A0.x - Math.sin(dirn) * 1.5; st.z = A0.z - Math.cos(dirn) * 1.5;
      await cx.T(.13 * DUR, (e, k) => setPose(st, mix(POSE.wind, POSE.strike, k)), inC);
      cue(ev.cross ? 'transversale' : 'passe'); burst(ball.pos.clone(), v3(Math.sin(dirn), .6, Math.cos(dirn)), 8, ['#fff', '#58b532'], 7);
      cx.T(.22, (e, k) => setPose(st, mix(POSE.strike, POSE.follow, k)), outC).then(() => { st.auto = true; });
      bcell = { row: ev.to.row, lane: ev.to.lane }; let bi = 1, bd = 1e9; for (let i = 1; i < t.length; i++) { const d = Math.hypot(t[i].x - B.x, t[i].z - B.z); if (d < bd) { bd = d; bi = i; } } t.unshift(t.splice(bi, 1)[0]); formation(); hurry(.55);
      trail.on = true; trail.w = 1; const h = ev.cross ? 5.2 : clamp(1.6 + dist * .13, 1.8, 4); ball.spin.set(Math.cos(dirn) * 14, 0, -Math.sin(dirn) * 14);
      await cx.T((ev.cross ? .64 : clamp(.42 + dist * .012, .45, .62)) * DUR, (e, k) => { ball.pos.set(lerp(A0.x, B.x, e), ball.r + Math.sin(k * Math.PI) * h, lerp(A0.z, B.z, e)); zoom = Math.sin(k * Math.PI) * .5; }, lin);
      trail.on = false; zoom = 0; ball.spin.set(0, 0, 0); pow(ball.pos.clone(), .18, .07); cx.T(.12, (e, k) => { ball.pos.y = ball.r + Math.sin(k * Math.PI) * .45; }); await cx.wait(.08);
    }
    const flying = async (cx, to, h, d) => { const a = ball.pos.clone(), b = cellPos(to); bcell = { row: to.row, lane: to.lane }; formation(); hurry(d); trail.on = true; ball.spin.set(-10, 0, 0); await cx.T(d, (e, k) => { ball.pos.set(lerp(a.x, b.x, e), ball.r + Math.sin(k * Math.PI) * h, lerp(a.z, b.z, e)); }, smooth); trail.on = false; ball.spin.set(0, 0, 0); };

    const H = {
      halfStart: async (cx, ev) => { bcell = engagement(); setPoss(ev.player); celeb = null; shot = null; if (view !== 'board' || mode === 'match') { ballToCell(); goBoard(RM ? .3 : 1.1); } exciteTo = .5; await cx.wait(.9 * DUR); exciteTo = .12; },
      kickoff: async (cx, ev) => { bcell = engagement(); setPoss(ev.player); ball.follow = null; ballToCell(); goBoard(.7); await cx.wait(.55 * DUR); },
      turn: async (cx, ev) => { const p = ev.attacking ? ev.player : 1 - ev.player; if (p !== poss) setPoss(p); },
      move: doMove,
      enterZone: async (cx, ev) => { ensureBoard(); const z = zoneMats[ev.player], c = cellPos({ row: G.goalRow(ev.player), lane: 0 }); cue('zone'); exciteTo = .6; radial(() => c, .5, { inner: .30, a: .7, n: 60 }); await cx.T(.5 * DUR, (e, k) => { const q = 1 + Math.abs(Math.sin(k * Math.PI * 2)) * .9; z.color.setRGB(q, q, q); zoom = Math.sin(k * Math.PI); }); z.color.setRGB(1, 1, 1); zoom = 0; exciteTo = .2; },
      steal: doSteal, shot: doShot,
      saveChance: async (cx, ev) => { if (!shot) return; const s = shot, F = s.F, gk = s.gk; cue('suspense'); F.cam(t => ({ p: [F.lx({ x: gk.x }) - s.side * .9, .8, 3.9 - Math.min(t, 6) * .06], t: [F.lx({ x: gk.x }) + s.side * .15, 1.35, .2], hf: 36, vf: 38, roll: s.side * 6 }), .32); if (s.fx) s.fx.off = true; s.fx = radial(() => _c.set(gk.x, 1.6, gk.z), 60, { a: .5, n: 46, inner: .46 }); await cx.wait(.34 * DUR); },
      goal: doGoal, saved: doSaved,
      cornerWon: async (cx, ev) => {
        if (ev.how !== 'card') { const s = await ensureShot(cx, ev.player, ev.how); await tipOver(cx, s); }
        const z = G.goalRow(ev.player); shot = null; bcell = { row: z, lane: 0 }; setPoss(ev.player); ball.follow = null; ballToCell(); goBoard(.6); ball.vis = false; await cx.wait(.5 * DUR);
      },
      cornerPlaced: async (cx, ev) => { ensureBoard(); ball.vis = true; setPoss(ev.player); ball.follow = null; ball.pos.y = ball.r; cue('corner'); await flying(cx, ev.ball, 3, .5 * DUR); pow(ball.pos.clone(), .2, .08); await cx.wait(.08); },
      diceReady: doReady, dice: doDice,
      yellow: (cx, ev) => doCard(cx, ev, false), red: (cx, ev) => doCard(cx, ev, true),
      halfEnd: async (cx, ev) => { await doWhistle(cx, 2); },
      shootoutStart: async (cx, ev) => { const F = fr(ev.player), s = stageShot(ev.player, 'shootout'); s.F.put(s.st, .2, s.bz + 3.6, Math.PI); s.st.loop = loopOf(() => POSE.stand); s.ready = true; shot = s; exciteTo = .8; F.cam(t => ({ p: [7.5 - outC(Math.min(1, t / 1.2)) * 4.5, 5.2 - outC(Math.min(1, t / 1.2)) * 3.6, 17 - Math.min(t, 1.2)], t: [0, 1.7, 0], hf: 46, vf: 40 }), .4); cue('sifflet'); await cx.wait(1.05 * DUR); exciteTo = .3; },
      shootoutShot: async (cx, ev) => { const r = ev.result; if (r === 'goal') await doGoal(cx, { player: ev.player, how: 'shootout', tir: ev.tir }); else if (r === 'corner') { const s = await ensureShot(cx, ev.player, 'shootout'); await tipOver(cx, s); } else await doSaved(cx, { player: 1 - ev.player, how: 'shootout', tir: ev.tir }); },
      over: doOver
    };
    // après l'événement : rester en cinéma (hold) ou revenir au plateau
    const HOLD = { shot: 1, saveChance: 1, diceReady: 1, dice: 1, shootoutStart: 1, shootoutShot: 1, over: 1, yellow: 1, red: 1 };
    const MAX = { goal: 5.2, saved: 3.2, cornerWon: 3.6, shootoutShot: 4.2, over: 3.4, dice: 2.6, halfEnd: 2.4 };
    const AFTER = { goal: ev => { bcell = { row: 0, lane: 0 }; poss = 1 - ev.player; }, saved: ev => { if (ev.ball) { bcell = { row: ev.ball.row, lane: ev.ball.lane }; poss = ev.player; } } };

    function pump() {
      if (cxCur || !queue.length) return;
      const it = queue.shift(), ev = it.ev, h = H[ev.type]; if (!h) { it.res(); return pump(); }
      const cx = new Cx(); cxCur = cx; let done = false;
      const fin = () => {
        if (done) return; done = true; clearTimeout(timer); clearTimeout(t2); if (cxCur === cx) cxCur = null;
        if (!cx.dead) try { if (AFTER[ev.type]) { AFTER[ev.type](ev); setPoss(poss); } if (!HOLD[ev.type] && view !== 'board') { shot = null; if (ev.type === 'saved' && !ev.ball) { bcell = { row: G.goalRow(1 - ev.player), lane: 0 }; } ball.follow = null; ballToCell(.45); goBoard(.7); } } catch (e) { console.warn(e); }
        it.res(); pump();
      };
      cx.fin = fin; let t2 = 0;
      const timer = setTimeout(() => { cx.flush(); t2 = setTimeout(fin, 120); }, (MAX[ev.type] || 2) * 1000 / speed + 900);
      if (asleep()) cx.skip = true;
      Promise.resolve().then(() => h(cx, ev)).catch(e => { console.warn('Scène', ev.type, e); }).then(fin);
    }
    const asleep = () => mode === 'off' || document.hidden || lost;
    function play(ev) { return new Promise(res => { if (!ev || !H[ev.type]) return res(); queue.push({ ev: ev, res: res }); pump(); }); }
    function abort() { const q = queue; queue = []; if (cxCur) { cxCur.dead = true; cxCur.items = []; cxCur.fin(); } q.forEach(i => i.res()); }

    /* ---- décor du menu : une passe à cinq dans le rond central ---- */
    let rondo = 0, rt = 0; const RON = [];
    function menuStart() {
      setPawns(null); if (arbitre) arbitre.cacher(); hold = null; shot = null; view = 'menu'; hideDice(); hideProps(); charK = charKTo = CH; ball.r = ball.rTo = BR; ball.follow = null; ball.vis = true; trail.on = false; ref.vis = lines.vis = false; exciteTo = .3; tuft.visible = true; tuft.position.set(0, 0, 0); focus.set(0, 0, 0); focusR = 11;
      RON.length = 0;[teams[0][0], teams[1][0], teams[0][1], teams[1][1], teams[0][2]].forEach((c, i) => { const a = i / 5 * TAU; actor(c, loopOf(idlePose)); c.air = false; c.y = 0; c.x = Math.sin(a) * 4.6; c.z = Math.cos(a) * 4.6; c.yaw = a + Math.PI; RON.push(c); });
      teams[1][2].vis = keepers[0].vis = keepers[1].vis = false; rondo = 0; rt = 0; setCam(null, 0);
    }
    function menuUpdate(dt) {
      rt += dt / 1.15; const a = RON[rondo % 5], b = RON[(rondo + 2) % 5]; if (!a) return; if (rt >= 1) { rt = 0; rondo += 2; return; }
      const k = clamp((rt - .18) / .82, 0, 1), f = (c, o) => o.set(c.x + Math.sin(c.yaw) * .75, BR, c.z + Math.cos(c.yaw) * .75);
      f(a, _a); f(b, _b); ball.pos.lerpVectors(_a, _b, k); ball.pos.y = BR + Math.sin(k * Math.PI) * 1.9; ball.spin.set(8, 0, 5);
      a.loop = null; b.loop = b.loop || loopOf(idlePose); if (rt < .5) setPose(a, clip([[0, POSE.idle], [.2, POSE.wind], [.36, POSE.strike], [.62, POSE.follow], [1, POSE.settle]], rt * 2)); else a.loop = loopOf(idlePose);
    }

    /* ============ 10. BOUCLE ============ */
    let raf = 0, last = 0, lastReal = 0, lost = false, manual = false, quality = 0, slow = 0, frames = 0, acc = 0, dpr = 1;
    function resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight), d = clamp(Math.min(window.devicePixelRatio || 1, 2) * [1, .8, .66, .5][quality], .6, 2);
      if (w === CW && h === CHh && d === dpr) return; CW = w; CHh = h; dpr = d; renderer.setPixelRatio(d); renderer.setSize(w, h, false); OW = w; OH = h; over.width = w; over.height = h; fit = null; 
      canvas.style.width = over.style.width = '100%'; canvas.style.height = over.style.height = '100%';
    }
    function autoQuality(ms) { // si ça rame : on baisse la définition, puis les ombres
      if (ms > 200 || manual) return; acc += ms; if (++frames < 50) return; const m = acc / frames; acc = frames = 0;
      if (m > 23) slow++; else slow = Math.max(0, slow - 1);
      if (slow >= 2 && quality < 3) { slow = 0; quality++; if (quality >= 2) { sun.castShadow = false; blobs = true; } resize(); }
    }
    function step(dt) {
      clock += dt; excite += (exciteTo - excite) * (1 - Math.exp(-dt * 5)); uCrowd.uT.value = clock; uCrowd.uEx.value = excite;
      const ks = 1 - Math.exp(-dt * 7); charK += (charKTo - charK) * ks; const r0 = ball.r; ball.r += (ball.rTo - ball.r) * ks; if (view === 'board' && Math.abs(ball.pos.y - r0) < .02) ball.pos.y = ball.r;
      for (let i = 0; i < chars.length; i++) { const c = chars[i]; if (!c.vis) continue; if (c.auto) autoChar(c, dt); else if (c.loop) c.loop(c, dt); }
      if (mode === 'menu') menuUpdate(dt); if (hold) hold(dt); if (cxCur) cxCur.update(dt);
      chars.forEach(applyChar); if (ball.follow) ball.follow(ball.pos);
      ball.g.visible = ball.vis; ball.g.position.copy(ball.pos); ball.g.scale.setScalar(ball.r); const w = ball.spin.length(); if (w > .01) { _q.setFromAxisAngle(_a.copy(ball.spin).multiplyScalar(1 / w), w * dt); ball.g.quaternion.premultiply(_q); }
      const bs = clamp(1 - (ball.pos.y - ball.r) * .08, .35, 1); ball.blob.visible = ball.vis && blobs; ball.blob.position.set(ball.pos.x, .025, ball.pos.z); ball.blob.scale.setScalar(ball.r * 1.7 * bs);
      if (glide) { glide.t += dt; const k = Math.min(1, glide.t / glide.d); ball.pos.lerpVectors(glide.a, glide.b, smooth(k)); ball.pos.y = ball.r + (1 - k) * (glide.a.y - ball.r) + Math.sin(k * Math.PI) * .8; if (k >= 1) glide = null; }
      ring.material.opacity = ring2.material.opacity = blend ? smooth(blend.t / blend.d) : 1; ring.visible = view === 'board' && ball.vis && !targets.some(c => c.row === bcell.row && c.lane === bcell.lane); if (ring.visible) { ring.position.set(ball.pos.x, .018, ball.pos.z); const s = 1 + Math.sin(clock * 4) * .07; ring.scale.set(s, 1, s); }
      goals.forEach((n, p) => { updateNet(n, dt); n.mat.opacity = view === 'board' ? ((p === 1) === (Math.cos(az) > 0) ? (ballInZone(0) || ballInZone(1) ? .14 : .45) : .9) : 1; });
      flags.forEach(f => { const a = f.geo.attributes.position, q = f.x; for (let i = 0; i < a.count; i++) { const x = q[i * 3]; a.setXYZ(i, x * .97, q[i * 3 + 1] - x * .10 * (1 - (q[i * 3 + 1] - 1.4)), Math.sin(clock * 5 - x * 5 + f.ph) * .13 * x); } a.needsUpdate = true; });
      if (props.flag.visible) { const a = props.flagGeo.attributes.position, q = props.flagRest; for (let i = 0; i < a.count; i++) { const x = q[i * 3]; a.setZ(i, Math.sin(clock * 9 - x * 12) * .28 * x); } a.needsUpdate = true; }
      majSocles(dt); stepFx(dt); updateParts(dt); updateTargets(); updateCam(dt); updateTrail();
      if (view === 'board') shadowBox(0, 0, Math.hypot(W, L) / 2 + 1); else shadowBox(focus.x, focus.z, focusR);
    }
    function draw() { renderer.render(scene, cam); drawFx(); }
    function loop(now) {
      raf = 0; if (mode === 'off' || lost || manual || document.hidden) return; raf = requestAnimationFrame(loop);
      const ms = Math.max(0, now - last); last = now; lastReal = performance.now(); const dt = Math.min(.1, ms / 1000) * speed;
      try { step(dt); draw(dt); } catch (e) { if (!loop.w) { loop.w = 1; console.warn('Rendu', e); } }
      autoQuality(ms);
    }
    function start() { if (!raf && mode !== 'off' && !lost && !manual && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
    // requestAnimationFrame suspendu alors qu'une séquence tourne : on avance quand même le temps
    const dog = setInterval(() => { if (!cxCur || manual) return; const n = performance.now(); if (n - lastReal > 450) { const dt = Math.min(1.2, (n - Math.max(lastReal, last)) / 1000); last = n; try { step(dt * speed); } catch (e) { } } }, 300);
    const onVis = () => { if (document.hidden) { if (cxCur) cxCur.flush(); } else { acc = frames = 0; start(); } };
    document.addEventListener('visibilitychange', onVis);
    const ro = window.ResizeObserver ? new ResizeObserver(() => { resize(); if (mode !== 'off' && !manual && !lost) { try { step(0); draw(0); } catch (e) { } } }) : null; if (ro) ro.observe(el); else window.addEventListener('resize', resize);
    let lostT = 0;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (cxCur) cxCur.flush(); lostT = setTimeout(() => { if (lost && api3.onDead) api3.onDead(); }, 3500); });
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lostT); lost = false; fit = null; start(); });

    /* ============ 11. API ============ */
    const api3 = {
      kind: '3d', el: el,
      setMode(m) { if (m === mode) { start(); return; } const was = mode; mode = m; resize(); if (m === 'off') { if (cxCur) cxCur.flush(); if (raf) cancelAnimationFrame(raf); raf = 0; return; } if (m === 'menu') { abort(); clearTargets(); fx.length = 0; menuStart(); } else if (m === 'match') { if (view === 'menu' || was === 'menu') { ballToCell(); goBoard(RM ? 0 : 1.2); } } start(); },
      reset(b) { buts = 0; abort(); clearTargets(); fx.length = 0; shake = 0; zoom = 0; celeb = null; shot = null; hold = null; conf.forEach(c => { c.l = 0; }); shards.forEach(c => { c.l = 0; }); trail.pts.length = 0; goals.forEach(n => { if (n.live) { n.t = 9; updateNet(n, 0); } }); bcell = b ? { row: b.row, lane: b.lane } : { row: 0, lane: 0 }; ball.follow = null; if (mode === 'menu') return; goBoard(0); ballToCell(); try { step(0); } catch (e) { } },
      setView(p) { p = p ? 1 : 0; if (p === view0) return Promise.resolve(); view0 = p; tm.forEach(g => { g.chev.rotation.y = p ? Math.PI : 0; }); const b = p ? Math.PI : 0, d = RM ? .01 : .85; if (view !== 'board' || asleep()) { az = b; azA = null; return Promise.resolve(); } azA = { t: 0, d: d, a: az, b: b }; return new Promise(r => setTimeout(r, d * 1000 / speed)); },
      setInsets(i) { insets = { top: Math.max(0, i && i.top || 0), bottom: Math.max(0, i && i.bottom || 0) }; fit = null; resize(); },
      cible: (x, y) => { const c = pick(x, y); return c ? { row: c.row, lane: c.lane } : null; }, setPawns: setPawns, setTargets: setTargets, clearTargets: clearTargets, setPossession: setPoss, play: play,
      setSpeed(k) { speed = clamp(+k || 1, .25, 6); },
      destroy() { abort(); mode = 'off'; if (raf) cancelAnimationFrame(raf); clearInterval(dog); if (ro) ro.disconnect(); document.removeEventListener('visibilitychange', onVis); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointercancel', onCancel); canvas.remove(); over.remove(); if (arbitre) arbitre.retirer(); try { renderer.dispose(); } catch (e) { } },
      _variant: null,
      _dbg: { manual(on) { manual = on; if (!on) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, step(dt) { step(dt); draw(dt); }, stepOnly: step, raw: () => renderer.render(scene, cam), sun: sun, canvas: canvas, over: over, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, quality: quality, dpr: dpr }), cam: cam, scene: scene, cell: c => { const r = proj(cellPos(c)); const b = el.getBoundingClientRect(); return [r[0] + b.left, r[1] + b.top]; }, dice: () => dice.filter(d => d.g.visible).map(d => { let best = 0, bv = -2; Object.keys(FACE).forEach(v => { const y = FACE[v].clone().applyQuaternion(d.g.quaternion).y; if (y > bv) { bv = y; best = +v; } }); return best; }), view: () => view, busy: () => !!cxCur, lose: () => renderer.forceContextLoss(), restore: () => renderer.forceContextRestore() }
    };
    resize(); setPoss(0); goBoard(0); ballToCell(); step(0);
    renderer.compile(scene, cam);
    // les polices arrivent après coup : on redessine les textures à lettrage
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('italic 800 64px "Barlow Condensed"', 'SHUKIK'), document.fonts.ready]).then(() => texs.forEach(f => f())).catch(() => { });
    return api3;
  }

  /* ======================================================================
     Façade : choisit 3D ou secours 2D, garde l'état pour changer en route
     ====================================================================== */
  let impl = null, ready = null; const st = { mode: 'off', ball: { row: 0, lane: 0 }, view: 0, insets: null, poss: 0, speed: 1, targets: null, cb: null };
  function use2D(el) {
    if (!S.Scene2D) { console.warn('Scène de secours absente'); return null; }
    const i = S.Scene2D.create(el); if (st.insets) i.setInsets(st.insets); i.setSpeed(st.speed); i.setView(st.view); i.reset(st.ball); i.setPossession(st.poss); if (st.pions) i.setPawns(st.pions); i.setMode(st.mode); if (st.targets) i.setTargets(st.targets, st.cb); return i;
  }
  function track(ev) { // suit la balle, utile si on bascule vers le secours
    if (ev.type === 'move') st.ball = ev.to; else if ((ev.type === 'saved' || ev.type === 'cornerPlaced') && ev.ball) st.ball = ev.ball; else if (ev.type === 'kickoff' || ev.type === 'halfStart') st.ball = { row: 0, lane: 0 };
    if (ev.type === 'move' || ev.type === 'steal' || ev.type === 'kickoff') st.poss = ev.player;
  }
  S.Scene = {
    init(el) {
      if (ready) return ready;
      return ready = new Promise(function (res) {
        const force2d = /[?&]2d\b/.test(location.search);
        try { if (!force2d) { impl = make3D(el); impl.onDead = function () { try { impl.destroy(); } catch (e) { } impl = use2D(el); }; } }
        catch (e) { console.info('Scène 3D indisponible, secours 2D :', e && e.message); el.querySelectorAll('canvas').forEach(c => c.remove()); impl = null; }
        if (!impl) impl = use2D(el);
        res(impl ? impl.kind : null);
      });
    },
    get kind() { return impl ? impl.kind : null; },
    setMode(m) { st.mode = m; impl && impl.setMode(m); },
    reset(b) { st.ball = b || { row: 0, lane: 0 }; st.targets = null; impl && impl.reset(st.ball); },
    setView(p) { st.view = p ? 1 : 0; return impl ? impl.setView(st.view) : Promise.resolve(); },
    setInsets(i) { st.insets = i; impl && impl.setInsets(i); },
    setTargets(c, cb) { st.targets = c; st.cb = cb; impl && impl.setTargets(c, cb); },
    cible(x, y) { return impl && impl.cible ? impl.cible(x, y) : null; },
    setPawns(o, muet) { st.pions = o; impl && impl.setPawns(o, muet); },
    clearTargets() { st.targets = null; st.cb = null; impl && impl.clearTargets(); },
    setPossession(p) { st.poss = p; impl && impl.setPossession(p); },
    play(ev) { if (!impl || !ev) return Promise.resolve(); track(ev); return impl.play(ev); },
    setSpeed(k) { st.speed = k; impl && impl.setSpeed(k); },
    get _i() { return impl; }
  };
})(window.SHUKIK);
