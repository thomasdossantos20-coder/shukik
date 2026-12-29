/* =====================================================================
   SHUKIK : livret de règles, par-dessus tout, utilisable en plein match.
   S.Rules.open(section?)  S.Rules.close()  S.Rules.isOpen()
   Deux livrets : les règles classiques et celles du mode Stratège (open('stratege')).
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

  /* ---------- mode Stratège : schémas ----------
     Les cases allumées et les passes viennent du moteur : un schéma ne peut pas contredire le jeu. */
  const R = S.STRATEGE;
  const taille = function () { return Object.keys(R.paquet).reduce(function (a, k) { return a + R.paquet[k]; }, 0); };
  // o : { de, a : lignes montrées, moi, lui : [[ligne, couloir]], balle : [équipe, indice], cases, fleches : [[de, vers, adversaire qui coupe]], alt }
  function plan(o) {
    const G = S.geo, cw = 100, ch = 50, m = 20, n = o.a - o.de + 1, W = cw * 2, H = n * ch, zw = 92, zx = 12 + (W - zw) / 2;
    const y = function (l) { return m + (o.a - l) * ch; }, bord = function (l) { return l === 1 || l === G.rows(); };
    // les coins sont plus étroits : la SHUKIK-ZONE occupe le milieu de la ligne
    const boite = function (c) { return c[1] === 0 ? [zx, zw] : bord(c[0]) ? [c[1] < 0 ? 12 : zx + zw, (W - zw) / 2] : [c[1] < 0 ? 12 : 12 + cw, cw]; };
    const cx = function (c) { const b = boite(c); return b[0] + b[1] / 2; }, cy = function (c) { return y(c[0]) + ch / 2; };
    let t = '';
    for (let l = o.de; l <= o.a; l++) {
      const cf = !bord(l) && (G.isFreeKick({ row: l, lane: 1 }, 0) || G.isFreeKick({ row: l, lane: 1 }, 1));
      t += '<rect x="12" y="' + y(l) + '" width="' + W + '" height="' + ch + '" class="' + (cf || bord(l) ? 'cf' : l % 2 ? 'pair' : 'impair') + '"/>';
      if (bord(l)) t += '<rect class="zone" x="' + zx + '" y="' + y(l) + '" width="' + zw + '" height="' + ch + '"/><text class="tz" x="' + (zx + zw / 2) + '" y="' + (y(l) + ch / 2 + 5) + '">SHUKIK-ZONE</text>';
      else t += '<path class="ligne" d="M' + (12 + cw) + ' ' + y(l) + 'v' + ch + '"/>';
      if (l > o.de) t += '<path class="' + (l === G.N() + 1 ? 'milieu' : 'ligne') + '" d="M12 ' + (y(l) + ch) + 'h' + W + '"/>';
    }
    t += '<rect class="cadre" x="12" y="' + m + '" width="' + W + '" height="' + H + '"/>';
    if (o.a === G.rows()) t += '<path class="but" d="M' + (zx + 14) + ' ' + m + 'V6h' + (zw - 28) + 'V' + m + '"/>';
    if (o.de === 1) t += '<path class="but" d="M' + (zx + 14) + ' ' + (m + H) + 'v14h' + (zw - 28) + 'v-14"/>';
    (o.cases || []).forEach(function (c) { const b = boite(c); t += '<rect class="case" x="' + (b[0] + 5) + '" y="' + (y(c[0]) + 5) + '" width="' + (b[1] - 10) + '" height="' + (ch - 10) + '"/>'; });
    [['moi', 'j0'], ['lui', 'j1']].forEach(function (q, e) {
      (o[q[0]] || []).forEach(function (c, i) {
        t += '<circle class="' + q[1] + '" cx="' + cx(c) + '" cy="' + cy(c) + '" r="15"/>';
        if (o.balle && o.balle[0] === e && o.balle[1] === i) t += '<circle class="balle" cx="' + (cx(c) + 13) + '" cy="' + (cy(c) + 9) + '" r="8"/>';
      });
    });
    (o.fleches || []).forEach(function (f) {
      const fin = f[2] || f[1], pris = (o.moi || []).concat(o.lui || []).some(function (c) { return c[0] === fin[0] && c[1] === fin[1]; });
      const x1 = cx(f[0]), y1 = cy(f[0]), x2 = cx(fin), y2 = cy(fin), d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d, a = x1 + ux * 19, b = y1 + uy * 19, k = d - (pris ? 21 : -8), u = x1 + ux * k, v = y1 + uy * k;
      t += '<path class="fleche' + (f[2] ? ' non' : '') + '" d="M' + a + ' ' + b + 'L' + u + ' ' + v + 'M' + (u - ux * 9 - uy * 7) + ' ' + (v - uy * 9 + ux * 7) + 'L' + u + ' ' + v + 'L' + (u - ux * 9 + uy * 7) + ' ' + (v - uy * 9 - ux * 7) + '"/>';
    });
    return '<svg class="terrain plan" viewBox="0 0 224 ' + (H + 2 * m) + '" role="img" aria-label="' + ech(o.alt) + '">' + t + '</svg>';
  }
  // demande au moteur ce que permet une carte dans cette position (moi : joueur 0, il attaque vers le haut)
  function permis(o, carte) {
    const g = S.createStratege({ seed: 1, starter: 0 }); g.start();
    const st = g.state, c = function (l) { return l.map(function (x) { return { row: x[0], lane: x[1] }; }); };
    st.pions = [c(o.moi), c(o.lui)]; st.possession = o.balle[0]; st.holder = o.balle[1]; st.ball = Object.assign({}, st.pions[o.balle[0]][o.balle[1]]);
    st.active = 0; st.phase = 'turn'; st.vus = null; st.hands[0] = [{ id: -1, type: carte }];
    const a = g.legal().actions.find(function (x) { return x.type === 'play'; });
    return a ? (a.targets || []).map(function (t) { return { c: [t.row, t.lane], how: t.how }; }) : null;
  }
  const cond = function (o, carte) { return Object.assign({}, o, { cases: (permis(o, carte) || []).filter(function (x) { return x.how === 'carry'; }).map(function (x) { return x.c; }) }); };
  function passe(o, carte) { // flèche vers le coéquipier, barrée si le moteur refuse la passe
    const l = permis(o, carte) || []; const de = o.moi[o.balle[1]], a = o.moi[1 - o.balle[1]];
    return Object.assign({}, o, { fleches: [[de, a, l.some(function (x) { return x.how === 'pass' && x.c[0] === a[0] && x.c[1] === a[1]; }) ? null : o.lui[0]]] });
  }
  function portee(o, n) { // cases d'où un joueur peut intercepter
    const g = S.createStratege({ seed: 1 }), b = o.lui[o.balle[1]], l = [];
    for (let k = o.de; k <= o.a; k++) [-1, 1].forEach(function (q) { const d = g.ecart({ row: k, lane: q }, { row: b[0], lane: b[1] }); if (d > 0 && d <= n) l.push([k, q]); });
    return Object.assign({}, o, { cases: l });
  }
  const schemas = function (l) { return '<div class="schemas n' + l.length + '">' + l.map(function (x) { return '<figure>' + plan(x[0]) + '<figcaption><b>' + x[1] + '</b>' + x[2] + '</figcaption></figure>'; }).join('') + '</div>'; };
  const etapes = function (l) { return '<ol class="etapes">' + l.map(function (x) { return '<li><h3>' + x[0] + '</h3><p>' + x[1] + '</p></li>'; }).join('') + '</ol>'; };
  const notes = function (l) { return '<ul class="notes">' + l.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; };
  const equipes = '<p class="intro">Sur les schémas, tu joues en blanc et tu attaques vers le haut.</p>';

  const STRATEGE = [
    { id: 's-trente', t: 'En 30 secondes', c: function () {
      return '<div class="vite">' +
        simple('Place ton équipe', 'Tu as 3 joueurs sur le terrain. Un joueur bloque sa case : l’adversaire doit le contourner.') +
        regle(['back'], 'Choisis ta carte', 'À chaque tour, tu regardes ' + R.voir + ' cartes et tu en gardes une.') +
        regle(['move1', 'move2', 'move3', 'move4'], 'Avance ou passe', 'Un Déplacement sert à conduire la balle, ou à la passer à un coéquipier.') +
        regle(['inter1', 'faute', 'horsjeu'], 'Reprends la balle', 'Il faut avoir un joueur bien placé pour jouer ces cartes.') +
        regle(['tir'], 'Tire', 'Choisis un côté en secret. Le gardien choisit aussi. S’il ne le couvre pas, c’est but.') +
        simple('Gagne', 'Deux mi-temps de ' + R.tours + ' tours chacun. Celui qui marque le plus de buts gagne.') + '</div>';
    } },
    { id: 's-place', t: 'Mise en place', c: function () {
      return equipes + '<div class="lv-duo"><figure>' + plan({ de: 1, a: 8, moi: [[4, -1], [4, 1], [2, -1]], lui: [[6, -1], [6, 1], [8, -1]], balle: [0, 0], alt: 'Position de départ : les blancs engagent avec deux joueurs près de la ligne médiane et un en retrait, les bleus ont deux joueurs devant leur zone et un dans le coin.' }) + '</figure><div>' +
        '<h3>Celui qui engage</h3><p>2 joueurs contre la ligne médiane, 1 en retrait. La balle est à son joueur de gauche.</p>' +
        '<h3>L’autre</h3><p>2 joueurs une ligne plus bas dans son camp, 1 dans un coin, du côté de la balle.</p></div></div>' +
        regle(['back'], 'Les cartes', 'Chacun a son propre paquet de ' + taille() + ' cartes. Les deux paquets sont identiques. Mélange le tien et prends ' + R.main + ' cartes en main.') +
        simple('Qui commence ?', 'Un tirage au sort désigne celui qui engage. L’autre engage la deuxième mi-temps. Après un but, tout le monde se replace et celui qui l’a encaissé engage.') +
        simple('Une case, un joueur', 'Deux joueurs ne peuvent jamais être sur la même case. Dans la SHUKIK-ZONE, seul le porteur du ballon peut entrer.');
    } },
    { id: 's-tour', t: 'Ton tour', c: function () {
      return '<p class="intro">Toujours dans cet ordre, que tu attaques ou que tu défendes.</p>' + etapes([
        ['Choisis une carte', 'Regarde les ' + R.voir + ' premières cartes de ton paquet. Gardes-en une et remets les autres sous le paquet.'],
        ['Fais un pas, si tu veux', 'Déplace un de tes joueurs d’une case : devant, derrière ou sur le côté. C’est gratuit. Le porteur du ballon, lui, ne bouge qu’avec une carte.'],
        ['Joue une carte, ou jettes-en une', 'Si tu jettes une carte, tu gagnes ' + R.pasJeter + ' pas de plus pour replacer tes joueurs.']
      ]) +
        simple('Ensuite', 'C’est à l’adversaire. Exception : si tu viens de lui prendre la balle, tu choisis une nouvelle carte et tu rejoues tout de suite.') +
        '<h2>Exemple</h2>' + schemas([
          [cond({ de: 4, a: 8, moi: [[5, -1], [5, 1]], lui: [[6, -1], [8, 1]], balle: [0, 0], fleches: [[[5, 1], [6, 1]]], alt: 'Le coéquipier sans ballon avance d’une case, à droite.' }, 'arret'), 'Le pas', 'Un bleu barre la route au porteur. Tu avances ton autre joueur d’une case.'],
          [passe({ de: 4, a: 8, moi: [[5, -1], [6, 1]], lui: [[6, -1], [8, 1]], balle: [0, 0], alt: 'Le porteur passe au coéquipier démarqué, en diagonale.' }, 'move2'), 'La carte', 'Tu joues un Déplacement 2 : passe. Le bleu est éliminé.']
        ]);
    } },
    { id: 's-avancer', t: 'Avancer', c: function () {
      const b = { de: 4, a: 8, moi: [[5, -1], [4, 1]], lui: [[6, -1]], balle: [0, 0] };
      return equipes + regle(['move1', 'move2', 'move3', 'move4'], 'Un Déplacement, deux usages', 'Le chiffre est un maximum. Tu peux t’arrêter avant.') +
        '<h2>Conduire la balle</h2><p>Le porteur avance, ou change de couloir. Chaque case compte pour 1. Il ne recule jamais et ne traverse personne.</p>' + schemas([
          [cond(Object.assign({ alt: 'Avec un Déplacement 2, le porteur contourne le défenseur par le couloir de droite.' }, b), 'move2'), 'Déplacement 2', 'Le défenseur bloque. Il faut le contourner.'],
          [cond(Object.assign({ alt: 'Avec un Déplacement 3, le porteur peut aussi dribbler le défenseur et aller plus loin.' }, b), 'move3'), 'Déplacement 3', 'Un ' + R.dribble + ' ou un 4 peut dribbler un adversaire, sans s’arrêter sur sa case.']
        ]) +
        '<h2>Faire une passe</h2><p>Compte les cases jusqu’au coéquipier. Changer de couloir compte pour 1. Il reçoit la balle là où il est. Tu peux aussi passer en arrière.</p>' + schemas([
          [passe({ de: 4, a: 8, moi: [[4, -1], [7, -1]], lui: [[6, -1]], balle: [0, 0], alt: 'Passe droite coupée par un défenseur placé entre les deux joueurs.' }, 'move3'), 'Coupée', 'Un adversaire est entre les deux, dans le même couloir.'],
          [passe({ de: 4, a: 8, moi: [[4, -1], [6, 1]], lui: [[6, -1]], balle: [0, 0], alt: 'Passe en diagonale vers l’autre couloir : elle passe.' }, 'move3'), 'Réussie', 'En changeant de couloir, la passe n’est jamais coupée. Ici, 3 cases.']
        ]) +
        simple('Entrer dans la SHUKIK-ZONE', 'Elle touche 4 cases : les deux coins et les deux cases juste devant. Depuis l’une d’elles, il faut 1 case pour entrer. La balle s’y arrête.');
    } },
    { id: 's-prendre', t: 'Prendre la balle', c: function () {
      return '<p class="intro">Ces cartes dépendent de tes joueurs : place-les d’abord. Ici, les bleus ont la balle et attaquent vers le bas.</p>' + schemas([
        [portee({ de: 1, a: 5, moi: [], lui: [[3, -1]], balle: [1, 0], alt: 'Cases à 1 case de la balle : devant, derrière et à côté.' }, 1), 'À 1 case', 'Interception 1 ou Faute : il te faut un joueur sur une case allumée.'],
        [portee({ de: 1, a: 5, moi: [], lui: [[3, -1]], balle: [1, 0], alt: 'Cases à 2 cases ou moins de la balle.' }, 2), 'À 2 cases', 'Interception 2 : tu peux être un peu plus loin.']
      ]) +
        regle(['inter1', 'inter2'], 'Interception', 'Ton joueur le plus proche prend la balle, sans bouger. Tu rejoues.') +
        regle(['faute'], 'Faute', 'Comme une Interception 1, mais tu reçois un carton jaune.') +
        regle(['horsjeu'], 'Hors-jeu', 'Il faut un attaquant sans ballon dans ton camp, plus près de ton but que tous tes joueurs. La balle va à ton joueur le plus reculé. Tu rejoues.') + schemas([
          [{ de: 1, a: 5, moi: [[3, -1], [3, 1]], lui: [[4, 1], [2, -1]], balle: [1, 0], alt: 'Un bleu sans ballon est derrière tous les blancs : hors-jeu.' }, 'Hors-jeu', 'Le bleu du bas est derrière toute ta défense.'],
          [{ de: 1, a: 5, moi: [[2, 1], [3, 1]], lui: [[4, 1], [2, -1]], balle: [1, 0], alt: 'Un blanc est sur la même ligne que le bleu : pas de hors-jeu.' }, 'Pas hors-jeu', 'Un de tes joueurs est sur la même ligne que lui.']
        ]);
    } },
    { id: 's-tirer', t: 'Tirer', c: function () {
      return regle(['tir'], 'La carte Tir', 'Le tireur choisit en secret gauche, centre ou droite. Le gardien choisit ce qu’il couvre. On révèle.|Côté couvert : arrêté. Côté libre : but !') +
        '<ul class="cages">' + [['De la SHUKIK-ZONE', [1, 0, 0], 'Le gardien couvre 1 côté'], ['D’une des 4 cases autour', [1, 1, 0], 'Il couvre 2 côtés'], ['De la zone, avec Arrêt ou Corner', [1, 1, 0], 'Il couvre 2 côtés']].map(function (x) {
          return '<li><span class="cage">' + x[1].map(function (k) { return '<i' + (k ? ' class="g"' : '') + '></i>'; }).join('') + '</span><div><h3>' + x[0] + '</h3><p>' + x[2] + '</p></div></li>';
        }).join('') + '</ul>' +
        regle(['arret'], 'Arrêt', 'Sur un tir depuis la SHUKIK-ZONE, ton gardien couvre 2 côtés au lieu d’un.') +
        regle(['corner'], 'Corner', 'Même effet, mais si le tir est arrêté, l’attaquant garde la balle dans un coin. C’est ensuite à toi de jouer.') +
        '<h2>Après le tir</h2>' +
        simple('But', 'Tout le monde se replace. Celui qui a encaissé le but engage.') +
        simple('Arrêté', 'La balle va au joueur le plus reculé du défenseur, et c’est à lui de jouer.');
    } },
    { id: 's-des', t: 'Penalty et coup franc', c: function () {
      return '<p class="intro">Joue une carte Faute quand tu attaques, tout près du but. Ici, ce sont les dés qui décident.</p>' +
        regle(['faute'], 'Penalty', 'La balle est dans la SHUKIK-ZONE. Tu lances 2 dés et tu gardes le plus haut. Un double s’additionne. Le gardien lance 1 dé.') +
        '<ul class="lances">' + lance([2, 5], 5, 3, 'But', 'ok') + lance([3, 3], 6, 6, 'Corner', 'eg') + lance([1, 4], 4, 5, 'Arrêté', 'ko') + '</ul>' +
        regle(['faute'], 'Coup franc', 'La balle est sur une des 4 cases autour de la SHUKIK-ZONE. Chacun lance 1 dé.') +
        '<ul class="lances">' + lance([4], 4, 2, 'But', 'ok') + lance([3], 3, 3, 'Corner', 'eg') + lance([2], 2, 6, 'Arrêté', 'ko') + '</ul>' +
        simple('Égalité : corner', 'L’attaquant garde la balle dans un coin, puis c’est au défenseur de jouer.') +
        simple('Bon à savoir', 'Les cartes Arrêt et Corner ne servent pas ici. Une Faute jouée en attaque ne donne aucun carton.');
    } },
    { id: 's-cartons', t: 'Cartons', c: function () {
      const l = function (c, t, x) { return '<div class="regle"><div class="mcs n1"><span class="carton ' + c + '"></span></div><div><h3>' + t + '</h3><p>' + x + '</p></div></div>'; };
      return l('jaune', 'Carton jaune', 'Tu en reçois un chaque fois que tu prends la balle avec une carte Faute. Les jaunes s’effacent à la mi-temps.') +
        l('rouge', 'Carton rouge', 'Deux jaunes dans la même mi-temps. Ton joueur le plus loin de la balle sort. Tu finis le match à 2 joueurs.');
    } },
    { id: 's-fin', t: 'Fin de match', c: function () {
      return simple('La mi-temps', 'Elle s’arrête quand chacun a joué ' + R.tours + ' tours, même en pleine action. Reprendre la balle et rejouer compte dans le même tour.') +
        simple('La deuxième mi-temps', 'Chacun reprend son paquet complet, le mélange et prend ' + R.main + ' nouvelles cartes.') +
        simple('Le vainqueur', 'Celui qui a marqué le plus de buts gagne.') +
        '<h2>Égalité : tirs au but</h2><p>5 tirs chacun, à tour de rôle, avec les dés du penalty. Une égalité aux dés, c’est manqué.</p><ul class="lances">' + lance([6, 2], 6, 4, 'Marqué', 'ok') + lance([2, 2], 4, 4, 'Manqué', 'eg') + lance([1, 3], 3, 5, 'Manqué', 'ko') + '</ul><p>Toujours à égalité ? On continue, un tir chacun, jusqu’à ce que l’un marque et pas l’autre.</p>';
    } },
    { id: 's-cartes', t: 'Ton paquet', c: function () {
      const ROLE = { move: 'Conduire ou passer', inter: 'Prendre la balle', horsjeu: 'Prendre la balle', faute: 'Balle, ou penalty', tir: 'Tirer', arret: 'Couvrir 2 côtés', corner: 'Couvrir 2 côtés' };
      return '<p class="intro">' + taille() + ' cartes, les mêmes pour les deux joueurs. Touche une carte pour l’agrandir.</p><ul class="grille large">' + Object.keys(R.paquet).filter(function (t) { return R.paquet[t]; }).map(function (t) {
        return '<li>' + mini(t) + '<b>x ' + R.paquet[t] + '</b><span>' + ech(C[t].label) + '</span><small>' + ROLE[C[t].kind] + '</small></li>';
      }).join('') + '</ul>' + simple('Compte les cartes', 'Tu sais ce que l’autre a dans son paquet. S’il a déjà joué son Arrêt et son Corner, ton prochain tir est plus sûr.');
    } },
    { id: 's-conseils', t: 'Conseils', c: function () {
      return '<h2>En attaque</h2>' + notes(['Garde toujours une solution de passe dans l’autre couloir.', 'N’entre pas dans la SHUKIK-ZONE sans carte Tir ou Faute : tu perdrais un tour devant le but.', 'Surveille les joueurs adverses à 1 ou 2 cases de ta balle : ce sont eux qui peuvent intercepter.', 'Change de côté quand tu tires. Tes derniers choix se voient.']) +
        '<h2>En défense</h2>' + notes(['Deux joueurs sur la même ligne ferment les deux couloirs. Il faut alors une passe ou un dribble pour passer.', 'Approche-toi de la balle avant d’avoir la bonne carte. Le tour suivant, tu seras prêt.', 'Un attaquant campe près de ton but ? Avance ta défense et joue Hors-jeu.', 'Après un jaune, garde ta Faute pour l’attaque.']);
    } },
    { id: 's-plateau', t: 'Sur plateau', c: function () {
      const P = R.paquet, jeux = Math.max.apply(null, Object.keys(P).map(function (t) { return Math.ceil(2 * P[t] / C[t].count); }));
      return '<p class="intro">Pour jouer ce mode sur table, avec le plateau de Shukik.</p>' +
        simple('Il vous faut', '3 pions par joueur, de deux couleurs, et la SHUKIK-BALL.|Un paquet de ' + taille() + ' cartes chacun (détail dans « Ton paquet »). Avec le contenu du jeu de base, il faut ' + jeux + ' boîtes pour faire les deux paquets.|3 dés, pour les penaltys, les coups francs et les tirs au but.|De quoi compter ' + R.tours * 2 + ' tours par mi-temps : des jetons ou une feuille.') +
        simple('Le tir, sans écran', 'Sous la table, le tireur montre 1 doigt pour la gauche, 2 pour le centre, 3 pour la droite. Le gardien fait pareil.|S’il couvre 2 côtés, il montre celui qu’il laisse libre.|On révèle en même temps. Gauche et droite se comptent toujours du point de vue du tireur.') +
        simple('Arrêt et Corner', 'Le gardien pose sa carte avant de révéler. Le tireur, lui, ne change plus son choix.');
    } }
  ];

  /* ---------- sections ---------- */
  const CLASSIQUE = [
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
  let SECTIONS = CLASSIQUE; // livret affiché
  const ALIAS = { penalty: 'des', coupfranc: 'des', freekick: 'des', shot: 'tir', carton: 'cartons', rouge: 'cartons', jaune: 'cartons', shootout: 'tab', corner: 'tir', plateau: 'terrain', carte: 'cartes' };

  /* ---------- ouverture, navigation, fermeture ---------- */
  let ouvert = false, avant = null, courant = 0, boite = null, zoom = null, dansHistorique = false;
  const feuille = function () { return document.getElementById('sheet'); };
  const derriere = function () { return ['hud', 'menus'].map(function (i) { return document.getElementById(i); }).filter(Boolean); };

  function construire() {
    const el = document.createElement('div');
    el.className = 'livret'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'livret-t');
    el.innerHTML = '<header class="lv-tete"><h1 id="livret-t">Règles du jeu</h1><button type="button" class="lv-fermer" aria-label="Fermer les règles"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 2L12 9L20 2L22 4L15 12L22 20L20 22L12 15L4 22L2 20L9 12L2 4Z" fill="currentColor"/></svg></button>' +
      '<div class="lv-modes" role="group" aria-label="Mode de jeu"><button type="button" data-livret="c">Classique</button><button type="button" data-livret="s">Stratège</button></div></header>' +
      '<div class="lv-onglets" role="tablist" aria-label="Sections des règles"></div>' +
      '<div class="lv-page" id="lv-page" role="tabpanel" tabindex="0"></div>';
    el.querySelector('.lv-fermer').addEventListener('click', function () { son('tap'); fermer(); });
    el.querySelector('.lv-modes').addEventListener('click', function (e) { const b = e.target.closest('[data-livret]'); if (b) { son('tap'); livret(b.dataset.livret === 's' ? STRATEGE : CLASSIQUE); aller(0); } });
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
  function livret(l) {
    SECTIONS = l;
    boite.querySelectorAll('[data-livret]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.livret === 's') === (l === STRATEGE)); });
    boite.querySelector('.lv-onglets').innerHTML = l.map(function (s, i) {
      return '<button type="button" role="tab" id="lv-o-' + s.id + '" aria-controls="lv-page" data-i="' + i + '" tabindex="-1" aria-selected="false"><span>' + s.t + '</span></button>';
    }).join('');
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
    const c = C[t], n = c && (SECTIONS === STRATEGE ? R.paquet[t] : c.count);
    zoom = document.createElement('div');
    zoom.className = 'lv-zoom'; zoom.setAttribute('role', 'dialog'); zoom.setAttribute('aria-modal', 'true'); zoom.setAttribute('aria-label', c ? c.label : 'Dos de carte');
    zoom.innerHTML = '<div class="lv-zoom-in"><img class="carte" src="' + srcCarte(t) + '" alt="" width="480" height="691"><h3>' + ech(c ? c.label : 'Dos de carte') + '</h3><p>' +
      (c ? ech(c.short) + '.<br>' + (n > 1 ? n + ' exemplaires' : 'Un seul exemplaire') + (SECTIONS === STRATEGE ? ' dans ton paquet.' : ' dans le jeu.') : 'Toutes les cartes ont le même dos.') + '</p><button type="button" class="btn">Fermer</button></div>';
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
    const l = section === 'stratege' || /^s-/.test(section) ? STRATEGE : CLASSIQUE;
    const id = ALIAS[section] || section, i = Math.max(0, l.findIndex(function (s) { return s.id === id; }));
    if (ouvert) { reduire(); livret(l); aller(i, true); return; }
    avant = document.activeElement; ouvert = true;
    boite = construire();
    feuille().replaceChildren(boite);
    derriere().forEach(function (d) { d.inert = true; });
    livret(l); aller(i, true); pousser();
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

  S.Rules = { open: ouvrir, close: fermer, isOpen: function () { return ouvert; }, sections: CLASSIQUE.concat(STRATEGE).map(function (s) { return s.id; }) };
})(window.SHUKIK);
