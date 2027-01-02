/* =====================================================================
   SHUKIK : le ciel des cartes. Un dôme bleu saturé et, au-dessus du stade, une nappe
   horizontale de nuages en éclats. Les bandes sont parallèles sur la nappe : la perspective
   les fait donc jaillir du fond du stade et grossir vers le haut, comme sur les cartes.

   S.Ciel.creer(THREE, { cv, seeded, scene })
   ===================================================================== */
(function (S) {
  'use strict';
  const TAU = Math.PI * 2;
  function eclat(g, x, y, r, a, etire, R) { // petite étoile irrégulière, allongée dans le sens de la bande
    const n = 4 + (R() * 3 | 0), ph = R() * TAU, co = Math.cos(a), si = Math.sin(a); g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const t = ph + i / (n * 2) * TAU, q = i % 2 ? r * (.34 + R() * .2) : r * (.8 + R() * .7), u = Math.cos(t) * q * etire, v = Math.sin(t) * q;
      g.lineTo(x + u * co - v * si, y + u * si + v * co);
    } g.closePath(); g.fill();
  }
  function bande(g, x, y, a, long, large, R, dens) {
    // des paquets d'éclats échelonnés le long de la bande, avec des trous entre eux
    const co = Math.cos(a), si = Math.sin(a), P = [], K = 5 + Math.round(long / 34), paq = [];
    for (let i = 0; i < K; i++) { const k = (i + R()) / K, e = Math.pow(Math.sin(Math.PI * (k * .9 + .05)), .6); paq.push([(k - .5) * long, (R() - .5) * large * 1.3 * e, large * (.22 + R() * .42) * e]); }
    const n = Math.round(long * large * dens); for (let i = 0; i < n; i++) {
      const q = paq[R() * K | 0], u = q[0] + (R() + R() - 1) * q[2] * 2.6, v = q[1] + (R() + R() - 1) * q[2] * 1.15, bord = Math.min(1, Math.abs(v - q[1]) / (q[2] + 1));
      P.push([x + u * co - v * si, y + u * si + v * co, (2.2 + R() * 5.4) * (1.2 - bord * .8), a + (R() - .5) * .6]);
    }
    // trois couches, du dessous vers le bord : ombre bleue, corps à peine bleuté, arête blanche du côté des projecteurs
    const h = P.length, ca = Math.cos(a + 1.2) * 4, sa = Math.sin(a + 1.2) * 4; // l'ombre tombe toujours du même côté de la bande
    g.fillStyle = '#5f93e6'; for (let i = 0; i < h; i += 2) { const p = P[i]; eclat(g, p[0] + ca * 1.5, p[1] + sa * 1.5, p[2] * 1.3, p[3], 1.7, R); }
    g.fillStyle = '#b4cff8'; for (let i = 0; i < h; i++) { const p = P[i]; if (i % 3) eclat(g, p[0] + ca * .6, p[1] + sa * .6, p[2] * 1.12, p[3], 1.7, R); }
    g.fillStyle = '#ffffff'; for (let i = 0; i < h; i++) { const p = P[i]; eclat(g, p[0] - ca * .35, p[1] - sa * .35, p[2] * .86, p[3], 1.7, R); }
  }
  function rayon(g, x, y, a, l, e) { // trait d'encre bleue, fin aux deux bouts : la vitesse du ciel des cartes
    const c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(x, y); g.lineTo(x + c * l * .5 - s * e, y + s * l * .5 + c * e); g.lineTo(x + c * l, y + s * l); g.lineTo(x + c * l * .5 + s * e, y + s * l * .5 - c * e); g.fill();
  }
  function creer(T, o) {
    // dôme : dégradé, et quelques éclats bas que l'on voit entre le toit et les gradins
    const dome = o.cv(2048, 512, (g, w, h) => {
      const d = g.createLinearGradient(0, 0, 0, h * .52); d.addColorStop(0, '#012069'); d.addColorStop(.30, '#01328f'); d.addColorStop(.55, '#0143b8'); d.addColorStop(.78, '#0656d6'); d.addColorStop(.92, '#1d74ea'); d.addColorStop(1, '#5fa4f8'); g.fillStyle = d; g.fillRect(0, 0, w, h);
      const R = o.seeded(4242); for (let i = 0; i < 16; i++) { const x = (i + R()) / 16 * w; bande(g, x, h * (.37 + R() * .07), -Math.PI / 2 + (R() - .5) * 1.5, 40 + R() * 50, 9 + R() * 10, R, .05); }
    });
    const m = new T.Mesh(new T.SphereGeometry(190, 40, 20), new T.MeshBasicMaterial({ map: dome, side: T.BackSide, depthWrite: false })); m.renderOrder = -10; m.position.y = -6; o.scene.add(m);

    const nappe = o.cv(2048, 2048, (g, w) => {
      const R = o.seeded(1789), c = w / 2; g.clearRect(0, 0, w, w); let n = 0;
      const Q = o.seeded(61); g.fillStyle = '#012a86'; for (let i = 0; i < 240; i++) { // traits d'encre, du bord vers le milieu du ciel
        const t = Q() * TAU, r = c * (.16 + Q() * .5); rayon(g, c + Math.cos(t) * r, c + Math.sin(t) * r, t, 140 + Q() * 330, .7 + Q() * 1.5); }
      for (let i = 0; i < 400 && n < 58; i++) {
        const x = R() * w, y = R() * w, dx = (x - c) / c, dy = (y - c) / c, r = Math.hypot(dx, dy); if (r > .8 || r > .45 && R() < .45) continue;
        const cote = Math.abs(dx) > Math.abs(dy) * 1.35; // sur les côtés du terrain, les bandes tournent
        const a = (cote ? 0 : Math.PI / 2) + (R() - .5) * .34 + (cote ? dy : -dx) * .45; n++;
        bande(g, x, y, a, 200 + R() * 330, 15 + R() * 27, R, .022);
      }
    });
    const ng = new T.PlaneGeometry(380, 380).rotateX(Math.PI / 2), nm = new T.MeshBasicMaterial({ map: nappe, transparent: true, depthWrite: false }); // une seule face, tournée vers le sol : la caméra du plateau passe parfois au-dessus
    nm.onBeforeCompile = s => { // bords nets même de très près, fondus au loin
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        vec4 nu = texture2D(map, vMapUv); float f = max(fwidth(nu.a), .02) * 1.2, l = length(vMapUv - .5) * 2.;
        diffuseColor.rgb = nu.a > 0. ? nu.rgb : vec3(1.); diffuseColor.a = smoothstep(.5 - f, .5 + f, nu.a) * smoothstep(1., .62, l);`);
    };
    const n = new T.Mesh(ng, nm); n.position.y = 74; n.renderOrder = -9; o.scene.add(n);
    return { dome: m, nappe: n };
  }
  S.Ciel = { creer: creer };
})(window.SHUKIK = window.SHUKIK || {});
