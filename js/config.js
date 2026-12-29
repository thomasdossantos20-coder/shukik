/* =====================================================================
   SHUKIK : configuration du jeu
   C'est LE fichier à modifier quand le vrai plateau sera disponible.
   Tout le reste (règles, 3D, affichage, ordinateur) lit ces valeurs.
   ===================================================================== */
window.SHUKIK = window.SHUKIK || {};

/* ---------- LE PLATEAU -------------------------------------------------
   Terrain quadrillé, 2 cases par ligne (gauche / droite).
   La dernière ligne de chaque camp contient la surface de réparation
   (SHUKIK-ZONE, une seule case) entre les deux coins (corners).

   rowsPerHalf : nombre de lignes dans chaque moitié de terrain,
                 ligne de la surface comprise.
   freeKickRows : nombre de lignes devant la surface dans la zone de coup
                  franc. Les deux coins en font toujours partie : c'est une
                  seule et même zone, qui entoure la SHUKIK-ZONE.
   --------------------------------------------------------------------- */
SHUKIK.BOARD = {
  rowsPerHalf: 4,
  freeKickRows: 1
};

/* ---------- LES CARTES (55) ------------------------------------------ */
SHUKIK.CARDS = {
  move1:   { kind: 'move',  value: 1, count: 15, label: 'Déplacement 1', short: 'Avance de 1 case',  color: '#4aa528' },
  move2:   { kind: 'move',  value: 2, count: 12, label: 'Déplacement 2', short: 'Avance de 2 cases', color: '#4aa528' },
  move3:   { kind: 'move',  value: 3, count: 5,  label: 'Déplacement 3', short: 'Avance de 3 cases', color: '#4aa528' },
  move4:   { kind: 'move',  value: 4, count: 1,  label: 'Déplacement 4', short: 'Avance de 4 cases', color: '#4aa528' },
  inter1:  { kind: 'inter', value: 1, count: 2,  label: 'Interception 1', short: 'Récupère et avance de 1', color: '#8a55ff' },
  inter2:  { kind: 'inter', value: 2, count: 2,  label: 'Interception 2', short: 'Récupère et avance de 2', color: '#8a55ff' },
  inter3:  { kind: 'inter', value: 3, count: 1,  label: 'Interception 3', short: 'Récupère et avance de 3', color: '#8a55ff' },
  horsjeu: { kind: 'horsjeu', value: 0, count: 3, label: 'Hors-jeu', short: 'Récupère la balle dans ton camp', color: '#ffdc55' },
  faute:   { kind: 'faute',   value: 0, count: 4, label: 'Faute',    short: 'Récupère la balle, ou coup franc / penalty', color: '#372d35' },
  tir:     { kind: 'tir',     value: 0, count: 6, label: 'Tir',      short: 'Tire au but depuis la SHUKIK-ZONE', color: '#cc0000' },
  arret:   { kind: 'arret',   value: 0, count: 2, label: 'Arrêt',    short: 'Arrête un tir et récupère la balle', color: '#0048ad' },
  corner:  { kind: 'corner',  value: 0, count: 2, label: 'Corner',   short: 'Détourne un tir en corner', color: '#ff7a1e' }
};
SHUKIK.cardImg = function (type) { return 'assets/cards/' + type + '.jpg'; };

/* ---------- LE MATCH -------------------------------------------------- */
SHUKIK.MATCH = {
  handSize: 5,
  // nombre de cartes laissées dans le sabot à chaque mi-temps
  formats: {
    complet: { sabot: 45, label: 'Match complet', hint: '2 mi-temps de 45 cartes, les vraies règles' },
    express: { sabot: 20, label: 'Match express', hint: '2 mi-temps de 20 cartes, pour découvrir le jeu' },
    stratege: { sabot: 24, label: 'Stratège', hint: 'Place tes joueurs, choisis ta pioche, gagne tes duels' }
  }
};
