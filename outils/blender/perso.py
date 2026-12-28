"""SHUKIK : fabrique de personnages façon manga (Blender 5, EEVEE).

Corps de base : « Human Base Meshes » de Blender Studio (CC0), à télécharger ici :
https://download.blender.org/demo/asset-bundles/human-base-meshes/
Tout le reste (visage, regard, cheveux, tenue, encrage) est construit par ce fichier.
Repère : le personnage regarde -Y, sa gauche est en +X, unités en mètres.
"""
import bpy, math, os, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

BASE = os.environ.get('SHUKIK_CORPS', '')
ENCRE = (0.004, 0.004, 0.007)


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ scène
def scene(w, h, transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = transparent
    s.view_settings.view_transform = 'Standard'
    s.eevee.taa_render_samples = 24
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.world = bpy.data.worlds.new('noir')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    return s


def soleil(rot, e=math.pi):
    l = bpy.data.lights.new('soleil', 'SUN'); l.energy = e; l.angle = 0.004
    o = bpy.data.objects.new('soleil', l); o.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.scene.collection.objects.link(o); return o


def camera(pos, cible, focale=70, roulis=0):
    c = bpy.data.cameras.new('cam'); c.lens = focale; c.clip_start = .01
    o = bpy.data.objects.new('cam', c); o.location = pos
    o.rotation_euler = (Vector(cible) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    o.rotation_euler.rotate_axis('Z', math.radians(roulis))
    bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; return o


# ------------------------------------------------------------------ matières
def _arbre(nom):
    m = bpy.data.materials.new(nom); m.use_nodes = True
    t = m.node_tree; t.nodes.clear(); return m, t


def _sortie(t, col):
    e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial')
    if isinstance(col, tuple): e.inputs[0].default_value = (*col, 1)
    else: t.links.new(col, e.inputs[0])
    t.links.new(e.outputs[0], o.inputs[0])


def _math(t, op, a, b=0.0, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, x in enumerate((a, b)):
        if isinstance(x, (int, float)): n.inputs[i].default_value = x
        else: t.links.new(x, n.inputs[i])
    return n.outputs[0]


def _melange(t, k, a, b):
    n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'
    for s, x in ((n.inputs[0], k), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(x, tuple): s.default_value = (*x, 1)
        elif isinstance(x, (int, float)): s.default_value = x
        else: t.links.new(x, s)
    return n.outputs[2]


def _bruit(t, ech, detail=2.0, vec=None):
    co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); n = t.nodes.new('ShaderNodeTexNoise')
    mp.inputs['Scale'].default_value = ech
    if vec: mp.inputs['Rotation'].default_value = vec
    n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = detail
    t.links.new(co.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], n.inputs['Vector'])
    return n.outputs[0]


def _lumiere(t):
    d = t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1)
    r = t.nodes.new('ShaderNodeShaderToRGB'); t.links.new(d.outputs[0], r.inputs[0])
    b = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(r.outputs[0], b.inputs[0]); return b.outputs[0]


def _lisere(t, seuil, vers):
    """bord éclairé à contre-jour, du côté `vers` (vecteur monde)"""
    g = t.nodes.new('ShaderNodeNewGeometry')
    dv = t.nodes.new('ShaderNodeVectorMath'); dv.operation = 'DOT_PRODUCT'
    t.links.new(g.outputs['Normal'], dv.inputs[0]); t.links.new(g.outputs['Incoming'], dv.inputs[1])
    dl = t.nodes.new('ShaderNodeVectorMath'); dl.operation = 'DOT_PRODUCT'
    t.links.new(g.outputs['Normal'], dl.inputs[0]); dl.inputs[1].default_value = Vector(vers).normalized()
    a = _math(t, 'LESS_THAN', dv.outputs['Value'], seuil); b = _math(t, 'GREATER_THAN', dl.outputs['Value'], .25)
    return _math(t, 'MULTIPLY', a, b)


def cel(nom, base, ombre, fond=None, s1=.42, s2=.05, bruit=.22, ech=(260, 260, 40), lisere=None, vers=(1, .5, .6), seuil=.34, clair=None, s3=.93, plis=None, creux=None):
    """aplat, ombre franche et encre ; la limite est irrégulière, comme tracée au pinceau"""
    m, t = _arbre(nom); l = brut = _lumiere(t)
    if bruit: l = _math(t, 'ADD', l, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, ech), .5), bruit))
    c = _melange(t, _math(t, 'GREATER_THAN', l, s1), ombre, base)
    if clair: c = _melange(t, _math(t, 'GREATER_THAN', l, s3), c, clair)
    if fond:
        k = _math(t, 'LESS_THAN', brut, s2)
        if creux: a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = creux; k = _math(t, 'MULTIPLY', k, _math(t, 'GREATER_THAN', a.outputs['Fac'], .5))
        c = _melange(t, k, c, fond)
    if plis:  # traits d'encre dans les creux
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'plis'
        c = _melange(t, _math(t, 'GREATER_THAN', _math(t, 'ADD', a.outputs['Fac'], _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, (90, 90, 90)), .5), .5)), plis), c, fond or ENCRE)
    if lisere: c = _melange(t, _lisere(t, seuil, vers), c, lisere)
    _sortie(t, c); return m


