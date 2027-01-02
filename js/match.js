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
    return new Promise(r => { const t = FX.minuterie(r, ms), f = () => { t.fin(); r(); }; p.then(f, f); });
  }
  const DELAI = { move: 3500, shot: 5000, goal: 8500, saved: 5500, diceAttack: 4500, diceDefense: 4500, cornerWon: 6000, shootoutShot: 7500, over: 5500 };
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
    const r = m.r = $('div', 'm'); r.dataset.etat = 'anime'; r.classList.add(m.duo ? 'duo' : 'cpu');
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
    q.reseau = $('div', 'm-reseau'); q.reseau.hidden = true; q.reseau.setAttribute('role', 'status');
    q.live = $('div', 'm-live'); q.live.setAttribute('aria-live', 'polite');

    r.append(q.piles, q.adv, q.tableau, q.pause, q.console, q.aide, q.calc, q.reseau, q.live);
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
    const p = m.duo ? (m.vue == null ? null : 1 - m.vue) : 1 - m.moi, n = p == null || m.half === 3 ? 0 : m.mains[p].length, a = m.q.adv;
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
      el.classList.toggle('jouable', j); el.classList.toggle('sombre', tour ? !j && !choisie : m.actif !== m.vue); el.classList.toggle('ajeter', !!tour && !jouables && !choisie && m.L.actions.some(a => a.type === 'discard'));
      el.classList.toggle('choisie', choisie); el.classList.toggle('neuve', m.neuf === c.id);
      el.setAttribute('aria-pressed', choisie);
      el.setAttribute('aria-label', def(c).label + (tour ? (j ? ', jouable' : jouables ? ', pas jouable maintenant' : ', à jeter') : ''));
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
    m.sel = id; son('carte'); scene('clearTargets'); placer(m); panneau(m);
    const a = id != null && coups(m, id)[0];
    if (a && a.targets && a.targets.length) scene('setTargets', a.targets, t => { if (m === cur && m.attente && m.sel === id) jouer(m, { type: 'play', card: id, target: t }); });
  }

  /* ---------- textes ---------- */
  function texteCarte(m, c, a) {
    const v = def(c).value, adv = m.noms[1 - m.L.player], d = def(c), b = m.g.state.ball, p = m.L.player;
    const versZone = a && a.targets && a.targets.length === 1 && a.targets[0].lane === 0;
    if (a) switch (a.use) {
      case 'move': return {
        b: versZone ? 'Dans la zone' : 'Avancer de ' + v,
        d: (d.kind === 'inter' ? 'Plus de déplacement en main : elle fait avancer la balle. ' : '') + (versZone ? 'La balle entre dans la SHUKIK-ZONE, d\'où l\'on tire.' : 'La balle avance de ' + v + ' ligne' + s(v) + '. Choisis ton aile.')
      };
      case 'shot': return { b: 'Tirer au but', d: 'But, sauf si ' + adv + ' a une carte Arrêt ou Corner.' };
      case 'penalty': return { b: 'Penalty', d: 'Tes 2 dés contre 1. Carton jaune pour ' + adv + '.' };
      case 'freekick': return { b: 'Coup franc', d: 'Ton dé contre le sien. Carton jaune pour ' + adv + '.' };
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
      if (L.attacking) return G.isZone(b, p) ? ['Il te faut un Tir ou une Faute', 'Jette une carte : la balle passe à ' + adv + '.'] : ['Impossible d\'avancer', 'Jette une carte : la balle passe à ' + adv + '.'];
      return [G.isZone(b, 1 - p) ? 'Danger devant ton but !' : 'Rien pour prendre la balle', 'Aucune carte pour prendre la balle : choisis-en une à jeter.'];
    }
    if (!jouable) return ['Plus de coup possible', L.attacking ? 'Tu passes, la balle va à ' + adv + '.' : 'Tu ne peux que passer.'];
    if (L.attacking) {
      if (use('shot')) return ['Tire au but !', 'Tu es dans la SHUKIK-ZONE avec une carte Tir.'];
      if (use('penalty')) return ['Obtiens un penalty !', 'Ta carte Faute vaut un penalty dans la SHUKIK-ZONE.'];
      if (use('freekick')) return ['Coup franc possible', use('move') ? 'Joue ta Faute, ou entre dans la SHUKIK-ZONE.' : 'Joue ta carte Faute.'];
      if (G.isCorner(b, p)) return ['Corner pour toi', 'Un déplacement ramène la balle devant le but.'];
      return ['À toi d\'attaquer', 'Choisis un déplacement pour avancer vers le but.'];
    }
    const noms = []; if (use('steal')) noms.push('Interception'); if (use('offside')) noms.push('Hors-jeu'); if (use('foul')) noms.push('Faute');
    return [G.isZone(b, 1 - p) ? 'Danger devant ton but !' : 'Prends la balle à ' + adv, 'Tu peux jouer ' + (noms.length > 2 ? noms.slice(0, -1).join(', ') + ' ou ' + noms[noms.length - 1] : noms.join(' ou ')) + (extra ? ', ou passer.' : ', ou jeter une carte.')];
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
  function viderPanneau(m) { if (m.lanceur) { m.lanceur.retirer(); m.lanceur = null; } m.q.actions.textContent = ''; m.q.jeter.textContent = ''; m.q.panneau.classList.remove('avec-carte', 'second'); }

  function panneau(m) {
    const L = m.L, q = m.q; viderPanneau(m);
    if (!L || !m.attente) return;
    const peutPasser = L.actions.some(a => a.type === 'pass');
    const c = m.sel != null && m.mains[m.vue].find(x => x.id === m.sel);
    q.panneau.classList.toggle('avec-carte', !!c);
    if (!c) {
      const t = consigne(m); dire(m, t[0], (m.raison ? m.raison + ' ' : m.sansPioche ? 'Pas de pioche à ce tour. ' : '') + t[1]);
      if (peutPasser) {
        const b = bouton('Passer', 'blanc', () => jouer(m, { type: 'pass' }), { a: 'pass' });
        if (L.actions.some(x => x.type === 'play')) { q.panneau.classList.add('second'); q.jeter.appendChild(b); } else q.actions.appendChild(b);
      }
      return;
    }
    const a = coups(m, c.id)[0], t = texteCarte(m, c, a), jeter = L.actions.some(x => x.type === 'discard');
    const rien = !L.actions.some(x => x.type === 'play');
    dire(m, def(c).label, rien && jeter && !a ? t.d.replace(/^Garde-la : elle/, 'Attention, elle') : t.d);
    if (a) {
      if (a.targets && a.targets.length > 1) {
        [-1, 1].forEach(k => { const b = bouton(k < 0 ? 'Gauche' : 'Droite', k < 0 ? 'g' : 'd', () => jouer(m, viser(m, a, k)), { a: 'play', cote: k }); b.setAttribute('aria-label', k < 0 ? 'Aile gauche' : 'Aile droite'); q.actions.appendChild(b); });
      } else q.actions.appendChild(bouton(t.b, '', () => jouer(m, viser(m, a, 1)), { a: 'play' }));
    }
    if (jeter) {
      q.actions.appendChild(bouton(rien ? 'Jeter cette carte' : 'Jeter', 'blanc jeter', () => jouer(m, { type: 'discard', card: c.id }), { a: 'discard' }));
    } else if (peutPasser) {
      q.actions.appendChild(bouton('Passer', 'blanc jeter', () => jouer(m, { type: 'pass' }), { a: 'pass' }));
    }
  }

  /* ---------- aides de première fois : un bandeau, jamais bloquant ---------- */
  function aide(m, cle, texte) {
    if (turbo) return;
    const k = 'aide.' + cle + (m.duo && m.vue === 1 ? '.b' : '');
    if (lire(k, '')) return;
    ecrire(k, '1'); poser(m.q.aide, texte); m.q.aide.hidden = false; m.q.aide.classList.toggle('haut', enBas(m)); m.aideT = performance.now();
    FX.anim(m.q.aide, [{ transform: 'translateX(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, fill: 'none' });
  }
  function fermerAide(m) { if (m && !m.q.aide.hidden && performance.now() - m.aideT > 700) m.q.aide.hidden = true; }
  function aides(m) {
    const L = m.L, p = L.player, b = m.g.state.ball, adv = m.noms[1 - p];
    if (m.g.state.extraTime) aide(m, 'temps', 'Sabot vide : on ne pioche plus. Chacun joue les cartes de sa main, ou passe.');
    else if (L.attacking && G.isZone(b, p)) aide(m, 'zone', 'Tu es dans la SHUKIK-ZONE ! Carte Tir : tu tires. Carte Faute : penalty. Ni l\'une ni l\'autre ? Jette une carte.');
    else if (L.attacking && L.actions.some(a => a.use === 'freekick')) aide(m, 'cf', 'Partout autour de la SHUKIK-ZONE, coins compris, ta carte Faute vaut un coup franc : ton dé contre le sien.');
    else if (L.attacking) aide(m, 'attaque', 'Tu as la balle. Les cartes vertes la font avancer jusqu\'à la SHUKIK-ZONE, la case devant le but.');
    else aide(m, 'defense', adv + ' a la balle. Interception, Faute ou Hors-jeu te la rendent. Sinon, jette une carte.');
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
    q.sabot.setAttribute('aria-label', 'Sabot : ' + m.sabot + ' carte' + s(m.sabot));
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
    if (m.rejoue) return Promise.resolve(boutons[0].v);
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

  // mi-temps : les buts et les chiffres de la première période
  const FACON = { penalty: 'penalty', freekick: 'coup franc' };
  function bilan(m, f) {
    const st = m.g.state.stats, t = $('div', 'm-bilan');
    if (m.buts.length) t.append(...[0, 1].map(p => $('span', 'm-buts', m.buts.filter(b => b.p === p).map(b => b.min + ' ' + (FACON[b.how] || 'tir')).join(', '))));
    [['Tirs', 'shots'], ['Parades', 'saves'], ['Ballons repris', 'steals'], ['Fautes', 'fouls']].forEach(x => t.append($('b', '', st[x[1]][0]), $('span', '', x[0]), $('b', '', st[x[1]][1])));
    f.appendChild(t);
  }

  // duo : la main disparaît AVANT que l'écran de passage ne s'affiche
  async function passage(m, p, pourquoi, tir) {
    if (!m.duo || m.vue === p) return;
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
    if (!m.duo) p = m.moi;
    if (m.camera === p) return;
    m.camera = p; await garde(scene('setView', p), 1600);
  }

  function vivant(m) { if (m !== cur || m.fini) throw STOP; }
  async function porte(m) { while (m.pause) await m.pause; vivant(m); }

  /* ---------- un événement ---------- */
  const PLAY = { move: c => 'Avance de ' + def(c).value, shot: () => 'Tir !', penalty: () => 'Penalty !', freekick: () => 'Coup franc !', steal: () => 'Interception !', foul: () => 'Faute !', offside: () => 'Hors-jeu !', save: () => 'Arrêt !', deflect: () => 'Corner !' };
  const DIT = { move: d => (d.kind === 'inter' ? 'joue ' + d.label + ' et ' : '') + 'avance de ' + d.value, shot: () => 'tire au but !', penalty: () => 'obtient un penalty !', freekick: () => 'obtient un coup franc !', steal: d => 'joue ' + d.label, foul: () => 'fait faute', offside: () => 'réclame le hors-jeu', save: () => 'joue Arrêt', deflect: () => 'joue Corner' };
  const libre = m => innerHeight - m.haut - m.bas;
  const bande = (m, t, o) => FX.bandeau(t, Object.assign({ y: S.Scene ? tiers(m) : milieu(m), max: libre(m) * .19 }, o));
  // balle dans la moitié basse de l'écran
  const enBas = m => !!m.balle && m.balle.row > 0 && (m.balle.row <= G.N()) === (m.camera !== 1);
  const loin = m => ({ y: m.haut + libre(m) * (enBas(m) ? .30 : .80), max: libre(m) * .13 });

  const CINE = { shot: 1, goal: 1, saved: 1, saveChance: 1, diceReady: 1, diceAttack: 1, diceDefense: 1, shootoutShot: 1, over: 1, yellow: 1, red: 1, steal: 1, turn: 0, draw: 0, play: 0, move: 0, kickoff: 0, halfStart: 0, cornerPlaced: 0 };
  async function evenement(m, ev, i, evs) {
    const q = m.q, p = ev.player, nom = p != null ? m.noms[p] : '';
    if (CINE[ev.type] != null && !(m.enTir && ev.type === 'draw')) m.r.classList.toggle('cine', CINE[ev.type] === 1 && !!S.Scene); // plans de cinéma : les piles s'effacent
    if (/^(steal|saved|goal|diceReady|cornerWon|halfStart|halfEnd|shootoutStart|over)$/.test(ev.type)) tendre(m, -1);
    if (ev.type === 'move') m.balle = ev.to; else if (ev.ball) m.balle = ev.ball; else if (ev.type === 'kickoff' || ev.type === 'halfStart') m.balle = null;
    switch (ev.type) {
      case 'toss':
        son('sifflet'); parle('envoi', .75); jouerScene(ev);
        await bande(m, p === m.moi ? 'Tu engages' : nom + ' engage', { ton: p ? 'bleu' : 'blanc', sous: 'Tirage au sort', duree: 1250 });
        break;

      case 'halfStart':
        m.half = ev.half; m.dernier = ev.half === 2 ? 'Tu engages la 2e mi-temps.' : ''; m.mains = [ev.hands[0].slice(), ev.hands[1].slice()]; m.sabot = m.total = ev.sabot; m.extra = 0; m.neuf = null;
        q.dimg.hidden = true; q.tab.hidden = true; q.main.hidden = false; q.piles.hidden = false; m.vue = m.moi;
        scene('reset', { row: 0, lane: 0 }); chrono(m); possession(m, p); jouerScene(ev);
        if (ev.half === 2) { son('sifflet'); parle('envoi', .75); await bande(m, '2e mi-temps', { ton: 'noir', sous: nom + ' engage', duree: 1000 }); }
        if (!m.duo) { await camera(m, m.moi); await distribuer(m); } else adversaire(m);
        break;

      case 'turn': {
        m.enTir = false; if (m.tempsApres) await temps(m);
        possession(m, ev.attacking ? p : 1 - p); m.actif = p; q.tableau.dataset.actif = p;
        if (m.extra) { m.extra++; chrono(m); }
        let j = i + 1; while (evs[j] && evs[j].type !== 'turn' && evs[j].type !== 'blocked') j++;
        const bloque = evs[j] && evs[j].type === 'blocked'; // il passera tout seul : inutile de lui donner le téléphone
        m.sansPioche = !m.extra && !(evs[i + 1] && evs[i + 1].type === 'draw');
        if (m.duo && !bloque) {
          const change = m.vue !== p;
          await passage(m, p, m.dernier); await camera(m, p);
          if (change) await distribuer(m);
        }
        if (!m.duo && p !== m.moi) attendre(m);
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
        if (!m.duo) annoncer(m, 'Tu pioches ' + def(ev.card).label);
        break;
      }

      case 'extraTime':
        m.extra = 1; chrono(m);
        if (m.enTir) m.tempsApres = true; else await temps(m); // jamais pendant le suspense d'un tir
        break;

      case 'blocked':
        annoncer(m, nom + ' est bloqué et passe');
        await bande(m, p === m.moi ? 'Aucun coup, tu passes' : nom + ' passe', { ton: 'noir', sous: 'Aucun coup possible', duree: 800 });
        break;

      case 'pass':
        m.dernier = nom + ' a passé son tour.'; annoncer(m, nom + ' passe');
        if (!m.duo && p !== m.moi) await bande(m, nom + ' passe', { ton: 'noir', duree: 600 });
        break;

      case 'discard':
        m.dernier = nom + ' a jeté une carte.'; annoncer(m, nom + ' jette ' + def(ev.card).label);
        await sortir(m, p, ev.card, 260); son('pose');
        break;

      case 'rendu': // l'attaquant n'a pas pu jouer : la balle change de camp
        possession(m, p); son('interception'); FX.vibrer(20);
        m.dernier = m.noms[ev.from] + ' n\'a pas pu jouer : la balle est à ' + nom + '.'; if (!m.duo && p !== m.moi) m.raison = 'Tu as passé ton tour.';
        annoncer(m, 'La balle passe à ' + nom);
        await bande(m, !m.duo && p === m.moi ? 'Balle à toi !' : 'Balle à ' + nom, { ton: p ? 'bleu' : 'blanc', sous: !m.duo && ev.from === m.moi ? 'Tu as passé ton tour' : m.noms[ev.from] + ' passe son tour', duree: 850 });
        break;

      case 'play': {
        annoncer(m, nom + ' ' + DIT[ev.use](def(ev.card)));
        if (p !== m.vue) {
          enlever(m, p, ev.card.id); adversaire(m); son('carte');
          await FX.montrer({ type: ev.card.type, de: rect(q.adv.lastChild || q.adv), centre: centreCarte(m), vers: rect(q.defausse), texte: PLAY[ev.use](ev.card), tenir: ev.use === 'move' ? 480 : 640, pose: () => { if (!m.fini) { jeterSur(m, ev.card.type); son('pose'); } } });
        } else { await sortir(m, p, ev.card, 300); son('pose'); FX.vibrer(12); }
        break;
      }

      case 'move':
        sonEv(ev.cross ? 'transversale' : 'passe'); exciter(G.isZone(ev.to, p) ? .6 : .35);
        m.dernier = nom + (ev.how === 'steal' ? ' a intercepté la balle.' : ev.cross ? ' a renversé le jeu.' : ' a fait avancer la balle.');
        await jouerScene(ev);
        break;

      case 'enterZone':
        tendre(m, p); jouerScene(ev); FX.vibrer(20); m.dernier = nom + ' est dans la SHUKIK-ZONE !';
        await bande(m, 'Shukik-zone', { ton: p ? 'bleu' : 'blanc', sous: m.duo ? nom + ' est devant le but' : p === m.moi ? 'Tu es devant le but' : nom + ' est devant ton but', duree: 700, ...loin(m) });
        break;

      case 'steal': {
        const t = { steal: 'Interception !', offside: 'Hors-jeu !', foul: 'Faute !' }[ev.how];
        const n = ev.how === 'steal' ? 'interception' : 'sifflet'; m.faute = ev.how === 'foul';
        const sc = jouerScene(ev); sonEv(m.faute ? 'sifflet_faute' : n);
        if (n === 'sifflet') quand(n, sc, 0).then(() => { if (ev.how === 'offside') { son('drapeau'); parle('horsjeu', .5); } else parle('faute', .75); }); m.dernier = nom + ' a pris la balle avec sa carte ' + { steal: 'Interception', offside: 'Hors-jeu', foul: 'Faute' }[ev.how] + '.'; if (!m.duo && p !== m.moi) m.raison = m.dernier;
        await Promise.all([sc, quand(n, sc, 0).then(() => { possession(m, p); FX.vibrer(30); if (!S.Scene) FX.secouer(4); return bande(m, t, { ton: TON[ev.how], sous: nom + ' prend la balle et rejoue', duree: 700, y: m.haut + libre(m) * .87, max: libre(m) * .12 }); })]);
        m.faute = false;
        break;
      }

      case 'shot':
        m.enTir = true;
        FX.elan(1); vitesse(m); sonEv('frappe'); dire(m, nom + ' tire !', '');
        m.dernier = nom + ' tire au but !';
        exciter(.8);
        sonEv('suspense'); regard(m, p);
        { const sc = jouerScene(ev); quand('frappe', sc, 0).then(() => FX.vibrer(40)); await sc; } if (!S.Scene) await FX.wait(700);
        break;

      case 'saveChance':
        jouerScene(ev);
        if (m.duo) { await passage(m, p, m.noms[1 - p] + ' tire ! Tu peux l\'empêcher.', true); rendreMain(m); }
        break;

      case 'goal': {
        FX.elan(1); vitesse(m);
        m.dernier = nom + ' a marqué !'; m.buts.push({ p: p, min: m.q.min.textContent, how: ev.how });
        const sc = jouerScene(ev); sonEv('but');
        const fete = async () => {
          await quand('but', sc, 250); exciter(1); vivant(m); parle('but', .55); // la balle est au fond : le score claque
          annoncer(m, 'But de ' + nom + ' ! ' + ev.score[0] + ' à ' + ev.score[1]);
          m.score = ev.score.slice(); q.sc[p].textContent = m.score[p]; FX.claquer(q.sc[p], 3); humeur(m, p, 'joie'); humeur(m, 1 - p, 'triste');
          FX.vibrer([60, 40, 120]); // la célébration en 3D respire, puis la case « But ! » s'abat
          await feterBut(m, p, ev.score, { attente: S.Scene && S.Scene.kind === '3d' ? 1600 : 260, tenir: 1150 });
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
        m.dernier = nom + ' a arrêté le tir.';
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
        await Promise.all([sc, quand('carton', sc, 0).then(() => parle(ev.type === 'red' ? 'rouge' : 'jaune', .25)), quand('carton', sc, 0).then(() => bande(m, nom, { ton: ev.type === 'red' ? 'rouge' : 'horsjeu', icone: ev.type === 'red' ? 'rouge' : 'jaune', sous: ev.type === 'red' ? 'Carton rouge : une carte de moins en main' : ev.count > 1 ? 'Deuxième carton jaune' : 'Carton jaune', duree: ev.type === 'red' ? 1300 : 800 }))]);
        break;
      }

      case 'diceReady':
        possession(m, ev.attacker);
        sonEv('sifflet');
        if (ev.kind !== 'shootout') parle(ev.kind === 'penalty' ? 'penalty' : 'coupfranc', .6);
        if (ev.kind === 'shootout') jouerScene(ev);
        else await Promise.all([jouerScene(ev), bande(m, ev.kind === 'penalty' ? 'Penalty !' : 'Coup franc !', { ton: 'rouge', sous: ev.kind === 'penalty' ? '2 dés contre 1' : '1 dé contre 1', duree: 950 })]);
        break;

      case 'diceAttack':
        FX.elan(1); vitesse(m); sonEv('des');
        { const sc = jouerScene(ev); await calculTireur(m, ev, sc); }
        break;

      case 'diceDefense':
        FX.elan(1); vitesse(m); sonEv('des');
        { const sc = jouerScene(ev); await calculGardien(m, ev, sc); }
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
        m.half = 3; m.vue = m.moi; m.tirs = [[], []]; m.sel = null; chrono(m); rendreMain(m); viderPanneau(m); dire(m, '', '');
        q.main.hidden = true; q.tab.hidden = false; q.piles.hidden = true; tableauTirs(m, p); jouerScene(ev);
        await ecran(m, 'm-mitemps', f => {
          f.appendChild($('h2', '', 'Tirs au but')); grandScore(m, f);
          f.appendChild($('p', 'm-sous', '5 tirs chacun, puis un par un. Le tireur garde le plus haut de ses 2 dés, un double s\'additionne. Le gardien lance 1 dé.'));
        }, [{ t: 'C\'est parti', v: 'ok' }]);
        break;

      case 'over':
        m.gagnant = ev.winner; annoncer(m, 'Victoire de ' + m.noms[ev.winner]);
        exciter(1); sonEv('victoire'); if (m.duo || ev.winner === m.moi) parle('victoire', 1.3); humeur(m, ev.winner, 'joie'); humeur(m, 1 - ev.winner, 'triste');
        await Promise.all([jouerScene(ev), bande(m, m.duo || ev.winner === m.moi ? 'Victoire !' : 'Défaite', { ton: ev.winner ? 'bleu' : 'blanc', sous: m.noms[ev.winner] + ' gagne le match', duree: 2000, rayons: !S.Scene })]);
        break;

      default: await jouerScene(ev);
    }
  }

  // le regard du tireur, en bandeau de manga, pendant que l'action se monte
  function regard(m, p) {
    const a = S.Avatar && m.opt.players[p].avatar; if (!a || !S.Scene || S.Scene.kind !== '3d') return;
    const yeux = S.Avatar.svg(a, { team: p, mood: 'normal' }).replace(/viewBox="[^"]*"/, 'viewBox="92 132 216 82" preserveAspectRatio="xMidYMid slice"');
    FX.regard({ equipe: p, yeux: yeux, y: m.haut + libre(m) * (m.dim.large ? .60 : .74), h: Math.min(libre(m) * (m.dim.large ? .38 : .21), 130) });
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

  // la case des scores : le tireur à gauche, le gardien à droite, le verdict dessous
  function caseDes(m, ev) {
    const c = m.q.calc, att = ev.attacker, a = ev.attack, dbl = a.length > 1 && a[0] === a[1]; c.textContent = '';
    const cote = (p, n, role) => {
      const d = $('div', 'm-cote attend t' + p), z = $('div', 'm-des'), t = $('strong', '', '?'), r = $('span', 'm-role', role); for (let i = 0; i < n; i++) z.appendChild($('span', 'm-de vide'));
      d.append($('span', 'm-qui', m.noms[p]), z, t, r); c.appendChild(d);
      return (des, total, dit) => { z.textContent = ''; des.forEach(x => z.appendChild(de(x))); t.textContent = total; r.textContent = typo(dit); d.classList.remove('attend'); FX.claquer(t, 1.5); };
    };
    const tireur = cote(att, a.length, a.length > 1 ? '2 dés' : '1 dé'), vs = $('i', 'm-vs mot', 'contre'); c.appendChild(vs);
    const gardien = cote(1 - att, 1, 'gardien'), fin = $('p', 'm-verdict', '\u00a0'); c.appendChild(fin);
    c.classList.toggle('sansdes', !!S.Scene && S.Scene.kind === '3d'); // les vrais dés roulent juste au-dessus
    c.classList.toggle('serre', libre(m) < 380); c.hidden = false; c.style.top = (S.Scene ? innerHeight - m.bas - c.offsetHeight / 2 - 14 : milieu(m)) + 'px';
    return m.calc = { gardien: gardien, vs: vs, fin: fin, tireur: () => tireur(a, ev.attackTotal, a.length < 2 ? 'son dé' : dbl ? 'double : ' + a[0] + ' + ' + a[1] : 'le plus haut') };
  }
  async function calculTireur(m, ev, sc) {
    const k = caseDes(m, ev);
    dire(m, m.noms[ev.attacker] + (ev.attack.length > 1 ? ' lance ses dés' : ' lance son dé'), m.enjeu || '');
    FX.anim(m.q.calc, [{ transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 260, easing: FX.punch, fill: 'none' });
    await quand('de-tireur', sc, 600); vivant(m); k.tireur(); annoncer(m, m.noms[ev.attacker] + ' fait ' + ev.attackTotal);
    await Promise.all([sc, FX.wait(450)]);
  }
  async function calculGardien(m, ev, sc) {
    const so = ev.kind === 'shootout', g = 1 - ev.attacker; if (!m.calc) caseDes(m, ev).tireur();
    const k = m.calc; m.calc = null;
    dire(m, m.noms[g] + ' lance son dé', '');
    await quand('de-gardien', sc, 600); vivant(m); k.gardien([ev.defense], ev.defense, 'gardien');
    k.vs.classList.remove('mot'); k.vs.textContent = ev.attackTotal > ev.defense ? '>' : ev.attackTotal === ev.defense ? '=' : '<';
    k.fin.textContent = ev.result === 'goal' ? 'Plus que le gardien : but !' : ev.result === 'saved' ? 'Moins que le gardien : arrêt' : so ? 'Égalité : pas de but' : 'Égalité : corner';
    k.fin.classList.add(ev.result, 'la'); FX.vibrer(25);
    annoncer(m, m.noms[g] + ' fait ' + ev.defense + '. ' + k.fin.textContent);
    await Promise.all([sc, FX.wait(so ? 1050 : 1350)]); m.q.calc.hidden = true;
  }
  // ce que le gardien doit faire ; moi : on lui parle directement
  function defi(d, moi, nom) {
    const t = d.attackTotal, so = d.kind === 'shootout', faut = moi ? 'Fais ' : nom + ' doit faire ', n = so ? t : t + 1;
    if (t > 6) return 'Double ! Même un 6 ne suffit pas.';
    if (!so && t === 6) return moi ? 'Il te faut un 6 pour détourner en corner.' : 'Seul un 6 sauve ' + nom + ', en corner.';
    return faut + (n === 6 ? '6' : n + ' ou plus') + ' pour arrêter.' + (so ? '' : ' ' + t + ' : corner.');
  }
  // où les dés attendent : ceux du tireur au milieu, celui du gardien là où il va rouler
  function main(m, L, face) {
    const d = L.dice, garde = !!d.attack, b = { n: garde || d.kind === 'freekick' ? 1 : 2, equipe: L.player, gardien: garde, haut: m.haut, bas: m.bas, x: garde ? .77 : .5, y: garde ? .5 : .66, de: de };
    return face ? S.Lancer.adverse(m.r, b) : S.Lancer.monter(m.r, Object.assign(b, { jeter: g => { S.gesteDes = g; jouer(m, { type: 'roll' }); } }));
  }
  // ce que ce tir change, dit à celui qui regarde l'écran. '' : rien de décisif.
  function enjeu(m, p, kind) {
    const st = m.g.state, o = 1 - p, moi = m.duo || p === m.moi, nom = m.noms[p];
    if (kind !== 'shootout') {
      const e = st.score[p] - st.score[o];
      return e === 0 ? (moi ? 'Marque et tu passes devant !' : 'Un but, et ' + nom + ' passe devant.') : e === -1 ? (moi ? 'Marque et tu égalises !' : 'Un but, et ' + nom + ' égalise.') : '';
    }
    const T = st.shootout.shots, n = T[p].length + 1, a = T[p].filter(Boolean).length, b = T[o].filter(Boolean).length;
    if (T[o].length !== n || n < 5) return '';
    return a === b ? (moi ? 'Marque et tu gagnes !' : 'Un but, et ' + nom + ' gagne.') : a + 1 === b ? (moi ? 'Marque, sinon c\'est perdu !' : 'Sans but, tu gagnes.') : '';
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
      try { await porte(m); await evenement(m, evs[i], i, evs); vivant(m); }
      catch (e) { if (e === STOP) return; console.error('SHUKIK, événement ' + evs[i].type, e); }
      if (m !== cur || m.fini) return;
    }
    m.occupe = false; FX.elan(1); vitesse(m);
    try { await suite(m); } catch (e) {
      if (e === STOP) return;
      console.error('SHUKIK, suite', e);
    }
  }

  // la balle est devant un but : le cadre de la SHUKIK-ZONE bat, des traits d'encre bordent l'écran
  function tendre(m, p) { if (m.tendu === p) return; m.tendu = p; m.r.classList.toggle('tendu', p >= 0); scene('tension', p); }

  function attendre(m) {
    const nom = m.noms[1 - m.moi]; viderPanneau(m);
    dire(m, nom + ' réfléchit', m.poss !== m.moi ? m.raison || nom + ' a la balle.' : 'Tu as la balle.');
  }

  async function suite(m) {
    await porte(m);
    const L = m.g.legal(), st = m.g.state, p = L.player;
    m.L = L; m.sel = null; recaler(m); exciter(L.phase === 'save' ? .8 : st.half > 2 || G.isZone(st.ball, st.possession) ? .6 : .2);
    if (L.phase === 'turn') tendre(m, G.isZone(st.ball, st.possession) ? st.possession : -1);
    if (L.phase === 'over') return terminer(m);
    if (L.phase === 'halftime') {
      const v = await ecran(m, 'm-mitemps', f => {
        f.appendChild($('h2', '', 'Mi-temps')); grandScore(m, f); bilan(m, f);
        f.appendChild($('p', 'm-sous', 'Toutes les cartes sont remélangées. ' + m.noms[1 - st.starter] + ' engage la 2e mi-temps.'));
      }, [{ t: '2e mi-temps', v: 'ok' }]);
      vivant(m); if (m.duo) { m.vue = null; rendreMain(m); }
      return v && derouler(m, m.g.act({ type: 'continue' }));
    }
    if (m.net && m.nb < m.net.reprise) return coupRecu(m, m.net.coup(m.nb));
    if (m.rejoue) finReprise(m);
    if (!m.duo && p !== m.moi) return autre(m, L);
    if (m.duo && L.phase !== 'dice' && m.vue !== p) { await passage(m, p, m.dernier); rendreMain(m); }
    if (m.duo && L.phase !== 'save' && st.half < 3) await camera(m, p);
    vivant(m);

    m.attente = true; m.phase = L.phase; m.r.dataset.etat = 'attente'; m.r.dataset.phase = L.phase;
    viderPanneau(m); placer(m);
    if (L.phase === 'turn') { panneau(m); aides(m); }
    else if (L.phase === 'save') parade(m, L);
    else if (L.phase === 'corner') {
      const k = L.actions.map(a => ({ row: G.goalRow(p), lane: a.lane }));
      dire(m, 'Corner pour toi', 'De quel côté poses-tu la balle ?');
      [-1, 1].forEach(c => m.q.actions.appendChild(bouton(c < 0 ? 'À gauche' : 'À droite', c < 0 ? 'g' : 'd', () => jouer(m, { type: 'corner', lane: aile(m, c) }), { a: 'corner', cote: c })));
      scene('setTargets', k, t => { if (m === cur && m.attente) jouer(m, { type: 'corner', lane: t.lane }); });
    } else if (L.phase === 'dice') {
      const kind = L.dice.kind, so = kind === 'shootout', toi = m.duo ? m.noms[p] + ', ' : '';
      if (L.dice.attack) { // le tireur a lancé : au gardien
        if (!m.calc) caseDes(m, L.dice).tireur();
        dire(m, m.duo ? toi + 'arrête ce tir !' : 'Arrête ce tir !', defi(L.dice, true));
      } else {
        const e = m.enjeu = enjeu(m, p, kind), regle = 'Fais plus que le gardien. ' + (kind === 'freekick' ? 'Égalité : corner.' : 'Ton plus haut dé compte, un double s\'additionne.');
        dire(m, m.duo ? toi + 'à toi de tirer' : e || 'À toi de tirer', m.duo && e ? e + ' Fais plus que le gardien.' : regle);
        if (so) tableauTirs(m, p);
      }
      m.lanceur = main(m, L);
    }
    if (clavier) { const b = m.q.actions.querySelector('button') || m.r.querySelector('.m-lancer'); if (b && L.phase !== 'turn') b.focus({ preventScroll: true }); }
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

  // l'adversaire joue : l'ordinateur choisit, ou l'autre téléphone envoie son coup
  async function autre(m, L) {
    const p = L.player, nom = m.noms[p];
    let a = null;
    if (m.cpu) { try { a = S.ai(m.g); } catch (e) { console.error('SHUKIK, ordinateur', e); a = L.actions[0]; } }
    attendre(m); placer(m);
    if (L.phase === 'dice') {
      if (L.dice.attack) { if (!m.calc) caseDes(m, L.dice).tireur(); dire(m, nom + ' garde le but', defi(L.dice, false, nom)); }
      else { m.enjeu = enjeu(m, p, L.dice.kind); dire(m, nom + (L.dice.kind === 'freekick' ? ' lance son dé' : ' lance ses dés'), m.enjeu || 'Ensuite, à toi de lancer pour arrêter le tir.'); if (L.dice.kind === 'shootout') tableauTirs(m, p); }
      const h = m.lanceur = main(m, L, true), vu = FX.wait(1250);
      if (m.net) a = await m.net.attendre(m.nb);
      await vu; await porte(m); S.gesteDes = h.lancer();
      return m.net ? coupRecu(m, a) : derouler(m, m.g.act(a));
    }
    if (L.phase === 'save') dire(m, nom + ' plonge...', '');
    if (m.net) {
      a = await m.net.attendre(m.nb); await porte(m);
      return coupRecu(m, a);
    }
    await FX.wait(a.type === 'discard' || a.type === 'pass' ? 260 + Math.random() * 160 : 500 + Math.random() * 400);
    await porte(m);
    return derouler(m, m.g.act(a));
  }

  /* ---------- à deux téléphones ---------- */
  function coupRecu(m, a) {
    let evs; try { evs = m.g.act(a); } catch (e) { console.error('SHUKIK, coup reçu refusé', e); return decale(m); }
    m.nb++; return derouler(m, evs);
  }
  async function decale(m) { // jamais vu en test : versions du jeu différentes
    if (m.rejoue) finReprise(m);
    await ecran(m, 'm-mitemps', f => f.append($('h2', '', 'Match coupé'), $('p', 'm-sous', 'Vos deux téléphones ne sont plus d\'accord. Rechargez la page tous les deux, puis refaites un salon.')), [{ t: 'Accueil', v: 'ok' }]);
    vivant(m); quit();
  }
  // page rechargée ou invité revenu : on rejoue le journal sans animation, puis on montre l'état présent
  function finReprise(m) {
    m.rejoue = false; turbo = false; FX.turbo = false; m.r.classList.remove('reprise');
    const st = m.g.state;
    scene('reset', { row: st.ball.row, lane: st.ball.lane }); scene('setPossession', st.possession); m.tendu = null;
  }
  function reseau(m, v) {
    if (!m || !m.net || m.fini) return;
    const a = v && v.autre, nom = m.noms[1 - m.moi];
    if (a && a.parti && !m.parti) {
      m.parti = true;
      if (m.pause && m.reprendre) m.reprendre();
      ecran(m, 'm-mitemps', f => f.append($('h2', '', 'Fin du match'), $('p', 'm-sous', nom + ' a quitté la partie.')), [{ t: 'Accueil', v: 'ok' }]).then(() => { if (m === cur && !m.fini) quit(); });
      return;
    }
    const t = !v ? '' : !v.relie ? 'Connexion perdue, on réessaie...' : a && !a.la ? nom + ' ne répond plus. On l\'attend, le match est gardé.' : a && a.pause ? nom + ' est en pause.' : '';
    if (m.q.reseau.textContent !== typo(t)) { poser(m.q.reseau, t); m.q.reseau.hidden = !t; }
  }

  function parade(m, L) {
    const vus = {}, e = $('div', 'm-parade'); m.r.dataset.phase = 'save';
    dire(m, m.noms[1 - L.player] + ' tire !', 'Choisis ta parade.');
    e.appendChild($('h2', '', m.noms[1 - L.player] + ' tire !'));
    const z = $('div', 'm-gants'), ne = performance.now(), types = L.actions.map(a => a.use).filter((x, i, l) => l.indexOf(x) === i);
    e.appendChild($('p', 'm-ordre', types.length > 1 ? 'Touche une carte pour l\'empêcher !' : types[0] === 'save' ? 'Touche ta carte pour l\'arrêter !' : 'Touche ta carte pour la détourner !'));
    L.actions.forEach(a => {
      const c = m.g.cardById(L.player, a.card); if (vus[c.type]) return; vus[c.type] = 1;
      const b = $('button', 'm-gant ' + c.type); b.type = 'button'; b.dataset.a = 'play'; b.dataset.id = c.id;
      const i = $('img'); i.src = S.cardImg(c.type); i.alt = '';
      b.append(i, $('b', '', c.type === 'arret' ? 'Arrêt' : 'Corner'), $('span', '', c.type === 'arret' ? 'Tu gardes la balle' : 'Détournée, elle reste à ' + m.noms[1 - L.player]));
      b.onclick = () => { if (!m.attente || (!turbo && performance.now() - ne < 500)) return; /* l'appui qui accélérait le tir ne choisit pas la parade */ const im = rect(i); m.lache = { left: im.left, top: im.top, width: im.width, height: im.height }; e.remove(); m.parade = null; jouer(m, { type: 'play', card: a.card }); };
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
    if (m.net) m.net.jouer(m.nb++, action);
    if (el) m.lache = boite(el);
    m.attente = false; m.L = null; m.raison = ''; m.q.aide.hidden = true; if (m.phase === 'save') { if (m.parade) m.parade.remove(); m.parade = null; scene('setInsets', { top: m.haut, bottom: m.bas }); }
    scene('clearTargets'); viderPanneau(m); dire(m, '', ''); if (el) placer(m);
    derouler(m, evs);
  }

  function terminer(m) {
    const st = m.g.state, r = {
      players: m.opt.players, score: st.score.slice(), winner: st.winner, stats: st.stats, options: m.opt,
      shootout: st.shootout ? [0, 1].map(p => st.shootout.shots[p].filter(Boolean).length) : null,
      buts: m.buts, decor: S.Scene ? S.Scene.decor(st.winner) : ''
    };
    fermer(m); scene('setMode', 'menu');
    exciter(0);
    if (S.Menus && S.Menus.showResult) return S.Menus.showResult(r);
    if (S.Match.onResult) S.Match.onResult(r);
  }

  /* ---------- pause ---------- */
  // tout s'arrête sur place : animations, 3D, sons, voix. En ligne, l'autre téléphone n'est pas figé, il est prévenu.
  function figer(m, b) {
    FX.geler(b); scene('geler', b); m.r.classList.toggle('fige', b);
    try { S.Audio && S.Audio.geler && S.Audio.geler(b); } catch (e) { /* son facultatif */ }
    if (m.net && S.Reseau.pause) S.Reseau.pause(b);
  }
  function pause(m) {
    if (!m || m.pause || m.fini) return;
    son('tap'); let libre; m.pause = new Promise(r => { libre = r; }); figer(m, true);
    const avant = document.activeElement, e = $('div', 'm-ecran m-menu'); e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Pause');
    const f = $('div', 'm-fiche'); f.appendChild($('h2', '', 'Pause'));
    const reprendre = m.reprendre = () => { e.remove(); m.reprendre = null; m.pause = null; figer(m, false); if (!m.occupe) vitesse(m); libre(); if (avant && avant.isConnected) avant.focus({ preventScroll: true }); };
    const z = $('div', 'm-choix');
    const vit = () => 'Vitesse x' + (m.rapide ? 2 : 1);
    z.append(bouton('Reprendre', '', reprendre, { choix: 'reprendre' }));
    z.append(bouton('Règles', 'blanc', () => { try { S.Rules && S.Rules.open(); } catch (x) { console.warn(x); } }, { choix: 'regles' }));
    const duo = $('div', 'm-duo');
    duo.append(bouton(vit(), 'noir', b => { m.rapide = !m.rapide; ecrire('vitesse', m.rapide ? '2' : '1'); b.firstChild.textContent = typo(vit()); vitesse(m); }, { choix: 'vitesse' }));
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
    if (m.rejoue) { m.rejoue = false; turbo = FX.turbo = false; }
    tendre(m, -1); m.fini = true; m.attente = false; FX.vider(); figer(m, false); FX.elan(1); scene('clearTargets');
    const h = document.getElementById('hud'); if (h) h.textContent = '';
    if (cur === m) { cur = null; S.Match.game = null; }
  }
  function quit() {
    if (!cur) return;
    const ligne = cur.net;
    fermer(cur); scene('setMode', 'menu'); if (ligne) S.Reseau.quitter();
    try { S.Audio && S.Audio.ambience('menu'); } catch (e) { /* facultatif */ }
    try { S.Menus && S.Menus.show('accueil'); } catch (e) { console.warn(e); }
  }

  /* ---------- départ ---------- */
  function start(opt) {
    if (cur) fermer(cur);
    opt = opt || {}; opt.players = opt.players || [{ name: 'Joueur 1' }, { name: opt.mode === 'duo' ? 'Joueur 2' : 'Ordinateur' }];
    const noms = opt.players.map((j, i) => String(j.name || 'Joueur ' + (i + 1)).trim().slice(0, 14) || 'Joueur ' + (i + 1));
    const m = cur = {
      opt: opt, noms: noms, cpu: opt.mode !== 'duo' && !opt.net, duo: opt.mode === 'duo', net: opt.net || null, nb: 0, rejoue: !!(opt.net && opt.net.reprise),
      moi: opt.mode === 'duo' ? null : opt.net ? opt.net.moi : 0, // ma place, null si on se passe le téléphone
      g: S.createGame({ names: noms, format: opt.format, seed: opt.seed, starter: opt.starter }),
      vue: null, camera: null, mains: [[], []], cartes: new Map(), neuf: null, sel: null, L: null, attente: false, occupe: false, pause: null, ecran: null,
      sabot: 0, total: 0, half: 1, extra: 0, poss: 0, score: [0, 0], buts: [], jaune: [0, 0], rouge: [false, false], tirs: [[], []], dernier: '', rapide: lire('vitesse', '1') === '2', fini: false
    };
    S.Match.game = m.g;
    Object.keys(S.CARDS).concat('back').forEach(t => { const i = new Image(); i.src = S.cardImg(t); });
    construire(m); vitesse(m);
    scene('joueurs', m.opt.players.map(p => p.avatar)); scene('setMode', 'match'); scene('reset', { row: 0, lane: 0 }); mesurer(m); camera(m, m.moi || 0);
    if (m.rejoue) { turbo = FX.turbo = true; m.r.classList.add('reprise'); }
    try { S.Audio && S.Audio.ambience('match'); } catch (e) { /* facultatif */ }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => mesurer(m));
    setTimeout(() => { if (m === cur && S.Arbitre) S.Arbitre.prechargerTout(); }, 1200); S.Audio && S.Audio.preparerVoix && S.Audio.preparerVoix(); // après l'ouverture du match, pour ne rien ralentir
    derouler(m, m.g.start());
  }

  /* ---------- entrées globales ---------- */
  if (S.Reseau) S.Reseau.ecouter(v => reseau(cur, v));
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
