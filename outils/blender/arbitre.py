"""Arbitre et juge de touche de SHUKIK, d'après les cartes Faute et Hors-jeu.
blender -b --python arbitre.py -- <sortie> <scène|tout> [images : a-b | toutes] [largeur]
Squelette et poses écrits ici : chaque os est orienté par une direction dans l'espace, les bras par cinématique inverse."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perso import *
from perso import _arbre, _lumiere, _math, _bruit, _melange, _sortie
import avatars as AV

V = lambda *a: np.array(a, float)
unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)

# ---------------------------------------------------------------- squelette (côté gauche : +X)
def _main(px, py): return V(0, -.087 + (px - 906) * .000433, .831 - (py - 300) * .000433)
OS = {'bassin': (None, V(0, 0, .93), V(0, 0, 1.03)), 'ventre': ('bassin', V(0, 0, 1.03), V(0, 0, 1.19)), 'torse': ('ventre', V(0, 0, 1.19), V(0, .0, 1.42)), 'cou': ('torse', V(0, -.005, 1.42), V(0, -.025, 1.49)), 'tete': ('cou', V(0, -.025, 1.49), V(0, -.04, 1.66)),
      'clav': ('torse', V(.03, -.01, 1.39), V(.175, .0, 1.375)), 'bras': ('clav', V(.180, .0, 1.372), V(.284, .003, 1.108)), 'avb': ('bras', V(.284, .003, 1.108), V(.373, -.062, .885)), 'main': ('avb', V(.373, -.062, .885), _main(850, 365)),
      'cuisse': ('bassin', V(.095, -.012, .87), V(.128, .004, .49)), 'tibia': ('cuisse', V(.128, .004, .49), V(.170, .055, .09))}
DOIGTS = {'index': [(800, 340), (758, 410), (735, 455), (722, 495)], 'majeur': [(850, 365), (815, 440), (795, 495), (777, 548)], 'annul': [(905, 380), (880, 460), (863, 515), (848, 562)], 'auric': [(960, 385), (963, 450), (962, 495), (960, 543)], 'pouce': [(868, 228), (800, 262), (750, 305), (703, 350)]}


def squelette(co):
    B = {}
    def x_de(p):
        m = co[(co[:, 0] > .33) & (abs(co[:, 1] - p[1]) < .008) & (abs(co[:, 2] - p[2]) < .008)]
        return V((m[:, 0].min() + m[:, 0].max()) / 2 if len(m) else .39, p[1], p[2])
    o = dict(OS); o['main'] = ('avb', OS['main'][1], x_de(OS['main'][2]))
    for d, pts in DOIGTS.items():
        q = [x_de(_main(*p)) for p in pts]
        for k in range(3): o[d + str(k)] = ('main' if k == 0 else d + str(k - 1), q[k], q[k + 1])
    for n, (p, h, t) in o.items():
        if n in ('bassin', 'ventre', 'torse', 'cou', 'tete'): B[n] = (p, h, t); continue
        for s, k in ((1, '.G'), (-1, '.D')): m = V(s, 1, 1); B[n + k] = (p if p in ('bassin', 'ventre', 'torse') else p + k, h * m, t * m)
    return B


def poids(C2):
    """poids d'os : diffusion de chaleur de Blender sur le corps léger, puis report sur le corps fin"""
    f = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'shukik-poids-2.npz')
    if os.path.exists(f): z = np.load(f, allow_pickle=True); return list(z['noms']), z['w']
    C = Corps('m', 0); B = squelette(C2.co); m = bpy.data.materials.new('x'); o = objet('leger', C.co, C.faces, m)
    ar = bpy.data.armatures.new('a'); a = bpy.data.objects.new('a', ar); bpy.context.scene.collection.objects.link(a); bpy.context.view_layer.objects.active = a; bpy.ops.object.mode_set(mode='EDIT')
    for n, (p, h, t) in B.items(): e = ar.edit_bones.new(n); e.head = h; e.tail = t
    for n, (p, h, t) in B.items():
        if p: ar.edit_bones[n].parent = ar.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); a.select_set(True); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    noms = list(B); W = np.zeros((len(C.co), len(noms))); ix = {g.index: noms.index(g.name) for g in o.vertex_groups if g.name in B}
    for v in o.data.vertices:
        for g in v.groups:
            if g.group in ix: W[v.index, ix[g.group]] = g.weight
    vide = W.sum(1) < .01; print('POIDS sommets sans os :', int(vide.sum()))
    from mathutils.kdtree import KDTree
    kd = KDTree(len(C.co)); [kd.insert(c, i) for i, c in enumerate(C.co) if not vide[i]]; kd.balance()
    out = np.zeros((len(C2.co), len(noms)))
    for i, c in enumerate(C2.co):
        for _, j, d in kd.find_n(c, 4): out[i] += W[j] / (d + 1e-4)
    out /= out.sum(1)[:, None]; bpy.data.objects.remove(o); bpy.data.objects.remove(a); np.savez(f, noms=np.array(noms, dtype=object), w=out); return noms, out


