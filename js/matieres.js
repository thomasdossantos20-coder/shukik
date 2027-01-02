/* =====================================================================
   SHUKIK : les matières des objets. Cuir du ballon, poteaux laqués, filet noué, résine des dés,
   tissu des drapeaux, or de la coupe, acier du sifflet, carton des cartons. Aucune image chargée.
   Tout est éclairé comme les joueurs (js/encre.js) : deux ou trois tons francs, hachures à la limite
   de l'ombre, reflets découpés en taches. Les dessins sont calculés au pixel : nets de très près,
   fondus au loin.

   S.Matieres.creer(THREE, { renderer, cv, seeded, ramp }) -> {
     cuir(), laque(), metal(teinte, o), resine(fond, point), tissu(couleur, damier), carton(), filet()   matières
     geoDe(rayon), geoCarte(l, h, e, r), geoSifflet(Geo)                                               formes
     stade     le stade vu depuis la pelouse, flouté par PMREM : réservé à ces matières
     niveau(q) 0 à 2 : tout (2 : sans reflets du stade) ; 3 : sans grain ni salissures non plus
   }
   Limite : rien ne dépasse 1 en linéaire, sauf le cœur des éclats (1,5 au plus) : le halo ne prend qu'eux.
   ===================================================================== */
(function (S) {
  'use strict';
  const TAU = Math.PI * 2;

  /* ---------- le grain : R et G = pente du cuir, B = taches, A = éraflures ; se répète sans couture ---------- */
  function grain(T, seeded) {
    const N = 256, R = seeded(3131), d = new Uint8Array(N * N * 4), h = new Float32Array(N * N), tache = new Float32Array(N * N), raye = new Uint8Array(N * N);
    const bruit = (n, k, f) => { // bruit lissé, n cases par côté
      const g = new Float32Array(n * n), s = N / n; for (let i = 0; i < g.length; i++) g[i] = R();
      for (let y = 0; y < N; y++) { const b = y / s, j = b | 0, v = (b - j) * (b - j) * (3 - 2 * (b - j)), j0 = j * n, j1 = (j + 1) % n * n; for (let x = 0; x < N; x++) { const a = x / s, i = a | 0, u = (a - i) * (a - i) * (3 - 2 * (a - i)), i1 = (i + 1) % n, p = g[j0 + i], q = g[j1 + i]; f[y * N + x] += k * (p + (g[j0 + i1] - p) * u + (q + (g[j1 + i1] - q) * u - p - (g[j0 + i1] - p) * u) * v); } }
    };
    bruit(64, .6, h); bruit(128, .4, h); bruit(6, .5, tache); bruit(14, .3, tache); bruit(40, .2, tache);
    for (let i = 0; i < 150; i++) { // petits coups de plume : points et traits courts
      let x = R() * N, y = R() * N; const a = R() * TAU, l = R() < .45 ? 1 + R() * 2 : 4 + R() * 15, c = Math.cos(a), s = Math.sin(a), f = 90 + R() * 165;
      for (let k = 0; k < l; k += .5) { const e = Math.sin(Math.PI * (k + .3) / (l + .6)); for (let m = 0; m <= 1; m++) { const q = (Math.round(y + s * k + m * c * .8) & 255) * N + (Math.round(x + c * k - m * s * .8) & 255); raye[q] = Math.max(raye[q], f * e * (m ? .55 : 1)); } }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, k = i * 4, a = h[y * N + (x + 1 & 255)] - h[y * N + (x - 1 & 255)], b = h[(y + 1 & 255) * N + x] - h[(y - 1 & 255) * N + x];
      d[k] = Math.max(0, Math.min(255, 128 + a * 190)); d[k + 1] = Math.max(0, Math.min(255, 128 + b * 190)); d[k + 2] = tache[i] * 255; d[k + 3] = raye[i];
    }
    const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  /* ---------- le stade miniature : ciel cobalt, nuages, toit sombre, tribunes, herbe, et les projecteurs ---------- */
  function miniStade(T, cv, seeded) {
    const s = new T.Scene(), R = seeded(77), W = 512, H = 256, Y = e => H * (.5 - e / 180); // e : hauteur en degrés
    const t = cv(W, H, g => {
      const b = (e0, e1, c) => { g.fillStyle = c; g.fillRect(0, Y(e1), W, Y(e0) - Y(e1)); };
      let d = g.createLinearGradient(0, 0, 0, Y(46)); d.addColorStop(0, '#0146c4'); d.addColorStop(1, '#2f86f5'); g.fillStyle = d; g.fillRect(0, 0, W, Y(46));
      g.fillStyle = '#fff'; for (let i = 0; i < 15; i++) { const x = (i + R() * .7) / 15 * W, y = Y(54 + R() * 26), l = 10 + R() * 20, q = (R() - .5) * 20; g.beginPath(); g.moveTo(x - l, y + q); g.lineTo(x, y - 3.5); g.lineTo(x + l, y - q); g.lineTo(x + 2, y + 3.5); g.fill(); }
      b(27, 46, '#0a1230'); g.fillStyle = '#1c2c5c'; for (let i = 0; i < 48; i++) g.fillRect(i / 48 * W, Y(46), 1.5, Y(27) - Y(46)); b(44.6, 46, '#26396e');
      b(24, 26, '#2c64b8'); b(0, 23, '#0a1536'); for (let i = 0; i < 700; i++) { g.fillStyle = ['#2b4a94', '#8b93b8', '#3a2c34', '#16306e'][R() * 4 | 0]; g.fillRect(R() * W, Y(R() * 22), 2, 1.5); } b(10.5, 12.5, '#1a55c8');
      d = g.createLinearGradient(0, Y(0), 0, H); d.addColorStop(0, '#14400f'); d.addColorStop(.3, '#2b7a1e'); d.addColorStop(1, '#1f5f18'); g.fillStyle = d; g.fillRect(0, Y(0), W, H);
    });
    s.add(new T.Mesh(new T.SphereGeometry(50, 32, 24), new T.MeshBasicMaterial({ map: t, side: T.BackSide })));
    const lampe = (x, y, z, r, k) => { const c = new T.Color(); c.setRGB(k, k * .9, k * .72); const m = new T.Mesh(new T.SphereGeometry(r, 8, 6), new T.MeshBasicMaterial({ color: c })); m.position.set(x, y, z).normalize().multiplyScalar(40); s.add(m); };
    for (let i = 0; i < 40; i++) { const a = (i + .5) / 40 * TAU, q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); lampe(Math.cos(a) / q, .98, Math.sin(a) / q, .8, 5); } // rampe continue au bord du toit
    [[1, .95], [1, -.95], [-1, .95], [-1, -.95], [.1, 1], [-.1, -1]].forEach(p => { for (let i = -2; i <= 2; i++) lampe(p[0] + (Math.abs(p[0]) < .5 ? i * .11 : 0), 1.02, p[1] + (Math.abs(p[0]) < .5 ? 0 : i * .11), 2, 9); });
    for (let i = -2; i <= 2; i++) lampe(-.55 + i * .1, 1.25, .5 + i * .1, 3, 10); // du côté de la lumière du jeu
    return { s: s, libere() { s.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); t.dispose(); } };
  }

  /* ---------- ce que toutes les matières partagent ---------- */
  const COMMUN = `
    uniform sampler2D uGrain, uStade; uniform float uRefl, uFin; uniform mat3 normalMatrix; varying vec3 vObj;
    vec3 stade(vec3 n, vec3 vue, float rug) { // reflet du stade, adouci selon la rugosité
      if (uRefl < .5) return vec3(.10, .16, .34);
      #ifdef ENVMAP_TYPE_CUBE_UV
        return min(textureCubeUV(uStade, normalize((vec4(reflect(-vue, n), 0.) * viewMatrix).xyz), rug).rgb, vec3(10.));
      #else
        return vec3(.10, .16, .34);
      #endif
    }
    float lumi(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
    float coupe(float s, float x) { float w = clamp(fwidth(x) * .75, .004, .25); return smoothstep(s - w, s + w, x); } // bord franc, lissé au pixel
    // trois tons francs : plein jour, ombre froide, ombre profonde (verdie par l'herbe quand elle regarde le sol)
    vec3 tons(vec3 di, vec3 n, float dec, out float jour) {
      float nl = dot(n, directionalLights[0].direction) + dec; jour = coupe(.12, nl);
      float sol = smoothstep(.1, .8, -dot(n, viewMatrix[1].xyz));
      vec3 o1 = vec3(.56, .59, .70), o2 = mix(vec3(.23, .25, .38), vec3(.20, .30, .22), sol);
      return di * mix(mix(o2, o1, coupe(-.42, nl)), vec3(1.), jour);
    }
    // hachures de plume dans la bande d'ombre, accrochées à l'objet ; k : traits par unité
    float hachures(float nl, vec3 dirH) {
      float ha = dot(vObj, dirH), fi = fwidth(ha), ep = .42 * smoothstep(-.42, .10, nl) * (1. - coupe(.12, nl)), tr = abs(fract(ha) - .5) * 2.;
      return (1. - smoothstep(ep - fi, ep + fi, tr)) * step(.02, ep) * smoothstep(.5, .2, fi);
    }
    vec3 lisere(vec3 n, vec3 vue) { // lumière ambre des projecteurs sur les bords hauts
      return vec3(1., .52, .18) * smoothstep(.62, .74, 1. - max(0., dot(n, vue))) * smoothstep(.05, .5, dot(n, viewMatrix[1].xyz));
    }
    float eclat(vec3 n, vec3 vue) { return max(0., dot(n, normalize(directionalLights[0].direction + vue))); } // éclat dessiné, du côté de la lumière du jeu
    vec3 borne(vec3 co, vec3 bord) { return max(min(co + bord, vec3(1.)), min(co, vec3(1.5))); } // le bord ambre ne fait jamais passer un blanc au-dessus de 1
    vec3 versVue(vec3 n) { return normalize(normalMatrix * n); }
    // pente d'un relief dessiné en (u,v) : repère tangent tiré des dérivées, sans attribut en plus
    vec3 penche(vec3 n, vec2 uv, vec2 p) {
      vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition); vec2 c = dFdx(uv), d = dFdy(uv);
      vec3 q1 = cross(b, n), q0 = cross(n, a), t = q1 * c.x + q0 * d.x, s = q1 * c.y + q0 * d.y; float m = max(dot(t, t), dot(s, s));
      return m < 1e-20 ? n : normalize(n + (t * p.x + s * p.y) * inversesqrt(m));
    }`;

  // cuir : ballon à 12 pentagones et 20 hexagones, calculé exactement (pas d'image : net à toute distance)
  const CUIR = `
    vec3 q = normalize(vObj), a = abs(q), sg = vec3(q.x < 0. ? -1. : 1., q.y < 0. ? -1. : 1., q.z < 0. ? -1. : 1.);
    const float P = .2258839, H = .2546474; // 1 / (distance du plan x longueur du vecteur)
    vec3 n1 = vec3(0.), n2 = vec3(0.); float e1 = 0., e2 = 0., e, pent = 0.; vec3 c;
    #define PAN(v, k, r) c = v; e = dot(a, c) * k; if (e > e1) { e2 = e1; n2 = n1; e1 = e; n1 = c * k; pent = r; } else if (e > e2) { e2 = e; n2 = c * k; }
    PAN(vec3(0., 1., 1.618034), P, 1.) PAN(vec3(1., 1.618034, 0.), P, 1.) PAN(vec3(1.618034, 0., 1.), P, 1.) PAN(vec3(1.), H, 0.)
    PAN(vec3(0., 1.618034, .618034), H, 0.) PAN(vec3(1.618034, .618034, 0.), H, 0.) PAN(vec3(.618034, 0., 1.618034), H, 0.)
    PAN(vec3(0., 1.618034, -.618034), H, 0.) PAN(vec3(1.618034, -.618034, 0.), H, 0.) PAN(vec3(-.618034, 0., 1.618034), H, 0.)
    vec3 gr = (n1 - n2) * sg; gr -= q * dot(gr, q); float lg = max(length(gr), 1e-4), di1 = (e1 - e2) / lg; gr /= lg; // distance à la couture, et sa direction
    float px = max(length(fwidth(vObj)) * .7, 1e-4), pres = uFin * smoothstep(.03, .008, px);
    vec3 ax = normalize(n1 * sg), t1 = normalize(cross(ax, abs(ax.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t2 = cross(ax, t1); // repère à plat de chaque panneau
    vec2 pu = vec2(dot(q, t1), dot(q, t2)) * 1.05 + fract(ax.xy * 7.31 + ax.z * 3.17); vec4 g = texture2D(uGrain, pu);
    vec2 fin = (texture2D(uGrain, pu * 3.7).rg - .502) * pres;
    vec3 no = normalize(q - gr * (.62 * exp(-di1 * 26.) + .20 * exp(-di1 * 7.)) + (t1 * fin.x + t2 * fin.y) * .42), n = versVue(no), ng = normalize(normal), vue = normalize(vViewPosition);
    float nl = dot(ng, directionalLights[0].direction), jour;
    float tch = g.b * .75 + texture2D(uGrain, pu * 2.3 + .37).b * .25, bordS = exp(-di1 * 15.);
    vec3 cu = mix(vec3(.90, .895, .885), vec3(.014, .015, .022), pent);
    cu *= 1. - (1. - pent) * .045 * smoothstep(.45, .75, tch); // cuir un peu passé
    float zone = texture2D(uGrain, q.xy * .21 + q.z * .13 + .2).b, terre = coupe(1.24, tch + zone + bordS * .10) * pres, herbe = coupe(1.30, texture2D(uGrain, pu.yx * vec2(.9, 2.6) + .61).b + texture2D(uGrain, q.zy * .23 + .55).b) * pres; // salissures par endroits seulement
    cu = mix(cu, mix(vec3(.50, .37, .22), vec3(.05, .035, .025), pent), terre * .5); cu = mix(cu, mix(vec3(.33, .46, .14), vec3(.03, .05, .02), pent), herbe * .5);
    cu *= 1. - (1. - pent) * .62 * smoothstep(.25, .6, g.a) * pres; cu += pent * vec3(.10, .105, .12) * smoothstep(.3, .6, g.a) * pres; // éraflures
    vec3 co = tons(cu, n, .10, jour);
    co = mix(co, co * vec3(.34, .34, .44), hachures(nl, vec3(13., 21., 9.)) * .7 * (1. - pent) * uFin);
    // vernis : taches nettes des projecteurs, surtout visibles sur les pentagones noirs
    vec3 re = stade(normalize(mix(ng, n, .55)), vue, .20); float l = lumi(re), fr = pow(1. - max(0., dot(ng, vue)), 3.);
    co += re * (pent * .10 + .03) * step(.5, uRefl) * (.35 + fr * 2.) * smoothstep(3., .6, l);
    float ecl = coupe(1.55, l) * step(.5, uRefl);
    co = mix(co, mix(vec3(.96), vec3(.50, .53, .60), pent), ecl * mix(.85, .9, pent)); co = mix(co, vec3(1.25, 1.2, 1.1), coupe(3.4, l) * step(.5, uRefl) * (1. - .55 * pent));
    float ec = eclat(ng, vue); co = mix(co, vec3(.98), coupe(.985, ec + (g.b - .5) * .03) * jour * (1. - pent) * .8);
    // couture : sillon d'encre, et les points de fil de très près
    float ep = max(.0105, px * .62), cou = 1. - smoothstep(ep - px * .6, ep + px * .6, di1); vec3 lo = normalize(cross(q, gr)); float lc = dot(q, lo) * 64.;
    float fil = smoothstep(.0022, .0008, px) * (1. - smoothstep(.20, .30, abs(fract(lc) - .5))) * smoothstep(.0105, .013, di1) * (1. - smoothstep(.026, .030, di1));
    co *= 1. - fil * .45 * (1. - pent); co = mix(co, mix(vec3(.012, .012, .018), vec3(.003), pent), cou * .94);
    outgoingLight = borne(co, lisere(ng, vue) * .20 * (1. - .5 * jour));`;

  // laque : aluminium peint en blanc ; les montants gris (couleur par sommet) restent en métal brut
  const LAQUE = `
    vec3 n = normalize(normal), vue = normalize(vViewPosition), di = diffuseColor.rgb; float jour, brut = 1. - smoothstep(.62, .80, di.g), px = length(fwidth(vObj)), pres = uFin * smoothstep(.05, .012, px);
    vec2 pu = vec2(vObj.x + vObj.z * .7, vObj.y); vec4 g = texture2D(uGrain, pu * vec2(1.1, .55)), g2 = texture2D(uGrain, pu * 2.6 + .4);
    vec3 cu = di * mix(.90, .86, brut); float pied = smoothstep(.75, .05, vObj.y) * step(.02, vObj.y);
    cu = mix(cu, vec3(.27, .24, .14), coupe(.86 - pied * .42, g.b * .8 + g2.b * .2) * .62 * pied * pres); // terre et herbe au pied
    cu *= 1. - .55 * smoothstep(.3, .7, g2.a) * pres * (.35 + pied); cu *= 1. - .30 * coupe(.80, g.b) * pres; // coups et traces de ballon
    vec3 co = tons(cu, n, .06, jour); float nl = dot(n, directionalLights[0].direction);
    float fl = 1. - max(0., dot(n, vue)); co *= mix(vec3(1.), vec3(.64, .67, .78), coupe(.52, fl)); // flancs du tube en gris froid
    vec3 re = stade(n, vue, .14); float l = lumi(re), fr = pow(1. - max(0., dot(n, vue)), 2.5);
    co = mix(co, re * mix(vec3(1.), di, brut), (.06 + .42 * fr + .30 * brut) * step(.5, uRefl) * smoothstep(3., .8, l)); // le stade glisse le long du tube
    co = mix(co, co * vec3(.80, .83, .92), coupe(-.05, -l) * .6 * step(.5, uRefl) * (1. - fr)); // bande sombre du toit
    co = mix(co, vec3(1.), coupe(1.1, l) * .9 * step(.5, uRefl)); co = mix(co, vec3(1.35, 1.25, 1.1), coupe(4.2, l) * step(.5, uRefl) * .9);
    float ec = eclat(n, vue); co = mix(co, vec3(1.), coupe(.93, ec) * .9 * jour); co = mix(co, co * vec3(.80, .83, .92), (coupe(.855, ec) - coupe(.885, ec)) * uFin); // filet de lumière, doublé d'un trait gris
    outgoingLight = borne(co, lisere(n, vue) * .28);`;

  // métal plein : or de la coupe, acier du sifflet. uTeinte : couleur du métal ; les sommets très sombres (socle) sont en marbre
  const METAL = `
    vec3 n = normalize(normal), vue = normalize(vViewPosition), di = diffuseColor.rgb; float socle = 1. - smoothstep(.02, .08, lumi(di)), jour;
    #ifdef CISELE // godrons sous la vasque, entre deux hauteurs
      float an = atan(vObj.z, vObj.x) * 18. / 6.2831853, zo = smoothstep(.185, .20, vObj.y) * smoothstep(.285, .27, vObj.y), on = fract(an) - .5, lar = smoothstep(.35, .12, fwidth(vObj.x + vObj.z) * 40.);
      vec3 tg = versVue(vec3(-vObj.z, 0., vObj.x)); n = normalize(n + tg * on * 1.5 * zo * lar);
      float creux = zo * lar * smoothstep(.40, .47, abs(on)) + lar * (1. - smoothstep(.0016, .0030, abs(vObj.y - .290))) + lar * (1. - smoothstep(.0016, .0030, abs(vObj.y - .372)));
    #else
      float creux = 0.;
    #endif
    vec3 re = stade(n, vue, .10); float l = lumi(re), fr = pow(1. - max(0., dot(n, vue)), 3.), nl = dot(n, directionalLights[0].direction);
    if (uRefl < .5) l = .18 + .9 * max(0., nl);
    // le reflet est découpé en quatre valeurs : creux, ton, clair, éclat
    vec3 co = di * uTeinte * .16; co = mix(co, di * uTeinte * .74, coupe(.018, l)); co = mix(co, di * uTeinte, coupe(.075, l)); co = mix(co, mix(di * uTeinte, vec3(1.), .55), coupe(.62, l));
    co = mix(co, di * uTeinte * .74 + re * uTeinte * .30, .45 * step(.5, uRefl) * smoothstep(3., 1., l)); // un peu du vrai reflet, teinté
    co *= mix(.66, 1., coupe(-.15, nl)); co = mix(co, vec3(1.45, 1.35, 1.05), coupe(3., l) * step(.5, uRefl));
    vec3 ma = tons(vec3(.045, .045, .06), n, .1, jour) + vec3(.25) * smoothstep(.35, .7, texture2D(uGrain, vec2(atan(vObj.z, vObj.x) * .5, vObj.y * 5.)).a) * uFin; ma = mix(ma, vec3(.75, .78, .85), coupe(1.3, l) * step(.5, uRefl));
    vec3 ht = viewMatrix[1].xyz, nh = n - ht * dot(n, ht), hh = directionalLights[0].direction + vue; hh -= ht * dot(hh, ht); float cot = dot(nh, normalize(hh + 1e-4)), dr = smoothstep(.80, .93, length(nh)); // parois droites : colonnes de lumière et d'ombre, comme un métal tourné
    co = mix(co, di * uTeinte * .34, dr * (coupe(.66, cot) - coupe(.80, cot))); co = mix(co, mix(di * uTeinte, vec3(1., .98, .9), .6), dr * (coupe(.972, cot) + .7 * (coupe(.925, cot) - coupe(.942, cot))));
    float ec = eclat(n, vue), bd = 1. - max(0., dot(n, vue)); co = mix(co, di * uTeinte * .26, (coupe(.46, bd) - coupe(.70, bd)) * .9); // bande sombre près du bord, comme le métal encré
    co = mix(co, mix(di * uTeinte, vec3(1., .98, .9), .7), coupe(.93, ec)); co = mix(co, vec3(1.45, 1.35, 1.1), coupe(.982, ec));
    co = mix(mix(co, di * uTeinte * .07, creux), ma, socle);
    outgoingLight = borne(co, lisere(n, vue) * .18);`;

  // résine : dé brillant ; les points sont creusés au calcul, à la place exacte des anciens
  const RESINE = `
    vec2 f = vUvM * vec2(3., 2.), lo = fract(f); lo = vec2(lo.x - .5, .5 - lo.y); int face = int(floor(f.x)) + 3 * (1 - int(floor(f.y))); // vu de face, y vers le bas
    int v = face == 0 ? 3 : face == 1 ? 4 : face == 2 ? 1 : face == 3 ? 6 : face == 4 ? 2 : 5;
    const float A = .2422; float r = v == 1 ? .172 : .1133; vec2 m = vec2(9.), k; // m : du point le plus proche vers nous
    #define PT(x, y) k = lo - vec2(x, y); if (dot(k, k) < dot(m, m)) m = k;
    if (v == 1 || v == 3 || v == 5) { PT(0., 0.) } if (v > 1) { PT(-A, -A) PT(A, A) } if (v > 3) { PT(-A, A) PT(A, -A) } if (v == 6) { PT(-A, 0.) PT(A, 0.) }
    float d = length(m) / r, px = max(length(fwidth(vObj)) * .8 / r, 1e-3), dans = 1. - smoothstep(1. - px, 1. + px, d), jour, jp;
    vec3 n = normalize(normal), vue = normalize(vViewPosition), np = penche(n, vUvM * vec2(3., -2.), -m / r * .95 * step(d, 1.)); // creux en cuvette
    vec3 co = tons(uFond, n, .08, jour); float nl = dot(n, directionalLights[0].direction), arr = smoothstep(.34, .5, max(abs(lo.x), abs(lo.y)));
    co += uFond * vec3(.10, .12, .16) * (1. - jour) * arr; // la lumière traverse un peu les arêtes
    co = mix(co, co * vec3(.32, .33, .44), hachures(nl, vec3(7., 11., 5.)) * .5 * uFin * arr);
    vec3 re = stade(n, vue, .20); float l = lumi(re), fr = pow(1. - max(0., dot(n, vue)), 3.);
    co = mix(co, re, (.03 + .40 * fr) * step(.5, uRefl) * smoothstep(3., .8, l)); co = mix(co, vec3(1.), coupe(1.3, l) * step(.5, uRefl) * mix(.35, .95, arr)); co = mix(co, vec3(1.4, 1.35, 1.25), coupe(4.6, l) * step(.5, uRefl) * arr);
    co = mix(co, vec3(1.2), coupe(.992, eclat(n, vue)) * arr); vec3 pt = v == 1 ? uUn : uPoint, cp = pt * mix(.55, 1., coupe(-.05, dot(np, directionalLights[0].direction) - .35));
    cp = mix(cp, mix(pt, vec3(.92), .62), coupe(.972, eclat(np, vue)) * smoothstep(.95, .80, d) * uFin); // un seul éclat au fond du creux
    co = mix(co, co * .62, (1. - smoothstep(1., 1.16 + px, d)) * uFin * .8); // bord du creux, à l'encre
    outgoingLight = borne(mix(co, cp, dans), lisere(n, vue) * .16 * (1. - dans));`;

  // tissu : plis en tons francs, trame et ourlet de près, lumière qui traverse, liseré d'encre tout autour
  const TISSU = `
    vec3 n = normalize(normal), vue = normalize(vViewPosition), di = uFond; float jour;
    float on = vUvM.x * 15. + sin(vUvM.y * 3.1) * 1.6, k2 = vUvM.x * 27. - vUvM.y * 5.; n = normalize(penche(n, vUvM, vec2(cos(on) * .75 + cos(k2) * .35, sin(k2) * .12) * smoothstep(0., .2, vUvM.x))); // faux plis, en plus de l'ondulation
    #ifdef DAMIER
      vec2 da = vUvM - .5, pd = fwidth(vUvM); float cx = clamp(da.x / pd.x + .5, 0., 1.), cy = clamp(da.y / pd.y + .5, 0., 1.); di = mix(uFond, uPoint, cx * (1. - cy) + cy * (1. - cx));
    #endif
    float nl = dot(n, directionalLights[0].direction); vec2 bu = min(vUvM, 1. - vUvM) * uTaille, pb = fwidth(vUvM) * uTaille; float b = min(bu.x, bu.y), pxb = max(length(pb) * .7, 1e-5);
    vec2 tr = abs(fract(vUvM * uTaille * 150.) - .5); float trame = (tr.x + tr.y) * smoothstep(.006, .002, pxb) * uFin;
    vec3 co = tons(di * (.97 - trame * .20), n, .16, jour); co *= mix(vec3(.66, .58, .62), vec3(1.), coupe(.27, nl)); co = mix(co, di * vec3(1., .80, .70) * .80, (1. - jour) * .45 * smoothstep(0., .5, abs(nl))); // à contre-jour
    float pli = abs(fract(vUvM.x * 7. + vUvM.y * 2.3) - .5) * 2., fp = fwidth(vUvM.x * 7. + vUvM.y * 2.3) * 2.; co = mix(co, co * .35, (1. - smoothstep(.10 - fp, .10 + fp, pli)) * (1. - jour) * smoothstep(.5, .15, fp) * .75);
    float our = .035; co *= 1. - .35 * (1. - smoothstep(.002 + pxb * .5, .003 + pxb, abs(b - our))) * smoothstep(.012, .004, pxb);
    co = mix(vec3(.01, .01, .02), co, smoothstep(.008 + pxb * .2, .010 + pxb * 1.3, b)); outgoingLight = co;`;

  // carton plastifié : tranche plus claire, reflet en biais coupé net, coins usés
  const CARTON = `
    vec3 n = normalize(normal), vue = normalize(vViewPosition), di = diffuseColor.rgb; float jour; vec4 g = texture2D(uGrain, vObj.xy * 3.1);
    vec3 co = tons(di * (1. - .06 * coupe(.55, g.b) * uFin), n, .25, jour); float bi = vObj.x * .8 + vObj.y + dot(reflect(-vue, n), viewMatrix[1].xyz) * .22;
    co = mix(co, mix(di, vec3(1.), .55), (coupe(.055, bi) - coupe(.085, bi) + coupe(.098, bi) - coupe(.106, bi)) * .8 * step(.5, abs(n.z))); co *= 1. - .35 * smoothstep(.35, .7, g.a) * uFin; outgoingLight = co;`;

  // filet : vraies cordes nouées. La couverture est intégrée sur la largeur du pixel : au loin, un voile régulier sans scintillement
  const FILET = `
    vec2 u = vUvM + .045 * vec2(sin(vUvM.y * 2.1 + vUvM.x * .7), sin(vUvM.x * 1.7 - vUvM.y * .9)); // mailles un peu lâches
    vec2 w = max(vec2(length(vec2(dFdx(u.x), dFdy(u.x))), length(vec2(dFdx(u.y), dFdy(u.y)))), 1e-4), s = fract(u - .5) - .5, d = abs(s); // distance signée à la corde voisine
    const float E = .040; float pr = smoothstep(.10, .035, max(w.x, w.y)); // pr : assez près pour dessiner l'encre et les nœuds
    #define CORDE(h) clamp((min(d + .5 * w, vec2(h)) - max(d - .5 * w, -vec2(h))) / w, 0., 1.)
    vec2 c = CORDE(E), ce = CORDE(E + .016 + .35 * min(w, vec2(.06))); float pn = max(w.x, w.y), rn = length(s), no = (1. - smoothstep(.088 - pn * .5, .088 + pn * .5, rn)) * pr, ne = (1. - smoothstep(.110 - pn * .5, .114 + pn * .8, rn)) * pr;
    float blanc = max(1. - (1. - c.x) * (1. - c.y), no), encre = max(1. - (1. - ce.x) * (1. - ce.y), ne);
    float horiz = step(c.x, c.y), cote = mix(s.x, s.y, horiz) / E, tors = fract((mix(u.y, u.x, horiz) + mix(s.x, s.y, horiz) * .8) * 13.); // brins tordus
    float tpr = smoothstep(.022, .008, pn) * uFin;
    vec3 cu = mix(vec3(.93, .94, .96), vec3(.50, .54, .66), smoothstep(.0, .5, -cote * mix(1., 1., horiz)) * pr * (1. - no)); cu *= 1. - .30 * tpr * (1. - smoothstep(.10, .24, abs(tors - .5))) * (1. - no);
    float an = length(s + vec2(.014, -.014)); cu = mix(cu, mix(vec3(.96), vec3(.46, .50, .62), smoothstep(.040, .052, an)), no); cu = mix(cu, vec3(.16, .17, .24), no * tpr * (1. - smoothstep(.006, .012, abs(rn - .044))) * .75);
    float al = mix(blanc, max(blanc, encre * .80), pr); diffuseColor.a *= al * mix(1., .85, smoothstep(.1, .5, pn));
    outgoingLight = mix(vec3(.03, .035, .06), cu, clamp(blanc / max(al, 1e-3), 0., 1.));`;

  function creer(T, o) {
    const gen = { value: grain(T, o.seeded) }, U = { uGrain: gen, uStade: { value: null }, uRefl: { value: 1 }, uFin: { value: 1 } }, def = {};
    function refaire() { // reflets du stade : recalculés aussi après une perte de la carte graphique
      if (!o.renderer.capabilities.isWebGL2) { U.uRefl.value = 0; return; }
      const mini = miniStade(T, o.cv, o.seeded), p = new T.PMREMGenerator(o.renderer); let n = null;
      try { n = p.fromScene(mini.s, 0, .5, 100); } catch (e) { U.uRefl.value = 0; }
      p.dispose(); mini.libere(); if (!n) return; U.uStade.value = n.texture;
      const h = n.height, m = Math.log2(h) - 2; def.ENVMAP_TYPE_CUBE_UV = ''; def.CUBEUV_TEXEL_WIDTH = 1 / (3 * Math.max(Math.pow(2, m), 112)); def.CUBEUV_TEXEL_HEIGHT = 1 / h; def.CUBEUV_MAX_MIP = m.toFixed(1);
    }
    refaire(); o.renderer.domElement.addEventListener('webglcontextrestored', refaire);

    // une matière = l'éclairage de Three.js remplacé par un de nos dessins
    function faire(nom, dessin, p, x) {
      x = x || {}; const m = new (x.base || T.MeshToonMaterial)(Object.assign(x.base ? {} : { gradientMap: o.ramp }, p));
      m.defines = Object.assign({}, x.base ? null : def, x.def); if (x.uv) m.defines.USE_UV_M = ''; m.extensions = { derivatives: true };
      const u = Object.assign({}, U, x.u);
      const decl = Object.keys(x.u || {}).map(k => 'uniform ' + (x.u[k].value.isVector2 ? 'vec2 ' : 'vec3 ') + k + ';').join('') + (x.uv ? 'varying vec2 vUvM;' : '');
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = 'varying vec3 vObj;' + (x.uv ? 'varying vec2 vUvM;' : '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position;' + (x.uv ? ' vUvM = uv;' : ''));
        s.fragmentShader = (x.base ? 'varying vec3 vObj; uniform float uFin;' + decl + '\n' + s.fragmentShader : s.fragmentShader.replace('void main() {', '#include <cube_uv_reflection_fragment>\n' + COMMUN + decl + '\nvoid main() {')).replace('#include <opaque_fragment>', dessin + '\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'mat-' + nom; return m;
    }
    const col = c => ({ value: new T.Vector3().fromArray(new T.Color(c).toArray()) });
    return {
      get stade() { return U.uStade.value; },
      cuir: () => faire('cuir', CUIR),
      laque: () => faire('laque', LAQUE, { vertexColors: true }),
      metal: (teinte, x) => faire('metal' + (x && x.cisele ? '-c' : ''), METAL, { vertexColors: true }, { u: { uTeinte: col(teinte) }, def: x && x.cisele ? { CISELE: '' } : null }),
      resine: (fond, point, un) => faire('resine', RESINE, {}, { uv: 1, u: { uFond: col(fond), uPoint: col(point), uUn: col(un || point) } }),
      tissu: (couleur, l, h, damier) => faire('tissu' + (damier ? '-d' : ''), TISSU, { side: T.DoubleSide }, { uv: 1, u: { uFond: col(couleur), uPoint: col(damier || couleur), uTaille: { value: new T.Vector2(l, h) } }, def: damier ? { DAMIER: '' } : null }),
      carton: () => faire('carton', CARTON, { vertexColors: true }),
      filet: () => faire('filet', FILET, { transparent: true, side: T.DoubleSide, depthWrite: false }, { base: T.MeshBasicMaterial, uv: 1 }),
      // dé aux arêtes vraiment rondes ; les faces gardent l'ordre et le sens de BoxGeometry, rangées 3 x 2 dans les uv
      geoDe(r) {
        const s = 9, g = new T.BoxGeometry(1, 1, 1, s, s, s), P = g.attributes.position, Q = g.attributes.normal, V = g.attributes.uv, nf = (s + 1) * (s + 1), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), k = .5 - r;
        const pas = v => { const i = Math.round((v + .5) * s), j = Math.min(i, s - i), d = k + r * Math.tan((4 - j) / 4 * Math.PI / 4); return (i * 2 < s ? -1 : 1) * (j >= 4 ? k : Math.min(.5, d)); }; // pas réguliers dans l'arrondi
        const cl = v => Math.max(-k, Math.min(k, v));
        for (let i = 0; i < P.count; i++) {
          a.set(pas(P.getX(i)), pas(P.getY(i)), pas(P.getZ(i))); b.set(cl(a.x), cl(a.y), cl(a.z)); c.subVectors(a, b).normalize(); const f = Math.floor(i / nf), lu = .5 + pas(V.getX(i) - .5), lv = .5 + pas(V.getY(i) - .5); a.copy(b).addScaledVector(c, r);
          P.setXYZ(i, a.x, a.y, a.z); Q.setXYZ(i, c.x, c.y, c.z); V.setXY(i, (f % 3 + lu) / 3, 1 - (Math.floor(f / 3) + 1 - lv) / 2);
        }
        return g;
      },
      // carte à coins ronds, avec une vraie tranche
      geoCarte(l, h, e, r, couleur) {
        const s = new T.Shape(), x = l / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
        const b = e * .25, g = new T.ExtrudeGeometry(s, { depth: e - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -e / 2 + b); const c = new T.Color(couleur), n = g.attributes.position.count, q = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { q[i * 3] = c.r; q[i * 3 + 1] = c.g; q[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(q, 3));
        const P = g.attributes.position, v = new T.Vector3(), cl = (a, b) => Math.max(-b, Math.min(b, a)), e2 = g.clone(); g.userData.encre = e2; // coque d'encre aux normales lissées, pour un contour sans trou aux coins
        for (let i = 0; i < n; i++) { v.set(P.getX(i) - cl(P.getX(i), x - r), P.getY(i) - cl(P.getY(i), y - r), P.getZ(i) * 1.5).normalize(); e2.attributes.normal.setXYZ(i, v.x, v.y, v.z); } return g;
      },
      // le sifflet de la carte Faute : corps rond, bec, fente, anneau. Le bec pointe vers +z
      geoSifflet(Geo) {
        const q = new Geo(), ac = { color: '#ffffff' }, no = { color: '#020203' }, r = .034, disque = (x, e, ry) => ({ c: [x, 0, 0], u: [0, ry, 0], v: [0, 0, ry] });
        q.rings([disque(-.022, 0, .001), disque(-.022, 0, r * .72), disque(-.019, 0, r * .76), disque(-.0185, 0, r * .96), disque(-.016, 0, r), disque(.016, 0, r), disque(.0185, 0, r * .96), disque(.019, 0, r * .76), disque(.022, 0, r * .72), disque(.022, 0, .001)], 24, ac);
        const bec = (z, x, y, c) => ({ c: [0, c, z], u: [x, 0, 0], v: [0, y, 0] }); q.rings([bec(.0, .016, .014, .018), bec(.03, .0165, .0135, .019), bec(.075, .0165, .009, .0165), bec(.082, .0175, .0095, .0165), bec(.09, .0175, .0085, .016), bec(.09, .012, .004, .016)], 14, ac);
        q.rings([bec(.0901, .0125, .0042, .016), bec(.0902, .001, .001, .016)], 12, no); q.box(0, .0325, .018, .026, .005, .011, '#020203');
        const an = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; an.push([0, Math.sin(a) * .015 + .012, -r - .012 + Math.cos(a) * .015, .0026]); } q.tube(an, 6, { color: '#ffffff', axe: [1, 0, 0] });
        return q.build();
      },
      niveau(q) { U.uRefl.value = q < 2 && U.uStade.value ? 1 : 0; U.uFin.value = q < 3 ? 1 : 0; }
    };
  }
  S.Matieres = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
