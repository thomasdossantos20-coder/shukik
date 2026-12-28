/* =====================================================================
   SHUKIK : effets du match (S.FX)
   Horloge commune (attentes et animations) : on peut l'accélérer, la figer
   ou la passer en « turbo » (tests). Aucune promesse ne dépend du moteur
   d'animation du navigateur : tout est minuté, rien ne peut se bloquer.
   Seuls transform et opacity sont animés.
   ===================================================================== */
(function (S) {
  'use strict';

  const doux = 'cubic-bezier(.16,1,.3,1)', punch = 'cubic-bezier(.2,1.6,.4,1)', file = 'cubic-bezier(.5,0,.9,.4)';
  const reduit = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const now = () => performance.now();

  /* ---------- horloge ---------- */
  const attentes = new Set(), anims = new Set();
  let base = 1, elan = 1, gele = false, turbo = false;
  const canal = new MessageChannel(), pile = [];
  canal.port1.onmessage = function () { const f = pile.shift(); if (f) f(); };
  const vite = () => new Promise(r => { pile.push(r); canal.port2.postMessage(0); });
  const taux = () => (gele ? 0 : base * elan);

  function armer(w) {
    w.t = now(); w.k = taux();
    if (w.k > 0) w.id = setTimeout(() => { attentes.delete(w); w.r(); }, Math.max(0, w.reste / w.k));
  }
  function wait(ms) {
    if (turbo) return vite();
    return new Promise(r => { const w = { reste: ms, r: r }; attentes.add(w); armer(w); });
  }
  function regler(f) {
    f();
    attentes.forEach(w => { clearTimeout(w.id); w.reste -= (now() - w.t) * w.k; armer(w); });
    const k = taux();
    anims.forEach(a => { try { if (k) { a.playbackRate = k; if (a.playState === 'paused') a.play(); } else a.pause(); } catch (e) { /* animation déjà finie */ } });
  }

  /* ---------- animation minutée ---------- */
  function anim(el, images, o) {
    o = Object.assign({ duration: 300, easing: doux, delay: 0, fill: 'both' }, o);
    if (turbo || !el || !el.animate) return vite();
    if (reduit.matches && !o.garder) { o.duration = 1; o.delay = 0; }
    let a;
    try { a = el.animate(images, { duration: o.duration, easing: o.easing, delay: o.delay, fill: o.fill }); } catch (e) { return wait(0); }
    a.playbackRate = taux() || 1; if (gele) a.pause();
    anims.add(a);
    return wait(o.duration + o.delay).then(() => { anims.delete(a); });
  }

  /* ---------- couche ---------- */
  let couche = null;
  function monter(parent) {
    couche = document.createElement('div');
    couche.className = 'fx-couche'; couche.setAttribute('aria-hidden', 'true');
    parent.appendChild(couche);
  }
  function vider() { if (couche) couche.textContent = ''; anims.clear(); }
  function mettre(cls) {
    const d = document.createElement('div'); d.className = cls;
    if (couche) couche.appendChild(d);
    return d;
  }

  /* ---------- cartes volantes ---------- */
  function carte(type, largeur) {
    const h = largeur * 690 / 480, d = mettre('fx-carte');
    d.style.width = largeur + 'px'; d.style.height = h + 'px';
    const f = document.createElement('div'); f.className = 'fx-tour';
    const dos = document.createElement('img'); dos.src = S.cardImg('back'); dos.alt = ''; dos.className = 'fx-dos';
    f.appendChild(dos);
    if (type) { const v = document.createElement('img'); v.src = S.cardImg(type); v.alt = ''; v.className = 'fx-face'; f.appendChild(v); }
    d.appendChild(f);
    return { el: d, tour: f, w: largeur, h: h };
  }
  const pose = (c, r, rot, k) => 'translate(' + (r.left + r.width / 2 - c.w / 2) + 'px,' + (r.top + r.height / 2 - c.h / 2) + 'px) rotate(' + (rot || 0) + 'deg) scale(' + (r.width / c.w * (k || 1)) + ')';

  // o : { type, de, vers, duree, face:'face'|'dos'|'retourne', tour, impact }
  function voler(o) {
    if (turbo || !couche || !o.de || !o.vers) return vite();
    const c = carte(o.face === 'dos' ? null : o.type, Math.max(o.de.width, o.vers.width, 40)), d = o.duree || 320;
    c.tour.style.transform = o.face === 'face' ? 'rotateY(0deg)' : 'rotateY(180deg)';
    if (o.face === 'retourne') anim(c.tour, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: d, easing: 'ease-in-out' });
    const mi = { left: (o.de.left + o.vers.left) / 2, top: Math.min(o.de.top, o.vers.top) * .55 + Math.max(o.de.top, o.vers.top) * .45 - 24, width: (o.de.width + o.vers.width) / 2, height: (o.de.height + o.vers.height) / 2 };
    return anim(c.el, [
      { transform: pose(c, o.de, o.rot || 0) },
      { transform: pose(c, mi, (o.tour || 0) * .7), offset: .5 },
      { transform: pose(c, o.vers, o.tour || 0) }
    ], { duration: d, easing: 'cubic-bezier(.45,.05,.4,1)' }).then(() => {
      if (o.impact) impact(o.vers);
      c.el.remove();
    });
  }

  // la carte jouée par l'adversaire : dos noir, retournement, face en grand, puis défausse
  function montrer(o) {
    if (turbo || !couche) { if (o.pose) o.pose(); return vite(); }
    const c = carte(o.type, o.centre.width), leg = document.createElement('p');
    leg.className = 'fx-legende'; leg.textContent = o.texte || '';
    leg.style.left = (o.centre.left + o.centre.width / 2) + 'px';
    leg.style.top = (o.centre.top + o.centre.height - 14) + 'px';
    couche.appendChild(leg);
    c.tour.style.transform = 'rotateY(180deg)';
    anim(c.el, [{ transform: pose(c, o.de, 12) }, { transform: pose(c, o.centre, -3) }], { duration: 380 });
    anim(c.tour, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 330, delay: 170, easing: 'ease-out' });
    anim(leg, [{ opacity: 0, transform: 'translate(-50%,8px) rotate(-3deg) scale(1.3)' }, { opacity: 1, transform: 'translate(-50%,0) rotate(-3deg) scale(1)' }], { duration: 180, delay: 430 });
    return wait(500 + (o.tenir || 560)).then(() => {
      leg.remove();
      // le départ vers la défausse n'est pas attendu : la suite s'enchaîne
      anim(c.el, [{ transform: pose(c, o.centre, -3) }, { transform: pose(c, o.vers, 6) }], { duration: 260, easing: file }).then(() => { impact(o.vers); if (o.pose) o.pose(); c.el.remove(); });
    });
  }

  function impact(r) {
    if (turbo || !couche) return;
    const d = mettre('fx-impact');
    d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height / 2) + 'px';
    anim(d, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }], { duration: 260 }).then(() => d.remove());
  }

  /* ---------- bandeau manga oblique ---------- */
  // o : { ton, sous, duree, y (centre en px), icone:'jaune'|'rouge', rayons }
  function bandeau(texte, o) {
    o = o || {};
    if (turbo || !couche) return vite();
    const W = innerWidth, H = innerHeight, d = o.duree || 950;
    const long = Math.max(texte.length, 5) + (o.icone ? 2.2 : 0);
    const fs = Math.min(W * .94 / (long * .47), o.max || H * .2, 170);
    const b = mettre('fx-bande t-' + (o.ton || 'rouge'));
    b.style.top = (o.y != null ? o.y : H * .4) + 'px'; b.style.setProperty('--fs', fs + 'px');
    const fond = document.createElement('div'); fond.className = 'fx-fond';
    const traits = document.createElement('div'); traits.className = 'fx-traits'; fond.appendChild(traits);
    const t = document.createElement('div'); t.className = 'fx-texte';
    if (o.icone) { const i = document.createElement('i'); i.className = 'fx-carton ' + o.icone; t.appendChild(i); }
    const m = document.createElement('b'); m.textContent = texte; t.appendChild(m);
    b.appendChild(fond); b.appendChild(t);
    if (o.sous) { const s = document.createElement('span'); s.className = 'fx-sous'; s.textContent = o.sous; b.appendChild(s); anim(s, [{ transform: 'translateX(40vw)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 120 }); }
    if (o.rayons) rayons(o.y);
    anim(fond, [{ transform: 'translateX(-105%)' }, { transform: 'translateX(0)' }], { duration: 200 });
    anim(traits, [{ transform: 'translateX(-12%)' }, { transform: 'translateX(6%)' }], { duration: d + 240, easing: 'linear' });
    anim(t, [{ transform: 'translateX(60vw) scale(1.5)', opacity: 0 }, { transform: 'translateX(1vw) scale(1)', opacity: 1, offset: .22 }, { transform: 'translateX(-1.5vw) scale(1)', opacity: 1 }], { duration: d, easing: 'cubic-bezier(.1,.9,.3,1)' });
    return wait(d).then(() => {
      // la sortie se joue pendant que la partie continue
      anim(b, [{ transform: 'translateY(-50%) rotate(-7deg)' }, { transform: 'translateY(-50%) rotate(-7deg) translateX(118%)' }], { duration: 230, easing: file }).then(() => b.remove());
    });
  }

  // traits de concentration (un seul éclat)
  function rayons(y) {
    if (turbo || reduit.matches) return;
    const r = mettre('fx-rayons'); if (y != null) r.style.setProperty('--y', y + 'px');
    anim(r, [{ opacity: 0, transform: 'scale(1.35)' }, { opacity: .85, transform: 'scale(1.1)', offset: .2 }, { opacity: 0, transform: 'scale(1)' }], { duration: 620, easing: 'ease-out' }).then(() => r.remove());
  }

  /* ---------- secousse, vibration, claquement ---------- */
  function secouer(force) {
    const el = document.getElementById('stage');
    if (turbo || reduit.matches || !el) return;
    const f = force || 5;
    anim(el, [
      { transform: 'none' }, { transform: 'translate(' + f + 'px,' + -f * .6 + 'px) scale(1.02)' }, { transform: 'translate(' + -f * .8 + 'px,' + f * .5 + 'px) scale(1.02)' },
      { transform: 'translate(' + f * .4 + 'px,' + f * .3 + 'px) scale(1.01)' }, { transform: 'none' }
    ], { duration: 260, easing: 'linear', fill: 'none' });
  }
  function vibrer(p) {
    if (turbo || !navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try { navigator.vibrate(p); } catch (e) { /* refusé par l'appareil */ }
  }
  function claquer(el, k) {
    return anim(el, [{ transform: 'scale(' + (k || 2.4) + ') rotate(-8deg)' }, { transform: 'scale(.9)', offset: .6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out', fill: 'none' });
  }

  S.FX = {
    monter: monter, vider: vider, wait: wait, anim: anim, voler: voler, montrer: montrer, impact: impact,
    bandeau: bandeau, rayons: rayons, secouer: secouer, vibrer: vibrer, claquer: claquer, punch: punch,
    vitesse: k => regler(() => { base = k; }),
    elan: k => { if (elan !== k) regler(() => { elan = k; }); },
    geler: b => { if (gele !== b) regler(() => { gele = b; }); },
    get turbo() { return turbo; },
    set turbo(b) { turbo = !!b; if (turbo) { attentes.forEach(w => { clearTimeout(w.id); w.r(); }); attentes.clear(); } }
  };
})(window.SHUKIK);
