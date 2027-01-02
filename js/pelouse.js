/* =====================================================================
   SHUKIK : la pelouse à l'encre (herbe, tonte, usure, craie, ombres franches, touffes, lustre).

   Une seule image de brins : rouge = ton (0 encre, .5 couleur de base, 1 brin en pleine lumière),
   vert = penchant du brin (0 à gauche, 1 à droite). Le shader en tire trois tons, un peu de
   relief, ronge la craie et découpe le bord des ombres.

   Herbe arrosée : les traînées des projecteurs et des panneaux sont calculées point par point
   d'après la place des lampes (aucun deuxième rendu), cassées par le penchant des brins, et
   seulement dans les plans de cinéma.

   S.Pelouse.creer(THREE, { cv, seeded, W, L, D, ZW, ZF, MX, MZ, scene })
     -> { craie, encrer(materiau, fond), projecteurs([{x, y, z}]), maj(cam, plateau 0..1),
          voir(oui), densite(0..1), niveau(0 tout .. 3 au plus léger) }
   plateau = 1 : vue du dessus, dessin adouci et lignes pleines pour que les cases se lisent.
   ===================================================================== */
(function (S) {
  'use strict';
  const NP = 6; // traînées calculées à la fois : les lampes les plus en face de la caméra

  // brins en plumes, du plus sombre au plus clair ; l'image se répète sans couture
  function brins(g, w, h, R) {
    g.fillStyle = 'rgb(104,128,0)'; g.fillRect(0, 0, w, h);
    const plume = (x, y, l, e, d, c, sens) => {
      const x1 = x + d, y1 = y - l * sens, mx = x + d * .25, my = y - l * .55 * sens; g.fillStyle = 'rgb(' + c + ',' + Math.round(128 + 120 * Math.max(-1, Math.min(1, d / 22))) + ',0)';
      const ax = x < 40 ? w : x > w - 40 ? -w : 0, by = y < 64 ? h : y > h - 64 ? -h : 0;
      for (let i = 0; i < 4; i++) {
        if (i & 1 && !ax || i & 2 && !by) continue; const a = i & 1 ? ax : 0, b = i & 2 ? by : 0;
        g.beginPath(); g.moveTo(x - e + a, y + b); g.quadraticCurveTo(mx - e * .7 + a, my + b, x1 + a, y1 + b); g.quadraticCurveTo(mx + e * .9 + a, my + b, x + e + a, y + b); g.fill();
      }
    };
    const N = 15000; for (let i = 0; i < N; i++) {
      const k = i / N, q = R(), x = R() * w, y = R() * h, l = 16 + R() * 34, e = 1 + R() * 1.5, d = (R() + R() - 1) * 30, s = R() < .5 ? 1 : -1;
      if (q < .30) plume(x, y, l * 1.1, e * 1.2, d, k < .5 ? 6 : 30, s);
      else if (q < .60) plume(x, y, l, e, d, 122, s);
      else if (q < .82) plume(x, y, l, e, d, 158, s);
      else { plume(x + 1.2, y + 1.5, l, e, d, 16, s); plume(x, y, l, e * .8, d, q > .95 ? 255 : 208, s); }
    }
  }
  function touffes(g, w, h, R) { // quatre touffes sur fond transparent
    const B = w / 4; for (let c = 0; c < 4; c++) for (let p = 0; p < 2; p++) { // l'ombre derrière, les brins clairs devant
      const n = 17 + p * 4; for (let i = 0; i < n; i++) {
        const k = i / (n - 1) - .5, x = c * B + B / 2 + k * B * .62 + (R() - .5) * 10, l = h * (.34 + R() * .56) * (1 - Math.abs(k) * .5) * (p ? .86 : 1), d = (k * 1.1 + R() - .5) * B * .22, e = 2.1 + R() * 1.7;
        const b = m => { g.beginPath(); g.moveTo(x - e - m, h + 2); g.quadraticCurveTo(x + d * .2 - e * .8 - m, h - l * .55, x + d, h - l - m * 2); g.quadraticCurveTo(x + d * .2 + e + m, h - l * .55, x + e + m, h + 2); g.fill(); };
        const q = R(); g.fillStyle = '#080808'; b(p ? 1 : 1.5); g.fillStyle = p ? (q > .78 ? '#f0f0f0' : q > .4 ? '#a8a8a8' : '#7a7a7a') : (q > .4 ? '#5c5c5c' : '#303030'); b(0);
      }
    }
  }

  function creer(T, o) {
    const W = o.W, L = o.L, D = o.D, gris = t => { t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; };
    let moyenne = .5;
    const grain = gris(o.cv(1024, 1024, (g, w, h) => {
      brins(g, w, h, o.seeded(77)); const c = document.createElement('canvas'); c.width = c.height = 16; const k = c.getContext('2d'); k.drawImage(g.canvas, 0, 0, 16, 16);
      const d = k.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]; moyenne = s / 256 / 255;
    }, { repeat: true }));
    const taches = gris(o.cv(128, 128, (g, w, h) => {
      const R = o.seeded(9); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h, r = 8 + R() * 22, c = R() < .5 ? '0,0,0' : '255,255,255'; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a * w, Y = y + b * h, f = g.createRadialGradient(X, Y, 0, X, Y, r); f.addColorStop(0, 'rgba(' + c + ',.30)'); f.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = f; g.fillRect(X - r, Y - r, r * 2, r * 2); } }
    }, { repeat: true }));
    const proj = []; for (let i = 0; i < NP; i++) proj.push(new T.Vector4(0, 31, 0, 0));
    const U = { uGrain: { value: grain }, uTaches: { value: taches }, uPlateau: { value: 0 }, uMoy: { value: moyenne }, uT: { value: new T.Vector4(L, D, W, o.ZW) }, uZF: { value: o.ZF }, uProj: { value: proj }, uLustre: { value: 0 }, uTravers: { value: 0 }, uBord: { value: new T.Vector2(W / 2 + o.MX, L / 2 + o.MZ) } };
    const lin = h => { const c = new T.Color(h); return 'vec3(' + [c.r, c.g, c.b].map(v => v.toFixed(4)).join(',') + ')'; };
    const COMMUN = `
      uniform float uPlateau, uZF, uLustre, uTravers; uniform vec4 uT; uniform vec4 uProj[${NP}]; uniform vec2 uBord;
      vec3 gazon(vec2 p, float d, float t, float cote) { // tonte en damier (il suit les cases) ; au cinéma, des bandes dont le contraste dépend du regard
        float b = t * (1. - uPlateau), f = (p.y + uT.x * .5) / uT.y; f = mix(f * 2. + b * .55, f + step(p.x, 0.), uPlateau);
        float k = smoothstep(.48, .52, abs(fract(f * .5 + .25) * 2. - 1.) + b * .12); k = mix(.5 + (k - .5) * mix(.45, .95, cote), k, uPlateau);
        vec3 pres = mix(${lin('#245c13')}, ${lin('#3a7c1a')}, k), loin = mix(${lin('#508417')}, ${lin('#719a22')}, k);
        return mix(mix(pres, loin, smoothstep(2., 26., d)), mix(${lin('#2a731f')}, ${lin('#42922a')}, k), uPlateau);
      }
      vec3 tons(vec3 c, float t) { // trois tons : encre, base, lumière
        return t < .5 ? mix(c * vec3(.05, .11, .10), c, smoothstep(.04, .46, t)) : mix(c, min(c * vec3(2.0, 1.72, 1.35) + vec3(.02, .025, .0), vec3(1.)), smoothstep(.54, 1., t));
      }
      // herbe mouillée : x = projecteurs, y = panneaux bleus, z = panneaux rouges. P au sol, v vers l'oeil, pen : penchant du brin
      vec3 lustre(vec3 P, vec3 v, float pen) {
        vec2 av = normalize(v.xz + 1e-4), co = vec2(-av.y, av.x); float s = 0.;
        for (int i = 0; i < ${NP}; i++) {
          vec3 h = v + normalize(uProj[i].xyz - P); vec2 t = h.xz / max(h.y, .05); // l'inclinaison qu'il faudrait au brin pour renvoyer la lampe
          float a = dot(t, co) + pen, b = dot(t, av); s += uProj[i].w * exp(-min(a * a * 300. + b * b * 2.6, 20.));
        }
        vec3 r = vec3(-v.x, max(v.y, .01), -v.z); r.xz += co * pen * .5; // le rayon renvoyé touche-t-il les panneaux du bord ?
        vec2 q = (uBord * sign(r.xz) - P.xz) / (sign(r.xz) * max(abs(r.xz), vec2(1e-3))); float k = max(0., min(q.x, q.y)), y = r.y * k, fl = .30 + .025 * k;
        vec2 m = P.xz + r.xz * k; float u = q.x < q.y ? m.y : m.x, ro = smoothstep(.30, .42, abs(fract(u / 20. + .12) - .5));
        float pa = (1. - smoothstep(1.25 - fl, 1.25 + fl, y)) * smoothstep(-.1, .5, y); float fr = .07 + .93 * pow(1. - min(v.y, 1.), 3.); // plus le regard rase l'herbe, plus elle brille
        return vec3(min(s, 1.4), pa * (1. - ro), pa * ro) * fr * uLustre;
      }
      // contre-jour : la lampe est derrière le brin, sa lumière le traverse. v vers l'oeil
      float travers(vec3 P, vec3 v) { float s = 0.; for (int i = 0; i < ${NP}; i++) s += uProj[i].w * smoothstep(.25, .85, dot(-v, normalize(uProj[i].xyz - P))); return min(s * .8, 1.) * uTravers; }
      const vec3 cLampe = ${lin('#ffe2ae')}, cBleu = ${lin('#3f78ff')}, cRouge = ${lin('#ff3a34')};`;
    const ENTETE = 'varying vec3 vSol; varying vec2 vBord; uniform sampler2D uGrain, uTaches; uniform float uMoy;\n' + COMMUN + `
      float usure(vec2 p, float n) { // herbe fatiguée : devant les buts, au point de penalty, au rond central
        vec2 a = vec2(p.x, uT.x * .5 - abs(p.y)); float k = max(max(1. - length(a - vec2(0., .9)) / 3.4, .8 - length((a - vec2(0., 3.6)) * vec2(1., .8)) / 1.7), .9 - length(p) / 2.3);
        return smoothstep(.10, .62, k + (n - .5) * 1.1);
      }\n`;
    // fond : 'herbe' (le sol), 'peint' (zones de couleur), 'craie' (lignes)
    function encrer(m, fond) {
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = 'varying vec3 vSol; varying vec2 vBord;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSol = (modelMatrix * vec4(position, 1.)).xyz; vBord = uv;');
        s.fragmentShader = ENTETE + s.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          float dS = distance(vSol, cameraPosition), ta = texture2D(uTaches, vSol.xz * .045).r, tb = texture2D(uTaches, vSol.zx * .21).r; vec3 oeil = (cameraPosition - vSol) / dS;
          vec2 uvG = vSol.xz * vec2(.46, .40); vec4 g1 = texture2D(uGrain, uvG);
          ${fond === 'craie' ? '' : 'if (dS < 12. && uPlateau < .5) g1 = mix(texture2D(uGrain, uvG - oeil.xz / max(oeil.y, .28) * (g1.r - .6) * .028), g1, smoothstep(8., 12., dS));'} // relief : les brins clairs passent devant
          float g2 = texture2D(uGrain, vSol.xz * vec2(.105, .078) + .37).r; // la grande maille prend le relais au loin
          float tg = clamp(.5 + (mix(g1.r, g2, mix(smoothstep(6., 20., dS) * .72, .80, uPlateau)) - uMoy) * mix(1.5, 1.25, uPlateau), 0., 1.);
          float te = mix(.5, tg, mix(1., .62, uPlateau)), us = usure(vSol.xz, tb) * mix(1., .30, uPlateau);
          ${fond === 'herbe' ? `vec3 ga = gazon(vSol.xz, dS, ta - .5 + (tg - .5) * .35, abs(oeil.z)); ga = mix(ga, mix(${lin('#8a8a34')}, ${lin('#6b5a2c')}, smoothstep(.4, 1., us)), us * .42);
               diffuseColor.rgb = tons(ga, te - us * .10) * (.66 + .46 * ta + .22 * tb) * mix(mix(.66, 1., smoothstep(.5, 8., dS)), 1., uPlateau);`
            : fond === 'peint' ? 'diffuseColor.rgb = mix(diffuseColor.rgb, tons(diffuseColor.rgb, mix(.5, te, .8)), .9) * mix(.80 + .25 * ta, 1., uPlateau); diffuseColor.a *= mix(smoothstep(.10 + .22 * us, .34 + .30 * us, te), 1., .35 - .25 * us);'
            : `float bo = abs(vBord.y * 2. - 1.), se = .20 + .34 * bo * bo * bo + .34 * (ta - .40) + .22 * (tb - .5) + .16 * us;
               diffuseColor.a = mix(smoothstep(se - .07, se + .07, tg), 1., uPlateau * .85); diffuseColor.rgb *= mix((.74 + .26 * smoothstep(.3, .7, tg)) * vec3(1., .985, .94), vec3(1.), uPlateau);`}`)
          .replace('#include <opaque_fragment>', `
          float nl = max(.05, dot(normal, directionalLights[0].direction)); // part de soleil reçue, quelle que soit la force de la lampe
          float lu = dot(reflectedLight.directDiffuse, vec3(1.)) * 3.14159 / max(.001, dot(diffuseColor.rgb * directionalLights[0].color, vec3(1.)) * nl);
          float om = smoothstep(.40, .60, lu + (tg - .5) * mix(.75, .25, uPlateau)); // le bord de l'ombre suit les brins
          outgoingLight = diffuseColor.rgb * ${fond === 'herbe' ? '1.10' : '1.0'} * mix(mix(vec3(.10, .17, .20), vec3(.26, .36, .40), uPlateau), vec3(1.), om);
          ${fond === 'craie' ? '' : `if (uLustre > .01) {
            float pr = smoothstep(16., 3., dS); vec3 lb = lustre(vSol, oeil, (g1.g - .5) * .15 * pr + (tb - .5) * .05);
            lb *= mix(.55, smoothstep(.42, .95, te) * 1.9, .35 + .6 * pr) * (.55 + .9 * ta) * mix(.35, 1., om); // seuls les brins levés accrochent la lumière
            outgoingLight += (cLampe * lb.x * 2.7 + cBleu * lb.y * .6 + cRouge * lb.z * .7) * (.15 + 2.4 * diffuseColor.rgb);
          }`}
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'pelouse-' + fond; return m;
    }

    const gw = W + 2 * o.MX + 4, gl = L + 2 * o.MZ + 8 * D;
    const sol = new T.Mesh(new T.PlaneGeometry(gw, gl).rotateX(-Math.PI / 2), encrer(new T.MeshLambertMaterial(), 'herbe')); sol.receiveShadow = true; o.scene.add(sol);
    const craie = encrer(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'craie');

    /* touffes dressées : un tapis qui suit la caméra, chaque touffe garde sa place au sol */
    const NT = 5200, B = 21, tt = gris(o.cv(1024, 128, (g, w, h) => touffes(g, w, h, o.seeded(5)))), R = o.seeded(808), pl = [];
    for (let i = 0; i < NT; i++) pl.push(R() * B, R() * B, R());
    const tg = new T.InstancedBufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]);
    tg.setAttribute('aPlace', new T.InstancedBufferAttribute(new Float32Array(pl), 3)); tg.instanceCount = NT;
    const centre = new T.Vector2(), devant = new T.Vector3();
    const tm = new T.ShaderMaterial({
      uniforms: Object.assign({ uTouffes: { value: tt }, uCentre: { value: centre } }, U), side: T.DoubleSide,
      vertexShader: `attribute vec3 aPlace; uniform vec2 uCentre; varying vec2 vUv; varying vec3 vC, vLu; varying float vF, vTr; ${COMMUN}
        void main() {
          vec2 p = uCentre + mod(aPlace.xy - uCentre, ${B.toFixed(1)}) - ${(B / 2).toFixed(1)}; vec3 P = vec3(p.x, 0., p.y); float d = distance(cameraPosition, P), r = fract(aPlace.z * 37.7);
          float k = smoothstep(17., 9., d) * smoothstep(.6, 4., d) * (.55 + .6 * r);
          vec2 v = normalize(cameraPosition.xz - p + 1e-4), dr = vec2(v.y, -v.x);
          vec3 q = P + vec3(dr.x, 0., dr.y) * position.x * .30 * k * (aPlace.z > .5 ? 1. : -1.) + vec3(0., position.y * .088 * k - .006, 0.);
          vUv = vec2((position.x + .5 + floor(aPlace.z * 3.999)) / 4., position.y);
          vec3 b = gazon(p, d, 0., abs(v.y)) * (.85 + .35 * r); vec2 a = abs(p); // dans les zones peintes, l'herbe est peinte aussi
          if (a.x < uT.z * .5 && a.y < uT.x * .5 && a.y > uT.x * .5 - uZF * uT.y) b = mix(b, ${lin('#c79a1e')}, .34);
          if (a.x < uT.w * .5 && a.y < uT.x * .5 && a.y > uT.x * .5 - uT.y) b = ${lin('#b00f17')};
          vC = b; vF = smoothstep(4., 12., d); vLu = vec3(0.); vTr = uTravers > .01 ? travers(P, normalize(cameraPosition - P)) * (.6 + .6 * r) : 0.;
          if (uLustre > .01) { vec3 lb = lustre(P, normalize(cameraPosition - P), (r - .5) * .10); vLu = (cLampe * lb.x * 1.5 + cBleu * lb.y * .6 + cRouge * lb.z * .6) * (.15 + 2.4 * b); }
          gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
        }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC, vLu; varying float vF, vTr; uniform sampler2D uTouffes; ${COMMUN}
        void main() {
          vec4 c = texture2D(uTouffes, vUv); if (c.a < .5) discard;
          float t = .10 + c.r * (.55 + .40 * smoothstep(0., .6, vUv.y)); gl_FragColor = vec4(tons(vC, mix(t, .38 + .26 * c.r, vF)) // au loin, les touffes se fondent dans le sol
            + vLu * smoothstep(.3, .9, c.r) + vC * vec3(4.6, 3.6, .9) * vTr * smoothstep(.15, .95, vUv.y) * smoothstep(.12, .6, c.r), 1.); // la pointe du brin s'allume, le trait d'encre reste
          #include <colorspace_fragment>
        }`
    });
    const tapis = new T.Mesh(tg, tm); tapis.frustumCulled = false; tapis.visible = false; o.scene.add(tapis);

    const lampes = [], ordre = []; let dens = 1, niv = 0; const compter = () => { tg.instanceCount = Math.round(NT * dens * [1, .8, .7, .5][niv]); };
    return {
      craie: craie, encrer: encrer, voir(v) { tapis.visible = v; }, densite(k) { dens = k; compter(); },
      niveau(q) { niv = Math.max(0, Math.min(3, q | 0)); compter(); }, // à partir de 2 : plus de lustre, moins de touffes
      projecteurs(liste) { lampes.length = ordre.length = 0; (liste || []).forEach(l => { const e = { l: l, w: 0 }; lampes.push(e); ordre.push(e); }); },
      maj(cam, plateau) {
        U.uPlateau.value = plateau; cam.getWorldDirection(devant); devant.y = 0; if (devant.lengthSq() > 1e-6) devant.normalize(); centre.set(cam.position.x + devant.x * 8.5, cam.position.z + devant.z * 8.5);
        const on = lampes.length > 0 && niv < 2 && plateau < 1; U.uLustre.value = U.uTravers.value = on ? 1 - plateau : 0; if (!on) return;
        lampes.forEach(e => { const x = e.l.x - cam.position.x, z = e.l.z - cam.position.z; e.w = (x * devant.x + z * devant.z) / (Math.hypot(x, z) || 1); }); // 1 : droit devant
        ordre.sort((a, b) => b.w - a.w); const reste = Math.max(.15, ordre[NP] ? ordre[NP].w : 0); // la septième compte pour zéro : aucune traînée n'apparaît d'un coup
        for (let i = 0; i < NP; i++) { const e = ordre[i]; if (e) proj[i].set(e.l.x, e.l.y, e.l.z, Math.max(0, Math.min(1, (e.w - reste) * 7))); else proj[i].w = 0; }
      }
    };
  }
  S.Pelouse = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
