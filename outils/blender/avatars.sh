#!/bin/sh
# Rend les 16 avatars (2 équipes, 3 humeurs) puis les compresse en WebP.
# Usage : SHUKIK_CORPS=/chemin/human_base_meshes_bundle.blend outils/blender/avatars.sh   (Blender 5, cwebp)
set -e
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; T=${TMPDIR:-/tmp}/shukik-avatars; mkdir -p "$T" assets/avatars
for lot in m-pics,m-epis,m-degrade,m-rideau m-dreads,m-boucles,m-chignon,m-rase f-queue,f-afro,f-courte,f-carre f-tresses,f-longue,f-macarons,f-boucles; do
  "$B" -b --python outils/blender/avatars.py -- "$T" $lot 560 >/dev/null 2>&1 &
done
wait
for f in "$T"/*.png; do
  n=$(basename "$f" .png)
  case $n in f-afro*|f-macarons*) c="70 0 420 420";; *) c="95 30 370 370";; esac
  cwebp -quiet -q 80 -alpha_q 85 -m 6 -resize 480 480 "$f" -o "assets/avatars/$n.webp"
  cwebp -quiet -q 80 -alpha_q 85 -m 6 -crop $c -resize 144 144 "$f" -o "assets/avatars/$n-p.webp"
done