def plat(nom, col, attr=None):
    m, t = _arbre(nom)
    if attr:
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = attr; _sortie(t, a.outputs[0])
    else: _sortie(t, col)
    return m


def cheveux_mat(nom, base, ombre, reflet, encre, bord=None, bord_vers=(.8, .5, .55)):
    """att.R : position le long de la mèche ; att.G : tirage de la mèche"""
    m, t = _arbre(nom); l = _lumiere(t)
    a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'meche'
    sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0], sp.inputs[0]); long, tir = sp.outputs[0], sp.outputs[1]
    v = _math(t, 'ADD', l, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', tir, .5), .55))
    v = _math(t, 'ADD', v, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', long, .45), .30))
    c = _melange(t, _math(t, 'GREATER_THAN', v, .16), encre, ombre)
    c = _melange(t, _math(t, 'GREATER_THAN', v, .46), c, base)
    c = _melange(t, _math(t, 'GREATER_THAN', v, 1.02), c, reflet)
    if bord:
        k = _math(t, 'MULTIPLY', _lisere(t, .50, bord_vers), _math(t, 'GREATER_THAN', _math(t, 'ADD', long, _math(t, 'MULTIPLY', tir, .9)), 1.05))
        c = _melange(t, k, c, bord)
    _sortie(t, c); return m


_enc = {}
def encrer(o, ep, mat=None):
    """contour : coque retournée"""
    k = 'encre'
    if mat is None:
        mat = bpy.data.materials.get(k) or plat(k, ENCRE); mat.use_backface_culling = True; mat.use_backface_culling_shadow = True
    o.data.materials.append(mat); d = o.modifiers.new('encre', 'SOLIDIFY')
    d.thickness = ep; d.offset = 1; d.use_flip_normals = True; d.use_rim = False; d.material_offset = len(o.data.materials) - 1
    if hasattr(d, 'use_quality_normals'): d.use_quality_normals = False
    return o


def objet(nom, verts, faces, mat, lisse_=True, parent=None):
    me = bpy.data.meshes.new(nom); me.from_pydata([tuple(v) for v in verts], [], faces)
    if lisse_: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mat); me.update()
    o = bpy.data.objects.new(nom, me); bpy.context.scene.collection.objects.link(o); return o


# ------------------------------------------------------------------ corps
class Corps:
    """maillage de base, en tableaux numpy, avant habillage"""
    def __init__(s, genre, niveau=2):
        n = 'GEO-body_male_realistic' if genre == 'm' else 'GEO-body_female_realistic'
        with bpy.data.libraries.load(BASE) as (a, b): b.objects = [n, n + '.eye.L', n + '.eye.R']
        o = bpy.data.objects[n]; c = bpy.context.scene.collection; c.objects.link(o); ici = np.array(o.location); o.location = (0, 0, 0)
        for md in o.modifiers:
            if md.type == 'MULTIRES': md.levels = niveau
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        s.co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', s.co); s.co = s.co.reshape(-1, 3)
        s.faces = [tuple(p.vertices) for p in me.polygons]
        s.oeil = {}
        for k in 'LR':
            e = bpy.data.objects[n + '.eye.' + k]; v = np.array([q.co for q in e.data.vertices]) + np.array(e.location) - ici; s.oeil[k] = ((v.max(0) + v.min(0)) / 2, (v.max(0) - v.min(0)).max() / 2)
        bpy.data.objects.remove(o)
        s.genre = genre


def adjacence(n, faces):
    a = np.array([(f[i], f[(i + 1) % len(f)]) for f in faces for i in range(len(f))]); a = np.vstack([a, a[:, ::-1]])
    return a, np.maximum(np.bincount(a[:, 0], minlength=n), 1)


def lissage(co, adj, k, tours, masque=None):
    a, d = adj; co = co.copy()
    for _ in range(tours):
        m = np.stack([np.bincount(a[:, 0], co[a[:, 1], j], len(co)) for j in range(3)], 1) / d[:, None]
        co += (m - co) * (k if masque is None else k * masque[:, None])
    return co


def normales(co, faces):
    f = np.array([x[:3] if len(x) == 3 else (x[0], x[1], x[2]) for x in faces]); n = np.cross(co[f[:, 1]] - co[f[:, 0]], co[f[:, 2]] - co[f[:, 0]])
    N = np.zeros_like(co)
    for j in range(max(len(x) for x in faces)):
        i = np.array([x[min(j, len(x) - 1)] for x in faces])
        for k in range(3): N[:, k] += np.bincount(i, n[:, k], len(co))
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]


