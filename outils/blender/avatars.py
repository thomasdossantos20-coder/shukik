"""Avatars de SHUKIK : bustes manga rendus par perso.py.  blender -b --python avatars.py -- <sortie> [ids] [taille]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perso import *

CFG = {  # mêmes noms que js/avatar.js
    'm-pics': dict(peau='doree', teinte='noir', yeux='brun', num=10, coupe='pics'),
    'm-epis': dict(peau='peche', teinte='blond', yeux='bleu', num=8, coupe='epis'),
    'm-degrade': dict(peau='ebene', teinte='noir', yeux='noir', num=9, coupe='degrade', acc=['bouc'], morpho=dict(nez=.0, levre=.0005, menton=.14)),
    'm-rideau': dict(peau='claire', teinte='nuit', yeux='gris', num=7, coupe='rideau', froncer=.4),
    'm-dreads': dict(peau='brune', teinte='brun', yeux='noisette', num=11, coupe='dreads', acc=['bandeau'], morpho=dict(nez=.10, levre=.001)),
    'm-boucles': dict(peau='caramel', teinte='brun', yeux='vert', num=17, coupe='boucles', froncer=.6),
    'm-chignon': dict(peau='peche', teinte='chatain', yeux='noisette', num=4, coupe='chignon', acc=['barbe'], morpho=dict(menton=.10)),
    'm-rase': dict(peau='caramel', teinte='noir', yeux='brun', num=6, coupe='rase', acc=['lunettes'], morpho=dict(menton=.12, nez=.15)),
    'f-queue': dict(peau='peche', teinte='brun', yeux='noisette', num=10, coupe='queue'),
    'f-afro': dict(peau='ebene', teinte='noir', yeux='noir', num=9, coupe='afro', acc=['bandeau', 'creoles'], morpho=dict(nez=.05, levre=.0)),
    'f-courte': dict(peau='claire', teinte='roux', yeux='vert', num=7, coupe='courte', acc=['rousseur']),
    'f-carre': dict(peau='doree', teinte='noir', yeux='gris', num=8, coupe='carre'),
    'f-tresses': dict(peau='brune', teinte='brun', yeux='brun', num=11, coupe='tresses', acc=['creoles'], froncer=.3, morpho=dict(nez=.10, levre=.0005)),
    'f-longue': dict(peau='claire', teinte='blond', yeux='bleu', num=14, coupe='longue', froncer=.5),
    'f-macarons': dict(peau='caramel', teinte='rouge', yeux='brun', num=6, coupe='macarons'),
    'f-boucles': dict(peau='caramel', teinte='chatain', yeux='noisette', num=4, coupe='boucles', acc=['lunettes'], froncer=.3),
}
for k_ in CFG: CFG[k_]['genre'] = k_[0]; CFG[k_].setdefault('froncer', 1.0 if k_[0] == 'm' else .45)


def coiffer(cfg, C, K, co, faces, R, mats):
    M = Meches(); H = mats['cheveux']; deg = math.radians; c = cfg['coupe']; ze = C.ze; fem = cfg['genre'] == 'f'; acc = cfg.get('acc', [])
    calotte_cheveux(K, mats['racines'], co, faces, .0022 if c in ('rase', 'degrade', 'epis') else .004)
    def semer(n, o, L, w, amin=0, amax=180, emin=-90, emax=90):
        k = 0
        while k < n:
            a = math.radians(R.uniform(amin, amax)) * R.choice((-1, 1)); e = math.asin(R.uniform(-.7, 1))
            if e < ligne(a) or e < deg(emin) or e > deg(emax): continue
            l = L * R.uniform(.8, 1.2)
            if 'zfin' in o: l = max(.03, (K.racine(a, e)[0].z - ze - o['zfin']) * 1.12 + .02) * R.uniform(.94, 1.03)
            pousser(K, M, R, a, e, l, w, o); k += 1
    def frange(n, a0, a1, L, w, o, haut=14):
        for i in range(n): a = deg(a0 + (a1 - a0) * i / (n - 1) + R.uniform(-2.5, 2.5)); pousser(K, M, R, a, ligne(a) + deg(R.uniform(1, haut)), L * R.uniform(.82, 1.18), w, o)
    F_ = dict(leve=.60, poids=.30, retour=.12, volume=.012, desordre=.18)
    if c == 'pics':
        semer(430, dict(leve=.50, poids=.15, retour=.55, volume=.015, desordre=.22), .088, .0070)
        semer(150, dict(leve=.35, poids=.26, retour=.30, volume=.010, desordre=.28), .078, .0062, 45, 180, -90, 25)
        frange(30, -56, 56, .080, .0062, F_)
    elif c == 'arbitre':  # boucles souples retroussées, front dégagé (carte Faute)
        semer(520, dict(leve=.55, poids=.12, retour=.80, volume=.013, desordre=.17, boucle=.0045, tours=.6, pas=14), .080, .0076)
        semer(150, dict(leve=.35, poids=.24, retour=.55, volume=.010, desordre=.28, boucle=.004, tours=.8, pas=12), .070, .0056, 45, 180, -90, 25)
        frange(26, -58, 40, .062, .0056, dict(F_, epi=(deg(70), deg(60)), retour=.45, boucle=.004, tours=.8, leve=.8))
    elif c == 'epis':  # dessus blond en bataille, côtés ras
        semer(430, dict(leve=.55, poids=.16, retour=.55, volume=.017, desordre=.22), .092, .0070, 0, 180, 24)
        frange(30, -58, 58, .086, .0064, F_)
    elif c == 'courte':
        semer(400, dict(leve=.45, poids=.20, retour=.45, volume=.013, desordre=.18), .092, .0070)
        semer(170, dict(leve=.25, poids=.34, retour=.35, volume=.009, desordre=.2), .085, .0060, 55, 180, -90, 25)
        frange(34, -64, 60, .098, .0062, dict(F_, epi=(deg(-60), deg(60))))
    elif c == 'degrade':
        semer(330, dict(leve=1.1, poids=.02, retour=.1, volume=.010, desordre=.25, boucle=.0045, tours=1.6, plat=1, prof=lambda t: 1 - .55 * t), .036, .0046, 0, 180, 30)
    elif c == 'rideau':
        semer(420, dict(leve=.40, poids=.34, retour=.28, volume=.013, desordre=.10, raie=.004, zfin=-.085), .15, .0072)
        for s in (-1, 1): [pousser(K, M, R, deg(s * R.uniform(4, 40)), deg(R.uniform(38, 56)), R.uniform(.12, .15), .0070, dict(leve=.85, poids=.30, retour=.20, volume=.018, desordre=.08, raie=.004)) for _ in range(16)]
    elif c == 'dreads':
        semer(190, dict(leve=.55, poids=.36, retour=.08, volume=.014, desordre=.12, raie=0, plat=1, zfin=-.10, prof=lambda t: (1 + .12 * math.sin(t * 70)) * (1 if t < .93 else .75), pas=26), .15, .0066)
        for i in range(7): pousser(K, M, R, deg(-44 + i * 13), deg(R.uniform(42, 52)), R.uniform(.050, .066), .0060, dict(leve=1.0, poids=.24, retour=.1, volume=.020, desordre=.14, plat=1, pas=16, prof=lambda t: (1 + .12 * math.sin(t * 45)) * (1 if t < .92 else .75)))
    elif c == 'boucles':
        if fem: semer(380, dict(leve=.85, poids=.24, retour=.12, volume=.020, desordre=.20, raie=-.012, boucle=.0105, tours=3.6, pas=30, plat=.8, zfin=-.14, prof=lambda t: .9 - .5 * t), .17, .0058); frange(9, -50, 10, .055, .0050, dict(F_, boucle=.008, tours=1.6, pas=18, leve=.9))
        else: semer(520, dict(leve=.80, poids=.10, retour=.10, volume=.014, desordre=.45, boucle=.0092, tours=1.9, pas=18, plat=.8, prof=lambda t: 1 - .65 * t), .064, .0056); frange(18, -55, 55, .058, .0052, dict(F_, boucle=.0085, tours=1.7, pas=16, leve=1))
    elif c == 'afro':
        semer(1050, dict(leve=2.2, poids=.0, retour=.0, volume=.03, desordre=.35, boucle=.0080, tours=3.0, pas=20, plat=.9, prof=lambda t: 1 - .35 * t), .088, .0054)
    elif c == 'chignon':
        n = (0, .062, ze + .098)
        for _ in range(420): a = R.uniform(-math.pi, math.pi); tirer(K, M, R, a, max(ligne(a) + deg(1), math.asin(R.uniform(-.6, .98))), n, .0050)
        boule(M, R, (0, .080, ze + .118), .030, 60, .0062)
        for s in (-1, 1): [pousser(K, M, R, deg(s * R.uniform(48, 66)), deg(R.uniform(28, 34)), .07, .0030, dict(leve=.5, poids=.4, retour=.2, volume=.008)) for _ in range(4)]
    elif c == 'queue':
        n = (0, .078, ze + .080)
        for _ in range(420): a = R.uniform(-math.pi, math.pi); tirer(K, M, R, a, max(ligne(a) + deg(1), math.asin(R.uniform(-.6, .98))), n, .0052)
        gerbe(K, M, R, (0, .092, ze + .088), (0, .8, .62), 120, .26, .0072, dict(poids=.24, desordre=.17, retour=.5, large=.007))
        a_, b_ = sphere((0, .084, ze + .083), .017, 16, 10); encrer(objet('elastique', a_, b_, mats['rouge']), .0014)
        frange(24, -52, 30, .088, .0060, dict(F_, epi=(deg(75), deg(55)), leve=.7)); [pousser(K, M, R, deg(s * R.uniform(50, 66)), deg(R.uniform(26, 36)), R.uniform(.11, .15), .0050, dict(leve=.5, poids=.34, retour=.25, volume=.011, desordre=.1)) for s in (-1, 1) for _ in range(8)]
    elif c == 'macarons':
        for s in (-1, 1):
            n = (s * .058, .012, ze + .112)
            for _ in range(230): a = s * R.uniform(0, math.pi); tirer(K, M, R, a, max(ligne(a) + deg(1), math.asin(R.uniform(-.6, .98))), n, .0050)
            boule(M, R, (s * .066, .014, ze + .134), .034, 70, .0064)
            [pousser(K, M, R, deg(s * R.uniform(50, 66)), deg(R.uniform(24, 34)), R.uniform(.12, .16), .0052, dict(leve=.5, poids=.36, retour=.3, volume=.010, desordre=.1)) for _ in range(9)]
        frange(30, -50, 50, .078, .0058, dict(F_, desordre=.10, leve=.7))
    elif c == 'carre':
        semer(520, dict(leve=.30, poids=.42, retour=-.12, volume=.013, desordre=.07, raie=0, zfin=-.100), .15, .0066)
        frange(44, -56, 56, .080, .0056, dict(F_, desordre=.06, poids=.36, leve=.75, retour=-.05), 20)
    elif c == 'longue':
        semer(760, dict(leve=.38, poids=.38, retour=.12, volume=.015, desordre=.09, raie=-.022, zfin=-.22, boucle=.006, tours=1.4, pas=18), .25, .0060)
        for s, n in ((1, 26), (-1, 14)): [pousser(K, M, R, deg(-14 + s * R.uniform(2, 48)), deg(R.uniform(38, 58)), R.uniform(.17, .24), .0056, dict(leve=.9, poids=.28, retour=.15, volume=.019, desordre=.07, raie=-.022, pas=16)) for _ in range(n)]
    elif c == 'tresses':
        semer(210, dict(leve=.30, poids=.42, retour=0, volume=.010, desordre=.06, raie=0, plat=1, pas=22, zfin=-.24, prof=lambda t: 1 + .28 * abs(math.sin(t * 33))), .25, .0056)
        for s in (-1, 1): [pousser(K, M, R, deg(s * R.uniform(6, 46)), deg(R.uniform(38, 56)), R.uniform(.24, .28), .0056, dict(leve=.8, poids=.32, retour=0, volume=.015, desordre=.05, raie=0, plat=1, pas=22, prof=lambda t: 1 + .28 * abs(math.sin(t * 33)))) for _ in range(9)]
    if M.V: M.fin('cheveux', H, .0008 if c in ('afro', 'boucles', 'degrade') else .0010)
    # barbe et bouc : poils courts semés sur la mâchoire
    if 'barbe' in acc or 'bouc' in acc:
        B = Meches(); k = 0; plein = 'barbe' in acc
        while k < (900 if plein else 260):
            x = R.uniform(-.062, .062); z = R.uniform(-.135, -.045)
            if plein:
                if z > -.066 + abs(x) * .62 and abs(x) > .020 or (abs(x) < .020 and not (-.062 < z < -.054 or z < -.083)) : continue
            elif not (abs(x) < .017 and z < -.088 or abs(x) < .021 and -.062 < z < -.055): continue
            h, nn = K.b.ray_cast(Vector((x, -1, z + ze)), Vector((0, 1, 0)))[:2]
            if h is None or h.y > -.03: continue
            if nn.y > 0: nn = -nn
            d = (nn * .45 + Vector((x * 4, 0, -1))).normalized(); l = R.uniform(.010, .017) if plein else R.uniform(.007, .011); B.meche([h - nn * .001 + d * l * i / 3 for i in range(4)], .0021, R.random() * .5, .6, 4); k += 1
        B.fin('barbe', H, .0005)
    if 'bandeau' in acc:
        V_, F_2 = [], []; n = 72
        for i in range(n):
            a = i / n * math.tau
            for j, e in enumerate((26, 32, 38)): p, d = K.racine(a, deg(e + 5 * math.cos(a) - 6 * (1 - math.cos(a)))); V_.append(K.dehors(p, .0) + d * (.015 if c != 'afro' else .013))
        for i in range(n):
            for j in range(2): F_2.append((i * 3 + j, ((i + 1) % n) * 3 + j, ((i + 1) % n) * 3 + j + 1, i * 3 + j + 1))
        encrer(objet('bandeau', V_, F_2, mats['rouge']), .0018)
    if 'rousseur' in acc:
        D = Dessin(C)
        for x, z in ((-.045, -.030), (-.038, -.034), (-.032, -.028), (-.025, -.033), (-.041, -.024), (.024, -.032), (.031, -.027), (.037, -.034), (.044, -.029), (.040, -.023), (-.018, -.027), (.017, -.026)): D.ruban('tache', [(x - .0011, z), (x + .0011, z)], [.0012, .0018, .0012], mats['ombre'], .0009, 5)
    if 'creoles' in acc:
        for s in (-1, 1): q = Vector((s * .088, -.012, ze - .058)); T = Meches(); T.meche([q + Vector((0, math.sin(i / 16 * math.tau) * .012, math.cos(i / 16 * math.tau) * .012)) for i in range(17)], .0019, .5, 1, 6, lambda t: 1); encrer(objet('creole', T.V, T.F, mats['or']), .0008)
    if 'lunettes' in acc:
        T = Meches(); y = C.oeil['L'][0][1] - .030
        for s in (-1, 1):
            pts = [Vector((s * OEIL_X + .0275 * math.copysign(abs(math.cos(i / 24 * math.tau)) ** .75, math.cos(i / 24 * math.tau)), y + .010 * ((s * OEIL_X + .0275 * math.cos(i / 24 * math.tau)) / .06) ** 2, ze - .001 + .0195 * math.copysign(abs(math.sin(i / 24 * math.tau)) ** .8, math.sin(i / 24 * math.tau)))) for i in range(25)]
            T.meche(pts, .0021, .5, 1, 6, lambda t: 1); T.meche([Vector((s * .060, y + .010, ze + .004)), Vector((s * .076, y + .035, ze + .004)), Vector((s * .086, -.02, ze + .002))], .0022, .5, 1, 6, lambda t: 1)
        T.meche([Vector((-.0065, y, ze + .003)), Vector((0, y - .002, ze + .0055)), Vector((.0065, y, ze + .003))], .0020, .5, 1, 6, lambda t: 1); objet('lunettes', T.V, T.F, mats['trait'])


def maillot(C, equipe, num, mats, R):
    co, faces = C.co, C.faces; zc = C.ze - .19
    # encolure en V et bas de manche
    x, y, z = co.T
    dev = lisse(-.02, -.07, y); V_ = (zc - .050) + abs(x) * 1.75; der = zc + .052 - abs(x) * .10
    enc = np.where(True, dev * V_ + (1 - dev) * der, 0) - z
    bras = .335 - abs(x) + (z - 1.2) * -.30
    ok = (enc > -.004) & (bras > 0) & (z > .95)
    F = [f for f in faces if all(ok[i] for i in f)]; ids = np.array(sorted({i for f in F for i in f})); m = -np.ones(len(co), int); m[ids] = np.arange(len(ids)); F = [tuple(int(m[i]) for i in f) for f in F]
    N = normales(co, faces)[ids]; p = co[ids].copy(); adj = adjacence(len(p), F)
    p += N * .010; p = lissage(p, adj, .6, 60); p += N * .006
    # plis : crêtes qui rayonnent depuis les aisselles
    from mathutils import noise
    pl = np.zeros(len(p))
    for s in (-1, 1):
        c = np.array([s * .175, 0, zc - .115]); d = p - c; r = np.linalg.norm(d[:, [0, 2]], axis=1); an = np.arctan2(d[:, 2], d[:, 0] * s)
        cr = np.array([noise.noise(Vector((a * 3.4 + 7 * s, q * 7, 3.1))) for a, q in zip(an, r)]); pl += (1 - np.minimum(1, abs(cr) * 5)) * np.exp(-((r - .08) / .10) ** 2)
    p -= normales(p, F) * (pl * .0075)[:, None]; p = lissage(p, adj, .4, 2)
    o = objet('maillot', p, F, mats['tissu']); a = o.data.attributes.new('bord', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.minimum(enc[ids], bras[ids] * .8)); a = o.data.attributes.new('plis', 'FLOAT', 'POINT'); a.data.foreach_set('value', pl); encrer(o, .0024)
    # numéro posé sur le torse
    b = BVHTree.FromPolygons([tuple(v) for v in p], F); t = bpy.data.curves.new('num', 'FONT'); t.body = str(num); t.align_x = 'CENTER'; t.size = .088; t.resolution_u = 6
    f = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'
    if os.path.exists(f): t.font = bpy.data.fonts.load(f)
    q = bpy.data.objects.new('num', t); bpy.context.scene.collection.objects.link(q); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(q)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for _ in range(4): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .008], cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for v in bm.verts:
        X, Z = v.co.x, v.co.y + zc - .150; h = b.ray_cast(Vector((X, -1, Z)), Vector((0, 1, 0)))[0]; v.co = (X, (h.y if h else -.12) - .0022, Z)
    bm.verts.index_update(); objet('numero', [v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], mats['numero'], False); bm.free()


def tissu(nom, base, ombre, encre, bordure, larg=.013):
    """tissu à liseré : la bordure suit l'encolure et le bas des manches"""
    m, t = _arbre(nom); l = _lumiere(t)
    l = _math(t, 'ADD', l, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, (150, 150, 26)), .5), .20))
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'bord'; k = _math(t, 'LESS_THAN', a.outputs['Fac'], larg)
    pl = t.nodes.new('ShaderNodeAttribute'); pl.attribute_name = 'plis'
    B = _melange(t, k, base, bordure[0]); O = _melange(t, k, ombre, bordure[1])
    c = _melange(t, _math(t, 'GREATER_THAN', l, .52), O, B); c = _melange(t, _math(t, 'GREATER_THAN', l, .05), _melange(t, .55, encre, O), c)
    tr = _math(t, 'GREATER_THAN', _math(t, 'ADD', pl.outputs['Fac'], _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', _bruit(t, (60, 60, 60)), .5), .8)), 1.02)
    _sortie(t, _melange(t, tr, c, encre)); return m
from perso import _arbre, _lumiere, _math, _bruit, _melange, _sortie  # noqa


def matieres(cfg, equipe):
    P_ = [lin(x) for x in PEAUX[cfg['peau']]]; H = [lin(x) for x in TEINTES[cfg['teinte']]]; I = [lin(x) for x in IRIS[cfg.get('yeux', 'brun')]]
    m = dict(paupiere=plat('paupiere', P_[0]), peau=cel('peau', P_[0], P_[1], P_[2], creux='cou', s1=.36, s2=.015, bruit=.16, ech=(170, 60, 90), lisere=P_[3], vers=(-1, .3, .3), seuil=.30),
             ombre=plat('ombre', P_[1]), trait=plat('trait', ENCRE), blanc=cel('blanc', lin('#ffffff'), lin('#b9c3d6'), s1=.10, bruit=0), eclat=plat('eclat', (1, 1, 1)), rouge=cel('rouge', lin('#f01020'), lin('#8e0510'), s1=.4, bruit=.1), **{'or': cel('or', lin('#ffcf4a'), lin('#b87a12'), s1=.4, bruit=0)},
             iris=plat('iris', I[0]), iris2=plat('iris2', I[1]), bouche=plat('bouche', lin('#5c0a10')), levres=plat('levres', tuple(a * .55 + b * .45 for a, b in zip(P_[1], lin('#c23a34')))),
             sourcil=plat('sourcil', H[3] if cfg['teinte'] not in ('blond', 'platine') else lin('#6b3f14')), cheveux=cheveux_mat('cheveux', *H), racines=plat('racines', tuple(a * .55 + b * .45 for a, b in zip(P_[1], H[3])) if cfg['coupe'] in ('rase', 'degrade') else lin('#6b4322') if cfg['coupe'] == 'epis' else H[1] if cfg['teinte'] in ('blond', 'platine') else H[3]))
    if equipe: m['tissu'] = tissu('tissu', lin('#1450dc'), lin('#0a2b92'), lin('#030b30'), (lin('#ffffff'), lin('#a9b8d8'))); m['numero'] = plat('numero', lin('#ffffff'))
    else: m['tissu'] = tissu('tissu', lin('#fbfaf7'), lin('#b9b4bd'), lin('#1a1820'), (lin('#15161b'), lin('#07070a'))); m['numero'] = plat('numero', lin('#111217'))
    return m


def rendre(id_, equipe, h, sortie, taille):
    cfg = dict(CFG[id_], humeur=h); s = scene(taille, taille); R = random.Random(sum(map(ord, id_)) * 7)
    C = visage(Corps(cfg['genre'], 2), cfg.get('morpho')); humeur(C, h); mats = matieres(cfg, equipe)
    ok = C.co[:, 2] > 1.0; F = [f for f in C.faces if all(ok[i] for i in f)]
    ids = np.where(ok)[0]; k = -np.ones(len(C.co), int); k[ids] = np.arange(len(ids)); C.co = C.co[ids]; C.faces = F = [tuple(int(k[i]) for i in f) for f in F]
    x, y, z = C.co.T; cache = (z < C.ze - .20 - .052 - .03 + abs(x) * 1.2) | ((abs(x) > .135) & (z < C.ze - .19)); cache &= .30 - abs(x) + (z - 1.2) * -.30 > 0  # sous le maillot
    o = objet('peau', C.co, [f for f in F if not all(cache[i] for i in f)], mats['peau']); a = o.data.attributes.new('cou', 'FLOAT', 'POINT'); a.data.foreach_set('value', ((C.co[:, 2] < C.ze - .112) | ((C.co[:, 1] > -.03) & (C.co[:, 2] < C.ze - .06))).astype(float)); encrer(o, .0016)
    regard(C, Dessin(C), cfg, mats); K = Crane(C.co, F, C.ze); coiffer(cfg, C, K, C.co, F, R, mats); grandir_tete(C, cfg.get('tete', 1.14)); maillot(C, equipe, cfg['num'], mats, R)
    ang = math.radians(cfg.get('tourne', 24)); ze = C.ze
    piv = bpy.data.objects.new('pivot', None); s.collection.objects.link(piv)
    for q in list(s.collection.objects):
        if q is not piv: q.parent = piv
    piv.rotation_euler.z = ang
    soleil((50, 0, -20)); camera((0, -2.2, ze - .02), (0.004, 0, ze - .058), 114 if cfg['coupe'] == 'afro' else 132)
    s.render.filepath = os.path.join(sortie, '%s-%d-%s.png' % (id_, equipe, h)); bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    ARG = sys.argv[sys.argv.index('--') + 1:]
    SORTIE = ARG[0]; IDS = ARG[1].split(',') if len(ARG) > 1 and ARG[1] != 'tous' else None; TAILLE = int(ARG[2]) if len(ARG) > 2 else 512
    HUMEURS = ARG[3].split(',') if len(ARG) > 3 else ['normal', 'joie', 'triste']; EQUIPES = [int(x) for x in ARG[4].split(',')] if len(ARG) > 4 else [0, 1]
    for i in (IDS or CFG):
        for e in EQUIPES:
            for h in HUMEURS: rendre(i, e, h, SORTIE, TAILLE)