def rot(axe, deg): return np.array(Matrix.Rotation(math.radians(deg), 3, Vector(axe)))
def vers(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def euler(x, y, z): return rot((0, 0, 1), z) @ rot((0, 1, 0), y) @ rot((1, 0, 0), x)


class Pantin:
    def __init__(s, B):
        s.B = B; s.repos = {}
        for k, sg in (('.G', 1), ('.D', -1)):
            w = B['main' + k][1]; d = unit(B['majeur0' + k][1] - w); l = unit(B['auric0' + k][1] - B['index0' + k][1]); n = unit(np.cross(d, l)) * sg
            if n[0] * sg > 0: n = -n  # la paume regarde vers le corps
            n = unit(n - d * d.dot(n)); s.repos[k] = (d, n)

    def poser(s, p):
        """p : bassin(x,y,z,lacet), ventre/torse/tete (rx, ry, rz), et par bras : poignet (cible), coude (pôle), main (direction, paume), doigts"""
        B = s.B; R, P_ = {}, {}
        def pos(n): q = B[n][0]; return P_[q] + R[q] @ (B[n][1] - B[q][1])
        b = p.get('bassin', (0, 0, 0, 0)); R['bassin'] = euler(0, p.get('hanche', 0), b[3]); P_['bassin'] = B['bassin'][1] + V(*b[:3])
        for n in ('ventre', 'torse', 'cou', 'tete'): P_[n] = pos(n); R[n] = R[B[n][0]] @ euler(*p.get(n, (0, 0, 0)))
        for k, sg in (('.G', 1), ('.D', -1)):
            a = p['bras' + k]; c = 'clav' + k; P_[c] = pos(c); T = R['torse']
            but = V(*a['poignet']); but = P_['torse'] + T @ (but - B['torse'][1]) if a.get('local', True) else but
            if 'tete' in a: but = but + (P_['tete'] + R['tete'] @ (V(*a['tete']) - B['tete'][1]) - but) * a.get('kt', 1)
            leve = np.clip((but[2] - 1.35) / .5, 0, 1); R[c] = T @ rot((0, 1, 0), -sg * (a.get('epaule', 0) + 24 * leve))
            br, av, ma = 'bras' + k, 'avb' + k, 'main' + k; P_[br] = pos(br); S_ = P_[br]
            l1 = np.linalg.norm(B[av][1] - B[br][1]); l2 = np.linalg.norm(B[ma][1] - B[av][1]); d = but - S_; L = min(np.linalg.norm(d), (l1 + l2) * .9985); u = unit(d)
            ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L); pole = T @ V(*a['coude']); q = unit(pole - u * pole.dot(u)); E = S_ + u * l1 * ca + q * l1 * math.sqrt(max(0, 1 - ca * ca)); Wp = S_ + u * L
            R[br] = vers(R[c] @ unit(B[av][1] - B[br][1]), unit(E - S_)) @ R[c]; P_[av] = E
            # roulis du bras : le pli du coude suit le plan du bras
            R[av] = vers(R[br] @ unit(B[ma][1] - B[av][1]), unit(Wp - E)) @ R[br]; P_[ma] = Wp
            d0, n0 = s.repos[k]; dm, nm = a['main']; dm = unit(T @ V(*dm)); nm = T @ V(*nm); nm = unit(nm - dm * nm.dot(dm))
            F0 = np.stack([d0, n0, np.cross(d0, n0)], 1); F1 = np.stack([dm, nm, np.cross(dm, nm)], 1); R[ma] = F1 @ F0.T
            rel = Matrix(R[ma] @ R[av].T).to_quaternion(); ax = unit(Wp - E); tw = 2 * math.atan2(float(np.dot([rel.x, rel.y, rel.z], ax)), rel.w); tw = (tw + math.pi) % math.tau - math.pi; R[av] = rot(ax, math.degrees(tw) * .5) @ R[av]
            for f in ('index', 'majeur', 'annul', 'auric', 'pouce'):
                cr = a['doigts'].get(f, a['doigts'].get('tous', (20, 25, 15)))
                for i in range(3):
                    n = f + str(i) + k; P_[n] = pos(n); dd = unit(B[n][2] - B[n][1])
                    axe = unit(np.cross(dd, n0)) if f != 'pouce' else unit(np.cross(dd, unit(B['majeur0' + k][1] + n0 * .035 - B[n][1])))
                    R[n] = R[B[n][0]] @ rot(axe, cr[i])
        for k in ('.G', '.D'):
            for n in ('cuisse' + k, 'tibia' + k): P_[n] = pos(n); R[n] = R[B[n][0]] @ euler(*p.get(n, (0, 0, 0)))
        return R, P_


