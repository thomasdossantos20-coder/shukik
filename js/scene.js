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

    const hemi = new T.HemisphereLight(0xe2e6ff, 0x9a9cc0, 1.12); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff1dc, 3.05); scene.add(sun); scene.add(sun.target);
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
        s.vertexShader = 'uniform float uThick; attribute vec2 aEncre;\n' + s.vertexShader.replace('#include <begin_vertex>',
          'float oD = clamp(length((modelViewMatrix * vec4(position,1.0)).xyz), 2.0, 80.0);\n' +
          'float oV = clamp(.95 - normal.y * .42 + .38 * sin(position.y * 23. + position.x * 17.) * sin(position.z * 19. + position.y * 7.), .45, 1.7);\n' + // plein et délié : plus épais dessous
          'if (aEncre.x > .752 && aEncre.y > .25 && aEncre.y < .436) oV *= .5;\n' + // cheveux : trait fin
          'vec3 transformed = position + normal * uThick * oV * oD * ' + (k || 1).toFixed(3) + ' / max(0.001, length(modelMatrix[0].xyz));');
      };
      m.customProgramCacheKey = function () { return 'ol' + (k || 1); };
      return m;
    }
    const OL = outlineMat(), OLball = outlineMat(C.noir, 1.1);
    const toon = o => new T.MeshToonMaterial(Object.assign({ gradientMap: ramp }, o));
    const mat = S.Matieres.creer(T, { renderer: renderer, cv: cv, seeded: seeded, ramp: ramp }); // cuir, métal, tissu, résine : js/matieres.js
    function outlined(geo, mat, ol) {
      const g = new T.Group(), a = new T.Mesh(geo, mat), b = new T.Mesh(geo, ol || OL);
      a.castShadow = true; g.add(a); g.add(b); g.body = a; return g;
    }

    /* ============ 2. GÉOMÉTRIE ============ */
    // Accumulateur : tubes et lofts, couleur par sommet, UV vers un atlas, poids d'os
    function Geo() { this.e = []; this.p = []; this.n = []; this.c = []; this.u = []; this.si = []; this.sw = []; this.i = []; }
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
        const cj = o.cols && o.cols[j]; this.p.push(q.x, q.y, q.z); this.n.push(nn.x, nn.y, nn.z); if (cj) this.c.push(cj.r, cj.g, cj.b); else this.c.push(cr, cg, cb);
        const uv = o.uv ? o.uv(1 - i / seg, j / (m - 1)) : [0.97, 0.03]; this.u.push(uv[0], uv[1]);
        const en = o.enc ? o.enc(1 - i / seg, j / (m - 1)) : [.99, .01]; this.e.push(en[0], en[1]); // trait d'encre : js/encre.js
        const w = typeof o.bone === 'function' ? o.bone(q.y, j) : [o.bone || 0, 1, 0, 0];
        this.si.push(w[0], w[2], 0, 0); this.sw.push(w[1], w[3], 0, 0);
      }
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < seg; i++) {
        const k = base + j * (seg + 1) + i, l = k + seg + 1;
        if (flip) this.i.push(k, k + 1, l, k + 1, l + 1, l); else this.i.push(k, l, k + 1, k + 1, l, l + 1);
      }
      return this;
    };
    // surface libre, fermée en largeur : f(j, i) donne le point, j de 0 à m - 1, i de 0 à seg ; o.uv et o.enc reçoivent (j, i)
    Geo.prototype.grille = function (m, seg, f, o) {
      const base = this.p.length / 3, pos = [], a = v3(), b = v3(), n = v3(), ctr = v3().fromArray(o.centre), l = [], col = _col.set(o.color || '#fff'), c = [col.r, col.g, col.b];
      for (let j = 0; j < m; j++) for (let i = 0; i <= seg; i++) pos.push(v3().fromArray(f(j, i === seg ? 0 : i)));
      const at = (j, i) => pos[j * (seg + 1) + i];
      for (let j = 0; j < m; j++) for (let i = 0; i <= seg; i++) {
        a.subVectors(at(j, i === seg ? 1 : i + 1), at(j, i === 0 ? seg - 1 : i - 1)); b.subVectors(at(Math.min(m - 1, j + 1), i), at(Math.max(0, j - 1), i)); n.crossVectors(b, a);
        if (n.lengthSq() < 1e-14) n.subVectors(at(j, i), ctr); l.push(n.clone().normalize());
      }
      let sens = 0; for (let k = 0; k < l.length; k += 7) sens += l[k].dot(a.subVectors(pos[k], ctr)); const flip = sens < 0;
      for (let j = 0; j < m; j++) for (let i = 0; i <= seg; i++) {
        const k = j * (seg + 1) + i, q = pos[k], nn = l[k]; if (flip && !(j === 0 || j === m - 1) || nn.dot(a.subVectors(q, ctr)) < 0 && (j === 0 || j === m - 1)) nn.negate();
        this.p.push(q.x, q.y, q.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(c[0], c[1], c[2]);
        const uv = o.uv ? o.uv(j, i) : [.97, .03], en = o.enc ? o.enc(j, i) : [.99, .01]; this.u.push(uv[0], uv[1]); this.e.push(en[0], en[1]); this.si.push(o.bone || 0, 0, 0, 0); this.sw.push(1, 0, 0, 0);
      }
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i, r = k + seg + 1; if (flip) this.i.push(k, k + 1, r, k + 1, r + 1, r); else this.i.push(k, r, k + 1, k + 1, r, r + 1); }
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
        if (o.axe) u.fromArray(o.axe); else u.set(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0); // o.axe : axe fixe, pour plier sans vriller
        u.cross(d).normalize(); w.crossVectors(d, u);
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
      if (skin) { g.setAttribute('aEncre', f(this.e, 2)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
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
    // planche d'un joueur, 512 x 1024 : torse (0, 0, 512, 384), short (0, 400, 300, 90), chaussette (306, 392, 202, 116), chaussure (422, 522, 84, 230), visage (0, 512, 416, 512)
    function atlas(kit, num, cfg, joy) {
      const P = S.Tetes.peau(cfg); let im = null;
      const t = cv(512, 1024, function (g) {
        const R = seeded(num * 97 + 7), PO = px => '800 ' + px + 'px "Barlow Condensed","Arial Narrow",Impact,sans-serif';
        g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 1024);
        // torse : dos centré en x = 128, devant en x = 384
        g.fillStyle = kit.base; g.fillRect(0, 0, 512, 384); g.lineCap = 'round'; g.lineJoin = 'miter';
        g.fillStyle = kit.trim; [0, 256, 512].forEach(x => { g.fillRect(x - 5, 150, 10, 234); }); g.fillRect(0, 370, 512, 14);
        g.fillStyle = kit.num; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = PO(178); g.fillText(num || '', 128, 196); g.font = PO(84); g.fillText(num || '', 384, 176);
        // encolure en V, comme sur l'avatar
        g.fillStyle = P[0]; g.strokeStyle = kit.trim; g.lineWidth = 17; g.beginPath(); g.moveTo(384 - 66, -14); g.lineTo(384, 116); g.lineTo(384 + 66, -14); g.fill(); g.stroke();
        g.fillStyle = P[1]; g.beginPath(); g.moveTo(384 - 50, 0); g.lineTo(384 + 50, 0); g.lineTo(384 + 34, 26); g.lineTo(384 - 6, 34); g.lineTo(384 - 12, 74); g.fill();
        // short
        g.fillStyle = kit.shorts || kit.base; g.fillRect(0, 400, 300, 90);
        g.fillStyle = kit.trim; g.fillRect(0, 482, 300, 8); g.fillRect(0, 400, 14, 90); g.fillRect(286, 400, 14, 90); g.fillRect(143, 400, 14, 90);
        g.strokeStyle = kit.fold; for (let i = 0; i < 9; i++) { const x = R() * 300; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, 410); g.quadraticCurveTo(x + 8, 440, x - 8, 470); g.stroke(); }
        // terre et herbe : une glissade sur le short et le bas du maillot, éclaboussures aux chevilles ; tirées du numéro, toujours les mêmes
        const tache = (x, y, l, h, n, a) => { for (let i = 0; i < n; i++) { const u = x + (R() - .5) * l, v = y + (R() - .5) * h, t = (4 + R() * 16) * l / 60, k = R(); g.strokeStyle = k < .62 ? 'rgba(104,66,28,' + a + ')' : k < .8 ? 'rgba(66,42,20,' + a + ')' : 'rgba(72,104,30,' + a + ')'; g.lineWidth = .6 + R() * 2.4; g.beginPath(); g.moveTo(u, v); g.quadraticCurveTo(u + t * .5, v - t * .34, u + t, v - t * .5 + R() * 3); g.stroke(); } };
        const propre = kit.shorts ? 0 : 1, cote = R() < .5 ? 118 : 182; if (propre) { tache(cote, 450, 34, 32, 18, .42); tache(R() < .5 ? 60 : 330, 318, 46, 44, 20, .38); }
        // chaussette (306, 392, 202, 116) : la cheville en bas
        g.fillStyle = '#fff'; g.fillRect(304, 388, 208, 124); g.save(); g.beginPath(); g.rect(304, 388, 208, 124); g.clip(); tache(356, 492, 70, 30, 34, .5); tache(456, 494, 80, 26, 30, .45); tache(400 + R() * 60, 452, 30, 26, 10, .4); g.restore();
        // chaussure (422, 522, 84, 230) : pointe en haut, dessus à x = 485
        g.fillStyle = kit.shoe; g.fillRect(418, 516, 94, 240); g.fillStyle = kit.shoe2; g.beginPath(); [[440, 640, 452, 560, 462, 552], [506, 640, 500, 566, 494, 556]].forEach(q => { g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.lineTo(q[4], q[5]); g.lineTo(q[2] + (q[2] < 480 ? -4 : 5), q[3] + 14); }); g.fill();
        g.save(); g.beginPath(); g.rect(418, 516, 94, 240); g.clip(); tache(446, 540, 60, 40, 22, .5); tache(440, 690, 50, 90, 22, .45); g.restore();
        g.save(); g.translate(0, 512); g.beginPath(); g.rect(0, 0, 416, 512); g.clip(); S.Tetes.peindre(g, 416, 512, cfg, im); g.restore();
      }, { font: true });
      const refaire = texs[texs.length - 1]; t.jeter = () => { const k = texs.indexOf(refaire); if (k >= 0) texs.splice(k, 1); im = null; t.jete = true; t.dispose(); };
      S.Tetes.visage(cfg, joy ? 'joie' : 'normal', i => { if (t.jete) return; im = i; refaire(); });
      return t;
    }
    const A = (x, y, w, h) => (u, v) => [(x + u * w) / 512, 1 - (y + (1 - v) * h) / 1024];
    const encre = S.Encre.planche(T, cv, seeded), E = S.Encre.zone;
    // corps, tête et planches d'un joueur ; o.av : l'avatar dont il a le visage, la coupe, la peau et la carrure
    function fabrique(o) {
      const kit = KITS[o.kit], cfg = o.av, skin = S.Tetes.peau(cfg)[0], q = new Geo(), R = seeded(o.seed || 11), gk = o.kit === 'vert', fem = cfg.genre === 'f', am = fem ? .84 : 1.05, lm = fem ? .92 : 1.02;
      const wT = y => y < 1.0 ? [0, 1, 0, 0] : y < 1.16 ? [0, 1 - (y - 1) / .16, 1, (y - 1) / .16] : y < 1.32 ? [1, 1 - (y - 1.16) / .16, 2, (y - 1.16) / .16] : [2, 1, 0, 0];
      // buste héroïque : épaules larges, taille fine
      q.loft([[.825, .207, .156], [.90, .201, .152], [.985, .166, .124], [1.10, .164, .121], [1.22, .187, .131], [1.34, .203, .136], [1.415, .176, .119], [1.466, .126, .098], [1.498, .082, .075], [1.507, .02, .02]].map((r, i) => fem ? [r[0], r[1] * [1, .98, .89, .86, .87, .88, .87, .88, .94, 1][i], r[2] + (i === 4 ? .010 : i === 5 ? .006 : 0)] : r), 26, { bone: wT, uv: A(0, 0, 512, 384), enc: E('torse') });
      q.loft([[1.45, .112, .074, 0, -.012], [1.475, .086, .068, 0, -.010], [1.505, .065, .062, 0, -.004], [1.55, .057, .059, 0, 0], [1.60, .056, .058, 0, .002]].map(r => fem ? [r[0], r[1] * .82, r[2] * .84, 0, r[4]] : r), 18, { bone: 3, color: skin, enc: E('cou') });
      q.rings([[1.482, .092, .080, -.030], [1.512, .078, .071, -.038], [1.514, .062, .060, -.034]].map(r => ({ c: [0, r[0], -.006], u: [r[1], 0, 0], v: [0, r[3], r[2]] })), 20, { bone: 2, color: kit.trim }); // col, plus bas devant
      // bassin
      q.loft([[.80, .03, .03], [.815, .13, .105], [.90, .162, .120], [.95, .15, .112]], 14, { bone: 0, color: kit.shorts || kit.base });
      S.Tetes.batir(q, cfg, { T: T, R: R, enc: E, uv: (u, v) => [u * 416 / 512, 1 - (512 + v * 512) / 1024] }); // tête et cheveux : js/tetes.js
            // bras et jambes
      [[-1, 4, 10], [1, 7, 13]].forEach(function (s) {
        const x = s[0] * .215, b = s[1], h = s[2], lx = s[0] * .098;
        // manche d'un seul tenant : elle part du col, suit l'épaule et tombe sur le bras. [x, y, angle, rayon, profondeur, part du bras]
        const ep = [[.217, 1.238, 90, .087, .093, 1], [.216, 1.285, 90, .081, .088, 1], [.212, 1.335, 82, .078, .087, 1], [.202, 1.374, 64, .076, .087, .92], [.184, 1.401, 44, .070, .085, .68], [.154, 1.417, 26, .061, .080, .36], [.115, 1.428, 18, .052, .072, .1], [.07, 1.44, 16, .040, .058, 0]];
        q.rings(ep.map(r => { const f = r[2] * Math.PI / 180; return { c: [s[0] * r[0], r[1], 0], u: [Math.sin(f) * r[3], s[0] * Math.cos(f) * r[3], 0], v: [0, 0, r[4]] }; }), 16, { bone: (y, j) => [b, ep[j][5], 2, 1 - ep[j][5]], color: kit.base, enc: E('manche') });
        q.loft([[1.214, .0885, .095, x + s[0] * .002], [1.243, .0895, .0955, x + s[0] * .002], [1.250, .084, .089, x + s[0] * .002]], 18, { bone: b, color: kit.trim });
        const arm = gk ? kit.base : skin;
        q.loft([[1.115, .036, .038, x], [1.14, .040, .043, x, .001], [1.175, .047, .056, x, .006], [1.21, .051, .063, x, .007], [1.25, .052, .059, x, .002], [1.30, .048, .052, x]].map(r => [r[0], r[1] * am, r[2] * am, r[3], r[4]]), 13, { bone: b, color: arm, enc: E(gk ? 'manche' : 'bras') });
        q.ball(x, 1.14, 0, .041 * am, .042, .043 * am, { bone: b + 1, color: arm, enc: gk ? null : () => E('peau')(.5, .5) }, 10);
        q.loft([[.895, .0265, .0225, x], [.94, .030, .026, x], [.99, .038, .035, x + s[0] * .001], [1.045, .050, .046, x + s[0] * .004, .003], [1.095, .050, .049, x + s[0] * .003, .002], [1.15, .037, .039, x]].map(r => [r[0], r[1] * am, r[2] * am, r[3], r[4]]), 13, { bone: b + 1, color: arm, enc: E(gk ? 'manche' : 'avant') });
        if (o.band && s[0] < 0) q.loft([[.915, .036, .033, x], [.95, .038, .035, x]], 9, { bone: b + 1, color: '#fff' });
        if (gk) { // gros gants
          q.loft([[.885, .046, .044, x], [.945, .044, .042, x]], 9, { bone: b + 1, color: C.rouge });
          q.ball(x, .83, .006, .058, .062, .036, { bone: b + 2, color: '#f6f7fa', enc: E('main') }, 12);
          for (let f = 0; f < 4; f++) q.tube([[x - .042 + f * .028, .80, .008, .017], [x - .050 + f * .033, .745, .012, .019], [x - .052 + f * .034, .715, .014, .008]], 6, { bone: b + 2, color: '#f6f7fa' });
          q.tube([[x + -s[0] * .04, .845, .02, .017], [x + -s[0] * .078, .81, .034, .018], [x + -s[0] * .088, .79, .038, .006]], 6, { bone: b + 2, color: '#f6f7fa' });
        } else {
          // paume plate, doigts à demi repliés vers la cuisse, pouce devant
          const k = -s[0], pn = () => E('peau')(.5, .5);
          q.loft([[.806, .012, .034, x, .002], [.818, .018, .041, x, .003], [.845, .021, .042, x, .004], [.872, .022, .034, x, .003], [.892, .023, .026, x], [.91, .024, .023, x]], 12, { bone: b + 2, color: skin, enc: E('main') });
          [[-.031, .060, .0100], [-.011, .073, .0112], [.010, .077, .0114], [.030, .068, .0108]].forEach((d, f) => { // auriculaire, annulaire, majeur, index
            const l = d[1], r = d[2], e = (f - 1.5) * .003, pt = (a, h, m, n) => [x + k * a * l, .812 - h * l, d[0] + e * m, r * n];
            q.tube([[x, .832, d[0], r * .8], pt(-.10, 0, .2, 1.16), pt(-.10, .24, .5, .96), pt(-.02, .46, .8, 1.08), pt(.14, .66, .9, .92), pt(.36, .80, 1, .94), pt(.56, .84, 1, .74), pt(.64, .845, 1, .08)], 8, { bone: b + 2, color: skin, axe: [0, 0, 1], enc: pn }); });
          q.tube([[x, .884, .018, .012], [x + k * .010, .858, .040, .0165], [x + k * .017, .832, .053, .0135], [x + k * .022, .810, .057, .0132], [x + k * .027, .792, .056, .0095], [x + k * .029, .786, .055, .001]], 8, { bone: b + 2, color: skin, axe: [1, 0, 0], enc: pn });
        }
        // cuisse, short, genou, chaussette, crampons
        q.loft([[.622, .126, .133, lx * 1.18], [.72, .114, .124, lx * 1.09], [.85, .098, .116, lx * .98], [.93, .080, .102, lx * .9], [.95, .02, .02, lx * .9]], 18, { bone: h, uv: A(0, 400, 300, 90), enc: E('short') });
        q.loft([[.622, .126, .133, lx * 1.18], [.627, .06, .06, lx * 1.1]], 12, { bone: h, color: '#40465c' });
        q.loft([[.485, .050, .054, lx], [.52, .055, .061, lx, .004], [.555, .068, .077, lx + s[0] * -.005, .010], [.61, .077, .088, lx + s[0] * .001, .010], [.67, .084, .096, lx + s[0] * .003, .006], [.74, .088, .098, lx]].map(r => [r[0], r[1] * lm, r[2] * lm, r[3], r[4]]), 15, { bone: h, color: skin, enc: E('cuisse') });
        q.ball(lx, .50, .010, .053, .058, .058, { bone: h + 1, color: skin, enc: () => E('peau')(.5, .5) }, 11);
        const so = kit.sock || kit.base;
        q.loft([[.40, .057, .060, lx, -.006], [.45, .054, .058, lx]], 13, { bone: h + 1, color: skin, enc: () => E('peau')(.5, .5) });
        q.loft([[.09, .038, .042, lx, -.004], [.16, .0405, .045, lx, -.006], [.22, .050, .058, lx, -.012], [.285, .0655, .077, lx + s[0] * .002, -.020], [.35, .068, .076, lx + s[0] * .001, -.016], [.425, .058, .062, lx, -.004], [.43, .045, .045, lx, -.004]], 17, { bone: h + 1, color: so, uv: A(306, 392, 202, 116), enc: E('bas') });
        [[.385, .0675, .0755], [.350, .0715, .0805]].forEach(r => q.loft([[r[0], r[1], r[2], lx, -.0135], [r[0] + .017, r[1] - .001, r[2] - .001, lx, -.0115]], 15, { bone: h + 1, color: kit.trim }));
        q.ball(lx, .098, -.004, .041, .046, .045, { bone: h + 2, color: so }, 10);
        q.rings([[-.084, .003, .003, .058], [-.081, .022, .018, .060], [-.073, .037, .036, .066], [-.045, .043, .050, .074], [.000, .044, .055, .075], [.045, .046, .044, .061], [.090, .050, .033, .050], [.135, .047, .026, .0435], [.172, .034, .020, .039], [.194, .013, .009, .034], [.199, .002, .002, .033]].map(r => ({ c: [lx + s[0] * (r[0] > .04 ? (r[0] - .04) * -.05 : 0), r[3], r[0]], u: [r[1], 0, 0], v: [0, r[2], 0] })), 18, { bone: h + 2, color: '#ffffff', uv: A(422, 522, 84, 230), enc: E('crampon') });
        q.rings([[-.083, .002, .002, .027], [-.080, .028, .010, .026], [-.05, .046, .013, .026], [.08, .051, .013, .026], [.17, .034, .011, .028], [.196, .012, .006, .030], [.200, .001, .001, .030]].map(r => ({ c: [lx, r[3], r[0]], u: [r[1], 0, 0], v: [0, r[2], 0] })), 8, { bone: h + 2, color: kit.shoe2 });
        [[-.028, -.05], [.028, -.05], [-.03, .05], [.03, .05], [-.02, .125], [.02, .125]].forEach(c => q.tube([[lx + c[0], .024, c[1], .011], [lx + c[0], .004, c[1], .007], [lx + c[0], .001, c[1], .001]], 5, { bone: h + 2, color: kit.shoe2 }));
      });

      const calm = atlas(kit, o.num, cfg); return { geo: q.build(true), calm: calm, glad: o.team >= 0 ? atlas(kit, o.num, cfg, true) : calm };
    }
    function makeChar(o) {
      let f = fabrique(o), geo = f.geo; const gk = o.kit === 'vert', R = seeded(o.seed || 11), grp = new T.Group(), b = {}, list = BONES.map(function (B) { const x = new T.Bone(); x.name = B[0]; b[B[0]] = x; return x; });
      BONES.forEach(function (B, i) { const p = B[4]; list[i].position.set(B[1] - (p < 0 ? 0 : BONES[p][1]), B[2] - (p < 0 ? 0 : BONES[p][2]), B[3] - (p < 0 ? 0 : BONES[p][3])); (p < 0 ? grp : list[p]).add(list[i]); });
      ['hips', 'spine', 'chest'].forEach(n => { b[n].rotation.order = 'ZYX'; });
      ['shR', 'shL', 'hiR', 'hiL'].forEach(n => { b[n].rotation.order = 'XZY'; });
      b.head.rotation.order = 'YXZ';
      grp.updateMatrixWorld(true);
      const sk = new T.Skeleton(list);
      const mat = S.Encre.habiller(toon({ map: f.calm, vertexColors: true }), encre);
      const m1 = new T.SkinnedMesh(geo, mat), m2 = new T.SkinnedMesh(geo, OL);
      m1.castShadow = true; m1.frustumCulled = m2.frustumCulled = false;
      grp.add(m1); grp.add(m2); m1.bind(sk); m2.bind(sk);
      const blob = new T.Mesh(blobGeo, blobMat); blob.visible = false; blob.renderOrder = 1; scene.add(blob);
      scene.add(grp);
      return { g: grp, b: b, blob: blob, joy: v => { mat.map = v ? f.glad : f.calm; }, o: o,
        refaire(n) { o = this.o = Object.assign({}, o, n); const a = f; f = fabrique(o); m1.geometry = m2.geometry = f.geo; mat.map = f.calm; this.num = o.num; a.geo.dispose(); a.calm.jeter(); if (a.glad !== a.calm) a.glad.jeter(); }, team: o.team, gk: gk, num: o.num, pose: new Float32Array(NP), x: 0, z: 0, y: 0, yaw: 0, air: false, auto: false, home: { x: 0, z: 0 }, ph: R() * 6, loop: null, vis: true, sp: 0, lt: 0 };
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
      // gestes acrobatiques : dos au but et jambe au-dessus de la tête, puis tête plongeante
      retArme: P({ rx: -48, sp: 14, hx: 24, aR: [-20, 62, 20], aL: [-20, 66, 20], lR: [18, 6, 76, -20], lL: [112, 6, 40, -20] }),
      retFrappe: P({ rx: -104, sp: 18, hx: 34, aR: [-34, 74, 16], aL: [-34, 78, 16], lR: [128, 3, 4, -34], lL: [30, 10, 70, -20] }),
      retChute: P({ rx: -92, sp: 26, hx: 36, aR: [-40, 58, 30], aL: [-40, 58, 30], lR: [70, 10, 40, -10], lL: [52, 14, 72, 0] }),
      teteArme: P({ rx: 34, sp: -6, hx: -34, aR: [-30, 60, 40], aL: [-30, 60, 40], lR: [-20, 8, 60, -30], lL: [20, 8, 50, -20] }),
      teteFrappe: P({ rx: 70, sp: 6, hx: -30, aR: [-24, 74, 22], aL: [-24, 74, 22], lR: [-14, 9, 26, -40], lL: [-4, 11, 58, -40] }),
      // coup du scorpion : à plat ventre en l'air, le talon passe au-dessus du dos ; puis reprise en pivot, la jambe à l'horizontale
      scorArme: P({ rx: 44, sp: -8, hx: -28, aR: [64, 58, 34], aL: [64, 58, 34], lR: [-6, 8, 92, -30], lL: [4, 10, 46, -20] }),
      scorFrappe: P({ rx: 84, sp: -28, hx: -42, aR: [92, 62, 20], aL: [92, 62, 20], lR: [-66, 6, 34, -40], lL: [-16, 14, 64, -40] }),
      pivArme: P({ rz: 14, sp: 12, st: -30, hx: 4, aR: [-50, 66, 40], aL: [40, 84, 30], lR: [-24, 46, 96, -30], lL: [10, 6, 34] }),
      pivFrappe: P({ rz: 40, sp: 16, st: 24, hx: -4, aR: [-46, 84, 16], aL: [26, 104, 12], lR: [62, 50, 6, -40], lL: [-10, 8, 44, -24] }),
      avion: P({ rx: 88, sp: -16, hx: -44, aR: [30, 100, 6], aL: [30, 100, 6], lR: [-14, 12, 24, -40], lL: [-14, 12, 24, -40] }), // glissade sur le ventre
      groupe: P({ sp: 40, hx: 24, aR: [70, 16, 70], aL: [70, 16, 70], lR: [112, 12, 122, 10], lL: [112, 12, 122, 10] }), // salto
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

    S.Ciel.creer(T, { cv: cv, seeded: seeded, scene: scene }); // js/ciel.js

    // herbe, craie, ombres et touffes : js/pelouse.js
    const pelouse = S.Pelouse.creer(T, { cv: cv, seeded: seeded, W: W, L: L, D: D, ZW: ZW, ZF: S.BOARD.freeKickRows + 1, MX: MX, MZ: MZ, scene: scene });
    let zoneMats = [];
    (function pitch() {
      const far = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#101a35' })); far.position.y = -.06; scene.add(far);

      // tracés à la craie : quads nets à toute distance
      const q = new Geo(), Y = .012, line = (x0, z0, x1, z1, w, c) => {
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2, ex = dx / l * w / 2, ez = dz / l * w / 2;
        q.quad([x0 + nx - ex, Y, z0 + nz - ez], [x1 + nx + ex, Y, z1 + nz + ez], [x1 - nx + ex, Y, z1 - nz + ez], [x0 - nx - ex, Y, z0 - nz - ez], c || '#ffffff', [[0, 1], [1, 1], [1, 0], [0, 0]]);
      };
      const arc = (cx, cz, r, a0, a1, w) => { const n = 40; for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n), o = r + w / 2, k = r - w / 2; q.quad([cx + Math.cos(b) * k, Y, cz + Math.sin(b) * k], [cx + Math.cos(b) * o, Y, cz + Math.sin(b) * o], [cx + Math.cos(a) * o, Y, cz + Math.sin(a) * o], [cx + Math.cos(a) * k, Y, cz + Math.sin(a) * k], '#fff', [[0, 0], [0, 1], [1, 1], [1, 0]]); } };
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
      const lines = new T.Mesh(q.build(), pelouse.craie); lines.receiveShadow = true; lines.renderOrder = 2; scene.add(lines);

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
        const mt = pelouse.encrer(new T.MeshLambertMaterial({ map: zt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }), 'peint');
        const mm = new T.Mesh(new T.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2), mt); mm.position.set(c.x, .008, c.z); mm.rotation.y = p ? Math.PI : 0; mm.renderOrder = 1; mm.receiveShadow = true; scene.add(mm); zoneMats.push(mt);
      });
      // zone de coup franc : l'herbe, avec de larges rayures d'or, d'un seul tenant autour de la surface, coins compris
      const ft = cv(128, 128, function (g) { g.fillStyle = 'rgba(226,190,40,.26)'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(255,196,44,.80)'; g.lineWidth = 17; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64 - 20, 148); g.lineTo(i * 64 + 148 - 20, -20); g.stroke(); } }, { repeat: true });
      const fq = new Geo();
      for (let r = 1; r <= ROWS; r++) [-1, 1].forEach(l => {
        const c = { row: r, lane: l }; if (!S.geo.isFreeKick(c, 0) && !S.geo.isFreeKick(c, 1)) return; const k = cellRect(c), y = .006, u = 1 / 2.6;
        fq.quad([k.x0, y, k.z1], [k.x1, y, k.z1], [k.x1, y, k.z0], [k.x0, y, k.z0], '#fff', [[k.x0 * u, -k.z1 * u], [k.x1 * u, -k.z1 * u], [k.x1 * u, -k.z0 * u], [k.x0 * u, -k.z0 * u]]);
      });
      if (fq.p.length) { const fm = new T.Mesh(fq.build(), pelouse.encrer(new T.MeshLambertMaterial({ map: ft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'peint')); fm.renderOrder = 1; fm.receiveShadow = true; scene.add(fm); }
    })();

    /* ---- buts ---- */
    // balle posée dans la surface défendue par p : on dégage la vue (gardien décalé, but transparent)
    function ballInZone(p) { return bcell.lane === 0 && bcell.row === (p === 0 ? 1 : S.geo.rows()); }
    const mLaque = mat.laque();
    const goals = [0, 1].map(function (p) {
      const g = new T.Group(); g.position.z = (p ? 1 : -1) * L / 2; g.rotation.y = p ? Math.PI : 0; g.name = 'but' + p; scene.add(g);
      const q = new Geo(), w = GW / 2, r = .105, white = { color: '#ffffff' };
      [-w, w].forEach(x => { q.tube([[x, 0, 0, r], [x, GH, 0, r]], 18, white); q.ball(x, GH, 0, r, r, r, white, 18); q.tube([[x, .012, 0, r + .035], [x, .05, 0, r + .03], [x, .055, 0, r]], 14, { color: '#aeb7c8' }); }); // coudes ronds, platine au sol
      q.tube([[-w, GH, 0, r], [w, GH, 0, r]], 18, white);
      for (let i = 0; i <= 14; i++) q.box(lerp(-w, w, i / 14), GH - .02, -r - .012, .035, .07, .05, '#aeb7c8'); // crochets du filet
      [-w, w].forEach(x => { q.tube([[x, GH, 0, .05], [x, GH - .1, -1.2, .05], [x, .05, -GD, .05]], 6, { color: '#c9d2e2' }); q.tube([[x, .05, 0, .05], [x, .05, -GD, .05]], 6, { color: '#c9d2e2' }); });
      q.tube([[-w, .05, -GD, .05], [w, .05, -GD, .05]], 6, { color: '#c9d2e2' });
      g.add(outlined(q.build(), mLaque));
      // filet déformable
      const pos = [], uv = [], idx = [], U = 1 / .24, patch = (nx, ny, f) => {
        const b = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = f(i / nx, j / ny); pos.push(e[0], e[1], e[2]); uv.push(e[3] * U, e[4] * U); }
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = b + j * (nx + 1) + i; idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
      };
      const prof = [[0, GH], [-1.2, GH - .1], [-GD, .05]], pl = [0, 1.2, 1.2 + Math.hypot(GD - 1.2, GH - .15)];
      const along = k => { const s = k * pl[2], i = s < pl[1] ? 0 : 1, t = (s - pl[i]) / (pl[i + 1] - pl[i]); return [lerp(prof[i][0], prof[i + 1][0], t), lerp(prof[i][1], prof[i + 1][1], t), s]; };
      patch(26, 16, (a, b) => { const e = along(b); return [lerp(-w, w, a), e[1], e[0], a * GW, e[2]]; });
      [-w, w].forEach(x => patch(5, 8, (a, b) => { const y = b * GH, zb = y > GH - .1 ? 0 : lerp(-GD, -1.2, clamp((y - .05) / (GH - .15), 0, 1)); return [x, y, a * zb, a * GD, y]; }));
      const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ng.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); ng.setIndex(idx);
      const nm = mat.filet(), net = new T.Mesh(ng, nm); net.renderOrder = 6; net.frustumCulled = false; g.add(net);
      return { g: g, geo: ng, rest: new Float32Array(pos), mat: nm, amp: 0, v: 0, hit: v3(), live: false };
    });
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
    const flags = [], mFanion = mat.tissu(C.rouge, .95, .68);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
      const g = new T.Group(); g.position.set(s[0] * W / 2, 0, s[1] * L / 2); g.name = 'fanion' + flags.length;
      const q = new Geo(); q.tube([[0, 0, 0, .06], [0, 2.1, 0, .06], [0, 2.14, 0, .02]], 16, { color: '#ffffff' }); q.tube([[0, 0, 0, .068], [0, .28, 0, .068]], 7, { color: C.encre }); g.add(outlined(q.build(), mLaque));
      const fg = new T.PlaneGeometry(.95, .68, 14, 4); fg.translate(.475, 1.74, 0);
      const f = new T.Mesh(fg, mFanion); f.castShadow = true; g.add(f); f.rotation.y = s[0] > 0 ? .5 : 2.6;
      scene.add(g); flags.push({ geo: fg, x: Float32Array.from(fg.attributes.position.array), ph: flags.length });
    });

    /* ---- tribunes (js/stade.js) et public (js/public.js) ---- */
    const publicStade = S.Public ? S.Public.creer(T, { aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }) : null;
    const stade = S.Stade ? S.Stade.creer(T, { Geo: Geo, cv: cv, FT: FT, seeded: seeded, W: W, L: L, MX: MX, MZ: MZ, scene: scene, publicStade: publicStade }) : null, stands = stade ? stade.stands : [];
    if (stade) pelouse.projecteurs(stade.projecteurs); // l'herbe mouillée renvoie les lampes du toit
    let excite = 0, exciteTo = 0, heureux = -1; // heureux : le camp qui fête (l'autre est déçu), -1 = tout le stade
    const joie = [0, 0], peine = [0, 0]; let lumPublic = 1; // sur le plateau, le public s'assombrit pour laisser la vedette au jeu
    function humeurs(dt) {
      excite += (exciteTo - excite) * (1 - Math.exp(-dt * 5));
      for (let p = 0; p < 2; p++) {
        const triste = heureux >= 0 && heureux !== p;
        joie[p] += ((triste ? 0 : excite) - joie[p]) * (1 - Math.exp(-dt * 12)); peine[p] += ((triste ? 1 : 0) - peine[p]) * (1 - Math.exp(-dt * (triste ? 3.5 : 1.6)));
      }
      lumPublic += ((view === 'board' ? .5 : 1) - lumPublic) * (1 - Math.exp(-dt * 4));
      if (stade) stade.maj(lumPublic);
      pelouse.maj(cam, view === 'board' ? 1 : 0);
      if (publicStade) publicStade.maj(clock, joie, peine, cam.projectionMatrix.elements[5] * CHh * dpr / 2, lumPublic);
    }

    /* ============ 5. BALLE, DÉS, ACCESSOIRES ============ */
    const ball = { pos: v3(0, BRB, 0), spin: v3(), r: BRB, rTo: BRB, follow: null, vis: true };
    ball.g = outlined(new T.SphereGeometry(1, 40, 28), mat.cuir(), OLball); ball.g.name = 'ballon'; scene.add(ball.g); // les noms servent aux gros plans de captures.mjs
    ball.blob = new T.Mesh(blobGeo, blobMat); ball.blob.renderOrder = 1; scene.add(ball.blob);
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
      const g = mat.geoDe(.17), mw = mat.resine('#f1f0ec', C.noir, C.rouge), mb = mat.resine('#0a56d6', '#f4f6fa');
      return [mw, mw, mb].map((m, i) => { const d = outlined(g, m, outlineMat(C.noir, 1.3)); d.visible = false; d.name = 'de' + i; scene.add(d); return { g: d, on: false, equipe: p => { d.body.material = p ? mb : mw; } }; });
    })();
    const DS = 1.15;
    function hideDice() { dice.forEach(d => { d.g.visible = false; }); }

    /* ---- accessoires tenus en main ---- */
    const props = {};
    (function () {
      const mc = mat.carton(), pl = (w, h, c) => { const a = mat.geoCarte(w, h, .012, .016, c), g = outlined(a, mc, outlineMat(C.noir, 1.2)); g.children[1].geometry = a.userData.encre; return g; };
      props.yellow = pl(.15, .21, '#ffd900'); props.red = pl(.15, .21, C.rouge); [props.yellow, props.red].forEach(m => { m.position.set(0, -.15, .02); });
      const fl = new T.Group(), q = new Geo(); q.tube([[0, .06, 0, .013], [0, -.5, 0, .013]], 6, { color: '#22252e' }); fl.add(outlined(q.build(), mLaque));
      const fg = new T.PlaneGeometry(.42, .34, 14, 4); fg.translate(.21, -.34, 0); props.flagGeo = fg; props.flagRest = Float32Array.from(fg.attributes.position.array);
      fl.add(new T.Mesh(fg, mat.tissu('#ffd21e', .42, .34, C.rouge))); fl.position.set(0, -.04, 0); props.flag = fl;
      // coupe : socle de marbre, pied à bourrelets, vasque à godrons, lèvre ourlée, deux anses en S
      const or = new T.Color('#ffffff'), ma = new T.Color('#0b0b10'), cu = new Geo(), sec = [[0, .001], [0, .080], [.004, .083], [.040, .080], [.046, .074], [.047, .066], [.052, .068], [.060, .066], [.070, .040], [.082, .024], [.100, .019], [.112, .021], [.118, .034], [.128, .036], [.136, .030], [.142, .020], [.156, .022], [.170, .046], [.188, .074], [.212, .096], [.240, .110], [.275, .117], [.285, .117], [.290, .123], [.296, .118], [.330, .119], [.362, .124], [.376, .130], [.386, .138], [.395, .140], [.401, .136], [.401, .128], [.380, .118], [.300, .105], [.240, .080], [.220, .001]];
      cu.loft(sec.map(s => [s[0], s[1], s[1]]), 36, { cols: sec.map((s, i) => i < 5 ? ma : or) });
      const anse = new T.CatmullRomCurve3([[.096, .228], [.136, .218], [.176, .240], [.194, .292], [.182, .342], [.150, .362], [.116, .340]].map(p => v3(p[0], p[1], 0))).getPoints(22);
      [-1, 1].forEach(s => cu.tube(anse.map((p, i) => [s * p.x, p.y, 0, .0085 + .0045 * Math.sin(Math.PI * i / 22)]), 10, { color: '#ffffff', axe: [0, 0, 1] }));
      props.cup = outlined(cu.build(), mat.metal('#ffb916', { cisele: true })); props.cup.visible = false; scene.add(props.cup);
      props.sifflet = outlined(mat.geoSifflet(Geo), mat.metal('#c9ced8')); props.sifflet.position.set(0, .066, .205); props.sifflet.rotation.y = Math.PI; props.sifflet.scale.setScalar(.72); // entre les lèvres
      Object.keys(props).forEach(k => { if (props[k].isGroup) { props[k].visible = false; props[k].name = k; } });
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

    /* ---- contact et projections : ce qui touche l'herbe l'assombrit ; ce qui la frappe ou y glisse soulève des brins, de la terre et de l'eau ---- */
    const NK = 56, kM = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x041206, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), NK);
    kM.geometry.setAttribute('aForce', new T.InstancedBufferAttribute(new Float32Array(NK), 1)); kM.frustumCulled = false; kM.visible = false; kM.renderOrder = 3; scene.add(kM);
    kM.material.onBeforeCompile = s => { // tache au bord rongé par les brins, pleine au centre
      s.vertexShader = 'attribute float aForce; varying float vFo; varying vec2 vTa, vSo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFo = aForce; vTa = position.xz; vSo = (modelMatrix * instanceMatrix * vec4(position, 1.)).xz;');
      s.fragmentShader = 'varying float vFo; varying vec2 vTa, vSo;\n' + s.fragmentShader.replace('#include <map_fragment>', `
        float br = sin(vSo.x * 61. + sin(vSo.y * 23.) * 1.7) * .5 + sin(vSo.x * 37. - vSo.y * 19.) * .5, ra = length(vTa) + br * .10;
        diffuseColor.a = vFo * (.62 * smoothstep(.62, .42, ra) + .30 * smoothstep(1., .25, ra)); if (diffuseColor.a < .01) discard;`);
    };
    const NM = 64, NG = 90, mottes = [], gouttes = [], lot = (n, geo, l, cols) => { const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }), n); m.frustumCulled = false; m.visible = false; scene.add(m); for (let i = 0; i < n; i++) { l.push({ p: v3(), v: v3(), r: 0, w: 0, l: 0, m: 1, k: 1 }); m.setColorAt(i, _col.set(cols[i % cols.length])); } return m; };
    const moM = lot(NM, new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.022, 0, 0, .020, .01, 0, .012, .15, .03, -.030, -.02, .02, .034, -.01, -.02, .004, .05, .02], 3)), mottes, ['#3f8f22', '#2c6a16', '#3a2a16', '#6fb52e', '#1d4510', '#4a3519']);
    const goM = lot(NG, new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.014, 0, 0, .014, 0, 0, 0, .16, 0, -.014, 0, 0, 0, -.03, 0, .014, 0, 0], 3)), gouttes, ['#dcefff', '#9cc8f5', '#ffe9c0', '#c4def8']);
    const seme = (l, n, at, d, ouvre, sp, vie) => { for (let i = 0, c = 0; i < l.length && c < n; i++) { const f = l[i]; if (f.l > 0) continue; f.p.copy(at); f.p.x += rnd(-.12, .12); f.p.z += rnd(-.12, .12); f.p.y = Math.max(.03, at.y); f.v.set(d.x + rnd(-ouvre, ouvre), d.y * rnd(.5, 1.25), d.z + rnd(-ouvre, ouvre)).multiplyScalar(sp * rnd(.45, 1)); f.r = rnd(0, 6); f.w = rnd(-16, 16); f.k = rnd(1, 2.1); f.l = f.m = vie * rnd(.7, 1.2); c++; } };
    function gerbe(at, d, n, sp) { if (RM || quality > 2) return; const q = quality > 1 ? .5 : 1; seme(mottes, Math.ceil(n * .8 * q), at, d, .45, sp, .75); seme(gouttes, Math.ceil(n * 1.4 * q), at, d, .7, sp * 1.15, .5); }
    const OS = [['anR', .17, .30, .19, .30, .10], ['anL', .17, .30, .19, .30, .10], ['knR', .20, .35, .24, .28, 0], ['knL', .20, .35, .24, .28, 0], ['chest', .34, .55, .46, .62, 0]]; // os, hauteur au repos, hauteur où l'ombre s'éteint, demi-largeur, demi-longueur, avance
    function contacts(dt) { // pieds, genoux, buste, balle : au cinéma seulement, le plateau reste net
      let n = 0; const on = view !== 'board' && dt < .2, F = kM.geometry.attributes.aForce, pose = (x, z, l, L0, yaw, f) => { if (n >= NK || f < .03) return; _m.compose(_a.set(x, .012, z), _q.setFromAxisAngle(_b.set(0, 1, 0), yaw), _c.set(l, 1, L0)); kM.setMatrixAt(n, _m); F.array[n++] = f; };
      if (on) {
        for (let i = 0; i < chars.length; i++) {
          const c = chars[i]; if (!c.vis) { c.tc = null; continue; } c.g.updateMatrixWorld(true); const t = c.tc || (c.tc = OS.map(() => ({ x: 0, z: 0, f: -1 }))), fx0 = Math.sin(c.yaw), fz0 = Math.cos(c.yaw);
          const vx = dt > 0 && c.px != null ? (c.x - c.px) / dt : 0, vz = dt > 0 && c.px != null ? (c.z - c.pz) / dt : 0, va = Math.hypot(vx, vz); c.px = c.x; c.pz = c.z;
          OS.forEach((o, j) => {
            const e = t[j], m = c.b[o[0]].matrixWorld.elements, x = m[12], y = m[13], z = m[14], f = clamp(1 - (y - o[1]) / o[2], 0, 1); pose(x + fx0 * o[5], z + fz0 * o[5], o[3], o[4], c.yaw, f * (j < 2 ? 1 : .8));
            if (dt > 0 && va > 2.2 && va < 30 && e.f >= 0) { // appui de course, ou partie du corps qui glisse
              _b.set(x, .04, z); if (j < 2 && f > .8 && e.f <= .8) gerbe(_b, _c.set(-vx / va * .35, .8, -vz / va * .35), 4, 1.8 + va * .25); else if (j > 1 && f > .7 && Math.random() < dt * va * 6) gerbe(_b, _c.set(vx / va * .5, .75, vz / va * .5), 4, 2.2 + va * .4);
            } e.f = f;
          });
        }
        if (ball.vis) { const h = ball.pos.y - ball.r; pose(ball.pos.x, ball.pos.z, ball.r * (.72 + h * .3), ball.r * (.72 + h * .3), 0, clamp(1 - h / 1.1, 0, 1)); }
      }
      kM.visible = n > 0; kM.count = n; if (n) { kM.instanceMatrix.needsUpdate = true; F.needsUpdate = true; }
    }
    function projections(dt) {
      [[mottes, moM, 11, 0], [gouttes, goM, 9.5, 1]].forEach(([l, m, g, eau]) => {
        let on = false; for (let i = 0; i < l.length; i++) {
          const f = l[i]; if (f.l <= 0) { _m.makeScale(0, 0, 0); m.setMatrixAt(i, _m); continue; } on = true; f.l -= dt; f.v.y -= g * dt; f.p.addScaledVector(f.v, dt);
          if (f.p.y < .02) { if (eau) f.l = 0; else { f.p.y = .02; f.v.multiplyScalar(.25); f.v.y = Math.abs(f.v.y); f.w *= .3; } } f.r += f.w * dt;
          const k = Math.min(1, f.l / f.m * 3) * f.k * smooth(clamp((f.p.distanceTo(cam.position) - 1.6) / 2.6, 0, 1)); if (eau) { const v = f.v.length(); _q.setFromUnitVectors(_a.set(0, 1, 0), _b.copy(f.v).multiplyScalar(1 / Math.max(.01, v))); _c.set(k, k * clamp(v * .28, .4, 1.8), k); } else { _q.setFromEuler(_e.set(f.r, f.r * .7, f.r * 1.3)); _c.setScalar(k); }
          _m.compose(f.p, _q, _c); m.setMatrixAt(i, _m);
        } if (on || m.visible) m.instanceMatrix.needsUpdate = true; m.visible = on;
      });
    }

    /* ---- effectifs ---- */
    const av = (genre, peau, coupe, teinte, regard, yeux, o) => Object.assign({ genre: genre, peau: peau, trait: '', coupe: coupe, teinte: teinte, regard: regard, yeux: yeux, acc: [], num: 10 }, o);
    const teams = [ // le premier de chaque équipe prend l'allure de l'avatar choisi, voir joueurs()
      [{ num: 10, av: av('m', 'doree', 'pics', 'noir', 'percant', 'brun', { trait: 'fin' }) }, { num: 8, av: av('m', 'doree', 'epis', 'blond', 'percant', 'bleu'), band: true }, { num: 17, av: av('m', 'caramel', 'boucles', 'brun', 'franc', 'vert') }],
      [{ num: 9, av: av('m', 'ebene', 'degrade', 'noir', 'percant', 'noir', { trait: 'carre', acc: ['bouc'] }) }, { num: 8, av: av('m', 'doree', 'boucles', 'brun', 'franc', 'brun') }, { num: 6, av: av('m', 'claire', 'courte', 'chatain', 'percant', 'gris'), band: true }]
    ].map((t, p) => t.map((o, i) => makeChar(Object.assign({ kit: p ? 'bleu' : 'blanc', team: p, seed: 101 + p * 37 + i * 13 }, o))));
    const keepers = [makeChar({ kit: 'vert', num: 1, team: 0, av: av('m', 'doree', 'epis', 'chatain', 'percant', 'brun'), seed: 71 }), makeChar({ kit: 'vert', num: 1, team: 1, av: av('m', 'caramel', 'pics', 'noir', 'percant', 'noir'), seed: 83 })];
    const ref = makeChar({ kit: 'arbitre', num: 0, team: -1, av: av('m', 'doree', 'rase', 'brun', 'franc', 'brun', { trait: 'carre' }), seed: 55 }), lines = makeChar({ kit: 'arbitre', num: 0, team: -1, av: av('m', 'peche', 'rase', 'chatain', 'franc', 'brun'), seed: 59 });
    // l'avatar choisi par chaque camp entre sur le terrain ; un coéquipier qui porte déjà son numéro en change
    function joueurs(l) {
      teams.forEach((t, p) => {
        t.sort((x, y) => x.rang - y.rang); // le match d'avant a pu changer l'ordre
        if (!l || !l[p] || !S.Avatar) return; const a = S.Avatar.propre(l[p]), cle = S.Avatar.cle(a); if (t[0].cle === cle) return; t[0].cle = cle; t[0].refaire({ av: a, num: a.num });
        t.slice(1).forEach((c, i) => { const base = teams0[p][i + 1], n = base === a.num ? 14 + i : base, v0 = avs0[p][i + 1], v = v0.coupe === a.coupe && v0.teinte === a.teinte ? Object.assign({}, v0, { coupe: a.coupe === 'courte' ? 'degrade' : 'courte', teinte: a.teinte === 'chatain' ? 'noir' : 'chatain' }) : v0; if (c.num !== n || c.o.av !== v) c.refaire({ num: n, av: v }); }); // ni le même numéro, ni la même tête
      });
    }
    teams.forEach(t => t.forEach((c, i) => { c.rang = i; })); // rang 0 : le joueur à l'avatar
    const teams0 = teams.map(t => t.map(c => c.num)), avs0 = teams.map(t => t.map(c => c.o.av));
    ref.vis = lines.vis = false;
    ref.b.haR.add(props.yellow); ref.b.haR.add(props.red); ref.b.head.add(props.sifflet); lines.b.haR.add(props.flag);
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
    function formation() {
      const b = cellPos(bcell), a = teams[poss], d = teams[1 - poss], dir = poss === 0 ? -1 : 1, sx = b.x > 1 ? -1 : 1, X = W / 2 - 1.1, Z = L / 2 - .9;
      const set = (c, x, z) => { c.home.x = clamp(x, -X, X); c.home.z = clamp(z, -Z, Z); };
      set(a[0], b.x - 2.1 * sx, b.z - dir * .55); // à côté de la balle, jamais devant
      set(a[1], sx * W * .27, b.z + dir * D * .95); set(a[2], (b.x || -sx * 3) * .9 - sx * 2.2, b.z - dir * D * 1.35);
      set(d[0], b.x * .72 + sx * 1.7, b.z + dir * 2.9); set(d[1], sx * W * .36, b.z + dir * D * 1.75); set(d[2], -sx * W * .16, b.z + dir * D * 1.7);
      keepers.forEach((k, p) => { k.home.x = ballInZone(p) ? 3.1 : clamp(b.x * .18, -2.6, 2.6); k.home.z = (p === 0 ? 1 : -1) * (L / 2 - .75); });
      if (ballInZone(1 - poss)) { // devant le but : un attaquant et un défenseur près de la balle, les autres autour de la surface
        set(a[0], 2.7, b.z - dir * 1.5); set(a[1], 7.9, b.z + dir * .3); set(a[2], -7.6, b.z - dir * 3.4);
        set(d[0], -3.4, b.z + dir * .4); set(d[1], -8.2, b.z + dir * .9); set(d[2], 4.6, b.z - dir * 5);
      }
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
      if (arbitre) arbitre.cacher(); view = 'board'; hideDice(); hideProps(); trail.on = false; ref.vis = lines.vis = false; pelouse.voir(false); exciteTo = .12; heureux = -1;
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
    // cadre qui bat autour de la SHUKIK-ZONE tant que la balle y est
    let tendu = -1; const cadre = new T.Group(), cBlanc = tEdge.clone(), cEncre = tInk.clone(); cadre.visible = false; scene.add(cadre);
    [[cEncre, .62, .013], [cBlanc, .40, .016]].forEach((o, i) => {
      const q = new Geo(), X = ZW / 2, Z = D / 2, e = o[1], y = o[2], uv = [[0, 0], [1, 0], [1, 1], [0, 1]], r = (x0, z0, x1, z1) => q.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], '#ffffff', uv), k = i ? .11 : 0;
      r(-X - e + k, -Z - e + k, X + e - k, -Z); r(-X - e + k, Z, X + e - k, Z + e - k); r(-X - e + k, -Z, -X, Z); r(X, -Z, X + e - k, Z);
      const f = new T.Mesh(q.build(), o[0]); f.renderOrder = 3 + i; cadre.add(f);
    });
    function tension(p) { tendu = p == null ? -1 : p; if (tendu >= 0) { const k = cellPos(S.geo.zoneOf(1 - tendu)); cadre.position.set(k.x, 0, k.z); } }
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
      if (arbitre) arbitre.cacher(); view = 'cine'; glide = null; charK = charKTo = CH; ball.r = ball.rTo = BR; ball.follow = null; hold = null; hideDice(); hideProps(); pelouse.voir(quality < 3); pelouse.densite(quality > 1 ? .5 : 1); focus.set(x, 0, z); focusR = r || 13;
      ref.vis = lines.vis = false; players.forEach(c => { c.joy(false); c.auto = false; c.vis = false; c.loop = null; c.air = false; c.y = 0; c.k = 1; });
    }
    const focus = v3(); let focusR = 13;
    function hideProps() { props.yellow.visible = props.red.visible = props.flag.visible = props.cup.visible = props.sifflet.visible = false; }
    function actor(c, fn) { c.vis = true; c.auto = false; c.loop = fn || null; c.lt = Math.random() * 3; return c; }
    const loopRun = (sx, sz, o) => (c, dt) => { c.ph += dt * 14; c.x += sx * dt; c.z += sz * dt; setPose(c, runPose(c.ph, o)); };
    const loopOf = f => (c, dt) => { c.lt += dt; easePose(c, f(c.lt), 1 - Math.exp(-dt * 14)); };
    function hands(c, out) { c.g.updateMatrixWorld(true); c.b.haR.getWorldPosition(out); c.b.haL.getWorldPosition(_b); return out.add(_b).multiplyScalar(.5); }

    const SPOT = { shot: 10.5, penalty: 8.5, shootout: 8.5, freekick: 13 };
    // met en place tireur, gardien, figurants. renvoie le décor du tir. C'est toujours le joueur à l'avatar qui tire
    function stageShot(p, kind) {
      const F = fr(p), a = teams[p].slice().sort((x, y) => x.rang - y.rang), d = teams[1 - p], gk = keepers[1 - p], bz = SPOT[kind], c = F.v(0, 0, bz - 3); cine(c.x, c.z, 15);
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
      burst(b, F.dir(0, .5, .5), 26, ['#ffffff', C.noir, '#2c7416', '#58b532'], 9); gerbe(b, F.dir(0, .8, -.5), 26, 5.5);
      if (s.kind === 'freekick') s.d.forEach(c => { c.loop = null; cx.T(.45, (e, k) => { setPose(c, mix(POSE.wall, POSE.wallUp, Math.sin(k * Math.PI))); }); });
      cx.T(.45 * DUR, (e, k) => { setPose(st, clip([[0, POSE.strike], [.3, POSE.follow], [.55, POSE.follow], [1, POSE.settle]], k)); st.y = Math.sin(Math.min(1, k * 1.4) * Math.PI) * .16; });
    }
    function camBehind(s, dur) { // derrière le tireur, assez loin pour le voir en entier (cadrage de la carte Tir)
      const b = s.bz; s.F.cam(t => ({ p: [-1.75 + t * .10, .72, b + 7.1 - Math.min(t, 1) * 1.5], t: [.35, 1.75, b - 6], hf: 42, vf: 44, roll: -5 }), dur);
    }
    /* L'action du but. Trois façons d'amener la balle, six gestes : au hasard, jamais l'un des deux derniers.
       centre de l'ailier -> 0 retournée, 1 tête plongeante, 2 reprise de volée, 3 coup du scorpion
       balle au pied      -> 4 il saute le tacle et frappe        une-deux -> 5 reprise en pivot
       Rythme : tout va vite, sauf les derniers centièmes avant l'impact. */
    const auSort = n => { const vus = []; return () => { const l = Array.from({ length: n }, (x, i) => i).filter(i => vus.indexOf(i) < 0), v = l[Math.floor(Math.random() * l.length)]; vus.push(v); if (vus.length > 2) vus.shift(); return v; }; };
    const tireGeste = auSort(6), tireFin = auSort(6), tireFete = auSort(6);
    const suivre = (st, q0) => { setPose(st, clip([[0, POSE.strike], [.3, POSE.follow], [.55, POSE.follow], [1, POSE.settle]], q0)); st.y = Math.sin(Math.min(1, q0 * 1.4) * Math.PI) * .16; };
    function impact(s, but) { // la frappe claque
      const F = s.F; s.impact = but.clone(); ball.pos.copy(but);
      cue('frappe'); flash(.6, .12); pow(but.clone(), .22, .17); radial(() => but, .4, { ink: true, inner: .24, n: 95 }); bump(.45); burst(but.clone(), F.dir(0, .4, .4), 26, ['#ffffff', C.noir, '#ffdc55', '#fff'], 9); if (but.y < .8) gerbe(_c.set(but.x, .05, but.z).clone(), F.dir(0, .8, -.5), 26, 5.5);
    }
    // la balle laisse des étincelles derrière elle
    const comete = (cx, d, n) => cx.T(d, () => burst(ball.pos.clone(), v3(0, .2, 0), n || 1, ['#ffffff', '#ffc24a', '#ff7a1e'], 2.4));
    const poseA = (s, x, z, yaw, y, pose, os, dx) => { const st = s.st; s.F.put(st, x, z, yaw); st.air = true; st.y = y; setPose(st, pose); applyChar(st); st.g.updateMatrixWorld(true); const b = new T.Vector3(); st.b[os].getWorldPosition(b); b.add(dx); st.y = 0; st.air = false; st.loop = null; return b; }; // là où sera vraiment le pied (ou le front)

    async function action(cx, s) {
      const g = api3._geste != null ? api3._geste : tireGeste(); s.geste = g;
      await (g === 4 ? balleAuPied : g === 5 ? uneDeux : centre)(cx, s, g);
      await cx.wait((g === 0 || g === 3 ? .09 : .05) * DUR); // l'impact respire
    }

    async function centre(cx, s, geste) {
      const F = s.F, st = s.st, bz = s.bz, sd = s.side, ail = s.a[1], ax = -sd * 6.6, az = bz - 2.2, ret = geste === 0, tete = geste === 1, vol1 = geste === 2, scor = geste === 3, plat = tete || scor;
      const x1 = ret || scor ? .1 : tete ? 0 : .20, z1 = ret ? bz - .5 : bz + .5, y1 = ret ? .75 : scor ? .30 : -.05;
      const but = vol1 ? F.v(0, BR, bz) : ret ? poseA(s, x1, z1, 0, y1, POSE.retFrappe, 'anR', F.dir(0, .34, -.12)) : tete ? poseA(s, x1, z1, Math.PI, y1, POSE.teteFrappe, 'head', F.dir(0, .16, -.52)) : poseA(s, x1, z1, Math.PI, y1, POSE.scorFrappe, 'anR', F.dir(0, .36, -.05));
      st.loop = null;
      // les défenseurs reviennent à l'arrière-plan, jamais devant l'objectif
      F.put(s.d[0], -sd * 3.4, bz - 3.4, Math.PI - sd * .5); F.put(s.d[1], -sd * 5.4, bz - 5.6, Math.PI - sd * .5);
      // 1. le centre, vu derrière l'ailier
      ail.loop = null; F.put(ail, ax - sd * .1, az + .75, 0); const cible = Math.atan2(-ax, bz - az); ail.yaw = cible + (F.s > 0 ? 0 : Math.PI);
      const p0 = F.v(ax + sd * .75, BR, az + .2), vol = q => { const v = p0.clone().lerp(but, q); v.y += Math.sin(q * Math.PI) * (vol1 ? .5 : 1.7); return v; };
      ball.pos.copy(p0); const dz0 = ret ? 2.2 : 3.4; F.put(st, x1 + (ret ? 0 : .3), z1 + dz0, Math.PI); setPose(st, runPose(0));
      F.cam(t => ({ p: [ax - sd * (4.4 - t * .8), 1.15, az + 1.7], t: [ax * .32, 1.45, bz - 1.1], hf: 46, vf: 44, roll: sd * 4 }), .12);
      await cx.T(.11 * DUR, (e, k) => setPose(ail, mix(POSE.wind, POSE.strike, inC(k))));
      cue('passe'); pow(p0.clone(), .16, .12); burst(p0.clone(), F.dir(sd * .5, .7, 0), 8, ['#fff', '#58b532'], 6); trail.on = true; trail.w = .6; ball.spin.set(-14, 6, 0);
      cx.T(.5 * DUR, (e, k) => setPose(ail, clip([[0, POSE.strike], [.35, POSE.follow], [1, POSE.settle]], k)));
      const vole = .62, zA = ret ? .15 : plat ? 1.5 : .9;
      await cx.T(.27 * DUR, (e, k) => { ball.pos.copy(vol(k * vole)); F.put(st, lerp(x1 + (ret ? 0 : .3), x1, k), lerp(z1 + dz0, z1 + zA, k), Math.PI); setPose(st, runPose(-2.8 + k * 7, { sp: 14 })); }, lin);
      // 2. le geste, vu de côté et d'en bas ; le temps se ralentit juste avant l'impact
      const cy = ret ? 2.15 : scor ? 1.55 : tete ? 1.35 : 1.25;
      F.cam(t => ({ p: [sd * (5.4 - t * .9), ret ? .85 : .6, bz + 1.9 - t * .7], t: [0, cy, bz + (ret ? -.35 : tete ? .15 : .3)], hf: ret || scor ? 40 : 38, vf: 42, roll: sd * 7 }), 0);
      if (vol1) await cx.T(.34 * DUR, (e, k) => { ball.pos.copy(vol(vole + (1 - vole) * k)); F.put(st, x1, lerp(z1 + .9, bz + .86, outC(k)), Math.PI); setPose(st, k < .55 ? mix(runPose(4.2), POSE.wind, smooth(k / .55)) : mix(POSE.wind, POSE.strike, inC((k - .55) / .45))); });
      else {
        const lent = radial(() => _c.set(st.x, cy, st.z), .6, { a: .4, n: 50, inner: .5 });
        await cx.T((ret || scor ? .50 : .42) * DUR, (e, k) => {
          const q = k < .5 ? k / .5 * .72 : .72 + (k - .5) / .5 * .28, a = smooth(clamp(q / .24, 0, 1)), j = clamp((q - .2) / .8, 0, 1); // seconde moitié : ralenti
          ball.pos.copy(vol(vole + (1 - vole) * q)); st.air = q > .2;
          F.put(st, x1, lerp(z1 + zA, z1, plat ? outC(q) : smooth(q)), ret ? lerp(Math.PI, 0, a) : Math.PI);
          st.y = lerp(0, y1, Math.sin(j * Math.PI / 2)) + (plat ? Math.sin(j * Math.PI) * .22 : 0);
          setPose(st, ret ? clip([[0, POSE.idle], [.2, POSE.crouch], [.58, POSE.retArme], [.8, mix(POSE.retArme, POSE.retFrappe, .45)], [1, POSE.retFrappe]], q) : tete ? clip([[0, POSE.idle], [.2, POSE.crouch], [.6, POSE.teteArme], [1, POSE.teteFrappe]], q) : clip([[0, POSE.idle], [.2, POSE.crouch], [.62, POSE.scorArme], [1, POSE.scorFrappe]], q));
        }, lin);
        lent.off = true;
      }
      impact(s, but);
      // 3. la chute, pendant que la balle file
      if (vol1) cx.T(.45 * DUR, (e, k) => suivre(st, k));
      else { const de = ret ? POSE.retFrappe : tete ? POSE.teteFrappe : POSE.scorFrappe, a = ret ? POSE.retChute : tete ? POSE.teteFrappe : POSE.avion; cx.T(.40 * DUR, (e, k) => { st.y = lerp(y1, ret ? -.98 : -1.02, k * k); setPose(st, mix(de, a, smooth(k))); if (tete) st.pose[1] = lerp(70, 86, k); }); }
    }

    // il file au but balle au pied, pique la balle par-dessus le tacle, retombe et frappe
    async function balleAuPied(cx, s) {
      const F = s.F, st = s.st, bz = s.bz, sd = s.side, d = s.d[0], d2 = s.d[1], but = F.v(0, BR, bz), zD = bz + 5.6, zF = bz + 1.35, zT = lerp(zD, zF, .55);
      st.loop = d.loop = null; s.a[1].vis = false; F.put(d2, -sd * 4.6, zD + 2.4, Math.PI); d2.loop = loopRun(0, F.s * -5.5); let saute = false; ball.spin.set(-16, 0, 0);
      const avance = { z: zD }; F.cam(t => ({ p: [-sd * (1.9 + t * .9), .5, avance.z - 4.3], t: [sd * .15, 1.15, avance.z], hf: 42, vf: 44, roll: sd * 6 }), .12);
      streak(.5, Math.PI / 2, { n: 16, a: .5 }); trail.on = true; trail.w = .5;
      await cx.T(.56 * DUR, (e, k) => {
        const h = clamp((k - .36) / .44, 0, 1), z = avance.z = lerp(zD, zF, k), x = sd * .45 * Math.sin(k * Math.PI), y = Math.sin(h * Math.PI);
        F.put(st, x + .1, z, Math.PI + sd * .25 * Math.cos(k * Math.PI)); st.air = h > 0 && h < 1; st.y = y * .72; const course = runPose(k * 13, { sp: 18 }); setPose(st, h > 0 && h < 1 ? mix(course, POSE.saut, Math.min(1, y * 1.6)) : course);
        ball.pos.copy(F.v(lerp(x, 0, k * k), BR + Math.sin(clamp((k - .30) / .56, 0, 1) * Math.PI) * 1.05, lerp(z - .62 - .25 * Math.abs(Math.sin(k * 9)), bz, k * k * k)));
        const t = clamp((k - .18) / .62, 0, 1); F.put(d, lerp(sd * 4.2, -sd * 1.9, outC(t)), zT - .15, -sd * Math.PI / 2); setPose(d, t < .2 ? mix(runPose(4), POSE.tackle, t / .2) : POSE.tackle); // le tacle passe dessous
        if (!saute && k > .34) { saute = true; cue('passe'); pow(ball.pos.clone(), .16, .10); bump(.12); burst(_c.set(d.x, .1, d.z).clone(), F.dir(sd, .5, 0), 10, ['#58b532', '#2c7416', '#fff'], 5); }
      }, lin);
      st.air = false; st.y = 0;
      F.cam(t => ({ p: [sd * (4.9 - t * 1.0), .55, bz + 1.7 - t * .5], t: [0, 1.2, bz + .25], hf: 38, vf: 42, roll: sd * 8 }), 0);
      ball.pos.copy(but); await cx.T(.27 * DUR, (e, k) => { F.put(st, .2, lerp(zF, bz + .86, outC(k)), Math.PI); setPose(st, k < .5 ? mix(runPose(4.2), POSE.wind, smooth(k / .5)) : mix(POSE.wind, POSE.strike, inC((k - .5) / .5))); });
      impact(s, but); cx.T(.45 * DUR, (e, k) => suivre(st, k));
    }

    // passe au coéquipier, remise en l'air, demi-tour sur un pied et reprise à l'horizontale
    async function uneDeux(cx, s) {
      const F = s.F, st = s.st, bz = s.bz, sd = s.side, m = s.a[1], mx = -sd * 3.1, mz = bz - 1.9, y1 = .46, TOUR = Math.PI * 1.75;
      const but = poseA(s, .1, bz + .55, Math.PI, y1, POSE.pivFrappe, 'anR', F.dir(0, .05, -.30));
      m.loop = null; F.put(m, mx, mz, Math.atan2(-mx, bz + 1.6 - mz)); setPose(m, POSE.ready); F.put(s.d[0], sd * 4.6, bz - 3.0, Math.PI + sd * .6); F.put(s.d[1], -sd * 5.6, bz - 5.2, Math.PI - sd * .5);
      const p0 = F.v(.1, BR, bz + 1.5), pm = F.v(mx + sd * .45, BR, mz + .5); ball.pos.copy(p0); F.put(st, .3, bz + 2.3, Math.PI - sd * .7);
      F.cam(t => ({ p: [sd * (3.6 + t * .5), .75, bz + 5.0 - t * .8], t: [-sd * .9, 1.15, bz - .4], hf: 46, vf: 44, roll: -sd * 5 }), .12);
      await cx.T(.13 * DUR, (e, k) => setPose(st, mix(POSE.wind, POSE.strike, inC(k))));
      cue('passe'); trail.on = true; trail.w = .6; ball.spin.set(-18, 0, 0); pow(p0.clone(), .14, .10);
      await cx.T(.17 * DUR, (e, k) => { ball.pos.lerpVectors(p0, pm, k); F.put(st, lerp(.3, .1, k), lerp(bz + 2.3, bz + 1.25, k), Math.PI - sd * .7 * (1 - k)); setPose(st, mix(POSE.follow, runPose(3), k)); setPose(m, mix(POSE.ready, POSE.wind, k)); }, lin);
      cue('passe'); pow(pm.clone(), .14, .11); cx.T(.45 * DUR, (e, k) => setPose(m, clip([[0, POSE.strike], [.4, POSE.follow], [1, POSE.settle]], k)));
      const remise = q => { const v = pm.clone().lerp(but, q); v.y += Math.sin(q * Math.PI) * 1.15; return v; };
      await cx.T(.15 * DUR, (e, k) => { ball.pos.copy(remise(k * .42)); setPose(st, mix(runPose(3), POSE.crouch, k)); }, lin);
      F.cam(t => ({ p: [sd * (4.6 - t * .8), .6, bz + 2.6 - t * .8], t: [0, 1.4, bz + .2], hf: 40, vf: 42, roll: sd * 9 }), 0);
      const lent = radial(() => _c.set(st.x, 1.4, st.z), .5, { a: .4, n: 50, inner: .5 });
      await cx.T(.46 * DUR, (e, k) => {
        const q = k < .55 ? k / .55 * .74 : .74 + (k - .55) / .45 * .26; ball.pos.copy(remise(.42 + .58 * q)); st.air = q > .12;
        F.put(st, .1, lerp(bz + 1.25, bz + .55, smooth(q)), Math.PI + TOUR * (1 - outQ(q)) * 1); st.y = y1 * Math.sin(Math.min(1, q * 1.05) * Math.PI / 2) + Math.sin(q * Math.PI) * .16;
        setPose(st, clip([[0, POSE.crouch], [.5, POSE.pivArme], [.8, POSE.pivArme], [1, POSE.pivFrappe]], q));
      }, lin);
      lent.off = true; impact(s, but);
      cx.T(.42 * DUR, (e, k) => { F.put(st, .1, bz + .55, Math.PI + 1.3 * outC(k)); st.y = lerp(y1, 0, k * k); setPose(st, mix(POSE.pivFrappe, POSE.settle, smooth(k))); if (k >= 1) st.air = false; });
    }
    const shotSide = () => (Math.random() < .5 ? -1 : 1);

    async function doShot(cx, ev) {
      const s = stageShot(ev.player, 'shot'); s.side = shotSide(); shot = s; exciteTo = .55;
      await action(cx, s);
      // la balle part puis se suspend au ralenti
      const F = s.F, bz = s.bz, sd = s.side; trail.on = true; trail.w = 1.2; ball.spin.set(-9, 5, 0).multiplyScalar(1);
      const i0 = [F.lx(s.impact), s.impact.y, F.lz(s.impact)], bas = i0[1] < .6, path = q => F.v(lerp(i0[0], sd * .9, q), bas ? BR + 1.75 * Math.sin(q * 1.35) : lerp(i0[1], 1.95, q) + .25 * Math.sin(q * Math.PI), lerp(i0[2], 2.2, q)); s.path = path;
      await cx.T(.12 * DUR, (e, k) => { ball.pos.copy(path(.36 * e)); }, outC);
      cue('suspense');
      s.q = .36; ball.spin.set(-5, 2, 0);
      F.cam(t => { const z = F.lz(ball.pos), x = F.lx(ball.pos); return { p: [x - sd * (1.5 - t * .05), ball.pos.y - .55, z + 2.7 - Math.min(t, 4) * .10], t: [x + sd * .55, ball.pos.y + .20, z - 5], hf: 44, vf: 42, roll: -sd * 6 }; }, .16);
      s.fx = radial(() => ball.pos, 60, { a: .62, n: 60, inner: .40 });
      hold = dt => { s.q += dt * .018 + (.56 - s.q) * dt * .55; ball.pos.copy(path(Math.min(.66, s.q))); };
      s.gk.loop = (c, dt) => { c.lt += dt; c.x += F.s * sd * dt * .10; easePose(c, mix(POSE.ready, POSE.crouch, .35), 1 - Math.exp(-dt * 6)); };
      players.forEach(c => { if (c !== s.st && c !== s.gk && c.vis) c.loop = (c, dt) => { c.ph += dt * 1.6; setPose(c, runPose(c.ph)); }; });
      await cx.wait(.26 * DUR);
    }
    function endSuspense(s) { if (s.fx) s.fx.off = true; hold = null; }

    async function ensureShot(cx, p, kind) { // tir déjà suspendu, ou séquence complète (penalty, coup franc, tirs au but)
      if (shot && shot.p === p && shot.path) { endSuspense(shot); return shot; }
      let s = shot && shot.p === p && shot.ready ? shot : null;
      if (!s) { s = stageShot(p, SPOT[kind] ? kind : 'shot'); }
      hideDice(); s.side = shotSide(); shot = s; exciteTo = .5; camBehind(s, .22); s.st.loop = null;
      await kick(cx, s, .42); trail.on = true; trail.w = 1.1; ball.spin.set(-24, 8, 0); return s;
    }
    const arcTo = (s, a, b, h) => q => { const r = a.clone().lerp(b, q); r.y += Math.sin(q * Math.PI) * h; return r; };

    /* Le but. Six façons d'entrer : 0 lucarne, 1 au ras du sol, 2 gardien soufflé, 3 poteau rentrant, 4 sous la barre, 5 balle piquée
       par-dessus le gardien. Puis six célébrations. Le ralenti ne dure que le temps de voir la balle passer la ligne. */
    let buts = 0; // le premier but de la partie a toujours droit au saut
    async function doGoal(cx, ev) {
      const p = ev.player, s = await ensureShot(cx, p, ev.how), F = s.F, gk = s.gk, sd = s.side, v = api3._fin != null ? api3._fin : api3._variant != null ? api3._variant % 6 : tireFin(), a = ball.pos.clone(), pose = s.kind !== 'shot';
      const X = GW / 2, fin = [[sd * (X - .55), GH - .5, -1.25], [sd * (X - .45), .34, -1.9], [sd * .35, 1.75, -1.85], [-sd * .9, 1.0, -1.9], [sd * 1.0, 1.55, -1.75], [-sd * .5, .95, -1.6]][v], b = F.v(fin[0], fin[1], fin[2]);
      const touche = v === 3 ? F.v(sd * (X - .30), 1.25, .22) : v === 4 ? F.v(sd * 1.5, GH - .36, .10) : null; // où la balle tape le poteau ou la barre
      const mur = s.kind === 'freekick' ? 1.6 : [.55, .05, .12, .35, .30, 0][v], path = v === 5 ? q => { const r = a.clone().lerp(b, q); r.y += Math.sin(q * Math.PI) * 2.7; return r; } : arcTo(s, a, touche || b, mur);
      ball.spin.set(v === 5 ? 9 : -30, v === 5 ? 0 : 12 * sd, 0); trail.on = false; trail.pts.length = 0; radial(() => ball.pos, .22, { ink: true, inner: .30, n: 60, a: .7 }); gk.loop = null; const gx0 = F.lx({ x: gk.x }), gz0 = F.lz({ z: gk.z });
      const keeper = k => {
        if (v === 2) { gk.air = k > .55; setPose(gk, clip([[0, POSE.ready], [.45, POSE.arc], [1, POSE.blown]], k)); gk.pose[1] = -clamp((k - .5) * 2, 0, 1) * 42; F.put(gk, lerp(gx0, .2, k), .5 - outC(clamp((k - .5) * 2, 0, 1)) * 1.7, 0); gk.y = Math.sin(clamp((k - .5) * 2, 0, 1) * Math.PI) * .7; return; }
        if (v === 5) { const j = clamp((k - .28) / .5, 0, 1); gk.air = k > .30; setPose(gk, clip([[0, POSE.ready], [.28, POSE.crouch], [.6, POSE.arc], [1, POSE.arc]], k)); gk.pose[1] = -20 * smooth(j) - 46 * inC(clamp((k - .55) / .45, 0, 1)); F.put(gk, lerp(gx0, 0, outC(k)), lerp(gz0, 2.5, outC(Math.min(1, k * 2.4))) - j * .7, 0); gk.y = Math.sin(j * Math.PI * .8) * .75 - 1.0 * inC(clamp((k - .6) / .4, 0, 1)); return; } // sorti trop tôt, il la regarde passer
        const e = outC(k), sol = v === 1, r = clip([[0, POSE.ready], [.18, POSE.crouch], [.5, POSE.dive], [1, POSE.dive]], k); gk.air = k > .12; setPose(gk, r); gk.pose[3] = -sd * smooth(clamp(k * 2, 0, 1)) * (sol ? 86 : 64); F.put(gk, gx0 + sd * 1.75 * e, .45, 0); gk.y = sol ? -.95 * smooth(k) : Math.sin(k * Math.PI * .75) * .75 - .1;
      };
      const vite = (v === 5 ? .92 : pose ? .56 : touche ? .52 : .62) * DUR, cut = v === 5 ? .16 : pose ? .30 : .24, moitie = v === 5 ? .22 : .52;
      if (s.path) F.cam(t => ({ p: [F.lx(ball.pos) * .55 - sd * .5, ball.pos.y * .6 + .5, F.lz(ball.pos) + 3.2], t: [fin[0] * .6, 1.5, -2], hf: 52, vf: 46, roll: sd * 5 }), .08);
      cx.T(vite * (touche ? 1.9 : v === 5 ? 1.15 : 1.35), (e, k) => keeper(k));
      const vise = touche ? [F.lx(touche), touche.y, 0] : fin, h = { x: vise[0] };
      cx.wait(vite * cut).then(() => {
        trail.on = true; trail.w = 1.1; comete(cx, vite * (1 - cut));
        if (v === 5) { s.d.concat(s.a).forEach(c => { c.vis = false; }); // personne devant l'objectif
           F.cam(t => ({ p: [sd * (6.6 - t * .8), .75, 5.6 - t * .6], t: [0, 1.95, 1.0 - Math.min(1, t) * .5], hf: 46, vf: 44, roll: sd * 6 }), 0); } // de côté : on voit la balle passer au-dessus du gardien
        else F.cam(t => { h.x += (F.lx(ball.pos) - h.x) * .05; return { p: [vise[0] * .40 - sd * .5, v === 1 ? .5 : .8, -5.5 - Math.min(t, .8) * .35], t: [h.x * .9, v === 1 ? 1.35 : 1.95, 1.2], hf: v === 2 ? 40 : 46, vf: 40, roll: -sd * 7 }; }, 0); // derrière le filet
      });
      await cx.T(vite, (e, k) => { ball.pos.copy(path(k < cut ? k / cut * moitie : moitie + (k - cut) / (1 - cut) * (1 - moitie))); }, lin);
      if (touche) { // tout le stade retient son souffle, puis elle rentre
        cue('poteau'); bump(.6); flash(.5, .10); pow(touche.clone(), .24, .15, '#ffe9a8'); radial(() => touche, .30, { ink: true, inner: .22, n: 80 }); burst(touche.clone(), F.dir(-sd * .4, .3, -.4), 14, ['#fff', '#ffdc55', C.noir], 7); await cx.wait(.10 * DUR);
        if (v === 4) { const sol = F.v(sd * 1.35, BR, -.55); await cx.T(.13 * DUR, (e, k) => { ball.pos.lerpVectors(touche, sol, k); }, lin); bump(.25); burst(sol.clone(), F.dir(0, 1, 0), 10, ['#fff', '#58b532'], 5); await cx.T(.14 * DUR, (e, k) => { ball.pos.lerpVectors(sol, b, k); ball.pos.y += Math.sin(k * Math.PI) * .25; }, lin); }
        else await cx.T(.20 * DUR, (e, k) => { ball.pos.lerpVectors(touche, b, k); ball.pos.y += Math.sin(k * Math.PI) * .2; }, lin);
      }
      hitNet(p, fin[0], fin[1], v === 2 ? 1.35 : v === 5 ? .6 : 1); cue('but'); flash(.8, .16); bump(.5); pow(ball.pos.clone(), .22, .16); radial(() => b, .5, { inner: .30, n: 90 }); exciteTo = 1; excite = 1; heureux = p;
      confetti(F.v(-6, 1, -5), 45, 2, 15); confetti(F.v(6, 1, -5), 45, 2, 15);
      const b2 = F.v(fin[0], v === 1 ? .34 : fin[1] * .86, Math.max(-2.3, fin[2] - 1.0));
      cx.T(.18 * DUR, e => { ball.pos.lerpVectors(b, b2, e); }, outC).then(() => { ball.spin.set(-6, 0, 0); const y0 = ball.pos.y, z2 = F.v(fin[0] * .97, BR, -1.6), f0 = ball.pos.clone(); cx.T(.5 * DUR, (e, k) => { ball.pos.lerpVectors(f0, z2, e); const c = k / .62; ball.pos.y = c < 1 ? lerp(y0, BR, c * c) : BR + Math.sin((c - 1) / .613 * Math.PI) * .16 * Math.min(1, y0); }, lin); });
      await cx.wait(.50 * DUR); trail.on = false;
      // célébration
      const c = api3._fete != null ? api3._fete : ev.how !== 'shootout' && buts++ === 0 ? 3 : tireFete(); celeb = { p: p, v: c }; await celebrate(cx, s, c);
    }
    async function celebrate(cx, s, v) {
      const F = s.F, st = s.st, mates = s.a.filter(c => c !== st), sd = s.side, ang = sd * .55; st.loop = null; st.vis = true; st.y = 0; st.air = false; s.d.forEach(c => { c.vis = true; c.loop = loopOf(() => POSE.sadHands); });
      st.joy(true); mates.forEach(m => m.joy(true)); let x = sd * 1.2, z = 11; const vx = Math.sin(ang), vz = Math.cos(ang), yaw = ang;
      F.put(st, x, z, yaw); mates.forEach((m, i) => { actor(m, loopRun(F.s * vx * 5.4, F.s * vz * 5.4, { aR: [150, 30, 20], aL: [150, 30, 20], sp: 6 })); F.put(m, x + (i ? 2.1 : -2.1) * vz - vx * (3.2 + i), z - (i ? 2.1 : -2.1) * vx - vz * (3.2 + i), yaw); });
      s.d.forEach((c, i) => F.put(c, [-6, 5.4, -2.6][i], [6.4, 5.2, 3][i], [.4, -.3, 0][i])); F.put(s.gk, 0, .7, 0); s.gk.y = 0; s.gk.air = false; s.gk.loop = loopOf(() => POSE.sad); setPose(s.gk, POSE.sad);
      const q = F.v(x, 0, z); focus.copy(q);
      confetti(F.v(x, 5, z + 1), 80, 4.5, 6); exciteTo = 1;
      const a0 = -sd * .62, a1 = v === 3 ? 0 : sd * .38, dur = (v === 3 ? 1.5 : v === 4 ? 1.35 : 1.2) * DUR, low = v === 1 || v === 5 ? .55 : v === 3 ? .42 : .62, rad = v === 1 ? 3.5 : v === 3 || v === 4 ? 5 : 3.9;
      F.cam(t => { const k = outC(Math.min(1, t / 1.5)), a = yaw + lerp(a0, a1, k), X = F.lx({ x: st.x }), Z = F.lz({ z: st.z }), y = v === 1 ? 1.05 : v === 5 ? .8 : v === 3 || v === 4 ? 1.3 + st.y * .5 : 1.62 + st.y * .7; return { p: [X + Math.sin(a) * (rad - k * .5), low + k * .25, Z + Math.cos(a) * (rad - k * .5)], t: [X - vx * .3, y, Z - vz * .3], hf: 40, vf: 42, roll: sd * 5 * (1 - k) }; }, 0);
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
            if (!pose) { pose = true; cue('siu'); bump(.42); flash(.45, .12); radial(() => _c.set(st.x, 1.5, st.z), .9, { inner: .44, a: .8, n: 80 }); burst(_c.set(st.x, .1, st.z).clone(), F.dir(0, 1, 0), 22, ['#58b532', '#2c7416', '#fff'], 5); gerbe(_c.set(st.x, .05, st.z).clone(), _b.set(0, .9, 0).clone(), 24, 4); confetti(F.v(x + vx * d, 5, z + vz * d), 50, 4, 6); }
          }
          F.put(st, x + vx * d, z + vz * d, yaw + tour);
        });
        st.y = 0; st.air = false;
      }
      else if (v === 4) { // salto arrière, réception bras ouverts
        let pose = false; await cx.T(dur, (e, k) => {
          const g = Math.min(1, k / .34), j = clamp((k - .34) / .40, 0, 1), d = 2.4 * g - .9 * j; F.put(st, x + vx * d, z + vz * d, yaw);
          if (k < .34) setPose(st, mix(runPose(k * 22), POSE.crouch, smooth(clamp((g - .6) / .4, 0, 1))));
          else if (j < 1) { st.air = true; st.y = Math.sin(j * Math.PI) * 1.55; setPose(st, j < .2 ? mix(POSE.crouch, POSE.groupe, j / .2) : j < .72 ? POSE.groupe : mix(POSE.groupe, POSE.siuBas, (j - .72) / .28)); st.pose[1] -= 360 * smooth(j); }
          else { st.air = false; st.y = 0; setPose(st, mix(POSE.siuBas, POSE.vee, outC(clamp((k - .74) / .14, 0, 1)))); if (!pose) { pose = true; bump(.34); flash(.35, .10); radial(() => _c.set(st.x, 1.5, st.z), .7, { inner: .44, a: .8, n: 70 }); burst(_c.set(st.x, .1, st.z).clone(), F.dir(0, 1, 0), 20, ['#58b532', '#2c7416', '#fff'], 5); gerbe(_c.set(st.x, .05, st.z).clone(), _b.set(0, .9, 0).clone(), 24, 4); } }
        }); st.y = 0; st.air = false;
      }
      else if (v === 5) { // plongeon et glissade sur le ventre, bras en avion
        await cx.T(dur, (e, k) => {
          const g = k < .2 ? k * 1.1 : .22 + .78 * outC((k - .2) / .8), j = clamp((k - .2) / .2, 0, 1); F.put(st, x + vx * 5.6 * g, z + vz * 5.6 * g, yaw);
          if (k < .2) setPose(st, runPose(k * 22)); else { st.air = true; st.y = lerp(0, -1.20, smooth(j)) + Math.sin(j * Math.PI) * .35; setPose(st, mix(POSE.teteArme, POSE.avion, smooth(j))); st.pose[3] = Math.sin(k * 13) * 9 * (1 - k); }
          if (k > .38 && k < .85 && Math.random() < .7) burst(_c.set(st.x, .1, st.z).clone(), F.dir(-vx, .7, -vz), 2, ['#58b532', '#bfe6ff', '#fff'], 5);
        });
      }
      else await cx.T(dur, (e, k) => { const g = Math.min(1, k / .28); F.put(st, x + vx * 1.8 * g, z + vz * 1.8 * g, yaw); if (k < .28) setPose(st, mix(runPose(k * 22), POSE.crouch, smooth(clamp((g - .5) * 2, 0, 1)))); else { const j = (k - .28) / .72; setPose(st, mix(POSE.crouch, POSE.fist, outC(Math.min(1, j * 3.2)))); st.air = true; st.y = Math.sin(Math.pow(j, .62) * Math.PI) * 1.25; if (j > .97) { st.air = false; st.y = 0; } } });
      if (v === 0) st.loop = loopRun(F.s * vx * 4, F.s * vz * 4, { sp: 6, aR: [14, 88, 6], aL: [14, 88, 6] }); else st.loop = loopOf(v === 1 ? () => POSE.knees : v === 3 ? () => POSE.siu : v === 5 ? () => POSE.avion : cheerPose);
    }

    async function doSaved(cx, ev) {
      const gkTeam = ev.player, p = 1 - gkTeam, kind = ev.how === 'card' || ev.how === 'deflect' ? 'shot' : ev.how, s = await ensureShot(cx, p, kind);
      if (ev.how === 'deflect') return tipOver(cx, s);
      const F = s.F, gk = s.gk, sd = s.side, a = ball.pos.clone(), box = api3._variant != null ? api3._variant === 1 : Math.random() < .34, high = Math.random() < .5; gk.loop = null; cue('plongeon');
      const gx0 = F.lx({ x: gk.x }), far = 1.55, H = high ? .62 : .1; let gk1 = 0; const hp = v3();
      const pose = k => { gk1 = k; gk.air = k > .14; const f = box ? POSE.punch : POSE.dive; setPose(gk, clip([[0, POSE.ready], [.2, POSE.crouch], [.62, f], [1, f]], k)); if (box && sd > 0) { const q = gk.pose; for (let i = 0; i < 3; i++) { const t = q[9 + i]; q[9 + i] = q[12 + i]; q[12 + i] = t; } } gk.pose[3] = -sd * smooth(clamp(k * 1.7, 0, 1)) * (box ? 48 : 72); F.put(gk, gx0 + sd * far * outC(k), .5 + k * .5, -sd * .12 * k); gk.y = Math.sin(clamp(k, 0, 1) * Math.PI * .62) * H; };
      const look = { x: 0, y: 1.5 }; F.cam(t => { look.x = lerp(look.x, F.lx({ x: gk.x }) + sd * 1.15, .22); look.y = lerp(look.y, clamp(1.45 + gk.y * .75, .75, 2), .14); return { p: [look.x - sd * (1.9 - Math.min(t, 1.4) * .3), .55, 4.7 - Math.min(t, 1.2) * .35], t: [look.x, look.y, .4], hf: 42, vf: 42, roll: sd * 7 }; }, .10);
      streak(.42, sd > 0 ? .12 : Math.PI - .12, { n: 30 });
      await cx.T(.34 * DUR, (e, k) => { pose(k); applyChar(gk); hands(gk, hp); if (box) { gk.b[sd > 0 ? 'haL' : 'haR'].getWorldPosition(hp); } hp.y -= .02; ball.pos.lerpVectors(a, hp, k * k); });
      cue('arret'); trail.on = false; flash(.7, .15); bump(.34); pow(ball.pos.clone(), .20, .11); radial(() => ball.pos, .5, { inner: .28, ink: true }); burst(ball.pos.clone(), F.dir(0, .4, 1), 18, ['#fff', '#ffdc55', C.noir], 7); exciteTo = .9; heureux = gkTeam;
      if (box) { const b0 = ball.pos.clone(); ball.spin.set(20, 10, 0); cx.T(.95 * DUR, (e, k) => { ball.pos.lerpVectors(b0, F.v(sd * 1.1, 0, 5.6), k); ball.pos.y = Math.max(BR, b0.y + Math.sin(k * Math.PI) * 1.9 - k * (b0.y - BR)); }); }
      else ball.follow = out => { hands(gk, out); out.add(_a.set(0, -.02, 0)); };
      await cx.wait(.16 * DUR);
      await cx.T(.40 * DUR, (e, k) => { gk.pose[3] = -sd * lerp(box ? 48 : 72, 84, k); gk.y = lerp(H * .92, -.98, e); F.put(gk, gx0 + sd * (far + .55 * k), 1.0, -sd * .12); }, inC);
      bump(.16); burst(_c.set(gk.x, .1, gk.z).clone(), F.dir(0, 1, 0), 12, ['#58b532', '#2c7416', C.noir], 4); gerbe(_c.set(gk.x, .05, gk.z).clone(), _b.set(0, .8, 0).clone(), 18, 3.5);
      const p0 = Array.from(gk.pose);
      await cx.T(.46 * DUR, (e, k) => { setPose(gk, mix(p0, POSE.hold, e)); gk.pose[3] = lerp(p0[3], 0, e); gk.y = lerp(-.98, 0, e); if (k > .5) { gk.air = false; gk.y = 0; } }, smooth);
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
      cue('arret'); flash(.6, .14); bump(.3); pow(ball.pos.clone(), .24, .14); radial(() => ball.pos, .5, { inner: .28, ink: true }); burst(ball.pos.clone(), F.dir(0, 1, 0), 16, ['#fff', '#ffdc55', C.noir], 7); exciteTo = .85; heureux = keepers.indexOf(gk);
      const b0 = ball.pos.clone(), b1 = F.v(sd * 1.9, 2.2, -6.2); ball.spin.set(-14, 6, 0);
      cx.T(.85 * DUR, (e, k) => { ball.pos.lerpVectors(b0, b1, k); ball.pos.y += Math.sin(k * Math.PI) * 2.0; });
      await cx.T(.62 * DUR, (e, k) => { gk.y = .62 * (1 - k * k) + .1 * Math.sin(k * Math.PI); gk.pose[3] = -sd * lerp(26, 14, k); if (k > .92) gk.air = false; });
      trail.on = false; const p0 = Array.from(gk.pose); gk.y = 0; await cx.T(.3 * DUR, e => { setPose(gk, mix(p0, POSE.crouch, e)); }, smooth); await cx.wait(.12);
    }

    /* ---- dés ---- */
    async function doReady(cx, ev) {
      const s = stageShot(ev.attacker, ev.kind), F = s.F, st = s.st, b = s.bz; shot = s; s.ready = true; exciteTo = .3; heureux = -1; cue('sifflet');
      F.put(st, .2, b + 3.6, Math.PI); st.loop = loopOf(() => POSE.stand); setPose(st, POSE.stand);
      F.cam(t => ({ p: [-1.9 + Math.sin(t * .4) * .35, 1.25, b + 9.6 - outC(Math.min(1, t)) * 1.1], t: [.35, 1.45, b - 5], hf: 42, vf: 38 }), .6);
      await cx.wait(.95 * DUR);
    }
    // le décor des dés : le tireur s'écarte, la caméra se penche sur l'herbe
    function tapis(ev) {
      let s = shot && shot.ready && shot.p === ev.attacker ? shot : null;
      if (!s) { s = stageShot(ev.attacker, ev.kind); s.ready = true; shot = s; s.st.loop = loopOf(() => POSE.stand); setPose(s.st, POSE.stand); }
      if (s.tapis) return s;
      const F = s.F, cz = s.tapis = s.bz + 1.2; hideDice(); s.des = [];
      F.put(s.st, 3.9, s.bz + .2, Math.PI - .9);
      F.cam(t => ({ p: [0, 7.4 - Math.min(t, 1.5) * .35, cz + 4.9 - Math.min(t, 1.5) * .25], t: [0, .1, cz - .1], hf: 45, vf: 34 }), .32); ball.pos.copy(F.v(0, BR, s.bz - 1.6));
      return s;
    }
    // un dé lancé : i = 0, 1 pour le tireur, 2 pour le gardien
    function preparer(s, i, val, deux, equipe, geste) {
      const F = s.F, d = dice[i], X = deux ? [-2.0, -.55, 1.8] : [-1.45, 0, 1.45], m = geste, face = m && m.enFace ? 1 : -1;
      d.equipe(equipe); d.g.scale.setScalar(DS);
      const end = F.v(X[i], 0, s.tapis + rnd(-.12, .12) + (i === 1 ? .15 : 0)), dx = m ? m.dx * .9 + rnd(-.12, .12) : rnd(-.35, .35), dir = F.dir(dx, 0, face).normalize(), fin = new T.Quaternion().setFromUnitVectors(FACE[val], v3(0, 1, 0));
      fin.premultiply(new T.Quaternion().setFromAxisAngle(v3(0, 1, 0), rnd(-.32, .32) + (F.s > 0 ? 0 : Math.PI))); // presque droit face caméra
      return s.des[i] = { d: d, end: end, dir: dir, fin: fin, ax: v3(0, 1, 0).cross(dir).normalize(), ax2: v3(rnd(-1, 1), .3, rnd(-1, 1)).normalize(), dist: m ? 5.2 + 2.6 * m.force : 6.8, turns: m ? 6 + 7 * m.force + rnd(0, 1) : rnd(8.5, 10.5), t2: rnd(2, 4), b: m ? 1 + 1.3 * m.force : rnd(1.2, 1.9), lag: i === 1 ? .07 : 0 };
    }
    function rouler(r, k) { // k=1 : exactement la valeur de l'événement
      const e = 1 - Math.pow(1 - k, 2.4), m = r.d.g; m.quaternion.copy(r.fin); _q.setFromAxisAngle(r.ax, -r.turns * (1 - e)); _q2.setFromAxisAngle(r.ax2, -r.t2 * Math.pow(1 - e, 2)); m.quaternion.premultiply(_q2).premultiply(_q);
      _m.makeRotationFromQuaternion(m.quaternion); const E = _m.elements, h = DS * (.5 * (Math.abs(E[1]) + Math.abs(E[5]) + Math.abs(E[9])) - .17 * (Math.abs(E[1]) + Math.abs(E[5]) + Math.abs(E[9]) - 1)), hop = Math.abs(Math.cos(Math.pow(k, .8) * Math.PI * 3.5)) * r.b * Math.pow(1 - k, 1.6);
      m.position.copy(r.end).addScaledVector(r.dir, -r.dist * (1 - e)); m.position.y = h + hop;
    }
    const arreter = r => { r.d.g.visible = true; r.d.g.quaternion.copy(r.fin); r.d.g.position.copy(r.end).setY(DS / 2); };
    const bondir = (cx, l) => cx.T(.26, (e, k) => l.forEach(r => { r.d.g.position.y = DS / 2 + Math.sin(k * Math.PI) * .5; r.d.g.scale.setScalar(DS * (1 + .14 * Math.sin(k * Math.PI))); }));
    async function jeterDes(cx, l, repere) {
      cue('des'); l.forEach(r => { rouler(r, 0); r.d.g.visible = true; });
      await cx.T(1.02 * DUR, (e, k) => l.forEach(r => rouler(r, clamp((k - r.lag) / (1 - .07), 0, 1))));
      l.forEach(arreter); bump(.08); cue(repere);
    }
    const poignet = () => { const g = S.gesteDes; S.gesteDes = null; return g; };
    async function doDiceAttack(cx, ev) {
      const g = poignet(), s = tapis(ev), a = ev.attack, l = a.map((v, i) => preparer(s, i, v, a.length > 1, ev.attacker, g));
      await jeterDes(cx, l, 'de-tireur');
      await bondir(cx, a.length < 2 || a[0] === a[1] ? l : [l[a[0] > a[1] ? 0 : 1]]); // le dé qui compte bondit
    }
    async function doDiceDefense(cx, ev) {
      const g = poignet(), s = tapis(ev), a = ev.attack, deux = a.length > 1;
      a.forEach((v, i) => { if (!s.des[i]) arreter(preparer(s, i, v, deux, ev.attacker, null)); }); // reprise après un rechargement
      const r = preparer(s, 2, ev.defense, deux, 1 - ev.attacker, g); await jeterDes(cx, [r], 'de-gardien');
      await bondir(cx, ev.result === 'goal' ? s.des.slice(0, 2).filter(Boolean) : ev.result === 'saved' ? [r] : s.des.filter(Boolean));
      await cx.wait(.1);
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
      const b = cellPos(bcell), x = clamp(b.x, -W / 2 + 3, W / 2 - 3), z = clamp(b.z, -L / 2 + 6, L / 2 - 6), s = view0 ? -1 : 1; cine(x, z, 9); ball.vis = false; actor(ref); ref.x = x; ref.z = z; ref.yaw = s > 0 ? .15 : Math.PI + .15; setPose(ref, runPose(0)); props.sifflet.visible = true;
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
      const w = ev.winner == null ? 0 : ev.winner, a = teams[w].slice().sort((x, y) => x.rang - y.rang), l = teams[1 - w]; cine(0, 0, 11); ball.vis = true; ball.pos.set(.95, BR, 1.0); exciteTo = 1; excite = 1; heureux = ev.winner == null ? -1 : w;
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
      ensureBoard(); const p = ev.player, A0 = cellPos(ev.from), B = cellPos(ev.to), steal = ev.how === 'steal', dist = A0.distanceTo(B); ball.follow = null; ball.pos.set(A0.x, ball.r, A0.z); poss = p; setPoss(p);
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
      halfStart: async (cx, ev) => { bcell = { row: 0, lane: 0 }; setPoss(ev.player); celeb = null; shot = null; if (view !== 'board' || mode === 'match') { ballToCell(); goBoard(RM ? .3 : 1.1); } exciteTo = .5; await cx.wait(.9 * DUR); exciteTo = .12; },
      kickoff: async (cx, ev) => { bcell = { row: 0, lane: 0 }; setPoss(ev.player); ball.follow = null; ballToCell(); goBoard(.7); await cx.wait(.55 * DUR); },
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
      diceReady: doReady, diceAttack: doDiceAttack, diceDefense: doDiceDefense,
      yellow: (cx, ev) => doCard(cx, ev, false), red: (cx, ev) => doCard(cx, ev, true),
      halfEnd: async (cx, ev) => { await doWhistle(cx, 2); },
      shootoutStart: async (cx, ev) => { const F = fr(ev.player), s = stageShot(ev.player, 'shootout'); s.F.put(s.st, .2, s.bz + 3.6, Math.PI); s.st.loop = loopOf(() => POSE.stand); s.ready = true; shot = s; exciteTo = .8; heureux = -1; F.cam(t => ({ p: [7.5 - outC(Math.min(1, t / 1.2)) * 4.5, 5.2 - outC(Math.min(1, t / 1.2)) * 3.6, 17 - Math.min(t, 1.2)], t: [0, 1.7, 0], hf: 46, vf: 40 }), .4); cue('sifflet'); await cx.wait(1.05 * DUR); exciteTo = .3; },
      shootoutShot: async (cx, ev) => { const r = ev.result; if (r === 'goal') await doGoal(cx, { player: ev.player, how: 'shootout' }); else if (r === 'corner') { const s = await ensureShot(cx, ev.player, 'shootout'); await tipOver(cx, s); } else await doSaved(cx, { player: 1 - ev.player, how: 'shootout' }); },
      over: doOver
    };
    // après l'événement : rester en cinéma (hold) ou revenir au plateau
    const HOLD = { shot: 1, saveChance: 1, diceReady: 1, diceAttack: 1, diceDefense: 1, shootoutStart: 1, shootoutShot: 1, over: 1, yellow: 1, red: 1 };
    const MAX = { shot: 3.4, goal: 7, saved: 3.2, cornerWon: 3.6, shootoutShot: 5.6, over: 3.4, diceAttack: 2.4, diceDefense: 2.4, halfEnd: 2.4 };
    const AFTER = { goal: ev => { bcell = { row: 0, lane: 0 }; poss = 1 - ev.player; }, saved: ev => { if (ev.ball) { bcell = { row: ev.ball.row, lane: ev.ball.lane }; poss = ev.player; } } };

    function pump() {
      if (cxCur || !queue.length) return;
      const it = queue.shift(), ev = it.ev, h = H[ev.type]; if (!h) { it.res(); return pump(); }
      const cx = new Cx(); cxCur = cx; let done = false;
      const fin = () => {
        if (done) return; done = true; timer.fin(); if (t2) t2.fin(); if (cxCur === cx) cxCur = null;
        if (!cx.dead) try { if (AFTER[ev.type]) { AFTER[ev.type](ev); setPoss(poss); } if (!HOLD[ev.type] && view !== 'board') { shot = null; if (ev.type === 'saved' && !ev.ball) { bcell = { row: G.goalRow(1 - ev.player), lane: 0 }; } ball.follow = null; ballToCell(.45); goBoard(.7); } } catch (e) { console.warn(e); }
        it.res(); pump();
      };
      cx.fin = fin; let t2 = null;
      const timer = S.FX.minuterie(() => { cx.flush(); t2 = S.FX.minuterie(fin, 120); }, (MAX[ev.type] || 2) * 1000 / speed + 900);
      if (asleep()) cx.skip = true;
      Promise.resolve().then(() => h(cx, ev)).catch(e => { console.warn('Scène', ev.type, e); }).then(fin);
    }
    const asleep = () => mode === 'off' || document.hidden || lost;
    function play(ev) { return new Promise(res => { if (!ev || !H[ev.type]) return res(); queue.push({ ev: ev, res: res }); pump(); }); }
    function abort() { const q = queue; queue = []; if (cxCur) { cxCur.dead = true; cxCur.items = []; cxCur.fin(); } q.forEach(i => i.res()); }

    /* ---- décor du menu : une passe à cinq dans le rond central ---- */
    let rondo = 0, rt = 0; const RON = [];
    function menuStart() {
      if (arbitre) arbitre.cacher(); hold = null; shot = null; view = 'menu'; hideDice(); hideProps(); charK = charKTo = CH; ball.r = ball.rTo = BR; ball.follow = null; ball.vis = true; trail.on = false; ref.vis = lines.vis = false; exciteTo = .3; heureux = -1; pelouse.voir(true); focus.set(0, 0, 0); focusR = 11;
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
    // js/rendu.js : halo, faisceaux, étalonnage ; null = dessin direct. ?qualite=0..3 impose un niveau
    const impose = /[?&]qualite=([0-3])\b/.exec(location.search), QM = impose ? +impose[1] : 0;
    const repli = [[-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(s => { // bord du toit, si le stade ne donne pas ses projecteurs
      const h = s[0] ? W / 2 + MX + 5 : L / 2 + MZ + 5, l = s[0] ? L / 2 + MZ : W / 2 + MX, r = []; for (let a = -l + 5; a < l; a += 12) { const x = s[0] ? s[0] * h : a, z = s[0] ? a : s[1] * h; r.push({ x: x, y: 31, z: z, dx: -x * .55 + a * .1, dy: -31, dz: -z * .55 }); } return r;
    });
    let rendu = null; try { rendu = S.Rendu ? S.Rendu.creer(T, { renderer: renderer, scene: scene, cam: cam, projecteurs: stade && stade.projecteurs || repli, calme: RM }) : null; } catch (e) { console.info('Rendu direct :', e && e.message); }
    let raf = 0, last = 0, lastReal = 0, lost = false, gele = false, manual = false, quality = QM, slow = 0, frames = 0, acc = 0, dpr = 1, niv = -1;
    function resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight), d = clamp(Math.min(window.devicePixelRatio || 1, 2) * [1, .8, .66, .5][quality], .6, 2);
      if (w === CW && h === CHh && d === dpr) return; CW = w; CHh = h; dpr = d; renderer.setPixelRatio(d); renderer.setSize(w, h, false); OW = w; OH = h; over.width = w; over.height = h; fit = null; if (niv !== quality) { niv = quality; [rendu, pelouse, stade, mat].forEach(o => { if (o && o.niveau) o.niveau(quality); }); } if (rendu) rendu.taille(w, h, d);
      canvas.style.width = over.style.width = '100%'; canvas.style.height = over.style.height = '100%';
    }
    function autoQuality(ms) { // si ça rame : définition, puis faisceaux et ombres, puis dessin direct ; on ne remonte pas
      if (ms > 200 || manual || impose) return; acc += ms; if (++frames < 50) return; const m = acc / frames; acc = frames = 0;
      if (m > 23) slow++; else slow = Math.max(0, slow - 1);
      if (slow >= 2 && quality < 3) { slow = 0; quality++; sansOmbres(); resize(); }
    }
    function sansOmbres() { if (quality >= 2) { sun.castShadow = false; blobs = true; } }
    sansOmbres();
    function step(dt) {
      clock += dt; humeurs(dt);
      const ks = 1 - Math.exp(-dt * 7); charK += (charKTo - charK) * ks; const r0 = ball.r; ball.r += (ball.rTo - ball.r) * ks; if (view === 'board' && Math.abs(ball.pos.y - r0) < .02) ball.pos.y = ball.r;
      for (let i = 0; i < chars.length; i++) { const c = chars[i]; if (!c.vis) continue; if (c.auto) autoChar(c, dt); else if (c.loop) c.loop(c, dt); }
      if (mode === 'menu') menuUpdate(dt); if (hold) hold(dt); if (cxCur) cxCur.update(dt);
      chars.forEach(applyChar); if (ball.follow) ball.follow(ball.pos);
      ball.g.visible = ball.vis; ball.g.position.copy(ball.pos); ball.g.scale.setScalar(ball.r); const w = ball.spin.length(); if (w > .01) { _q.setFromAxisAngle(_a.copy(ball.spin).multiplyScalar(1 / w), w * dt); ball.g.quaternion.premultiply(_q); }
      const bs = clamp(1 - (ball.pos.y - ball.r) * .08, .35, 1); ball.blob.visible = ball.vis && blobs; ball.blob.position.set(ball.pos.x, .025, ball.pos.z); ball.blob.scale.setScalar(ball.r * 1.7 * bs);
      if (glide) { glide.t += dt; const k = Math.min(1, glide.t / glide.d); ball.pos.lerpVectors(glide.a, glide.b, smooth(k)); ball.pos.y = ball.r + (1 - k) * (glide.a.y - ball.r) + Math.sin(k * Math.PI) * .8; if (k >= 1) glide = null; }
      ring.material.opacity = ring2.material.opacity = blend ? smooth(blend.t / blend.d) : 1; ring.visible = view === 'board' && ball.vis && !targets.some(c => c.row === bcell.row && c.lane === bcell.lane); if (ring.visible) { ring.position.set(ball.pos.x, .018, ball.pos.z); const s = 1 + Math.sin(clock * 4) * .07; ring.scale.set(s, 1, s); }
      cadre.visible = tendu >= 0 && view === 'board' && !blend; if (cadre.visible) { const k = .5 + .5 * Math.sin(clock * (RM ? 0 : 6.5)); cBlanc.opacity = .45 + .55 * k; cBlanc.color.setRGB(1, 1 - .16 * k, 1 - .72 * k); cEncre.opacity = .55 + .35 * k; }
      goals.forEach((n, p) => { updateNet(n, dt); n.mat.opacity = view === 'board' ? ((p === 1) === (Math.cos(az) > 0) ? (ballInZone(0) || ballInZone(1) ? .14 : .45) : .9) : 1; });
      flags.forEach(f => { const a = f.geo.attributes.position, n = f.geo.attributes.normal, q = f.x; for (let i = 0; i < a.count; i++) { const x = q[i * 3]; const t = clock * 5 - x * 5 + f.ph, s = Math.sin(t) * .13; a.setXYZ(i, x * .97, q[i * 3 + 1] - x * .10 * (1 - (q[i * 3 + 1] - 1.4)), s * x); n.setXYZ(i, x * .65 * Math.cos(t) - s, 0, 1); } a.needsUpdate = n.needsUpdate = true; });
      if (props.flag.visible) { const a = props.flagGeo.attributes.position, n = props.flagGeo.attributes.normal, q = props.flagRest; for (let i = 0; i < a.count; i++) { const x = q[i * 3], t = clock * 9 - x * 12, s = Math.sin(t) * .28; a.setZ(i, s * x); n.setXYZ(i, x * 3.36 * Math.cos(t) - s, 0, 1); } a.needsUpdate = n.needsUpdate = true; }
      stepFx(dt); updateParts(dt); contacts(dt); projections(dt); updateTargets(); updateCam(dt); updateTrail();
      if (view === 'board') shadowBox(0, 0, Math.hypot(W, L) / 2 + 1); else shadowBox(focus.x, focus.z, focusR);
    }
    function image(dt, infos) { if (rendu) rendu.dessiner(dt, infos || { plateau: view === 'board' ? 1 : 0, sujet: Math.min(cam.position.distanceTo(cur.t), ball.vis ? cam.position.distanceTo(ball.pos) : 1e3), tremble: shake }); else renderer.render(scene, cam); }
    function draw(dt) { image(dt); drawFx(); }
    function loop(now) {
      raf = 0; if (mode === 'off' || lost || gele || manual || document.hidden) return; raf = requestAnimationFrame(loop);
      const ms = Math.max(0, now - last); last = now; lastReal = performance.now(); const dt = Math.min(.1, ms / 1000) * speed;
      try { step(dt); draw(dt); } catch (e) { if (!loop.w) { loop.w = 1; console.warn('Rendu', e); } }
      autoQuality(ms);
    }
    function start() { if (!raf && mode !== 'off' && !lost && !gele && !manual && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
    // requestAnimationFrame suspendu alors qu'une séquence tourne : on avance quand même le temps
    const dog = setInterval(() => { if (!cxCur || manual || gele) return; const n = performance.now(); if (n - lastReal > 450) { const dt = Math.min(1.2, (n - Math.max(lastReal, last)) / 1000); last = n; try { step(dt * speed); } catch (e) { } } }, 300);
    const onVis = () => { if (document.hidden) { if (cxCur && !gele) cxCur.flush(); } else { acc = frames = 0; start(); } };
    document.addEventListener('visibilitychange', onVis);
    const ro = window.ResizeObserver ? new ResizeObserver(() => { resize(); if (mode !== 'off' && !manual && !lost) { try { step(0); draw(0); } catch (e) { } } }) : null; if (ro) ro.observe(el); else window.addEventListener('resize', resize);
    let lostT = 0;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (cxCur) cxCur.flush(); lostT = setTimeout(() => { if (lost && api3.onDead) api3.onDead(); }, 3500); });
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lostT); lost = false; fit = null; start(); });

    /* ============ 11. API ============ */
    const api3 = {
      kind: '3d', el: el,
      setMode(m) { if (m === mode) { start(); return; } const was = mode; mode = m; resize(); if (m === 'off') { if (cxCur) cxCur.flush(); if (raf) cancelAnimationFrame(raf); raf = 0; return; } if (m === 'menu') { abort(); clearTargets(); fx.length = 0; menuStart(); } else if (m === 'match') { if (view === 'menu' || was === 'menu') { ballToCell(); goBoard(RM ? 0 : 1.2); } } start(); },
      reset(b) { buts = 0; abort(); clearTargets(); fx.length = 0; shake = 0; zoom = 0; celeb = null; shot = null; hold = null; conf.forEach(c => { c.l = 0; }); shards.concat(mottes, gouttes).forEach(c => { c.l = 0; }); trail.pts.length = 0; goals.forEach(n => { if (n.live) { n.t = 9; updateNet(n, 0); } }); bcell = b ? { row: b.row, lane: b.lane } : { row: 0, lane: 0 }; ball.follow = null; if (mode === 'menu') return; goBoard(0); ballToCell(); try { step(0); } catch (e) { } },
      setView(p) { p = p ? 1 : 0; if (p === view0) return Promise.resolve(); view0 = p; tm.forEach(g => { g.chev.rotation.y = p ? Math.PI : 0; }); const b = p ? Math.PI : 0, d = RM ? .01 : .85; if (view !== 'board' || asleep()) { az = b; azA = null; return Promise.resolve(); } azA = { t: 0, d: d, a: az, b: b }; return new Promise(r => S.FX.minuterie(r, d * 1000 / speed)); },
      geler(b) { if (gele === !!b) return; gele = !!b; if (gele) { if (raf) cancelAnimationFrame(raf); raf = 0; } else { last = lastReal = performance.now(); start(); } }, // pause : l'image reste où elle est
      setInsets(i) { insets = { top: Math.max(0, i && i.top || 0), bottom: Math.max(0, i && i.bottom || 0) }; fit = null; resize(); },
      setTargets: setTargets, clearTargets: clearTargets, tension: tension, setPossession: setPoss, play: play, joueurs: joueurs,
      setSpeed(k) { speed = clamp(+k || 1, .25, 6); },
      decor(w) {
        if (lost || !CW) return ''; const vus = chars.map(c => c.g).concat(ball.g, props.cup, ball.blob, ring).filter(o => o.visible); vus.forEach(o => { o.visible = false; });
        const d = w ? -1 : 1; cam.position.set(-4, 1.5, d * (L / 2 - 14)); cam.up.set(0, 1, 0); cam.fov = 64; cam.aspect = aspect(); cam.lookAt(1, 9.5, d * (L / 2 + 6)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); stands.forEach(q => { q.g.visible = true; });
        image(0, { plateau: 0, net: true }); vus.forEach(o => { o.visible = true; });
        const c = document.createElement('canvas'), k = Math.min(1, 1100 / Math.max(canvas.width, canvas.height)); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .84);
      },
      destroy() { abort(); mode = 'off'; if (raf) cancelAnimationFrame(raf); clearInterval(dog); if (ro) ro.disconnect(); document.removeEventListener('visibilitychange', onVis); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointercancel', onCancel); canvas.remove(); over.remove(); if (arbitre) arbitre.retirer(); try { if (rendu) rendu.liberer(); renderer.dispose(); } catch (e) { } },
      _variant: null, _geste: null, _fin: null, _fete: null, // essais : impose l'arrêt, le geste, la façon d'entrer, la célébration
      _dbg: { manual(on) { manual = on; if (!on) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, step(dt) { step(dt); draw(dt); }, stepOnly: step, raw: () => image(0), rendu: rendu, sun: sun, canvas: canvas, over: over, info: () => ({ ...(rendu ? rendu.infos() : { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, quality: quality, dpr: dpr }), cam: cam, scene: scene, cell: c => { const r = proj(cellPos(c)); const b = el.getBoundingClientRect(); return [r[0] + b.left, r[1] + b.top]; }, dice: () => dice.filter(d => d.g.visible).map(d => { let best = 0, bv = -2; Object.keys(FACE).forEach(v => { const y = FACE[v].clone().applyQuaternion(d.g.quaternion).y; if (y > bv) { bv = y; best = +v; } }); return best; }), view: () => view, busy: () => !!cxCur, lose: () => renderer.forceContextLoss(), restore: () => renderer.forceContextRestore() }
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
  let impl = null, ready = null; const st = { mode: 'off', ball: { row: 0, lane: 0 }, view: 0, insets: null, poss: 0, speed: 1, targets: null, cb: null, tendu: -1 };
  function use2D(el) {
    if (!S.Scene2D) { console.warn('Scène de secours absente'); return null; }
    const i = S.Scene2D.create(el); if (st.insets) i.setInsets(st.insets); i.setSpeed(st.speed); i.setView(st.view); i.reset(st.ball); i.setPossession(st.poss); i.setMode(st.mode); if (st.targets) i.setTargets(st.targets, st.cb); i.tension(st.tendu); return i;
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
    clearTargets() { st.targets = null; st.cb = null; impl && impl.clearTargets(); },
    tension(p) { st.tendu = p; impl && impl.tension(p); }, // la balle est dans la SHUKIK-ZONE que p attaque ; -1 : non
    setPossession(p) { st.poss = p; impl && impl.setPossession(p); },
    joueurs(l) { impl && impl.joueurs && impl.joueurs(l); }, // avatars des deux camps
    play(ev) { if (!impl || !ev) return Promise.resolve(); track(ev); return impl.play(ev); },
    setSpeed(k) { st.speed = k; impl && impl.setSpeed(k); },
    geler(b) { impl && impl.geler && impl.geler(b); },
    decor(w) { try { return impl && impl.decor ? impl.decor(w) : ''; } catch (e) { return ''; } }, // image du stade, '' en 2D
    get _i() { return impl; }
  };
})(window.SHUKIK);
