# Shukik : consignes du projet

Jeu de cartes de football, site statique (HTML, CSS, JavaScript, Three.js r160), sans étape de construction. Lire README.md, puis l'en-tête du fichier à modifier.

## Travailler avec le propriétaire du jeu
- Français simple, réponses courtes, aucun jargon, aucune connaissance du code supposée.
- Montrer une capture avant et une capture après. Dire ce qui a été testé et ce qui ne l'a pas été.
- **Rien n'est publié (commit sur main, fusion, déploiement) sans son « ok, publie ».**
- Ne supprimer ni mode, ni règle, ni animation sans lui demander. Pas plus d'une seconde ajoutée par action.
- S'inspirer, jamais copier : aucune image, son, logo ou personnage d'un autre jeu. Ressources gratuites et libres de droits, notées dans CREDITS.md. Ne pas utiliser ses crédits ElevenLabs.

## Pièges
- En ligne, chaque téléphone calcule le match : le hasard des règles passe par le tirage de `engine.js`, jamais par `Math.random`.
- Règles, cartes ou format des coups modifiés : augmenter `VERSION` dans `js/reseau.js`, corriger aussi `rules.js` et `ai.js`.
- Un nouvel événement du moteur se traite dans `match.js`, `scene.js` ET `scene-2d.js`.
- Après un rechargement en ligne, le match est rejoué en accéléré : aucune animation ne doit bloquer.

## Image
La direction artistique et les limites de vitesse sont dans `docs/rendu.md`. Les cartes (`assets/cards/`) sont la référence.

## Équipe
La session principale est l'orchestrateur (`.claude/agents/orchestrateur.md`) : elle découpe, confie à un spécialiste, relit ses images, assemble, puis fait tout vérifier par `essais`. Un fichier n'a qu'un seul responsable à la fois.

| Agent | Domaine |
|---|---|
| `lumiere` | `js/rendu.js` : halo lumineux, rayons des projecteurs, étalonnage, niveaux de qualité |
| `matieres` | `js/matieres.js` : cuir, métal, tissu, filet, dés, reflets |
| `stade` | `stade.js`, `public.js`, `pelouse.js`, `ciel.js` |
| `joueurs` | `avatar.js`, `tetes.js`, `encre.js`, corps des joueurs |
| `essais` | matchs complets, captures, vitesse ; ne corrige rien |
| `appstore` | préparation d'une version iPhone ; ne publie rien |

## Essais
`cd outils/essais && npm install`, puis `captures.mjs`, `planche.mjs`, `match.mjs`, `enligne.mjs`, `film.mjs`, `but-ecran.mjs`, `fragile.mjs`, `perf.mjs` (mode d'emploi en tête de chaque fichier).