# ---------------------------------------------------------------- tenue
def toile(nom, base, ombre, encre, bord, larg=.014, clair=None):
    """tissu : aplat, ombre franche, plis encrés, liseré ; clair = trait de lumière (tissus noirs)"""
    m, t = _arbre(nom); l = _lumiere(t); l2 = _math(t, 'ADD', l, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, (120, 120, 22)), .5), .24))
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'bord'; k = _math(t, 'LESS_THAN', a.outputs['Fac'], larg); pl = t.nodes.new('ShaderNodeAttribute'); pl.attribute_name = 'plis'
    c = _melange(t, _math(t, 'GREATER_THAN', l2, .44), ombre, base); c = _melange(t, _math(t, 'GREATER_THAN', l, .02), _melange(t, .5, encre, ombre), c)
    if clair: c = _melange(t, _math(t, 'GREATER_THAN', l2, .97), c, clair)
    tr = _math(t, 'GREATER_THAN', _math(t, 'ADD', pl.outputs['Fac'], _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, (55, 55, 55)), .5), .3)), 2.0)
    c = _melange(t, tr, c, clair or encre); B = _melange(t, _math(t, 'GREATER_THAN', l2, .55), lin(bord[1]), lin(bord[0])); _sortie(t, _melange(t, k, c, B)); return m


