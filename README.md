# Shukik

Version web du jeu de cartes de football Shukik. Se joue contre l'ordinateur, à deux sur le même écran ou en ligne sur deux téléphones, sur téléphone, tablette et ordinateur.

Jouer : https://thomasdossantos20-coder.github.io/shukik/

## Modifier le jeu

Aucune installation : ce sont des fichiers HTML, CSS et JavaScript.

| Fichier | Contenu |
|---|---|
| `js/config.js` | Le plateau (nombre de lignes, zone de coup franc), les 55 cartes, les formats de match |
| `js/engine.js` | Les règles du jeu |
| `js/ai.js` | L'adversaire ordinateur |
| `js/scene.js`, `js/scene-2d.js` | La scène 3D, les joueurs, les animations, et le terrain 2D de secours |
| `js/stade.js`, `js/public.js` | Les tribunes, le toit, les projecteurs et les supporters |
| `js/rendu.js` | La lumière : halo et faisceaux des projecteurs, couleurs de cinéma, niveaux de qualité (`?qualite=0..3`) |
| `js/pelouse.js`, `js/ciel.js` | L'herbe encrée, les lignes à la craie, le ciel et ses nuages |
| `js/tetes.js` | Les têtes 3D : visage, coupe, peau et accessoires repris des avatars |
| `js/encre.js` | Le rendu manga des joueurs : plis, muscles, mèches, hachures, ombres franches |
| `js/matieres.js` | Les matières des objets : cuir du ballon, métal, filet, dés, tissu, coupe |
| `js/match.js`, `js/fx.js` | L'interface du match et les effets |
| `js/menus.js`, `js/avatar.js`, `js/rules.js` | L'accueil, les avatars, le livret de règles |
| `js/arbitre.js` | L'arbitre et le juge de touche animés |
| `js/reseau.js` | Le salon en ligne. Passe par des relais MQTT publics gratuits, sans garantie de service (liste `RELAIS`). Augmenter `VERSION` si les règles changent |
| `outils/essais/` | Les essais automatiques : captures, matchs joués par un robot, vitesse |
| `js/audio.js` | Les bruitages, les voix et la musique |
| `assets/cards/` | Les cartes |
| `assets/arbitre/` | L'arbitre, rendu par les scripts de `outils/blender/` |
| `assets/stade/` | Les supporters, dessinés par `outils/public/` (ouvrir `index.html` dans un navigateur) |
| `assets/sons/` | Les voix (refaites par `outils/voix/voix.py`) et les musiques |

## Droits

Le jeu Shukik, ses règles, son logo et ses illustrations ne sont pas libres de droits. Tous droits réservés.

Les musiques, les voix et leurs licences sont listées dans [CREDITS.md](CREDITS.md).
