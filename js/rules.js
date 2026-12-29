/* =====================================================================
   SHUKIK : livret de règles, par-dessus tout, utilisable en plein match.
   S.Rules.open(section?)  S.Rules.close()  S.Rules.isOpen()
   Sections : trente, but, cartes, terrain, tour, attaquer, defendre, tir,
              des (ou penalty, coupfranc), cartons, fin, tab, version
   Texte tiré de « Règle du jeu - v2 ». Les nombres viennent de config.js.
   ===================================================================== */
(function (S) {
  'use strict';

  const son = function (n) { try { S.Audio && S.Audio.play && S.Audio.play(n); } catch (e) { /* son indisponible */ } };
  const C = S.CARDS, N = function () { return S.BOARD.rowsPerHalf; };
  const total = function () { return Object.keys(C).reduce(function (n, k) { return n + C[k].count; }, 0); };
  const ech = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const srcCarte = function (t) { return S.cardImg ? S.cardImg(t) : 'assets/cards/' + t + '.jpg'; };

  /* ---------- briques ---------- */
  function mini(t) {
    const nom = C[t] ? C[t].label : 'Dos de carte';
    return '<button type="button" class="mc" style="--k:' + (C[t] ? C[t].color : '#0a0a0c') + '" data-carte="' + t + '" aria-label="Agrandir : ' + ech(nom) + '"><img class="carte" src="' + srcCarte(t) + '" alt="" width="480" height="691" decoding="async"></button>';
  }
  const minis = function (l) { return '<div class="mcs n' + l.length + '">' + l.map(mini).join('') + '</div>'; };
  // une action décrite, avec ses cartes en miniature à côté
  const regle = function (cartes, titre, texte) {
    return '<div class="regle">' + minis(cartes) + '<div><h3>' + titre + '</h3>' + texte.split('|').map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div></div>';
  };
  const simple = function (titre, texte) { return '<div class="regle seule"><div>' + (titre ? '<h3>' + titre + '</h3>' : '') + texte.split('|').map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div></div>'; };

  function de(n, cls) {
    const P = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] };
    return '<svg class="de ' + (cls || '') + '" viewBox="0 0 48 48" role="img" aria-label="dé ' + n + '"><rect x="2" y="2" width="44" height="44" rx="8"/>' +
      P[n].map(function (p) { return '<circle cx="' + p[0] * 12 + '" cy="' + p[1] * 12 + '" r="4.6"/>'; }).join('') + '</svg>';
  }
  const lance = function (att, total, def, res, cls) {
    return '<li class="' + cls + '"><span class="att">' + att.map(function (n) { return de(n); }).join('') + '<b>' + total + '</b></span><span class="contre">contre</span><span class="def">' + de(def, 'bleu') + '<b>' + def + '</b></span><strong>' + res + '</strong></li>';
  };

  /* ---------- schéma du terrain, construit depuis S.BOARD et S.geo ---------- */
  function terrain(avecPasse) {
    const G = S.geo, R = G.rows(), cw = 100, ch = 46, m = 26, W = cw * 2, H = R * ch;
    const y = function (row) { return m + (R - row) * ch; };
    const zw = 84, zx = 12 + (W - zw) / 2;
    let s = '<rect x="12" y="' + m + '" width="' + W + '" height="' + H + '" class="herbe"/>';
    for (let r = 1; r <= R; r++) {
      [-1, 1].forEach(function (l) {
        const b = { row: r, lane: l }, x = 12 + (l < 0 ? 0 : cw), cf = G.isFreeKick(b, 0) || G.isFreeKick(b, 1);
        s += '<rect x="' + x + '" y="' + y(r) + '" width="' + cw + '" height="' + ch + '" class="' + (cf ? 'cf' : r % 2 ? 'pair' : 'impair') + '"/>';
      });
    }
    const zf = S.BOARD.freeKickRows + 1; // la zone de coup franc : un seul aplat, sans ligne à l'intérieur
    for (let r = 0; r <= R; r++) if (r === 0 || r === R || (r >= zf && r <= R - zf)) s += '<path class="ligne" d="M12 ' + (m + r * ch) + 'H' + (12 + W) + '"/>';
    s += '<path class="ligne" d="M' + (12 + cw) + ' ' + (m + zf * ch) + 'V' + (m + H - zf * ch) + '"/>';
    [G.zoneOf(1), G.zoneOf(0)].forEach(function (z) {
      s += '<rect class="zone" x="' + zx + '" y="' + y(z.row) + '" width="' + zw + '" height="' + ch + '"/><text class="tz" x="' + (zx + zw / 2) + '" y="' + (y(z.row) + ch / 2 + 5) + '">SHUKIK-ZONE</text>';
    });
    s += '<path class="but" d="M' + (zx + 14) + ' ' + m + 'V10H' + (zx + zw - 14) + 'V' + m + 'M' + (zx + 14) + ' ' + (m + H) + 'V' + (m + H + 16) + 'H' + (zx + zw - 14) + 'V' + (m + H) + '"/>';
    const my = m + H / 2;
    s += '<path class="milieu" d="M12 ' + my + 'H' + (12 + W) + '"/><circle class="rond" cx="' + (12 + cw) + '" cy="' + my + '" r="26"/><circle class="balle" cx="' + (12 + cw) + '" cy="' + my + '" r="8"/>';
    if (avecPasse) { // avancer d'une case à droite, puis transversale de deux cases à gauche
      const a = G.N() + 1, b = Math.min(a + 2, R), q = function (r) { return y(r) + ch / 2; }, xd = 12 + cw * 1.62, xg = 12 + cw * .34;
      s += '<path class="fl" d="M' + (12 + cw + 12) + ' ' + (my - 6) + 'L' + (xd - 8) + ' ' + (q(a) + 5) + '"/><path class="fl" d="M' + (xd - 8) + ' ' + (q(a) - 8) + 'Q' + (12 + cw) + ' ' + (q(b) + 30) + ' ' + (xg + 14) + ' ' + (q(b) + 6) + '"/>' +
        '<circle class="pt" cx="' + xd + '" cy="' + q(a) + '" r="11"/><text class="tp" x="' + xd + '" y="' + (q(a) + 5) + '">1</text><circle class="pt" cx="' + xg + '" cy="' + q(b) + '" r="11"/><text class="tp" x="' + xg + '" y="' + (q(b) + 5) + '">2</text>';
    }
    return '<svg class="terrain" viewBox="0 0 ' + (W + 24) + ' ' + (H + m * 2) + '" role="img" aria-label="' + (avecPasse ? 'Exemple : la balle avance d’une case à droite, puis traverse le terrain de deux cases vers la gauche.' : 'Terrain de ' + R + ' lignes et 2 cases par ligne, avec une SHUKIK-ZONE devant chaque but et le rond central au milieu.') + '">' + s + '</svg>';
  }

  function grilleCartes() {
    const fam = [
      ['Déplacement', 'Elle fait avancer la SHUKIK-BALL de 1, 2, 3 ou 4 cases.', ['move1', 'move2', 'move3', 'move4']],
      ['Défense', 'Elle permet de reprendre la main à ton adversaire.', ['inter1', 'inter2', 'inter3', 'horsjeu']],
      ['Attaque', 'Elle permet de marquer un but.', ['tir']],
      ['Attaque et défense', 'Elle permet de reprendre la main à ton adversaire, ou de conclure une attaque.', ['faute']],
      ['Parade', 'Elle permet d’empêcher un but.', ['arret', 'corner']]
    ];
    return fam.map(function (f) {
      const n = f[2].reduce(function (a, t) { return a + C[t].count; }, 0);
      return '<div class="famille"><h3>' + f[0] + ' <span>' + n + (n > 1 ? ' cartes' : ' carte') + '</span></h3><p>' + f[1] + '</p><ul class="grille">' + f[2].map(function (t) {
        return '<li>' + mini(t) + '<b>x ' + C[t].count + '</b><span>' + ech(C[t].label) + '</span></li>';
      }).join('') + '</ul></div>';
    }).join('');
  }

  /* ---------- sections ---------- */
  const SECTIONS = [
    { id: 'trente', t: 'En 30 secondes', c: function () {
      return '<div class="vite">' +
        regle(['move1', 'move2', 'move3', 'move4'], 'Avance', 'À ton tour, tire une carte puis joue un Déplacement pour rapprocher la balle du but adverse.') +
        regle(['tir'], 'Tire', 'Quand la balle est dans la SHUKIK-ZONE, joue une carte Tir.') +
        regle(['arret', 'corner'], 'But, ou parade', 'Sans carte Arrêt ni Corner chez l’adversaire, c’est but.') +
        regle(['inter1', 'horsjeu', 'faute'], 'Reprends la balle', 'Quand l’adversaire a la balle, une Interception, un Hors-jeu ou une Faute te la rend.') +
        simple('Gagne', 'Le match dure deux mi-temps. Celui qui marque le plus de buts gagne. En cas d’égalité, place aux tirs au but.') + '</div>';
    } },
    { id: 'but', t: 'Le but du jeu', c: function () {
      return simple('', 'Shukik est un jeu de football pour deux joueurs. L’objectif est de marquer plus de buts que son adversaire.|Le jeu se compose de ' + total() + ' cartes, de 3 dés, d’un pion appelé SHUKIK-BALL et d’un plateau.|Une partie se joue en deux manches, comme les deux mi-temps d’un match.') +
        '<h2>Préparer une manche</h2>' +
        regle(['back'], 'Distribuer', 'Chaque joueur reçoit ' + S.MATCH.handSize + ' cartes. Les ' + (total() - 2 * S.MATCH.handSize) + ' cartes restantes forment le sabot, face cachée. Elles représentent les 45 minutes d’une mi-temps.') +
        simple('Engager', 'Un tirage au sort désigne celui qui commence. Chaque joueur commence une des deux manches.|La SHUKIK-BALL est placée dans le rond central.');
    } },
    { id: 'cartes', t: 'Les cartes', c: function () { return '<p class="intro">Les ' + total() + ' cartes se répartissent en cinq catégories. Touche une carte pour l’agrandir.</p>' + grilleCartes(); } },
    { id: 'terrain', t: 'Le terrain', c: function () {
      return '<div class="lv-duo"><figure>' + terrain() + '</figure><dl class="legende">' +
        '<dt><i class="zone"></i>SHUKIK-ZONE</dt><dd>La zone de tir, devant le but. Il faut y amener la balle pour tirer ou obtenir un penalty.</dd>' +
        '<dt><i class="cf"></i>Zone de coup franc</dt><dd>Toute la zone autour de la SHUKIK-ZONE, coins compris. Une carte Faute y vaut un coup franc, et n’importe quel Déplacement fait entrer la balle dans la SHUKIK-ZONE. Après un corner, la balle est posée dans un des deux coins de cette zone.</dd>' +
        '<dt><i class="centre"></i>Rond central</dt><dd>La SHUKIK-BALL y est placée au début de chaque manche et après chaque but.</dd>' +
        '<dt><i class="milieu"></i>Ligne médiane</dt><dd>Elle sépare les deux camps. La carte Hors-jeu ne marche que dans ton propre camp.</dd></dl></div>';
    } },
    { id: 'tour', t: 'Le tour de jeu', c: function () {
      return regle(['move1', 'move2'], 'Tu as la balle', 'Tire une carte, puis déplace la SHUKIK-BALL vers le but adverse avec une carte Déplacement. Pose la carte jouée à côté du sabot.') +
        regle(['inter2', 'horsjeu', 'faute'], 'Ton adversaire a la balle', 'Tire une carte. Pour prendre la main, il te faut une carte de défense : pose-la à côté du sabot, puis rejoue.|Si tu n’en as pas, jette une carte et passe ton tour.') +
        regle(['inter1'], 'Tu as la balle, mais aucun Déplacement', 'Tu peux, si tu le souhaites, avancer avec une carte Interception, du nombre de cases indiqué. Sinon, tu passes ton tour et la partie continue.');
    } },
    { id: 'attaquer', t: 'Attaquer', c: function () {
      return regle(['move1', 'move2', 'move3', 'move4'], 'Avancer', 'Une carte Déplacement fait avancer la balle du nombre de cases indiqué, en direction du but adverse.') +
        '<div class="lv-duo passe"><figure>' + terrain(true) + '</figure><div><h3>Exemple</h3><p>1. Une carte Déplacement 1 : la balle avance d’une case, à droite.</p><p>2. Une carte Déplacement 2 : elle avance de deux cases et change de côté. C’est une transversale.</p></div></div>' +
        regle(['inter3'], 'Avancer avec une Interception', 'Possible seulement si tu as la balle et aucune carte Déplacement en main.') +
        regle(['tir'], 'Tirer au but', 'Dans la SHUKIK-ZONE, avec une carte Tir.') +
        regle(['faute'], 'Obtenir un penalty ou un coup franc', 'Avec une carte Faute : penalty dans la SHUKIK-ZONE, coup franc dans la zone qui l’entoure.');
    } },
    { id: 'defendre', t: 'Défendre', c: function () {
      return '<p class="intro">Une carte de défense te donne la main : pose-la à côté du sabot, puis rejoue.</p>' +
        regle(['inter1', 'inter2', 'inter3'], 'Interception', 'Utilisable partout sur le plateau. Elle déplace en même temps la SHUKIK-BALL du nombre de cases indiqué sur la carte.') +
        regle(['horsjeu'], 'Hors-jeu', 'Utilisable seulement quand ton adversaire est dans ton camp.') +
        regle(['faute'], 'Faute', 'Utilisable partout sur le plateau.') +
        regle(['arret', 'corner'], 'Arrêt et Corner', 'Ces cartes de parade servent uniquement à empêcher un but, au moment du tir.');
    } },
    { id: 'tir', t: 'Le tir', c: function () {
      return regle(['tir'], 'Tirer', 'La balle est dans la SHUKIK-ZONE et tu as une carte Tir : pose-la à côté du sabot. Ton adversaire tire alors une carte.') +
        simple('Il n’a pas de carte de parade : but !', 'La SHUKIK-BALL revient dans le rond central et la partie reprend. Le joueur qui a encaissé le but prend la main.') +
        regle(['arret'], 'Il joue Arrêt', 'Il prend la main et le jeu continue à partir de la SHUKIK-ZONE.') +
        regle(['corner'], 'Il joue Corner', 'Tu gardes la main. Place la SHUKIK-BALL dans le coin droit ou gauche du plateau, et la partie continue.');
    } },
    { id: 'des', t: 'Penalty et coup franc', c: function () {
      return regle(['faute'], 'Penalty', 'Tu attaques, la balle est dans la SHUKIK-ZONE et tu as une carte Faute : pose-la à côté du sabot.|Tu lances 2 dés et tu gardes le plus haut. S’ils sont identiques, tu les additionnes. Le défenseur lance 1 dé.') +
        '<ul class="lances">' + lance([2, 5], 5, 3, 'But', 'ok') + lance([3, 3], 6, 6, 'Corner', 'eg') + lance([1, 4], 4, 5, 'Arrêté', 'ko') + '</ul>' +
        regle(['faute'], 'Coup franc', 'Même principe, avec la balle dans la zone qui entoure la SHUKIK-ZONE. Chacun lance 1 seul dé.') +
        '<ul class="lances">' + lance([4], 4, 2, 'But', 'ok') + lance([3], 3, 3, 'Corner', 'eg') + lance([2], 2, 6, 'Arrêté', 'ko') + '</ul>' +
        '<h2>Le résultat</h2>' +
        simple('L’attaquant a plus : but', 'La SHUKIK-BALL revient dans le rond central. Le joueur qui a encaissé le but prend la main.') +
        simple('Égalité : corner', 'Le gardien a détourné la SHUKIK-BALL. L’attaquant la place dans un coin.') +
        simple('Le défenseur a plus : arrêté', 'Le jeu reprend à partir de la SHUKIK-ZONE.');
    } },
    { id: 'cartons', t: 'Cartons', c: function () {
      return '<div class="regle"><div class="mcs n1"><span class="carton jaune"></span></div><div><h3>Carton jaune</h3><p>Une carte Faute jouée pour obtenir un penalty ou un coup franc donne un carton jaune au défenseur.</p></div></div>' +
        '<div class="regle"><div class="mcs n1"><span class="carton rouge"></span></div><div><h3>Carton rouge</h3><p>Un deuxième carton jaune dans la partie entraîne un carton rouge. Le défenseur termine la partie avec ' + (S.MATCH.handSize - 1) + ' cartes au lieu de ' + S.MATCH.handSize + '.</p><p>À son tour, il ne tire pas de carte et en pose une directement. Au tour suivant, il tire à nouveau une carte avant de jouer.</p></div></div>';
    } },
    { id: 'fin', t: 'Fin de match', c: function () {
      return regle(['back'], 'Temps additionnel', 'Quand il n’y a plus de cartes dans le sabot, les joueurs utilisent celles qu’ils ont en main jusqu’au blocage.') +
        regle(['faute', 'horsjeu', 'arret'], 'Bloquer le jeu', 'Les joueurs peuvent, s’ils le souhaitent, bloquer le jeu avec leurs cartes Faute, Hors-jeu ou Arrêt, dans la continuité du jeu.') +
        simple('Deuxième manche', 'Toutes les cartes sont ramassées et mélangées. La deuxième manche se déroule comme la première.') +
        simple('Le vainqueur', 'La partie se termine quand les deux manches sont jouées. Le joueur qui a marqué le plus de buts gagne. En cas d’égalité, on passe aux tirs au but.');
    } },
    { id: 'tab', t: 'Tirs au but', c: function () {
      return simple('Cinq tirs chacun', 'Les joueurs lancent les dés à tour de rôle, 5 fois chacun, comme pour un penalty.') +
        '<ul class="lances">' + lance([6, 2], 6, 4, 'Marqué', 'ok') + lance([2, 2], 4, 4, 'Manqué', 'eg') + lance([1, 3], 3, 5, 'Manqué', 'ko') + '</ul>' +
        simple('Toujours à égalité ?', 'On continue coup par coup, jusqu’à ce qu’un des deux joueurs gagne la partie.');
    } },
    { id: 'stratege', t: 'Mode Stratège', c: function () {
      const R = S.STRATEGE, P = R.paquet, n = Object.keys(P).reduce(function (a, k) { return a + P[k]; }, 0);
      return '<p class="intro">Même jeu, mêmes cartes, mais tu places tes joueurs et tu choisis ta pioche. ' + R.tours + ' tours chacun par mi-temps.</p>' +
        simple('Ton équipe', 'Chacun a 3 joueurs sur les cases. La balle est aux pieds de l’un d’eux. Un joueur bloque sa case : l’adversaire doit le contourner.') +
        regle(['back'], '1. Choisis ta carte', 'Les deux joueurs ont le même paquet de ' + n + ' cartes. À ton tour, regarde ' + R.voir + ' cartes et garde-en une. Les autres repassent dessous.') +
        simple('2. Fais un pas', 'Déplace gratuitement un de tes joueurs d’une case. Le porteur du ballon, lui, n’avance qu’avec une carte.') +
        regle(['move2', 'move3'], '3. Joue une carte', 'Déplacement : conduis la balle vers l’avant ou d’un couloir à l’autre, jusqu’au nombre de cases indiqué. Ou passe à un coéquipier à cette distance.|Une passe droite est coupée par un adversaire placé entre les deux. En changeant de couloir, elle passe.|Un 3 ou un 4 dribble un adversaire.') +
        simple('Ou jette une carte', 'Tu gagnes ' + R.pasJeter + ' pas de plus pour replacer tes joueurs. Un tour n’est jamais perdu.') +
        '<h2>Prendre la balle</h2>' +
        regle(['inter1', 'inter2'], 'Interception', 'Il te faut un joueur à 1 ou 2 cases de la balle, selon la carte. Tu rejoues aussitôt.') +
        regle(['faute'], 'Faute', 'Il te faut un joueur juste à côté de la balle. Tu rejoues, avec un carton jaune. Deux jaunes dans la même mi-temps : carton rouge, tu perds un joueur jusqu’à la fin.') +
        regle(['horsjeu'], 'Hors-jeu', 'Un attaquant sans ballon est dans ton camp, derrière tous tes joueurs ? Tu reprends la balle.') +
        '<h2>Marquer</h2>' +
        regle(['tir'], 'Tir', 'Le tireur choisit en secret gauche, centre ou droite. Le gardien aussi. Même côté : arrêté. Sinon, but !|Tir depuis la SHUKIK-ZONE : le gardien couvre 1 côté. Juste autour : il en couvre 2.') +
        regle(['arret', 'corner'], 'Arrêt et Corner', 'Sur un tir depuis la SHUKIK-ZONE, ces cartes font couvrir 2 côtés au gardien. Avec Corner, l’attaquant garde la balle dans un coin.') +
        regle(['faute'], 'Penalty et coup franc', 'Une Faute jouée en attaque : penalty dans la SHUKIK-ZONE, coup franc juste autour. Ça se joue aux dés, comme dans le jeu classique. Égalité : corner, l’attaquant garde la balle dans un coin. Personne ne reçoit de carton.') +
        simple('Match nul', 'Cinq tirs au but chacun, aux dés, comme dans le jeu classique.') +
        simple('Lis ton adversaire', 'Ses derniers tirs restent affichés. L’ordinateur, lui aussi, retient tes habitudes.');
    } },
    { id: 'version', t: 'Dans cette version', c: function () {
      const F = S.MATCH.formats;
      return '<p class="intro">Quelques précisions propres à cette version d’essai.</p><ul class="notes">' +
        '<li>Le terrain est provisoire : ' + N() + ' lignes par camp, 2 cases par ligne.</li>' +
        '<li>La transversale est libre : à chaque avancée, tu choisis le côté gauche ou droit.</li>' +
        '<li>Si ta carte dépasse la distance qui reste, la balle s’arrête dans la SHUKIK-ZONE. Depuis un coin, elle y revient aussi.</li>' +
        '<li>Après un penalty ou un coup franc arrêté, la balle est rendue au défenseur, dans sa SHUKIK-ZONE.</li>' +
        '<li>Une carte Faute jouée en défense, pour reprendre la balle, ne donne pas de carton.</li>' +
        '<li>Pour passer ton tour, tu jettes une carte, sauf dans le temps additionnel. La mi-temps se termine quand les deux joueurs passent de suite.</li>' +
        (F.express ? '<li>Le match express garde les mêmes règles, avec ' + F.express.sabot + ' cartes dans le sabot au lieu de ' + F.complet.sabot + '.</li>' : '') + '</ul>';
    } }
  ];
  const ALIAS = { penalty: 'des', coupfranc: 'des', freekick: 'des', shot: 'tir', carton: 'cartons', rouge: 'cartons', jaune: 'cartons', shootout: 'tab', corner: 'tir', plateau: 'terrain', carte: 'cartes' };

  /* ---------- ouverture, navigation, fermeture ---------- */
  let ouvert = false, avant = null, courant = 0, boite = null, zoom = null, dansHistorique = false;
  const feuille = function () { return document.getElementById('sheet'); };
  const derriere = function () { return ['hud', 'menus'].map(function (i) { return document.getElementById(i); }).filter(Boolean); };

  function construire() {
    const el = document.createElement('div');
    el.className = 'livret'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'livret-t');
    el.innerHTML = '<header class="lv-tete"><h1 id="livret-t">Règles du jeu</h1><button type="button" class="lv-fermer" aria-label="Fermer les règles"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 2L12 9L20 2L22 4L15 12L22 20L20 22L12 15L4 22L2 20L9 12L2 4Z" fill="currentColor"/></svg></button></header>' +
      '<div class="lv-onglets" role="tablist" aria-label="Sections des règles">' + SECTIONS.map(function (s, i) {
        return '<button type="button" role="tab" id="lv-o-' + s.id + '" aria-controls="lv-page" data-i="' + i + '" tabindex="-1" aria-selected="false"><span>' + s.t + '</span></button>';
      }).join('') + '</div>' +
      '<div class="lv-page" id="lv-page" role="tabpanel" tabindex="0"></div>';
    el.querySelector('.lv-fermer').addEventListener('click', function () { son('tap'); fermer(); });
    const liste = el.querySelector('.lv-onglets');
    liste.addEventListener('click', function (e) { const b = e.target.closest('[role=tab]'); if (b) { son('tap'); aller(+b.dataset.i); } });
    liste.addEventListener('keydown', function (e) {
      const n = SECTIONS.length, k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      let i = k ? (courant + k + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
      if (i == null) return;
      e.preventDefault(); aller(i); el.querySelectorAll('[role=tab]')[i].focus();
    });
    el.addEventListener('click', function (e) {
      const c = e.target.closest('[data-carte]'); if (c) { agrandir(c.dataset.carte, c); return; }
      const v = e.target.closest('[data-vers]'); if (v) { son('tap'); aller(+v.dataset.vers); el.querySelector('.lv-page').focus({ preventScroll: true }); }
    });
    return el;
  }
  function aller(i, sansAnim) {
    courant = i;
    const s = SECTIONS[i], page = boite.querySelector('.lv-page'), suiv = SECTIONS[i + 1], prec = SECTIONS[i - 1];
    page.innerHTML = '<article class="lv-corps' + (sansAnim ? '' : ' tourne') + '"><h2 class="lv-titre">' + s.t + '</h2>' + s.c() +
      '<nav class="lv-suite" aria-label="Section suivante ou précédente">' + (prec ? '<button type="button" class="btn noir" data-vers="' + (i - 1) + '">' + prec.t + '</button>' : '<span></span>') + (suiv ? '<button type="button" class="btn" data-vers="' + (i + 1) + '">' + suiv.t + '</button>' : '') + '</nav></article>';
    page.scrollTop = 0; page.setAttribute('aria-labelledby', 'lv-o-' + s.id);
    const liste = boite.querySelector('.lv-onglets');
    liste.querySelectorAll('[role=tab]').forEach(function (b, k) {
      const on = k === i; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      if (on) liste.scrollTo({ left: b.offsetLeft - (liste.clientWidth - b.offsetWidth) / 2, top: b.offsetTop - liste.clientHeight / 2, behavior: sansAnim ? 'auto' : 'smooth' });
    });
  }

  function agrandir(t, origine) {
    son('carte');
    const c = C[t];
    zoom = document.createElement('div');
    zoom.className = 'lv-zoom'; zoom.setAttribute('role', 'dialog'); zoom.setAttribute('aria-modal', 'true'); zoom.setAttribute('aria-label', c ? c.label : 'Dos de carte');
    zoom.innerHTML = '<div class="lv-zoom-in"><img class="carte" src="' + srcCarte(t) + '" alt="" width="480" height="691"><h3>' + ech(c ? c.label : 'Dos de carte') + '</h3><p>' +
      (c ? ech(c.short) + '.<br>' + (c.count > 1 ? c.count + ' exemplaires' : 'Un seul exemplaire') + ' dans le jeu.' : 'Toutes les cartes ont le même dos.') + '</p><button type="button" class="btn">Fermer</button></div>';
    zoom.origine = origine;
    zoom.addEventListener('click', reduire);
    feuille().append(zoom); boite.inert = true;
    zoom.querySelector('button').focus({ preventScroll: true });
  }
  function reduire() {
    if (!zoom) return;
    const o = zoom.origine; zoom.remove(); zoom = null; boite.inert = false;
    if (o && o.isConnected) o.focus({ preventScroll: true });
  }

  function touches(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (zoom) reduire(); else fermer(); return; }
    if (e.key !== 'Tab') return;
    const f = [].slice.call((zoom || boite).querySelectorAll('button,[tabindex="0"]')).filter(function (b) { return b.tabIndex >= 0 && b.offsetParent; });
    if (!f.length) return;
    const a = document.activeElement, dedans = (zoom || boite).contains(a);
    if (e.shiftKey && (a === f[0] || !dedans)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (a === f[f.length - 1] || !dedans)) { e.preventDefault(); f[0].focus(); }
  }
  function retourNavigateur() {
    if (!ouvert) return;
    dansHistorique = false;
    if (zoom) { reduire(); pousser(); return; }
    fermer();
  }
  function pousser() { try { history.pushState({ shukikRegles: true }, ''); dansHistorique = true; } catch (e) { dansHistorique = false; } }

  function ouvrir(section) {
    const id = ALIAS[section] || section, i = Math.max(0, SECTIONS.findIndex(function (s) { return s.id === id; }));
    if (ouvert) { reduire(); aller(i, true); return; }
    avant = document.activeElement; ouvert = true;
    boite = construire();
    feuille().replaceChildren(boite);
    derriere().forEach(function (d) { d.inert = true; });
    aller(i, true); pousser();
    addEventListener('keydown', touches, true); addEventListener('popstate', retourNavigateur);
    boite.querySelector('.lv-fermer').focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('shukik:regles', { detail: { ouvert: true } }));
  }
  function fermer() {
    if (!ouvert) return;
    ouvert = false; reduire();
    removeEventListener('keydown', touches, true); removeEventListener('popstate', retourNavigateur);
    feuille().replaceChildren(); boite = null;
    derriere().forEach(function (d) { d.inert = false; });
    if (dansHistorique) { dansHistorique = false; try { if (history.state && history.state.shukikRegles) history.back(); } catch (e) { /* rien */ } }
    if (avant && avant.isConnected) try { avant.focus({ preventScroll: true }); } catch (e) { /* rien */ }
    document.dispatchEvent(new CustomEvent('shukik:regles', { detail: { ouvert: false } }));
  }

  // page rechargée pendant que le livret était ouvert : on oublie l'ancienne entrée
  try { if (history.state && history.state.shukikRegles) history.replaceState(null, ''); } catch (e) { /* rien */ }

  S.Rules = { open: ouvrir, close: fermer, isOpen: function () { return ouvert; }, sections: SECTIONS.map(function (s) { return s.id; }) };
})(window.SHUKIK);
