/* =====================================================================
   SHUKIK : le public du stade.
   28 supporters dessinés (assets/stade/public.webp, fabriqué par outils/public), trois humeurs
   chacun : calme, joie, peine. Le dessin ne porte pas de couleur mais une matière
   (vêtement, peau, cheveux) : chaque place l'habille à sa façon.
   Trois niveaux de détail : grand dessin de près, dessin simplifié plus loin, et des bandes
   de foule serrée (foule.webp) pour le haut du stade.

   S.Public.creer(THREE, { aniso }) -> {
     gradin(places) -> Mesh     places = [{ x, y, z, camp: 0 blancs | 1 bleus, ombre: 0..1 }]
     agites(places) -> Mesh     drapeaux, écharpes et flashs pris dans les mêmes places ; un seul appel de dessin
     bande(liste)   -> Mesh     liste = [{ a, b, c, d, camp, ombre: [bas, haut], u0, u1, v: [bas, haut] }], coins bas gauche, bas droit, haut droit, haut gauche
     maj(temps, joie: [blancs, bleus], peine: [blancs, bleus], hauteurEnPixels, lumiere: 0..1)
     pret : Promise }
   ===================================================================== */
(function (S) {
  'use strict';
  const NB = 28, ECRITS = [0, 1, 4, 9, 12, 13, 18, 25]; // ceux qui portent un numéro ou un mot : jamais en miroir
  // tissus : la couleur du camp domine, avec quelques taches de couleur
  const TISSUS = [
    ['#e6e9f3', '#d6dbe8', '#b9c1d4', '#f0f2f8', '#97a3bd', '#e6e9f3', '#c8cfdf', '#2b3040', '#75829f', '#eef0f7', '#171a24', '#d9deea', '#a3222c', '#2f477f', '#c0a050', '#cfd6e4', '#1b2546', '#5a6884'],
    ['#1c46a8', '#153a8e', '#102c6c', '#2857bd', '#0c1f50', '#1b439f', '#19347a', '#6488c8', '#131d3c', '#163c94', '#d5dcec', '#3a67c0', '#a3222c', '#0f2862', '#c0a050', '#2049ad', '#8a5a3c', '#101a38']
  ];
  const PEAUX = ['#f5c7a0', '#eab083', '#d99a68', '#bd7d4c', '#8d5736', '#603b25'];
  const POILS = ['#231e22', '#1a1518', '#35201a', '#54321f', '#7d4e2d', '#dcb56a', '#a8441f', '#26222a'];
  const rvb = h => [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  const hasard = s => () => { s = (s * 16807) % 2147483647; return (s & 0xffffff) / 0x1000000; };

  const HABITS = 'vec3 habiller(vec4 t, vec3 ti, vec3 pe, vec3 po) {\n' +
    ' vec3 m = mix(mix(vec3(.96,.965,.98), ti, t.g), mix(pe, min(po*1.75, vec3(1.)), t.g), t.b);\n' +
    ' float encre = clamp(t.r/.3, 0., 1.), jour = clamp((t.r-.3)/.7, 0., 1.);\n' +
    ' return m * encre * mix(vec3(.36,.40,.62), vec3(1.), jour) + vec3(.012,.018,.05)*(1.-encre); }\n' +
    'uniform float uLum;\nvec3 profondeur(vec3 c, float o) { o *= uLum; return c * mix(vec3(.05,.09,.27), vec3(1.05,1.01,.93), o) + vec3(.004,.010,.045) * (1. - o); }\n' +
    // les dessins sont peints en couleurs d'écran : on repasse en lumière, et three.js convertit selon la cible (écran ou image de travail)
    'vec4 sortie(vec3 c) { c = clamp(c, 0., 1.); return vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 1.); }\n';

  function creer(T, opt) {
    const U = { uT: { value: 0 }, uJoie: { value: new T.Vector2() }, uPeine: { value: new T.Vector2() }, uH: { value: 450 }, uLum: { value: 1 }, uMap: { value: null }, uFoule: { value: null } };
    const meshes = []; let charge = 0;
    function image(nom, u, rep) {
      return new Promise(res => {
        const im = new Image();
        im.onload = () => {
          const t = new T.Texture(im); t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = opt && opt.aniso || 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
          if (rep) t.wrapS = T.RepeatWrapping; t.needsUpdate = true; U[u].value = t; if (++charge === 2) meshes.forEach(m => { m.visible = true; }); res();
        };
        im.onerror = () => { console.info('Public du stade absent :', nom); res(); };
        im.src = 'assets/stade/' + nom + '.webp';
      });
    }
    const pret = Promise.all([image('public', 'uMap'), image('foule', 'uFoule', true)]);

    const mPlace = new T.ShaderMaterial({
      uniforms: U, side: T.DoubleSide,
      vertexShader: 'attribute vec3 aPos; attribute vec4 aA; attribute vec4 aTi; attribute vec4 aPe; attribute vec4 aPo;\n' +
        'uniform float uT, uH; uniform vec2 uJoie, uPeine; varying vec2 vUv; varying vec3 vTi, vPe, vPo; varying vec2 vO;\n' +
        'void main() {\n' +
        ' float ph = aA.y, camp = step(.5, aPe.a), joie = mix(uJoie.x, uJoie.y, camp), peine = mix(uPeine.x, uPeine.y, camp);\n' +
        ' float je = smoothstep(aA.w, aA.w + .05, joie), pe = smoothstep(aA.w * .8, aA.w * .8 + .05, peine) * (1. - step(.5, je));\n' +
        ' float hum = je > .5 ? 1. : pe > .5 ? 2. : 0., t = abs(aA.z), sg = sign(aA.z);\n' +
        ' vec3 cl = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix) - aPos;\n' + // caméra dans le repère de la tribune
        ' float dist = length(cl), el = clamp(atan(cl.y, length(cl.xz)) * .85, 0., .55), la = clamp(atan(cl.x, cl.z) * .45, -.5, .5);\n' +
        ' float saut = abs(sin(uT * (5.2 + ph * 2.) + ph * 40.)) * .34 * je, souffle = sin(uT * (.8 + ph) + ph * 30.) * .022;\n' +
        ' float bal = sin(uT * (je > .5 ? 4.5 + ph * 2. : .6 + ph * .5) + ph * 17.) * (je > .5 ? .07 : .018);\n' +
        ' vec2 p = vec2(position.x * t + bal * position.y, position.y * t * (1. + souffle * (1. - je)));\n' +
        ' p.y += saut - (1. - je) * aPo.a * .30 - pe * .10;\n' +
        ' vec3 q = vec3(p.x * cos(la), p.y * cos(el), -p.y * sin(el) - p.x * sin(la)) + aPos;\n' +
        ' float cas = aA.x * 3. + hum, px = 1.96 * t * uH / dist; vec2 c = vec2(position.x / 1.35 * sg + .5, 1. - position.y / 1.96);\n' +
        ' if (px > 104.) vUv = (vec2(mod(cas, 12.), floor(cas / 12.)) + c) * vec2(160., 232.) / 2048.;\n' +
        ' else vUv = (vec2(mod(cas, 32.), floor(cas / 32.)) + c) * vec2(64., 92.) / 2048. + vec2(0., 1624. / 2048.);\n' +
        ' vTi = aTi.rgb; vPe = aPe.rgb; vPo = aPo.rgb; vO = vec2(aTi.a, position.y / 1.96); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
      fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; varying vec3 vTi, vPe, vPo; varying vec2 vO;\n' + HABITS +
        'void main() { vec4 t = texture2D(uMap, vUv, -.6); if (t.a < .5) discard; \n' +
        ' float h = vO.y, o = vO.x * mix(.42, 1., smoothstep(.10, .62, h));\n' + // le rang de devant fait de l'ombre ; têtes et épaules prennent les projecteurs
        ' vec3 c = habiller(t, vTi, vPe, vPo); c *= 1. + vec3(.30, .20, .04) * smoothstep(.45, .9, h) * vO.x; gl_FragColor = sortie(profondeur(c, o));\n #include <colorspace_fragment>\n }'
    });
    const mBande = new T.ShaderMaterial({
      uniforms: U, side: T.DoubleSide,
      vertexShader: 'attribute vec2 aB; varying vec2 vUv, vB; void main() { vUv = uv; vB = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D uFoule; uniform float uT; uniform vec2 uJoie; varying vec2 vUv, vB;\n' + HABITS +
        'float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }\n' +
        'void main() { vec2 c = floor(vUv * vec2(52., 9.)); float r = h(c), j = step(.5, vB.x) > .5 ? uJoie.y : uJoie.x, e = step(.1 + r * .8, j);\n' +
        ' float s = e * abs(sin(uT * (5. + r * 2.) + r * 20.)) * .012, v = clamp(1. - vUv.y + s, .004, .996), l = (step(.5, vB.x) > .5 ? 0. : .5);\n' +
        ' vec2 q = vec2(vUv.x, 0.), dx = dFdx(vec2(vUv.x, vUv.y * .25)), dy = dFdy(vec2(vUv.x, vUv.y * .25)); q.y = l + (v + e) * .25;\n' +
        ' gl_FragColor = sortie(profondeur(textureGrad(uFoule, q, dx, dy).rgb * 1.12, vB.y));\n #include <colorspace_fragment>\n }'
    });

    /* drapeaux (0), écharpes tendues (1) et flashs d'appareils photo (2) : une petite grille, placée et animée par le shader */
    const calme = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const mAgite = new T.ShaderMaterial({
      uniforms: U, side: T.DoubleSide,
      vertexShader: 'attribute float aM; attribute vec4 iP, iB; uniform float uT, uH; uniform vec2 uJoie, uPeine; varying vec3 vC; varying vec4 vD;\n' +
        'float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }\n' +
        'void main() { float camp = step(.5, iB.z), j = mix(uJoie.x, uJoie.y, camp), tr = mix(uPeine.x, uPeine.y, camp), ph = iB.x * 6.283, v = 1.3 + iB.x * .7 + j * 2.6, x = position.x, y = position.y, pl = 0.; vec3 q;\n' +
        ' if (iP.w < .5) { float a = sin(uT * v + ph) * mix(.16, .55, j) * (1. - .7 * tr), l = 2.9 - tr * 1.1, c = cos(a), s = sin(a);\n' + // la hampe balance, l'étoffe suit
        '  if (aM > .5) q = vec3((x - .5) * .05 + s * y * l, c * y * l, 0.);\n' +
        '  else { float o = x * 5.5 - uT * (v * 2.2 + 2.) + ph; pl = cos(o) * (.3 + .7 * x); q = vec3(s * l + (c * x * 1.55 + s * (y - 1.) * 1.0) * iB.y, c * l + ((y - 1.) * 1.0 * c - x * .28 * (1. - .6 * j) - s * x * .5) * iB.y + sin(o * .7) * .05 * x, sin(o) * .17 * x); } }\n' +
        ' else if (iP.w < 1.5) { float k = x * 2. - 1., o = x * 7. - uT * 3.2 + ph, up = smoothstep(.2, .6, j) * (1. - tr); pl = cos(o) * .6;\n' +
        '  q = aM > .5 ? vec3(0.) : vec3(k * .62 + sin(uT * v + ph) * .10, 1.25 + up * .62 + (y - .5) * .24 - .12 * (1. - k * k) + sin(o) * .025 + up * abs(sin(uT * 5. + ph)) * .2, .30 + sin(o) * .05); }\n' +
        (calme ? ' else q = vec3(0.);\n' : ' else { float t = floor(uT * 11.), f = step(1. - mix(.0016, .007, j), h(vec2(t * .013 + iB.x * 7.1, iB.x * 3.7))), d = distance(cameraPosition, (modelMatrix * vec4(iP.xyz, 1.)).xyz), r = max(.55, 13. * d / uH * .5) * f * step(aM, .5);\n  q = vec3((x - .5) * r, 1.55 + (y - .5) * r, .4); }\n') +
        ' vC = vec3(x, y, aM); vD = vec4(iP.w, iB.z, iB.x, clamp(iB.w, 0., 1.) * (1. + pl * .22)); gl_Position = projectionMatrix * modelViewMatrix * vec4(iP.xyz + q, 1.); }',
      fragmentShader: 'varying vec3 vC; varying vec4 vD;\n' + HABITS +
        'void main() { vec2 p = vC.xy; vec3 c; float b = step(.5, vD.y), n = fract(vD.z * 7.31), pli = vD.w;\n' +
        ' if (vD.x > 1.5) { vec2 a = abs(p - .5) * 2.; if (a.x * a.y > .035 * (1. - max(a.x, a.y)) + .006 || max(a.x, a.y) > .98) discard; c = vec3(1., .98, .92); }\n' + // étoile à quatre branches
        ' else { vec3 bl = vec3(.95, .965, 1.), bu = vec3(.07, .25, .78), no = vec3(.08, .09, .14), f = mix(bl, bu, b), m = mix(n > .5 ? no : bu, bl, b);\n' +
        '  if (vC.z > .5) c = vec3(.55, .57, .66);\n' +
        '  else if (vD.x > .5) c = mix(f, m, step(.5, fract(p.x * 4.))) * step(.05, p.y) * step(p.y, .95);\n' +
        '  else { float g = n < .30 ? step(abs(p.y - .5), .17) : n < .55 ? step(abs(p.x - p.y), .16) : n < .8 ? step(.5, fract(p.x * 1.5)) : max(step(abs(p.y - .5), .11), step(abs(p.x - .36), .08)); c = mix(f, m, g); c *= step(.02, p.x) * step(p.x, .975) * step(.035, p.y) * step(p.y, .965); }\n' +
        '  c = profondeur(c * (pli > .62 ? 1. : .72), min(1., pli + .12)); }\n' +
        ' gl_FragColor = sortie(c);\n #include <colorspace_fragment>\n }'
    });
    const grille = (() => { const p = [], m = [], ix = [], n = 8; for (let j = 0; j < 4; j++) for (let i = 0; i <= n; i++) { p.push(i / n, j / 3, 0); m.push(0); } for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; ix.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); } const k = m.length; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(e => { p.push(e[0], e[1], 0); m.push(1); }); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); return { p: p, m: m, ix: ix }; })();
    function agites(places) {
      const R = hasard(graine += 311), P = [], Q = [], n = places.length, pose = (type, nb, filtre) => { for (let i = 0, k = 0; k < nb && i < nb * 30; i++) { const e = places[Math.floor(R() * n)]; if (!filtre(e)) continue; k++; P.push(e.x, e.y, e.z + (type ? .05 : .12), type); Q.push(R(), .8 + R() * .5, e.camp, e.ombre); } };
      pose(0, 15, e => e.ombre > .4); pose(1, 26, e => e.ombre > .5); pose(2, 34, e => true);
      const g = new T.InstancedBufferGeometry(); g.instanceCount = P.length / 4; g.setAttribute('position', new T.Float32BufferAttribute(grille.p, 3)); g.setAttribute('aM', new T.Float32BufferAttribute(grille.m, 1)); g.setIndex(grille.ix);
      g.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iB', new T.InstancedBufferAttribute(new Float32Array(Q), 4)); entourer(g, places); return new T.Mesh(g, mAgite);
    }
    function entourer(g, places) { // sphère englobante calculée à la main : les tribunes dans le dos de la caméra ne sont pas dessinées
      const b = new T.Box3(), v = new T.Vector3(); places.forEach(e => b.expandByPoint(v.set(e.x, e.y + 1, e.z))); g.boundingSphere = b.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 3;
    }

    let graine = 31415;
    function gradin(places) {
      const R = hasard(graine += 977), n = places.length, pos = new Float32Array(n * 3), A = new Float32Array(n * 4), ti = new Uint8Array(n * 4), pe = new Uint8Array(n * 4), po = new Uint8Array(n * 4), derniers = [];
      places.forEach((p, i) => {
        let k; do { k = Math.floor(R() * NB); } while (derniers.indexOf(k) >= 0); derniers.push(k); if (derniers.length > 9) derniers.shift(); // jamais deux jumeaux côte à côte
        const camp = R() < .06 ? 1 - p.camp : p.camp, L = TISSUS[camp], a = rvb(L[Math.floor(R() * L.length)]), b = rvb(PEAUX[Math.floor(R() * PEAUX.length)]), vieux = k === 8 || k === 14 || k === 20, c = vieux ? [122, 126, 140] : rvb(POILS[Math.floor(R() * POILS.length)]), v = .86 + R() * .2, o = Math.max(0, Math.min(1, p.ombre * (.9 + R() * .14)));
        pos.set([p.x + (R() - .5) * .16, p.y + (R() - .5) * .07, p.z + (R() - .5) * .14], i * 3);
        A.set([k, R(), (.90 + R() * .22) * (R() < .5 && ECRITS.indexOf(k) < 0 ? -1 : 1), .07 + R() * .78], i * 4);
        ti.set([Math.min(255, a[0] * v), Math.min(255, a[1] * v), Math.min(255, a[2] * v), o * 255], i * 4); pe.set([b[0], b[1], b[2], camp * 255], i * 4); po.set([c[0], c[1], c[2], R() < .8 ? 255 : 0], i * 4);
      });
      const g = new T.InstancedBufferGeometry(); g.instanceCount = n;
      g.setAttribute('position', new T.Float32BufferAttribute([-.675, 0, 0, .675, 0, 0, .675, 1.96, 0, -.675, 1.96, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const at = (nom, tab, k, nrm) => g.setAttribute(nom, new T.InstancedBufferAttribute(tab, k, nrm)); at('aPos', pos, 3); at('aA', A, 4); at('aTi', ti, 4, true); at('aPe', pe, 4, true); at('aPo', po, 4, true);
      entourer(g, places); const m = new T.Mesh(g, mPlace); m.visible = charge === 2; meshes.push(m); return m;
    }
    function bande(liste) {
      const p = [], uv = [], b = [], ix = [];
      liste.forEach(q => { const k = p.length / 3; [q.a, q.b, q.c, q.d].forEach(e => p.push(e[0], e[1], e[2])); const v = q.v || [0, 1]; uv.push(q.u0, v[0], q.u1, v[0], q.u3 == null ? q.u1 : q.u3, v[1], q.u2 == null ? q.u0 : q.u2, v[1]); b.push(q.camp, q.ombre[0], q.camp, q.ombre[0], q.camp, q.ombre[1], q.camp, q.ombre[1]); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aB', new T.Float32BufferAttribute(b, 2)); g.setIndex(ix);
      const m = new T.Mesh(g, mBande); m.visible = charge === 2; meshes.push(m); return m;
    }
    return { gradin: gradin, agites: agites, bande: bande, pret: pret, maj(t, j, p, h, lum) { U.uT.value = t; U.uLum.value = lum; U.uJoie.value.set(j[0], j[1]); U.uPeine.value.set(p[0], p[1]); U.uH.value = h; } };
  }
  S.Public = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
