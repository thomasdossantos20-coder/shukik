# Crédits et licences

## Images

| Élément | Source | Licence |
|---|---|---|
| Cartes, logo, illustrations | Shukik | Tous droits réservés |
| Avatars (`js/avatar.js`) | Dessinés en code pour Shukik | Tous droits réservés |
| Arbitres (`assets/arbitre/`) | Créés pour Shukik avec Blender, scripts dans `outils/blender/` | Tous droits réservés |
| Supporters (`assets/stade/`) | Dessinés en code pour Shukik, script dans `outils/public/` | Tous droits réservés |
| Tribunes, pelouse, ciel, encre des joueurs, matières des objets, lumière (`js/stade.js`, `js/pelouse.js`, `js/ciel.js`, `js/encre.js`, `js/matieres.js`, `js/rendu.js`) | Dessinés en code pour Shukik | Tous droits réservés |
| Corps de base des personnages 3D | [Human Base Meshes](https://www.blender.org/download/demo-files/), Blender Studio (sert à fabriquer les images, n'est pas distribué avec le jeu) | CC0 |

## Bruitages et foule

Tous les bruitages (sifflet, tir, arrêt, filet, cartes, dés, clics, impacts, foule, chants, fanfares) sont synthétisés en direct par `js/audio.js`. Aucun fichier ni échantillon extérieur.

## Voix

| Élément | Source | Licence |
|---|---|---|
| Commentaires (`assets/sons/voix/`) | Générés avec [Piper](https://github.com/OHF-Voice/piper1-gpl), voix [`fr_FR-siwis-medium`](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD), puis traités par `outils/voix/voix.py` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr) |

La voix vient du corpus [SIWIS French Speech Synthesis Database](https://datashare.ed.ac.uk/handle/10283/2353) (Honnet, Lazaridis, Garner, Yamagishi, université d'Édimbourg), sous CC BY 4.0. Son modèle de départ a été entraîné sur la voix 92 du corpus Hi-Fi TTS (Cori Samuel). Modifications : filtrage, compression et écho de stade.

Cette licence demande de garder cette mention tant que les voix sont dans le jeu.

## Musiques

| Morceau | Artiste | Source | Licence |
|---|---|---|---|
| Funky Pop | HoliznaCC0 | [Free Music Archive](https://freemusicarchive.org/music/holiznacc0/power-pop/funky-pop/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) |
| 50 Over The Speed Limit | HoliznaCC0 | [Free Music Archive](https://freemusicarchive.org/music/holiznacc0/power-pop/50-over-the-speed-limit/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) |
| Retro Synths | HoliznaCC0 | [Free Music Archive](https://freemusicarchive.org/music/holiznacc0/power-pop/retro-synths/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) |
| Back In The 80s | HoliznaCC0 | [Free Music Archive](https://freemusicarchive.org/music/holiznacc0/power-pop/back-in-the-80s/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) |

Licences vérifiées sur la page de chaque morceau le 28 décembre 2026. Modifications : volume égalisé, compression en MP3 à 96 kbit/s.
