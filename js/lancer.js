/* =====================================================================
   SHUKIK : le lancer de dés à la main. On attrape les dés, on les secoue
   et on les jette. Le résultat reste tiré par le moteur : le geste ne
   change que la façon dont les dés volent.
   options : { n, equipe, gardien, haut, bas, x, y, de, jeter }
     x, y : où les dés attendent, en fraction de la zone
   S.Lancer.monter(parent, o)  -> { retirer }          à ton doigt
   S.Lancer.adverse(parent, o) -> { lancer, retirer }  la main d'en face
   ===================================================================== */
(function (S) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lisse = k => k * k * (3 - 2 * k);
  const CALME = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const son = n => { try { S.Audio && S.Audio.play(n); } catch (e) { /* son facultatif */ } };
  const vibrer = n => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* facultatif */ } };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  const face = () => 1 + Math.floor(Math.random() * 6);

  // une main gantée : la paume derrière les dés, le pouce et le bas de la paume devant
  const DOIGT = (x, y, w, h, a) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + w / 2 + '" transform="rotate(' + a + ' ' + (x + w / 2) + ' ' + (y + h) + ')"/>';
  const PAUME = '<svg viewBox="0 0 160 150" aria-hidden="true"><path class="poignet" d="M52 120h56l5 30H47z"/><g class="gant">' + DOIGT(26, 14, 26, 70, -20) + DOIGT(52, 2, 27, 76, -6) + DOIGT(81, 2, 27, 76, 6) + DOIGT(108, 14, 26, 70, 20) +
    '<path d="M28 66C24 100 44 128 80 128s56-28 52-62C112 50 48 50 28 66Z"/></g></svg>';
  const POUCE = '<svg viewBox="0 0 160 150" aria-hidden="true"><g class="gant">' + DOIGT(10, 66, 30, 62, -48) + '<path d="M30 104c18 30 82 30 100 0 2 22-18 40-50 40s-52-18-50-40Z"/></g></svg>';
  const FLECHES = '<svg viewBox="0 0 60 84" aria-hidden="true"><path d="M8 78l22-20 22 20"/><path d="M8 52l22-20 22 20"/><path d="M8 26L30 6l22 20"/></svg>';

  // ce que les deux mains ont en commun : la zone, la main, les dés
  function table(parent, o, cls) {
    const z = el('div', 'm-lancer t' + o.equipe + (o.gardien ? ' gardien' : '') + ' ' + cls + (parent.clientHeight - o.haut - o.bas < 380 ? ' court' : '')); z.style.top = o.haut + 'px'; z.style.bottom = o.bas + 'px';
    const dos = el('div', 'la-main'), devant = el('div', 'la-main'); dos.innerHTML = PAUME; devant.innerHTML = POUCE;
    const des = [];
    for (let i = 0; i < o.n; i++) { const e = el('div', 'la-de'); e.appendChild(o.de(face())); des.push({ e: e, x: 0, y: 0, a: 0, s: 1, vx: 0, vy: 0, va: 0 }); }
    z.appendChild(dos); des.forEach(d => z.appendChild(d.e)); z.appendChild(devant); parent.appendChild(z);
    const T = {
      z: z, des: des, main: { x: 0, y: 0, a: 0 }, W: z.clientWidth, H: z.clientHeight, fini: false, vol: 0,
      cote: i => (i - (o.n - 1) / 2) * 2, // -1, 1 pour deux dés ; 0 pour un seul
      rouler() { des.forEach(d => d.e.firstChild.replaceWith(o.de(face()))); },
      poser() {
        des.forEach(d => { d.e.style.transform = 'translate(' + d.x + 'px,' + d.y + 'px) rotate(' + d.a + 'deg) scale(' + d.s + ')'; });
        dos.style.transform = devant.style.transform = 'translate(' + T.main.x + 'px,' + T.main.y + 'px) rotate(' + T.main.a + 'deg)';
      },
      // les dés serrés dans la paume ; sens : 1 main vers le haut, -1 main d'en face
      dansLaMain(t, sens, ampli) {
        des.forEach((d, i) => { const k = t / 55 + i * 2.6; d.x = T.main.x + T.cote(i) * 21 + Math.cos(k) * 7 * ampli; d.y = T.main.y - sens * 12 + Math.sin(k * 1.3) * 7 * ampli; d.a = Math.sin(k * .8) * 28 * ampli + T.cote(i) * 9; d.s = 1; });
      },
      partir(t, travers, force, sens) {
        T.vol = t; z.classList.add('vol');
        des.forEach((d, i) => { d.vx = travers * (500 + 500 * force) + T.cote(i) * 110 + (Math.random() - .5) * 90; d.vy = -sens * (700 + 900 * force); d.va = (Math.random() < .5 ? -1 : 1) * (500 + 700 * force); });
      },
      voler(t, dt, sens) { des.forEach(d => { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += sens * 700 * dt; d.a += d.va * dt; d.s = Math.max(.5, 1 - (t - T.vol) / 420); d.e.style.opacity = clamp(1.5 - (t - T.vol) / 130, 0, 1); if (d.x < 30 || d.x > T.W - 30) d.vx *= -1; }); return t - T.vol > 300; },
      oter() { if (!T.fini) { T.fini = true; z.remove(); } }
    };
    T.animer = f => { // une image à la fois, figée avec la pause
      let avant = 0, horloge = 0;
      const pas = n => { if (T.fini) return; if (!z.isConnected) { T.fini = true; return; } const dt = Math.min(.05, avant ? (n - avant) / 1000 : .016); avant = n; if (!parent.classList.contains('fige')) { horloge += dt * 1000; f(horloge, dt); T.poser(); } requestAnimationFrame(pas); };
      requestAnimationFrame(pas);
    };
    return T;
  }

  /* ---------- à ton doigt ---------- */
  function monter(parent, o) {
    const T = table(parent, o, 'mien'), z = T.z, un = o.n < 2;
    const DIT = [un ? 'Attrape ton dé' : 'Attrape tes dés', 'Secoue !', 'Lance !'];
    const aide = el('p', 'la-aide', DIT[0]), fl = el('div', 'la-fleches'), rond = el('div', 'la-rond'); fl.innerHTML = FLECHES; z.prepend(rond); z.append(fl, aide);
    z.tabIndex = 0; z.setAttribute('role', 'button'); z.setAttribute('aria-label', un ? 'Lancer ton dé' : 'Lancer tes dés');
    const repos = i => ({ x: T.W * o.x + T.cote(i) * 39, y: T.H * o.y, a: T.cote(i) * 12 + (un ? -8 : 0) });
    T.des.forEach((d, i) => Object.assign(d, repos(i))); rond.style.left = fl.style.left = o.x * 100 + '%'; rond.style.top = fl.style.top = o.y * 100 + '%';
    let tenu = null, libre = 0, h = 0, dernierSon = 0, lance = false; const trace = [];
    const dire = t => { if (aide.textContent !== t) { aide.textContent = t; aide.classList.remove('pop'); void aide.offsetWidth; aide.classList.add('pop'); } };
    const ici = ev => { const r = z.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, t: performance.now(), leve: ev.pointerType === 'mouse' ? 12 : 44 }; }; // la main se tient au-dessus du doigt, qui ne la cache pas

    function jeter(travers, force) {
      if (lance) return; lance = true; tenu = null; z.classList.remove('tenu', 'demo'); T.partir(h, travers, force, 1); vibrer(25); o.jeter({ dx: travers, force: force });
    }
    z.addEventListener('pointerdown', ev => {
      if (lance || tenu) return;
      ev.preventDefault(); T.W = z.clientWidth; T.H = z.clientHeight; const p = ici(ev);
      tenu = { id: ev.pointerId, x: p.x, y: p.y - p.leve, px: p.x, py: p.y, chemin: 0, sx: 0, sy: 0 }; trace.length = 0; trace.push(p);
      if (!z.classList.contains('demo')) { T.main.x = tenu.x; T.main.y = tenu.y; }
      try { z.setPointerCapture(ev.pointerId); } catch (e) { /* facultatif */ }
      z.classList.remove('demo'); z.classList.add('tenu'); dire(DIT[1]); son('secoue'); vibrer(12);
    });
    z.addEventListener('pointermove', ev => {
      if (!tenu || ev.pointerId !== tenu.id) return;
      const p = ici(ev), dx = p.x - tenu.px, dy = p.y - tenu.py, pas = Math.hypot(dx, dy);
      tenu.chemin += pas; tenu.px = p.x; tenu.py = p.y; tenu.x = p.x; tenu.y = p.y - p.leve; trace.push(p); while (trace.length > 2 && p.t - trace[0].t > 120) trace.shift();
      if (tenu.chemin > 260) dire(DIT[2]);
      if (pas > 5) { // les dés s'entrechoquent quand la main change de sens
        if (dx * tenu.sx + dy * tenu.sy < 0 && p.t - dernierSon > 90) { dernierSon = p.t; son('secoue'); vibrer(8); T.rouler(); }
        tenu.sx = dx; tenu.sy = dy;
      }
    });
    function lacher(ev, annule) {
      if (!tenu || ev.pointerId !== tenu.id) return;
      const p = ici(ev), a = trace[0] || p, dt = Math.max(16, p.t - a.t), vx = (p.x - a.x) / dt, vy = (p.y - a.y) / dt, chemin = tenu.chemin;
      // un simple toucher ne lance pas : il faut avoir secoué, ou donner un coup vers le haut
      if (annule || (chemin < 70 && vy > -.25)) { tenu = null; libre = h; z.classList.remove('tenu'); dire('Garde le doigt posé et secoue'); return; }
      jeter(clamp(vx / (Math.abs(vy) + .6), -1, 1), clamp(Math.hypot(vx, vy) / 2.2 + Math.min(chemin, 900) / 2600, .15, 1));
    }
    z.addEventListener('pointerup', ev => lacher(ev, false)); z.addEventListener('pointercancel', ev => lacher(ev, true));
    z.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat) jeter(Math.random() - .5, .6); } });

    // tant qu'on n'a rien touché, la main montre le geste : elle prend les dés, secoue, et part vers le haut
    const TOUR = 2900;
    T.animer((t, dt) => {
      h = t;
      if (lance) { if (T.voler(t, dt, 1)) T.oter(); return; }
      if (tenu) {
        const c = Math.min(1, dt * 24); T.main.x += (tenu.x - T.main.x) * c; T.main.y += (tenu.y - T.main.y) * c; T.main.a = clamp((tenu.x - T.main.x) * .5, -25, 25);
        return T.dansLaMain(t, 1, 1);
      }
      const q = (t - libre - 700) % TOUR, montre = !CALME && t - libre > 700 && q < 1900; z.classList.toggle('demo', montre);
      if (montre) {
        const X = T.W * o.x, Y = T.H * o.y + 8, lever = lisse(clamp((q - 250) / 250, 0, 1)), jet = lisse(clamp((q - 1350) / 350, 0, 1));
        T.main.x = X + (q > 450 && q < 1350 ? Math.sin((q - 450) / 900 * Math.PI * 6) * 26 : 0); T.main.y = Y + 46 * (1 - lisse(clamp(q / 250, 0, 1))) - lever * 14 - jet * 74; T.main.a = (T.main.x - X) * .35;
        if (q > 250) return T.dansLaMain(t, 1, q > 450 && q < 1350 ? 1 : .2);
      }
      T.des.forEach((d, i) => { const r = repos(i), c = Math.min(1, dt * 12); d.x += (r.x - d.x) * c; d.y += (r.y - d.y) * c; d.a += (r.a - d.a) * c; d.s = 1.04 + (CALME ? 0 : Math.sin(t / 260) * .03); });
    });
    return { retirer() { if (!lance) T.oter(); } }; // les dés en l'air finissent leur envol
  }

  /* ---------- la main d'en face : elle entre par le haut et jette vers toi ---------- */
  function adverse(parent, o) {
    const T = table(parent, o, 'autre'), X = T.W * o.x, Y = Math.max(118, T.H * .3);
    let h = 0, lance = false, dernier = 0; T.main.x = X; T.main.y = -120; T.main.a = 180; T.dansLaMain(0, -1, 0);
    T.animer((t, dt) => {
      h = t;
      if (lance) { T.main.y -= dt * 420; if (T.voler(t, dt, -1)) T.oter(); return; }
      const entre = lisse(clamp(t / 320, 0, 1)), k = t > 320 ? Math.sin((t - 320) / 1000 * Math.PI * 6) : 0; // trois secousses par seconde
      T.main.x = X + k * 24; T.main.y = -120 + (Y + 120) * entre + Math.abs(k) * 8; T.main.a = 180 - k * 11; T.dansLaMain(t, -1, t > 320 ? 1 : .2);
      const coup = Math.floor((t - 320) / 167); if (coup > dernier && coup < 14) { dernier = coup; if (coup % 2) { son('secoue'); T.rouler(); } }
    });
    return {
      lancer() { if (lance || T.fini) return null; lance = true; const g = { dx: (Math.random() - .5) * .8, force: .5 + Math.random() * .4, enFace: true }; T.partir(h, g.dx, g.force, -1); vibrer(15); return g; },
      retirer() { if (!lance) T.oter(); }
    };
  }

  S.Lancer = { monter: monter, adverse: adverse };
})(window.SHUKIK = window.SHUKIK || {});
