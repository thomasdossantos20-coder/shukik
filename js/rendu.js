/* =====================================================================
   SHUKIK : la lumière de l'image, comme au cinéma.
   La scène est d'abord dessinée dans une image intermédiaire qui garde les lumières plus
   fortes que le blanc ; on en tire le halo, les faisceaux et la traînée des projecteurs,
   puis une dernière passe réunit le tout et l'étalonne d'après les cartes.

   S.Rendu.creer(THREE, { renderer, scene, cam, projecteurs, calme })
     -> { dessiner(dt, infos), taille(w, h, dpr), niveau(q), direct(), infos(), liberer(), brut(oui), regle, actif } ou null (le jeu dessine alors en direct)
   projecteurs : [{ x, y, z, dx, dy, dz }] en coordonnées monde ; d = direction du faisceau. calme : mouvement réduit.
   infos : { plateau: 0..1, sujet: distance de ce qu'on regarde, tremble: secousse en cours (elle ne doit rien étirer), net: true pour une image isolée, sans fondu depuis la précédente }.
   Décor qui file : quand la caméra suit une action, ce qui est loin derrière le sujet s'étire dans le sens du mouvement ;
   le sujet reste net. Une seule lecture de l'image et de sa profondeur, rien n'est dessiné deux fois.

   Ce qui éclaire : material.userData.eclat = k (2 à 10). La couleur est multipliée par k le temps
   du dessin, puis remise ; un ShaderMaterial reçoit k dans son uniform uEclat s'il en a un. Toute
   autre matière est bornée à 1, comme à l'écran : un maillot blanc ne peut donc jamais baver.

   Niveaux : 0 et 1 tout (la définition est réglée par scene.js), 2 sans faisceaux ni traînée, 3 dessin direct.
   ===================================================================== */
