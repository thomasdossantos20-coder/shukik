/* =====================================================================
   SHUKIK : mode Stratège. Moteur de règles et adversaire ordinateur.
   Même interface que engine.js : S.createStratege(opt) -> { state, legal, act, start, cardById, stratege:true }

   Chacun a 3 joueurs sur les cases et son propre paquet, identique à celui d'en face.
   Un tour : 1. pick  regarder 3 cartes, en garder 1 (les autres repassent sous le paquet)
             2. turn  un pas gratuit pour un joueur sans ballon (step), puis une carte (play),
                      ou jeter une carte (discard) pour faire 2 pas de plus, puis end
   Carte Tir : aim (le tireur choisit un côté) puis dive (le gardien).
   Penalty, coup franc et tirs au but : aux dés, comme dans engine.js (phase dice, action roll).
   Distance entre deux cases : lignes + couloir. La SHUKIK-ZONE touche ses 4 cases voisines.
   ===================================================================== */
(function (S) {
  'use strict';
  const G = S.geo;
  const REGLES = S.STRATEGE = {
    tours: 12, voir: 3, pas: 1, pasJeter: 2, main: 5, // tours par joueur et par mi-temps
    dribble: 3,   // à partir de cette valeur, un Déplacement passe un adversaire
    loin: true,   // un Tir est permis juste devant la SHUKIK-ZONE, le gardien couvre alors 2 côtés
    paquet: { move1: 4, move2: 7, move3: 5, move4: 2, inter1: 2, inter2: 1, horsjeu: 1, faute: 2, tir: 5, arret: 1, corner: 1 }
  };
  const COTES = [-1, 0, 1];
  const meme = (a, b) => a.row === b.row && a.lane === b.lane;
  const zone = c => c.lane === 0;
  function ecart(a, b) {
    const d = Math.abs(a.row - b.row);
    return zone(a) || zone(b) ? Math.max(1, d) : d + (a.lane === b.lane ? 0 : 1);
  }
  // ligne comptée depuis le but que p défend (1) jusqu'à celui qu'il attaque (2N)
  const avance = (p, row) => (p === 0 ? row : G.rows() + 1 - row);
  const copie = x => JSON.parse(JSON.stringify(x));

  S.createStratege = function (opt, reprise) {
    opt = opt || {};
    let ev = [], graine = (opt.seed != null ? opt.seed : Math.random() * 4294967296) >>> 0;
    const rand = () => { graine = graine + 0x6D2B79F5 | 0; let t = Math.imul(graine ^ graine >>> 15, 1 | graine); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const st = reprise || {
      names: opt.names || ['Joueur 1', 'Joueur 2'], format: 'stratege', half: 0,
      starter: opt.starter != null ? opt.starter : Math.floor(rand() * 2),
      phase: 'ready', active: 0, possession: 0, ball: { row: 0, lane: 0 }, holder: 0,
      pions: [[], []], hands: [[], []], decks: [[], []], vus: null, uid: 0,
      left: 0, total: 0, pas: 0, fini: false, extraTime: false,
      score: [0, 0], yellow: [0, 0], red: [false, false], duel: null, dice: null, cotes: [[], []],
      shootout: null, winner: null, stats: { shots: [0, 0], saves: [0, 0], steals: [0, 0], fouls: [0, 0] }
    };
    const photo = () => ({ pions: copie(st.pions), balle: Object.assign({}, st.ball), poss: st.possession, porteur: st.holder });
    const emit = (type, d) => { ev.push(Object.assign({ type: type }, d)); };
    const place = (type, d) => emit(type, Object.assign({ photo: photo() }, d));
    const occupe = c => st.pions[0].some(x => meme(x, c)) || st.pions[1].some(x => meme(x, c));

    /* ---------- mise en place ---------- */
    function engager(p) { // p engage : positions de départ, balle à son meneur
      const l = (q, k) => (q === 0 ? k : G.rows() + 1 - k), g = p === 0 ? -1 : 1, a = 1 - p;
      st.pions[p] = [{ row: l(p, 4), lane: g }, { row: l(p, 4), lane: -g }, { row: l(p, 2), lane: g }].slice(0, st.red[p] ? 2 : 3);
      st.pions[a] = [{ row: l(a, 3), lane: g }, { row: l(a, 3), lane: -g }, { row: l(a, 1), lane: g }].slice(0, st.red[a] ? 2 : 3);
      st.possession = p; tenir(p, 0);
    }
    function tenir(p, i) { st.possession = p; st.holder = i; st.ball = Object.assign({}, st.pions[p][i]); }
    function melanger(t) { for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), x = t[i]; t[i] = t[j]; t[j] = x; } return t; }
    function startHalf(n) {
      st.yellow = [0, 0]; st.half = n; st.left = st.total = REGLES.tours * 2; st.vus = null; st.duel = null;
      [0, 1].forEach(p => {
        const d = []; Object.keys(REGLES.paquet).forEach(t => { for (let i = 0; i < REGLES.paquet[t]; i++) d.push({ id: ++st.uid, type: t }); });
        melanger(d); st.hands[p] = d.splice(0, REGLES.main); st.decks[p] = d;
      });
      const q = n === 1 ? st.starter : 1 - st.starter; engager(q);
      place('halfStart', { half: n, player: q, hands: [st.hands[0].slice(), st.hands[1].slice()], sabot: st.left });
      tour(q);
    }

    /* ---------- tours ---------- */
    function tour(p) { // un nouveau tour commence
      if (st.left <= 0) return endHalf();
      st.left--; st.active = p; st.pas = REGLES.pas; st.fini = false; st.duel = null;
      emit('turn', { player: p, attacking: st.possession === p, left: st.left });
      piocher(p);
    }
    function piocher(p) {
      st.active = p; st.vus = st.decks[p].splice(0, REGLES.voir);
      st.phase = st.vus.length ? 'pick' : 'turn';
    }
    function endHalf() {
      emit('halfEnd', { half: st.half, score: st.score.slice() });
      if (st.half === 1) { st.phase = 'halftime'; st.active = 1 - st.starter; return; }
      if (st.score[0] !== st.score[1]) return finish(st.score[0] > st.score[1] ? 0 : 1);
      st.half = 3; st.shootout = { shots: [[], []] };
      emit('shootoutStart', { player: st.starter }); auxDes('shootout', st.starter);
    }
    const tally = () => [0, 1].map(p => st.shootout.shots[p].filter(Boolean).length);
    function finish(w) { st.winner = w; st.phase = 'over'; emit('over', { winner: w, score: st.score.slice(), shootout: st.shootout ? tally() : null }); }

    /* ---------- coups possibles ---------- */
    // cases où le porteur peut conduire la balle : vers l'avant ou d'un couloir à l'autre, sans traverser personne
    function conduites(p, n) {
      const d0 = st.ball, but = G.goalRow(p), vus = [], out = [], fort = n >= REGLES.dribble; let bord = [{ row: d0.row, lane: d0.lane, f: 0 }];
      const adv = x => st.pions[1 - p].some(y => meme(x, y)), ami = x => st.pions[p].some(y => meme(x, y));
      if (zone(d0)) return out;
      for (let k = 1; k <= n; k++) {
        const suite = [];
        bord.forEach(c => {
          const v = [{ row: c.row, lane: -c.lane }];
          if (c.row !== but) v.push({ row: c.row + G.dir(p), lane: c.lane });
          if (ecart(c, { row: but, lane: 0 }) === 1) v.push({ row: but, lane: 0 });
          v.forEach(x => {
            const passe = adv(x); x.f = c.f + (passe ? 1 : 0);
            if (meme(x, d0) || x.f > (fort ? 1 : 0) || ami(x) || vus.some(y => meme(x, y) && y.f <= x.f)) return;
            vus.push(x); if (!passe && !out.some(y => meme(x, y))) out.push({ row: x.row, lane: x.lane, how: 'carry' });
            if (!zone(x)) suite.push(x);
          });
        });
        bord = suite;
      }
      return out;
    }
    // une passe droite est coupée par un adversaire placé entre les deux ; en changeant de couloir, elle passe
    function coupee(p, a, b) {
      if (zone(a) || a.lane !== b.lane) return false;
      const lo = Math.min(a.row, b.row), hi = Math.max(a.row, b.row);
      return st.pions[1 - p].some(x => x.lane === a.lane && x.row > lo && x.row < hi);
    }
    const passes = (p, n) => st.pions[p].filter((x, i) => i !== st.holder && ecart(st.ball, x) <= n && !coupee(p, st.ball, x)).map(x => ({ row: x.row, lane: x.lane, how: 'pass' }));
    // hors-jeu : un attaquant sans ballon, dans le camp de p, derrière tous les joueurs de p
    function horsJeu(p) {
      const dernier = Math.min.apply(null, st.pions[p].map(x => avance(p, x.row)));
      return st.pions[1 - p].some((x, i) => i !== st.holder && avance(p, x.row) <= G.N() && avance(p, x.row) < dernier);
    }
    function voleur(p, n) { // le joueur de p le plus proche de la balle, à n cases au plus
      let b = -1, bd = n + .5;
      st.pions[p].forEach((x, i) => { const d = ecart(x, st.ball); if (d < bd) { bd = d; b = i; } });
      return b;
    }
    function coups(p) {
      const out = [], att = st.possession === p, dansZone = G.isZone(st.ball, p), pres = !dansZone && avance(p, st.ball.row) >= G.rows() - S.BOARD.freeKickRows;
      st.hands[p].forEach(c => {
        const d = S.CARDS[c.type], add = (use, t) => out.push(t ? { type: 'play', card: c.id, use: use, targets: t } : { type: 'play', card: c.id, use: use });
        if (att) {
          if (d.kind === 'move') { const t = conduites(p, d.value).concat(passes(p, d.value)); if (t.length) add('move', t); }
          else if (d.kind === 'tir' && (dansZone || pres && REGLES.loin)) add('shot');
          else if (d.kind === 'faute' && dansZone) add('penalty');
          else if (d.kind === 'faute' && pres) add('freekick');
        } else if (d.kind === 'inter' && voleur(p, d.value) >= 0) add('steal');
        else if (d.kind === 'faute' && voleur(p, 1) >= 0) add('foul');
        else if (d.kind === 'horsjeu' && horsJeu(p)) add('offside');
      });
      return out;
    }
    function pas(p) {
      const out = []; if (st.pas <= 0) return out;
      st.pions[p].forEach((x, i) => {
        if (st.possession === p && i === st.holder) return; // le porteur n'avance qu'avec une carte
        const t = [{ row: x.row + 1, lane: x.lane }, { row: x.row - 1, lane: x.lane }, { row: x.row, lane: -x.lane }].filter(c => c.row >= 1 && c.row <= G.rows() && !occupe(c));
        if (t.length) out.push({ type: 'step', pion: i, from: { row: x.row, lane: x.lane }, targets: t });
      });
      return out;
    }
    function legal() {
      const p = st.active, r = { player: p, phase: st.phase, attacking: st.possession === p, actions: [], pas: st.pas, fini: st.fini };
      if (st.phase === 'pick') { r.cards = st.vus.slice(); r.actions = st.vus.map(c => ({ type: 'keep', card: c.id })); }
      else if (st.phase === 'turn') {
        r.actions = pas(p);
        if (st.fini) r.actions.push({ type: 'end' });
        else r.actions = r.actions.concat(coups(p), st.hands[p].map(c => ({ type: 'discard', card: c.id })));
      } else if (st.phase === 'aim') { r.duel = { kind: st.duel.kind, attacker: p }; r.actions = COTES.map(c => ({ type: 'aim', side: c })); }
      else if (st.phase === 'dive') {
        r.duel = { kind: st.duel.kind, attacker: 1 - p, couvre: st.duel.loin ? 2 : 1, loin: !!st.duel.loin };
        const deux = card => COTES.map(c => ({ type: 'dive', sides: COTES.filter(x => x !== c), open: c, card: card }));
        r.actions = r.duel.couvre === 2 ? deux() : COTES.map(c => ({ type: 'dive', sides: [c] }));
        if (!st.duel.loin) ['arret', 'corner'].forEach(t => { const c = st.hands[p].find(x => x.type === t); if (c) r.actions = r.actions.concat(deux(c.id)); });
      } else if (st.phase === 'dice') { r.dice = st.dice; r.actions = [{ type: 'roll' }]; }
      else if (st.phase === 'halftime') r.actions = [{ type: 'continue' }];
      return r;
    }

    /* ---------- actions ---------- */
    function take(p, id) { const i = st.hands[p].findIndex(c => c.id === id); if (i < 0) throw new Error('Carte absente de la main'); return st.hands[p].splice(i, 1)[0]; }
    // un joueur ne reste dans la SHUKIK-ZONE qu'avec le ballon : sinon il ressort sur la case libre la plus proche
    function sortirZone() {
      st.pions.forEach((l, p) => l.forEach((x, i) => {
        if (!zone(x) || (p === st.possession && i === st.holder)) return;
        const d = x.row === 1 ? 1 : -1, c = [];
        for (let k = 1; k < G.rows(); k++) c.push({ row: x.row + d * k, lane: -1 }, { row: x.row + d * k, lane: 1 });
        const t = c.find(y => !occupe(y)); x.row = t.row; x.lane = t.lane;
      }));
    }
    function viser(p) { st.duel = { kind: 'shot', loin: !zone(st.ball) }; st.phase = 'aim'; st.active = p; }
    function auxDes(kind, p) { st.dice = { kind: kind, attacker: p }; st.phase = 'dice'; st.active = p; emit('diceReady', { kind: kind, attacker: p }); }
    // penalty et tirs au but : 2 dés, le plus haut, un double s'additionne ; coup franc : 1 dé. Le gardien lance 1 dé.
    function lancer() {
      const de = () => 1 + Math.floor(rand() * 6), k = st.dice.kind, att = st.dice.attacker, p = 1 - att;
      const a = k === 'freekick' ? [de()] : [de(), de()], t = a.length === 1 ? a[0] : a[0] === a[1] ? a[0] + a[1] : Math.max(a[0], a[1]), d = de();
      const r = d > t ? 'saved' : d === t ? 'corner' : 'goal';
      emit('dice', { kind: k, attacker: att, attack: a, attackTotal: t, defense: d, result: r });
      if (k === 'shootout') {
        const so = st.shootout; so.shots[att].push(r === 'goal'); const n = tally();
        emit('shootoutShot', { player: att, result: r, tally: n, shots: copie(so.shots) });
        const n0 = so.shots[0].length, n1 = so.shots[1].length;
        if (n0 === n1 && n0 >= 5 && n[0] !== n[1]) return finish(n[0] > n[1] ? 0 : 1);
        return auxDes('shootout', p);
      }
      st.dice = null;
      if (r === 'goal') return marquer(att, k);
      st.stats.saves[p]++;
      if (r === 'corner') { emit('cornerWon', { player: att, how: k }); return auCorner(att); }
      arreter(p, k);
    }
    function marquer(att, how, tir) {
      st.score[att]++; emit('goal', { player: att, how: how, score: st.score.slice(), tir: tir });
      engager(1 - att); place('kickoff', { player: 1 - att }); tour(1 - att);
    }
    function auCorner(att, cote) { // l'attaquant garde la balle, dans un coin libre
      const x = st.pions[att][st.holder], r = G.goalRow(att), l = [-1, 1].filter(q => !occupe({ row: r, lane: q }));
      if (l.length) { x.row = r; x.lane = l.indexOf(cote) >= 0 ? cote : l[0]; }
      tenir(att, st.holder); place('cornerPlaced', { player: att, ball: Object.assign({}, st.ball) }); tour(1 - att);
    }
    function arreter(p, how, tir) {
      tenir(p, dernier(p)); sortirZone();
      place('saved', { player: p, how: how, ball: Object.assign({}, st.ball), tir: tir }); tour(p);
    }
    function dernier(p) { let b = 0; st.pions[p].forEach((x, i) => { if (avance(p, x.row) < avance(p, st.pions[p][b].row)) b = i; }); return b; }
    function resoudre(p, a) { // carte Tir : p garde le but
      const att = 1 - p, cote = st.duel.side, c = a.card != null ? take(p, a.card) : null, pris = a.sides.indexOf(cote) >= 0;
      if (c) emit('play', { player: p, card: c, use: c.type === 'arret' ? 'save' : 'deflect' });
      st.cotes[att].push(cote);
      const tir = { side: cote, sides: a.sides.slice(), kind: 'shot' };
      emit('duel', Object.assign({ player: p, attacker: att, saved: pris }, tir));
      emit('shot', { player: att, tir: tir });
      if (!pris) return marquer(att, 'shot', tir);
      st.stats.saves[p]++;
      if (c && c.type === 'corner') { emit('saved', { player: p, how: 'deflect', ball: null, tir: tir }); emit('cornerWon', { player: att, how: 'card' }); return auCorner(att, cote); }
      arreter(p, c ? 'card' : 'shot', tir);
    }

    function act(a) {
      ev = []; const L = legal(), p = L.player;
      const ok = L.actions.find(x => x.type === a.type && (x.card == null || x.card === a.card) && (a.card == null || x.card === a.card) && (x.pion == null || x.pion === a.pion) && (x.side == null || x.side === a.side) && (!x.sides || x.sides.join() === (a.sides || []).join()));
      const cible = ok && ok.targets && (a.target ? ok.targets.find(t => meme(t, a.target)) : ok.targets.length === 1 && ok.targets[0]);
      if (!ok || (ok.targets && !cible)) throw new Error('Action interdite : ' + JSON.stringify(a));
      if (a.type === 'continue') { startHalf(2); return ev; }
      if (a.type === 'keep') {
        const c = st.vus.find(x => x.id === a.card); st.decks[p] = st.decks[p].concat(st.vus.filter(x => x !== c)); st.vus = null;
        st.hands[p].push(c); st.phase = 'turn'; emit('draw', { player: p, card: c, left: st.left }); return ev;
      }
      if (a.type === 'step') {
        const x = st.pions[p][a.pion], de = { row: x.row, lane: x.lane }; x.row = cible.row; x.lane = cible.lane; st.pas--;
        place('step', { player: p, pion: a.pion, from: de, to: { row: x.row, lane: x.lane } });
        if (st.fini && st.pas <= 0) tour(1 - p); return ev;
      }
      if (a.type === 'end') { tour(1 - p); return ev; }
      if (a.type === 'discard') { emit('discard', { player: p, card: take(p, a.card) }); st.fini = true; st.pas += REGLES.pasJeter; return ev; }
      if (a.type === 'aim') { st.duel.side = a.side; st.phase = 'dive'; st.active = 1 - p; return ev; }
      if (a.type === 'roll') { lancer(); return ev; }
      if (a.type === 'dive') { resoudre(p, ok); return ev; }

      const c = take(p, a.card), use = ok.use; emit('play', { player: p, card: c, use: use, how: cible ? cible.how : null });
      if (use === 'move') {
        const de = Object.assign({}, st.ball), z = G.isZone(cible, p) && !G.isZone(de, p);
        if (cible.how === 'carry') { const x = st.pions[p][st.holder]; x.row = cible.row; x.lane = cible.lane; tenir(p, st.holder); }
        else tenir(p, st.pions[p].findIndex(x => meme(x, cible)));
        sortirZone();
        place('move', { player: p, from: de, to: { row: st.ball.row, lane: st.ball.lane }, how: cible.how, cross: cible.how === 'pass' && de.lane !== 0 && de.lane !== st.ball.lane });
        if (z) emit('enterZone', { player: p }); tour(1 - p);
      } else if (use === 'steal' || use === 'foul' || use === 'offside') {
        st.stats.steals[p]++; const v = use === 'offside' ? dernier(p) : voleur(p, use === 'foul' ? 1 : S.CARDS[c.type].value);
        tenir(p, v); sortirZone(); place('steal', { player: p, how: use });
        if (use === 'foul') { // la faute se paie : deux jaunes dans la mi-temps, et l'équipe finit à deux
          st.stats.fouls[p]++; st.yellow[p]++; emit('yellow', { player: p, count: st.yellow[p] });
          if (st.yellow[p] >= 2 && !st.red[p]) {
            st.red[p] = true; let k = -1, d = -1; st.pions[p].forEach((x, i) => { if (i !== st.holder && ecart(x, st.ball) > d) { d = ecart(x, st.ball); k = i; } });
            st.pions[p].splice(k, 1); if (k < st.holder) st.holder--; place('red', { player: p });
          }
        }
        piocher(p); // même tour : il repioche et rejoue
      } else { st.stats.shots[p]++; if (use === 'shot') viser(p); else auxDes(use, p); }
      return ev;
    }
    return { stratege: true, state: st, legal: legal, act: act, geo: G, ecart: ecart,
      start: function () { ev = []; emit('toss', { player: st.starter }); startHalf(1); return ev; },
      cardById: (p, id) => st.hands[p].find(c => c.id === id) || (st.vus || []).find(c => c.id === id) };
  };

  /* ================= ordinateur =================
     Il essaie chacun de ses coups et garde la meilleure position. Il ne lit ni la main ni le paquet d'en face. */
  const BUT = 100;
  function chemin(st, p) { // nombre de cases pour amener la balle dans la zone, en contournant les joueurs
    const but = { row: G.goalRow(p), lane: 0 }; if (G.isZone(st.ball, p)) return 0;
    const pris = c => st.pions[1 - p].some(x => meme(x, c)), vus = {}, f = [[st.ball, 0]];
    while (f.length) {
      const q = f.shift(), c = q[0], k = q[1]; if (ecart(c, but) === 1) return k + 1;
      const v = [{ row: c.row, lane: -c.lane }]; if (c.row !== but.row) v.push({ row: c.row + G.dir(p), lane: c.lane });
      v.forEach(x => { const id = x.row + '/' + x.lane; if (!vus[id] && !pris(x)) { vus[id] = 1; f.push([x, k + 1]); } });
    }
    return ecart(st.ball, but) + 3.5; // mur complet : il faudra une passe
  }
  function noter(g, p) { // position vue par p, à la fin de son tour
    const st = g.state, a = st.possession, d = 1 - a, h = st.hands[p].map(c => c.type), n = t => h.filter(x => x === t).length;
    let v = 0; const loin = chemin(st, a), arme = a === p ? n('tir') + n('faute') : 1;
    let att = 30 - loin * 4.2; if (loin === 0) att = arme ? 52 : 30;
    // pression : adversaires en position d'intercepter
    st.pions[d].forEach(x => { const e = g.ecart(x, st.ball); if (e <= 1) att -= 5; else if (e === 2) att -= 2.5; else if (e === 3) att -= .8; });
    // solutions : coéquipiers démarqués devant ou à hauteur
    st.pions[a].forEach((x, i) => { if (i === st.holder) return; const av = avance(a, x.row) - avance(a, st.ball.row), e = g.ecart(x, st.ball); if (av >= 0 && e <= 3) att += 1.5 + av * .9; });
    // une ligne battue par l'attaque ne défend plus
    st.pions[d].forEach(x => { if (avance(a, x.row) < avance(a, st.ball.row)) att += 1.6; });
    v += a === p ? att : -att;
    // risque de hors-jeu
    const q = 1 - p, dern = Math.min.apply(null, st.pions[q].map(x => avance(q, x.row)));
    if (a === p) st.pions[p].forEach((x, i) => { if (i !== st.holder && avance(q, x.row) <= G.N() && avance(q, x.row) < dern) v -= 2.2; });
    // la main : variété, et de quoi conclure
    const V = { move1: 1.2, move2: 2.2, move3: 3.2, move4: 3.6, inter1: 2.2, inter2: 3.4, inter3: 4, horsjeu: 1.4, faute: 3.4, tir: 3.6, arret: 2.4, corner: 1.8 };
    Object.keys(V).forEach(t => { const k = n(t); for (let i = 0; i < k; i++) v += V[t] * Math.pow(.45, i); });
    const dep = n('move1') + n('move2') + n('move3') + n('move4'); if (!dep) v -= 4; else if (dep === 1) v -= 1.2; if (!n('tir') && !n('faute')) v -= 2.5; if (!n('inter1') && !n('inter2') && !n('inter3') && !n('faute')) v -= 1.8;
    v += (st.score[p] - st.score[q]) * BUT - (st.red[p] ? 32 : st.yellow[p] * 7) + (st.red[q] ? 32 : 0);
    return v;
  }
  // copie de travail : la main et le paquet adverses n'y sont pas lus par noter()
  const essai = g => S.createStratege({ seed: 1 }, copie(g.state));
  function meilleur(g, p, prof) { // meilleure suite du tour en cours ; renvoie [note, premier coup]
    const L = g.legal(), st = g.state; let bv = -1e9, ba = null;
    const voir = (a, v) => { if (v > bv) { bv = v; ba = a; } }, vus = {};
    L.actions.forEach(a => {
      const type = a.card != null ? g.cardById(p, a.card).type : '';
      (a.targets || [null]).forEach(t => {
        const k = [a.type, type, a.pion, t && t.row, t && t.lane].join(); if (vus[k]) return; vus[k] = 1;
        const x = t ? Object.assign({}, a, { target: { row: t.row, lane: t.lane } }) : a;
        if (a.use === 'shot') return voir(x, noter(g, p) + BUT * (zone(st.ball) ? .58 : .22));
        if (a.use === 'penalty') return voir(x, noter(g, p) + BUT * .64);
        if (a.use === 'freekick') return voir(x, noter(g, p) + BUT * .38);
        const e = essai(g); e.act(x);
        if (e.state.active !== p || e.state.half !== st.half || (e.state.phase !== 'turn' && e.state.phase !== 'pick')) return voir(x, noter(e, p));
        if (e.state.phase === 'pick') return voir(x, noter(e, p) + 9); // il a pris la balle et rejoue
        if (prof > 0) voir(x, meilleur(e, p, prof - 1)[0]);
      });
    });
    return [bv, ba];
  }
  // côté le moins attendu, ou le plus probable : il apprend tes habitudes
  function habitude(l) { const n = {}; COTES.forEach(c => { n[c] = 1.2; }); l.slice(-8).forEach((c, i, t) => { n[c] += .5 + .7 * (i + 1) / t.length; }); return n; }
  function tirage(poids) { let s = 0; COTES.forEach(c => { s += poids[c]; }); let r = Math.random() * s; for (const c of COTES) { r -= poids[c]; if (r <= 0) return c; } return 0; }

  S.aiStratege = function (g) {
    const L = g.legal(), st = g.state, p = L.player;
    if (L.phase === 'pick') {
      let b = null, bv = -1e9;
      L.cards.forEach(c => { const e = essai(g); e.act({ type: 'keep', card: c.id }); const v = meilleur(e, p, 1)[0]; if (v > bv) { bv = v; b = c; } });
      return { type: 'keep', card: b.id };
    }
    if (L.phase === 'turn') return meilleur(g, p, L.fini ? 3 : 2)[1];
    if (L.phase === 'aim') { const n = habitude(st.cotes[p]), q = {}; COTES.forEach(c => { q[c] = 1 / n[c]; }); return { type: 'aim', side: tirage(q) }; }
    if (L.phase === 'dive') {
      const n = habitude(st.cotes[1 - p]), cartes = L.actions.filter(a => a.card != null), arret = cartes.filter(a => g.cardById(p, a.card).type === 'arret');
      const l = arret.length ? arret : cartes.length ? cartes : L.actions, q = {}; COTES.forEach(c => { q[c] = 0; });
      if (l[0].sides.length === 2) { COTES.forEach(c => { q[c] = 1 / n[c]; }); const o = tirage(q); return l.find(a => a.open === o); }
      const c = tirage(n); return l.find(a => a.sides[0] === c);
    }
    return L.actions[0];
  };
})(window.SHUKIK);