# ------------------------------------------------------------------ visage
OEIL_X = .0329


def visage(c, v=None):
    """du modèle réaliste au visage de manga ; v : variations de morphologie"""
    v = dict(dict(menton=.20, nez=.30, levre=.0028, joue=0, oeil=1.20 if c.genre == 'm' else 1.34), **(v or {}))
    co = c.co; ze = c.oeil['L'][0][2]; c.ze = ze; c.v = v
    for s in (-1, 1):
        o = np.array([s * OEIL_X, c.oeil['L'][0][1], ze]); d = np.linalg.norm(co - o, axis=1)
        co += (co - o) * ((v['oeil'] - 1) * (1 - lisse(.017, .034, d)))[:, None]
    z = co[:, 2] - ze; x = co[:, 0]; y = co[:, 1]
    tete = lisse(-.135, -.118, z) * lisse(.02, -.05, y)
    bas = lisse(-.035, -.112, z) * tete
    co[:, 0] *= 1 - v['menton'] * bas
    co[:, 2] -= .010 * lisse(-.06, -.115, z) * tete
    co[:, 1] -= .004 * lisse(-.085, -.112, z) * (1 - lisse(.0, .03, abs(x))) * tete
    nez = lisse(-.056, -.044, z) * lisse(.012, -.02, z) * (1 - lisse(.014, .026, abs(x))) * lisse(-.12, -.135, y)
    co[:, 0] *= 1 - v['nez'] * nez
    lev = np.exp(-((z + .072) / .013) ** 2) * (1 - lisse(.018, .032, abs(x))) * lisse(-.10, -.13, y)
    co[:, 1] += v['levre'] * lev
    co[:, 0] *= 1 + v['joue'] * np.exp(-((z + .05) / .03) ** 2) * tete
    return c


def humeur(c, h):
    """joie : grand sourire, paupières plissées ; triste : coins tombants"""
    if h == 'normal': return
    co = c.co; ze = c.ze; z = co[:, 2] - ze; x = co[:, 0]; y = co[:, 1]; av = lisse(-.09, -.125, y)
    for s in (-1, 1):
        w = np.exp(-(((x - s * .024) / .016) ** 2 + ((z + .072) / .016) ** 2)) * av
        if h == 'joie': co[:, 0] += s * .006 * w; co[:, 2] += .007 * w; co[:, 1] += .002 * w
        else: co[:, 2] -= .005 * w
        if h == 'joie':
            j = np.exp(-(((x - s * .040) / .018) ** 2 + ((z + .040) / .016) ** 2)) * av; co[:, 1] -= .004 * j; co[:, 2] += .003 * j


