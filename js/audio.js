/* SHUKIK : son. Trois canaux que l'on coupe séparément : effets, voix, musique.
   Les effets et la foule sont synthétisés ; les voix et la musique sont des fichiers (voir CREDITS.md), chargés à la demande.
   Chaque son est une recette (graphe WebAudio) rendue UNE fois hors ligne dans un tampon, sur le fil audio du navigateur.
   En jeu on ne fait que lire des tampons : charge minime, même sur un vieux téléphone. */
(function (S) {
  'use strict';
  const W = window, D = document, CLE = 'shukik.son', CLE_AVANT = 'shukik.muet';
  const rien = function () {};

  /* ------------------------------------------------------------------ outils */

  function graine(n) { // hasard reproductible : le rendu est identique à chaque visite
    let a = n >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Matières premières, partagées par tous les rendus d'une même fréquence d'échantillonnage
  const matieres = {};
  function matiere(c) {
    const r = c.sampleRate;
    if (matieres[r]) return matieres[r];
    const m = matieres[r] = {}, h = graine(77);
    // bruit blanc
    const nb = Math.floor(r * 2.3), bruit = c.createBuffer(1, nb, r), x = bruit.getChannelData(0);
    for (let i = 0; i < nb; i++) x[i] = h() * 2 - 1;
    m.bruit = bruit;
    // une paire de mains : bruit très bref dans une résonance (les paumes)
    function main(d, i0, ampli, f, tau) {
      const w = 2 * Math.PI * f / r, p = 0.955, b1 = 2 * p * Math.cos(w), b2 = -p * p;
      const n = Math.min(Math.floor(r * 0.05), d.length - i0);
      let y1 = 0, y2 = 0, e = ampli; const k = Math.exp(-1 / (r * tau));
      for (let i = 0; i < n; i++) {
        const y = (h() * 2 - 1) * e * 0.12 + b1 * y1 + b2 * y2;
        y2 = y1; y1 = y; e *= k; d[i0 + i] += y;
      }
    }
    // un claquement collectif : une trentaine de mains presque ensemble
    const clap = c.createBuffer(1, Math.floor(r * 0.16), r), dc = clap.getChannelData(0);
    for (let i = 0; i < 30; i++) main(dc, Math.floor((0.03 + (h() + h() + h() - 1.5) * 0.018) * r), 0.3 + h() * 0.5, 850 + h() * 1500, 0.004 + h() * 0.006);
    m.clap = clap;
    // applaudissements en vrac
    const bravo = c.createBuffer(1, Math.floor(r * 2.1), r), db = bravo.getChannelData(0);
    for (let i = 0; i < 230; i++) main(db, Math.floor(h() * 2.04 * r), 0.1 + h() * h() * 0.6, 800 + h() * 1700, 0.004 + h() * 0.007);
    m.bravo = bravo;
    // écho de stade : premières réflexions des tribunes puis traîne qui s'assombrit
    const nr = Math.floor(r * 1.5), salle = c.createBuffer(2, nr, r);
    for (let v = 0; v < 2; v++) {
      const d = salle.getChannelData(v); let l = 0;
      for (let i = 0; i < nr; i++) {
        const t = i / r; if (t < 0.022) continue;
        const k = 0.55 * Math.exp(-t * 2.2) + 0.04;
        l += k * ((h() * 2 - 1) - l);
        d[i] = l * Math.exp(-t * 4.6);
      }
      [[0.047, 0.5], [0.083, 0.42], [0.127, 0.34], [0.191, 0.22]].forEach(function (e) {
        const i0 = Math.floor((e[0] + v * 0.006) * r); for (let i = 0; i < 40; i++) d[i0 + i] += (h() - 0.5) * e[1];
      });
    }
    m.salle = salle;
    return m;
  }

  const VOYELLES = { // [fréquence, niveau, finesse]
    a: [[760, 1, 4], [1250, 0.75, 6], [2650, 0.32, 7]],
    o: [[470, 1, 4], [860, 0.6, 5], [2500, 0.14, 7]],
    e: [[540, 1, 4], [1750, 0.6, 6], [2550, 0.35, 7]],
    u: [[330, 1, 3], [780, 0.4, 5], [2300, 0.08, 7]],
    i: [[310, 1, 4], [2250, 0.7, 7], [3000, 0.4, 7]]
  };

  /* Trousse d'instruments liée à un contexte et une sortie */
  function trousse(c, sortie, n) {
    const h = graine(n), m = matiere(c), k = { h: h, c: c, out: sortie };
    const gain = k.gain = function (v, dest) { const g = c.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
    const filtre = k.filtre = function (type, f, q, dest) {
      const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (dest) b.connect(dest); return b;
    };
    const pano = k.pano = function (p, dest) {
      if (!c.createStereoPanner || !p) return dest;
      const s = c.createStereoPanner(); s.pan.value = p; s.connect(dest); return s;
    };
    const env = k.env = function (p, t, a, d, g) { // attaque nette, chute exponentielle
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.exponentialRampToValueAtTime(g * 0.001, t + a + d);
    };
    const lire = k.lire = function (buf, t, d, dest, vitesse, boucle) {
      const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = vitesse || 1; s.connect(dest);
      if (boucle) { s.loop = true; s.start(t, h() * 2); s.stop(t + d); } else s.start(t);
      return s;
    };
    // note : hauteur f vers f2
    k.ton = function (o) {
      const s = c.createOscillator(), g = gain(0, o.out || sortie), a = o.a || 0.002;
      s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, o.t || 0);
      if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, (o.t || 0) + (o.g2 || o.d));
      env(g.gain, o.t || 0, a, o.d, o.g); s.connect(g); s.start(o.t || 0); s.stop((o.t || 0) + a + o.d + 0.01);
    };
    // souffle : bruit filtré, balayage f vers f2
    k.souffle = function (o) {
      const t = o.t || 0, g = gain(0, o.out || sortie), a = o.a || 0.001, b = filtre(o.type || 'bandpass', o.f, o.q || 1, g);
      if (o.f2) { b.frequency.setValueAtTime(o.f, t); b.frequency.exponentialRampToValueAtTime(o.f2, t + a + o.d * (o.vite || 0.8)); }
      env(g.gain, t, a, o.d, o.g); lire(m.bruit, t, a + o.d + 0.01, b, 1, true); return g;
    };
    k.clap = function (t, g, dest) { lire(m.clap, Math.max(0, t - 0.02), 0, gain(g, dest || sortie), 0.94 + h() * 0.12); };
    k.bravo = function (t, d, g, dest) {
      const e = gain(0, dest || sortie); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + d * 0.25);
      e.gain.setValueAtTime(g, t + d * 0.55); e.gain.linearRampToValueAtTime(0, t + d); lire(m.bravo, t, d, e, 1, true);
    };
    // envoi vers l'écho du stade ; le son direct passe aussi
    k.stade = function (humide) {
      const e = gain(1, sortie), v = c.createConvolver(); v.buffer = m.salle; e.connect(filtre('highpass', 330, 0.6, v)); /* pas de graves dans l'écho : net, jamais boueux */ v.connect(gain(humide, sortie)); return e;
    };
    // grosse caisse de tribune
    k.caisse = function (t, g, dest, f) {
      f = f || 1;
      k.ton({ t: t, f: 135 * f, f2: 54 * f, g2: 0.09, d: 0.42, g: g, out: dest });
      k.ton({ t: t, f: 210 * f, f2: 120 * f, d: 0.12, g: g * 0.4, type: 'triangle', out: dest });
      k.souffle({ t: t, f: 900, q: 0.7, d: 0.035, g: g * 0.55, out: dest });
    };
    k.caisseClaire = function (t, g, dest) {
      k.ton({ t: t, f: 240, f2: 170, d: 0.09, g: g * 0.5, type: 'triangle', out: dest });
      k.souffle({ t: t, type: 'highpass', f: 1500, d: 0.13, g: g * 0.55, out: dest });
      k.souffle({ t: t, f: 3200, q: 0.8, d: 0.05, g: g * 0.6, out: dest });
    };
    // section de cuivres
    k.cuivres = function (t, d, notes, g, dest) {
      const e = gain(0, dest || sortie), f = filtre('lowpass', 500, 0.8, e), v = g / Math.sqrt(notes.length);
      f.frequency.setValueAtTime(450, t); f.frequency.linearRampToValueAtTime(4200, t + 0.05); f.frequency.exponentialRampToValueAtTime(1700, t + d);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + 0.022); e.gain.linearRampToValueAtTime(v * 0.72, t + 0.1);
      e.gain.setValueAtTime(v * 0.72, t + d * 0.72); e.gain.linearRampToValueAtTime(0, t + d + 0.08);
      notes.forEach(function (nn) {
        const hz = 440 * Math.pow(2, (nn - 69) / 12);
        [-7, 0, 6].forEach(function (cts) {
          const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(hz * 0.975, t); s.frequency.linearRampToValueAtTime(hz, t + 0.035);
          s.detune.value = cts; s.connect(f); s.start(t); s.stop(t + d + 0.1);
        });
      });
    };
    // des gens qui crient ensemble : voix désaccordées + souffle, dans des formants de voyelle
    k.choeur = function (o) {
      const t0 = o.t || 0, groupes = [], nb = o.n || 24, r = o.r || 0.5, a = o.a || 0.08, etale = o.etale || 0.12;
      const tenue = gain(o.g, o.out || sortie);
      (o.voyelles || ['a', 'o', 'e']).forEach(function (v, i, l) {
        const p = l.length > 1 ? (i / (l.length - 1) - 0.5) * 1.3 : 0, som = gain(1, pano(p, tenue)), ent = gain(1), voix = 0.94 + h() * 0.12;
        VOYELLES[v].forEach(function (x) { const b = filtre('bandpass', x[0] * voix, x[2], gain(x[1], som)); ent.connect(b); });
        groupes.push(ent);
      });
      const forme = function (p, t, g) {
        p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a);
        p.setValueAtTime(g, Math.max(t + a, t + o.d - r)); const fin = Math.max(t + a, t + o.d - r) + r; p.exponentialRampToValueAtTime(g * 0.03, fin - r * 0.12); p.linearRampToValueAtTime(0, fin);
      };
      for (let i = 0; i < nb; i++) {
        const s = c.createOscillator(), e = gain(0, groupes[i % groupes.length]), t = t0 + h() * etale, f = o.grave * Math.pow(o.aigu / o.grave, h());
        s.type = 'sawtooth';
        (o.courbe || [[0, 1]]).forEach(function (pt, j) {
          const v = f * pt[1] * (0.95 + h() * 0.1); if (j) s.frequency.linearRampToValueAtTime(v, t + pt[0] * (0.85 + h() * 0.3)); else s.frequency.setValueAtTime(v, t);
        });
        for (let x = 0; x < o.d; x += 0.11) s.detune.linearRampToValueAtTime((h() - 0.5) * 90, t + x);
        forme(e.gain, t, (0.6 + h() * 0.8) / Math.sqrt(nb)); s.connect(e); s.start(t); s.stop(t + o.d + a + 0.05);
      }
      groupes.forEach(function (gr) { const e = gain(0, gr); forme(e.gain, t0, (o.souffle === undefined ? 0.9 : o.souffle)); lire(m.bruit, t0, o.d + a + 0.05, e, 1, true); });
    };
    // sifflet d'arbitre : la bille coupe l'air une trentaine de fois par seconde
    k.sifflet = function (t, d, g, dest) {
      const e = gain(0, dest), am = gain(0.6, e), bille = c.createOscillator(), prof = gain(0.4, am.gain), fm = gain(75);
      bille.type = 'sine'; bille.frequency.setValueAtTime(24, t); bille.frequency.linearRampToValueAtTime(37, t + 0.09);
      for (let x = 0.15; x < d; x += 0.07) bille.frequency.linearRampToValueAtTime(34 + h() * 7, t + x);
      bille.connect(prof); bille.connect(fm); bille.start(t); bille.stop(t + d + 0.1);
      [[1, 0.62, 'sine'], [1.031, 0.3, 'sine'], [2.004, 0.13, 'sine'], [3.01, 0.05, 'sine']].forEach(function (p) {
        const s = c.createOscillator(), f = 2860 * p[0]; s.type = p[2];
        s.frequency.setValueAtTime(f * 0.86, t); s.frequency.exponentialRampToValueAtTime(f, t + 0.035);
        s.frequency.setValueAtTime(f, t + d - 0.05); s.frequency.exponentialRampToValueAtTime(f * 0.9, t + d + 0.03);
        fm.connect(s.frequency); s.connect(gain(p[1], am)); s.start(t); s.stop(t + d + 0.1);
      });
      lire(m.bruit, t, d + 0.1, filtre('bandpass', 3000, 2.2, gain(0.55, am)), 1, true);
      lire(m.bruit, t, d + 0.1, filtre('highpass', 5200, 0.7, gain(0.07, e)), 1, true);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.016); e.gain.setValueAtTime(g * 0.92, t + d - 0.03); e.gain.linearRampToValueAtTime(0, t + d + 0.05);
    };
    return k;
  }

  /* ----------------------------------------------------------------- recettes
     d durée (s), crete niveau de crête visé, v variation de vitesse à la lecture, duck [niveau de la foule, durée] */
  const R = {
    tap: { d: 0.12, crete: 0.34, v: 0.05, f: function (k) {
      k.ton({ f: 620, f2: 300, d: 0.05, g: 0.8 });
      k.ton({ f: 1500, f2: 900, d: 0.02, g: 0.35, type: 'triangle' });
      k.souffle({ type: 'highpass', f: 3500, d: 0.012, g: 0.35 });
    } },
    carte: { d: 0.26, crete: 0.42, v: 0.07, f: function (k) { // la carte se retourne : frottement, puis claquement du carton
      k.souffle({ f: 1300, f2: 5200, q: 1.1, a: 0.05, d: 0.09, g: 0.55 });
      k.souffle({ t: 0.085, f: 2700, q: 1.6, d: 0.04, g: 1.3 });
      k.souffle({ t: 0.086, type: 'highpass', f: 5000, d: 0.012, g: 0.5 });
      k.ton({ t: 0.085, f: 330, f2: 170, d: 0.05, g: 0.4 });
    } },
    pioche: { d: 0.4, crete: 0.42, v: 0.05, f: function (k) { // glissée hors du sabot, avec le grain du papier
      for (let i = 0; i < 9; i++) k.souffle({ t: 0.004 + i * 0.017, f: 1900 + i * 330, q: 1.4, a: 0.006, d: 0.03, g: 0.28 + i * 0.05 });
      k.souffle({ f: 2200, f2: 6500, q: 0.8, a: 0.11, d: 0.08, g: 0.4 });
      k.souffle({ t: 0.19, f: 3000, q: 1.5, d: 0.035, g: 1.2 });
      k.ton({ t: 0.19, f: 260, f2: 130, d: 0.07, g: 0.5 });
    } },
    pose: { d: 0.5, crete: 0.62, v: 0.05, f: function (k) { // la carte claque sur la table
      const s = k.stade(0.18);
      k.ton({ f: 170, f2: 66, d: 0.13, g: 0.95, out: s });
      k.souffle({ type: 'lowpass', f: 1700, d: 0.05, g: 0.9, out: s });
      k.souffle({ f: 2900, q: 1.1, d: 0.022, g: 1.1, out: s });
      k.souffle({ type: 'highpass', f: 6000, d: 0.008, g: 0.5, out: s });
      k.souffle({ t: 0.02, f: 800, f2: 300, q: 0.8, a: 0.01, d: 0.12, g: 0.25, out: s });
    } },
    passe: { d: 0.5, crete: 0.58, v: 0.06, f: function (k) { // plat du pied, puis la balle file dans l'herbe
      const s = k.stade(0.14);
      k.ton({ f: 210, f2: 82, g2: 0.05, d: 0.11, g: 0.95, out: s });
      k.souffle({ f: 1250, q: 1.2, d: 0.026, g: 1.1, out: s });
      k.souffle({ type: 'highpass', f: 4200, d: 0.007, g: 0.4, out: s });
      k.souffle({ t: 0.03, f: 700, f2: 2100, q: 1.3, a: 0.09, d: 0.27, g: 0.3 });
    } },
    transversale: { d: 1.15, crete: 0.68, v: 0.03, duck: [0.7, 0.8], f: function (k) { // grand coup de pied, vol d'un bord à l'autre, contrôle
      const s = k.stade(0.22), c = k.c;
      k.ton({ f: 185, f2: 58, g2: 0.07, d: 0.18, g: 1, out: s });
      k.souffle({ f: 1700, q: 1, d: 0.03, g: 1.3, out: s });
      k.souffle({ type: 'highpass', f: 4500, d: 0.008, g: 0.5, out: s });
      let dest = k.out;
      if (c.createStereoPanner) { dest = c.createStereoPanner(); dest.pan.setValueAtTime(-0.8, 0.05); dest.pan.linearRampToValueAtTime(0.8, 0.78); dest.connect(k.out); }
      k.souffle({ t: 0.04, f: 480, f2: 2300, q: 1.6, a: 0.36, d: 0.42, vite: 0.05, g: 0.62, out: dest });
      k.souffle({ t: 0.12, f: 2600, f2: 900, q: 2.4, a: 0.3, d: 0.4, g: 0.3, out: dest });
      k.ton({ t: 0.76, f: 230, f2: 110, d: 0.09, g: 0.5, out: s });
      k.souffle({ t: 0.76, f: 1000, q: 1, d: 0.03, g: 0.55, out: s });
    } },
    interception: { d: 0.75, crete: 0.72, v: 0.04, duck: [0.7, 0.6], f: function (k) { // tacle : glissade, choc sec, balle arrachée
      const s = k.stade(0.22);
      k.souffle({ f: 4800, f2: 750, q: 1.2, a: 0.03, d: 0.17, g: 0.75, out: s });
      for (let i = 0; i < 8; i++) k.souffle({ t: 0.01 + i * 0.016 + k.h() * 0.008, f: 500 + k.h() * 900, q: 1, d: 0.025, g: 0.3, out: s });
      k.ton({ t: 0.15, f: 240, f2: 62, g2: 0.08, d: 0.2, g: 1.05, out: s });
      k.souffle({ t: 0.15, f: 1900, q: 0.9, d: 0.03, g: 1.5, out: s });
      k.souffle({ t: 0.15, type: 'highpass', f: 5000, d: 0.01, g: 0.7, out: s });
      k.souffle({ t: 0.2, f: 900, f2: 2800, q: 1.8, a: 0.05, d: 0.2, g: 0.3 });
    } },
    sifflet: { d: 1.15, crete: 0.5, duck: [0.55, 0.7], f: function (k) { k.sifflet(0.005, 0.52, 0.8, k.stade(0.3)); } },
    sifflet_fin: { d: 3, crete: 0.52, duck: [0.45, 2.2], f: function (k) {
      const s = k.stade(0.32); k.sifflet(0.005, 0.24, 0.75, s); k.sifflet(0.42, 0.24, 0.78, s); k.sifflet(0.84, 1.15, 0.82, s);
    } },
    sifflet_faute: { d: 1.5, crete: 0.55, duck: [0.45, 0.9], f: function (k) { // sec, puis appuyé
      const s = k.stade(0.32); k.sifflet(0.005, 0.13, 0.7, s); k.sifflet(0.21, 0.62, 0.95, s);
    } },
    drapeau: { d: 0.7, crete: 0.45, v: 0.05, f: function (k) { // le tissu claque au vent
      k.souffle({ f: 500, f2: 1900, q: 0.9, a: 0.07, d: 0.1, g: 0.7 });
      [0.12, 0.2, 0.29, 0.39, 0.5].forEach(function (t, i) { const g = 1 - i * 0.16; k.souffle({ t: t, f: 850 + k.h() * 500, q: 0.8, a: 0.004, d: 0.05, g: g }); k.souffle({ t: t + 0.004, type: 'highpass', f: 3800, d: 0.018, g: g * 0.4 }); k.ton({ t: t, f: 130, f2: 80, d: 0.05, g: g * 0.35 }); });
    } },
    plongeon: { d: 0.8, crete: 0.6, v: 0.05, f: function (k) { // l'élan, le vol, la chute dans l'herbe
      const s = k.stade(0.2);
      k.souffle({ f: 380, f2: 1700, q: 1.1, a: 0.12, d: 0.2, g: 0.9 });
      k.ton({ t: 0.42, f: 120, f2: 48, d: 0.2, g: 1, out: s }); k.souffle({ t: 0.42, type: 'lowpass', f: 700, d: 0.09, g: 1, out: s });
      for (let i = 0; i < 9; i++) k.souffle({ t: 0.44 + i * 0.022, f: 1500 + k.h() * 2400, q: 1.2, d: 0.02, g: 0.35 - i * 0.03 });
    } },
    zone: { d: 1.3, crete: 0.55, duck: [0.7, 0.8], f: function (k) { // la balle entre dans la SHUKIK-ZONE : la tension monte d'un cran
      const s = k.stade(0.25);
      k.souffle({ f: 420, f2: 3600, q: 1.4, a: 0.3, d: 0.12, vite: 0.2, g: 0.6 });
      k.cuivres(0.02, 0.12, [48, 55, 60], 0.5, s); k.cuivres(0.18, 0.12, [48, 55, 60], 0.55, s); k.cuivres(0.34, 0.5, [51, 58, 63, 67], 0.75, s);
      [0.02, 0.18, 0.34].forEach(function (t, i) { k.caisse(t, 0.6 + i * 0.25, s); k.caisseClaire(t, 0.35 + i * 0.1, s); });
    } },
    impact: { d: 0.55, crete: 0.8, v: 0.06, duck: [0.6, 0.3], f: function (k) { // une lettre s'écrase sur l'écran
      const s = k.stade(0.28);
      k.ton({ f: 180, f2: 46, g2: 0.08, d: 0.24, g: 1.2, out: s }); k.ton({ f: 420, f2: 150, d: 0.06, g: 0.6, type: 'triangle', out: s });
      k.souffle({ type: 'lowpass', f: 1500, d: 0.07, g: 1.1, out: s }); k.souffle({ f: 2600, q: 0.8, d: 0.03, g: 1.4, out: s }); k.souffle({ type: 'highpass', f: 5600, d: 0.012, g: 0.8, out: s });
    } },
    impact_fin: { d: 2.4, crete: 0.92, duck: [0.45, 1.2], f: function (k) { // la dernière : masse, cymbale, corne de stade
      const s = k.stade(0.34);
      k.ton({ f: 150, f2: 34, g2: 0.16, d: 0.6, g: 1.4, out: s }); k.ton({ f: 300, f2: 90, d: 0.12, g: 0.7, type: 'triangle', out: s });
      k.souffle({ type: 'lowpass', f: 1100, d: 0.14, g: 1.2, out: s }); k.souffle({ f: 2400, q: 0.7, d: 0.04, g: 1.6, out: s });
      k.souffle({ type: 'highpass', f: 4200, a: 0.002, d: 1.7, vite: 1, g: 0.42 }); k.souffle({ f: 7800, q: 0.6, a: 0.002, d: 1.2, g: 0.3 });
      k.cuivres(0.05, 0.95, [46, 53, 58, 62, 65], 1.0, s); k.cuivres(0.05, 0.95, [34, 41], 0.6, s);
    } },
    frappe: { d: 1.25, crete: 0.9, v: 0.03, duck: [0.4, 0.9], f: function (k) { // la grosse frappe : claquement, masse, déchirure de l'air
      const s = k.stade(0.3);
      k.ton({ f: 165, f2: 41, g2: 0.13, d: 0.36, g: 1.15, out: s });
      k.ton({ f: 320, f2: 88, g2: 0.05, d: 0.12, g: 0.7, type: 'triangle', out: s });
      k.souffle({ type: 'lowpass', f: 900, d: 0.09, g: 0.9, out: s });
      k.souffle({ f: 2300, q: 0.8, d: 0.032, g: 1.9, out: s });
      k.souffle({ type: 'highpass', f: 4800, d: 0.012, g: 1.1, out: s });
      k.souffle({ t: 0.03, f: 3400, f2: 520, q: 1.5, a: 0.06, d: 0.85, g: 1.3 });
      k.souffle({ t: 0.05, f: 900, f2: 260, q: 1, a: 0.06, d: 0.8, g: 1.1 });
    } },
    suspense: { d: 3.4, crete: 0.6, duck: [0.3, 3], f: function (k) { // la foule retient son souffle, le coeur bat
      const s = k.stade(0.25);
      [0.02, 0.74, 1.42, 2.06, 2.66].forEach(function (t, i) {
        const g = i < 4 ? 0.85 : 0.6;
        k.ton({ t: t, f: 82, f2: 44, d: 0.2, g: g, out: s }); k.souffle({ t: t, type: 'lowpass', f: 260, d: 0.06, g: g * 0.8, out: s });
        k.ton({ t: t + 0.2, f: 70, f2: 40, d: 0.22, g: g * 0.65, out: s });
      });
      k.choeur({ t: 0, d: 3.1, n: 26, grave: 125, aigu: 290, courbe: [[0, 0.9], [2.6, 1.3], [3, 1.33]], voyelles: ['u', 'o', 'u'], a: 1.7, r: 0.7, etale: 0.25, souffle: 0.35, g: 0.5, out: s });
      k.souffle({ f: 500, f2: 3600, q: 1.8, a: 2.5, d: 0.6, g: 0.16 });
      [110, 116.5, 165].forEach(function (f) { k.ton({ f: f, f2: f * 1.12, a: 2.2, d: 0.9, g: 0.07, type: 'triangle' }); });
    } },
    but: { d: 5, crete: 0.92, duck: [0.35, 3.2], f: function (k) { // explosion
      const s = k.stade(0.26);
      k.choeur({ d: 4.8, n: 46, grave: 170, aigu: 430, courbe: [[0, 0.72], [0.28, 1.25], [1.4, 1.15], [4, 0.82]], voyelles: ['e', 'a', 'a', 'e'], a: 0.1, r: 2.3, etale: 0.24, souffle: 1.5, g: 2.8, out: s });
      k.souffle({ f: 900, f2: 2100, q: 0.5, a: 0.14, d: 3.6, vite: 0.1, g: 0.42 });
      k.souffle({ type: 'highpass', f: 3500, a: 0.2, d: 2.6, g: 0.09 });
      for (let i = 0; i < 16; i++) k.souffle({ t: 0.01 + i * 0.02 + k.h() * 0.015, f: 2600 + k.h() * 3200, q: 1.1, a: 0.004, d: 0.05, g: 0.55 - i * 0.03 }); // la balle fait trembler le filet
      const p = [0, 0.24, 0.48];
      p.forEach(function (t, i) { k.caisse(t + 0.01, i === 2 ? 1 : 0.7, s); k.caisseClaire(t + 0.01, 0.5, s); });
      [0.96, 1.2, 1.32, 1.44, 1.92, 2.16, 2.28, 2.4].forEach(function (t, i) { k.caisse(t, 0.75 - i * 0.05, s); k.clap(t, 0.8 - i * 0.06, s); });
      k.cuivres(0.01, 0.17, [55, 62, 67, 71], 0.6, s);
      k.cuivres(0.25, 0.17, [55, 62, 67, 71], 0.6, s);
      k.cuivres(0.49, 1.25, [48, 60, 67, 72, 76], 0.95, s);
      k.bravo(1.1, 3.8, 0.4, s);
    } },
    siu: { d: 2.2, crete: 0.95, f: function (k) { // le buteur retombe, tout le stade crie « siuuu »
      const s = k.stade(0.3);
      k.ton({ f: 95, f2: 38, d: 0.28, g: 1.1, out: s }); k.caisse(0, 1, s);
      k.souffle({ type: 'highpass', f: 4200, a: 0.03, d: 0.16, g: 0.5, out: s });
      k.choeur({ t: 0.08, d: 0.42, n: 30, grave: 150, aigu: 330, courbe: [[0, 1.02], [0.3, 1.2]], voyelles: ['i', 'i', 'i'], a: 0.05, r: 0.2, etale: 0.05, souffle: 0.3, g: 2.2, out: s });
      k.choeur({ t: 0.32, d: 1.6, n: 40, grave: 150, aigu: 330, courbe: [[0, 1.2], [0.25, 1.12], [1.5, 0.78]], voyelles: ['u', 'u', 'u'], a: 0.14, r: 0.8, etale: 0.07, souffle: 0.4, g: 3, out: s });
    } },
    arret: { d: 2.1, crete: 0.85, v: 0.02, duck: [0.4, 1.4], f: function (k) { // les gants claquent, le stade fait « ooh »
      const s = k.stade(0.26);
      k.ton({ f: 190, f2: 60, g2: 0.07, d: 0.2, g: 1.1, out: s });
      k.souffle({ type: 'lowpass', f: 1300, d: 0.07, g: 1.1, out: s });
      k.souffle({ f: 1500, q: 0.8, d: 0.04, g: 1.6, out: s });
      k.souffle({ t: 0.018, f: 2600, q: 1.2, d: 0.03, g: 0.9, out: s });
      k.choeur({ t: 0.09, d: 1.35, n: 30, grave: 135, aigu: 330, courbe: [[0, 1.15], [0.2, 1.3], [1.2, 0.74]], voyelles: ['o', 'a', 'o'], a: 0.1, r: 0.8, etale: 0.13, souffle: 0.8, g: 1.7, out: s });
      k.bravo(0.6, 1.4, 0.7, s);
    } },
    poteau: { d: 2, crete: 0.8, v: 0.02, duck: [0.4, 1.4], f: function (k) { // tube métallique : partiels non harmoniques
      const s = k.stade(0.3);
      [[1, 0.6, 1.3], [1.006, 0.35, 1.1], [2.76, 0.5, 0.75], [5.4, 0.34, 0.4], [8.93, 0.2, 0.18]].forEach(function (p) { k.ton({ f: 412 * p[0], d: p[2], g: p[1], a: 0.001, out: s }); });
      k.ton({ f: 150, f2: 62, d: 0.15, g: 0.9, out: s });
      k.souffle({ f: 2600, q: 0.8, d: 0.018, g: 1.5, out: s });
      k.choeur({ t: 0.16, d: 1.25, n: 28, grave: 140, aigu: 340, courbe: [[0, 1.05], [0.18, 1.35], [1.1, 0.8]], voyelles: ['o', 'u', 'a'], a: 0.09, r: 0.75, etale: 0.13, souffle: 0.7, g: 1.6, out: s });
    } },
    corner: { d: 1.7, crete: 0.66, duck: [0.6, 1.1], f: function (k) { // la tribune pousse : deux notes et cinq claquements
      const s = k.stade(0.24);
      k.cuivres(0.005, 0.12, [60, 67], 0.4, s); k.cuivres(0.16, 0.36, [64, 72], 0.45, s);
      [0.16, 0.48, 0.8, 0.96, 1.12].forEach(function (t, i) { k.clap(t, 1.1, s); if (i !== 3) k.caisse(t, 0.55, s, 1.1); });
    } },
    carton: { d: 0.95, crete: 0.72, duck: [0.5, 0.8], f: function (k) { // carton brandi : geste, claquement, sentence
      const s = k.stade(0.24);
      k.souffle({ f: 800, f2: 4200, q: 1.3, a: 0.09, d: 0.06, g: 0.7 });
      k.souffle({ t: 0.13, f: 2500, q: 1.1, d: 0.035, g: 1.5, out: s });
      k.souffle({ t: 0.13, type: 'highpass', f: 5200, d: 0.012, g: 0.8, out: s });
      k.ton({ t: 0.13, f: 150, f2: 55, d: 0.24, g: 1, out: s });
      k.cuivres(0.14, 0.42, [41, 47, 53], 0.42, s);
    } },
    secoue: { d: 0.16, crete: 0.4, v: 0.08, f: function (k) { // deux dés qui se cognent dans la main
      for (let i = 0; i < 3; i++) { const t = 0.004 + i * 0.03 + k.h() * 0.012, x = 2100 + k.h() * 1700; k.souffle({ t: t, f: x, q: 5, d: 0.022, g: 1.1 }); k.ton({ t: t, f: x * 0.52, f2: x * 0.47, d: 0.018, g: 0.2, type: 'triangle' }); }
    } },
    des: { d: 1.7, crete: 0.6, v: 0.04, duck: [0.5, 1.5], f: function (k) { // dés sur table en bois : rebonds de plus en plus serrés
      const s = k.stade(0.07);
      const choc = function (t, g, x) {
        k.souffle({ t: t, f: x, q: 5, d: 0.022, g: g * 2.6, out: s }); k.souffle({ t: t, type: 'highpass', f: 5200, d: 0.005, g: g * 0.5, out: s });
        k.ton({ t: t, f: x * 0.52, f2: x * 0.47, d: 0.018, g: g * 0.35, type: 'triangle', out: s }); k.ton({ t: t, f: 250, f2: 150, d: 0.045, g: g * 0.55, out: s });
      };
      for (let i = 0; i < 7; i++) choc(0.005 + i * 0.036 + k.h() * 0.014, 0.22 + k.h() * 0.2, 2100 + k.h() * 1700); // entrechoqués dans la main
      for (let de = 0; de < 3; de++) {
        let t = 0.3 + de * 0.05 + k.h() * 0.03, p = 0.2 + k.h() * 0.05, g = 0.95; const x = 2000 + de * 520;
        while (p > 0.022) { choc(t, g, x * (0.93 + k.h() * 0.14)); t += p; p *= 0.74 + k.h() * 0.06; g = 0.12 + p * 3.4; }
        choc(t + 0.02, 0.2, x * 0.9);
      }
    } },
    erreur: { d: 0.36, crete: 0.4, f: function (k) { // refus doux, jamais agressif
      const f = k.filtre('lowpass', 1300, 0.7, k.out);
      [[0, 233], [0.13, 175]].forEach(function (n) { k.ton({ t: n[0], f: n[1], d: 0.13, g: 0.7, a: 0.004, type: 'square', out: f }); k.ton({ t: n[0], f: n[1] / 2, d: 0.13, g: 0.6, a: 0.004, out: f }); });
    } },
    victoire: { d: 6.4, crete: 0.9, duck: [0.45, 5], f: function (k) { // fanfare et tribune en fête
      const s = k.stade(0.24), b = 0.2;
      [[0, 0.8, [55, 59, 62, 67]], [1, 0.8, [55, 59, 62, 67]], [2, 0.8, [55, 59, 62, 67]], [3, 2.6, [48, 60, 64, 67, 72]], [6, 1.6, [53, 60, 65, 69, 77]], [8, 1.6, [55, 59, 67, 71, 74]], [10, 9, [48, 60, 67, 72, 76, 79]]]
        .forEach(function (n) { k.cuivres(0.01 + n[0] * b, n[1] * b, n[2], 0.85, s); });
      [0, 1, 2, 3, 6, 8, 10, 12, 14, 15, 16, 18].forEach(function (x) { k.caisse(0.01 + x * b, x === 3 || x === 10 ? 1.1 : 0.75, s); });
      [3, 5, 6, 8, 9, 10].forEach(function (x) { k.caisseClaire(0.01 + x * b, 0.5, s); });
      [12, 14, 15, 16, 18, 20, 22, 23, 24].forEach(function (x) { k.clap(0.01 + x * b, 0.75, s); });
      k.choeur({ t: 0.5, d: 5, n: 40, grave: 170, aigu: 400, courbe: [[0, 0.85], [1.5, 1.2], [4.8, 0.9]], voyelles: ['a', 'e', 'o', 'a'], a: 1.2, r: 2.4, etale: 0.4, souffle: 1.2, g: 0.9, out: s });
      k.bravo(1.8, 4.4, 0.5, s);
    } }
  };

  /* Matériau d'ambiance. xf : fondu de raccord en secondes ; tour : motif périodique, on garde le 2e tour (la traîne du 1er y est déjà) */
  const TEMPO = 0.3; // une croche, 100 à la noire
  const A = {
    foule: { d: 19, xf: 2.5, rms: 0.11, mono: 1, f: function (k, T) { // rumeur : des dizaines de conversations + le souffle du stade
      const c = k.c, h = k.h, b = matiere(c).bruit, som = k.gain(1, k.out), gr = [];
      ['a', 'o', 'e', 'u', 'a'].forEach(function (v) {
        const e = k.gain(1);
        VOYELLES[v].forEach(function (x) {
          const f = k.filtre('bandpass', x[0], x[2], k.gain(x[1], som)); e.connect(f);
          for (let t = 0.2; t < T; t += 0.16 + h() * 0.2) f.frequency.linearRampToValueAtTime(x[0] * (0.8 + h() * 0.42), t);
        });
        gr.push(e);
      });
      for (let i = 0; i < 26; i++) {
        const s = c.createOscillator(), g = k.gain(0, gr[i % gr.length]), f = 95 * Math.pow(2.7, h()), n = i % 5 ? 0.05 + h() * 0.12 : 0.24; s.type = 'sawtooth';
        let t = h() * 0.5; s.frequency.setValueAtTime(f, 0); g.gain.setValueAtTime(0, 0);
        while (t < T) { // syllabes, avec des silences
          const d = 0.09 + h() * 0.17; s.frequency.linearRampToValueAtTime(f * (0.84 + h() * 0.42), t + d * 0.5);
          g.gain.linearRampToValueAtTime(n * (0.3 + h()), t + d * 0.35); g.gain.linearRampToValueAtTime(n * 0.08, t + d);
          t += d; if (h() < 0.13) { const p = 0.25 + h() * 1.1; g.gain.setValueAtTime(n * 0.05, t + p); s.frequency.setValueAtTime(f, t + p); t += p; }
        }
        s.connect(g); s.start(0);
      }
      [[380, 0.7, 0.17], [820, 0.8, 0.15], [1900, 0.7, 0.05]].forEach(function (x) { // bandes de voix, ondulations lentes
        const g = k.gain(x[2], som), f = k.filtre('bandpass', x[0], x[1], g); k.lire(b, 0, T, f, 0.9 + h() * 0.2, true);
        for (let t = 0.9; t < T; t += 0.9 + h() * 1.6) g.gain.linearRampToValueAtTime(x[2] * (0.6 + h() * 0.8), t);
      });
    } },
    clameur: { d: 13, xf: 2, rms: 0.13, mono: 1, f: function (k, T) { // tribune debout : cris tenus qui se relaient
      const h = k.h, b = matiere(k.c).bruit;
      for (let t = -0.6; t < T; t += 0.42) k.choeur({ t: Math.max(0, t), d: 1.3 + h() * 1.3, n: 5, grave: 165, aigu: 420, courbe: [[0, 0.85], [0.4, 1.15], [1.6, 0.9]], voyelles: [['a', 'e', 'o'][Math.floor(h() * 3)]], a: 0.35, r: 0.7, etale: 0.35, souffle: 0.4, g: 0.3 + h() * 0.35 });
      [[620, 0.6, 0.2], [1300, 0.7, 0.22], [2700, 0.8, 0.07]].forEach(function (x) {
        const g = k.gain(x[2], k.out), f = k.filtre('bandpass', x[0], x[1], g); k.lire(b, 0, T, f, 0.95 + h() * 0.1, true);
        for (let t = 0.6; t < T; t += 0.6 + h()) g.gain.linearRampToValueAtTime(x[2] * (0.65 + h() * 0.7), t);
      });
    } },
    tambours: { d: TEMPO * 32, tour: 1, rms: 0.09, f: function (k, T) { // menu : percussions de tribune, quatre mesures
      const s = k.stade(0.5), L = TEMPO * 32;
      for (let o = 0; o < T - 0.01; o += L) for (let me = 0; me < 4; me++) {
        const t = o + me * 8 * TEMPO + 0.012;
        [0, 3, 4].forEach(function (x) { k.caisse(t + x * TEMPO, x ? 0.6 : 0.85, s, 0.9); });
        if (me % 2) k.caisse(t + 7 * TEMPO, 0.35, s, 1.25);
        if (me === 3) [5, 5.5, 6, 6.5].forEach(function (x, i) { k.caisse(t + x * TEMPO, 0.25 + i * 0.07, s, 1.5); });
        [2, 6].forEach(function (x) { k.clap(t + x * TEMPO, 0.55, s); });
        for (let x = 0; x < 8; x++) k.souffle({ t: t + x * TEMPO, type: 'highpass', f: 5500, a: 0.012, d: 0.05, g: x % 2 ? 0.07 : 0.035, out: s });
      }
    } },
    lointain: { d: 2.6, crete: 0.6, f: function (k) { // clameur au loin, à l'autre bout du stade
      const f = k.filtre('lowpass', 1500, 0.5, k.stade(0.7));
      k.choeur({ d: 1.7, n: 20, grave: 150, aigu: 330, courbe: [[0, 0.88], [0.45, 1.22], [1.6, 0.84]], voyelles: ['o', 'a', 'e'], a: 0.38, r: 0.85, etale: 0.35, souffle: 0.7, g: 0.8, out: f });
    } },
    claques: { d: 4.4, crete: 0.6, f: function (k) { // un kop lointain tape dans ses mains : deux, trois
      const f = k.filtre('lowpass', 3200, 0.5, k.stade(0.55));
      for (let r = 0; r < 2; r++) [0, 2, 4, 5, 6].forEach(function (x) { k.clap(0.03 + (r * 8 + x) * 0.24, 0.9, f); });
    } }
  };

  /* -------------------------------------------------------------- rendu hors ligne */

  // rend(nom, taux) : Promise d'un AudioBuffer prêt à jouer, niveau normalisé
  function rend(nom, taux) {
    return new Promise(function (ok, ko) {
      const r = R[nom] || A[nom], OC = W.OfflineAudioContext || W.webkitOfflineAudioContext; if (!r || !OC) return ko(new Error('indisponible'));
      const T = r.tour ? r.d * 2 : r.d + (r.xf || 0), n = Math.ceil(T * taux), c = new OC(r.mono ? 1 : 2, n, taux);
      let g = 7; for (let i = 0; i < nom.length; i++) g = g * 31 + nom.charCodeAt(i);
      r.f(trousse(c, c.destination, g), T);
      c.oncomplete = function (e) { try { ok(finit(c, e.renderedBuffer, r, taux)); } catch (x) { ko(x); } };
      const p = c.startRendering(); if (p && p.catch) p.catch(ko);
    });
  }

  function finit(c, brut, r, taux) {
    const N = Math.round(r.d * taux), sortie = c.createBuffer(brut.numberOfChannels, N, taux), voies = []; let max = 0, som = 0;
    for (let v = 0; v < brut.numberOfChannels; v++) {
      const s = brut.getChannelData(v), d = sortie.getChannelData(v); voies.push(d);
      if (r.tour) d.set(s.subarray(N, 2 * N)); else d.set(s.subarray(0, N));
      if (r.xf) { // la fin du rendu est fondue, à puissance constante, sur le début : la boucle se referme exactement
        const X = Math.floor(r.xf * taux);
        for (let i = 0; i < X; i++) { const a = i / X * Math.PI / 2; d[i] = s[i] * Math.sin(a) + (s[N + i] || 0) * Math.cos(a); }
      }
      for (let i = 0; i < N; i++) { const x = d[i]; if (x !== x) throw new Error('NaN'); const y = x < 0 ? -x : x; if (y > max) max = y; som += x * x; }
    }
    if (!max) throw new Error('silence');
    let g = r.crete ? r.crete / max : r.rms / Math.sqrt(som / (N * voies.length));
    if (g * max > 0.95) g = 0.95 / max;
    const F = r.crete ? Math.floor(Math.min(0.05, r.d * 0.2) * taux) : 0; // sons isolés : fin en fondu, aucun clic
    voies.forEach(function (d) { for (let i = 0; i < N; i++) d[i] *= g * (F && i > N - F ? (N - i) / F : 1); });
    return sortie;
  }

  /* ------------------------------------------------------------------- mixage */

  // effets et foule -> compresseur -> limiteur -> volume -> fondu (muet, onglet caché)
  function console_(c, dest) {
    const t = trousse(c, dest, 1), b = {};
    b.fondu = t.gain(1, dest); b.volume = t.gain(0.74, b.fondu);
    const lim = c.createDynamicsCompressor(), comp = c.createDynamicsCompressor();
    const regle = function (n, o) { Object.keys(o).forEach(function (x) { if (n[x] && n[x].setValueAtTime) n[x].value = o[x]; }); };
    regle(comp, { threshold: -12, knee: 10, ratio: 2.2, attack: 0.004, release: 0.2 });
    regle(lim, { threshold: -5, knee: 2, ratio: 20, attack: 0.001, release: 0.09 });
    comp.connect(lim); lim.connect(b.volume);
    b.canalEffets = t.gain(1, comp);    // coupe effets et foule ensemble
    b.effets = t.gain(0.46, b.canalEffets);
    b.voix = t.gain(1.05, b.volume);    // commentaires
    b.retraitMusique = t.gain(1, b.volume); // la musique s'efface sous la voix et les buts
    b.musique = t.gain(0, b.retraitMusique);
    b.retrait = t.gain(1, b.canalEffets);        // la foule s'efface pendant les gros effets
    b.tribune = t.gain(0.42, b.retrait);
    b.air = t.filtre('lowpass', 900, 0.5, b.tribune); // plus la tribune s'excite, plus elle est claire
    return b;
  }

  /* --------------------------------------------------------------- moteur en direct */

  let ctx = null, bus = null, taux = 44100, muet = false, fige = false, mode = 'off', exc = 0.15;
  let endort = 0, minuteur = 0, derniereClaque = 0, suspens = null;
  const tampons = {}, files = [[], []], rendus = [null, null], actifs = [], dernier = {}; let attente = [];
  const canaux = { musique: true, effets: true, voix: true };
  try {
    const lu = JSON.parse(W.localStorage.getItem(CLE) || 'null'), tout = !lu && W.localStorage.getItem(CLE_AVANT) === '1'; // ancien réglage : un seul bouton
    Object.keys(canaux).forEach(function (n) { canaux[n] = lu ? lu[n] !== false : !tout; });
  } catch (e) { /* stockage interdit ou abîmé */ }
  const toutCoupe = function () { return !canaux.musique && !canaux.effets && !canaux.voix; };
  muet = toutCoupe();

  const sur = function (p) { if (p && p.catch) p.catch(rien); };
  const cache = function () { return !!D.hidden; };
  const maintenant = function () { return W.performance && W.performance.now ? W.performance.now() : Date.now(); };
  const garde = function (f) { return function () { try { return f.apply(null, arguments); } catch (e) { return undefined; } }; };

  function creer() {
    const AC = W.AudioContext || W.webkitAudioContext; if (!AC) return;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    taux = Math.min(48000, ctx.sampleRate); bus = console_(ctx, ctx.destination); bus.fondu.gain.value = 0; bus.canalEffets.gain.value = canaux.effets ? 1 : 0;
    ctx.onstatechange = garde(function () { if (ctx.state === 'running') vide(); });
    // iOS n'autorise le son qu'au relâcher du doigt, et le recoupe après un appel : on relance à chaque geste si besoin
    const reveil = garde(function () { if (!muet && !fige && !cache() && ctx.state !== 'running') sur(ctx.resume()); musique.regler(); });
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { W.addEventListener(n, reveil, { capture: true, passive: true }); });
    D.addEventListener('visibilitychange', garde(etat)); W.addEventListener('pageshow', garde(etat));
    W.addEventListener('pagehide', garde(function () { sur(ctx.suspend()); }));
    // ordre de préparation : d'abord ce qu'on entend en premier
    // deux files en parallèle : une ambiance longue à calculer ne retarde jamais un effet
    files[0] = ['tap', 'carte', 'pose', 'pioche', 'erreur', 'sifflet', 'passe', 'frappe', 'interception', 'transversale', 'suspense', 'but', 'arret', 'des', 'secoue', 'carton', 'corner', 'impact', 'impact_fin', 'sifflet_faute', 'zone', 'plongeon', 'drapeau', 'poteau', 'sifflet_fin', 'victoire'];
    files[1] = ['foule', 'tambours', 'clameur', 'lointain', 'claques'];
    suivant(0); setTimeout(garde(function () { suivant(1); }), 60);
  }

  function suivant(q) {
    if (rendus[q] || !files[q].length) return;
    const nom = rendus[q] = files[q].shift();
    const fini = function (b) { rendus[q] = null; if (b) { tampons[nom] = b; if (A[nom]) dose(); else vide(); } setTimeout(garde(function () { suivant(q); }), 0); };
    rend(nom, taux).then(garde(fini), function () { fini(null); });
  }

  function etat() { // seul endroit qui réveille ou endort le contexte
    if (!ctx) return;
    const t = ctx.currentTime, g = bus.fondu.gain; clearTimeout(endort); g.cancelScheduledValues(t);
    if (muet || fige || cache()) {
      g.setTargetAtTime(0, t, 0.03); endort = setTimeout(garde(function () { if (muet || fige || cache()) sur(ctx.suspend()); }), fige ? 120 : 300);
    } else { if (ctx.state !== 'running') sur(ctx.resume()); g.setTargetAtTime(1, t, 0.09); }
    musique.regler(); pulse();
  }

  // sons demandés avant d'être prêts : joués s'ils arrivent encore à temps, sinon oubliés
  function vide() {
    const t = maintenant(); attente = attente.filter(function (a) {
      if (t - a.t > 450) return false;
      if (!tampons[a.nom] || ctx.state !== 'running') return true;
      lance(a.nom); return false;
    });
  }

  function lance(nom) {
    const r = R[nom], t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain();
    if (nom === 'suspense' || nom === 'but' || nom === 'arret' || nom === 'poteau') { // le verdict coupe le suspense
      if (suspens) { suspens.g.gain.setTargetAtTime(0, t, 0.05); try { suspens.s.stop(t + 0.35); } catch (e) { /* fini */ } suspens = null; }
    }
    s.buffer = tampons[nom]; if (r.v) s.playbackRate.value = 1 + (Math.random() * 2 - 1) * r.v;
    s.connect(g); g.connect(bus.effets);
    const voix = { s: s, g: g }; actifs.push(voix); if (nom === 'suspense') suspens = voix;
    s.onended = function () { const i = actifs.indexOf(voix); if (i >= 0) actifs.splice(i, 1); if (suspens === voix) suspens = null; g.disconnect(); };
    if (actifs.length > 12) { const v = actifs.shift(); v.g.gain.setTargetAtTime(0, t, 0.02); try { v.s.stop(t + 0.1); } catch (e) { /* fini */ } }
    s.start(t);
    if (r.duck) { const d = bus.retrait.gain; d.cancelScheduledValues(t); d.setTargetAtTime(r.duck[0], t, 0.05); d.setTargetAtTime(1, t + r.duck[1], 0.5); if (r.duck[1] > 1) musique.effacer(0.3, r.duck[1]); }
  }

  /* Nappes en boucle : le même tampon lu à deux endroits, à gauche et à droite, donne une tribune large pour presque rien */
  const nappes = {};
  function nappe(nom, dest, niveau, tau) {
    let n = nappes[nom]; const t = ctx.currentTime, b = tampons[nom];
    if (!n) {
      if (niveau <= 0 || !b) return;
      const tr = trousse(ctx, dest, 1); n = nappes[nom] = { onde: tr.gain(1, dest), src: [], fin: 0 }; n.g = tr.gain(0, n.onde);
      (b.numberOfChannels > 1 ? [[0, 1, 0]] : [[-0.75, 1, 0], [0.75, 0.973, 0.47]]).forEach(function (p) {
        const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = p[1];
        s.connect(tr.pano(p[0], n.g)); s.start(t, p[2] * b.duration); n.src.push(s);
      });
    }
    clearTimeout(n.fin); n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(niveau, t, tau);
    if (niveau <= 0) n.fin = setTimeout(garde(function () { // nappe muette : on libère les lecteurs
      n.src.forEach(function (s) { try { s.stop(); } catch (e) { /* fini */ } }); n.onde.disconnect(); if (nappes[nom] === n) delete nappes[nom];
    }), tau * 6000);
  }

  function dose() { // niveaux selon le lieu et l'excitation
    if (!ctx) return;
    const match = mode === 'match', menu = mode === 'menu', tau = mode === 'off' ? 0.35 : 0.8;
    nappe('foule', bus.air, match ? 0.62 + 0.3 * exc : menu ? 0.4 : 0, tau);
    nappe('clameur', bus.air, match ? 0.95 * Math.pow(exc, 1.5) : 0, tau);
    nappe('tambours', bus.tribune, menu && !canaux.musique ? 0.42 : 0, tau); // la musique a déjà son rythme
    bus.air.frequency.cancelScheduledValues(ctx.currentTime);
    bus.air.frequency.setTargetAtTime(match ? 1500 + 5500 * exc : 750, ctx.currentTime, tau);
  }

  function isole(nom, niveau) { // clameur lointaine ou claquements, quelque part dans la tribune
    if (!tampons[nom]) return false;
    const tr = trousse(ctx, bus.tribune, 1), g = tr.gain(niveau, tr.pano(Math.random() * 1.6 - 0.8, bus.tribune)), s = ctx.createBufferSource();
    s.buffer = tampons[nom]; s.playbackRate.value = nom === 'claques' ? 0.96 + Math.random() * 0.1 : 0.82 + Math.random() * 0.36;
    s.connect(g); s.onended = function () { g.disconnect(); }; s.start(); return true;
  }

  function pulse() { // un battement toutes les 2 à 5 s : c'est tout le travail du fil principal
    clearTimeout(minuteur); if (!ctx || mode === 'off' || muet || fige || cache()) return;
    minuteur = setTimeout(garde(function () {
      if (ctx.state === 'running') {
        const t = ctx.currentTime, match = mode === 'match', x = Math.random();
        Object.keys(nappes).forEach(function (n) { nappes[n].onde.gain.setTargetAtTime(n === 'tambours' ? 0.7 + Math.random() * 0.4 : 0.74 + Math.random() * 0.46, t, 1.3); });
        if (match && x < 0.2 && t - derniereClaque > 14) { if (isole('claques', 0.13 + 0.14 * exc)) derniereClaque = t; }
        else if (x > (match ? 0.6 - 0.25 * exc : 0.85)) isole('lointain', (match ? 0.16 + 0.22 * exc : 0.1) * (0.6 + Math.random() * 0.6));
      }
      pulse();
    }), 2000 + Math.random() * 3000);
  }

  /* ------------------------------------------------------------------- voix
     Commentaires en français, préenregistrés avec Piper. Une seule phrase à la fois : la plus importante l'emporte. */
  const VOIX = { // variantes, priorité
    envoi: [3, 3], but: [5, 9], arret: [4, 7], faute: [3, 5], jaune: [2, 6], rouge: [2, 8], horsjeu: [2, 5], corner: [2, 4], penalty: [2, 7], coupfranc: [2, 6], mitemps: [1, 6], fin: [1, 6], victoire: [2, 8]
  };
  const paroles = {}, derniereVar = {}; let parole = null;
  function chargerVoix(f) {
    if (!paroles[f]) paroles[f] = W.fetch('assets/sons/voix/' + f + '.mp3').then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, ko) { const p = ctx.decodeAudioData(b, ok, ko); if (p && p.catch) p.catch(ko); }); }) // forme à rappels : vieux Safari
      .catch(function () { delete paroles[f]; return null; });
    return paroles[f];
  }
  function parler(nom, apres) {
    const v = VOIX[nom]; if (!v || !ctx || !canaux.voix || cache()) return;
    if (parole && parole.prio > v[1] && ctx.currentTime < parole.fin) return;
    let i = 1 + Math.floor(Math.random() * v[0]); if (v[0] > 1 && i === derniereVar[nom]) i = i % v[0] + 1; derniereVar[nom] = i;
    const demande = maintenant(), moi = parole = { prio: v[1], fin: ctx.currentTime + 2, s: null }, avant = parler.src;
    chargerVoix(nom + '-' + i).then(garde(function (b) {
      const retard = (maintenant() - demande) / 1000; if (!b || parole !== moi || !canaux.voix || ctx.state !== 'running' || retard > (apres || 0) + 0.7) return;
      const t = ctx.currentTime + Math.max(0, (apres || 0) - retard);
      if (avant && avant.fin > t) { avant.g.gain.setTargetAtTime(0, t, 0.03); try { avant.s.stop(t + 0.15); } catch (e) { /* finie */ } }
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.connect(g); g.connect(bus.voix); s.start(t); moi.fin = t + b.duration; parler.src = { s: s, g: g, fin: moi.fin };
      s.onended = function () { g.disconnect(); if (parole === moi) parole = null; };
      const d = bus.retrait.gain; d.setTargetAtTime(0.5, t, 0.08); d.setTargetAtTime(1, t + b.duration, 0.4); musique.effacer(0.25, t - ctx.currentTime + b.duration);
    }));
  }

  /* ---------------------------------------------------------------- musique
     Quatre morceaux en rotation : on reprend là où la dernière visite s'est arrêtée. Lecture au fil de l'eau, un seul fichier à la fois. */
  const MORCEAUX = [
    { f: 'funky-pop', titre: 'Funky Pop' }, { f: '50-over-the-speed-limit', titre: '50 Over The Speed Limit' },
    { f: 'retro-synths', titre: 'Retro Synths' }, { f: 'back-in-the-80s', titre: 'Back In The 80s' }
  ];
  const musique = (function () {
    let el = null, i = -1, echecs = 0, pause = 0, annonce = -1;
    const voulue = function () { return !!ctx && canaux.musique && !fige && !cache() && mode !== 'off'; };
    function preparer() {
      if (el) return; el = new W.Audio(); el.preload = 'auto'; el.setAttribute('playsinline', '');
      try { i = (parseInt(W.localStorage.getItem('shukik.morceau'), 10) || 0) % MORCEAUX.length - 1; } catch (e) { i = -1; } if (i < -1) i = -1;
      ctx.createMediaElementSource(el).connect(bus.musique);
      el.addEventListener('ended', garde(function () { suivante(); }));
      el.addEventListener('error', garde(function () { if (++echecs < MORCEAUX.length) suivante(); }));
      el.addEventListener('playing', garde(function () { echecs = 0; if (annonce !== i) { annonce = i; W.dispatchEvent(new CustomEvent('shukik:morceau', { detail: { titre: MORCEAUX[i].titre, artiste: 'HoliznaCC0' } })); } }));
      suivante(true);
    }
    function suivante(sansLire) {
      i = (i + 1) % MORCEAUX.length; el.src = 'assets/sons/musique/' + MORCEAUX[i].f + '.mp3';
      try { W.localStorage.setItem('shukik.morceau', String((i + 1) % MORCEAUX.length)); } catch (e) { /* mémoire indisponible */ }
      if (!sansLire && voulue()) sur(el.play());
    }
    return {
      regler: garde(function () { // seul endroit qui lance, arrête ou dose la musique
        if (!ctx) return; clearTimeout(pause); const t = ctx.currentTime, g = bus.musique.gain; g.cancelScheduledValues(t);
        if (!voulue()) { g.setTargetAtTime(0, t, 0.12); if (el && !el.paused) pause = setTimeout(function () { if (!voulue()) el.pause(); }, 500); return; }
        preparer(); g.setTargetAtTime(mode === 'match' ? 0.13 : 0.42, t, 0.6); // en match, elle reste derrière la tribune
        if (el.paused) sur(el.play());
      }),
      effacer: garde(function (niveau, d) { const g = bus.retraitMusique.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(niveau, t, 0.08); g.setTargetAtTime(1, t + d, 0.6); }),
      suivante: garde(function () { if (el) suivante(); }),
      etat: function () { return { i: i, lit: !!el && !el.paused, t: el ? el.currentTime : 0, src: el ? el.src : '' }; }
    };
  })();

  /* --------------------------------------------------------------------- API */

  S.Audio = {
    unlock: garde(function () {
      if (!ctx) creer(); if (!ctx) return;
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); // déverrouille iOS
      etat(); dose();
    }),
    play: garde(function (nom) {
      if (!ctx || !canaux.effets || cache() || !Object.prototype.hasOwnProperty.call(R, nom)) return;
      const t = maintenant(); if (t - (dernier[nom] || -1e4) < 35) return; dernier[nom] = t;
      if (tampons[nom] && ctx.state === 'running') return lance(nom);
      if (!tampons[nom]) { const f = files[0], i = f.indexOf(nom); if (i > 0) { f.splice(i, 1); f.unshift(nom); } }
      attente.push({ nom: nom, t: t });
    }),
    ambience: garde(function (m) { mode = m === 'menu' || m === 'match' ? m : 'off'; if (ctx) { dose(); musique.regler(); pulse(); } }),
    excite: garde(function (x) { x = +x; exc = x > 0 ? Math.min(1, x) : 0; if (ctx) dose(); }),
    // canaux : 'musique', 'effets', 'voix'
    actif: function (n) { return !!canaux[n]; },
    regler: garde(function (n, oui) {
      if (!(n in canaux)) return; canaux[n] = !!oui; muet = toutCoupe();
      try { W.localStorage.setItem(CLE, JSON.stringify(canaux)); } catch (e) { /* mémoire indisponible */ }
      if (ctx) {
        const t = ctx.currentTime; bus.canalEffets.gain.setTargetAtTime(canaux.effets ? 1 : 0, t, 0.05); dose();
        if (!canaux.voix && parler.src) { parler.src.g.gain.setTargetAtTime(0, t, 0.03); try { parler.src.s.stop(t + 0.15); } catch (e) { /* finie */ } parole = null; }
      }
      etat();
    }),
    geler: garde(function (b) { if (fige !== !!b) { fige = !!b; etat(); } }), // pause du match
    dire: garde(parler), // dire('but', délai en s)
    preparerVoix: garde(function () { if (ctx && canaux.voix) Object.keys(VOIX).forEach(function (n) { for (let j = 1; j <= VOIX[n][0]; j++) chargerVoix(n + '-' + j); }); }),
    morceauSuivant: garde(function () { musique.suivante(); }),
    // réservé à test-audio.html
    _test: { musique: musique, canaux: canaux, parole: function () { return parole; }, noms: Object.keys(R), ambiances: Object.keys(A), rend: rend, bus: console_, etat: function () { return { ctx: ctx && ctx.state, mode: mode, exc: exc, prets: Object.keys(tampons), nappes: Object.keys(nappes), actifs: actifs.length, bus: bus }; } }
  };
})(window.SHUKIK = window.SHUKIK || {});