class Arbitre:
    def __init__(s, tenue='jaune'):
        s.jaune = tenue == 'jaune'; R_ = s.R = random.Random(5); C = s.C = visage(Corps('m', 2), dict(menton=.17, nez=.26, oeil=1.08)); cfg = s.cfg = dict(genre='m', peau='doree', teinte='noir', yeux='brun', coupe='arbitre' if tenue == 'jaune' else 'pics', froncer=1.5)
        s.noms, s.W = poids(C); s.B = squelette(C.co); s.P = Pantin(s.B); s.objets = []
        mt = s.m = AV.matieres(dict(cfg, coupe='pics'), 0)
        noir = ('#1b1c22', '#0a0a0e')
        if tenue == 'jaune': haut = toile('haut', lin('#f7c60e'), lin('#c07d05'), lin('#1d1002'), noir)
        else: haut = toile('haut', lin('#26272e'), lin('#111116'), lin('#020203'), ('#3a3b44', '#1b1c22'), .006)
        bas = toile('bas', lin('#26272e'), lin('#111116'), lin('#020203'), ('#26272e', '#111116'), -1, lin('#6d6f7c')); s.noir = cel('noir', lin('#2b2c33'), lin('#0c0c10'), s1=.45, bruit=.15, lisere=lin('#8a8c98'), vers=(-1, .3, .5), seuil=.35)
        n0 = set(bpy.context.scene.collection.objects); corps = objet('peau', C.co, C.faces, mt['peau'])
        a = corps.data.attributes.new('cou', 'FLOAT', 'POINT'); a.data.foreach_set('value', ((C.co[:, 2] < C.ze - .112) & (C.co[:, 2] > 1.36) & (abs(C.co[:, 0]) < .1)).astype(float)); encrer(corps, .0021)
        regard(C, Dessin(C), cfg, mt); K = Crane(C.co, C.faces, C.ze); AV.coiffer(dict(cfg, coupe='arbitre'), C, K, C.co, C.faces, R_, mt)
        if tenue == 'jaune': # micro-casque de la carte Faute
            T = Meches(); z = C.ze; T.meche([Vector((-.079, -.022, z - .030)), Vector((-.078, -.050, z - .058)), Vector((-.066, -.092, z - .080)), Vector((-.050, -.126, z - .084))], .0026, .5, 1, 6, lambda t: 1); a_, b_ = sphere((-.047, -.131, z - .084), .0072, 10, 8); encrer(objet('micro', a_, b_, s.noir), .001); encrer(objet('casque', T.V, T.F, s.noir), .001)
        grandir_tete(C, 1.13)
        v = np.empty(len(corps.data.vertices) * 3); corps.data.vertices.foreach_get('co', v); C.co = v.reshape(-1, 3)
        s.ze = C.ze + .115 * .13; it = s.noms.index('tete')
        for o in set(bpy.context.scene.collection.objects) - n0:
            if o is not corps: s.ajouter(o, 'tete')
        s.objets.append((corps, C.co, s.W)); s.habiller(haut, bas); s.accessoires()
        # la peau cachée par la tenue est retirée
        import bmesh
        bm = bmesh.new(); bm.from_mesh(corps.data); bm.verts.ensure_lookup_table(); cache = s.cache; bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(cache[q.index] for q in f.verts)], context='FACES_ONLY'); bm.to_mesh(corps.data); bm.free()

    def ajouter(s, o, os_):
        n = len(o.data.vertices); v = np.empty(n * 3); o.data.vertices.foreach_get('co', v); w = np.zeros((n, len(s.noms))); w[:, s.noms.index(os_)] = 1; s.objets.append((o, v.reshape(-1, 3), w))

    def piece(s, nom, ok, bord, ep, lis, mat, plis=None, extra=None, encre=.0030):
        co, faces = s.C.co, s.C.faces; F = [f for f in faces if all(ok[i] for i in f)]; ids = np.array(sorted({i for f in F for i in f})); m = -np.ones(len(co), int); m[ids] = np.arange(len(ids)); F = [tuple(int(m[i]) for i in f) for f in F]
        N = normales(co, faces)[ids]; adj = adjacence(len(ids), F); mq = .06 + .94 * lisse(.0, .055, bord[ids]) if bord[ids].min() < .02 else None; p = lissage(co[ids] + N * ep, adj, .6, lis, mq) + N * ep * .5
        if extra is not None: p = extra(p, co[ids])
        pl = np.zeros(len(p)) if plis is None else plis(p); p = p - normales(p, F) * (pl * .009)[:, None]; p = lissage(p, adj, .4, 2)
        w = lissage_w(s.W[ids], adj, 6); o = objet(nom, p, F, mat)
        for k, x in (('bord', bord[ids]), ('plis', pl)): a = o.data.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', x)
        encrer(o, encre); s.objets.append((o, p, w)); return o, p, F, w

    def habiller(s, haut, bas):
        from mathutils import noise
        co = s.C.co; x, y, z = co.T; zc = 1.572 - .19; iA = [i for i, n in enumerate(s.noms) if n.split('.')[0] in ('avb', 'main') or n[:-3].startswith(('index', 'majeur', 'annul', 'auric', 'pouce')) or n[:5] in ('index', 'majeu', 'annul', 'auric', 'pouce')]; avb = s.W[:, iA].sum(1)
        dev = lisse(-.02, -.07, y); enc = dev * ((zc - .020) + abs(x) * 1.1) + (1 - dev) * (zc + .050 - abs(x) * .10) - z
        a0, a1 = OS['bras'][1], OS['bras'][2]; ax = unit(a1 - a0); lg = np.linalg.norm(a1 - a0); t = ((np.stack([abs(x), y, z], 1) - a0) @ ax); manche = lg * .80 - t; surbras = abs(x) > .185
        bord = np.minimum(enc, np.where(surbras, manche, 1)); ok = (bord > -.002) & (z > .90) & ~((abs(x) > .2) & (z < 1.0))
        def pl_haut(p):
            r = np.zeros(len(p))
            for sg in (-1, 1):
                d = p - V(sg * .165, 0, 1.27); q = np.linalg.norm(d[:, [0, 2]], axis=1); an = np.arctan2(d[:, 2], d[:, 0] * sg); r += (1 - np.minimum(1, abs(np.array([noise.noise(Vector((a * 3.0 + 5 * sg, k * 6, 1.7))) for a, k in zip(an, q)])) * 5)) * np.exp(-((q - .09) / .11) ** 2)
            b = np.array([noise.noise(Vector((k[0] * 7, k[1] * 7 + 3, k[2] * 26))) for k in p]); return r + (1 - np.minimum(1, abs(b) * 5)) * lisse(1.12, .98, p[:, 2]) * .8
        def ample(p, b): p = p.copy(); w = lisse(1.25, .98, p[:, 2]) * (abs(p[:, 0]) < .21); p[:, 0] *= 1 + .07 * w; p[:, 1] = p[:, 1] * (1 + .14 * w) ; return p
        s.haut = s.piece('haut', ok, bord, .010, 50, haut, pl_haut, ample)
        # short
        okb = (z < .985) & (z > .565) & (abs(x) < .235) & (avb < .05) & (s.W[:, [i for i, n in enumerate(s.noms) if n[:4] in ('bras', 'clav')]].sum(1) < .05)
        def pl_bas(p): return (1 - np.minimum(1, abs(np.array([noise.noise(Vector((k[0] * 22, k[1] * 22, k[2] * 5))) for k in p])) * 5)) * .9
        def evase(p, b):
            p = p.copy(); w = lisse(.84, .57, p[:, 2]); cx = np.sign(p[:, 0]) * .112; p[:, 0] += (p[:, 0] - cx) * .26 * w; p[:, 1] += (p[:, 1] + .012) * .24 * w; return p
        s.short = s.piece('short', okb, z - .565, .012, 45, bas, pl_bas, evase)
        s.cache = ((bord > .03) & (z > .93) & (abs(x) < .3)) | (okb & (z > .60) & (z < .97))
        # poignets
        q0, q1 = OS['avb'][1], OS['avb'][2]; axb = unit(q1 - q0); lb = np.linalg.norm(q1 - q0); tb = (np.stack([abs(x), y, z], 1) - q0) @ axb
        s.piece('poignet', (tb > lb * .74) & (tb < lb * .97) & (abs(x) > .28) & (z < 1.1), z * 0 + 1, .0045, 4, s.noir, encre=.0018)

    def accessoires(s):
        co = s.C.co; b = BVHTree.FromPolygons([tuple(v) for v in co], s.C.faces); axe = lambda z: V(0, -.005 + (1.42 - z) * -.1, z); mm = {}
        # col rabattu, ouvert devant
        n = 56; VV, F = [], []
        for i in range(n):
            a = math.radians(-164 + 328 * i / (n - 1)); d = V(math.sin(a), math.cos(a), 0); av = (1 - math.cos(a)) / 2; z = 1.452 - .062 * av ** 1.6; c = V(0, -.012 - .01 * av, z); h = b.ray_cast(Vector(c), Vector(d))[0]; r = np.linalg.norm(np.array(h) - c) if h else .07; pointe = max(0, 1 - abs(abs(math.degrees(a)) - 150) / 34)
            for rr, dz in ((r + .004, -.012), (r + .007, .016), (r + .012, .020), (r + .020 + .012 * av, -.004), (r + .030 + .018 * av, -.022 - .030 * pointe)): VV.append(c + d * rr + V(0, 0, dz))
        for i in range(n - 1):
            for j in range(4): k = i * 5 + j; F.append((k, k + 5, k + 6, k + 1))
        o = encrer(objet('col', VV, F, s.noir), .0026); o.modifiers['encre'].offset = 0; s.ajouter(o, 'torse')
        # poche de poitrine
        _, p, Fh, w = s.haut; bh = BVHTree.FromPolygons([tuple(v) for v in p], Fh); D = Dessin.__new__(Dessin); D.b = bh; D.ze = 0; D.dernier = -.12
        for nom, pts, e, m, r in (('poche', [(.052, 1.268), (.112, 1.272)], [.013, .013], s.noir, .0026), ('poche1', [(.053, 1.262), (.054, 1.195), (.083, 1.183), (.112, 1.198), (.111, 1.266)], [.0022] * 5, s.m['trait'], .0022)): s.ajouter(D.ruban(nom, pts, e, m, r, 30), 'torse')
        # plis tracés à l'encre, comme sur la carte : ils partent des aisselles, des épaules et de la ceinture
        from mathutils.kdtree import KDTree
        kd = KDTree(len(p)); [kd.insert(q, i) for i, q in enumerate(p)]; kd.balance(); Rr = random.Random(8); clair = cel('plicl', lin('#77798a'), lin('#4a4c58'), s1=.4, bruit=.1)
        def pli(pts, e, m, D=D, kd=kd, w=w, r=.0016):
            o = D.ruban('pli', pts, e, m, r, 18); v = np.array([q.co for q in o.data.vertices]); s.objets.append((o, v, np.array([w[kd.find(Vector(q))[1]] for q in v])))
        encre = s.m['trait'] if s.jaune else clair
        for sg in (-1, 1):
            for i in range(13): # aisselle
                a = math.radians(-100 + i * 21 + Rr.uniform(-7, 7)); r0 = Rr.uniform(.018, .040); L = Rr.uniform(.035, .105); c = V(sg * .176, 1.262); d = V(-sg * math.cos(a), math.sin(a)); n = V(-d[1], d[0]) * Rr.uniform(-.012, .012); e = Rr.uniform(.0024, .0042)
                pli([c + d * r0, c + d * (r0 + L * .5) + n, c + d * (r0 + L)], [e, e * .7, .0002], encre)
            for i in range(6): # couture et manche
                z0 = 1.375 - i * .018; pli([V(sg * (.150 + i * .004), z0), V(sg * (.172 + i * .004), z0 - .010), V(sg * (.196 + i * .005), z0 - .034 - Rr.uniform(0, .012))], [.0003, .0026, .0002], encre)
        for X in (-.150, -.138, -.112, -.104, -.071, -.022, -.012, .031, .066, .075, .112, .129, .137): # ceinture
            L = Rr.uniform(.02, .06) * (2.0 if Rr.random() < .3 else 1); k = Rr.uniform(.01, .05) * (1 if X < 0 else -1); e = Rr.uniform(.0022, .0052); pli([V(X, .950), V(X + k * .3, .950 + L * .5), V(X + k, .950 + L)], [e, e * .6, .0002], encre)
        for a, b_, c in ((V(-.12, 1.02), V(-.04, 1.06), V(.03, 1.13)), (V(.13, 1.04), V(.07, 1.09), V(.03, 1.17)), (V(-.13, 1.12), V(-.08, 1.13), V(-.03, 1.17))): pli([a, b_, c], [.0030, .0024, .0002], encre)
        _, ps, Fs, ws = s.short; D2 = Dessin.__new__(Dessin); D2.b = BVHTree.FromPolygons([tuple(v) for v in ps], Fs); D2.ze = 0; D2.dernier = -.1; k2 = KDTree(len(ps)); [k2.insert(q, i) for i, q in enumerate(ps)]; k2.balance()
        for X in (-.158, -.149, -.121, -.098, -.092, -.055, -.018, .014, .043, .081, .089, .118, .147, .156): L = Rr.choice((.03, .05, .07, .20)); pli([V(X, .925), V(X * 1.05 + Rr.uniform(-.008, .008), .925 - L * .5), V(X * 1.12, .925 - L)], [.0020, .0016, .0002], clair, D2, k2, ws)
        # sifflet, carton, drapeau : portés par la main droite ou la bouche
        met = cel('metal', lin('#c9ced6'), lin('#6d7480'), lin('#23262d'), s1=.45, s2=.05, bruit=.1, clair=lin('#ffffff'), s3=.9)
        VV, F = sphere((0, 0, 0), .0125, 16, 10); VV = [Vector((v.x * .72, v.y, v.z)) for v in VV]; o1 = objet('sifflet', VV, F, met); T = Meches(); T.meche([Vector((0, .002, .009)), Vector((0, .018, .0085)), Vector((0, .034, .0080))], .0068, .5, .55, 6, lambda t: 1); o2 = objet('bec', T.V, T.F, met); s.sifflet = [encrer(o1, .0011), encrer(o2, .0011)]
        for q in s.sifflet:
            for v in q.data.vertices: v.co = v.co * 1.25
        s.carton = {}
        for k, c in (('jaune', '#ffd800'), ('rouge', '#f0101c')):
            g = [(-.045, -.001, -.062), (.045, -.001, -.062), (.045, -.001, .062), (-.045, -.001, .062), (-.045, .001, -.062), (.045, .001, -.062), (.045, .001, .062), (-.045, .001, .062)]; o = objet('carton-' + k, g, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], plat('c' + k, lin(c)), False); s.carton[k] = encrer(o, .0026)
        # drapeau du juge de touche : quartiers rouges et jaunes
        T = Meches(); T.meche([Vector((0, 0, -.06)), Vector((0, 0, .44))], .0085, .5, 1, 8, lambda t: 1); s.hampe = encrer(objet('hampe', T.V, T.F, s.noir), .0018)
        s.nx, s.nz = 18, 12; VV = [(0, 0, 0)] * ((s.nx + 1) * (s.nz + 1)); F = [(j * (s.nx + 1) + i, j * (s.nx + 1) + i + 1, (j + 1) * (s.nx + 1) + i + 1, (j + 1) * (s.nx + 1) + i) for j in range(s.nz) for i in range(s.nx)]
        s.voile = objet('voile', VV, F, plat('vr', lin('#e8131d'))); s.voile.data.materials.append(plat('vj', lin('#ffd51f')))
        for k, f in enumerate(s.voile.data.polygons): i, j = k % s.nx, k // s.nx; f.material_index = int((i < s.nx // 2) != (j < s.nz // 2))
        encrer(s.voile, .0030); s.voile.modifiers['encre'].offset = 0
        s.libres = {o.name: np.array([v.co for v in o.data.vertices]) for o in s.sifflet + list(s.carton.values()) + [s.hampe]}

    def placer(s, o, M, visible=True):
        o.hide_render = not visible
        if visible: v = s.libres[o.name]; v = v @ M[0].T + M[1]; o.data.vertices.foreach_set('co', v.ravel()); o.data.update()

    def pose(s, p):
        R, P_ = s.P.poser(p); G = np.stack([R[n] for n in s.noms]); T = np.stack([P_[n] - R[n] @ s.B[n][1] for n in s.noms])
        for o, v, w in s.objets:
            q = np.einsum('ij,jab,ib->ia', w, G, v) + w @ T
            o.data.vertices.foreach_set('co', q.ravel()); o.data.update()
        s.Rg, s.Pg = R, P_
        # sifflet : aux lèvres ou dans la main
        ou = p.get('sifflet')
        if ou == 'bouche': c = P_['tete'] + R['tete'] @ (V(.0, -.026, -.0) + V(0, -.150 * 1.13, s.ze - .0745 * 1.13) - V(0, 0, 0) - s.B['tete'][1]); M = (R['tete'] @ rot((1, 0, 0), 6), c)
        elif ou: k = '.D'; c = P_['index1' + k] * .5 + P_['pouce2' + k] * .5; M = (R['main' + k], c)
        for o in s.sifflet: s.placer(o, M if ou else None, bool(ou))
        k = '.D'; d, n = s.P.repos[k]; H = R['main' + k]; dm, nm = H @ d, H @ n; ct = P_['index1' + k] * .5 + P_['majeur1' + k] * .5 + dm * .050 + nm * .060
        for kk, o in s.carton.items(): z_ = unit(dm + V(*p.get('carton_haut', (0, 0, .6)))); f_ = V(0, -1, 0) + V(*p.get('carton_face', (0, 0, 0))); f_ = unit(f_ - z_ * f_.dot(z_)); s.placer(o, (np.stack([np.cross(-f_, z_), -f_, z_], 1), ct), p.get('carton') == kk)


    def drapeau(s, p):
        q = p.get('drapeau'); s.placer(s.hampe, None, False) if q is None else None; s.voile.hide_render = q is None
        if q is None: return
        H = s.Rg['main.D']; d, n = s.P.repos['.D']; c = s.Pg['index1.D'] * .5 + s.Pg['auric1.D'] * .5 + (H @ n) * .004; ax = unit(V(*q['axe'])); u = unit(np.cross(ax, V(0, 1, 0))); s.placer(s.hampe, (np.stack([u, np.cross(ax, u), ax], 1), c))
        ph = q['phase'] * math.tau; lar, hau = .30, .25; ch = unit(V(*q['chute'])); v = []
        for j in range(s.nz + 1):
            for i in range(s.nx + 1):
                a, b = i / s.nx, j / s.nz; w = math.sin(ph - a * 5.2 + b * 1.1) * .040 * a ** .8
                v.append(c + ax * (.43 - b * hau + .02 * a * math.sin(ph - a * 4)) + ch * lar * a * (1 - .05 * math.cos(ph)) + unit(np.cross(ax, ch)) * w)
        s.voile.data.vertices.foreach_set('co', np.array(v).ravel()); s.voile.data.update()


