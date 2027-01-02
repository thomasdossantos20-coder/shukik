/* SHUKIK : le robot qui joue. Il s'exécute dans la page et ne touche que ce qu'un pouce peut toucher. */
export function robot() {
  const S = SHUKIK, J = window.__r = { n: 0, fin: 0, fps: [], err: [] }, q = s => document.querySelector(s), dodo = ms => new Promise(r => setTimeout(r, ms));
  let c = 0, n0 = performance.now(); (function f(n) { c++; if (n - n0 > 1000) { J.fps.push(Math.round(c * 1000 / (n - n0))); c = 0; n0 = n; } requestAnimationFrame(f); })(n0);
  const pe = (el, t, x, y) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, button: 0, isPrimary: true }));
  async function des(z) { // attraper, secouer, jeter vers le haut
    const r = z.getBoundingClientRect(); let x = r.left + r.width / 2, y = r.top + r.height * .6; pe(z, 'pointerdown', x, y);
    for (let i = 0; i < 12; i++) { await dodo(35); x += i % 2 ? 45 : -45; pe(z, 'pointermove', x, y); } for (let i = 0; i < 4; i++) { await dodo(16); y -= 40; pe(z, 'pointermove', x, y); } pe(z, 'pointerup', x, y);
  }
  (async () => {
    for (;;) {
      await dodo(180); const g = S.Match.game; if (!g) { J.fin = Date.now(); return; }
      try {
        const e = q('.m-ecran:not([data-fait]) .m-choix button'), par = q('.m-gant'), z = q('.m-lancer.mien:not(.vol)'), m = q('.m');
        if (e) { await dodo(650); e.click(); J.n++; await dodo(300); }
        else if (par) { await dodo(600); par.click(); J.n++; }
        else if (z) { await des(z); J.n++; await dodo(300); }
        else if (m && m.dataset.etat === 'attente') {
          const coin = q('.m-actions [data-a=corner]'), L = g.legal(); if (coin) { coin.click(); J.n++; continue; }
          if (L.phase !== 'turn') continue; const a = S.ai(g);
          if (a.type !== 'pass') { const k = q('.m-carte[data-id="' + a.card + '"]'); if (k && !k.classList.contains('choisie')) k.click(); await dodo(120); }
          const b = q('.m-panneau [data-a=' + a.type + ']'); if (b) { b.click(); J.n++; }
        }
      } catch (x) { J.err.push('robot : ' + x.message); }
    }
  })();
}
