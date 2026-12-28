/* =====================================================================
   SHUKIK : avatars dans le style des cartes, modélisés et rendus en dessin
   animé avec Blender (voir outils/blender/).
   S.Avatar.presets('f'|'m') -> cfg[]      S.Avatar.random('f'|'m', saufCoupe) -> cfg
   S.Avatar.img(cfg, {team:0|1, mood:'normal'|'joie'|'triste', cadre:'visage'?}) -> chaîne HTML
   S.Avatar.precharger(cfg, team)  -> les trois humeurs, et la joie en grand
   cadre:'visage' : gros plan léger, pour les petites tailles (moins de 80 px)
   cfg = { genre, coupe, num } ; fichiers : assets/avatars/<genre>-<coupe>-<équipe>-<humeur>[-p].webp
   ===================================================================== */
(function (S) {
  'use strict';
  const PRESETS = { // coupe, numéro
    m: [['pics', 10], ['epis', 8], ['degrade', 9], ['rideau', 7], ['dreads', 11], ['boucles', 17], ['chignon', 4], ['rase', 6]],
    f: [['queue', 10], ['afro', 9], ['courte', 7], ['carre', 8], ['tresses', 11], ['longue', 14], ['macarons', 6], ['boucles', 4]]
  };
  const G = function (g) { return g === 'f' ? 'f' : 'm'; };
  const presets = function (g) { return PRESETS[G(g)].map(function (p) { return { genre: G(g), coupe: p[0], num: p[1] }; }); };
  // un avatar inconnu (ancienne sauvegarde, valeur abîmée) devient le premier de la liste
  const propre = function (c) { const l = presets(c && c.genre); return l.find(function (p) { return c && p.coupe === c.coupe; }) || l[0]; };
  const HUMEURS = ['normal', 'joie', 'triste'];
  function src(cfg, opt) {
    const c = propre(cfg), h = HUMEURS.indexOf(opt.mood) > 0 ? opt.mood : 'normal';
    return 'assets/avatars/' + c.genre + '-' + c.coupe + '-' + (opt.team ? 1 : 0) + '-' + h + (opt.cadre === 'visage' ? '-p' : '') + '.webp';
  }
  function img(cfg, opt) {
    opt = opt || {}; const t = opt.cadre === 'visage' ? 144 : 480;
    return '<img class="avatar" src="' + src(cfg, opt) + '" width="' + t + '" height="' + t + '" alt="" decoding="async" draggable="false">';
  }
  const garde = {}; // évite un trou à l'écran quand l'humeur change
  function precharger(cfg, team) {
    const voir = function (u) { if (!garde[u]) { garde[u] = new Image(); garde[u].src = u; } };
    HUMEURS.forEach(function (h) { voir(src(cfg, { team: team, mood: h, cadre: 'visage' })); });
    voir(src(cfg, { team: team, mood: 'joie' })); // la case « But ! »
  }
  function random(g, sauf) { const l = presets(g).filter(function (p) { return p.coupe !== sauf; }); return l[Math.floor(Math.random() * l.length)]; }

  S.Avatar = { img: img, random: random, presets: presets, propre: propre, precharger: precharger };
})(window.SHUKIK = window.SHUKIK || {});
