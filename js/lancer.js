/* =====================================================================
   SHUKIK : le lancer de dés à la main. On attrape les dés, on les secoue
   et on les jette. Le résultat reste tiré par le moteur : le geste ne
   change que la façon dont les dés volent.
   S.Lancer.monter(parent, { n, equipe, haut, bas, de, jeter }) -> { retirer }
   ===================================================================== */
(function (S) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const son = n => { try { S.Audio && S.Audio.play(n); } catch (e) { /* son facultatif */ } };
  const vibrer = n => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* facultatif */ } };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };

  // une main en gant, dessinée : la paume derrière les dés, le pouce et les doigts devant
  const DOIGT = (x, y, w, h, a) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + w / 2 + '" transform="rotate(' + a + ' ' + (x + w / 2) + ' ' + (y + h) + ')"/>';
  const PAUME = '<svg viewBox="0 0 160 150" aria-hidden="true"><g class="gant">' + DOIGT(26, 14, 26, 70, -20) + DOIGT(52, 2, 27, 76, -6) + DOIGT(81, 2, 27, 76, 6) + DOIGT(108, 14, 26, 70, 20) +
    '<path d="M28 66C24 100 44 128 80 128s56-28 52-62C112 50 48 50 28 66Z"/></g><path class="poignet" d="M54 124h52l4 24H50z"/></svg>';
  const POUCE = '<svg viewBox="0 0 160 150" aria-hidden="true"><g class="gant">' + DOIGT(10, 66, 30, 62, -48) + '<path d="M30 104c18 30 82 30 100 0 2 22-18 40-50 40s-52-18-50-40Z"/></g></svg>';

  function monter(parent, o) {
    const z = el('div', 'm-lancer t' + o.equipe); z.style.top = o.haut + 'px'; z.style.bottom = o.bas + 'px';
    const dos = el('div', 'la-main'), devant = el('div', 'la-main devant'), aide = el('p', 'la-aide', o.n > 1 ? 'Attrape tes dés' : 'Attrape ton dé');
    dos.innerHTML = PAUME; devant.innerHTML = POUCE;
    const face = () => 1 + Math.floor(Math.random() * 6);
    const des = [];
    for (let i = 0; i < o.n; i++) { const d = el('div', 'la-de'); d.appendChild(o.de(face())); des.push({ e: d, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0 }); }
    z.appendChild(dos); des.forEach(d => z.appendChild(d.e)); z.append(devant, aide);
    parent.appendChild(z);

    let W = 0, H = 0, tenu = null, vol = 0, raf = 0, fini = false, dernierSon = 0, dernierT = 0;
    const main = { x: 0, y: 0 }, trace = [];
    const repos = i => ({ x: W / 2 + (i - (o.n - 1) / 2) * 78, y: H * .68, a: (i ? 14 : -11) });
    function mesurer() { W = z.clientWidth; H = z.clientHeight; }
    mesurer(); des.forEach((d, i) => Object.assign(d, repos(i)));
    const ici = ev => { const r = z.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, t: performance.now() }; };

    z.addEventListener('pointerdown', ev => {
      if (vol || tenu) return;
      ev.preventDefault(); mesurer(); const p = ici(ev);
      tenu = { id: ev.pointerId, x: p.x, y: p.y, chemin: 0, sx: 0, sy: 0 }; main.x = p.x; main.y = p.y; trace.length = 0; trace.push(p);
      try { z.setPointerCapture(ev.pointerId); } catch (e) { /* facultatif */ }
      z.classList.add('tenu'); aide.textContent = 'Secoue, puis jette vers le but'; son('secoue'); vibrer(12);
    });
    z.addEventListener('pointermove', ev => {
      if (!tenu || ev.pointerId !== tenu.id) return;
      const p = ici(ev), dx = p.x - tenu.x, dy = p.y - tenu.y, pas = Math.hypot(dx, dy);
      tenu.chemin += pas; tenu.x = p.x; tenu.y = p.y; trace.push(p); while (trace.length > 2 && p.t - trace[0].t > 120) trace.shift();
      // les dés s'entrechoquent quand la main change de sens
      if (pas > 5) {
        if (dx * tenu.sx + dy * tenu.sy < 0 && p.t - dernierSon > 90) { dernierSon = p.t; son('secoue'); vibrer(8); des.forEach(d => { d.e.firstChild.replaceWith(o.de(face())); }); }
        tenu.sx = dx; tenu.sy = dy;
      }
    });
    function lacher(ev, annule) {
      if (!tenu || ev.pointerId !== tenu.id) return;
      const p = ici(ev), a = trace[0] || p, dt = Math.max(16, p.t - a.t), vx = (p.x - a.x) / dt, vy = (p.y - a.y) / dt, chemin = tenu.chemin;
      tenu = null; z.classList.remove('tenu');
      // un simple toucher ne lance pas : il faut secouer, ou donner un coup vers le haut
      if (annule || (chemin < 140 && vy > -.35)) { aide.textContent = 'Secoue-les, puis jette-les vers le but'; return; }
      const force = clamp(Math.hypot(vx, vy) / 2.2 + Math.min(chemin, 900) / 2600, .15, 1), travers = clamp(vx / (Math.abs(vy) + .6), -1, 1);
      vol = performance.now(); z.classList.add('vol');
      des.forEach((d, i) => { d.x = main.x + (i ? 20 : -20); d.y = main.y - 10; d.vx = travers * (500 + 500 * force) + (i ? 110 : -110) + (Math.random() - .5) * 90; d.vy = -(700 + 900 * force); d.va = (Math.random() < .5 ? -1 : 1) * (500 + 700 * force); });
      vibrer(25);
      o.jeter({ dx: travers, force: force });
    }
    z.addEventListener('pointerup', ev => lacher(ev, false));
    z.addEventListener('pointercancel', ev => lacher(ev, true));

    function image(t) {
      const dt = Math.min(.05, dernierT ? (t - dernierT) / 1000 : .016); dernierT = t;
      if (tenu) { main.x += (tenu.x - main.x) * Math.min(1, dt * 22); main.y += (tenu.y - main.y) * Math.min(1, dt * 22); }
      des.forEach((d, i) => {
        if (vol) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 700 * dt; d.a += d.va * dt; if (d.x < 30 || d.x > W - 30) d.vx *= -1; }
        else if (tenu) {
          const k = t / 55 + i * 2.6;
          d.x = main.x + (o.n > 1 ? (i ? 22 : -22) : 0) + Math.cos(k) * 7; d.y = main.y - 14 + Math.sin(k * 1.3) * 7; d.a = Math.sin(k * .8) * 28;
        } else { const r = repos(i), c = Math.min(1, dt * 12); d.x += (r.x - d.x) * c; d.y += (r.y - d.y) * c; d.a += (r.a - d.a) * c; }
        const s = vol ? Math.max(.55, 1 - (t - vol) / 600) : tenu ? 1 : 1.04;
        d.e.style.transform = 'translate(' + d.x + 'px,' + d.y + 'px) rotate(' + d.a + 'deg) scale(' + s + ')';
      });
      const penche = tenu ? clamp((tenu.x - main.x) * .5, -25, 25) : 0;
      dos.style.transform = devant.style.transform = 'translate(' + main.x + 'px,' + main.y + 'px) rotate(' + penche + 'deg)';
      if (vol && t - vol > 320) return oter();
      raf = requestAnimationFrame(image);
    }
    function oter() { fini = true; cancelAnimationFrame(raf); z.remove(); }
    raf = requestAnimationFrame(image);
    // si les dés sont en l'air, ils finissent leur envol avant de disparaître
    return { retirer() { if (!fini && !vol) oter(); } };
  }

  S.Lancer = { monter: monter };
})(window.SHUKIK = window.SHUKIK || {});
