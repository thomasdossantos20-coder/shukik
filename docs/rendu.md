# L'image de Shukik

**But : que la carte prenne vie.** Plus réaliste par la lumière, la matière et la profondeur ; toujours dessiné à l'encre. Référence unique : `assets/cards/`. Si une image du jeu ne pourrait pas être une carte, c'est raté.

## Ce que disent les cartes
- Ciel cobalt profond, nuages en éclats blancs. Tribunes bleu nuit, pleines. L'image est **contrastée et assez sombre** : ce sont les projecteurs qui claquent.
- Projecteurs : cœur blanc, halo orangé, étoile à longues branches. Lumière ambre sur les bords hauts des épaules, des cheveux, de la barre.
- Pelouse vert profond, brins encrés, ombres presque noires ; jamais vert fluo uniforme.
- Maillots : plis nombreux, ombres gris froid, trait noir plein et délié. Ballon de cuir, panneaux en relief. Peau à deux ombres franches.

## Les six techniques, adaptées
1. **Instancing** : herbe, public et confettis le sont déjà. Tout nouvel élément répété l'est aussi.
2. **Matières** : relief, rugosité, métal, mais l'éclairage reste en tons francs (pas de dégradé mou de plastique) et l'encre reste.
3. **Reflets** : pelouse arrosée avant le match. Un lustre et des traînées douces des projecteurs et des panneaux dans les plans de cinéma. Jamais un miroir, jamais sur le plateau. Le ballon, les poteaux et la coupe reflètent le stade.
4. **Halo (bloom)** : seulement ce qui éclaire (projecteurs, éclats, néons). Le blanc des maillots, des lignes et du filet ne bave jamais.
5. **Lumière volumétrique** : faisceaux des projecteurs dans l'air du stade, fins, un peu dessinés. Le but, la balle et les visages restent nets.
6. **Étalonnage** : ombres bleu nuit, lumières ambre, courbe franche, couleurs des cartes conservées (rouge #f40612, bleu #0b4bd8, vert #4aa528). Vignettage doux, grain fin. Noirs profonds, jamais bouchés ; aucun voile laiteux.

## Le plateau d'abord lisible
Vue du dessus : cases, balle, joueurs, SHUKIK-ZONE et zones jaunes se lisent au premier coup d'œil sur un petit téléphone. Effets réduits, pas de grain visible, pas d'aberration, pas de faisceau devant les cases.

## Limites de vitesse (téléphone)
- Niveau 0 : tout. Niveau 1 : définition réduite. Niveau 2 : sans reflets ni faisceaux, sans ombres. Niveau 3 : dessin direct, comme avant ce chantier. Le jeu descend tout seul quand ça rame, et ne remonte pas.
- Mesure `perf.mjs` : au plus le double du temps de départ au niveau 0, et pas plus que le temps de départ au niveau 3.
- Aucun chargement extérieur nouveau ; au plus 400 ko d'images ajoutées en tout.
- Si une fonction manque (WebGL 1, demi-flottants), le jeu retombe sans erreur sur le dessin direct.
- `prefers-reduced-motion` respecté. Aucun éclair d'image entière ajouté. Ni NaN ni infini dans le halo.

## Les buts
Environ 5,6 s entre le toucher de la carte Tir et la reprise du jeu : ni plus long, ni sous 5 s. Tout va vite, un seul court ralenti avant l'impact, un autre quand la balle passe la ligne. Le buteur est toujours le joueur à l'avatar.
- 6 gestes : retournée, tête plongeante, volée, coup du scorpion, tacle sauté balle au pied, une-deux et reprise en pivot.
- 6 façons d'entrer : lucarne, ras du sol, gardien soufflé, poteau rentrant, sous la barre, balle piquée.
- 6 célébrations : avion, glissade à genoux, poing levé, saut tournant, salto arrière, glissade sur le ventre.
Tirés au hasard, jamais l'un des deux derniers. Ce hasard est propre à chaque écran : il ne touche pas aux règles. Contrôle : `film.mjs` (image par image) et `but-ecran.mjs` (durée réelle).