def lissage_w(w, adj, n):
    a, d = adj
    for _ in range(n): w = .5 * w + .5 * np.stack([np.bincount(a[:, 0], w[a[:, 1], j], len(w)) for j in range(w.shape[1])], 1) / d[:, None]
    return w / w.sum(1)[:, None]


# ---------------------------------------------------------------- poses
POING = dict(tous=(78, 95, 55), pouce=(30, 35, 40)); TENDU = dict(tous=(8, 8, 5), pouce=(20, 10, 5)); MOU = dict(tous=(28, 32, 20), pouce=(15, 15, 10)); DOIGT = dict(tous=(80, 95, 55), index=(4, 3, 2), pouce=(32, 40, 40)); PINCE = dict(index=(55, 70, 35), majeur=(66, 82, 45), annul=(74, 88, 50), auric=(76, 88, 50), pouce=(28, 25, 25)); CARTE = dict(index=(18, 22, 10), majeur=(24, 24, 12), annul=(70, 85, 50), auric=(78, 88, 50), pouce=(34, 30, 10))
bras = lambda poignet, coude, d, paume, doigts, **k: dict(poignet=poignet, coude=coude, main=(d, paume), doigts=doigts, **k)
REPOS_G = bras((.31, -.06, .93), (1, .8, 0), (.05, -.25, -1), (-1, .1, 0), MOU); REPOS_D = bras((-.31, -.06, .93), (-1, .8, 0), (-.05, -.25, -1), (1, .1, 0), MOU)
SIFFLE_D = bras((-.16, -.24, 1.16), (-.75, .1, -1), (.30, -.42, .85), (.55, .85, .1), PINCE, tete=(-.052, -.235, 1.395), kt=1)
BAS_D = dict(SIFFLE_D, kt=0, coude=(-1, .5, -.6), main=((.45, -.6, .35), (.5, .5, -.6)))
POINTE_G = bras((.50, -.52, 1.46), (.3, .3, -1), (.62, -.80, .16), (0, -.35, -1), DOIGT)
ARME_G = bras((.16, -.32, 1.30), (1, .1, -.7), (-.5, -.5, .6), (-.3, .8, -.2), DOIGT)
HAUT_G = bras((.24, -.10, 1.90), (1, .1, -.3), (.05, -.10, 1), (.1, -1, 0), TENDU)