(function (S) {
  'use strict';
  const T0 = window.THREE;
  // borne posée à la sortie de toutes les matières de Three.js, avant leur compilation ; sans effet en dessin direct
  if (T0 && T0.ShaderChunk && T0.ShaderChunk.colorspace_fragment.indexOf('ECLAT') < 0) T0.ShaderChunk.colorspace_fragment = `
    #ifdef ECLAT
      gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0., 16.);
    #else
      gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0., 1.);
    #endif
  ` + T0.ShaderChunk.colorspace_fragment;

  // réglages : [plateau, cinéma]
  const REGLE = {
    expo: [.97, .98], contraste: [.22, .50], vert: [.15, .28], ombres: [.35, 1], ambre: [.3, 1],
    vignette: [.10, .34], grain: [0, .024], halo: [0, 1], faisceaux: [0, 1], trainee: [0, 1], file: [0, .85]
  };

  const SORTIE = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  // l'image intermédiaire garde le codage de l'écran (sRGB prolongé au-delà de 1) : transparences et bords sont ainsi
  // mélangés exactement comme en dessin direct. lire() la remet en lumière linéaire, sans valeur folle.
  const LIRE = `
    varying vec2 vUv;
    vec3 lire(sampler2D t, vec2 p) {
      vec3 c = texture2D(t, p).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); c = clamp(c, 0., 2.5);
      return c * (c * (c * .305306 + .682171) + .012523); // approché, bien plus rapide que pow
    }`;

  function creer(T, o) {
    const R = o.renderer, gl = R.getContext(), scene = o.scene, cam = o.cam, P = o.projecteurs || [];
    if (!R.capabilities.isWebGL2 || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
    const ech = Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []), lisse = Math.min(4, Math.max(0, ...ech));
    if (lisse < 2) return null; // sans anticrénelage, le trait d'encre serait en escalier : mieux vaut le dessin direct

    let q = 0, L = 1, H = 1, cibles = null, temps = 0, cine = null, image = 0, mort = false, essaye = false, compte = null, lampes = [];
    const regle = JSON.parse(JSON.stringify(REGLE)), v2 = () => new T.Vector2();

    /* ---- petite chaîne de passes : un triangle plein écran ---- */
    const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const toile = new T.Mesh(tri); toile.frustumCulled = false; const sc = new T.Scene(), oeil = new T.Camera(); sc.add(toile); sc.matrixWorldAutoUpdate = false;
    const mats = [], matiere = (nom, uniforms, fragmentShader, plus) => { const m = new T.ShaderMaterial(Object.assign({ name: 'rendu-' + nom, uniforms: uniforms, vertexShader: SORTIE, fragmentShader: fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }, plus)); mats.push(m); return m; };
    const passe = (m, vers) => { toile.material = m; R.setRenderTarget(vers); R.render(sc, oeil); };
    const cible = (l, h, plus) => { const c = new T.WebGLRenderTarget(Math.max(1, Math.round(l)), Math.max(1, Math.round(h)), Object.assign({ type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false }, plus)); return c; };

    // 1. ce qui dépasse le blanc, moyenné pour que les petites ampoules ne scintillent pas
    const mTri = matiere('tri', { tImage: { value: null }, uPas: { value: v2() } }, LIRE + `
      uniform sampler2D tImage; uniform vec2 uPas; vec3 s; float p;
      void prend(vec2 d) { vec3 c = lire(tImage, vUv + d * uPas); float m = max(c.r, max(c.g, c.b)), w = 1. / (1. + m * .35); s += c * smoothstep(1.35, 2.6, m) * w; p += w; }
      void main() { s = vec3(0.); p = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) prend(vec2(float(i), float(j)) * 1.6); gl_FragColor = vec4(s / p, 1.); }`);
    // 2. descente puis remontée de taille en taille : halo rond, chute progressive, plus orangé au large
    const mBas = matiere('descente', { tA: { value: null }, uPas: { value: v2() } }, `
      varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPas; vec3 t(float x, float y) { return texture2D(tA, vUv + vec2(x, y) * uPas).rgb; }
      void main() { gl_FragColor = vec4((t(0., 0.) * 4. + t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) / 8., 1.); }`);
    const mHaut = matiere('remontee', { tA: { value: null }, tB: { value: null }, uPas: { value: v2() }, uA: { value: new T.Vector3() }, uB: { value: new T.Vector3(1, 1, 1) } }, `
      varying vec2 vUv; uniform sampler2D tA, tB; uniform vec2 uPas; uniform vec3 uA, uB; vec3 t(float x, float y) { return texture2D(tB, vUv + vec2(x, y) * uPas).rgb; }
      void main() {
        vec3 b = (t(-1., 0.) + t(1., 0.) + t(0., -1.) + t(0., 1.) + (t(-.5, -.5) + t(.5, -.5) + t(-.5, .5) + t(.5, .5)) * 2.) / 12.;
        gl_FragColor = vec4(texture2D(tA, vUv).rgb * uA + b * uB, 1.);
      }`);
    // 3. traînée horizontale, seulement sur les lumières très fortes
    const mTrait = matiere('trainee', { tA: { value: null }, uPas: { value: 0 }, uSeuil: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D tA; uniform float uPas, uSeuil;
      void main() { vec3 s = vec3(0.); for (int i = -4; i <= 4; i++) { float f = float(i); s += max(texture2D(tA, vUv + vec2(f * uPas, 0.)).rgb - uSeuil, 0.) * exp(-f * f * .14); } gl_FragColor = vec4(s * .21, 1.); }`);

    /* ---- faisceaux : un ruban par projecteur, tourné vers la caméra ; l'épaisseur du cône se calcule, sans marche à pas ---- */
    const SEG = 6, N = Math.min(28, P.length); let rayons = null;
    const mRai = matiere('faisceaux', { tFond: { value: null }, uTaille: { value: v2() }, uNF: { value: v2() }, uT: { value: 0 }, uForce: { value: 1 } }, `
      varying vec3 vB; varying float vZ, vG; uniform sampler2D tFond; uniform vec2 uTaille, uNF; uniform float uT, uForce;
      float h(float n) { return fract(sin(n * 127.1 + vG * 311.7) * 43758.5); }
      float traits(float x) { float i = floor(x), f = fract(x); return smoothstep(.28 + .5 * h(i), 1., 1. - abs(f * 2. - 1.)) * step(.35, h(i + 9.)); } // coups de plume dans le faisceau
      void main() {
        float d = texture2D(tFond, gl_FragCoord.xy / uTaille).r, fond = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x));
        float u = vB.x / vB.y, t = vB.z, corps = max(0., 1. - u * u);
        float a = corps * sqrt(corps) * .55 + traits(u * 4.5 + 20.) * corps * .60;       // cœur doux et traits
        a *= (1. - smoothstep(.25, 1., t)) * smoothstep(0., .015, t) / (.45 + t * 1.6);  // s'éteint avant le terrain
        a *= .86 + .14 * sin(uT * .5 + vG * 40. + t * 5.);                                // l'air bouge un peu
        a *= smoothstep(0., 3., fond - vZ) * smoothstep(9., 34., fond) * smoothstep(5., 16., vZ); // rien devant les joueurs, le but ou la balle
        gl_FragColor = vec4(vec3(1., .80, .50) * a * uForce * .7, 1.);
      }`, {
      vertexShader: `attribute vec4 aDe, aVers; varying vec3 vB; varying float vZ, vG;
        void main() {
          float t = position.y, r = mix(.22, aVers.w, t); vec3 axe = aVers.xyz * aDe.w, p = aDe.xyz + axe * t, v = p - cameraPosition;
          vec3 c = cross(axe, v); p += c / max(1e-4, length(c)) * position.x * r; vec4 m = viewMatrix * vec4(p, 1.);
          vB = vec3(position.x * r, r, t); vZ = -m.z; vG = fract(aDe.x * .137 + aDe.z * .071 + 7.); gl_Position = projectionMatrix * m;
        }`, blending: T.AdditiveBlending, transparent: true, side: T.DoubleSide });
    if (N) {
      const g = new T.InstancedBufferGeometry(), p = [], ix = [], de = [], vers = [];
      for (let i = 0; i <= SEG; i++) { p.push(-1, i / SEG, 0, 1, i / SEG, 0); if (i < SEG) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      for (let i = 0; i < N; i++) { const e = P[Math.floor(i * P.length / N)], l = Math.hypot(e.dx, e.dy, e.dz) || 1, lo = Math.min(38, (e.y - 1) / Math.max(.3, -e.dy / l)); de.push(e.x, e.y, e.z, lo); vers.push(e.dx / l, e.dy / l, e.dz / l, 1.5 + (i * 7 % 5) * .22); }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = N;
      g.setAttribute('aDe', new T.InstancedBufferAttribute(new Float32Array(de), 4)); g.setAttribute('aVers', new T.InstancedBufferAttribute(new Float32Array(vers), 4));
      const m = new T.Mesh(g, mRai); m.frustumCulled = false; rayons = new T.Scene(); rayons.add(m);
    }

    /* ---- dernière passe : réunion et étalonnage ---- */
    const noir = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); noir.needsUpdate = true;
    const U = { tImage: { value: null }, tHalo: { value: noir }, tRai: { value: noir }, tTrait: { value: noir }, uForces: { value: new T.Vector3() }, uG: { value: new T.Vector4() }, uO: { value: new T.Vector4() }, uGrain: { value: v2() }, uCadre: { value: v2() }, uBrut: { value: 0 }, tFond: { value: noir }, uRepro: { value: new T.Matrix4() }, uFile: { value: new T.Vector3() }, uNF: { value: v2() } };
    const mFin = matiere('etalonnage', U, LIRE + `
      uniform sampler2D tImage, tHalo, tRai, tTrait; uniform vec3 uForces; uniform vec4 uG, uO; uniform vec2 uGrain, uCadre, uNF; uniform float uBrut; uniform sampler2D tFond; uniform mat4 uRepro; uniform vec3 uFile; // uG : exposition, contraste, vert, vignette ; uO : ombres, ambre
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 coder(vec3 c) { vec3 a = sqrt(c), b = sqrt(a); return max(.662003 * a + .684122 * b - .323584 * sqrt(b) - .022541 * c, 0.); }
      float fond(vec2 p) { float d = texture2D(tFond, p).r; return smoothstep(uFile.y, uFile.z, uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x))); } // 0 : le sujet, 1 : le décor
      vec3 file(vec3 net) {
        float m = fond(vUv); if (m < .02) return net;
        vec4 a = uRepro * vec4(vec3(vUv, texture2D(tFond, vUv).r) * 2. - 1., 1.); vec2 ve = (vUv - a.xy / a.w * .5 - .5) * uFile.x * m; float l = length(ve); // chemin parcouru depuis l'image d'avant
        if (l < .0015) return net; ve *= min(1., .05 / l);
        float j = h(gl_FragCoord.xy), p = .25; vec3 s = net * p;
        for (int i = 0; i < 8; i++) { vec2 q = clamp(vUv + ve * ((float(i) + j) / 8. - .5), .001, .999); float w = fond(q) + .001; s += min(lire(tImage, q), vec3(2.)) * w; p += w; } // jamais un morceau du sujet dans la traînée
        return mix(net, s / p, smoothstep(.0015, .005, l));
      }
      void main() {
        if (uBrut > .5) { gl_FragColor = vec4(min(texture2D(tImage, vUv).rgb, 1.), 1.); return; }
        vec3 x = min(lire(tImage, vUv), vec3(2.)); if (uFile.x > .001) x = file(x);
        float v = smoothstep(.12, .72, (x.g - max(x.r, x.b)) / (x.g + .002)) * uG.z;          // l'herbe : du vert fluo au vert profond des cartes
        x = mix(x, vec3(x.r + x.g * .145, x.g * .77, x.b * .45), v);
        x = x * uG.x + texture2D(tRai, vUv).rgb * uForces.y;
        vec3 ha = texture2D(tHalo, vUv).rgb * uForces.x + texture2D(tTrait, vUv).rgb * vec3(1., .72, .42) * uForces.z; ha = max(ha - .003, 0.);
        x = x * (1. - .75 * min(1., ha.r)) + ha;                                              // la lumière couvre le bleu du ciel au lieu de virer au violet
        vec3 c = coder(min(x, vec3(1.)));
        c = mix(c, c * c * (3. - 2. * c), uG.y);                                              // courbe franche : ombres plus denses, couleurs plus vives
        float l = dot(c, vec3(.3, .55, .15)), o = 1. - l; o *= o; o *= o;
        c = mix(c, c * vec3(.80, .92, 1.12) + vec3(.006, .014, .050), o * uO.x);               // ombres bleu nuit, jamais bouchées
        c *= mix(vec3(1.), vec3(1.012, 1., .965), smoothstep(.45, 1., l) * uO.y);              // lumières ambre
        vec2 d = (vUv - .5) * uCadre; c *= 1. - uG.w * smoothstep(.30, 1., dot(d, d) * 2.);
        float g = h(gl_FragCoord.xy + uGrain.y); c += (g - .5) * (uGrain.x * (.35 + .65 * (1. - abs(l * 2. - 1.))) + 1. / 255.);
        gl_FragColor = vec4(c, 1.);
      }`);

    /* ---- images intermédiaires ---- */
    function liberer() { if (!cibles) return; const c = cibles; cibles = null; [c.scene, c.rai, c.t1, c.t2].concat(c.bas, c.haut).forEach(x => { if (x) { if (x.depthTexture) x.depthTexture.dispose(); x.dispose(); } }); [U.tHalo, U.tRai, U.tTrait].forEach(u => { u.value = noir; }); U.tImage.value = null; U.tFond.value = noir; suivi = false; }
    function preparer() {
      const avec = q < 2, c = { bas: [], haut: [] }, s = c.scene = cible(L, H, { depthBuffer: true, samples: lisse });
      s.texture.colorSpace = T.SRGBColorSpace; s.isXRRenderTarget = true; // Three.js r160 : les matières gardent le codage de l'écran dans cette cible, donc les mêmes programmes
      if (avec && rayons) { s.depthTexture = new T.DepthTexture(s.width, s.height, T.UnsignedIntType); c.rai = cible(L / 2, H / 2); }
      let l = L / 4, h = H / 4; while (c.bas.length < 5 && Math.min(l, h) >= 6) // au quart de définition : le halo est doux, l'œil n'y perd rien
        { c.bas.push(cible(l, h)); l /= 2; h /= 2; }
      for (let i = 0; i < c.bas.length - 1; i++) c.haut.push(cible(c.bas[i].width, c.bas[i].height));
      if (avec) { c.t1 = cible(L / 8, H / 8); c.t2 = cible(L / 8, H / 8); }
      cibles = c;
    }

    /* ---- matières qui éclairent ---- */
    function recenser() {
      lampes = []; scene.traverse(n => { const m = n.material; if (!m) return; (Array.isArray(m) ? m : [m]).forEach(m => {
        const k = m.userData && m.userData.eclat; if (!(k > 1) || lampes.some(e => e.m === m)) return;
        if (!m.isShaderMaterial && !(m.defines && m.defines.ECLAT)) { m.defines = Object.assign({}, m.defines, { ECLAT: 1 }); m.needsUpdate = true; }
        const u = m.isShaderMaterial && m.uniforms && m.uniforms.uEclat, c = u ? null : m.emissive && m.emissive.getHex() ? m.emissive : m.color; lampes.push({ m: m, u: u, c: c, s: new T.Color() });
      }); });
    }
    const allumer = () => lampes.forEach(e => { const k = Math.min(10, e.m.userData.eclat || 1); if (e.u) { e.v = e.u.value; e.u.value = k; } else if (e.c) { e.s.copy(e.c); e.c.multiplyScalar(k); } });
    const eteindre = () => lampes.forEach(e => { if (e.u) e.u.value = e.v; else if (e.c) e.c.copy(e.s); });

    function direct() { R.setRenderTarget(null); R.render(scene, cam); compte = { calls: R.info.render.calls, tris: R.info.render.triangles }; }

    // du petit halo blanc au grand halo orangé
    const TEINTES = [[.24, .205, .145], [.19, .13, .062], [.13, .070, .024], [.085, .038, .009], [.05, .019, .003]], regard = new T.Vector3();
    // mouvement de la caméra depuis l'image d'avant ; une coupe de plan n'en est pas un
    const vp = new T.Matrix4(), vp0 = new T.Matrix4(), oeil0 = new T.Vector3(), dir0 = new T.Vector3(), dir1 = new T.Vector3(); let suivi = false;
    function bouge(dt, net) {
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); cam.getWorldDirection(dir1); const ok = suivi && !net && dt > .001 && oeil0.distanceTo(cam.position) < 1.5 && dir0.dot(dir1) > .96;
      if (ok) U.uRepro.value.copy(vp).invert().premultiply(vp0); if (net) suivi = false; else if (dt > .001 || !suivi) { vp0.copy(vp); oeil0.copy(cam.position); dir0.copy(dir1); suivi = true; } return ok ? Math.min(2, 1 / 60 / dt) : 0;
    }
    const entre = (n, k) => regle[n][0] + (regle[n][1] - regle[n][0]) * k;

    function dessiner(dt, infos) {
      if (q >= 3 || mort) return direct();
      if (!cibles) preparer(); if (image++ % 30 === 0) recenser();
      const c = cibles, vise = 1 - (infos && infos.plateau || 0); dt = Math.min(.1, dt || 0); temps += dt;
      if (cine === null) cine = vise; cine += (vise - cine) * (1 - Math.exp(-dt * 4.5)); if (Math.abs(vise - cine) < .004) cine = vise;
      const k = infos && infos.net ? vise : cine;
      // faisceaux : jamais quand la caméra plonge vers le terrain
      const pente = cam.getWorldDirection(regard).y, fR = c.rai ? entre('faisceaux', k) * Math.min(1, Math.max(0, (pente + .42) / .3)) : 0, fH = lampes.length ? entre('halo', k) : 0, fT = c.t1 ? entre('trainee', k) * fH : 0;
      const fF = c.scene.depthTexture && !o.calme ? bouge(dt, infos && infos.net) * entre('file', k) * Math.max(0, 1 - (infos && infos.tremble || 0) * 8) : 0, su = Math.min(30, infos && infos.sujet || 8);
      if (c.scene.depthTexture) R.properties.get(c.scene).__ignoreDepthValues = fR <= .01 && fF <= .01; // la profondeur n'est recopiée que si elle sert

      allumer(); try { R.setRenderTarget(c.scene); R.render(scene, cam); } finally { eteindre(); }
      compte = { calls: R.info.render.calls, tris: R.info.render.triangles };

      if (fH > .01) {
        const B = c.bas, A = c.haut, n = B.length; mTri.uniforms.tImage.value = c.scene.texture; mTri.uniforms.uPas.value.set(1 / L, 1 / H); passe(mTri, B[0]);
        for (let i = 1; i < n; i++) { mBas.uniforms.tA.value = B[i - 1].texture; mBas.uniforms.uPas.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); passe(mBas, B[i]); }
        
        for (let i = n - 2; i >= 0; i--) { const b = i === n - 2 ? B[n - 1] : A[i + 1], u = mHaut.uniforms; u.tA.value = B[i].texture; u.tB.value = b.texture; u.uPas.value.set(1 / b.width, 1 / b.height); u.uA.value.fromArray(TEINTES[i]); if (i === n - 2) u.uB.value.fromArray(TEINTES[n - 1]); else u.uB.value.set(1, 1, 1); passe(mHaut, A[i]); }
        U.tHalo.value = A[0].texture;
        if (fT > .01) { const u = mTrait.uniforms; u.tA.value = B[1].texture; u.uPas.value = .011; u.uSeuil.value = .55; passe(mTrait, c.t1); u.tA.value = c.t1.texture; u.uPas.value = .037; u.uSeuil.value = 0; passe(mTrait, c.t2); U.tTrait.value = c.t2.texture; }
      }
      if (fR > .01) { const u = mRai.uniforms; u.tFond.value = c.scene.depthTexture; u.uTaille.value.set(c.rai.width, c.rai.height); u.uNF.value.set(cam.near, cam.far); u.uT.value = o.calme ? 0 : temps; R.setRenderTarget(c.rai); R.render(rayons, cam); U.tRai.value = c.rai.texture; }

      U.tFond.value = fF > .01 ? c.scene.depthTexture : noir; U.uFile.value.set(fF > .01 ? fF * 1.6 : 0, su * 1.35 + 1.5, su * 2.2 + 6); U.uNF.value.set(cam.near, cam.far);
      U.tImage.value = c.scene.texture; U.uForces.value.set(fH > .01 ? fH : 0, fR > .01 ? fR : 0, fT > .01 ? fT : 0);
      U.uG.value.set(entre('expo', k), entre('contraste', k), entre('vert', k), entre('vignette', k)); U.uO.value.set(entre('ombres', k), entre('ambre', k), 0, 0);
      U.uGrain.value.set(o.calme ? 0 : entre('grain', k), o.calme ? 0 : Math.floor(temps * 18) % 64 * 17.3); U.uCadre.value.set(L < H ? .85 : 1, L < H ? 1 : .85);
      passe(mFin, null);

      if (!essaye && image > 1) { // un téléphone qui refuse un de ces programmes repasse au dessin direct
        essaye = true; if (R.info.programs.some(p => /^rendu-/.test(p.name) && p.diagnostics && !p.diagnostics.runnable)) { mort = true; liberer(); direct(); }
      }
    }
    R.domElement.addEventListener('webglcontextlost', () => { liberer(); essaye = false; image = 0; });
    recenser();

    return {
      dessiner: dessiner, direct: direct, liberer: liberer, regle: regle, infos: () => compte || { calls: 0, tris: 0 },
      taille(w, h, d) { const l = Math.max(1, Math.floor(w * d)), t = Math.max(1, Math.floor(h * d)); if (l === L && t === H) return; L = l; H = t; liberer(); },
      niveau(n) { if (n === q) return; q = n; liberer(); },
      brut(b) { U.uBrut.value = b ? 1 : 0; }, // essais : l'image intermédiaire telle quelle
      get actif() { return q < 3 && !mort; }, get cibles() { return cibles; }
    };
  }
  S.Rendu = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
