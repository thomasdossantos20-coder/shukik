/* =====================================================================
   SHUKIK : moteur de règles. Aucun affichage ici.
   const g = SHUKIK.createGame({ names:['A','B'], format:'complet', seed, starter })
   g.start()        -> événements
   g.legal()        -> { player, phase, ... , actions:[...] }
   g.act(action)    -> événements (à animer dans l'ordre)
   g.state          -> état lisible (ne jamais le modifier de l'extérieur)
   Voir CONTRAT.md pour le détail.
   ===================================================================== */
(function (S) {
  'use strict';

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---- Géométrie. Lignes 1..2N ; joueur 0 attaque vers 2N, joueur 1 vers 1.
     lane : -1 gauche, 1 droite, 0 = case centrale (surface) ou rond central.
     row 0 + lane 0 = rond central (engagement). ---- */
  const G = {
    N: () => S.BOARD.rowsPerHalf,
    rows: () => S.BOARD.rowsPerHalf * 2,
    dir: p => (p === 0 ? 1 : -1),
    goalRow: p => (p === 0 ? G.rows() : 1), // ligne de la surface que p attaque
    isCenter: b => b.row === 0,
    isZone: (b, p) => b.row === G.goalRow(p) && b.lane === 0,
    isCorner: (b, p) => b.row === G.goalRow(p) && b.lane !== 0,
    // distance jusqu'à la ligne de la surface attaquée par p
    dist: (b, p) => b.row === 0 ? G.N() : Math.abs(G.goalRow(p) - b.row),
    // zone de coup franc : tout ce qui entoure la surface attaquée par p, coins compris. Une zone, une règle.
    isFreeKick: function (b, p) {
      return b.row !== 0 && !G.isZone(b, p) && G.dist(b, p) <= S.BOARD.freeKickRows;
    },
    // la balle est-elle dans le camp défendu par p ?
    inCampOf: function (b, p) {
      if (b.row === 0) return false;
      return p === 0 ? b.row <= G.N() : b.row > G.N();
    },
    // cases d'arrivée possibles pour p avec une valeur n
    targets: function (b, p, n) {
      if (G.isZone(b, p)) return [];
      if (G.isCorner(b, p)) return [{ row: G.goalRow(p), lane: 0 }];
      const d = G.dist(b, p);
      if (n >= d) return [{ row: G.goalRow(p), lane: 0 }];
      let r;
      if (b.row === 0) r = p === 0 ? G.N() + n : G.N() + 1 - n;
      else r = b.row + G.dir(p) * n;
      return [{ row: r, lane: -1 }, { row: r, lane: 1 }];
    },
    zoneOf: p => ({ row: G.goalRow(1 - p), lane: 0 }) // surface défendue par p
  };
  S.geo = G;

  S.createGame = function (opt) {
    opt = opt || {};
    const rand = rng(opt.seed != null ? opt.seed : (Math.random() * 4294967296));
    const die = () => 1 + Math.floor(rand() * 6);
    const fmt = S.MATCH.formats[opt.format] || S.MATCH.formats.complet;
    let uid = 0, ev = [];
    const emit = (type, data) => { ev.push(Object.assign({ type: type }, data)); };

    const st = {
      names: opt.names || ['Joueur 1', 'Joueur 2'],
      format: opt.format || 'complet',
      half: 0,                 // 1, 2, puis 3 = tirs au but
      starter: opt.starter != null ? opt.starter : Math.floor(rand() * 2),
      phase: 'ready',          // ready | turn | save | corner | dice | halftime | over
      active: 0,               // joueur qui doit agir
      possession: 0,           // joueur qui a la balle
      ball: { row: 0, lane: 0 },
      hands: [[], []],
      sabot: [], discard: [],
      sabotTotal: fmt.sabot,
      score: [0, 0],
      yellow: [0, 0], red: [false, false],
      skipDraw: [false, false],     // prochain tour sans pioche
      extraTime: false,             // temps additionnel
      passes: 0,
      dice: null,                   // { kind:'penalty'|'freekick'|'shootout', attacker, attack, attackTotal } : attack est rempli quand le tireur a lancé
      shootout: null,               // { shots:[[],[]], turn }
      winner: null,
      stats: { shots: [0, 0], saves: [0, 0], steals: [0, 0], fouls: [0, 0] }
    };

    /* ---------- mise en place ---------- */
    function buildDeck() {
      const d = [];
      Object.keys(S.CARDS).forEach(t => {
        for (let i = 0; i < S.CARDS[t].count; i++) d.push({ id: ++uid, type: t });
      });
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1)); const x = d[i]; d[i] = d[j]; d[j] = x;
      }
      return d;
    }
    function startHalf(n) {
      st.half = n;
      const deck = buildDeck();
      st.hands = [[], []]; st.discard = [];
      st.skipDraw = [false, false]; st.extraTime = false; st.passes = 0;
      for (let i = 0; i < S.MATCH.handSize; i++) {
        for (let p = 0; p < 2; p++) {
          if (st.red[p] && i === S.MATCH.handSize - 1) continue; // carton rouge : 4 cartes
          st.hands[p].push(deck.pop());
        }
      }
      st.sabot = deck.slice(0, Math.min(deck.length, fmt.sabot));
      st.sabotTotal = st.sabot.length;
      st.ball = { row: 0, lane: 0 };
      const first = n === 1 ? st.starter : 1 - st.starter;
      emit('halfStart', { half: n, player: first, hands: [st.hands[0].slice(), st.hands[1].slice()], sabot: st.sabot.length });
      st.possession = first;
      beginTurn(first);
    }

    /* ---------- tours ---------- */
    function draw(p) {
      if (st.skipDraw[p]) { st.skipDraw[p] = false; return; }
      if (!st.sabot.length) return;
      const c = st.sabot.pop();
      st.hands[p].push(c);
      emit('draw', { player: p, card: c, left: st.sabot.length });
      if (!st.sabot.length && !st.extraTime) { st.extraTime = true; emit('extraTime', {}); }
    }
    function beginTurn(p) {
      st.phase = 'turn'; st.active = p; st.dice = null;
      emit('turn', { player: p, attacking: st.possession === p });
      draw(p);
      // temps additionnel : un joueur sans coup possible est bloqué, il passe
      if (st.extraTime && !playable(p).length) {
        emit('blocked', { player: p });
        doPass(p);
      }
    }
    // l'attaquant passe son tour : la balle change de camp, là où elle est
    function rendre(p) {
      if (st.possession !== p) return;
      st.possession = 1 - p;
      emit('rendu', { player: 1 - p, from: p });
    }
    function doPass(p) {
      st.passes++;
      if (st.passes >= 2) return endHalf();
      rendre(p);
      beginTurn(1 - p);
    }
    function endHalf() {
      st.dice = null;
      emit('halfEnd', { half: st.half, score: st.score.slice() });
      if (st.half === 1) { st.phase = 'halftime'; st.active = 1 - st.starter; return; }
      if (st.score[0] !== st.score[1]) return finish(st.score[0] > st.score[1] ? 0 : 1);
      st.half = 3;
      st.shootout = { shots: [[], []], turn: st.starter };
      emit('shootoutStart', { player: st.starter });
      askDice('shootout', st.starter);
    }
    function finish(w) {
      st.winner = w; st.phase = 'over';
      emit('over', { winner: w, score: st.score.slice(), shootout: st.shootout ? tally() : null });
    }

    /* ---------- coups possibles ---------- */
    function playable(p) {
      const h = st.hands[p], b = st.ball, out = [];
      const attacking = st.possession === p;
      const hasMove = h.some(c => S.CARDS[c.type].kind === 'move');
      h.forEach(c => {
        const d = S.CARDS[c.type];
        if (attacking) {
          if (d.kind === 'move' || (d.kind === 'inter' && !hasMove)) {
            const t = G.targets(b, p, d.value);
            if (t.length) out.push({ type: 'play', card: c.id, use: 'move', targets: t });
          } else if (d.kind === 'tir' && G.isZone(b, p)) {
            out.push({ type: 'play', card: c.id, use: 'shot' });
          } else if (d.kind === 'faute' && G.isZone(b, p)) {
            out.push({ type: 'play', card: c.id, use: 'penalty' });
          } else if (d.kind === 'faute' && G.isFreeKick(b, p)) {
            out.push({ type: 'play', card: c.id, use: 'freekick' });
          }
        } else {
          if (d.kind === 'inter') out.push({ type: 'play', card: c.id, use: 'steal', targets: G.targets(b, p, d.value) });
          else if (d.kind === 'faute') out.push({ type: 'play', card: c.id, use: 'foul' });
          else if (d.kind === 'horsjeu' && G.inCampOf(b, p)) out.push({ type: 'play', card: c.id, use: 'offside' });
        }
      });
      return out;
    }

    function legal() {
      const p = st.active, r = { player: p, phase: st.phase, attacking: st.possession === p, actions: [] };
      if (st.phase === 'turn') {
        r.actions = playable(p);
        if (st.extraTime) r.actions.push({ type: 'pass' });
        else st.hands[p].forEach(c => r.actions.push({ type: 'discard', card: c.id }));
      } else if (st.phase === 'save') {
        r.actions = saves(p);
      } else if (st.phase === 'corner') {
        r.actions = [{ type: 'corner', lane: -1 }, { type: 'corner', lane: 1 }];
      } else if (st.phase === 'dice') {
        r.dice = st.dice; r.actions = [{ type: 'roll' }];
      } else if (st.phase === 'halftime') {
        r.actions = [{ type: 'continue' }];
      }
      return r;
    }
    function saves(p) {
      return st.hands[p].filter(c => c.type === 'arret' || c.type === 'corner')
        .map(c => ({ type: 'play', card: c.id, use: c.type === 'arret' ? 'save' : 'deflect' }));
    }

    /* ---------- actions ---------- */
    function take(p, id) {
      const i = st.hands[p].findIndex(c => c.id === id);
      if (i < 0) throw new Error('Carte absente de la main');
      const c = st.hands[p].splice(i, 1)[0];
      st.discard.push(c);
      return c;
    }
    function moveBall(p, to, how) {
      const from = { row: st.ball.row, lane: st.ball.lane };
      st.ball = { row: to.row, lane: to.lane };
      emit('move', { player: p, from: from, to: { row: to.row, lane: to.lane }, how: how, cross: from.lane !== 0 && to.lane !== 0 && from.lane !== to.lane });
      if (G.isZone(st.ball, p) && !G.isZone(from, p)) emit('enterZone', { player: p });
    }
    function pick(targets, a) {
      if (!targets.length) return null;
      return targets.find(t => a.target && t.row === a.target.row && t.lane === a.target.lane) || targets[0];
    }
    function goal(p, how) {
      st.score[p]++;
      emit('goal', { player: p, how: how, score: st.score.slice() });
      const c = 1 - p;
      st.possession = c;
      st.ball = { row: 0, lane: 0 };
      emit('kickoff', { player: c });
      beginTurn(c);
    }
    function savedBy(d, how) { // d récupère la balle dans sa surface
      st.stats.saves[d]++;
      st.possession = d;
      st.ball = G.zoneOf(d);
      emit('saved', { player: d, how: how, ball: Object.assign({}, st.ball) });
      beginTurn(d);
    }
    function askCorner(att, how) {
      st.possession = att; st.phase = 'corner'; st.active = att; st.dice = null;
      emit('cornerWon', { player: att, how: how });
    }
    function askDice(kind, att) {
      st.dice = { kind: kind, attacker: att };
      st.phase = 'dice'; st.active = att;
      emit('diceReady', { kind: kind, attacker: att });
    }
    function book(p) {
      if (st.red[p]) return; // déjà réduit à 4 cartes
      st.yellow[p]++;
      emit('yellow', { player: p, count: st.yellow[p] });
      if (st.yellow[p] >= 2) {
        st.red[p] = true; st.skipDraw[p] = true;
        emit('red', { player: p });
      }
    }
    // le tireur lance d'abord, puis le gardien : deux actions « roll »
    function rollAttack(kind) {
      const a = kind === 'freekick' ? [die()] : [die(), die()];
      return { attack: a, attackTotal: a.length === 1 ? a[0] : (a[0] === a[1] ? a[0] + a[1] : Math.max(a[0], a[1])) };
    }
    function tally() { return [0, 1].map(p => st.shootout.shots[p].filter(Boolean).length); }

    function act(a) {
      ev = [];
      const L = legal(), p = L.player;
      const ok = L.actions.find(x => x.type === a.type && (x.card === undefined || x.card === a.card) && (x.lane === undefined || x.lane === a.lane));
      if (!ok) throw new Error('Action interdite : ' + JSON.stringify(a));

      if (a.type === 'continue') { startHalf(2); return ev; }

      if (a.type === 'discard') {
        const c = take(p, a.card); st.passes = 0;
        emit('discard', { player: p, card: c });
        rendre(p);
        beginTurn(1 - p); return ev;
      }
      if (a.type === 'pass') { emit('pass', { player: p }); doPass(p); return ev; }

      if (a.type === 'corner') {
        st.ball = { row: G.goalRow(p), lane: a.lane };
        emit('cornerPlaced', { player: p, ball: Object.assign({}, st.ball) });
        beginTurn(p); return ev;
      }

      if (a.type === 'roll') {
        const kind = st.dice.kind, att = st.dice.attacker;
        if (!st.dice.attack) {
          Object.assign(st.dice, rollAttack(kind)); st.active = 1 - att;
          emit('diceAttack', Object.assign({}, st.dice)); return ev;
        }
        const d = die(), t0 = st.dice.attackTotal, r = Object.assign({}, st.dice, { defense: d, result: d > t0 ? 'saved' : d === t0 ? 'corner' : 'goal' });
        emit('diceDefense', r);
        if (kind === 'shootout') {
          const so = st.shootout; so.shots[att].push(r.result === 'goal');
          const t = tally();
          emit('shootoutShot', { player: att, result: r.result, tally: t, shots: [so.shots[0].slice(), so.shots[1].slice()] });
          const n0 = so.shots[0].length, n1 = so.shots[1].length;
          if (n0 === n1 && n0 >= 5 && t[0] !== t[1]) { finish(t[0] > t[1] ? 0 : 1); return ev; }
          so.turn = 1 - att; askDice('shootout', 1 - att); return ev;
        }
        st.dice = null;
        if (r.result === 'goal') goal(att, kind);
        else if (r.result === 'corner') askCorner(att, kind);
        else savedBy(1 - att, kind);
        return ev;
      }

      /* type 'play' */
      const c = take(p, a.card), use = ok.use; st.passes = 0;
      emit('play', { player: p, card: c, use: use });
      if (use === 'move') {
        moveBall(p, pick(ok.targets, a), 'pass');
        beginTurn(1 - p);
      } else if (use === 'steal' || use === 'foul' || use === 'offside') {
        st.stats.steals[p]++;
        if (use === 'foul') st.stats.fouls[p]++;
        st.possession = p;
        emit('steal', { player: p, how: use });
        const t = use === 'steal' ? pick(ok.targets, a) : null;
        if (t) moveBall(p, t, 'steal');
        beginTurn(p); // « il la place à côté du sabot, et rejoue »
      } else if (use === 'shot') {
        st.stats.shots[p]++;
        const d = 1 - p;
        emit('shot', { player: p });
        draw(d); // le défenseur tire une carte
        if (saves(d).length) {
          st.phase = 'save'; st.active = d;
          emit('saveChance', { player: d });
        } else {
          st.skipDraw[d] = st.skipDraw[d] || st.hands[d].length > (st.red[d] ? 4 : 5) || false;
          goal(p, 'shot');
        }
      } else if (use === 'penalty' || use === 'freekick') {
        st.stats.shots[p]++; st.stats.fouls[1 - p]++;
        book(1 - p);
        askDice(use, p);
      } else if (use === 'save') {
        savedBy(p, 'card');
      } else if (use === 'deflect') {
        st.stats.saves[p]++;
        emit('saved', { player: p, how: 'deflect', ball: null });
        askCorner(1 - p, 'card');
      }
      return ev;
    }

    return {
      state: st, legal: legal, act: act, geo: G,
      start: function () { ev = []; emit('toss', { player: st.starter }); startHalf(1); return ev; },
      cardById: (p, id) => st.hands[p].find(c => c.id === id)
    };
  };
})(window.SHUKIK);
