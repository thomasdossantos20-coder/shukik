/* =====================================================================
   SHUKIK : arbitre et juge de touche animés, rendus avec Blender d'après les
   cartes Faute et Hors-jeu (outils/blender/arbitre.py).
   Une planche WebP de 4 x 3 images par scène, chargée pendant le match.
   const A = S.Arbitre.creer(conteneur, avant)   -> un calque posé sur le terrain
   A.pret('faute') ; A.montrer('faute', t, zone) ; A.cacher()
   S.Arbitre.SCENES[nom] = { images:[[n°, durée]...], signal:n° de l'image du repère sonore, repere, duree, foyer:[x, y] }
   ===================================================================== */
(function (S) {
  'use strict';
  const COL = 4, LIG = 3;
  // durées en secondes ; foyer : centre des traits de concentration, en fraction de l'image
  const SCENES = {
    faute:   { images: [[0, .05], [1, .05], [2, .05], [3, .06], [4, .20], [5, .07], [6, .05], [7, .10], [8, .05], [9, .16], [10, .12], [11, .22]], signal: 4, repere: 'sifflet', foyer: [.36, .375] },
    fin:     { images: [[0, .05], [1, .05], [2, .05], [3, .06], [4, .24], [3, .07], [4, .22], [5, .06], [6, .05], [7, .05], [8, .30], [9, .10], [10, .10], [11, .34]], signal: 4, repere: 'sifflet', foyer: [.56, .50] },
    jaune:   { images: [[0, .08], [2, .10], [3, .06], [4, .10], [5, .05], [6, .12], [7, .06], [8, .20], [9, .08], [10, .12], [11, .22]], signal: 6, repere: 'carton', foyer: [.325, .145] },
    horsjeu: { images: [[0, .08], [1, .06], [2, .06], [3, .05], [4, .14], [5, .07], [6, .08], [7, .08], [8, .08], [9, .08], [10, .08], [11, .10], [6, .08], [7, .08]], signal: 4, repere: 'sifflet', foyer: [.16, .24], large: 1.03 }
  };
  SCENES.rouge = Object.assign({}, SCENES.jaune, { images: SCENES.jaune.images.map(function (i) { return i[0] >= 8 ? [i[0], i[1] * 1.25] : i; }) });
  Object.keys(SCENES).forEach(function (n) {
    const s = SCENES[n]; let t = 0;
    s.nom = n; s.images.forEach(function (i) { if (s.tSignal == null && i[0] === s.signal) s.tSignal = t; t += i[1]; }); s.duree = t;
  });

  const planches = {};
  function charger(nom) {
    if (planches[nom]) return planches[nom];
    const p = planches[nom] = { img: new Image(), ok: false };
    p.img.onload = function () { // décodée d'avance : pas d'à-coup au premier coup de sifflet
      const fini = function () { p.ok = true; };
      if (p.img.decode) p.img.decode().then(fini, fini); else fini();
    };
    p.img.onerror = function () { delete planches[nom]; };
    p.img.src = 'assets/arbitre/' + nom + '.webp';
    return p;
  }
  const nomScene = function (ev) {
    return ev.type === 'yellow' ? 'jaune' : ev.type === 'red' ? 'rouge' : ev.type === 'halfEnd' ? 'fin' : ev.type === 'steal' && ev.how === 'foul' ? 'faute' : ev.type === 'steal' && ev.how === 'offside' ? 'horsjeu' : null;
  };

  function creer(el, avant) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); let vu = false, W = 0, H = 0;
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
    el.insertBefore(c, avant || null);
    function image(s, t) { let i = 0; for (; i < s.images.length - 1 && t >= s.images[i][1]; i++) t -= s.images[i][1]; return s.images[i][0]; }
    // zone libre de l'écran : { top, bottom } en px. Rend le cadre de l'image, pour y caler les effets.
    function cadre(p, s, zone) {
      const w = el.clientWidth || 1, h = el.clientHeight || 1, libre = Math.max(120, h - zone.top - zone.bottom), r = (p.img.naturalWidth / COL) / (p.img.naturalHeight / LIG);
      const ih = Math.min(libre * 1.04, w * (s.large || 1.16) / r), iw = ih * r;
      return { w: w, h: h, x: (w - iw) / 2, y: h - zone.bottom - ih + 2, iw: iw, ih: ih };
    }
    function montrer(nom, t, zone, secousse) {
      const p = planches[nom], s = SCENES[nom]; if (!p || !p.ok) return null;
      const d = Math.min(window.devicePixelRatio || 1, 2), f = cadre(p, s, zone), pw = Math.round(f.w * d), ph = Math.round(f.h * d);
      if (W !== pw || H !== ph) { W = c.width = pw; H = c.height = ph; }
      if (!vu) { vu = true; c.style.display = ''; }
      const n = image(s, t), sw = p.img.naturalWidth / COL, sh = p.img.naturalHeight / LIG, e = 1 - Math.pow(1 - Math.min(1, t / .16), 3), fin = Math.min(1, Math.max(0, (s.duree - t) / .10));
      // il surgit du bas, dépasse un peu, se cale ; petit coup de zoom au signal
      const q = Math.max(0, 1 - Math.abs(t - s.tSignal - .05) / .12), k = (.90 + .10 * e) * (1 + q * .045), k0 = secousse || 0;
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, f.w, f.h); g.globalAlpha = Math.min(1, t / .05 + .2) * (fin < 1 ? .25 + .75 * fin : 1);
      g.save(); g.beginPath(); g.rect(0, 0, f.w, f.h - zone.bottom + 2); g.clip();
      g.drawImage(p.img, (n % COL) * sw, Math.floor(n / COL) * sh, sw, sh, f.x + f.iw * (1 - k) / 2 + k0, f.y + f.ih * (1 - k) + (1 - e) * f.ih * .22, f.iw * k, f.ih * k);
      g.restore(); g.globalAlpha = 1;
      f.foyer = [f.x + f.iw * s.foyer[0], f.y + f.ih * s.foyer[1]]; return f;
    }
    return {
      montrer: montrer,
      pret: function (nom) { return !!(planches[nom] && planches[nom].ok); },
      cacher: function () { if (vu) { vu = false; c.style.display = 'none'; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); } },
      retirer: function () { c.remove(); }
    };
  }
  S.Arbitre = { SCENES: SCENES, creer: creer, charger: charger, scene: nomScene, prechargerTout: function () { Object.keys(SCENES).forEach(charger); } };
})(window.SHUKIK = window.SHUKIK || {});
