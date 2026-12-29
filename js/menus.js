/* =====================================================================
   SHUKIK : écrans du menu (accueil, joueurs, face à face, résultat).
   S.Menus.show('accueil'|'joueurs'|'face'|'salon'|'aucun', data)
   show('joueurs', { invite: true, code }) : arrivée par un lien de salon
   S.Menus.showResult({players, score, shootout, winner, stats, options})
   ===================================================================== */
(function (S) {
  'use strict';

  const CLE = 'shukik.menus', NOM_MAX = 12;
  const PRENOMS = {
    f: ['Léa', 'Inès', 'Aya', 'Jade', 'Maud', 'Nina', 'Salomé', 'Fanta', 'Clara', 'Yuna', 'Lina', 'Manon'],
    m: ['Hugo', 'Malik', 'Noé', 'Ilyes', 'Kenji', 'Théo', 'Bakary', 'Lucas', 'Sacha', 'Rayan', 'Tom', 'Elio']
  };
  const EQUIPES = ['Blancs', 'Bleus'];
  const racine = function () { return document.getElementById('menus'); };
  const son = function (n) { try { S.Audio && S.Audio.play && S.Audio.play(n); } catch (e) { /* son indisponible */ } };
  const scene = function (m) { try { S.Scene && S.Scene.setMode && S.Scene.setMode(m); } catch (e) { /* scène indisponible */ } };
  const ambiance = function (m) { try { S.Audio && S.Audio.ambience && S.Audio.ambience(m); } catch (e) { /* son indisponible */ } };
  const pioche = function (t) { return t[Math.floor(Math.random() * t.length)]; };
  let ecran = 'aucun', uid = 0, adversaire = null, actif = 0;

  /* ---------- petits outils ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      const v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'html') el.innerHTML = v; // uniquement du SVG ou du texte fixe
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i];
      if (c == null || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (n) { if (n) el.append(n); });
    }
    return el;
  }
  const ICO = {
    musique: '<path d="M9 5L20 2V15.5A3.6 3.6 0 1 1 17.400 12V6.800L11.600 8.400V18.500A3.6 3.6 0 1 1 9 15Z"/>',
    effets: '<path d="M3 9H7L12 4V20L7 15H3Z"/><path d="M15 8.5Q17.5 12 15 15.5M18 5.5Q22.5 12 18 18.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/>',
    voix: '<path d="M12 2A3.700 3.700 0 0 1 15.700 5.700V11A3.700 3.700 0 0 1 8.300 11V5.700A3.700 3.700 0 0 1 12 2Z"/><path d="M5 10.500Q5 17 12 17Q19 17 19 10.500M12 17V21.500M8 21.500H16" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="square"/>',
    gauche: '<path d="M16 3L6 12L16 21L13 12Z"/>',
    droite: '<path d="M8 3L18 12L8 21L11 12Z"/>',
    de: '<path fill-rule="evenodd" d="M5 3H21L19 21H3ZM8.6 6.4a1.8 1.8 0 1 0 .1 0ZM16.4 6.4a1.8 1.8 0 1 0 .1 0ZM12.1 10.2a1.8 1.8 0 1 0 .1 0ZM7.6 14a1.8 1.8 0 1 0 .1 0ZM15.4 14a1.8 1.8 0 1 0 .1 0Z"/>'
  };
  const icone = function (n) { return '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false">' + ICO[n] + '</svg>'; };
  const avatar = function (cfg, opt) { return S.Avatar ? S.Avatar.img(cfg, opt) : ''; };

  /* lettrage HUKIK : lames obliques, coupées par la même fente que le S */
  function lettrage() {
    const id = 'fente' + (++uid);
    const H = 'M0 118L4 8L30 -4V41L49 35V6L75 -6V88L49 98V60L30 66V104Z';
    const U = 'M0 8L26 -4V70Q27 77 34 75L45 71V6L71 -6V82L36 97Q0 107 0 74Z';
    const K = function (l) { return 'M0 118L4 8L30 -4V36L' + (62 + l) + ' ' + (-12 - l * .32) + 'L52 47L82 104L50 90L30 60V104Z'; };
    const I = 'M0 108L4 8L30 -4V94Z';
    const g = function (x, d) { return '<path transform="translate(' + x + ' 0)" d="' + d + '"/>'; };
    return '<svg class="mot" viewBox="-26 -50 470 178" aria-hidden="true" focusable="false"><mask id="' + id + '" maskUnits="userSpaceOnUse" x="-60" y="-60" width="560" height="200"><rect x="-60" y="-60" width="560" height="200" fill="#fff"/>' +
      '<path d="M-40 84Q180 62 470 -8L470 -12Q180 54 -40 84Z" fill="#000"/></mask>' +
      '<g mask="url(#' + id + ')"><g transform="skewX(-12)" fill="currentColor">' + g(8, H) + g(97, U) + g(183, K(16)) + g(274, I) + g(318, K(92)) + '</g></g></svg>';
  }
  function titre() {
    return h('h1', { class: 'marque', 'aria-label': 'Shukik' },
      h('img', { src: 'assets/img/logo.png', alt: '', width: 640, height: 686 }), h('span', { html: lettrage() }));
  }
  function carte(type, cls) {
    return h('img', { class: 'carte ' + (cls || ''), src: S.cardImg ? S.cardImg(type) : 'assets/cards/' + type + '.jpg', alt: '', width: 480, height: 691 });
  }
  /* musique, effets, voix : trois boutons, chacun garde son réglage d'une visite à l'autre */
  function boutonsSon() {
    const g = h('div', { class: 'sons', role: 'group', 'aria-label': 'Sons' });
    [['musique', 'la musique'], ['effets', 'les effets'], ['voix', 'les voix']].forEach(function (c) {
      const b = h('button', { class: 'rond', type: 'button', 'data-son': c[0], onclick: function () {
        const oui = !(S.Audio && S.Audio.actif(c[0]));
        if (S.Audio) S.Audio.regler(c[0], oui);
        maj(); if (oui && c[0] === 'voix') S.Audio.dire('envoi'); else son('tap');
      } });
      function maj() {
        const oui = !S.Audio || S.Audio.actif(c[0]);
        b.innerHTML = icone(c[0]); b.classList.toggle('coupe', !oui); b.setAttribute('aria-pressed', oui);
        b.setAttribute('aria-label', (oui ? 'Couper ' : 'Activer ') + c[1]); b.title = b.getAttribute('aria-label');
      }
      maj(); g.append(b);
    });
    return g;
  }
  function poser(nom, section, opt) {
    const r = racine();
    ecran = nom;
    r.replaceChildren(section);
    r.scrollTop = 0;
    const cible = section.querySelector('[data-focus]') || section.querySelector('h1,h2');
    if (cible) {
      if (!cible.matches('button,input')) cible.setAttribute('tabindex', '-1');
      if (!opt || !opt.sansFocus) try { cible.focus({ preventScroll: true }); } catch (e) { /* rien */ }
    }
  }

  /* ---------- choix mémorisés ---------- */
  function propre(cfg, genre) { // un avatar relu du stockage doit rester un objet simple et connu
    if (!cfg || typeof cfg !== 'object' || !S.Avatar) return null;
    return S.Avatar.propre(Object.assign({}, cfg, { genre: genre }));
  }
  const nomPropre = function (n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').replace(/^ /, '').slice(0, NOM_MAX); };
  const preset = function (g, i) { return S.Avatar ? S.Avatar.presets(g)[i] : { genre: g }; };
  const choix = (function () {
    const d = { mode: 'cpu', format: Object.keys(S.MATCH.formats)[0], joueurs: [{ genre: 'f', nom: '', avatar: preset('f', 0) }, { genre: 'm', nom: '', avatar: preset('m', 0) }] };
    try {
      const m = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (m) {
        if (['duo', 'cpu', 'ligne'].indexOf(m.mode) >= 0) d.mode = m.mode;
        if (S.MATCH.formats[m.format]) d.format = m.format;
        [0, 1].forEach(function (i) {
          const j = m.joueurs && m.joueurs[i]; if (!j) return;
          const g = j.genre === 'm' ? 'm' : 'f';
          d.joueurs[i] = { genre: g, nom: nomPropre(j.nom), avatar: propre(j.avatar, g) || preset(g, 0) };
        });
      }
    } catch (e) { /* stockage indisponible */ }
    return d;
  })();
  function memoriser() { try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) { /* stockage indisponible */ } }

  function tirerAdversaire() {
    const moi = choix.joueurs[0], g = Math.random() < .5 ? 'f' : 'm';
    let a;
    a = S.Avatar.random(g, moi.avatar.coupe);
    const libres = PRENOMS[g].filter(function (p) { return p.toLowerCase() !== moi.nom.trim().toLowerCase(); });
    return { genre: g, nom: pioche(libres), avatar: a };
  }
  function optionsMatch() {
    if (choix.mode === 'cpu' && !adversaire) adversaire = tirerAdversaire();
    const deux = choix.mode === 'cpu' ? adversaire : choix.joueurs[1];
    return { mode: choix.mode, format: choix.format, players: [choix.joueurs[0], deux].map(function (j, i) {
      return { name: j.nom.trim() || 'Joueur ' + (i + 1), avatar: j.avatar };
    }) };
  }

  /* ---------- 1. accueil ---------- */
  function accueil() {
    const eventail = h('div', { class: 'eventail', 'aria-hidden': 'true' });
    ['move3', 'inter2', 'tir', 'arret', 'horsjeu'].forEach(function (t, i) { eventail.append(h('div', { style: '--i:' + (i - 2) }, carte(t))); });
    poser('accueil', h('section', { class: 'ecran acc' },
      h('div', { class: 'acc-art art', 'aria-hidden': 'true' }, h('img', { src: 'assets/img/art-tir.jpg', alt: '', width: 800, height: 1206 })),
      h('div', { class: 'acc-haut' }, titre(), h('p', { text: 'Le match de foot qui se joue aux cartes.' })),
      eventail,
      h('div', { class: 'acc-bas' },
        h('button', { class: 'btn jouer', type: 'button', text: 'Jouer', 'data-focus': true, onclick: function () { son('tap'); show('joueurs'); } }),
        h('button', { class: 'btn blanc', type: 'button', text: 'Règles du jeu', onclick: function () { son('tap'); S.Rules && S.Rules.open(); } })),
      h('div', { class: 'acc-son' }, boutonsSon())), { sansFocus: true });
  }

  /* ---------- 2. joueurs ---------- */
  function radios(o) { // groupe de boutons radio natifs habillés
    const nom = 'r' + (++uid);
    const g = h('fieldset', { class: 'radios ' + (o.cls || '') }, h('legend', { class: 'sr', text: o.legende }));
    o.options.forEach(function (x) {
      const i = h('input', { type: 'radio', name: nom, value: x.v, 'aria-label': x.aria || null });
      i.checked = x.v === o.valeur;
      i.addEventListener('change', function () { son('tap'); o.change(x.v); });
      const l = h('label', {}, i);
      l.append(x.html ? h('span', { html: x.html }) : h('span', { text: x.t }));
      g.append(l);
    });
    g.choisir = function (v) { g.querySelectorAll('input').forEach(function (i) { i.checked = i.value === String(v); }); };
    return g;
  }

  function fiche(i, onNom, team) { // réglages d'un joueur ; team : couleur portée, celle de l'indice par défaut
    if (team == null) team = i;
    const j = choix.joueurs[i], base = j.genre;
    const box = h('div', { class: 'fiche equipe' + team });
    const portrait = h('div', { class: 'portrait' }), vignettes = h('div', { class: 'vignettes' });
    let radiosV = null;
    const presets = function () { return S.Avatar.presets(j.genre); };
    const indice = function () { const c = S.Avatar.cle(j.avatar); return presets().findIndex(function (p) { return S.Avatar.cle(p) === c; }); };
    function dessiner(anime) {
      portrait.innerHTML = avatar(j.avatar, { team: team });
      if (anime) { portrait.classList.remove('saute'); void portrait.offsetWidth; portrait.classList.add('saute'); }
      if (radiosV) {
        radiosV.choisir(indice());
        const c = radiosV.querySelector('input:checked');
        if (c) { const l = c.parentNode; vignettes.scrollTo({ left: l.offsetLeft - vignettes.clientWidth / 2 + l.offsetWidth / 2, behavior: anime ? 'smooth' : 'auto' }); }
      }
      memoriser(); onNom && onNom();
    }
    function remplir() {
      radiosV = radios({ cls: 'mini', legende: 'Avatar du joueur ' + (i + 1), valeur: String(indice()),
        options: presets().map(function (p, k) { return { v: String(k), aria: 'Avatar ' + (k + 1), html: avatar(p, { team: team, cadre: 'visage' }) }; }),
        change: function (v) { j.avatar = presets()[+v]; dessiner(true); } });
      vignettes.replaceChildren(radiosV);
    }
    function decaler(d) { const l = presets(), k = indice(); son('tap'); j.avatar = l[(k < 0 ? 0 : k + d + l.length) % l.length]; dessiner(true); }

    const champ = h('input', { class: 'prenom', type: 'text', maxlength: NOM_MAX, placeholder: 'Joueur ' + (i + 1), autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Prénom du joueur ' + (i + 1) });
    champ.value = j.nom;
    champ.addEventListener('input', function () { j.nom = nomPropre(champ.value); memoriser(); onNom && onNom(); });
    champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') champ.blur(); });

    let x0 = null;
    const cadre = h('div', { class: 'cadre' }, portrait,
      h('button', { class: 'fleche g', type: 'button', 'aria-label': 'Avatar précédent', html: icone('gauche'), onclick: function () { decaler(-1); } }),
      h('button', { class: 'fleche d', type: 'button', 'aria-label': 'Avatar suivant', html: icone('droite'), onclick: function () { decaler(1); } }),
      h('button', { class: 'hasard', type: 'button', 'aria-label': 'Avatar au hasard', title: 'Avatar au hasard', html: icone('de'), onclick: function () { son('des'); j.avatar = S.Avatar.random(j.genre, j.avatar.coupe); dessiner(true); } }));
    portrait.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
    addEventListener('pointerup', function fin(e) {
      if (!box.isConnected) { removeEventListener('pointerup', fin); return; }
      if (x0 != null && Math.abs(e.clientX - x0) > 36) decaler(e.clientX < x0 ? 1 : -1);
      x0 = null;
    });

    box.append(cadre, h('div', { class: 'reglages' },
      radios({ cls: 'genre', legende: 'Joueuse ou joueur', valeur: base, options: [{ v: 'f', t: 'Femme' }, { v: 'm', t: 'Homme' }], change: function (v) {
        if (v === j.genre) return; j.genre = v; j.avatar = preset(v, 0); remplir(); dessiner(true);
      } }), champ, vignettes));
    remplir(); dessiner(false);
    return box;
  }
  function ficheAdversaire() {
    const box = h('div', { class: 'fiche equipe1 adv' });
    const portrait = h('div', { class: 'portrait' }), nom = h('p', { class: 'adv-nom' });
    function maj() { portrait.innerHTML = avatar(adversaire.avatar, { team: 1 }); nom.textContent = adversaire.nom; }
    maj();
    box.append(h('div', { class: 'cadre' }, portrait), h('div', { class: 'reglages' }, nom, h('p', { text: 'L’ordinateur joue les bleus.' }),
      h('button', { class: 'btn noir petit', type: 'button', text: 'Changer d’adversaire', onclick: function () { son('des'); adversaire = tirerAdversaire(); maj(); } })));
    return box;
  }

  function ficheEnLigne() {
    return h('div', { class: 'fiche equipe1 adv ligne' }, h('div', { class: 'cadre' }), h('div', { class: 'reglages' }, h('p', { class: 'adv-nom', text: 'Et en face ?' }), h('p', { text: 'Crée un salon, envoie le lien. Ton adversaire l’ouvre et choisit son avatar.' })));
  }

  function joueurs(data) {
    if (data && data.invite) return invite(data.code || '');
    if (choix.mode === 'cpu') adversaire = tirerAdversaire();
    actif = 0;
    const F = S.MATCH.formats;
    const zone = h('div', { class: 'fiches' }), onglets = h('div', { class: 'onglets' }), aide = h('p', { class: 'aide' });
    const go = h('button', { class: 'btn', type: 'button', onclick: suite });
    const code = h('button', { class: 'btn noir petit', type: 'button', text: 'J’ai un code', onclick: function () { son('tap'); show('joueurs', { invite: true }); } });
    const large = matchMedia('(min-width: 760px)');
    let ro = null;

    function suite() {
      son('tap');
      if (choix.mode === 'duo' && actif === 0 && !large.matches) { choisir(1); return; }
      if (choix.mode === 'ligne') { ouvrirSalon(function () { return S.Reseau.creer(profil(), choix.format); }); return; }
      show('face', optionsMatch());
    }
    function texteBouton() { go.textContent = choix.mode === 'ligne' ? 'Créer un salon' : choix.mode === 'duo' && actif === 0 && !large.matches ? 'Au joueur 2' : 'Au match'; }
    function choisir(k) {
      actif = k; zone.dataset.actif = k; texteBouton();
      if (ro) ro.choisir(k);
    }
    function nomsOnglets() {
      if (!ro) return;
      ro.querySelectorAll('label > span').forEach(function (s, k) {
        s.innerHTML = '<i>' + avatar(choix.joueurs[k].avatar, { team: k, cadre: 'visage' }) + '</i>';
        s.append(h('b', { text: choix.joueurs[k].nom.trim() || 'Joueur ' + (k + 1) }));
      });
    }
    function rebatir() {
      const duo = choix.mode === 'duo'; ro = null; onglets.replaceChildren();
      if (duo) {
        ro = radios({ cls: 'qui', legende: 'Joueur à régler', valeur: '0', options: [{ v: '0', t: '' }, { v: '1', t: '' }], change: function (v) { choisir(+v); } });
        onglets.append(ro);
      } else if (choix.mode === 'cpu' && !adversaire) adversaire = tirerAdversaire();
      code.hidden = choix.mode !== 'ligne';
      zone.className = 'fiches ' + choix.mode;
      zone.replaceChildren(fiche(0, nomsOnglets), duo ? fiche(1, nomsOnglets) : choix.mode === 'ligne' ? ficheEnLigne() : ficheAdversaire());
      nomsOnglets(); choisir(0);
    }
    const majAide = function () { aide.replaceChildren(h('span', { text: F[choix.format].hint })); };
    if (large.addEventListener) large.addEventListener('change', texteBouton);
    rebatir(); majAide();
    poser('joueurs', h('section', { class: 'ecran jou' },
      h('header', { class: 'jou-tete' }, retour('accueil', 'Retour à l’accueil'), h('h1', { text: 'Qui joue ?' }), boutonsSon()),
      h('div', { class: 'jou-choix' },
        radios({ cls: 'seg', legende: 'Mode de jeu', valeur: choix.mode, options: [{ v: 'cpu', t: 'Ordinateur', aria: 'Contre l’ordinateur' }, { v: 'duo', t: 'Même écran', aria: 'À deux sur le même écran' }].concat(S.Reseau && S.Reseau.possible() ? [{ v: 'ligne', t: 'En ligne', aria: 'En ligne, chacun sur son téléphone' }] : []), change: function (v) { choix.mode = v; memoriser(); rebatir(); } }),
        radios({ cls: 'seg', legende: 'Durée du match', valeur: choix.format, options: Object.keys(F).map(function (k) { return { v: k, t: F[k].label.replace(/^Match (.)/, function (_, x) { return x.toUpperCase(); }) }; }), change: function (v) { choix.format = v; memoriser(); majAide(); } }),
        aide, onglets),
      zone,
      h('footer', { class: 'jou-pied' }, go, code)));
  }

  /* ---------- 2 bis. à deux téléphones ---------- */
  const profil = function () { const j = choix.joueurs[0]; return { name: j.nom.trim(), avatar: j.avatar }; };
  function oublierLien() { try { if (/[?&]salon=/.test(location.search)) history.replaceState(null, '', location.pathname); } catch (e) { /* facultatif */ } }

  function invite(code) { // l'invité choisit son nom et son avatar, puis entre dans le salon
    const msg = h('p', { class: 'sal-msg', role: 'status' }), zone = h('div', { class: 'fiches invite' });
    const champ = h('input', { class: 'sal-code', type: 'text', maxlength: 8, placeholder: 'CODE', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'Code du salon' });
    champ.value = code;
    champ.addEventListener('input', function () { champ.value = S.Reseau.propre(champ.value); msg.textContent = ''; });
    champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') entrer(); });
    function entrer() {
      son('tap'); const c = S.Reseau.propre(champ.value);
      if (!S.Reseau.valable(c)) { msg.textContent = 'Le code fait 6 lettres ou chiffres.'; champ.focus(); return; }
      ouvrirSalon(function () { return S.Reseau.rejoindre(c, profil()); });
    }
    zone.dataset.actif = 1; zone.append(fiche(0, null, 1));
    poser('joueurs', h('section', { class: 'ecran jou' },
      h('header', { class: 'jou-tete' }, retour('accueil', 'Retour à l’accueil'), h('h1', { text: 'À toi !' }), boutonsSon()),
      h('div', { class: 'jou-choix' }, h('label', { class: 'sal-champ' }, h('span', { text: 'Salon' }), champ), msg),
      zone, h('footer', { class: 'jou-pied' }, h('button', { class: 'btn', type: 'button', text: 'Rejoindre', onclick: entrer }))));
  }
  function ouvrirSalon(f) {
    let p; try { p = f(); } catch (e) { p = Promise.reject(e); }
    show('salon'); p.catch(function (e) { console.error('SHUKIK, salon', e); show('accueil'); });
  }

  let majSalon = null;
  function salon() {
    const v0 = S.Reseau.vue; if (!v0) { show('accueil'); return; }
    const hote = v0.moi === 0, lien = S.Reseau.lien();
    const place = function (i) { const a = h('div', { class: 'sal-av' }), n = h('b', {}); return { el: h('div', { class: 'sal-place p' + i }, a, n), a: a, n: n, cle: '' }; };
    const P = [place(0), place(1)], etat = h('p', { class: 'sal-etat', role: 'status' });
    const go = h('button', { class: 'btn', type: 'button', text: 'Coup d’envoi', onclick: function () { son('sifflet'); S.Reseau.pret(); } });
    const copier = h('button', { class: 'btn noir petit', type: 'button', text: 'Copier le lien', onclick: function () {
      son('tap'); const ok = function () { copier.textContent = 'Lien copié'; setTimeout(function () { copier.textContent = 'Copier le lien'; }, 1800); };
      const main = function () { const c = h('input', { value: lien, readonly: true }); document.body.append(c); c.select(); try { document.execCommand('copy'); ok(); } catch (e) { copier.textContent = 'Donne le code'; } c.remove(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lien).then(ok, main); else main();
    } });
    const envoyer = h('button', { class: 'btn', type: 'button', text: 'Envoyer le lien', onclick: function () {
      son('tap'); navigator.share({ title: 'Shukik', text: 'Viens m’affronter à Shukik !', url: lien }).catch(function () { /* partage annulé */ });
    } });
    const partage = h('div', { class: 'sal-partage' }, navigator.share ? envoyer : null, copier);
    const moi = profil();
    majSalon = function (v) {
      if (!v) return;
      const J = [null, null]; J[v.moi] = moi; J[1 - v.moi] = v.autre && !v.autre.parti ? v.autre : null;
      P.forEach(function (x, i) {
        const j = J[i], c = j ? JSON.stringify(j.avatar) : '';
        if (x.cle !== c || !x.fait) { x.cle = c; x.fait = true; x.a.innerHTML = j ? avatar(j.avatar, { team: i, cadre: 'visage' }) : ''; if (!j) x.a.append(h('i', { text: '?' })); }
        x.n.textContent = j ? j.name || 'Joueur ' + (i + 1) : 'En attente'; x.el.classList.toggle('vide', !j);
      });
      const a = J[1 - v.moi], attend = Date.now() - v.depuis > 14000;
      go.hidden = !hote || !a; go.disabled = v.veux; partage.hidden = !hote || !!a;
      etat.textContent = v.erreur === 'version' ? 'Vos deux jeux n’ont pas la même version. Rechargez la page tous les deux.'
        : v.erreur === 'plein' ? 'Ce salon est déjà pris. Demande un nouveau lien.'
        : !v.relie ? (attend ? 'Pas de connexion au salon. Vérifie ton réseau, ou essaie en 4G.' : 'Connexion au salon...')
        : v.autre && v.autre.parti ? v.autre.name + ' est parti.' + (hote ? '' : ' Demande un nouveau lien.')
        : a && !a.la ? a.name + ' a quitté l’écran. On l’attend.'
        : a ? (hote ? a.name + ' est là. À toi de siffler !' : a.name + ' va donner le coup d’envoi.')
        : hote ? 'Envoie le lien ou dicte le code. Ton salon reste ouvert.' : attend ? 'Personne dans ce salon pour l’instant. Vérifie le code, ou attends un peu.' : 'On cherche le salon...';
    };
    poser('salon', h('section', { class: 'ecran jou sal' },
      h('header', { class: 'jou-tete' }, h('button', { class: 'rond', type: 'button', 'data-retour': true, 'aria-label': 'Quitter le salon', html: icone('gauche'), onclick: function () { son('tap'); oublierLien(); S.Reseau.quitter(); show('joueurs', hote ? null : { invite: true, code: v0.code }); } }), h('h1', { text: 'Le salon' }), boutonsSon()),
      h('div', { class: 'sal-corps' },
        h('p', { class: 'sal-grand' }, h('span', { text: 'Code' }), h('strong', { text: v0.code, 'aria-label': v0.code.split('').join(' ') })),
        h('div', { class: 'sal-duel' }, P[0].el, P[1].el), etat, partage),
      h('footer', { class: 'jou-pied' }, go)));
    majSalon(v0);
  }
  let majRevanche = null;
  if (S.Reseau) S.Reseau.ecouter(function (v, sujet) {
    if (sujet === 'partie') { const p = S.Reseau.partie(); if (p) { oublierLien(); show('aucun'); S.Match.start(p); } return; }
    if (ecran === 'salon' && majSalon) majSalon(v);
    if (ecran === 'resultat' && majRevanche) majRevanche(v);
  });
  function retour(vers, label) {
    return h('button', { class: 'rond', type: 'button', 'data-retour': true, 'aria-label': label, html: icone('gauche'), onclick: function () { son('tap'); show(vers); } });
  }

  /* ---------- 3. face à face ---------- */
  function face(options) {
    options = options && options.players ? options : optionsMatch();
    const F = S.MATCH.formats[options.format] || {};
    const camp = function (i) {
      const p = options.players[i];
      return h('div', { class: 'camp camp' + i },
        h('div', { class: 'camp-fond' }, h('div', { class: 'traits' })),
        h('div', { class: 'camp-couche' }, h('div', { class: 'camp-qui', html: avatar(p.avatar, { team: i }) })),
        h('h2', { class: 'camp-nom', text: p.name }));
    };
    const msg = h('p', { class: 'face-msg', role: 'status' });
    const go = h('button', { class: 'btn', type: 'button', text: 'Coup d’envoi', 'data-focus': true, onclick: function () {
      son('sifflet');
      if (S.Match && S.Match.start) { show('aucun'); S.Match.start(options); } else msg.textContent = 'Le match n’est pas encore chargé. Réessaie dans un instant.';
    } });
    poser('face', h('section', { class: 'ecran face', 'aria-label': options.players[0].name + ' contre ' + options.players[1].name },
      camp(0), camp(1),
      h('div', { class: 'vs', 'aria-hidden': 'true', html: '<svg viewBox="0 0 220 180"><path d="M8 150L30 96L4 74L48 66L44 22L84 46L118 4L130 44L196 20L170 64L216 78L176 102L198 152L146 134L118 176L94 140L48 168L52 130Z"/><g transform="skewX(-10)"><path class="l" d="M58 52L88 44L98 100L128 34L154 26L112 132L84 140Z"/><path class="l" d="M208 34L200 60L172 68L170 78L196 72Q204 72 202 82L196 112Q193 122 184 124L136 138L142 112L170 104L172 94L148 100Q138 101 141 90L148 62Q150 53 160 49Z"/></g></svg>' }),
      h('div', { class: 'face-haut' }, retour('joueurs', 'Revenir au choix des joueurs')),
      h('div', { class: 'face-bas' }, h('p', { class: 'face-info', text: (F.label || 'Match') + (options.mode === 'duo' ? ', à deux' : ', contre l’ordinateur') }), go, msg)), { sansFocus: false });
  }

  /* séries gardées sur ce téléphone : contre l'ordinateur, à deux, en ligne, chacune à part */
  function compter(opt, w, noms) {
    const CS = 'shukik.series'; let t = {}; try { t = JSON.parse(localStorage.getItem(CS) || '{}') || {}; } catch (e) { /* stockage indisponible */ }
    const garder = function () { try { localStorage.setItem(CS, JSON.stringify(t)); } catch (e) { /* stockage indisponible */ } };
    if (!opt.net && opt.mode !== 'duo') {
      const s = t.cpu || (t.cpu = { n: 0, max: 0 }), avant = s.n, max = s.max; s.n = w === 0 ? s.n + 1 : 0; s.max = Math.max(max, s.n); garder();
      return { bouton: w === 0 ? 'Rejouer' : 'Revanche', texte: w ? (avant > 1 ? 'Ta série s’arrête à ' + avant + ' victoires.' : max > 1 ? 'Ton record : ' + max + ' victoires de suite.' : '') :
        !max ? 'Ta première victoire contre l’ordinateur !' : s.n < 2 ? (max > 1 ? 'Ton record : ' + max + ' victoires de suite.' : '') : s.n + ' victoires de suite' + (s.n > max ? ', ton record !' : '. Ton record : ' + s.max + '.') };
    }
    const moi = opt.net ? opt.net.moi : 0, cle = (opt.net ? 'ligne|' : 'duo|') + noms[moi] + '|' + noms[1 - moi], p = t.paires || (t.paires = {}), d = p[cle] || [0, 0, null], id = opt.net ? opt.seed : null;
    if (id == null || d[2] !== id) { d[w === moi ? 0 : 1]++; d[2] = id; } // page rechargée : le même match ne compte qu'une fois
    delete p[cle]; p[cle] = d; const l = Object.keys(p); if (l.length > 30) delete p[l[0]]; garder();
    const a = d[moi ? 1 : 0], b = d[moi ? 0 : 1];
    return { bouton: a === b ? 'La belle' : 'Revanche', texte: a + b > 1 ? 'Vos matchs : ' + noms[0] + ' ' + a + ' - ' + b + ' ' + noms[1] : '' };
  }
  const COUPE = '<svg viewBox="0 0 120 170" aria-hidden="true" focusable="false"><g stroke="#0a0a0c" stroke-width="6" stroke-linejoin="round"><path d="M26 24H8Q4 66 40 78L42 66Q20 58 21 37H27ZM94 24H112Q116 66 80 78L78 66Q100 58 99 37H93Z" fill="#d99a12"/><path d="M50 92H70L74 126H46Z" fill="#d99a12"/><path d="M22 10H98Q100 96 60 100Q20 96 22 10Z" fill="#ffd338"/><path d="M36 126H84L92 160H28Z" fill="#1a49b6"/></g><path d="M34 18H48Q46 66 58 90Q34 78 34 18Z" fill="#fff3b0"/><path d="M80 18H90Q90 66 72 86Q82 60 80 18Z" fill="#e8a91c"/><path d="M40 138H80" stroke="#fff" stroke-width="5"/></svg>';

  /* ---------- 4. résultat ---------- */
  function showResult(r) {
    r = r || {}; scene('off');
    const opt = r.options || {}, J = r.players || opt.players || [{ name: 'Joueur 1' }, { name: 'Joueur 2' }];
    const sc = r.score || [0, 0], st = r.stats || {};
    let tab = r.shootout;
    if (tab && !Array.isArray(tab)) tab = tab.tally || (tab.shots && tab.shots.map(function (s) { return s.filter(Boolean).length; })) || null;
    const w = r.winner != null ? r.winner : (sc[0] === sc[1] && tab ? (tab[0] > tab[1] ? 0 : 1) : (sc[0] >= sc[1] ? 0 : 1)), l = 1 - w;
    const nom = function (i) { return J[i].name || 'Joueur ' + (i + 1); };
    const avt = function (i) { return J[i].avatar || (opt.players && opt.players[i] && opt.players[i].avatar) || {}; };
    const ligne = !!opt.net, perdu = ligne ? w !== opt.net.moi : opt.mode === 'cpu' && w === 1;

    const suivi = compter(opt, w, [nom(0), nom(1)]), FACON = { penalty: 'penalty', freekick: 'coup franc' }, buts = r.buts || [];
    const deCamp = function (p) { return h('p', { text: buts.filter(function (b) { return b.p === p; }).map(function (b) { return b.min + ' ' + (FACON[b.how] || 'tir'); }).join(', ') }); };
    const lignes = [['Tirs', 'shots'], ['Parades', 'saves'], ['Ballons repris', 'steals'], ['Fautes', 'fouls']].filter(function (x) { return Array.isArray(st[x[1]]); }).map(function (x) {
      const a = +st[x[1]][0] || 0, b = +st[x[1]][1] || 0, m = Math.max(a, b, 1);
      return h('tr', {},
        h('td', {}, h('span', { class: 'barre b0', style: '--v:' + a / m }), h('b', { text: a })),
        h('th', { scope: 'row', text: x[0] }),
        h('td', {}, h('b', { text: b }), h('span', { class: 'barre b1', style: '--v:' + b / m })));
    });
    const revanche = h('button', { class: 'btn', type: 'button', text: suivi.bouton, onclick: function () {
      son('tap'); if (ligne) { S.Reseau.pret(); return; }
      if (S.Match && S.Match.start && opt.players) { show('aucun'); S.Match.start(opt); } else show('joueurs');
    } }), attente = h('p', { class: 'res-attente', role: 'status' });
    majRevanche = !ligne ? null : function (v) {
      const a = v && v.autre, la = a && !a.parti, n = nom(1 - opt.net.moi);
      revanche.disabled = !la || v.veux;
      attente.textContent = !la ? n + ' est parti.' : v.veux ? 'On attend ' + n + '...' : a.veut ? n + ' veut sa revanche !' : '';
    };
    const quitter = function (f) { return function () { son('tap'); f(); }; };
    poser('resultat', h('section', { class: 'ecran res gagne' + w + (r.decor ? ' decor' : '') },
      h('div', { class: 'res-fond', 'aria-hidden': 'true', style: r.decor ? 'background-image:url(' + r.decor + ')' : null }, h('div', { class: 'traits' })),
      h('h1', { class: 'res-titre', text: perdu ? nom(w) + ' l’emporte' : 'Victoire de ' + nom(w) }),
      h('div', { class: 'res-duel', 'aria-hidden': 'true' },
        h('div', { class: 'res-coupe', html: COUPE }),
        h('div', { class: 'res-gagnant', html: avatar(avt(w), { team: w, mood: 'joie' }) }),
        h('div', { class: 'res-perdant', html: avatar(avt(l), { team: l, mood: 'triste' }) })),
      h('div', { class: 'res-bilan' },
        h('div', { class: 'res-score' },
          h('span', { class: 'n', text: nom(0) }), h('strong', { 'aria-label': sc[0] + ' à ' + sc[1] }, h('span', { text: sc[0] }), h('i', {}), h('span', { text: sc[1] })), h('span', { class: 'n', text: nom(1) })),
        buts.length ? h('div', { class: 'res-buts', role: 'group', 'aria-label': 'Buts' }, deCamp(0), deCamp(1)) : null,
        tab ? h('p', { class: 'res-tab', text: 'Tirs au but : ' + tab[0] + ' à ' + tab[1] }) : null,
        lignes.length ? h('table', { class: 'res-stats' }, h('caption', { class: 'sr', text: 'Statistiques : ' + nom(0) + ' à gauche, ' + nom(1) + ' à droite' }), h('tbody', {}, lignes)) : null,
        suivi.texte ? h('p', { class: 'res-serie', text: suivi.texte }) : null,
        h('div', { class: 'res-actions' },
          revanche,
          h('button', { class: 'btn noir', type: 'button', text: 'Accueil', onclick: quitter(function () { if (ligne) S.Reseau.quitter(); try { S.Match && S.Match.game && S.Match.quit && S.Match.quit(); } catch (e) { /* déjà quitté */ } show('accueil'); }) })), ligne ? attente : null)));
    if (majRevanche) majRevanche(S.Reseau.vue);
  }

  /* ---------- aiguillage ---------- */
  function show(nom, data) {
    if (nom === 'aucun') { ecran = 'aucun'; racine().replaceChildren(); if (annonce) annonce.remove(); return; }
    // le stade 3D n'est visible que derrière le choix des joueurs : ailleurs on le met en pause
    scene(nom === 'joueurs' || nom === 'salon' ? 'menu' : 'off'); ambiance('menu');
    if (nom === 'joueurs') joueurs(data); else if (nom === 'face') face(data); else if (nom === 'salon') salon(); else accueil();
  }
  // le morceau en cours s'annonce quelques secondes ; un appui passe au suivant
  let annonce = null, fin = 0;
  addEventListener('shukik:morceau', function (e) {
    if (ecran === 'aucun') return; if (annonce) annonce.remove(); clearTimeout(fin);
    annonce = h('button', { class: 'morceau', type: 'button', 'aria-label': 'En écoute : ' + e.detail.titre + ', ' + e.detail.artiste + '. Passer au morceau suivant', onclick: function () { S.Audio.morceauSuivant(); } },
      h('span', { html: icone('musique') }), h('b', { text: e.detail.titre }), h('i', { text: e.detail.artiste }));
    document.body.append(annonce); const a = annonce;
    fin = setTimeout(function () { a.classList.add('part'); setTimeout(function () { a.remove(); }, 400); }, 5200);
  });
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented || (S.Rules && S.Rules.isOpen())) return;
    if (ecran !== 'joueurs' && ecran !== 'face' && ecran !== 'salon') return;
    const b = racine().querySelector('[data-retour]'); if (b) b.click();
  });

  S.Menus = { show: show, showResult: showResult, get ecran() { return ecran; }, options: optionsMatch };
})(window.SHUKIK);