def mele(a, b, k):
    if isinstance(a, dict): return {q: mele(a.get(q, b.get(q)), b.get(q, a.get(q)), k) for q in {**a, **b}}
    if isinstance(a, tuple): return tuple(mele(x, y, k) for x, y in zip(a, b))
    if isinstance(a, (int, float)): return a + (b - a) * k
    return a if k < .5 else b


C3 = {'bassin': (0, 0, 0, 14), 'ventre': (2, 0, 6), 'torse': (-3, 4, 6), 'cou': (0, 0, 6), 'tete': (5, 0, 14), 'bras.G': REPOS_G, 'bras.D': BAS_D, 'sifflet': 'main'}
SOUFFLE = {**C3, 'bras.D': SIFFLE_D, 'sifflet': 'bouche', 'tete': (6, 0, 12)}
FORT = {**SOUFFLE, 'torse': (-8, 3, 6), 'tete': (0, 0, 13), 'bassin': (0, 0, .006, 14)}
CT = {'bassin': (0, 0, 0, -6), 'ventre': (2, 0, 0), 'torse': (-3, -3, 4), 'tete': (6, 0, -4), 'bras.G': bras((.36, -.06, 1.0), (1, .8, .1), (-.1, -.3, -1), (-1, .1, 0), POING), 'carton_haut': (0, 0, .4), 'carton': 'non'}
POCHE = {**CT, 'torse': (4, 0, 10), 'tete': (14, 0, 4), 'bras.D': bras((.03, -.215, 1.20), (-1, -.2, -.6), (.75, .25, .35), (.2, 1, 0), CARTE)}
SORT = {**CT, 'torse': (2, 0, 6), 'tete': (6, 0, -4), 'bras.D': bras((-.12, -.36, 1.26), (-1, -.1, -.6), (.15, -.5, .8), (.5, .6, .1), CARTE), 'carton': 'oui'}
BRANDI = {**CT, 'torse': (-7, -5, 3), 'tete': (7, 0, -7), 'bras.D': bras((-.19, -.13, 1.86), (-1, .2, -.2), (.06, -.06, 1), (.1, -1, 0), CARTE), 'carton': 'oui'}
BRANDI2 = mele(BRANDI, {**BRANDI, 'torse': (-10, -7, 3), 'bras.D': bras((-.21, -.16, 1.92), (-1, .2, -.2), (.12, -.10, 1), (.1, -1, 0), CARTE)}, 1)
JT = {'bassin': (0, 0, 0, 4), 'ventre': (0, 0, 0), 'torse': (-2, 0, 0), 'tete': (4, 0, -4), 'bras.G': REPOS_G}
J0 = {**JT, 'bras.D': bras((-.33, -.10, .96), (-1, .8, 0), (-.10, -.3, -1), (1, .1, 0), POING), 'drapeau': dict(axe=(-.12, -.25, -1.), chute=(.3, -.2, -1.), phase=0.)}
J1 = {**JT, 'torse': (-3, 3, 0), 'bras.D': bras((-.60, -.34, 1.40), (-.1, .6, -1), (-.88, -.45, .02), (0, -.3, -1), POING), 'drapeau': dict(axe=(-.52, -.60, .40), chute=(-.30, -.05, -1.), phase=.6)}
J2 = mele(J1, {**J1, 'torse': (-5, 6, 0), 'bras.D': bras((-.58, -.34, 1.52), (-.1, .6, -1), (-.88, -.45, .16), (0, -.3, -1), POING), 'drapeau': dict(axe=(-.46, -.52, .66), chute=(-.62, -.05, -.9), phase=.5)}, 1)
SCENES = {  # clés : (image, pose) ; cadre : x, z du centre et hauteur visible
    'faute': dict(n=12, cle=[(0, C3), (3, SOUFFLE), (4, FORT), (5, {**FORT, 'bras.G': ARME_G}), (7, {**FORT, 'torse': (-8, 5, 10), 'bras.G': mele(POINTE_G, {**POINTE_G, 'poignet': (.50, -.52, 1.56)}, 1)}), (9, {**SOUFFLE, 'bras.G': POINTE_G}), (11, {**FORT, 'bras.G': POINTE_G})], cadre=(.27, 1.37, 1.24)),
    'fin': dict(n=12, cle=[(0, C3), (3, SOUFFLE), (4, FORT), (5, {**SOUFFLE, 'bras.G': ARME_G}), (8, {**FORT, 'bras.G': HAUT_G}), (9, {**SOUFFLE, 'bras.G': HAUT_G}), (11, {**FORT, 'bras.G': HAUT_G})], cadre=(.06, 1.50, 1.42)),
    'jaune': dict(n=12, cle=[(0, POCHE), (2, POCHE), (4, SORT), (6, BRANDI2), (8, BRANDI), (10, mele(BRANDI, BRANDI2, .4)), (11, BRANDI)], cadre=(-.02, 1.52, 1.50)),
    'horsjeu': dict(n=12, cle=[(0, J0), (1, J0), (4, J2), (6, J1), (11, J1)], cadre=(-.44, 1.40, 1.48), vague=True),
}
SCENES['rouge'] = SCENES['jaune']