class Dessin:
    """traits posés sur le visage, définis de face : x, hauteur par rapport aux yeux"""
    def __init__(s, c):
        V, F, ze = [tuple(v) for v in c.co], list(c.faces), c.ze
        for k in 'LR':  # les globes arrêtent aussi le trait
            v, f = sphere((OEIL_X if k == 'L' else -OEIL_X, c.oeil['L'][0][1], ze), c.oeil['L'][1] * c.v['oeil'] * .985, 28, 18); b = len(V); V += [tuple(x) for x in v]; F += [tuple(i + b for i in x) for x in f]
        s.b = BVHTree.FromPolygons(V, F); s.ze = ze; s.dernier = -.13

    def pt(s, x, z, r):
        h = s.b.ray_cast(Vector((x, -1, z + s.ze)), Vector((0, 1, 0)))[0]
        if h is None or h.y > -.02: h = Vector((x, s.dernier, z + s.ze))
        s.dernier = h.y; return Vector((h.x, h.y - r, h.z))

    def ruban(s, nom, pts, ep, mat, r=.0011, n=26, k=3, encre=0):
        P_ = np.array(pts, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]; u = np.linspace(0, L[-1], n)
        # courbe douce passant par les points
        def cr(q):
            i = min(max(np.searchsorted(L, q) - 1, 0), len(P_) - 2); t = (q - L[i]) / (L[i + 1] - L[i]); a, b, c, d = P_[max(i - 1, 0)], P_[i], P_[i + 1], P_[min(i + 2, len(P_) - 1)]
            return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
        C = np.array([cr(q) for q in u]); T = np.gradient(C, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]; N = np.stack([-T[:, 1], T[:, 0]], 1)
        W = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(ep)), ep)
        V, F = [], []
        for i in range(n):
            for j in range(k): q = C[i] + N[i] * W[i] * (j / (k - 1) - .5); V.append(s.pt(q[0], q[1], r))
        for i in range(n - 1):
            for j in range(k - 1): a = i * k + j; F.append((a, a + 1, a + k + 1, a + k))
        o = objet(nom, V, F, mat, False); return o

    def aplat(s, nom, pts, mat, r=.0009, pas=.0016):
        """surface pleine, découpée en grille pour épouser le visage"""
        from mathutils.geometry import tessellate_polygon
        P_ = [Vector((p[0], p[1], 0)) for p in pts]; tri = tessellate_polygon([P_])
        import bmesh
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in P_]
        for t in tri:
            try: bm.faces.new([vs[i] for i in t])
            except ValueError: pass
        for _ in range(3): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > pas * 2], cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update()
        V = [s.pt(v.co.x, v.co.y, r) for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
        return objet(nom, V, F, mat, False)


PEAUX = {  # base, ombre, encre des creux, lumière
    'claire': ('#f6bd8c', '#c97a48', '#4a1c10', '#ffe3c4'), 'peche': ('#eeaa72', '#bb6936', '#43180c', '#ffd3a4'),
    'doree': ('#e2965a', '#a85a2a', '#3a150a', '#ffc58c'), 'caramel': ('#bd7440', '#83431d', '#2c1007', '#e6a468'),
    'brune': ('#8f5430', '#5b2d15', '#1f0b05', '#bf7c4c'), 'ebene': ('#643a25', '#3b1d10', '#150703', '#95603f')}
IRIS = {'brun': ('#7a3f17', '#2a1206'), 'noisette': ('#a8702a', '#4a2a08'), 'vert': ('#3e8a42', '#103a1a'), 'bleu': ('#3b86d8', '#0f2f6e'), 'gris': ('#7f8fa6', '#2b3444'), 'noir': ('#3a2620', '#0d0705')}


def regard(c, D, cfg, mats):
    """yeux, sourcils, nez, bouche"""
    h = cfg.get('humeur', 'normal'); fem = c.genre == 'f'; ze = c.ze; g = c.v['oeil']; encre = mats['trait']; ombre = mats['ombre']
    P_ = PEAUX[cfg['peau']]; ir = IRIS[cfg.get('yeux', 'brun')]
    ey = c.oeil['L'][0][1]; R = c.oeil['L'][1] * g
    ferme = h == 'joie'
    gx = cfg.get('regard_x', 0)
    for s in (-1, 1):
        X = s * OEIL_X
        # globe
        V, F = sphere((X, ey, ze), R * .985, 28, 18); objet('globe', V, F, mats['blanc'])
        # iris, pupille, éclat : calottes posées sur le globe
        def calotte(nom, dx, dz, r, mat, e, ry=1.0):
            V = [Vector((X + dx, 0, ze + dz))]; n = 28
            for ri in (.5, 1):
                for i in range(n): a = i / n * math.tau; V.append(Vector((X + dx + math.cos(a) * r * ri, 0, ze + dz + math.sin(a) * r * ry * ri)))
            for v in V: q = (v.x - X) ** 2 + (v.z - ze) ** 2; v.y = ey - math.sqrt(max(R * R - q, 1e-8)) - e
            F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
            objet(nom, V, F, mat, False)
        if not ferme:
            dx = gx * .004 - s * .0006; dz = -.0002
            calotte('iris0', dx, dz, .0089 if fem else .0079, mats['trait'], .0002, 1.1); calotte('iris', dx, dz, .0077 if fem else .0067, mats['iris'], .0004, 1.1)
            calotte('iris2', dx, dz + .0026, .0062 if fem else .0056, mats['iris2'], .0005, .8); calotte('pupille', dx, dz, .0036, mats['trait'], .0006, 1.15)
            calotte('eclat', dx - .0026, dz + .0032, .0021, mats['eclat'], .0008, 1.1); calotte('eclat2', dx + .0028, dz - .0036, .0011, mats['eclat'], .0008)
        S_ = lambda pts: [(X + s * a, b) for a, b in pts]
        # paupières : trait épais qui file vers la tempe
        if ferme:
            D.aplat('paup', S_([(-.021, -.006), (-.012, .0085), (.004, .012), (.018, .006), (.023, -.003), (.010, -.010), (-.008, -.011)]), mats['paupiere'], .0016)
            D.ruban('cil', S_([(-.0195, -.0035), (-.010, .0050), (.002, .0070), (.013, .0035), (.0225, -.0030)]), [.0016, .0044, .0054, .0050, .0010], encre, .0026)
            D.ruban('pli', S_([(-.012, -.0095), (0, -.0070), (.012, -.0085)]), [.0002, .0010, .0002], encre, .002)
        else:
            t = -.0035 if h == 'triste' else 0
            D.ruban('cil', S_([(-.0195, -.0045), (-.0135, .0040 + t * .2), (-.003, .0088 + t), (.008, .0078 + t), (.0170, .0026 + t), (.0238, -.0002 + t)]), [.0010, .0028, .0036, .0042, .0046, .0008] if fem else [.0010, .0026, .0032, .0034, .0032, .0006], encre, .0016)
            if fem: D.ruban('cil2', S_([(.015, .0052), (.0225, .0058), (.0285, .0085)]), [.0030, .0020, .0002], encre, .0018)
            D.ruban('cilb', S_([(-.006, -.0098), (.005, -.0098), (.0135, -.0066), (.0180, -.0010)]), [.0002, .0010, .0016, .0008], encre, .0014)
            D.ruban('pli', S_([(-.012, .0100 + t), (-.001, .0142 + t), (.011, .0126 + t), (.021, .0066 + t)]), [.0002, .0011, .0012, .0002], ombre, .0012)
        # sourcils : lames épaisses, basses côté nez
        f = cfg.get('froncer', 1.0); e = .0046 if fem else .0072; a0, a1, a2 = .0135 - .0030 * f, .0205, .0190
        if h == 'joie': a0, a1, a2 = .0215, .0290, .0215
        if h == 'triste': a0, a1, a2 = .0260, .0215, .0120
        D.ruban('sourcil', S_([(-.0215, a0 - .001), (-.012, a0 + .0022), (.004, (a0 + a1) / 2 + .0032), (.017, a1 + .0010), (.0290, a2 - .0030)]), [e * .75, e * 1.15, e * 1.05, e * .7, .0004], mats['sourcil'], .0030)
        if h == 'normal' and f > .8 and not fem: D.ruban('ride', [(s * .0055, .0185), (s * .0040, .0120), (s * .0052, .0060)], [.0002, .0011, .0002], encre, .0012)
    # nez : arête et base
    D.ruban('nez', [(.0052, -.0020), (.0066, -.0160), (.0072, -.0290)], [.0002, .0009, .0002], ombre, .0009)
    D.ruban('nez2', [(-.0085, -.0415), (-.0045, -.0462), (.0015, -.0474), (.0070, -.0448), (.0098, -.0400)], [.0003, .0015, .0010, .0018, .0003], encre, .0010)
    zb = -.0725
    if h == 'joie':
        D.aplat('bouche', [(-.0285, zb + .0085), (-.014, zb + .0050), (0, zb + .0040), (.014, zb + .0050), (.0285, zb + .0085), (.022, zb - .0085), (.010, zb - .0165), (0, zb - .0185), (-.010, zb - .0165), (-.022, zb - .0085)], mats['bouche'], .0020)
        D.aplat('dents', [(-.0255, zb + .0066), (-.013, zb + .0036), (0, zb + .0026), (.013, zb + .0036), (.0255, zb + .0066), (.021, zb - .0010), (.010, zb - .0050), (0, zb - .0062), (-.010, zb - .0050), (-.021, zb - .0010)], mats['eclat'], .0028)
        D.ruban('levre', [(-.0315, zb + .0110), (-.0285, zb + .0085), (-.014, zb + .0050), (0, zb + .0040), (.014, zb + .0050), (.0285, zb + .0085), (.0315, zb + .0110)], [.0004, .0016, .0018, .0014, .0018, .0016, .0004], encre, .0032)
        D.ruban('levre2', [(-.0285, zb + .0085), (-.022, zb - .0085), (-.010, zb - .0165), (0, zb - .0185), (.010, zb - .0165), (.022, zb - .0085), (.0285, zb + .0085)], [.0008, .0012, .0014, .0014, .0014, .0012, .0008], encre, .0032, n=40)
    else:
        q = -.0038 if h == 'triste' else .0
        D.ruban('bouche', [(-.0185, zb - .0012 + q), (-.009, zb + .0003), (0, zb - .0010), (.009, zb + .0003), (.0195, zb - .0008 + q)], [.0004, .0019, .0012, .0019, .0004], encre, .0012)
        D.ruban('sousl', [(-.0075, zb - .0125), (0, zb - .0140), (.0080, zb - .0122)], [.0002, .0014, .0002], ombre, .0010)
        if fem: D.aplat('rouge', [(-.012, zb - .001), (0, zb - .002), (.013, zb - .001), (.007, zb - .0072), (0, zb - .0082), (-.007, zb - .0072)], mats['levres'], .0009)


def sphere(c, r, n=16, m=10):
    V, F = [], []
    for j in range(m + 1):
        for i in range(n): a = i / n * math.tau; b = math.pi * j / m; V.append(Vector((c[0] + r * math.sin(b) * math.cos(a), c[1] + r * math.sin(b) * math.sin(a), c[2] + r * math.cos(b))))
    for j in range(m):
        for i in range(n): F.append((j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n))
    return V, F


def grandir_tete(C, g=1.12, sauf=('maillot', 'numero')):
    """tête un peu plus grande que nature, comme sur les cartes"""
    p = np.array([0, -.03, C.ze - .115])
    for o in bpy.context.scene.collection.objects:
        if o.type != 'MESH' or o.name.split('.')[0] in sauf: continue
        n = len(o.data.vertices); v = np.empty(n * 3); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
        w = lisse(-.150, -.085, v[:, 2] - C.ze) if o.name.startswith('peau') else np.ones(n)
        v += (v - p) * ((g - 1) * w)[:, None]; o.data.vertices.foreach_set('co', v.ravel()); o.data.update()


# ------------------------------------------------------------------ cheveux
TEINTES = {  # base, ombre, reflet, encre, liseré
    'noir': ('#17171d', '#08080b', '#6b6470', '#030304', '#f2d9b0'), 'brun': ('#4a2614', '#210e07', '#a65f2c', '#0a0402', '#ffbe72'),
    'chatain': ('#8a4f22', '#48240d', '#d98c42', '#160903', '#ffd08a'), 'blond': ('#f0cf83', '#b07a34', '#fff1c2', '#3a200a', '#fffbe6'),
    'roux': ('#c8551a', '#742407', '#ff9a45', '#200803', '#ffcf8e'), 'rouge': ('#b3151d', '#5b060c', '#ff5a50', '#1a0204', '#ffb09a'),
    'nuit': ('#1d3270', '#0b1535', '#5f8ce6', '#03060f', '#cfe2ff'), 'platine': ('#dfe3ec', '#8d97ad', '#ffffff', '#1d2230', '#ffffff')}


class Crane:
    def __init__(s, co, faces, ze):
        t = (co[:, 2] > ze - .185) & (np.hypot(co[:, 0], co[:, 1] + .02) < .13); s.b = BVHTree.FromPolygons([tuple(v) for v in co], [f for f in faces if all(t[i] for i in f)]); s.c = Vector((0, -.035, ze + .022)); s.ze = ze

    def dehors(s, p, d):
        q, n, _, _ = s.b.find_nearest(p)
        if q is None: return p
        r = p - q; o = (q - s.c).normalized()
        if n.dot(o) < 0: n = -n
        k = r.dot(n)
        return q + n * d if k < d and r.length < .035 else p

    def racine(s, a, e):
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        h = s.b.ray_cast(s.c, d)
        return (h[0], d) if h[0] else (s.c + d * .1, d)


def ligne(a):
    """implantation : hauteur minimale des racines selon l'azimut (0 : front, 180 : nuque)"""
    a = abs(math.degrees(a)); return math.radians(np.interp(a, [0, 25, 45, 62, 80, 100, 125, 150, 180], [36, 35, 28, 13, 3, 6, -20, -36, -40]))


class Meches:
    def __init__(s): s.V, s.F, s.C = [], [], []

    def meche(s, pts, w, tir, plat_=.55, cote=5, prof=None):
        n = len(pts); b = len(s.V); T = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
        u = T[0].orthogonal().normalized()
        for i in range(n):
            t = i / (n - 1); u = (u - T[i] * u.dot(T[i]));  u = u.normalized() if u.length > 1e-6 else T[i].orthogonal().normalized(); v = T[i].cross(u)
            r = w * (prof(t) if prof else (.6 + .4 * min(1, t * 4)) * max(0.02, 1 - t ** 2.0))
            for k in range(cote): a = k / cote * math.tau; s.V.append(pts[i] + u * math.cos(a) * r + v * math.sin(a) * r * plat_); s.C.append((t, tir, 0, 1))
        for i in range(n - 1):
            for k in range(cote): s.F.append((b + i * cote + k, b + i * cote + (k + 1) % cote, b + (i + 1) * cote + (k + 1) % cote, b + (i + 1) * cote + k))
        s.F.append(tuple(b + k for k in range(cote))[::-1]); s.F.append(tuple(b + (n - 1) * cote + k for k in range(cote)))

    def fin(s, nom, mat, encre=.0011):
        o = objet(nom, s.V, s.F, mat); a = o.data.color_attributes.new('meche', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array(s.C, dtype=float).ravel())
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
        if encre: encrer(o, encre)
        return o


def pousser(K, M, R, a, e, L, w, o):
    """une mèche : part de la racine, suit l'épi, retombe, se retourne au bout"""
    p, d0 = K.racine(a, e); n = o.get('pas', 10); pas = L / n
    ep = o.get('epi', (math.pi, math.radians(62))); q, _ = K.racine(*ep); n0 = (p - K.c).normalized()
    if o.get('raie') is not None:
        x = p.x - o['raie']; f = Vector((math.copysign(1, x) if abs(x) > 1e-4 else R.choice((-1, 1)), -.25 if math.cos(a) > 0 else .35, -.1))
    else: f = p - q
    f = f - n0 * f.dot(n0); f = f.normalized() if f.length > 1e-4 else n0.orthogonal().normalized()
    j = o.get('desordre', .35); f = (f + Vector((R.gauss(0, j), R.gauss(0, j), R.gauss(0, j)))).normalized(); d = (f + n0 * o.get('leve', .5)).normalized()
    pts = [p - n0 * .004]; ph = R.uniform(0, math.tau); g = o.get('poids', .16); fl = o.get('retour', .30); base = o.get('volume', .010) * (1 + .5 * R.random()); amp = o.get('boucle', 0); tour = o.get('tours', 2.0)
    fx = Vector((R.gauss(0, .5), R.gauss(0, .5), .5 + R.random()))
    for i in range(1, n + 1):
        t = i / n; nn = (p - K.c).normalized()
        d = (d + Vector((0, 0, -1)) * g * (1 + t) + (nn * .8 + fx) * fl * t ** 3).normalized()
        p = K.dehors(p + d * pas, base * min(1, .4 + t))
        q = p
        if amp: u = d.orthogonal().normalized(); v = d.cross(u); an = ph + t * tour * math.tau; q = p + (u * math.cos(an) + v * math.sin(an)) * amp * min(1, t * 2.5)
        pts.append(q)
    if max((pts[i + 1] - pts[i]).length for i in range(1, n)) > max(pas * 2.2, .020) + 2.5 * amp: return  # mèche accrochée au col : on l'oublie
    M.meche(pts, w * (.75 + .5 * R.random()), R.random(), o.get('plat', .5), prof=o.get('prof'))


def tirer(K, M, R, a, e, noeud, w, vol=.006, n=12):
    """mèche plaquée de la racine jusqu'au nœud"""
    p, _ = K.racine(a, e); q = Vector(noeud); pts = []
    for i in range(n + 1):
        t = i / n; x = p.lerp(q, t); r = (x - K.c); L = lerp_((p - K.c).length, (q - K.c).length, t); x = K.c + r.normalized() * max(L, .02); pts.append(K.dehors(x, vol * min(1, t * 6 + .2)) if t < .92 else x)
    M.meche(pts, w * (.8 + .4 * R.random()), R.random(), .5, prof=lambda t: .7 + .3 * math.sin(t * math.pi))


def lerp_(a, b, t): return a + (b - a) * t


def gerbe(K, M, R, depart, dir_, n, L, w, o):
    """paquet de mèches libres : queue-de-cheval"""
    for _ in range(n):
        p = Vector(depart) + Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))) * o.get('large', .008); d = (Vector(dir_) + Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))) * o.get('desordre', .2)).normalized()
        pts = [p.copy()]; m = 14; l = L * R.uniform(.7, 1.1)
        for i in range(m):
            t = i / m; d = (d + Vector((0, 0, -1)) * o.get('poids', .2) + Vector((R.gauss(0, .04), R.gauss(0, .04), 0)) + Vector((0, .6, .5)) * o.get('retour', .2) * max(0, t - .7)).normalized(); p = p + d * l / m; pts.append(p.copy())
        M.meche(pts, w * R.uniform(.7, 1.3), R.random(), .55, prof=lambda t: (.5 + .5 * min(1, t * 5)) * max(.02, 1 - t ** 2.5))


