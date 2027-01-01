/* =====================================================================
   SHUKIK : adversaire ordinateur.
   SHUKIK.ai(game) -> action à passer à game.act()
   Il ne regarde que sa propre main et ce qui est visible sur la table.
   ===================================================================== */
(function (S) {
  'use strict';
  const G = S.geo;

  S.ai = function (game) {
    const st = game.state, L = game.legal(), p = L.player, b = st.ball;
    const card = id => S.CARDS[game.cardById(p, id).type];
    const by = use => L.actions.filter(a => a.use === use);

    if (L.phase !== 'turn' && L.phase !== 'save') {
      return L.actions[Math.floor(Math.random() * L.actions.length)];
    }
    if (L.phase === 'save') return by('save')[0] || by('deflect')[0];

    if (L.attacking) {
      if (by('shot').length) return by('shot')[0];
      if (by('penalty').length) return by('penalty')[0];
      // en coup franc : seulement si la main ne contient pas de tir
      const hand = st.hands[p].map(c => c.type);
      if (by('freekick').length && (!hand.includes('tir') || !by('move').length)) return by('freekick')[0];
      const mv = by('move');
      if (mv.length) {
        const d = G.isCorner(b, p) ? 1 : G.dist(b, p);
        // la plus petite carte qui atteint la surface, sinon la plus grande
        const reach = mv.filter(a => card(a.card).value >= d).sort((x, y) => card(x.card).value - card(y.card).value);
        const a = reach[0] || mv.slice().sort((x, y) => card(y.card).value - card(x.card).value)[0];
        return Object.assign({}, a, { target: a.targets[Math.floor(Math.random() * a.targets.length)] });
      }
    } else {
      const danger = G.dist(b, 1 - p); // distance entre la balle et mon but
      if (by('offside').length) return by('offside')[0];
      const st1 = by('steal').sort((x, y) => card(x.card).value - card(y.card).value);
      if (st1.length && (danger <= 3 || Math.random() < 0.7)) {
        const a = st1[0];
        return Object.assign({}, a, { target: a.targets[Math.floor(Math.random() * a.targets.length)] });
      }
      const nF = st.hands[p].filter(c => c.type === 'faute').length;
      if (by('foul').length && (danger <= 1 || nF > 1)) return by('foul')[0];
    }
    if (L.actions.some(a => a.type === 'pass')) return { type: 'pass' };
    return { type: 'discard', card: worst(st.hands[p]).id };
  };

  // carte la moins utile à garder
  function worst(hand) {
    const keep = { tir: 90, arret: 85, faute: 80, inter3: 78, corner: 70, inter2: 72, inter1: 68, horsjeu: 65, move4: 55, move3: 50, move2: 35, move1: 25 };
    const seen = {};
    return hand.map(c => {
      seen[c.type] = (seen[c.type] || 0) + 1;
      return { c: c, v: keep[c.type] - (seen[c.type] - 1) * 14 };
    }).sort((x, y) => x.v - y.v)[0].c;
  }
  S.aiWorst = worst;
})(window.SHUKIK);
