/* =====================================================================
   SHUKIK : le match (interface et enchaînement).
   S.Match.start(options) ; S.Match.quit() ; S.Match.game
   Le moteur est en avance sur l'écran : act() rend tous les événements d'un
   coup, on les joue un par un. L'affichage a donc son propre modèle (m),
   mis à jour par les événements, et ne lit jamais g.state pendant ce temps.
   ===================================================================== */
(function (S) {
  'use strict';
  const FX = S.FX, G = S.geo, STOP = { stop: true };
  const RANG = { move: 0, inter: 1, horsjeu: 2, faute: 3, tir: 4, arret: 5, corner: 6 };
  const TON = { steal: 'inter', offside: 'horsjeu', foul: 'faute' };
  let cur = null, turbo = false, clavier = false;

  /* ---------- petits outils ---------- */
  const typo = t => String(t).replace(/ ([:!?;])/g, '\u00a0$1').replace(/'/g, '\u2019'); // espaces insécables et vraies apostrophes
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = typo(txt); return e; };
  const son = n => { try { S.Audio && S.Audio.play(n); } catch (e) { /* son facultatif */ } };
  const parle = (n, apres) => { if (!turbo && S.Audio && S.Audio.dire) S.Audio.dire(n, apres); }; // commentateur
  const lire = (k, d) => { try { return localStorage.getItem('shukik.' + k) || d; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem('shukik.' + k, v); } catch (e) { /* stockage refusé */ } };
  const def = c => S.CARDS[c.type];
  const s = n => (n > 1 ? 's' : '');

  // appels à la scène : facultatifs, jamais bloquants
  function scene(nom) {
    const a = [].slice.call(arguments, 1);
    try { return S.Scene && S.Scene[nom] ? S.Scene[nom].apply(S.Scene, a) : undefined; } catch (e) { console.warn('Scène, ' + nom, e); }
  }
  function garde(p, ms) {
    if (!p || !p.then || turbo) return Promise.resolve();
    return new Promise(r => { const t = setTimeout(r, ms); const f = () => { clearTimeout(t); r(); }; p.then(f, f); });
  }
  const DELAI = { move: 3500, shot: 5000, goal: 8500, saved: 5500, dice: 6000, cornerWon: 6000, shootoutShot: 7500, over: 5500 };
  const jouerScene = ev => turbo ? Promise.resolve() : garde(scene('play', ev), DELAI[ev.type] || 2500);

  /* La scène envoie « shukik:cue » à l'instant exact (frappe, filet, sifflet...) : les sons
     et les bandeaux s'y calent. Sans repère (secours), son joué par l'événement. */
  const SONS = ['frappe', 'suspense', 'but', 'arret', 'sifflet', 'sifflet_fin', 'des', 'interception', 'corner', 'carton', 'passe', 'transversale', 'poteau', 'victoire', 'zone', 'plongeon', 'siu'];
  let reperes = false, guets = [];
  addEventListener('shukik:cue', e => {
    if (!cur || turbo) return;
    reperes = true;
    if (SONS.indexOf(e.detail) >= 0 && !(cur.sourd && e.detail === 'sifflet')) son(e.detail === 'sifflet' && cur.faute ? 'sifflet_faute' : e.detail);
    guets = guets.filter(g => { if (g.n !== e.detail) return true; g.r(); return false; });
  });
  const sonEv = n => { if (!reperes) son(n); };
  // se résout au repère n, au plus tard à la fin de la séquence
  function quand(n, fini, ms) {
    if (turbo || !S.Scene) return FX.wait(ms || 0);
    return new Promise(r => { const g = { n: n, r: r }; guets.push(g); fini.then(() => { guets = guets.filter(x => x !== g); r(); }); });
  }

  /* ---------- dessins ---------- */
  const SVG = {
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 4h4v16H7zM14 4h4v16h-4z" fill="currentColor"/></svg>',
    balle: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#0a0a0c" stroke-width="2"/><path d="M12 7l4.6 3.4-1.8 5.4H9.200L7.400 10.400zM12 1.500V7M22 9.500l-5.400.900M18 20.500l-3.200-4.700M6 20.500l3.200-4.700M2 9.500l5.400.900" fill="#0a0a0c" stroke="#0a0a0c" stroke-width="1.500"/></svg>'
  };
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function de(n) {
    const d = $('span', 'm-de'); d.setAttribute('role', 'img'); d.setAttribute('aria-label', 'dé ' + n);
    for (let i = 0; i < 9; i++) d.appendChild($('i', PIPS[n].indexOf(i) >= 0 ? 'p' : ''));
    return d;
  }
  function avatar(m, p, humeur, grand) {
    const d = $('span', 'm-av t' + p); d.setAttribute('aria-hidden', 'true');
    const a = S.Avatar && m.opt.players[p].avatar;
    if (a) d.innerHTML = S.Avatar.img(a, { team: p, mood: humeur || 'normal', cadre: grand ? '' : 'visage' }); else d.textContent = (m.noms[p] || '?').charAt(0).toUpperCase();
    return d;
  }

  /* ---------- construction ---------- */
  function construire(m) {
    const hud = document.getElementById('hud'); hud.textContent = '';
    const r = m.r = $('div', 'm'); r.dataset.etat = 'anime'; r.classList.add(m.cpu ? 'cpu' : 'duo');
    const q = m.q = {};

    q.tableau = $('header', 'm-tableau');
    q.eq = [0, 1].map(p => {
      const e = $('div', 'm-eq eq' + p);
      q['av' + p] = avatar(m, p); e.appendChild(q['av' + p]);
      const t = $('div', 'm-id'); t.appendChild(q['nom' + p] = $('b', 'm-nom' + (m.noms[p].length > 6 ? ' long' : ''), m.noms[p]));
      t.appendChild(q['cartons' + p] = $('span', 'm-cartons')); e.appendChild(t);
      return e;
    });
    q.score = $('div', 'm-score');
    q.sc = [$('b', '', '0'), $('b', '', '0')]; q.score.append(q.sc[0], $('i', '', '-'), q.sc[1]);
    q.tableau.append(q.eq[0], q.score, q.eq[1]);
    q.chrono = $('div', 'm-chrono'); q.mt = $('span', '', '1re'); q.min = $('b', '', "0'"); q.chrono.append(q.mt, q.min);
    q.poss = $('div', 'm-poss'); q.poss.innerHTML = SVG.balle; q.poss.appendChild($('span', '', 'Balle'));
    q.tableau.append(q.chrono, q.poss);

    q.pause = $('button', 'm-pause'); q.pause.type = 'button'; q.pause.setAttribute('aria-label', 'Pause'); q.pause.innerHTML = SVG.pause;
    q.pause.onclick = () => pause(m);

    q.piles = $('div', 'm-piles');
    q.sabot = $('div', 'm-sabot'); q.nb = $('b', '', ''); q.sabot.append(q.nb);
    q.defausse = $('div', 'm-defausse'); q.dimg = $('img'); q.dimg.alt = ''; q.dimg.hidden = true; q.defausse.append(q.dimg);
    q.piles.append(q.sabot, q.defausse);
    q.adv = $('div', 'm-adv'); q.adv.setAttribute('aria-hidden', 'true');

    q.console = $('section', 'm-console');
    q.panneau = $('div', 'm-panneau'); q.info = $('div', 'm-info'); q.titre = $('h2', 'm-titre'); q.desc = $('p', 'm-desc');
    q.info.append(q.titre, q.desc); q.actions = $('div', 'm-actions'); q.jeter = $('div', 'm-second'); q.panneau.append(q.info, q.jeter, q.actions);
    q.main = $('div', 'm-main'); q.main.setAttribute('role', 'group'); q.main.setAttribute('aria-label', 'Ta main');
    q.tab = $('div', 'm-tab'); q.tab.hidden = true;
    q.console.append(q.panneau, q.main, q.tab);

    q.aide = $('p', 'm-aide'); q.aide.hidden = true;
    q.calc = $('div', 'm-calc'); q.calc.hidden = true;
    q.live = $('div', 'm-live'); q.live.setAttribute('aria-live', 'polite');

    r.append(q.piles, q.adv, q.tableau, q.pause, q.console, q.aide, q.calc, q.live);
    hud.appendChild(r); FX.monter(r);
  }

  /* ---------- mesures : tout le placement des cartes vient d'ici ---------- */
  function mesurer(m) {
    if (!m || m.fini) return;
    const W = innerWidth, H = innerHeight, large = W > H * 1.05, r = m.r;
    r.classList.toggle('large', large); r.classList.toggle('bas', H < 480);
    const cw = Math.round(large ? Math.max(60, Math.min(H * .185, W * .1, 126)) : Math.max(70, Math.min(W * .25, H * .136, 134)));
    const z = large ? (H < 480 ? 1.25 : 1.4) : 1.3;
    m.dim = { W: W, H: H, large: large, cw: cw, ch: cw * 690 / 480, sw: cw * z, sh: cw * z * 690 / 480 };
    r.style.setProperty('--cw', cw + 'px'); r.style.setProperty('--ch', m.dim.ch + 'px'); r.style.setProperty('--sw', m.dim.sw + 'px');
    const t = m.q.tableau.getBoundingClientRect(), c = m.q.console.getBoundingClientRect();
    m.haut = Math.round(t.bottom + (large ? 4 : 10)); m.bas = Math.round(H - c.top);
    r.style.setProperty('--bas', m.bas + 'px'); scene('setInsets', { top: m.haut, bottom: m.bas });
    placer(m);
  }
  const milieu = m => (m.haut + innerHeight - m.bas) / 2;
  const tiers = m => m.haut + (innerHeight - m.bas - m.haut) * .78; // les bandeaux restent sous l'action
  const rect = el => el.getBoundingClientRect();
  function centreCarte(m) {
    const libre = innerHeight - m.haut - m.bas, h = Math.min(libre * .8, 330), w = h * 480 / 690;
    return { left: innerWidth / 2 - w / 2, top: m.haut + (libre - h) / 2, width: w, height: h };
  }

  /* ---------- la main ---------- */
  const trier = (m, h) => h.slice().sort((a, b) => (a.id === m.neuf) - (b.id === m.neuf) || RANG[def(a).kind] - RANG[def(b).kind] || def(a).value - def(b).value || a.id - b.id);

  function rendreMain(m) {
    const h = m.vue == null || m.half === 3 ? [] : (m.mains[m.vue] = trier(m, m.mains[m.vue]));
    const ids = h.map(c => c.id);
    m.cartes.forEach((el, id) => { if (ids.indexOf(id) < 0) { el.remove(); m.cartes.delete(id); } });
    h.forEach(c => {
      if (m.cartes.has(c.id)) return;
      const b = $('button', 'm-carte'); b.type = 'button'; b.dataset.id = c.id;
      const i = $('img'); i.src = S.cardImg(c.type); i.alt = ''; i.draggable = false; b.append(i, $('i', 'voile'));
      saisir(m, b, c); m.cartes.set(c.id, b); m.q.main.appendChild(b);
    });
    placer(m); adversaire(m);
  }
  function adversaire(m) {
    const p = m.cpu ? 1 : (m.vue == null ? null : 1 - m.vue), n = p == null || m.half === 3 ? 0 : m.mains[p].length, a = m.q.adv;
    a.dataset.n = n;
    while (a.childElementCount > n) a.lastChild.remove();
    while (a.childElementCount < n) a.appendChild($('i'));
  }
  function coups(m, id) { return m.L && m.attente ? m.L.actions.filter(a => a.type === 'play' && a.card === id) : []; }
  function placer(m) {
    if (!m.dim || m.vue == null) return;
    const h = m.mains[m.vue], n = h.length, d = m.dim, zone = rect(m.q.main), pan = rect(m.q.panneau), k = d.cw / d.sw;
    const pas = n > 1 ? Math.min(d.cw * (d.large ? .8 : .9), (zone.width - d.cw - 6) / (n - 1)) : 0;
    const x0 = zone.width / 2 - pas * (n - 1) / 2, tour = m.attente && m.L && m.L.phase === 'turn' && !m.L.fini;
    const jouables = tour && m.L.actions.some(a => a.type === 'play');
    h.forEach((c, i) => {
      const el = m.cartes.get(c.id); if (!el || el === m.glisse) return;
      const j = coups(m, c.id).length > 0, u = i - (n - 1) / 2, choisie = m.sel === c.id;
      let x = x0 + pas * i, y = d.ch / 2 + 14 + u * u * 1.3, r = u * 2.2, e = k;
      if (tour && (j || !jouables)) y -= 10;
      if (choisie) { x = pan.left - zone.left + 8 + d.sw / 2; y = pan.bottom - zone.top - 6 - d.sh / 2; r = -3; e = 1; }
      el.style.transform = 'translate(' + (x - d.sw / 2) + 'px,' + (y - d.sh / 2) + 'px) rotate(' + r + 'deg) scale(' + e + ')';
      el.style.zIndex = choisie ? 30 : i + 1;
      el.classList.toggle('jouable', j); el.classList.toggle('sombre', tour ? jouables && !j && !choisie : m.actif !== m.vue);
      el.classList.toggle('choisie', choisie); el.classList.toggle('neuve', m.neuf === c.id);
      el.setAttribute('aria-pressed', choisie);
      el.setAttribute('aria-label', def(c).label + (tour ? (j ? ', jouable' : ', pas jouable maintenant') : ''));
      el.tabIndex = tour ? 0 : -1;
    });
  }

  /* toucher, et glisser vers le terrain */
  function saisir(m, el, c) {
    let x0, y0, id = null, bouge = false, t0 = '';
    const fin = () => { id = null; m.glisse = null; el.classList.remove('glisse'); };
    el.addEventListener('pointerdown', e => {
      if (!m.attente || m.L.phase !== 'turn' || m.L.fini || e.button) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; bouge = false; t0 = '';
      try { el.setPointerCapture(id); } catch (x) { /* pointeur déjà relâché */ } // un geste vif quitte la carte dès le premier mouvement
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      if (!m.attente) return fin();
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!bouge) {
        if (dy > -14 || Math.abs(dy) < Math.abs(dx) * .7) return;
        bouge = true; if (m.sel !== c.id) choisir(m, c.id);
        m.glisse = el; el.classList.add('glisse');
      }
      const z = rect(m.q.main), d = m.dim;
      t0 = 'translate(' + (e.clientX - z.left - d.sw / 2) + 'px,' + (e.clientY - z.top - d.sh * .62) + 'px) scale(.92)';
      el.style.transform = t0;
      const a = coups(m, c.id)[0], cote = e.clientX < innerWidth / 2 ? -1 : 1, dehors = e.clientY < innerHeight - m.bas - 10;
      m.q.actions.querySelectorAll('[data-cote]').forEach(b => b.classList.toggle('vise', !!a && dehors && +b.dataset.cote === cote));
    });
    const lacher = e => {
      if (e.pointerId !== id) return;
      const b = bouge, dehors = e.clientY < innerHeight - m.bas - 10; fin();
      if (!b) return;
      m.avale = true; setTimeout(() => { m.avale = false; }, 60);
      if (e.type === 'pointerup' && dehors && m.attente) {
        const a = coups(m, c.id)[0];
        if (m.strat && a && a.targets && a.targets.length > 1) { const t = scene('cible', e.clientX, e.clientY); if (t) return jouer(m, { type: 'play', card: c.id, target: t }, el); return placer(m); }
        if (a) return jouer(m, viser(m, a, e.clientX < innerWidth / 2 ? -1 : 1), el);
        if (!m.L.actions.some(x => x.type === 'play') && m.L.actions.some(x => x.type === 'discard')) return jouer(m, { type: 'discard', card: c.id }, el);
        son('erreur');
      }
      placer(m);
    };
    el.addEventListener('pointerup', lacher); el.addEventListener('pointercancel', lacher);
    el.addEventListener('click', () => { if (!m.avale) choisir(m, m.sel === c.id ? null : c.id); });
  }

  // gauche et droite sont toujours celles de l'écran du joueur
  const aile = (m, cote) => (m.camera === 1 ? -cote : cote);
  function viser(m, a, cote) {
    const r = { type: 'play', card: a.card };
    if (a.targets && a.targets.length) r.target = a.targets.find(t => t.lane === aile(m, cote)) || a.targets[0];
    return r;
  }

  function choisir(m, id) {
    if (!m.attente || m.L.phase !== 'turn' || m.L.fini) return;
    m.sel = id; m.pion = null; son('carte'); scene('clearTargets'); placer(m); panneau(m);
    const a = id != null && coups(m, id)[0];
    if (a && a.targets && a.targets.length) scene('setTargets', a.targets, t => { if (m === cur && m.attente && m.sel === id) jouer(m, { type: 'play', card: id, target: t }); });
    if (m.strat && id == null) montrerPions(m);
  }

  /* ---------- textes ---------- */
  function texteCarte(m, c, a) {
    const v = def(c).value, adv = m.noms[1 - m.L.player], d = def(c), b = m.g.state.ball, p = m.L.player;
    const versZone = a && a.targets && a.targets.length === 1 && a.targets[0].lane === 0;
    if (a) switch (a.use) {
      case 'move': return {
        b: versZone ? 'Entrer dans la zone' : 'Avancer de ' + v,
        d: (d.kind === 'inter' ? 'Plus de déplacement en main : elle fait avancer la balle. ' : '') + (versZone ? 'La balle entre dans la SHUKIK-ZONE, d\'où l\'on tire.' : 'La balle avance de ' + v + ' ligne' + s(v) + '. Choisis ton aile.')
      };
      case 'shot': return { b: 'Tirer au but', d: 'But, sauf si ' + adv + ' a une carte Arrêt ou Corner.' };
      case 'penalty': return { b: 'Tirer un penalty', d: 'Tes 2 dés contre 1. Carton jaune pour ' + adv + '.' };
      case 'freekick': return { b: 'Tirer un coup franc', d: 'Ton dé contre le sien. Carton jaune pour ' + adv + '.' };
      case 'steal': return { b: 'Intercepter', d: 'Tu prends la balle' + (versZone ? ', tu entres dans la SHUKIK-ZONE' : a.targets.length ? ', tu avances de ' + v : '') + ' et tu rejoues.' };
      case 'foul': return { b: 'Faire faute', d: 'Tu prends la balle sur place et tu rejoues.' };
      case 'offside': return { b: 'Siffler hors-jeu', d: adv + ' est dans ton camp : tu prends la balle et tu rejoues.' };
    }
    const att = m.L.attacking, zone = G.isZone(b, p);
    let d2 = d.short + '.';
    if (d.kind === 'move') d2 = att ? 'Tu es déjà devant le but : il faut tirer.' : 'Il faut avoir la balle pour avancer.';
    else if (d.kind === 'inter') d2 = zone ? 'Tu es déjà devant le but : il faut tirer.' : 'Tu as encore un déplacement. Garde-la pour défendre.';
    else if (d.kind === 'tir') d2 = att ? 'On tire seulement depuis la SHUKIK-ZONE.' : 'Il faut la balle, dans la SHUKIK-ZONE.';
    else if (d.kind === 'faute') d2 = 'En attaque : penalty dans la SHUKIK-ZONE, coup franc juste autour.';
    else if (d.kind === 'horsjeu') d2 = att ? 'Sert à reprendre la balle dans ton camp.' : 'Seulement si la balle est dans ton camp.';
    else if (d.kind === 'arret') d2 = 'Garde-la : elle arrête un tir adverse.';
    else if (d.kind === 'corner') d2 = 'Garde-la : elle détourne un tir adverse.';
    return { d: d2 };
  }
  function consigne(m) {
    const L = m.L, p = L.player, b = m.g.state.ball, a = L.actions, adv = m.noms[1 - p];
    const use = u => a.some(x => x.use === u), jouable = a.some(x => x.type === 'play'), extra = m.g.state.extraTime;
    if (!jouable && !extra) {
      if (L.attacking) return G.isZone(b, p) ? ['Pas de carte Tir', 'Jette une carte : tu piocheras au prochain tour.'] : ['Impossible d\'avancer', 'Aucune carte jouable : choisis-en une à jeter.'];
      return ['Rien pour prendre la balle', 'Aucune carte jouable : choisis-en une à jeter.'];
    }
    if (!jouable) return ['Plus de coup possible', 'Tu ne peux que passer.'];
    if (L.attacking) {
      if (use('shot')) return ['Tire au but !', 'Tu es dans la SHUKIK-ZONE avec une carte Tir.'];
      if (use('penalty')) return ['Obtiens un penalty !', 'Ta carte Faute vaut un penalty dans la SHUKIK-ZONE.'];
      if (use('freekick')) return ['Coup franc possible', use('move') ? 'Joue ta Faute, ou entre dans la SHUKIK-ZONE.' : 'Joue ta carte Faute.'];
      if (G.isCorner(b, p)) return ['Corner pour toi', 'Un déplacement ramène la balle devant le but.'];
      return ['À toi d\'attaquer', 'Choisis un déplacement pour avancer vers le but.'];
    }
    const noms = []; if (use('steal')) noms.push('Interception'); if (use('offside')) noms.push('Hors-jeu'); if (use('foul')) noms.push('Faute');
    return ['Prends la balle à ' + adv, 'Tu peux jouer ' + (noms.length > 2 ? noms.slice(0, -1).join(', ') + ' ou ' + noms[noms.length - 1] : noms.join(' ou ')) + (extra ? ', ou passer.' : ', ou jeter une carte.')];
  }

  function bouton(txt, cls, f, attrs) {
    const b = $('button', 'btn ' + (cls || ''), null); b.type = 'button'; b.appendChild($('span', '', txt));
    Object.keys(attrs || {}).forEach(k => { b.dataset[k] = attrs[k]; });
    b.onclick = () => { son('tap'); f(b); };
    return b;
  }
  /* Typographie : pas de coupure avant « : ! ? » ni au trait d'union de SHUKIK-ZONE. */
  function poser(el, txt) {
    el.textContent = '';
    typo(txt || '').split('SHUKIK-ZONE').forEach((x, i) => {
      if (i) el.appendChild($('span', 'm-nb', 'SHUKIK-ZONE'));
      el.appendChild(document.createTextNode(x));
    });
  }
  function dire(m, t, d) { poser(m.q.titre, t); poser(m.q.desc, d); }
  function viderPanneau(m) { m.q.actions.textContent = ''; m.q.jeter.textContent = ''; m.q.panneau.classList.remove('avec-carte', 'second'); }

  function panneau(m) {
    const L = m.L, q = m.q; viderPanneau(m);
    if (!L || !m.attente) return;
    if (m.strat) return panneauStratege(m);
    const peutPasser = L.actions.some(a => a.type === 'pass');
    const c = m.sel != null && m.mains[m.vue].find(x => x.id === m.sel);
    q.panneau.classList.toggle('avec-carte', !!c);
    if (!c) {
      const t = consigne(m); dire(m, t[0], (m.sansPioche ? 'Pas de pioche à ce tour. ' : '') + t[1]);
      if (peutPasser) {
        const b = bouton('Passer', 'blanc', () => jouer(m, { type: 'pass' }), { a: 'pass' });
        if (L.actions.some(x => x.type === 'play')) { b.className = 'm-jeter'; q.panneau.classList.add('second'); q.jeter.appendChild(b); } else q.actions.appendChild(b);
      }
      return;
    }
    const a = coups(m, c.id)[0], t = texteCarte(m, c, a), jeter = L.actions.some(x => x.type === 'discard');
    const rien = !L.actions.some(x => x.type === 'play');
    dire(m, def(c).label, rien && jeter && !a ? t.d.replace(/^Garde-la : elle/, 'Attention, elle') : t.d);
    if (a) {
      if (a.targets && a.targets.length > 1) {
        [-1, 1].forEach(k => q.actions.appendChild(bouton(k < 0 ? 'Aile gauche' : 'Aile droite', k < 0 ? 'g' : 'd', () => jouer(m, viser(m, a, k)), { a: 'play', cote: k })));
      } else q.actions.appendChild(bouton(t.b, '', () => jouer(m, viser(m, a, 1)), { a: 'play' }));
    }
    if (jeter) {
      const b = bouton('Jeter', 'blanc', () => jouer(m, { type: 'discard', card: c.id }), { a: 'discard' });
      if (!rien) { b.className = 'm-jeter'; q.jeter.appendChild(b); } else q.actions.appendChild(b);
    } else if (peutPasser) {
      const b = bouton('Passer', 'blanc', () => jouer(m, { type: 'pass' }), { a: 'pass' });
      if (a) { b.className = 'm-jeter'; q.jeter.appendChild(b); } else q.actions.appendChild(b);
    }
  }

  /* ---------- aides de première fois : un bandeau, jamais bloquant ---------- */
  function aide(m, cle, texte) {
    if (turbo) return;
    const k = 'aide.' + cle + (!m.cpu && m.vue === 1 ? '.b' : '');
    if (lire(k, '')) return;
    ecrire(k, '1'); poser(m.q.aide, texte); m.q.aide.hidden = false; m.aideT = performance.now();
    FX.anim(m.q.aide, [{ transform: 'translateX(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, fill: 'none' });
  }
  function fermerAide(m) { if (m && !m.q.aide.hidden && performance.now() - m.aideT > 700) m.q.aide.hidden = true; }
  function aides(m) {
    if (m.strat) return aidesStratege(m);
    const L = m.L, p = L.player, b = m.g.state.ball, adv = m.noms[1 - p];
    if (m.g.state.extraTime) aide(m, 'temps', 'Sabot vide : on ne pioche plus. Chacun joue les cartes de sa main, ou passe.');
    else if (L.attacking && G.isZone(b, p)) aide(m, 'zone', 'Tu es dans la SHUKIK-ZONE ! Carte Tir : tu tires. Carte Faute : penalty. Ni l\'une ni l\'autre ? Jette une carte.');
    else if (L.attacking && L.actions.some(a => a.use === 'freekick')) aide(m, 'cf', 'Partout autour de la SHUKIK-ZONE, coins compris, ta carte Faute vaut un coup franc : ton dé contre le sien.');
    else if (L.attacking) aide(m, 'attaque', 'Tu as la balle. Les cartes vertes la font avancer jusqu\'à la SHUKIK-ZONE, la case devant le but.');
    else aide(m, 'defense', adv + ' a la balle. Interception, Faute ou Hors-jeu te la rendent. Sinon, jette une carte.');
  }

  /* ================= mode Stratège ================= */
  const COTE = ['Gauche', 'Centre', 'Droite'];
  const estZone = t => t.lane === 0;
  // le but le plus avancé d'une liste de cases
  const plusLoin = (l, p) => l.slice().sort((a, b) => estZone(b) - estZone(a) || G.dist(a, p) - G.dist(b, p))[0];
  function montrerPions(m) { // sans carte choisie, le terrain sert à placer ses joueurs
    if (!m.strat || !m.attente || m.sel != null) return;
    const l = m.L.actions.filter(a => a.type === 'step'); if (!l.length) return scene('clearTargets');
    if (m.pion != null) {
      const a = l.find(x => x.pion === m.pion);
      if (a) return scene('setTargets', a.targets, t => { if (m === cur && m.attente && m.pion === a.pion) { m.pion = null; jouer(m, { type: 'step', pion: a.pion, target: t }); } });
      m.pion = null;
    }
    scene('setTargets', l.map(a => a.from), t => { const a = l.find(x => x.from.row === t.row && x.from.lane === t.lane); if (m !== cur || !m.attente || !a) return; son('tap'); m.pion = a.pion; panneau(m); montrerPions(m); });
  }
  function texteStratege(m, c, a) {
    const d = def(c), v = d.value, L = m.L, p = L.player, adv = m.noms[1 - p], b = m.g.state.ball;
    if (a) switch (a.use) {
      case 'move': return 'Touche une case : ' + v + ' au plus, ou une passe.' + (v >= S.STRATEGE.dribble ? ' Dribble permis.' : '');
      case 'shot': return estZone(b) ? 'Duel : tu choisis un côté, le gardien aussi.' : 'Tir de loin : le gardien couvre 2 côtés sur 3.';
      case 'penalty': return 'Duel : le gardien couvre un seul côté, sans carte.';
      case 'freekick': return 'Duel : le gardien couvre 2 côtés sur 3.';
      case 'steal': return 'Ton joueur le plus proche prend la balle, et tu rejoues.';
      case 'foul': return 'Tu rejoues, mais tu prends un carton jaune.';
      case 'offside': return 'Un attaquant est derrière ta défense : balle à toi.';
    }
    const att = L.attacking;
    if (d.kind === 'move') return !att ? 'Il faut avoir la balle.' : estZone(b) ? 'Tu es déjà devant le but : il faut tirer.' : 'Chemin bloqué, et personne à qui passer.';
    if (d.kind === 'tir') return att ? 'On tire depuis la SHUKIK-ZONE, ou juste devant.' : 'Il faut avoir la balle.';
    if (d.kind === 'inter') return att ? 'Garde-la pour défendre.' : 'Trop loin : il faut un joueur à ' + v + ' case' + s(v) + ' de la balle.';
    if (d.kind === 'faute') return att ? 'En attaque : dans la SHUKIK-ZONE ou juste autour.' : 'Trop loin : il faut un joueur à côté de la balle.';
    if (d.kind === 'horsjeu') return 'Il faut un attaquant sans ballon derrière toute ta défense.';
    return 'Garde-la : sur un tir de ' + adv + ', ton gardien couvre 2 côtés.';
  }
  function panneauStratege(m) {
    const L = m.L, q = m.q, p = L.player, c = m.sel != null && m.mains[m.vue].find(x => x.id === m.sel), pas = L.actions.some(a => a.type === 'step');
    q.panneau.classList.toggle('avec-carte', !!c);
    if (!c) {
      if (m.pion != null) { dire(m, 'Où va-t-il ?', 'Touche une des cases allumées.'); q.actions.appendChild(bouton('Annuler', 'blanc', () => { m.pion = null; panneau(m); montrerPions(m); })); return; }
      if (L.fini) { dire(m, 'Replace-toi', 'Encore ' + L.pas + ' pas. Touche un de tes joueurs.'); q.actions.appendChild(bouton('Fin du tour', '', () => jouer(m, { type: 'end' }), { a: 'end' })); return; }
      const use = u => L.actions.some(a => a.use === u), un = pas ? '1 pas gratuit : touche un joueur allumé. ' : '';
      if (L.attacking) dire(m, use('shot') || use('penalty') ? 'Tu peux tirer !' : 'À toi d\'attaquer', un + (L.actions.some(a => a.type === 'play') ? 'Puis joue une carte.' : 'Puis jette une carte pour 2 pas de plus.'));
      else dire(m, use('steal') || use('foul') || use('offside') ? 'Tu peux prendre la balle' : 'Défends', un + (L.actions.some(a => a.type === 'play') ? 'Puis joue une carte.' : 'Puis jette une carte pour 2 pas de plus.'));
      return;
    }
    const a = coups(m, c.id)[0]; dire(m, def(c).label, texteStratege(m, c, a));
    if (a) {
      const t = a.targets && plusLoin(a.targets, p), txt = { shot: 'Tirer', penalty: 'Penalty', freekick: 'Coup franc', steal: 'Intercepter', foul: 'Faire faute', offside: 'Hors-jeu' }[a.use];
      q.actions.appendChild(bouton(txt || (estZone(t) ? 'Entrer dans la zone' : 'Au plus loin'), '', () => jouer(m, t ? { type: 'play', card: c.id, target: { row: t.row, lane: t.lane } } : { type: 'play', card: c.id }), { a: 'play' }));
    }
    const j = bouton(a ? 'Jeter' : 'Jeter : 2 pas de plus', 'blanc', () => jouer(m, { type: 'discard', card: c.id }), { a: 'discard' });
    if (a) { j.className = 'm-jeter'; q.jeter.appendChild(j); } else q.actions.appendChild(j);
  }
  function aidesStratege(m) {
    const L = m.L, b = m.g.state.ball;
    if (L.fini) aide(m, 's.jeter', 'Jeter une carte n\'est jamais perdu : tu gagnes 2 pas pour replacer tes joueurs.');
    else if (L.attacking && G.isZone(b, L.player)) aide(m, 's.zone', 'Devant le but ! Une carte Tir ou Faute lance un duel : choisis un côté que le gardien ne couvre pas.');
    else if (L.attacking) aide(m, 's.attaque', 'Le porteur n\'avance qu\'avec une carte. Un adversaire bloque sa case : contourne-le, passe à un coéquipier, ou dribble avec un 3 ou un 4.');
    else aide(m, 's.defense', 'Tes joueurs bloquent leur case. Mets-toi sur le chemin de la balle, ou approche-toi pour jouer Interception ou Faute.');
  }
  // une carte à garder parmi trois
  function choixPioche(m, L) {
    dire(m, 'Garde une carte', 'Les autres repassent sous ton paquet.');
    const e = m.volet = $('div', 'm-volet m-pioche'), z = $('div', 'm-trois'); e.setAttribute('role', 'group'); e.setAttribute('aria-label', 'Garde une carte');
    L.cards.forEach(c => {
      const b = $('button', 'm-prendre'); b.type = 'button'; b.dataset.a = 'keep'; b.setAttribute('aria-label', 'Garder ' + def(c).label);
      const i = $('img'); i.src = S.cardImg(c.type); i.alt = ''; b.append(i, $('span', '', def(c).label)); b.onclick = () => { son('carte'); jouer(m, { type: 'keep', card: c.id }); }; z.appendChild(b);
    });
    e.appendChild(z); m.r.appendChild(e); son('pioche');
    FX.anim(z, [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, fill: 'none' });
    aide(m, 's.pioche', 'Vous avez le même paquet. À chaque tour, tu vois 3 cartes et tu en gardes une.');
    if (clavier) z.firstChild.focus({ preventScroll: true });
  }
  // duel : un côté pour le tireur, un ou deux pour le gardien
  function duel(m, L) {
    const vise = L.phase === 'aim', p = L.player, att = L.duel.attacker, e = m.volet = $('div', 'm-parade m-volet m-duel'), st = m.g.state;
    dire(m, '', ''); if (L.duel.kind === 'shootout') tableauTirs(m, att);
    e.appendChild($('h2', '', vise ? 'Où tires-tu ?' : 'Où plonges-tu ?')); const sous = $('p', 'm-sous'), cage = $('div', 'm-cage'), modes = $('div', 'm-modes');
    const jeu = l => { // l : actions proposées
      cage.textContent = ''; const deux = !vise && l[0].sides.length === 2;
      sous.textContent = vise ? (L.duel.kind === 'freekick' || L.duel.loin ? 'Le gardien couvrira 2 côtés sur 3.' : 'Le gardien couvrira 1 côté' + (L.duel.kind === 'shot' ? ', ou 2 s\'il a une carte Arrêt ou Corner.' : '.'))
        : (deux ? 'Choisis les 2 côtés que tu couvres.' : 'Choisis le côté que tu couvres.') + ' Vu depuis le tireur.';
      l.slice().sort((a, b) => (deux ? b.open - a.open : (vise ? a.side - b.side : a.sides[0] - b.sides[0]))).forEach(a => {
        const c = vise ? [a.side] : a.sides, b = $('button', 'm-coin' + (deux ? ' deux' : '')); b.type = 'button'; b.dataset.a = L.phase;
        const g = $('span', 'm-tiers'); [-1, 0, 1].forEach(k => g.appendChild($('i', c.indexOf(k) >= 0 ? (vise ? 'tir' : 'gant') : '')));
        b.append(g, $('b', '', c.map(k => COTE[k + 1]).join(' + '))); b.onclick = () => { son('tap'); jouer(m, a); }; cage.appendChild(b);
      });
      if (clavier) cage.firstChild.focus({ preventScroll: true });
    };
    const nus = vise ? L.actions : L.actions.filter(a => a.card == null), cartes = {};
    if (!vise) L.actions.forEach(a => { if (a.card != null) (cartes[a.card] = cartes[a.card] || []).push(a); });
    const ids = Object.keys(cartes);
    if (ids.length) {
      const choix = [['Sans carte', nus, '']].concat(ids.map(i => { const t = m.g.cardById(p, +i).type; return ['Carte ' + (t === 'arret' ? 'Arrêt' : 'Corner'), cartes[i], t === 'arret' ? '' : ' Si tu l\'arrêtes, ' + m.noms[att] + ' garde la balle au corner.']; }));
      const mettre = k => { [].forEach.call(modes.children, (b, i) => b.setAttribute('aria-pressed', i === k)); jeu(choix[k][1]); sous.textContent += choix[k][2]; };
      choix.forEach((c, k) => { const b = $('button', 'm-mode', c[0]); b.type = 'button'; b.onclick = () => { son('tap'); mettre(k); }; modes.appendChild(b); });
      e.append(sous, modes, cage); mettre(1);
    } else { e.append(sous, cage); jeu(nus); }
    const h = st.cotes[att].slice(-6);
    if (h.length) { const l = $('p', 'm-habitudes', (vise ? 'Tes derniers tirs : ' : 'Ses derniers tirs : ')); h.forEach(k => l.appendChild($('b', '', COTE[k + 1].charAt(0)))); e.appendChild(l); }
    m.r.appendChild(e); FX.vibrer([20, 40, 20]);
    FX.anim(cage, [{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: FX.punch, fill: 'none' });
  }

  /* ---------- tableau d'affichage ---------- */
  function chrono(m) {
    const q = m.q, base = m.half === 2 ? 45 : 0;
    q.chrono.classList.toggle('extra', !!m.extra);
    if (m.half === 3) { q.mt.textContent = 'Tirs'; q.min.textContent = 'au but'; q.chrono.classList.remove('extra'); return; }
    q.mt.textContent = m.half === 2 ? '2e' : '1re';
    const fait = m.total ? Math.round((m.total - m.sabot) / m.total * 45) : 0;
    q.min.textContent = m.extra ? (base + 45) + '+' + m.extra + '\'' : (base + fait) + '\'';
    q.nb.textContent = m.sabot; q.sabot.classList.toggle('vide', !m.sabot);
    q.sabot.setAttribute('aria-label', m.strat ? 'Tours restants : ' + m.sabot : 'Sabot : ' + m.sabot + ' carte' + s(m.sabot));
  }
  function possession(m, p) {
    m.poss = p; m.q.tableau.dataset.balle = p; scene('setPossession', p);
  }
  function cartons(m, p) {
    const c = m.q['cartons' + p]; c.textContent = '';
    for (let i = 0; i < m.jaune[p]; i++) c.appendChild($('i', 'jaune'));
    if (m.rouge[p]) c.appendChild($('i', 'rouge'));
    c.setAttribute('aria-label', m.rouge[p] ? 'carton rouge' : m.jaune[p] ? 'carton jaune' : '');
  }
  function humeur(m, p, h) {
    if (!S.Avatar) return;
    const n = avatar(m, p, h); m.q['av' + p].replaceWith(n); m.q['av' + p] = n;
  }
  function jeterSur(m, type) { m.q.dimg.src = S.cardImg(type); m.q.dimg.hidden = false; }
  function annoncer(m, t) { m.q.live.textContent = t; if (!m.attente) dire(m, t, ''); }
  function exciter(v) {
    try { S.Audio && S.Audio.excite && S.Audio.excite(v); } catch (e) { /* facultatif */ }
  }

  /* ---------- écrans par-dessus le match ---------- */
  // cree(el) remplit l'écran ; boutons = [{t, cls, v}] ; rend la valeur choisie
  function ecran(m, cls, cree, boutons) {
    return new Promise(r => {
      const ne = performance.now(), e = $('div', 'm-ecran ' + cls); e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true');
      const f = $('div', 'm-fiche'); e.appendChild(f); cree(f);
      const z = $('div', 'm-choix');
      boutons.forEach(b => z.appendChild(bouton(b.t, b.cls, () => {
        if (e.dataset.fait || (!turbo && performance.now() - ne < 550)) return; // un double appui ne doit jamais révéler la main de l'autre
        e.dataset.fait = '1';
        FX.anim(e, [{ opacity: 1 }, { opacity: 0 }], { duration: b.sec ? 1 : 160 }).then(() => e.remove());
        m.ecran = null; r(b.v);
      }, { choix: b.v })));
      f.appendChild(z); m.r.appendChild(e); m.ecran = e;
      if (e.querySelector('h2')) e.setAttribute('aria-label', e.querySelector('h2').textContent);
      const b1 = z.querySelector('button'); if (b1) b1.focus({ preventScroll: true });
      FX.anim(f, [{ transform: 'translateY(24px)' }, { transform: 'none' }], { duration: 260, fill: 'none' });
    });
  }
  function grandScore(m, f) {
    const d = $('div', 'm-grand');
    const c = [0, 1].map(p => { const x = $('div', 'm-gj'); x.append(avatar(m, p, m.score[p] > m.score[1 - p] ? 'joie' : 'normal'), $('b', '', m.noms[p])); return x; });
    d.append(c[0], $('strong', '', m.score[0] + ' - ' + m.score[1]), c[1]); f.appendChild(d);
  }

  // duo : la main disparaît AVANT que l'écran de passage ne s'affiche
  async function passage(m, p, pourquoi, tir) {
    if (m.cpu || m.vue === p) return;
    m.vue = null; m.sel = null; m.neuf = null; rendreMain(m); viderPanneau(m); dire(m, '', '');
    FX.elan(1);
    annoncer(m, 'Passe le téléphone à ' + m.noms[p]); if (!tir) camera(m, p); // la caméra tourne derrière l'écran
    await ecran(m, 'm-passage t' + p, f => {
      f.append(avatar(m, p, 'normal', true), $('p', 'm-sur', 'Passe le téléphone à'), $('h2', '', m.noms[p]));
      if (pourquoi) f.appendChild($('p', 'm-sous', pourquoi));
    }, [{ t: 'C\'est moi', cls: p ? 'blanc' : 'noir', v: 'ok' }]);
    vivant(m); m.vue = p; annoncer(m, 'À toi, ' + m.noms[p]);
  }
  async function camera(m, p) {
    if (m.cpu) p = 0;
    if (m.camera === p) return;
    m.camera = p; await garde(scene('setView', p), 1600);
  }

  function vivant(m) { if (m !== cur || m.fini) throw STOP; }
  async function porte(m) { while (m.pause) await m.pause; vivant(m); }

  /* ---------- un événement ---------- */
  const PLAY = { move: (c, ev) => (ev && ev.how === 'pass' ? 'Passe !' : 'Avance de ' + def(c).value), shot: () => 'Tir !', penalty: () => 'Penalty !', freekick: () => 'Coup franc !', steal: () => 'Interception !', foul: () => 'Faute !', offside: () => 'Hors-jeu !', save: () => 'Arrêt !', deflect: () => 'Corner !' };
  const DIT = { move: (d, ev) => ev && ev.how === 'pass' ? 'fait une passe' : (d.kind === 'inter' ? 'joue ' + d.label + ' et ' : '') + 'avance de ' + d.value, shot: () => 'tire au but !', penalty: () => 'obtient un penalty !', freekick: () => 'obtient un coup franc !', steal: d => 'joue ' + d.label, foul: () => 'fait faute', offside: () => 'réclame le hors-jeu', save: () => 'joue Arrêt', deflect: () => 'joue Corner' };
  const bande = (m, t, o) => FX.bandeau(t, Object.assign({ y: S.Scene ? tiers(m) : milieu(m), max: (innerHeight - m.haut - m.bas) * .27 }, o));

  const CINE = { shot: 1, goal: 1, saved: 1, saveChance: 1, diceReady: 1, dice: 1, shootoutShot: 1, over: 1, yellow: 1, red: 1, steal: 1, turn: 0, draw: 0, play: 0, move: 0, kickoff: 0, halfStart: 0, cornerPlaced: 0 };
  async function evenement(m, ev, i, evs) {
    const q = m.q, p = ev.player, nom = p != null ? m.noms[p] : '';
    if (CINE[ev.type] != null && !(m.enTir && ev.type === 'draw')) m.r.classList.toggle('cine', CINE[ev.type] === 1 && !!S.Scene); // plans de cinéma : les piles s'effacent
    switch (ev.type) {
      case 'toss':
        son('sifflet'); parle('envoi', .75); jouerScene(ev);
        await bande(m, m.cpu && p === 0 ? 'Tu engages' : nom + ' engage', { ton: p ? 'bleu' : 'blanc', sous: 'Tirage au sort', duree: 1250 });
        break;

      case 'halfStart':
        m.half = ev.half; m.dernier = ev.half === 2 ? 'Tu engages la 2e mi-temps.' : ''; m.mains = [ev.hands[0].slice(), ev.hands[1].slice()]; m.sabot = m.total = ev.sabot; m.extra = 0; m.neuf = null;
        q.dimg.hidden = true; q.tab.hidden = true; q.main.hidden = false; q.piles.hidden = false; m.vue = m.cpu ? 0 : null;
        scene('reset', { row: 0, lane: 0 }); chrono(m); possession(m, p); jouerScene(ev);
        if (ev.half === 2) { son('sifflet'); parle('envoi', .75); await bande(m, '2e mi-temps', { ton: 'noir', sous: nom + ' engage', duree: 1000 }); }
        if (m.cpu) { await camera(m, 0); await distribuer(m); } else adversaire(m);
        break;

      case 'turn': {
        m.enTir = false; if (m.tempsApres) await temps(m);
        possession(m, ev.attacking ? p : 1 - p); m.actif = p; q.tableau.dataset.actif = p;
        if (m.extra) { m.extra++; chrono(m); }
        let j = i + 1; while (evs[j] && evs[j].type !== 'turn' && evs[j].type !== 'blocked') j++;
        const bloque = evs[j] && evs[j].type === 'blocked'; // il passera tout seul : inutile de lui donner le téléphone
        if (ev.left != null) { m.sabot = ev.left; chrono(m); }
        m.sansPioche = !m.strat && !m.extra && !(evs[i + 1] && evs[i + 1].type === 'draw');
        if (!m.cpu && !bloque) {
          const change = m.vue !== p;
          await passage(m, p, m.dernier); await camera(m, p);
          if (change) await distribuer(m);
        }
        if (m.cpu && p === 1) attendre(m);
        break;
      }

      case 'draw': {
        m.sabot = ev.left; m.mains[p].push(ev.card); chrono(m); son('pioche');
        if (p !== m.vue) { // jamais la face d'une carte adverse
          FX.voler({ face: 'dos', de: rect(q.sabot), vers: rect(q.adv), duree: 240 });
          adversaire(m); await FX.wait(110); break;
        }
        m.neuf = ev.card.id; rendreMain(m);
        const el = m.cartes.get(ev.card.id);
        el.style.transition = 'none'; el.style.opacity = 0;
        const vers = rect(el); await FX.voler({ type: ev.card.type, face: 'retourne', de: rect(q.sabot), vers: vers, duree: 340 });
        el.style.opacity = ''; void el.offsetWidth; el.style.transition = '';
        if (m.cpu) annoncer(m, 'Tu pioches ' + def(ev.card).label);
        break;
      }

      case 'step':
        son('passe'); annoncer(m, nom + ' déplace un joueur'); scene('setPawns', ev.photo); await FX.wait(p === m.vue ? 200 : 420);
        break;

      case 'duel': { // le résultat se découvre avec le tir ; la phrase servira après
        const t = ['à gauche', 'au centre', 'à droite'][ev.side + 1], k = ev.sides.map(x => ['gauche', 'centre', 'droite'][x + 1]).join(' et ');
        m.duel = 'Tir ' + t + ', gardien ' + k + '.';
        break;
      }

      case 'extraTime':
        m.extra = 1; chrono(m);
        if (m.enTir) m.tempsApres = true; else await temps(m); // jamais pendant le suspense d'un tir
        break;

      case 'blocked':
        annoncer(m, nom + ' est bloqué et passe');
        await bande(m, m.cpu && p === 0 ? 'Aucun coup, tu passes' : nom + ' passe', { ton: 'noir', sous: 'Aucun coup possible', duree: 800 });
        break;

      case 'pass':
        m.dernier = nom + ' a passé son tour.'; annoncer(m, nom + ' passe');
        if (m.cpu && p === 1) await bande(m, nom + ' passe', { ton: 'noir', duree: 600 });
        break;

      case 'discard':
        m.dernier = nom + ' a jeté une carte.'; annoncer(m, nom + ' jette ' + def(ev.card).label);
        await sortir(m, p, ev.card, 260); son('pose');
        break;

      case 'play': {
        annoncer(m, nom + ' ' + DIT[ev.use](def(ev.card), ev));
        if (p !== m.vue) {
          enlever(m, p, ev.card.id); adversaire(m); son('carte');
          await FX.montrer({ type: ev.card.type, de: rect(q.adv.lastChild || q.adv), centre: centreCarte(m), vers: rect(q.defausse), texte: PLAY[ev.use](ev.card, ev), tenir: ev.use === 'move' ? 480 : 640, pose: () => { if (!m.fini) { jeterSur(m, ev.card.type); son('pose'); } } });
        } else { await sortir(m, p, ev.card, 300); son('pose'); FX.vibrer(12); }
        break;
      }

      case 'move':
        sonEv(ev.cross ? 'transversale' : 'passe'); exciter(G.isZone(ev.to, p) ? .6 : .35);
        m.dernier = nom + (ev.how === 'steal' ? ' a intercepté la balle.' : ev.how === 'pass' ? ' a fait une passe.' : ev.cross ? ' a renversé le jeu.' : ' a fait avancer la balle.');
        await jouerScene(ev);
        break;

      case 'enterZone':
        jouerScene(ev); FX.vibrer(20); m.dernier = nom + ' est dans la SHUKIK-ZONE !';
        await bande(m, 'Shukik-zone', { ton: p ? 'bleu' : 'blanc', sous: nom + ' est devant le but', duree: 760 });
        break;

      case 'steal': {
        const t = { steal: 'Interception !', offside: 'Hors-jeu !', foul: 'Faute !' }[ev.how];
        const n = ev.how === 'steal' ? 'interception' : 'sifflet'; m.faute = ev.how === 'foul';
        const sc = jouerScene(ev); sonEv(m.faute ? 'sifflet_faute' : n);
        if (n === 'sifflet') quand(n, sc, 0).then(() => { if (ev.how === 'offside') { son('drapeau'); parle('horsjeu', .5); } else parle('faute', .75); }); m.dernier = nom + ' a pris la balle.';
        await Promise.all([sc, quand(n, sc, 0).then(() => { possession(m, p); FX.vibrer(30); if (!S.Scene) FX.secouer(4); return bande(m, t, { ton: TON[ev.how], sous: nom + ' prend la balle et rejoue', duree: 900 }); })]);
        m.faute = false;
        break;
      }

      case 'shot':
        m.enTir = true;
        FX.elan(1); vitesse(m); sonEv('frappe'); dire(m, nom + ' tire !', '');
        m.dernier = nom + ' tire au but !';
        exciter(.8);
        sonEv('suspense');
        { const sc = jouerScene(ev); quand('frappe', sc, 0).then(() => FX.vibrer(40)); await sc; } if (!S.Scene) await FX.wait(700);
        break;

      case 'saveChance':
        jouerScene(ev);
        if (!m.cpu) { await passage(m, p, m.noms[1 - p] + ' tire ! Tu peux l\'empêcher.', true); rendreMain(m); }
        break;

      case 'goal': {
        FX.elan(1); vitesse(m);
        m.dernier = nom + ' a marqué !' + (m.duel ? ' ' + m.duel : '');
        const sc = jouerScene(ev); sonEv('but');
        const fete = async () => {
          await quand('but', sc, 250); exciter(1); vivant(m); parle('but', .55); // la balle est au fond : le score claque
          annoncer(m, 'But de ' + nom + ' ! ' + ev.score[0] + ' à ' + ev.score[1]);
          m.score = ev.score.slice(); q.sc[p].textContent = m.score[p]; FX.claquer(q.sc[p], 3); humeur(m, p, 'joie'); humeur(m, 1 - p, 'triste');
          FX.vibrer([60, 40, 120]); // la célébration en 3D respire, puis la case « But ! » s'abat
          await feterBut(m, p, ev.score, { attente: S.Scene && S.Scene.kind === '3d' ? 2550 : 260, tenir: 1550 });
        };
        await Promise.all([sc, fete()]);
        humeur(m, 0); humeur(m, 1);
        break;
      }

      case 'kickoff':
        possession(m, p); son('sifflet'); chrono(m); await jouerScene(ev);
        break;

      case 'saved': {
        FX.elan(1); vitesse(m);
        sonEv('arret');
        if (ev.how === 'deflect') { m.dernier = nom + ' a détourné le tir.'; await jouerScene(ev); annoncer(m, nom + ' détourne le tir'); break; }
        m.dernier = nom + ' a arrêté le tir.' + (m.duel ? ' ' + m.duel : '');
        const sc = jouerScene(ev);
        await Promise.all([sc, quand('arret', sc, 200).then(() => { annoncer(m, 'Arrêt de ' + nom); parle('arret', .3); FX.vibrer([30, 30, 60]); return bande(m, 'Arrêt !', { ton: 'arret', sous: nom + ' récupère la balle', duree: 1100 }); })]);
        possession(m, p);
        break;
      }

      case 'cornerWon':
        sonEv('corner'); parle('corner', ev.how === 'card' ? .3 : 1.3); annoncer(m, 'Corner pour ' + nom);
        { const sc = jouerScene(ev), b = () => bande(m, 'Corner !', { ton: 'corner', sous: 'La balle reste à ' + nom, duree: 950 }); await Promise.all([sc, ev.how === 'card' ? b() : quand('arret', sc, 0).then(b)]); }
        break;

      case 'cornerPlaced':
        await jouerScene(ev);
        break;

      case 'yellow': case 'red': {
        sonEv('carton'); FX.vibrer(40);
        if (ev.type === 'red') { m.rouge[p] = true; } else m.jaune[p] = ev.count;
        cartons(m, p); annoncer(m, 'Carton ' + (ev.type === 'red' ? 'rouge' : 'jaune') + ' pour ' + nom);
        const sc = jouerScene(ev);
        await Promise.all([sc, quand('carton', sc, 0).then(() => parle(ev.type === 'red' ? 'rouge' : 'jaune', .25)), quand('carton', sc, 0).then(() => bande(m, nom, { ton: ev.type === 'red' ? 'rouge' : 'horsjeu', icone: ev.type === 'red' ? 'rouge' : 'jaune', sous: ev.type === 'red' ? m.strat ? 'Un joueur de moins jusqu\'à la fin' : 'Carton rouge : une carte de moins en main' : ev.count > 1 ? 'Deuxième carton jaune' : 'Carton jaune', duree: ev.type === 'red' ? 1300 : 800 }))]);
        break;
      }

      case 'diceReady':
        possession(m, ev.attacker);
        sonEv('sifflet');
        if (ev.kind !== 'shootout') parle(ev.kind === 'penalty' ? 'penalty' : 'coupfranc', .6);
        if (ev.kind === 'shootout') jouerScene(ev);
        else await Promise.all([jouerScene(ev), bande(m, ev.kind === 'penalty' ? 'Penalty !' : 'Coup franc !', { ton: 'rouge', sous: m.strat ? (ev.kind === 'penalty' ? 'Le gardien couvre 1 côté' : 'Le gardien couvre 2 côtés') : ev.kind === 'penalty' ? '2 dés contre 1' : '1 dé contre 1', duree: 950 })]);
        break;

      case 'dice':
        FX.elan(1); vitesse(m); sonEv('des');
        await jouerScene(ev); if (!S.Scene) await FX.wait(500);
        await calcul(m, ev);
        break;

      case 'shootoutShot': {
        const but = ev.result === 'goal', n = but ? 'but' : 'arret', sc = jouerScene(ev);
        m.tirs = ev.shots; sonEv(n);
        await Promise.all([sc, quand(n, sc, 0).then(() => { parle(but ? 'but' : 'arret', .35); tableauTirs(m, p); annoncer(m, (but ? 'But de ' : 'Raté pour ') + nom + '. ' + ev.tally[0] + ' à ' + ev.tally[1]); FX.vibrer(but ? [40, 30, 80] : 30); return but ? feterBut(m, p, ev.tally, { attente: 160, tenir: 1050 }) : bande(m, but ? 'But !' : ev.result === 'corner' ? 'Détourné !' : 'Arrêt !', { ton: but ? 'rouge' : ev.result === 'corner' ? 'corner' : 'arret', sous: nom, duree: 1000 }); })]);
        break;
      }

      case 'halfEnd':
        m.sourd = true; son('sifflet_fin'); parle(ev.half === 1 ? 'mitemps' : 'fin', 1.5); annoncer(m, 'Fin de la ' + (ev.half === 1 ? 'première' : 'deuxième') + ' mi-temps. ' + ev.score[0] + ' à ' + ev.score[1]);
        await Promise.all([jouerScene(ev), bande(m, ev.half === 1 ? 'Mi-temps' : 'Fin du match', { ton: 'noir', duree: 1050 })]);
        m.sourd = false;
        break;

      case 'shootoutStart':
        m.half = 3; m.vue = m.cpu ? 0 : null; m.tirs = [[], []]; m.sel = null; chrono(m); rendreMain(m); viderPanneau(m); dire(m, '', '');
        q.main.hidden = true; q.tab.hidden = false; q.piles.hidden = true; tableauTirs(m, p); jouerScene(ev);
        await ecran(m, 'm-mitemps', f => {
          f.appendChild($('h2', '', 'Tirs au but')); grandScore(m, f);
          f.appendChild($('p', 'm-sous', m.strat ? '5 tirs chacun, puis un par un. Le tireur choisit un côté, le gardien aussi.' : '5 tirs chacun, puis un par un. Le tireur garde le plus haut de ses 2 dés, un double s\'additionne. Le gardien lance 1 dé.'));
        }, [{ t: 'C\'est parti', v: 'ok' }]);
        break;

      case 'over':
        m.gagnant = ev.winner; annoncer(m, 'Victoire de ' + m.noms[ev.winner]);
        exciter(1); sonEv('victoire'); if (!m.cpu || ev.winner === 0) parle('victoire', 1.3); humeur(m, ev.winner, 'joie'); humeur(m, 1 - ev.winner, 'triste');
        await Promise.all([jouerScene(ev), bande(m, m.cpu ? (ev.winner === 0 ? 'Victoire !' : 'Défaite') : 'Victoire !', { ton: ev.winner ? 'bleu' : 'blanc', sous: m.noms[ev.winner] + ' gagne le match', duree: 2000, rayons: !S.Scene })]);
        break;

      default: await jouerScene(ev);
    }
  }

  function feterBut(m, p, score, o) {
    const a = S.Avatar && m.opt.players[p].avatar;
    return FX.but(Object.assign({ nom: m.noms[p], equipe: p, score: score, avatar: a ? S.Avatar.img(a, { team: p, mood: 'joie' }) : '', lettre: i => { son(i === 4 ? 'impact_fin' : 'impact'); if (i === 4) FX.vibrer(50); } }, o));
  }

  function temps(m) {
    m.tempsApres = false; son('sifflet'); annoncer(m, 'Temps additionnel');
    return bande(m, 'Temps additionnel', { ton: 'noir', sous: 'Le sabot est vide, on finit les mains', duree: 1300 });
  }
  const enlever = (m, p, id) => { m.mains[p] = m.mains[p].filter(c => c.id !== id); };
  // une carte quitte la main visible (ou le dos adverse) pour la défausse
  async function sortir(m, p, c, duree) {
    const el = m.cartes.get(c.id), moi = p === m.vue && el;
    const de = moi ? (m.lache || boite(el)) : rect(m.q.adv.lastChild || m.q.adv); m.lache = null;
    enlever(m, p, c.id); m.sel = null; if (m.neuf === c.id || moi) m.neuf = null;
    if (moi) rendreMain(m); else adversaire(m);
    await FX.voler({ type: c.type, face: moi ? 'face' : 'retourne', de: de, vers: rect(m.q.defausse), duree: duree, tour: 14, impact: true });
    if (!m.fini) jeterSur(m, c.type);
  }
  // cadre réel d'une carte inclinée : même centre, largeur sans la rotation
  function boite(el) { const r = rect(el), w = el.classList.contains('choisie') ? cur.dim.sw : cur.dim.cw, h = w * 690 / 480; return { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - h / 2, width: w, height: h }; }

  async function distribuer(m) {
    rendreMain(m);
    if (turbo) return;
    son('pioche'); let i = 0;
    m.mains[m.vue].forEach(c => { const el = m.cartes.get(c.id).firstChild; FX.anim(el, [{ transform: 'translateY(130%)' }, { transform: 'none' }], { duration: 300, delay: 45 * i++, fill: 'backwards' }); });
    await FX.wait(300);
  }

  async function calcul(m, ev) {
    const c = m.q.calc, att = ev.attacker, g = 1 - att; c.textContent = '';
    const cote = (p, des, total, role) => {
      const d = $('div', 'm-cote t' + p + (role === 'gardien' ? ' gar' : '')); d.append($('span', 'm-qui', m.noms[p]));
      const r = $('div', 'm-des'); des.forEach(n => r.appendChild(de(n))); d.append(r, $('strong', '', total), $('span', 'm-role', role)); return d;
    };
    const a = ev.attack, dbl = a.length > 1 && a[0] === a[1];
    c.append(
      cote(att, a, ev.attackTotal, a.length < 2 ? 'son dé' : dbl ? 'double : ' + a[0] + ' + ' + a[1] : 'le plus haut'),
      $('i', 'm-vs', ev.attackTotal > ev.defense ? '>' : ev.attackTotal === ev.defense ? '=' : '<'),
      cote(g, [ev.defense], ev.defense, 'gardien'));
    c.classList.toggle('sansdes', !!S.Scene && S.Scene.kind === '3d'); // les vrais dés roulent juste au-dessus
    c.hidden = false; c.style.top = (S.Scene ? innerHeight - m.bas - c.offsetHeight / 2 - 14 : milieu(m)) + 'px';
    annoncer(m, m.noms[att] + ' fait ' + ev.attackTotal + ', ' + m.noms[g] + ' fait ' + ev.defense);
    FX.anim(c, [{ transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 260, easing: FX.punch, fill: 'none' });
    await FX.wait(ev.kind === 'shootout' ? 1100 : 1500); c.hidden = true;
  }

  function tableauTirs(m, actif) {
    const t = m.q.tab; t.textContent = '';
    const max = Math.max(5, m.tirs[0].length, m.tirs[1].length), de0 = Math.max(0, max - 8);
    [0, 1].forEach(p => {
      const l = $('div', 'm-ligne t' + p + (p === actif ? ' actif' : '')); l.appendChild($('b', '', m.noms[p]));
      const z = $('span', 'm-pts');
      for (let i = de0; i < max; i++) { const v = m.tirs[p][i]; z.appendChild($('i', v == null ? '' : v ? 'ok' : 'non')); }
      l.append(z, $('strong', '', m.tirs[p].filter(Boolean).length)); t.appendChild(l);
    });
    t.setAttribute('aria-label', 'Tirs au but');
  }

  /* ---------- déroulé ---------- */
  function vitesse(m) { const k = (m.rapide ? 2 : 1); FX.vitesse(m.rapide ? 1.8 : 1); scene('setSpeed', k); }
  function accelerer(m) { if (!m.occupe || m.pause || m.ecran || turbo) return; FX.elan(2.6); scene('setSpeed', m.rapide ? 4 : 2.6); }

  async function derouler(m, evs) {
    m.occupe = true; m.r.dataset.etat = 'anime';
    for (let i = 0; i < evs.length; i++) {
      const ph = evs[i].photo;
      try { await porte(m); if (ph) scene('setPawns', ph, true); await evenement(m, evs[i], i, evs); if (ph) scene('setPawns', ph); vivant(m); }
      catch (e) { if (e === STOP) return; console.error('SHUKIK, événement ' + evs[i].type, e); }
      if (m !== cur || m.fini) return;
    }
    m.occupe = false; FX.elan(1); vitesse(m);
    try { await suite(m); } catch (e) {
      if (e === STOP) return;
      console.error('SHUKIK, suite', e);
    }
  }

  function attendre(m) {
    const st = m.g.state, nom = m.noms[1]; viderPanneau(m);
    dire(m, nom + ' réfléchit', m.poss === 1 ? nom + ' a la balle.' : 'Tu as la balle.');
  }

  async function suite(m) {
    await porte(m);
    const L = m.g.legal(), st = m.g.state, p = L.player;
    m.L = L; m.sel = null; recaler(m); exciter(L.phase === 'save' ? .8 : st.half > 2 || G.isZone(st.ball, st.possession) ? .6 : .2);
    if (L.phase === 'over') return terminer(m);
    if (L.phase === 'halftime') {
      const v = await ecran(m, 'm-mitemps', f => {
        f.appendChild($('h2', '', 'Mi-temps')); grandScore(m, f);
        f.appendChild($('p', 'm-sous', (m.strat ? 'Chacun reprend son paquet complet. ' : 'Toutes les cartes sont remélangées. ') + m.noms[1 - st.starter] + ' engage la 2e mi-temps.'));
      }, [{ t: '2e mi-temps', v: 'ok' }]);
      vivant(m); if (!m.cpu) { m.vue = null; rendreMain(m); }
      return v && derouler(m, m.g.act({ type: 'continue' }));
    }
    if (m.cpu && p === 1) return ordi(m, L);
    if (!m.cpu && L.phase !== 'dice' && m.vue !== p) { await passage(m, p, L.phase === 'dive' ? m.noms[1 - p] + ' a choisi son côté. À toi de garder le but.' : m.dernier, L.phase === 'dive' || L.phase === 'aim'); rendreMain(m); }
    if (!m.cpu && L.phase !== 'save' && L.phase !== 'dive' && L.phase !== 'aim' && st.half < 3) await camera(m, p);
    vivant(m);

    m.attente = true; m.phase = L.phase; m.r.dataset.etat = 'attente'; m.r.dataset.phase = L.phase;
    viderPanneau(m); placer(m);
    if (m.strat && L.phase === 'pick') choixPioche(m, L);
    else if (m.strat && (L.phase === 'aim' || L.phase === 'dive')) duel(m, L);
    else if (L.phase === 'turn') { panneau(m); aides(m); if (m.strat) montrerPions(m); }
    else if (L.phase === 'save') parade(m, L);
    else if (L.phase === 'corner') {
      const k = L.actions.map(a => ({ row: G.goalRow(p), lane: a.lane }));
      dire(m, 'Corner pour toi', 'De quel côté poses-tu la balle ?');
      [-1, 1].forEach(c => m.q.actions.appendChild(bouton(c < 0 ? 'À gauche' : 'À droite', c < 0 ? 'g' : 'd', () => jouer(m, { type: 'corner', lane: aile(m, c) }), { a: 'corner', cote: c })));
      scene('setTargets', k, t => { if (m === cur && m.attente) jouer(m, { type: 'corner', lane: t.lane }); });
    } else if (L.phase === 'dice') {
      const kind = L.dice.kind, so = kind === 'shootout';
      dire(m, m.cpu ? 'À toi de tirer' : m.noms[p] + ', à toi de tirer', kind === 'freekick' ? 'Fais plus que le gardien. Égalité : corner.' : 'Garde ton plus haut dé, un double s\'additionne.');
      m.q.actions.appendChild(bouton('Lancer les dés', '', () => jouer(m, { type: 'roll' }), { a: 'roll' }));
      if (so) tableauTirs(m, p);
      if (kind === 'penalty') aide(m, 'penalty', 'Penalty : tu gardes le plus haut de tes 2 dés. Si le gardien fait moins, c\'est but. Autant, corner.');
    }
    if (clavier) { const b = m.q.actions.querySelector('button'); if (b && L.phase !== 'turn') b.focus({ preventScroll: true }); }
  }

  // sécurité : si l'affichage a dévié du moteur, on se recale sans bruit
  function recaler(m) {
    const st = m.g.state; if (st.half > 2) return;
    let faux = false;
    [0, 1].forEach(p => {
      const a = st.hands[p].map(c => c.id).sort().join(), b = m.mains[p].map(c => c.id).sort().join();
      if (a !== b) { m.mains[p] = st.hands[p].slice(); faux = true; }
      if (m.score[p] !== st.score[p]) { m.score[p] = st.score[p]; m.q.sc[p].textContent = st.score[p]; faux = true; }
    });
    if (faux) { console.warn('SHUKIK : affichage recalé sur le moteur'); rendreMain(m); }
  }

  async function ordi(m, L) {
    let a; try { a = m.strat ? S.aiStratege(m.g) : S.ai(m.g); } catch (e) { console.error('SHUKIK, ordinateur', e); a = L.actions[0]; }
    attendre(m); placer(m);
    if (L.phase === 'dice') { dire(m, m.noms[1] + ' lance les dés', L.dice.kind === 'freekick' ? 'Son dé contre le tien.' : 'Ses 2 dés contre le tien.'); if (L.dice.kind === 'shootout') tableauTirs(m, 1); if (L.dice.kind === 'penalty') aide(m, 'penalty2', m.noms[1] + ' garde le plus haut de ses 2 dés. Ton gardien doit faire plus pour arrêter.'); }
    if (L.phase === 'save') dire(m, m.noms[1] + ' plonge...', '');
    if (L.phase === 'aim') dire(m, m.noms[1] + ' s\'apprête à tirer', 'Il choisit son côté.');
    if (L.phase === 'dive') dire(m, m.noms[1] + ' se prépare', 'Son gardien choisit où plonger.');
    if ((L.phase === 'aim' || L.phase === 'dive') && L.duel.kind === 'shootout') tableauTirs(m, L.duel.attacker);
    await FX.wait(a.type === 'keep' ? 160 : a.type === 'step' || a.type === 'end' ? 280 : a.type === 'discard' || a.type === 'pass' ? 260 + Math.random() * 160 : 500 + Math.random() * 400);
    await porte(m);
    return derouler(m, m.g.act(a));
  }

  function parade(m, L) {
    const vus = {}, e = $('div', 'm-parade'); m.r.dataset.phase = 'save';
    dire(m, m.noms[1 - L.player] + ' tire !', 'Choisis ta parade.');
    e.appendChild($('h2', '', m.noms[1 - L.player] + ' tire !'));
    const z = $('div', 'm-gants');
    L.actions.forEach(a => {
      const c = m.g.cardById(L.player, a.card); if (vus[c.type]) return; vus[c.type] = 1;
      const b = $('button', 'm-gant ' + c.type); b.type = 'button'; b.dataset.a = 'play'; b.dataset.id = c.id;
      const i = $('img'); i.src = S.cardImg(c.type); i.alt = '';
      b.append(i, $('b', '', c.type === 'arret' ? 'Arrêt' : 'Corner'), $('span', '', c.type === 'arret' ? 'Tu gardes la balle' : 'Détournée, elle reste à ' + m.noms[1 - L.player]));
      b.onclick = () => { if (!m.attente) return; const im = rect(i); m.lache = { left: im.left, top: im.top, width: im.width, height: im.height }; e.remove(); m.parade = null; jouer(m, { type: 'play', card: a.card }); };
      z.appendChild(b);
    });
    e.appendChild(z); m.parade = e; m.r.appendChild(e); FX.vibrer([20, 40, 20]);
    scene('setInsets', { top: m.haut, bottom: Math.round(rect(e).height) }); // la balle suspendue reste visible
    FX.anim(z, [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: FX.punch, fill: 'none' });
    if (clavier) z.firstChild.focus({ preventScroll: true });
  }

  function jouer(m, action, el) {
    if (m !== cur || !m.attente || m.pause) return;
    let evs;
    try { evs = m.g.act(action); } catch (e) { console.error('SHUKIK, action refusée', e); son('erreur'); return; }
    if (el) m.lache = boite(el);
    m.attente = false; m.L = null; m.q.aide.hidden = true; if (m.phase === 'save') { if (m.parade) m.parade.remove(); m.parade = null; scene('setInsets', { top: m.haut, bottom: m.bas }); }
    if (m.volet) { m.volet.remove(); m.volet = null; }
    scene('clearTargets'); viderPanneau(m); dire(m, '', ''); if (el) placer(m);
    derouler(m, evs);
  }

  function terminer(m) {
    const st = m.g.state, r = {
      players: m.opt.players, score: st.score.slice(), winner: st.winner, stats: st.stats, options: m.opt,
      shootout: st.shootout ? [0, 1].map(p => st.shootout.shots[p].filter(Boolean).length) : null
    };
    fermer(m); scene('setMode', 'menu');
    exciter(0);
    if (S.Menus && S.Menus.showResult) return S.Menus.showResult(r);
    if (S.Match.onResult) S.Match.onResult(r);
  }

  /* ---------- pause ---------- */
  function pause(m) {
    if (!m || m.pause || m.fini) return;
    son('tap'); let libre; m.pause = new Promise(r => { libre = r; }); FX.geler(true);
    const avant = document.activeElement, e = $('div', 'm-ecran m-menu'); e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Pause');
    const f = $('div', 'm-fiche'); f.appendChild($('h2', '', 'Pause'));
    const reprendre = m.reprendre = () => { e.remove(); m.reprendre = null; m.pause = null; FX.geler(false); vitesse(m); libre(); if (avant && avant.isConnected) avant.focus({ preventScroll: true }); };
    const z = $('div', 'm-choix');
    const vit = () => 'Vitesse x' + (m.rapide ? 2 : 1);
    z.append(bouton('Reprendre', '', reprendre, { choix: 'reprendre' }));
    z.append(bouton('Règles', 'blanc', () => { try { S.Rules && S.Rules.open(m.strat ? 'stratege' : undefined); } catch (x) { console.warn(x); } }, { choix: 'regles' }));
    const duo = $('div', 'm-duo');
    duo.append(bouton(vit(), 'noir', b => { m.rapide = !m.rapide; ecrire('vitesse', m.rapide ? '2' : '1'); b.firstChild.textContent = vit(); vitesse(m); }, { choix: 'vitesse' }));
    duo.classList.add('seul');
    const sons = $('div', 'm-sons'); sons.setAttribute('role', 'group'); sons.setAttribute('aria-label', 'Sons');
    [['musique', 'Musique'], ['effets', 'Effets'], ['voix', 'Voix']].forEach(c => {
      const b = bouton(c[1], 'noir', () => { S.Audio && S.Audio.regler(c[0], !S.Audio.actif(c[0])); maj(); }, { choix: c[0] }), e = $('i'); b.appendChild(e);
      const maj = () => { const oui = !!S.Audio && S.Audio.actif(c[0]); b.classList.toggle('coupe', !oui); b.setAttribute('aria-pressed', oui); e.textContent = oui ? 'oui' : 'non'; };
      maj(); sons.appendChild(b);
    });
    z.append(sons);
    z.append(duo);
    let sur = false;
    z.append(bouton('Abandonner', 'noir discret', b => { if (!sur) { sur = true; b.firstChild.textContent = 'Oui, quitter le match'; b.classList.remove('noir', 'discret'); return; } quit(); }, { choix: 'abandon' }));
    f.appendChild(z); e.appendChild(f); m.r.appendChild(e); z.querySelector('button').focus({ preventScroll: true });
  }

  function fermer(m) {
    m.fini = true; m.attente = false; scene('setPawns', null); FX.vider(); FX.geler(false); FX.elan(1); scene('clearTargets');
    const h = document.getElementById('hud'); if (h) h.textContent = '';
    if (cur === m) { cur = null; S.Match.game = null; }
  }
  function quit() {
    if (!cur) return;
    fermer(cur); scene('setMode', 'menu');
    try { S.Audio && S.Audio.ambience('menu'); } catch (e) { /* facultatif */ }
    try { S.Menus && S.Menus.show('accueil'); } catch (e) { console.warn(e); }
  }

  /* ---------- départ ---------- */
  function start(opt) {
    if (cur) fermer(cur);
    opt = opt || {}; opt.players = opt.players || [{ name: 'Joueur 1' }, { name: opt.mode === 'duo' ? 'Joueur 2' : 'Ordinateur' }];
    const noms = opt.players.map((j, i) => String(j.name || 'Joueur ' + (i + 1)).trim().slice(0, 14) || 'Joueur ' + (i + 1));
    const m = cur = {
      opt: opt, noms: noms, cpu: opt.mode !== 'duo', strat: opt.format === 'stratege', g: (opt.format === 'stratege' ? S.createStratege : S.createGame)({ names: noms, format: opt.format, seed: opt.seed, starter: opt.starter }),
      vue: null, camera: null, mains: [[], []], cartes: new Map(), neuf: null, sel: null, L: null, attente: false, occupe: false, pause: null, ecran: null,
      sabot: 0, total: 0, half: 1, extra: 0, poss: 0, score: [0, 0], jaune: [0, 0], rouge: [false, false], tirs: [[], []], dernier: '', rapide: lire('vitesse', '1') === '2', fini: false
    };
    S.Match.game = m.g;
    Object.keys(S.CARDS).concat('back').forEach(t => { const i = new Image(); i.src = S.cardImg(t); });
    construire(m); vitesse(m); scene('setPawns', null); if (m.strat) m.r.classList.add('strat');
    scene('setMode', 'match'); scene('reset', { row: 0, lane: 0 }); mesurer(m); camera(m, 0);
    try { S.Audio && S.Audio.ambience('match'); } catch (e) { /* facultatif */ }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => mesurer(m));
    setTimeout(() => { if (m === cur && S.Arbitre) S.Arbitre.prechargerTout(); }, 1200); S.Audio && S.Audio.preparerVoix && S.Audio.preparerVoix(); // après l'ouverture du match, pour ne rien ralentir
    derouler(m, m.g.start());
  }

  /* ---------- entrées globales ---------- */
  addEventListener('resize', () => mesurer(cur));
  addEventListener('orientationchange', () => setTimeout(() => mesurer(cur), 250));
  addEventListener('pointerdown', e => {
    clavier = false; if (!cur) return;
    fermerAide(cur);
    if (!(e.target.closest && e.target.closest('.m-pause, .m-ecran, #sheet, #menus'))) accelerer(cur);
  }, true);

  addEventListener('keydown', e => {
    const m = cur; if (!m || e.ctrlKey || e.metaKey || e.altKey) return;
    try { if (S.Rules && S.Rules.isOpen && S.Rules.isOpen()) return; } catch (x) { /* facultatif */ }
    if (document.getElementById('sheet') && document.getElementById('sheet').contains(e.target)) return;
    clavier = true;
    if (e.key === 'Escape') { e.preventDefault(); return m.pause ? m.reprendre && m.reprendre() : pause(m); }
    if (m.pause || m.ecran) return pieger(m, e);
    fermerAide(m);
    if (!m.attente) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); accelerer(m); } return; }
    const fl = { ArrowLeft: -1, ArrowRight: 1 }[e.key], act = Array.from(m.q.actions.querySelectorAll('button')), foc = document.activeElement;
    if (m.parade) { const g = Array.from(m.parade.querySelectorAll('button')); if (fl || /^[1-9]$/.test(e.key)) { e.preventDefault(); const k = fl ? (g.indexOf(foc) + fl + g.length) % g.length : +e.key - 1; if (g[k]) g[k].focus(); } return; }
    if (act.indexOf(foc) >= 0) {
      if (fl) { e.preventDefault(); act[(act.indexOf(foc) + fl + act.length) % act.length].focus(); return; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const el = m.cartes.get(m.sel); if (el) el.focus(); else foc.blur(); return; }
      if (e.key === 'Enter' || e.key === ' ') return;
    }
    if (m.L.phase !== 'turn') { if (e.key === 'Enter' && act[0] && act.indexOf(foc) < 0) { e.preventDefault(); act[0].focus(); if (act.length === 1) act[0].click(); } return; }
    const h = m.mains[m.vue], i = h.findIndex(c => c.id === m.sel);
    const aller = k => { if (!h[k]) return; if (m.sel !== h[k].id) choisir(m, h[k].id); m.cartes.get(h[k].id).focus({ preventScroll: true }); };
    if (fl) { e.preventDefault(); aller(i < 0 ? (fl > 0 ? 0 : h.length - 1) : (i + fl + h.length) % h.length); }
    else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); aller(+e.key - 1); }
    else if (e.key === 'Enter' && (foc === document.body || foc.classList.contains('m-carte'))) {
      e.preventDefault();
      if (i < 0) { const j = h.findIndex(c => coups(m, c.id).length); aller(foc.dataset && foc.dataset.id ? h.findIndex(c => c.id === +foc.dataset.id) : Math.max(0, j)); }
      else if (act.length === 1) act[0].click(); else if (act.length) act[0].focus();
    } else if (e.key === 'Delete' && i >= 0 && m.L.actions.some(a => a.type === 'discard')) { e.preventDefault(); jouer(m, { type: 'discard', card: m.sel }); }
  });
  // les flèches et Tab restent dans l'écran ouvert
  function pieger(m, e) {
    const el = Array.from(m.r.querySelectorAll('.m-ecran')).pop(); if (!el) return;
    const b = Array.from(el.querySelectorAll('button')), i = b.indexOf(document.activeElement);
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Tab: e.shiftKey ? -1 : 1 }[e.key];
    if (d) { e.preventDefault(); b[(i + d + b.length) % b.length].focus(); } else if (e.key === 'Enter' && i < 0) { e.preventDefault(); b[0].focus(); }
  }

  S.Match = {
    start: start, quit: quit, game: null, onResult: null,
    // tests : passe toutes les animations
    get turbo() { return turbo; }, set turbo(b) { turbo = !!b; FX.turbo = turbo; }
  };
})(window.SHUKIK);