def boule(M, R, c, r, n, w):
    """chignon : brins enroulés"""
    c = Vector(c)
    for _ in range(n):
        ax = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); a0 = R.uniform(0, 6.28)
        M.meche([c + (u * math.cos(a0 + i * .28) + v * math.sin(a0 + i * .28)) * r * (.90 + .1 * math.sin(i * .5)) + ax * r * .25 * math.cos(i * .2) for i in range(12)], w, R.random(), .6, prof=lambda t: math.sin(max(.03, min(.97, t)) * math.pi) ** .5)


def calotte_cheveux(K, mat, co, faces, ep=.004, marge=0.0):
    """fond sombre sous les mèches : la peau du crâne ne se voit jamais"""
    d = co - np.array(K.c); a = np.arctan2(d[:, 0], -d[:, 1]); e = np.arctan2(d[:, 2], np.hypot(d[:, 0], d[:, 1]))
    ok = (e > np.array([ligne(x) for x in a]) + marge) & (np.linalg.norm(d, axis=1) < .16) & (abs(co[:, 0]) < .0795)
    F = [f for f in faces if all(ok[i] for i in f)]; ids = sorted({i for f in F for i in f}); m = {i: k for k, i in enumerate(ids)}
    N = d / np.linalg.norm(d, axis=1)[:, None]
    o = objet('calotte', co[ids] + N[ids] * ep, [tuple(m[i] for i in f) for f in F], mat); return o
