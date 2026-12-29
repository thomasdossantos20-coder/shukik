# Shukik

Version web du jeu de cartes de football Shukik. Se joue à deux sur le même écran ou contre l'ordinateur, sur téléphone, tablette et ordinateur.

Jouer : https://thomasdossantos20-coder.github.io/shukik/

## Modifier le jeu

Aucune installation : ce sont des fichiers HTML, CSS et JavaScript.

| Fichier | Contenu |
|---|---|
| `js/config.js` | Le plateau (nombre de lignes, zone de coup franc), les 55 cartes, les formats de match |
| `js/engine.js` | Les règles du jeu |
| `js/ai.js` | L'adversaire ordinateur |
| `js/stratege.js` | Le mode Stratège : règles, réglages (`S.STRATEGE`) et ordinateur |
| `js/scene.js`, `js/scene-2d.js` | Le stade 3D, les animations, et le terrain 2D de secours |
| `js/match.js`, `js/fx.js` | L'interface du match et les effets |
| `js/menus.js`, `js/avatar.js`, `js/rules.js` | L'accueil, les avatars, le livret de règles |
| `js/arbitre.js` | L'arbitre et le juge de touche animés |
| `js/audio.js` | Les bruitages, les voix et la musique |
| `assets/cards/` | Les cartes |
| `assets/arbitre/` | L'arbitre, rendu par les scripts de `outils/blender/` |
| `assets/sons/` | Les voix (refaites par `outils/voix/voix.py`) et les musiques |

## Droits

Le jeu Shukik, ses règles, son logo et ses illustrations ne sont pas libres de droits. Tous droits réservés.

Les musiques, les voix et leurs licences sont listées dans [CREDITS.md](CREDITS.md).
