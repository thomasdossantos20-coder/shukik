/* =====================================================================
   SHUKIK : l'encre des joueurs 3D. Une seule planche pour tous les personnages :
   canal rouge = trait (0 : encre), canal vert = ombre portée des plis et des muscles (0 : ombre).
   Le matériau en tire deux ombres franches, des hachures à la limite de l'ombre et un liseré
   chaud venu des projecteurs. Les os, les animations et les maillots ne changent pas.

   S.Encre.planche(cv, seeded) -> texture    S.Encre.habiller(materiau, texture)
   S.Encre.zone(nom)(u, v) -> coordonnées dans la planche (u : tour du membre, .75 = devant ; v : 0 bas, 1 haut)
   ===================================================================== */
(function (S) {
  'use strict';
  const Z = { torse: [0, 0, 1024, 384], short: [0, 388, 508, 184], cuisse: [516, 388, 248, 184], manche: [772, 388, 248, 184], bras: [0, 580, 248, 184], avant: [256, 580, 248, 184], bas: [516, 580, 248, 184], meche: [772, 580, 248, 184], crampon: [0, 772, 248, 120], visage: [256, 772, 120, 120], main: [388, 772, 184, 120] };
  const zone = n => { const z = Z[n]; return (u, v) => [(z[0] + u * z[2]) / 1024, 1 - (z[1] + (1 - v) * z[3]) / 1024]; };

  function dessine(g, seeded) {
    const R = seeded(606), J = '#00ffff', O = 'rgb(255,0,255)', al = (a, b) => a + (b - a) * R(); // J : trait (rouge à 0) ; O : ombre (vert à 0)
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'multiply';
    let z, W, H; const dans = (n, f) => { z = Z[n]; W = z[2]; H = z[3]; g.save(); g.beginPath(); g.rect(z[0], z[1], W, H); g.clip(); g.translate(z[0], z[1]); f(); g.restore(); };
    // trait de plume : fin, plein, fin
    const trait = (x0, y0, cx, cy, x1, y1, e, c) => { [-W, 0, W].forEach(o => { const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1, a = nx / l * e, b = ny / l * e; g.fillStyle = c || J; g.beginPath(); g.moveTo(x0 + o, y0); g.quadraticCurveTo(cx + a + o, cy + b, x1 + o, y1); g.quadraticCurveTo(cx - a + o, cy - b, x0 + o, y0); g.fill(); }); };
    const pli = (x0, y0, cx, cy, x1, y1, e, om) => { trait(x0, y0, cx + (om || 0), cy + Math.abs(om || 0) * .7, x1, y1, e * 3.6 + 3, O); trait(x0, y0, cx, cy, x1, y1, e); };
    const hach = (x, y, dx, dy, n, l, e) => { for (let i = 0; i < n; i++) { const k = 1 - Math.abs(i / (n - 1) - .5) * 1.2, a = x + i * dx, b = y + i * dy; trait(a, b, a + l * .3 * k, b + l * .5 * k, a + l * .42 * k, b + l * k, e); } };

    dans('torse', () => { // u : +x à 0 et 1, dos à .25, -x à .5, devant à .75
      [[0, 1], [.5, -1], [.5, 1], [1, -1]].forEach(s => { // rayons depuis les aisselles
        const x = s[0] * W, d = s[1]; for (let i = 0; i < 6; i++) { const l = al(60, 128), y = 96 + i * 17; pli(x + d * 8, y, x + d * l * .5, y + al(4, 20), x + d * l, y + al(12, 74), al(2, 4.2), 5 * d); }
        for (let i = 0; i < 5; i++) { const y = al(210, 330); pli(x + d * al(0, 20), y, x + d * 50, y + al(-16, 16), x + d * al(80, 140), y + al(-34, 20), al(1.6, 3.6), 5); }
      });
      [.25, .75].forEach((c, k) => { const x = c * W; // taille : le tissu casse au-dessus du short
        for (let i = 0; i < 10; i++) { const a = x + (i / 9 - .5) * 330 + al(-14, 14), y = al(280, 346), s = a < x ? 1 : -1; pli(a, y, a + s * al(16, 40), y - al(4, 26), a + s * al(50, 96), y - al(-6, 30), al(1.8, 4), 4); }
        for (let i = 0; i < 5; i++) { const a = x + al(-104, 104); trait(a, al(300, 330), a + al(-6, 6), 270, a + al(-14, 14), al(205, 250), al(1, 2)); }
        if (k) { trait(x - 84, 128, x - 44, 168, x - 6, 150, 3); trait(x + 84, 128, x + 44, 168, x + 6, 150, 3); trait(x - 92, 132, x - 46, 190, x - 4, 156, 11, O); trait(x + 92, 132, x + 46, 190, x + 4, 156, 11, O); hach(x - 86, 140, 7, 5, 8, 16, 1.1); hach(x + 34, 172, 7, -4, 8, 16, 1.1); }
        else { trait(x, 290, x - 5, 320, x + 3, 366, 2.6); trait(x - 104, 78, x - 74, 130, x - 92, 176, 3); trait(x + 104, 78, x + 74, 130, x + 92, 176, 3); trait(x - 110, 86, x - 66, 136, x - 98, 186, 10, O); trait(x + 110, 86, x + 66, 136, x + 98, 186, 10, O); hach(x - 98, 128, 4, 8, 7, 15, 1.1); hach(x + 80, 128, -1, 8, 7, 15, 1.1); }
      });
      g.fillStyle = O; g.globalAlpha = .8; g.fillRect(0, 352, W, 40); g.globalAlpha = 1;
    });
    dans('short', () => { for (let i = 0; i < 17; i++) { const x = al(0, W), y = al(4, 40), s = al(-34, 34); pli(x, y, x + s, y + 50, x + s * .4, y + al(76, 140), al(1.8, 4.4), 6); } for (let i = 0; i < 8; i++) { const x = al(0, W), y = al(70, 130); pli(x, y, x + 34, y + al(-14, 14), x + al(50, 92), y - al(-10, 26), al(1.4, 3), 4); } });
    dans('manche', () => { for (let i = 0; i < 8; i++) { const x = al(0, W), y = al(20, 90); pli(x, y, x + al(10, 26), y + 24, x + al(24, 60), y + al(20, 70), al(1.8, 4), 5); } hach(20, 110, 9, 1, 8, 24, 1.3); hach(150, 100, 9, 2, 7, 24, 1.3); });
    dans('bras', () => { [.75, .25].forEach((c, k) => { const x = c * W; // biceps devant, triceps derrière
      trait(x - 34, 26, x - 46, 92, x - 16, 158, 3.2); trait(x + 32, 40, x + 42, 96, x + 12, 162, 2.8); trait(x - 42, 34, x - 62, 96, x - 20, 164, 13, O); hach(x - 48, 66, 1, 11, 7, 14, 1.2); trait(x - 20, 158, x, 172, x + 20, 156, 2.4); if (k) trait(x + 2, 60, x + 10, 104, x + 2, 140, 2); }); });
    dans('avant', () => { [.75, .25].forEach(c => { const x = c * W; trait(x - 36, 12, x - 40, 76, x - 6, 164, 3); trait(x + 26, 8, x + 34, 60, x + 14, 130, 2.6); trait(x - 42, 16, x - 60, 80, x - 8, 170, 12, O); hach(x - 40, 40, 2, 12, 7, 13, 1.2); trait(x + 2, 24, x + 8, 60, x - 2, 104, 1.8); }); });
    dans('cuisse', () => { // v = 0 : genou
      const x = .75 * W, y = .25 * W; trait(x - 38, 20, x - 48, 110, x - 14, 168, 3.4); trait(x + 34, 40, x + 46, 116, x + 14, 170, 3.2); trait(x - 46, 40, x - 66, 118, x - 18, 174, 13, O); trait(x - 3, 60, x + 6, 110, x - 2, 146, 2.2); hach(x - 52, 86, 3, 9, 8, 15, 1.3); hach(x + 26, 110, -1, 8, 6, 14, 1.2);
      trait(y - 24, 10, y - 16, 90, y - 30, 176, 3); trait(y + 24, 10, y + 16, 90, y + 30, 176, 3); trait(y - 12, 20, y + 2, 100, y - 22, 180, 11, O); hach(y - 24, 90, 0, 11, 7, 14, 1.2);
    });
    dans('bas', () => { const y = .25 * W, x = .75 * W; // chaussette : mollet, plis à la cheville
      trait(y - 30, 16, y - 48, 70, y - 10, 122, 3); trait(y + 30, 16, y + 48, 70, y + 10, 122, 3); trait(y - 36, 24, y - 64, 76, y - 14, 130, 12, O); hach(y - 46, 46, 3, 9, 7, 13, 1.2); trait(x - 18, 10, x - 24, 80, x - 12, 140, 2.2); trait(x - 24, 12, x - 36, 80, x - 16, 146, 9, O);
      for (let i = 0; i < 9; i++) { const a = al(0, W), b = al(132, 176); pli(a, b, a + 20, b + al(-7, 7), a + al(34, 60), b + al(-9, 9), al(1.2, 2.6), 3); } });
    dans('meche', () => { for (let i = 0; i < 9; i++) { const x = (i + R() * .6) / 9 * W; trait(x, 184, x + al(-8, 8), 90, x + al(-6, 6), al(0, 50), al(1.6, 4)); } g.fillStyle = O; g.fillRect(0, 128, W, 60); for (let i = 0; i < 12; i++) { const x = al(0, W); trait(x, 130, x, 110, x, al(50, 96), 7, O); } });
    dans('visage', () => { g.fillStyle = '#ffff00'; g.fillRect(-4, -4, 128, 128); }); // canal bleu à 0 : pas de hachures sur le visage
    dans('main', () => { [.25, .75].forEach(c => { const x = c * W; for (let i = 0; i < 3; i++) trait(x - 14 + i * 13, 98, x - 11 + i * 10, 70, x - 5 + i * 4, 34, 1.7); }); for (let i = 0; i < 4; i++) { const x = W * (.10 + i * .06); trait(x, 104, x + 5, 98, x + 10, 104, 2); } trait(W * .34, 96, W * .46, 70, W * .42, 30, 9, O); trait(W * .84, 96, W * .96, 70, W * .92, 30, 9, O); });
    dans('crampon', () => { for (let i = 0; i < 3; i++) trait(150 + i * 13, 8, 158 + i * 13, 52, 146 + i * 13, 96, 3); for (let i = 0; i < 3; i++) trait(62 + i * 13, 8, 54 + i * 13, 52, 66 + i * 13, 96, 3); trait(0, 100, W / 2, 92, W, 100, 3); });
  }

  function habiller(m, tex) {
    m.onBeforeCompile = s => {
      s.uniforms.uEncre = { value: tex };
      s.vertexShader = 'attribute vec2 aEncre; varying vec2 vEnc; varying vec3 vRepos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEnc = aEncre; vRepos = position;');
      s.fragmentShader = 'varying vec2 vEnc; varying vec3 vRepos; uniform sampler2D uEncre;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 en = texture2D(uEncre, vEnc).rgb, di = diffuseColor.rgb, vue = normalize(vViewPosition);
        float nl = dot(normal, directionalLights[0].direction) + (en.g - 1.) * .55, w = clamp(fwidth(nl) * .8, .008, .06);
        float a1 = smoothstep(.20 - w, .20 + w, nl), a2 = smoothstep(-.32 - w, -.32 + w, nl), clair = min(di.r, min(di.g, di.b));
        vec3 omb = mix(vec3(.74, .60, .55), vec3(.74, .76, .85), smoothstep(.35, .8, clair)); // peau : l'ombre des avatars ; tissu blanc : gris froid
        vec3 co = mix(mix(di * omb * omb, di * omb, a2), di * 1.03, a1);
        co = mix(di * mix(.88, 1., a1), co, en.b); // visage : les ombres sont déjà dans le dessin
        float che = step(.752, vEnc.x) * step(.25, vEnc.y) * step(vEnc.y, .436); // cheveux : pas de hachures, liseré discret
        float ha = vRepos.x * 34. + vRepos.y * 62. + vRepos.z * 26., fi = fwidth(ha); // hachures à la limite de l'ombre
        float ep = .34 * (1. - a1) * smoothstep(-.30, .16, nl), tr = abs(fract(ha) - .5) * 2.;
        co = mix(co, co * vec3(.16, .14, .22), (1. - smoothstep(ep - fi, ep + fi, tr)) * step(.02, ep) * smoothstep(.55, .22, fi) * .8 * en.b * (1. - che));
        float bo = 1. - max(0., dot(normal, vue)); // liseré des projecteurs
        co += vec3(1., .52, .18) * smoothstep(.60, .70, bo) * smoothstep(.05, .45, normal.y) * (.30 - .24 * che) * (1. - .6 * smoothstep(.4, .9, clair));
        co *= mix(vec3(.05, .05, .09), vec3(1.), smoothstep(.18, .72, en.r));
        outgoingLight = co;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'encre'; return m;
  }
  S.Encre = {
    zone: zone, habiller: habiller,
    planche(T, cv, seeded) { const t = cv(1024, 1024, g => dessine(g, seeded)); t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; }
  };
})(window.SHUKIK = window.SHUKIK || {});
