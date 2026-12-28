#!/bin/sh
# Rend les animations de l'arbitre et du juge de touche, puis une planche WebP de 4 x 3 images par scène.
# Usage : SHUKIK_CORPS=/chemin/human_base_meshes_bundle.blend outils/blender/arbitre.sh   (Blender 5, cwebp, uv)
set -e
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; T=${TMPDIR:-/tmp}/shukik-arbitre; mkdir -p "$T" assets/arbitre
"$B" -b --python outils/blender/arbitre.py -- "$T" faute 0 64 >/dev/null 2>&1   # calcule et garde les poids d'os
for l in faute fin jaune rouge horsjeu; do "$B" -b --python outils/blender/arbitre.py -- "$T" $l toutes 520 >/dev/null 2>&1 & done; wait
uv run --no-project --with pillow python -I - "$T" <<'P'
import sys, glob
from PIL import Image
for n in ('faute', 'fin', 'jaune', 'rouge', 'horsjeu'):
    L = [Image.open(f) for f in sorted(glob.glob('%s/%s-??.png' % (sys.argv[1], n)))]; w, h = L[0].size; o = Image.new('RGBA', (w * 4, h * 3))
    for i, q in enumerate(L): o.paste(q, (i % 4 * w, i // 4 * h))
    o.save('%s/planche-%s.png' % (sys.argv[1], n))
P
for l in faute fin jaune rouge horsjeu; do cwebp -quiet -q 76 -alpha_q 80 -m 6 "$T/planche-$l.png" -o assets/arbitre/$l.webp; done
