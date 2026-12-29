/* =====================================================================
   SHUKIK : la pelouse à l'encre (herbe, tonte, craie, ombres franches, touffes).

   Une seule texture de brins, en gris : 0 = encre, .5 = couleur de base, 1 = brin en pleine
   lumière. Le shader en tire trois tons, ronge la craie et découpe le bord des ombres.

   S.Pelouse.creer(THREE, { cv, seeded, W, L, D, ZW, ZF, MX, MZ, scene })
     -> { craie, encrer(materiau, fond), maj(cam, plateau 0..1), voir(oui), densite(0..1) }
   plateau = 1 : vue du dessus, dessin adouci et lignes pleines pour que les cases se lisent.
   ===================================================================== */
(function (S) {
  'use strict';

  // brins en plumes, du plus sombre au plus clair ; l'image se répète sans couture
  function brins(g, w, h, R) {
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    const plume = (x, y, l, e, d, c) => {
      const x1 = x + d, y1 = y - l, mx = x + d * .25, my = y - l * .55; g.fillStyle = c;
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const a = ox * w, b = oy * h; if (x + a < -90 || x + a > w + 90 || y + b < -10 || y1 + b > h + 10) continue;
        g.beginPath(); g.moveTo(x - e + a, y + b); g.quadraticCurveTo(mx - e * .7 + a, my + b, x1 + a, y1 + b); g.quadraticCurveTo(mx + e * .9 + a, my + b, x + e + a, y + b); g.fill();
      }
    };
    const N = 9000; for (let i = 0; i < N; i++) {
      const k = i / N, q = R(), x = R() * w, y = R() * h, l = 26 + R() * 52, e = 1.6 + R() * 2.6, d = (R() - .5) * 34;
      if (q < .30) plume(x, y, l * 1.1, e * 1.25, d, k < .5 ? '#060606' : '#1c1c1c');
      else if (q < .62) plume(x, y, l, e, d, '#7d7d7d');
      else if (q < .82) plume(x, y, l, e, d, '#a2a2a2');
      else { plume(x + 1.6, y + 2, l, e, d, '#101010'); plume(x, y, l, e * .8, d, q > .94 ? '#ffffff' : '#d8d8d8'); }
    }
  }
  function touffes(g, w, h, R) { // quatre touffes sur fond transparent
    g.clearRect(0, 0, w, h);
    for (let c = 0; c < 4; c++) for (let p = 0; p < 2; p++) {
      const n = 15; for (let i = 0; i < n; i++) {
        const k = i / (n - 1) - .5, x = c * 128 + 64 + k * 50 + (R() - .5) * 8, l = (52 + R() * 62) * (1 - Math.abs(k) * .7) * (p ? .85 : 1), d = k * 62 + (R() - .5) * 20, e = 3 + R() * 2.4, y = h;
        const b = m => { g.beginPath(); g.moveTo(x - e - m, y + 2); g.quadraticCurveTo(x + d * .2 - e * .8 - m, y - l * .55, x + d, y - l - m * 2); g.quadraticCurveTo(x + d * .2 + e + m, y - l * .55, x + e + m, y + 2); g.fill(); };
        const q = R(); g.fillStyle = '#080808'; b(p ? 1.4 : 2.2); g.fillStyle = p ? (q > .7 ? '#f4f4f4' : q > .35 ? '#b4b4b4' : '#808080') : (q > .4 ? '#6a6a6a' : '#363636'); b(0);
      }
    }
  }

  function creer(T, o) {
    const W = o.W, L = o.L, D = o.D, gris = (t, f) => { t.colorSpace = T.NoColorSpace; if (f) t.minFilter = f; t.needsUpdate = true; return t; };
    let moyenne = .5;
    const grain = gris(o.cv(1024, 1024, (g, w, h) => {
      brins(g, w, h, o.seeded(77)); const c = document.createElement('canvas'); c.width = c.height = 16; const k = c.getContext('2d'); k.drawImage(g.canvas, 0, 0, 16, 16);
      const d = k.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]; moyenne = s / 256 / 255;
    }, { repeat: true }));
    const taches = gris(o.cv(128, 128, (g, w, h) => {
      const R = o.seeded(9); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h, r = 8 + R() * 22, c = R() < .5 ? '0,0,0' : '255,255,255'; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a * w, Y = y + b * h, f = g.createRadialGradient(X, Y, 0, X, Y, r); f.addColorStop(0, 'rgba(' + c + ',.30)'); f.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = f; g.fillRect(X - r, Y - r, r * 2, r * 2); } }
    }, { repeat: true }));
    const U = { uGrain: { value: grain }, uTaches: { value: taches }, uPlateau: { value: 0 }, uMoy: { value: moyenne }, uT: { value: new T.Vector4(L, D, W, o.ZW) }, uZF: { value: o.ZF } };
    const lin = h => { const c = new T.Color(h); return 'vec3(' + [c.r, c.g, c.b].map(v => v.toFixed(4)).join(',') + ')'; };
    const COMMUN = `
      uniform sampler2D uGrain, uTaches; uniform float uPlateau, uMoy, uZF; uniform vec4 uT;
      vec3 gazon(vec2 p, float d, float ta) { // tonte en damier (elle suit les cases), vert profond de près, jaune-vert au loin
        float b = (ta - .5) * .5 * (1. - uPlateau), k = mod(floor((p.y + b + uT.x * .5) / uT.y) + step(p.x + b, 0.), 2.);
        vec3 c = mix(${lin('#378a22')}, ${lin('#55aa2b')}, k);
        vec3 pres = mix(${lin('#23761f')}, ${lin('#379526')}, k), loin = mix(${lin('#6aa61f')}, ${lin('#90c02a')}, k);
        return mix(mix(pres, loin, smoothstep(3., 24., d)), c, uPlateau);
      }
      vec3 tons(vec3 c, float t) { // trois tons : encre, base, lumière
        return t < .5 ? mix(c * vec3(.05, .13, .10), c, smoothstep(.04, .46, t)) : mix(c, min(c * vec3(2.1, 1.65, 1.2) + vec3(.03, .04, .0), vec3(1.)), smoothstep(.54, 1., t));
      }`;
    // fond : 'herbe' (le sol), 'peint' (zones de couleur), 'craie' (lignes)
    function encrer(m, fond) {
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = 'varying vec3 vSol; varying vec2 vBord;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSol = (modelMatrix * vec4(position, 1.)).xyz; vBord = uv;');
        s.fragmentShader = 'varying vec3 vSol; varying vec2 vBord;' + COMMUN + '\n' + s.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          float dS = distance(vSol, cameraPosition), ta = texture2D(uTaches, vSol.xz * .045).r;
          float g1 = texture2D(uGrain, vSol.xz * vec2(.36, .30)).r, g2 = texture2D(uGrain, vSol.xz * vec2(.115, .085) + .37).r; // la grande maille prend le relais au loin
          float tg = clamp(.5 + (mix(g1, g2, mix(smoothstep(7., 20., dS) * .75, .85, uPlateau)) - uMoy) * 1.35, 0., 1.);
          float te = mix(.5, tg, mix(1., .80, uPlateau));
          ${fond === 'herbe' ? 'diffuseColor.rgb = tons(gazon(vSol.xz, dS, ta), te) * (.86 + .28 * ta);'
            : fond === 'peint' ? 'diffuseColor.rgb = mix(diffuseColor.rgb, tons(diffuseColor.rgb, mix(.5, te, .8)), .9); diffuseColor.a *= mix(smoothstep(.10, .34, te), 1., .35);'
            : `float bo = abs(vBord.y * 2. - 1.), se = .20 + .34 * bo * bo * bo + .34 * (ta - .40);
               diffuseColor.a = mix(smoothstep(se - .07, se + .07, tg), 1., uPlateau * .85); diffuseColor.rgb *= mix(.80 + .2 * smoothstep(.3, .7, tg), 1., uPlateau);`}`)
          .replace('#include <opaque_fragment>', `
          float lu = dot(reflectedLight.directDiffuse, vec3(1.)) / max(.001, dot(diffuseColor.rgb, vec3(1.))) / .80;
          float om = smoothstep(.40, .60, lu + (tg - .5) * mix(.75, .25, uPlateau)); // le bord de l'ombre suit les brins
          outgoingLight = diffuseColor.rgb * ${fond === 'herbe' ? '1.12' : '1.0'} * mix(mix(vec3(.13, .24, .30), vec3(.26, .36, .42), uPlateau), vec3(1.), om);
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'pelouse-' + fond; return m;
    }

    const gw = W + 2 * o.MX + 4, gl = L + 2 * o.MZ + 8 * D;
    const sol = new T.Mesh(new T.PlaneGeometry(gw, gl).rotateX(-Math.PI / 2), encrer(new T.MeshLambertMaterial(), 'herbe')); sol.receiveShadow = true; o.scene.add(sol);
    const craie = encrer(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'craie');

    /* touffes dressées : un tapis qui suit la caméra, chaque touffe garde sa place au sol */
    const NT = 3200, B = 27, tt = gris(o.cv(512, 128, (g, w, h) => touffes(g, w, h, o.seeded(5)))), R = o.seeded(808), pl = [];
    for (let i = 0; i < NT; i++) pl.push(R() * B, R() * B, R());
    const tg = new T.InstancedBufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]);
    tg.setAttribute('aPlace', new T.InstancedBufferAttribute(new Float32Array(pl), 3)); tg.instanceCount = NT;
    const centre = new T.Vector2(), devant = new T.Vector3();
    const tm = new T.ShaderMaterial({
      uniforms: Object.assign({ uTouffes: { value: tt }, uCentre: { value: centre } }, U), side: T.DoubleSide,
      vertexShader: `attribute vec3 aPlace; uniform vec2 uCentre; varying vec2 vUv; varying vec3 vP; varying float vR;
        void main() {
          vec2 p = uCentre + mod(aPlace.xy - uCentre, ${B.toFixed(1)}) - ${(B / 2).toFixed(1)}; float d = distance(cameraPosition, vec3(p.x, 0., p.y)), r = fract(aPlace.z * 37.7);
          float k = smoothstep(19., 11., d) * smoothstep(.6, 5., d) * (.55 + .75 * r);
          vec2 v = normalize(cameraPosition.xz - p + 1e-4), dr = vec2(v.y, -v.x);
          vec3 q = vec3(p.x, 0., p.y) + vec3(dr.x, 0., dr.y) * position.x * .27 * k * (aPlace.z > .5 ? 1. : -1.) + vec3(0., position.y * .125 * k - .008, 0.);
          vUv = vec2((position.x + .5 + floor(aPlace.z * 3.999)) / 4., position.y); vP = vec3(p.x, d, p.y); vR = r; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
        }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vP; varying float vR; uniform sampler2D uTouffes; ${COMMUN}
        void main() {
          vec4 c = texture2D(uTouffes, vUv); if (c.a < .5) discard;
          vec3 b = gazon(vP.xz, vP.y, .5); vec2 a = abs(vP.xz); // dans les zones peintes, l'herbe est peinte aussi
          if (a.x < uT.z * .5 && a.y < uT.x * .5 && a.y > uT.x * .5 - uZF * uT.y) b = mix(b, ${lin('#d9a920')}, .38);
          if (a.x < uT.w * .5 && a.y < uT.x * .5 && a.y > uT.x * .5 - uT.y) b = ${lin('#c01018')};
          gl_FragColor = vec4(tons(b, .10 + c.r * (.62 + .38 * smoothstep(0., .5, vUv.y))) * (.95 + .35 * vR), 1.);
          #include <colorspace_fragment>
        }`
    });
    const tapis = new T.Mesh(tg, tm); tapis.frustumCulled = false; tapis.visible = false; o.scene.add(tapis);

    return {
      craie: craie, encrer: encrer, voir(v) { tapis.visible = v; }, densite(k) { tg.instanceCount = Math.round(NT * k); },
      maj(cam, plateau) { U.uPlateau.value = plateau; cam.getWorldDirection(devant); devant.y = 0; if (devant.lengthSq() > 1e-6) devant.normalize(); centre.set(cam.position.x + devant.x * 10.5, cam.position.z + devant.z * 10.5); }
    };
  }
  S.Pelouse = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