if __name__ == '__main__':
    A = sys.argv[sys.argv.index('--') + 1:]; W = int(A[3]) if len(A) > 3 else 640; s = scene(W, W * 9 // 8); noms = A[1].split(','); ar = Arbitre('noir' if noms[0] == 'horsjeu' else 'jaune'); soleil((50, 0, -24))
    for nom in noms:
        S_ = SCENES[nom]; x, z, h = S_['cadre']; f = 95; dist = h * f / 36 * 1.0; camera((x + .02, -dist, z - .28), (x, 0, z), f); s.render.resolution_y = W * 9 // 8
        bpy.context.scene.camera.data.sensor_fit = 'VERTICAL'; bpy.context.scene.camera.data.sensor_height = 36
        for i in (range(S_['n']) if len(A) < 3 or A[2] == 'toutes' else [int(q) for q in A[2].split('-')]):
            c = S_['cle']; k = max(j for j in range(len(c)) if c[j][0] <= i); a, b = c[k], c[min(k + 1, len(c) - 1)]; t = 0 if a is b else (i - a[0]) / (b[0] - a[0]); p = mele(a[1], b[1], t * t * (3 - 2 * t))
            if p.get('carton') == 'oui': p['carton'] = nom
            if S_.get('vague'): p['drapeau'] = dict(p['drapeau'], phase=i * .17)
            ar.pose(p); ar.drapeau(p); s.render.filepath = os.path.join(A[0], '%s-%02d.png' % (nom, i)); bpy.ops.render.render(write_still=True)
