/* =====================================================================
   SHUKIK : terrain de secours en 2D (Canvas), même API que la scène 3D.
   Utilisé si Three.js ou WebGL manque, ou avec ?2d dans l'adresse.
   ===================================================================== */
(function (S) {
  'use strict';
  const C = { noir: '#0a0a0c', encre: '#14161c', rouge: '#f40612', bleu: '#0b4bd8', vert: '#4aa528' }, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, smooth = k => k * k * (3 - 2 * k), outC = k => 1 - Math.pow(1 - k, 3);
  const F = px => 'italic 800 ' + Math.round(px) + 'px "Barlow Condensed","Arial Narrow",Impact,sans-serif';

  function create(el) {
    const G = S.geo, ROWS = G.rows(), N = G.N(), RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none'; el.appendChild(cv);
    let W = 1, H = 1, ins = { top: 0, bottom: 0 }, view = 0, vk = 0, mode = 'off', speed = 1, clock = 0, poss = 0, cell = { row: 0, lane: 0 }, targets = [], cb = null, R = { x: 0, y: 0, w: 1, h: 1 };
    const ball = { u: .5, v: .5, h: 0, s: 1, a: 0 }, from = { dice: null, ban: null, flash: 0, zone: -1, tendu: -1 };
    // terrain normalisé : u 0..1 (gauche vers droite vue joueur 0), v 0..1 (ligne 2N en haut)
    function rect(c) {
      if (c.row === 0) return { u0: .38, u1: .62, v0: .5 - .4 / ROWS, v1: .5 + .4 / ROWS };
      const v0 = 1 - c.row / ROWS, v1 = v0 + 1 / ROWS, end = c.row === 1 || c.row === ROWS;
      if (end) return c.lane === 0 ? { u0: .25, u1: .75, v0: v0, v1: v1 } : c.lane < 0 ? { u0: 0, u1: .25, v0: v0, v1: v1 } : { u0: .75, u1: 1, v0: v0, v1: v1 };
      return c.lane < 0 ? { u0: 0, u1: .5, v0: v0, v1: v1 } : { u0: .5, u1: 1, v0: v0, v1: v1 };
    }
    const mid = c => { const r = rect(c); return { u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2 }; };
    const flip = () => vk > .5;
    const X = u => R.x + (flip() ? 1 - u : u) * R.w, Y = v => R.y + (flip() ? 1 - v : v) * R.h;
    function box(c, m) { const r = rect(c), x0 = X(r.u0), x1 = X(r.u1), y0 = Y(r.v0), y1 = Y(r.v1); m = m || 0; return [Math.min(x0, x1) + m, Math.min(y0, y1) + m, Math.abs(x1 - x0) - 2 * m, Math.abs(y1 - y0) - 2 * m]; }
    function layout() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight), d = Math.min(window.devicePixelRatio || 1, 2); if (w !== W || h !== H || cv.width !== Math.round(w * d)) { W = w; H = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      g.setTransform(d, 0, 0, d, 0, 0); const top = ins.top + 26, fh = Math.max(120, H - top - ins.bottom - 26), fw = clamp(fh * 1.5, Math.min(W * .86, fh * .62), W * .86); R = { x: (W - fw) / 2, y: top, w: fw, h: fh };
    }
    function zoneText(c, up) { const b = box(c); g.fillStyle = 'rgba(232,6,18,.92)'; g.fillRect(b[0], b[1], b[2], b[3]); g.save(); g.translate(b[0] + b[2] / 2, b[1] + b[3] / 2); if (!up) g.rotate(Math.PI); let s = b[3] * .55; g.font = F(s); s *= Math.min(1, b[2] * .88 / g.measureText('SHUKIK-ZONE').width); g.font = F(s); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = s * .2; g.strokeStyle = C.noir; g.strokeText('SHUKIK-ZONE', 0, s * .05); g.fillStyle = '#fff'; g.fillText('SHUKIK-ZONE', 0, s * .05); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(b[0], b[1], b[2], b[3]); }
    function token(u, v, p, num) { const x = X(u), y = Y(v), r = clamp(R.w * .032, 8, 17); g.fillStyle = 'rgba(0,30,0,.35)'; g.beginPath(); g.ellipse(x + 2, y + r * .95, r, r * .4, 0, 0, TAU); g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.noir; g.fillStyle = p === 2 ? '#2f9423' : p ? C.bleu : '#fff'; g.beginPath(); g.moveTo(x - r * .55, y - r * .8); g.lineTo(x + r * .55, y - r * .8); g.lineTo(x + r * 1.2, y - r * .2); g.lineTo(x + r * .75, y + r * .15); g.lineTo(x + r * .65, y + r); g.lineTo(x - r * .65, y + r); g.lineTo(x - r * .75, y + r * .15); g.lineTo(x - r * 1.2, y - r * .2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = p ? '#fff' : C.encre; g.font = F(r * 1.15); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, x, y + r * .15); }
    function drawBall(x, y, r, a) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = C.noir; g.lineWidth = Math.max(2, r * .16); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.stroke(); g.save(); g.clip(); g.fillStyle = C.noir; const pent = (x, y, s, o) => { g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(x + Math.cos(o + i / 5 * TAU) * s, y + Math.sin(o + i / 5 * TAU) * s); g.fill(); }; pent(0, 0, r * .36, -Math.PI / 2); g.lineWidth = r * .08; for (let i = 0; i < 5; i++) { const q = -Math.PI / 2 + i / 5 * TAU; g.beginPath(); g.moveTo(Math.cos(q) * r * .36, Math.sin(q) * r * .36); g.lineTo(Math.cos(q) * r * .72, Math.sin(q) * r * .72); g.stroke(); pent(Math.cos(q) * r * .98, Math.sin(q) * r * .98, r * .34, q + Math.PI); } g.restore(); g.restore(); }
    function die(x, y, s, v, blue, a) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = blue ? '#0a56d6' : '#fff'; g.strokeStyle = C.noir; g.lineWidth = s * .08; const q = s * .5, r = s * .16; g.beginPath(); g.moveTo(-q + r, -q); g.arcTo(q, -q, q, q, r); g.arcTo(q, q, -q, q, r); g.arcTo(-q, q, -q, -q, r); g.arcTo(-q, -q, q, -q, r); g.closePath(); g.fill(); g.stroke(); const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] }; g.fillStyle = blue ? '#fff' : v === 1 ? C.rouge : C.noir; P[v].forEach(p => { g.beginPath(); g.arc(p[0] * s * .26, p[1] * s * .26, s * (v === 1 ? .15 : .1), 0, TAU); g.fill(); }); g.restore(); }
    function goalBox(c) { const b = box(c), top = b[1] + b[3] / 2 < R.y + R.h / 2, h = 18, w = b[2] * .62, x = b[0] + (b[2] - w) / 2, y = top ? R.y - h : R.y + R.h; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(x + w * i / 12, y); g.lineTo(x + w * i / 12, y + h); g.stroke(); } for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(x, y + h * i / 3); g.lineTo(x + w, y + h * i / 3); g.stroke(); } g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(x, y, w, h); }
    function draw() {
      layout(); g.fillStyle = '#2c7416'; g.fillRect(0, 0, W, H); const rh = R.h / ROWS;
      for (let r = -Math.ceil(R.y / rh) - 1; r * rh + R.y < H; r++) { g.fillStyle = r & 1 ? '#55aa2b' : '#378a22'; g.fillRect(0, R.y + r * rh, W / 2, rh + 1); g.fillStyle = r & 1 ? '#378a22' : '#55aa2b'; g.fillRect(W / 2, R.y + r * rh, W / 2, rh + 1); }
      for (let r = 1; r <= ROWS; r++) [-1, 1].forEach(l => { const c = { row: r, lane: l }; if (G.isFreeKick(c, 0) || G.isFreeKick(c, 1)) { const b = box(c); g.save(); g.beginPath(); g.rect(b[0], b[1], b[2], b[3]); g.clip(); g.fillStyle = 'rgba(226,190,40,.26)'; g.fillRect(b[0], b[1], b[2], b[3]); g.strokeStyle = 'rgba(255,196,44,.85)'; g.lineWidth = 6; g.beginPath(); for (let k = Math.floor((b[0] + b[1]) / 26) * 26; k < b[0] + b[2] + b[1] + b[3]; k += 26) { g.moveTo(k - b[1] - b[3], b[1] + b[3]); g.lineTo(k - b[1], b[1]); } g.stroke(); g.restore(); } });
      const zf = S.BOARD.freeKickRows + 1; // zone de coup franc : une seule zone, sans ligne à l'intérieur
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let r = zf; r <= ROWS - zf; r++) { g.beginPath(); g.moveTo(R.x, R.y + r * rh); g.lineTo(R.x + R.w, R.y + r * rh); g.stroke(); }
      g.beginPath(); g.moveTo(R.x + R.w / 2, R.y + zf * rh); g.lineTo(R.x + R.w / 2, R.y + R.h - zf * rh); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.strokeRect(R.x, R.y, R.w, R.h); g.beginPath(); g.moveTo(R.x, R.y + R.h / 2); g.lineTo(R.x + R.w, R.y + R.h / 2); g.stroke(); g.beginPath(); g.arc(R.x + R.w / 2, R.y + R.h / 2, Math.min(R.w * .13, rh * .8), 0, TAU); g.stroke();
      const a = { row: ROWS, lane: 0 }, b = { row: 1, lane: 0 }; zoneText(a, !flip()); zoneText(b, flip()); goalBox(a); goalBox(b);
      if (from.zone >= 0) { const z = box({ row: G.goalRow(from.zone), lane: 0 }); g.fillStyle = 'rgba(255,255,255,' + (.5 * Math.abs(Math.sin(clock * 12))) + ')'; g.fillRect(z[0], z[1], z[2], z[3]); }
      if (from.tendu >= 0) { const z = box({ row: G.goalRow(from.tendu), lane: 0 }), k = .5 + .5 * Math.sin(clock * (RM ? 0 : 6.5)); g.strokeStyle = C.noir; g.lineWidth = 9; g.strokeRect(z[0], z[1], z[2], z[3]); g.strokeStyle = 'rgba(255,' + Math.round(255 - 40 * k) + ',' + Math.round(255 - 180 * k) + ',' + (.5 + .5 * k) + ')'; g.lineWidth = 5; g.strokeRect(z[0], z[1], z[2], z[3]); }
      const m = mid(cell), dir = poss === 0 ? -1 : 1, sx = m.u > .55 ? -1 : 1, cy = v => clamp(v, .06, .94);
      const home = [[m.u - .085 * sx, cy(m.v - dir * .02)], [.5 + sx * .27, cy(m.v + dir * .13)], [.5 - sx * .12, cy(m.v - dir * .17)]], away = [[m.u + .09 * sx, cy(m.v + dir * .085)], [.5 - sx * .3, cy(m.v + dir * .20)], [.5 + sx * .1, cy(m.v + dir * .24)]];
      if (!pos.length) for (let i = 0; i < 6; i++) pos.push([.5, .5]);
      const T = poss === 0 ? home.concat(away) : away.concat(home), nums = [10, 8, 17, 9, 8, 6]; if (snap) { kf = 1; snap = false; } T.forEach((t, i) => { pos[i][0] += (t[0] - pos[i][0]) * kf; pos[i][1] += (t[1] - pos[i][1]) * kf; });
      targets.forEach(c => { const q = box(c, 5), s = .5 + .5 * Math.sin(clock * 6); g.fillStyle = 'rgba(255,255,255,' + (.18 + .3 * s) + ')'; g.fillRect(q[0], q[1], q[2], q[3]); g.strokeStyle = C.noir; g.lineWidth = 8; g.strokeRect(q[0], q[1], q[2], q[3]); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(q[0], q[1], q[2], q[3]); });
      const kv = 11 / R.h; token(.5, 1 + kv, 2, 1); token(.5, -kv, 2, 1); pos.forEach((p, i) => token(p[0], p[1], i < 3 ? 0 : 1, nums[i]));
      const bx = X(ball.u), by = Y(ball.v), br = clamp(R.w * .034, 10, 19); if (!targets.some(c => c.row === cell.row && c.lane === cell.lane)) { g.strokeStyle = poss ? C.bleu : '#fff'; g.lineWidth = 4; g.beginPath(); g.ellipse(bx, by + br * .3, br * 1.7, br * 1.25, 0, 0, TAU); g.stroke(); }
      g.fillStyle = 'rgba(0,30,0,.35)'; g.beginPath(); g.ellipse(bx, by + br * .7, br * .9, br * .4, 0, 0, TAU); g.fill(); drawBall(bx, by - ball.h * rh, br * ball.s * (1 + ball.h * .25), ball.a);
      const midY = R.y + R.h * .5;
      if (from.dice) { const d = from.dice, s = clamp(Math.min(W, R.h) * .17, 44, 92), n = d.v.length, gap = s * 1.35; g.fillStyle = 'rgba(10,10,12,.72)'; g.beginPath(); g.moveTo(0, midY - s * .95); g.lineTo(W, midY - s * 1.15); g.lineTo(W, midY + s * .95); g.lineTo(0, midY + s * 1.15); g.fill(); d.v.forEach((v, i) => { const last = i === n - 1, x = W / 2 + (i - (n - 1) / 2) * gap + (last ? s * .35 : -s * .15), k = last ? d.g : d.t; if (last && !k) return; const sh = k < 1 ? 1 + Math.floor(Math.abs(Math.sin(k * 40 + i * 3)) * 5.99) : v; die(x, midY - Math.abs(Math.cos(k * 9)) * (1 - k) * s, s, sh, last ? !d.p : !!d.p, (1 - k) * 9 * (i & 1 ? -1 : 1) + (i - 1) * .06); }); }
      if (from.ban) { const n = from.ban, k = outC(Math.min(1, n.t * 5)), s = clamp(W * .2, 54, 130), y = midY; g.save(); g.translate(0, y); g.transform(1, -.1, 0, 1, 0, W * .05); g.fillStyle = C.noir; g.fillRect(0, -s * .72, W * k, s * 1.44); g.fillStyle = n.c || C.rouge; g.fillRect(0, -s * .6, W * k, s * 1.2); g.globalAlpha = k; let q = s; g.font = F(q); q *= Math.min(1, W * .88 / g.measureText(n.txt).width); g.font = F(q); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = n.ink || '#fff'; g.fillText(n.txt, W / 2 - (1 - k) * 80, q * .06); g.restore(); }
      if (from.flash > 0 && !RM) { g.fillStyle = 'rgba(255,255,255,' + from.flash * .7 + ')'; g.fillRect(0, 0, W, H); }
    }
    const pos = []; let gele = false, snap = true, kf = .1, tweens = [], raf = 0, last = 0, lastReal = 0, busy = null, queue = [], gen = 0;
    function T(d, fn, e) { if (asleep()) { fn && fn(1); return Promise.resolve(); } const my = gen; if (RM) d *= .6; return new Promise(r => { tweens.push({ t: 0, d: Math.max(.001, d), fn: fn, e: e, r: r, g: my }); }); }
    const asleep = () => mode === 'off' || document.hidden || flushing; let flushing = false;
    function step(dt) { clock += dt; kf = 1 - Math.exp(-dt * 7); const L = tweens; tweens = []; L.forEach(w => { if (w.g !== gen) return w.r(); w.t += dt; const k = Math.min(1, w.t / w.d); if (w.fn) w.fn(w.e ? w.e(k) : k); if (k >= 1) w.r(); else tweens.push(w); }); if (from.ban) from.ban.t += dt; from.flash = Math.max(0, from.flash - dt * 6); vk += (view - vk) * (1 - Math.exp(-dt * 14)); }
    function loop(n) { raf = 0; if (mode === 'off' || gele || document.hidden) return; raf = requestAnimationFrame(loop); const dt = Math.min(.1, (n - last) / 1000) * speed; last = n; lastReal = performance.now(); step(dt); draw(); }
    function start() { if (!raf && mode !== 'off' && !gele && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
    const dog = setInterval(() => { const n = performance.now(); if (busy && !gele && n - lastReal > 450) { step(Math.min(1.2, (n - Math.max(last, lastReal)) / 1000) * speed); last = n; } }, 300);
    const flush = () => { flushing = true; const L = tweens; tweens = []; L.forEach(w => { if (w.fn) w.fn(1); w.r(); }); };
    const onVis = () => { if (document.hidden) { if (busy && !gele) flush(); } else start(); }; document.addEventListener('visibilitychange', onVis);
    const ro = window.ResizeObserver ? new ResizeObserver(() => { if (mode !== 'off') draw(); }) : null; if (ro) ro.observe(el);

    const place = () => { const m = mid(cell); ball.u = m.u; ball.v = m.v; ball.h = 0; ball.s = 1; };
    const cue = n => { try { window.dispatchEvent(new CustomEvent('shukik:cue', { detail: n })); } catch (e) { } };
    async function fly(to, h, d) { const a = { u: ball.u, v: ball.v }, b = mid(to); cell = { row: to.row, lane: to.lane }; await T(d, k => { const e = smooth(k); ball.u = lerp(a.u, b.u, e); ball.v = lerp(a.v, b.v, e); ball.h = Math.sin(k * Math.PI) * h; ball.a += .25; }); ball.h = 0; }
    async function ban(txt, d, c, ink) { from.ban = { txt: txt, t: 0, c: c, ink: ink }; await T(d); from.ban = null; }
    const goalV = p => p === 0 ? -.02 : 1.02;
    async function strike(p, to) { from.dice = null; cue('frappe'); from.flash = 1; const u = ball.u, v = ball.v; await T(.28, k => { ball.u = lerp(u, .5 + to, k); ball.v = lerp(v, goalV(p), k); ball.h = Math.sin(k * Math.PI) * .5; ball.a += .5; }); }
    let shot = false;
    // l'arbitre dessiné, le même qu'en 3D ; sans image, le bandeau suffit
    const arbitre = S.Arbitre ? S.Arbitre.creer(el) : null;
    async function arbitrer(nom, repere, txt, d, c, ink) {
      if (!arbitre || !arbitre.pret(nom)) { cue(repere); return ban(txt, d, c, ink); }
      const A = S.Arbitre.SCENES[nom]; let fait = false;
      await T(A.duree, k => { const t = k * A.duree; arbitre.montrer(nom, RM ? A.tSignal + .2 : t, ins); if (!fait && t >= A.tSignal) { fait = true; cue(repere); from.flash = .8; } });
      arbitre.cacher();
    }
    const E = {
      halfStart: async e => { from.dice = null; poss = e.player; cell = { row: 0, lane: 0 }; place(); await T(.6); },
      kickoff: async e => { poss = e.player; cell = { row: 0, lane: 0 }; place(); await T(.4); },
      turn: async e => { poss = e.attacking ? e.player : 1 - e.player; },
      move: async e => { poss = e.player; cell = e.from; place(); cue(e.cross ? 'transversale' : 'passe'); await fly(e.to, e.how === 'steal' ? .15 : e.cross ? 1.1 : .6, .6); },
      enterZone: async e => { from.zone = e.player; await T(.45); from.zone = -1; },
      steal: async e => { if (e.how !== 'steal') { await arbitrer(e.how === 'foul' ? 'faute' : 'horsjeu', 'sifflet', e.how === 'offside' ? 'HORS-JEU !' : 'FAUTE !', .85, e.how === 'offside' ? '#ffdc55' : '#372d35', e.how === 'offside' ? C.encre : '#fff'); poss = e.player; return; } cue('interception'); from.flash = 1; await ban(e.how === 'steal' ? 'INTERCEPTION !' : e.how === 'offside' ? 'HORS-JEU !' : 'FAUTE !', .85, e.how === 'steal' ? '#8a55ff' : e.how === 'offside' ? '#ffdc55' : '#372d35', e.how === 'offside' ? C.encre : '#fff'); poss = e.player; },
      shot: async e => { cue('frappe'); from.flash = 1; shot = true; const v0 = ball.v, v1 = lerp(v0, goalV(e.player), .55); from.ban = { txt: 'TIR !', t: 0, c: '#cc0000' }; await T(.75, k => { ball.v = lerp(v0, v1, outC(k)); ball.s = 1 + .8 * outC(k); ball.a += .3; }); from.ban = null; await T(.25); },
      saveChance: async () => { cue('suspense'); await T(.2); },
      goal: async e => { await strike(e.player, (Math.random() < .5 ? -1 : 1) * (e.player ? -.09 : .09)); cue('but'); from.flash = 1; await T(1.7); /* la case « But ! » est dessinée par S.FX.but */ shot = false; cell = { row: 0, lane: 0 }; poss = 1 - e.player; place(); },
      saved: async e => { await strike(1 - e.player, e.how === 'deflect' ? .2 : 0); cue('arret'); from.flash = 1; await ban(e.how === 'deflect' ? 'DÉTOURNÉ !' : 'ARRÊT !', 1, e.how === 'deflect' ? '#ff7a1e' : '#0048ad'); shot = false; if (e.ball) { cell = { row: e.ball.row, lane: e.ball.lane }; poss = e.player; } else cell = { row: G.goalRow(1 - e.player), lane: 0 }; place(); },
      cornerWon: async e => { if (e.how !== 'card') { await strike(e.player, .2); cue('arret'); } from.dice = null; poss = e.player; cell = { row: G.goalRow(e.player), lane: 0 }; place(); await ban('CORNER !', .8, '#ff7a1e'); },
      cornerPlaced: async e => { poss = e.player; await fly(e.ball, .6, .45); },
      diceReady: async e => { from.dice = null; poss = e.attacker; if (e.kind === 'shootout') { cell = { row: G.goalRow(e.attacker), lane: 0 }; place(); } await ban(e.kind === 'freekick' ? 'COUP FRANC !' : e.kind === 'penalty' ? 'PENALTY !' : 'TIR AU BUT !', .85, '#372d35'); },
      diceAttack: async e => { S.gesteDes = null; cue('des'); const d = from.dice = { v: e.attack.concat([0]), p: e.attacker, t: 0, g: 0 }; await T(1, k => { d.t = k; }); cue('de-tireur'); await T(.25); },
      diceDefense: async e => { S.gesteDes = null; cue('des'); const d = from.dice = from.dice || { v: e.attack.concat([0]), p: e.attacker, t: 1, g: 0 }; d.v[d.v.length - 1] = e.defense; await T(1, k => { d.g = k; }); cue('de-gardien'); await T(.36); },
      yellow: async () => { await arbitrer('jaune', 'carton', 'CARTON JAUNE', .95, '#ffd900', C.encre); }, red: async () => { await arbitrer('rouge', 'carton', 'CARTON ROUGE', 1.05, C.rouge); },
      halfEnd: async e => { await arbitrer('fin', 'sifflet', e.half === 1 ? 'MI-TEMPS' : 'COUP DE SIFFLET', 1.1, C.noir); },
      shootoutStart: async () => { await ban('TIRS AU BUT', 1, C.noir); },
      shootoutShot: async e => { await strike(e.player, e.result === 'goal' ? .09 : 0); cue(e.result === 'goal' ? 'but' : 'arret'); if (e.result === 'goal') await T(1.1); else await ban('RATÉ !', 1.1, '#0048ad', '#fff'); from.dice = null; place(); },
      over: async e => { cue('victoire'); from.dice = null; from.flash = 1; await ban(e.winner ? 'VICTOIRE DES BLEUS' : 'VICTOIRE DES BLANCS', 2.2, e.winner ? C.bleu : '#fff', e.winner ? '#fff' : C.encre); }
    };
    function pump() {
      if (busy || !queue.length) return; const it = queue.shift(); flushing = false; let done = false; const me = busy = {};
      const fin = () => { if (done) return; done = true; tm.fin(); if (busy === me) busy = null; flushing = false; it.res(); pump(); };
      me.fin = fin; const tm = S.FX.minuterie(() => { flush(); S.FX.minuterie(fin, 60); }, 4200 / speed + 600); Promise.resolve().then(() => E[it.ev.type](it.ev)).catch(e => console.warn('Scène 2D', e)).then(fin);
    }
    let down = null;
    const pick = (x, y) => { const b = el.getBoundingClientRect(); x -= b.left; y -= b.top; let best = null, bd = 24; targets.forEach(c => { const q = box(c), d = Math.hypot(Math.max(q[0] - x, 0, x - q[0] - q[2]), Math.max(q[1] - y, 0, y - q[1] - q[3])); if (d < bd) { bd = d; best = c; } }); return best; };
    const L = { pointerdown: e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, pointerup: e => { const d = down; down = null; if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 900) return; const c = pick(e.clientX, e.clientY); if (c && cb) cb({ row: c.row, lane: c.lane }); }, pointercancel: () => { down = null; }, pointermove: e => { if (e.pointerType === 'mouse') cv.style.cursor = targets.length && pick(e.clientX, e.clientY) ? 'pointer' : ''; } };
    Object.keys(L).forEach(k => el.addEventListener(k, L[k])); place();
    const abort = () => { gen++; const q = queue; queue = []; const t = tweens; tweens = []; if (busy) busy.fin(); t.forEach(w => { w.r = null; }); q.forEach(i => i.res()); from.ban = from.dice = null; from.zone = -1; from.flash = 0; shot = false; if (arbitre) arbitre.cacher(); };
    return {
      kind: '2d', el: el,
      setMode(m) { if (m === 'off' && busy) flush(); if (m !== 'match' && arbitre) arbitre.cacher(); mode = m; if (m === 'off') { if (raf) cancelAnimationFrame(raf); raf = 0; } else { draw(); start(); } },
      reset(b) { abort(); targets = []; cb = null; cell = b ? { row: b.row, lane: b.lane } : { row: 0, lane: 0 }; place(); snap = true; if (mode !== 'off') draw(); },
      setView(p) { view = p ? 1 : 0; if (RM || asleep()) vk = view; return new Promise(r => setTimeout(r, 200)); },
      setInsets(i) { ins = { top: Math.max(0, i && i.top || 0), bottom: Math.max(0, i && i.bottom || 0) }; },
      setTargets(c, f) { targets = (c || []).map(x => ({ row: x.row, lane: x.lane })); cb = f; from.dice = null; }, clearTargets() { targets = []; cb = null; cv.style.cursor = ''; },
      setPossession(p) { poss = p ? 1 : 0; }, tension(p) { from.tendu = p == null ? -1 : p; }, play(ev) { return new Promise(r => { if (!ev || !E[ev.type]) return r(); queue.push({ ev: ev, res: r }); pump(); }); },
      setSpeed(k) { speed = clamp(+k || 1, .25, 6); },
      geler(b) { if (gele === !!b) return; gele = !!b; if (gele) { if (raf) cancelAnimationFrame(raf); raf = 0; } else { last = lastReal = performance.now(); start(); } },
      destroy() { abort(); mode = 'off'; if (raf) cancelAnimationFrame(raf); clearInterval(dog); if (ro) ro.disconnect(); document.removeEventListener('visibilitychange', onVis); Object.keys(L).forEach(k => el.removeEventListener(k, L[k])); cv.remove(); if (arbitre) arbitre.retirer(); },
      _dbg: { step(dt) { step(dt); draw(); }, stepOnly: step, manual(on) { if (on && raf) { cancelAnimationFrame(raf); raf = 0; } else start(); }, canvas: cv, over: cv, info: () => ({}), dice: () => from.dice ? from.dice.v : [], view: () => '2d', busy: () => !!busy, cell: c => { const q = box(c), b = el.getBoundingClientRect(); return [q[0] + q[2] / 2 + b.left, q[1] + q[3] / 2 + b.top]; } }
    };
  }
  S.Scene2D = { create: create };
})(window.SHUKIK);
