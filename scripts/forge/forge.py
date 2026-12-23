"""The sculptor's bench: clay (blended solid shapes) → mesh, painted texture and skin weights.

Everything the game's figures are made of comes from here; nothing is taken from
other games. A figure is written as shapes in metres round a rest pose, meshed on
a fine grid, thinned out, and painted the way miniatures are: local colour, cool
shadow in the folds, warm light from above, bright worn edges, brush strokes.
"""
import ctypes, gzip, json, math, os, re, struct, subprocess, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
SO = '/tmp/forge.so'
src = os.path.join(HERE, 'forge.c')
if not os.path.exists(SO) or os.path.getmtime(SO) < os.path.getmtime(src):
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-fopenmp', src, '-o', SO, '-lm'])
L = ctypes.CDLL(SO)
F = np.float32
PRIM = np.dtype([('m', F, 12), ('scale', F), ('p', F, 8), ('lo', F, 3), ('hi', F, 3), ('col', F, 3), ('col2', F, 3), ('y0', F), ('y1', F), ('k', F), ('d1', F), ('d2', F), ('d3', F), ('metal', F), ('glow', F),
                 ('type', np.int32), ('op', np.int32), ('group', np.int32), ('relief', np.int32), ('aux', np.int32), ('naux', np.int32), ('paintgroup', np.int32), ('pad', np.int32)])
assert L.prim_size() == PRIM.itemsize
ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
CONE, ELL, BOX, TORUS, CYL, LATHE, PLATE, LOFT, VOL = range(9)

def rgb(h):
    if isinstance(h, str): h = int(h[1:], 16)
    if isinstance(h, (int, np.integer)): return np.array([h >> 16 & 255, h >> 8 & 255, h & 255], F) / 255
    return np.asarray(h, F)
def tone(h, k): return np.clip(rgb(h) * k, 0, 1)
def mixc(a, b, t): return rgb(a) * (1 - t) + rgb(b) * t
v3 = lambda *a: np.array(a, np.float64)
def rot(ax=0, ay=0, az=0):
    """Turns about z, then x, then y (like three.js' YXZ)."""
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z
def frame(d, ref=None):
    """A turn that takes +y to d, keeping +z as near `ref` as it can."""
    d = np.asarray(d, float); d = d / (np.linalg.norm(d) + 1e-12); ref = np.asarray(ref if ref is not None else ((0, 0, 1) if abs(d[2]) < .9 else (0, 1, 0)), float)
    z = ref - d * ref.dot(d); z /= np.linalg.norm(z) + 1e-12; x = np.cross(d, z); return np.stack([x, d, z], 1)
def T(pos=(0, 0, 0), R=None, s=1.0):
    m = np.eye(4); m[:3, :3] = (np.eye(3) if R is None else R) @ np.diag(np.ones(3) * s); m[:3, 3] = pos; return m

# ------------------------------------------------------------------ the rig
REST = json.load(open(os.path.join(HERE, 'rest.json')))
BUILD = dict(legs=1, arms=1, spine=1, neck=1, shoulders=1, hips=1, hands=1)
def _qm(q):
    x, y, z, w = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
def _factor(n, b):
    if n == 'pelvis': return (1, b['legs'], b['legs'])
    if n.startswith('spine') or n == 'neck_01' or n.startswith('clavicle'): return (b['spine'],) * 3
    if n == 'Head': return (b['neck'],) * 3
    if n.startswith(('upperarm', 'pauld', 'lame')): return (b['shoulders'],) * 3
    if n.startswith(('lowerarm', 'hand', 'ftwist')): return (b['arms'],) * 3
    if n.startswith('thigh'): return (b['hips'], 1, 1)
    if n.startswith('calf') or n.startswith('foot'): return (b['legs'],) * 3
    if n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb'): return (b['hands'],) * 3
    if n == 'cape_1': return (1, b['spine'], b['spine'])
    if n.startswith(('cape', 'tab')): return (1, 1 if n.endswith('_1') else b['legs'], 1)
    return (1, 1, 1)
class Pose:
    def __init__(s, **b):
        s.build = {**BUILD, **b}; s.order = [r['n'] for r in REST]; W = {}
        for r in REST:
            m = np.eye(4); m[:3, :3] = _qm(r['q']); m[:3, 3] = np.array(r['t']) * _factor(r['n'], s.build); W[r['n']] = W[r['p']] @ m if r['p'] else m
        s.world = W
    def __call__(s, n): return s.world[n][:3, 3].copy()

# ------------------------------------------------------------------ clay
class Clay:
    def __init__(s, pose=None, mirror=True):
        s.pose = pose; s.mirror = mirror; s.P = []; s.aux = []; s.naux = 0; s.w = []; s.groups = {}; s.cur = 0; s.base = np.eye(4); s.defw = None; s.kd = .02
    def j(s, n): return s.pose(n)
    def group(s, name, k=.02):
        s.cur = s.groups.setdefault(name, len(s.groups)); s.kd = k; assert len(s.groups) <= 64
    def _aux(s, a):
        a = np.asarray(a, F).ravel(); o = s.naux; s.aux.append(a); s.naux += len(a); return o
    def _add(s, typ, at, p, ext, c=0x888888, k=None, w=None, metal=0, glow=0, relief=None, op=0, y=(0, 0), aux=None, naux=0, mir=None, on=None, carvepaint=False):
        at = s.base @ at; R = at[:3, :3]; sc = np.linalg.norm(R, axis=0); inv = np.linalg.inv(at)
        lo, hi = np.asarray(ext[0], float), np.asarray(ext[1], float)
        cs = np.array([[lo[0] if i & 1 else hi[0], lo[1] if i & 2 else hi[1], lo[2] if i & 4 else hi[2], 1] for i in range(8)]) @ at.T
        rl = relief or (0, 0, 1, 1); pad = rl[1] * 1.2
        if isinstance(c, (tuple, list)): c0, c1 = rgb(c[0]), rgb(c[1])
        else: c0 = c1 = rgb(c)
        q = np.zeros((), PRIM); q['m'] = inv[:3].ravel(); q['scale'] = sc.min(); q['p'][:len(p)] = p; q['lo'] = cs[:, :3].min(0) - pad; q['hi'] = cs[:, :3].max(0) + pad
        q['col'] = c0; q['col2'] = c1; q['y0'], q['y1'] = y; q['k'] = s.kd if k is None else k; q['relief'], q['d1'], q['d2'], q['d3'] = rl[0], rl[1], rl[2], (rl[3] if len(rl) > 3 else 1)
        q['metal'] = metal; q['glow'] = glow; q['type'] = typ; q['op'] = op; q['group'] = s.cur; q['aux'] = aux or 0; q['naux'] = naux; q['paintgroup'] = -1 if op == 2 and on is None else s.groups.get(on, s.cur) if on is not None else s.cur; q['pad'] = int(carvepaint)
        w = w if w is not None else s.defw; s.P.append(q); s.w.append((w, False))
        cx = abs((q['lo'][0] + q['hi'][0]) / 2)
        if s.mirror and (mir if mir is not None else cx > 1e-4):
            r = q.copy(); m = q['m'].reshape(3, 4).copy(); m[:, 0] *= -1; r['m'] = m.ravel(); r['lo'][0], r['hi'][0] = -q['hi'][0], -q['lo'][0]; s.P.append(r); s.w.append((w, True))
        # (Nothing is handed back, so shapes can be strung together with `or`.)
    # -- shapes. a, b: ends; c: colour or (bottom, top) colours
    def cone(s, a, b, r1, r2=None, c=0x888888, flat=1, ref=None, **o):
        a, b = np.asarray(a, float), np.asarray(b, float); r2 = r1 if r2 is None else r2; h = np.linalg.norm(b - a) + 1e-6; r = max(r1, r2)
        R = frame(b - a, ref); m = T(a, R); m[:3, 2] *= flat
        return s._add(CONE, m, [h, r1, r2], ((-r, -r1, -r), (r, h + r2, r)), c, y=(0, h), **o)
    def tube(s, pts, rs, c=0x888888, k=None, n=3, cols=None, w=None, **o):
        """A smooth string of cones through points."""
        pts = [np.asarray(p, float) for p in pts]; N = len(pts); P, R, C, W = [], [], [], []
        for i in range(N - 1):
            p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(N - 1, i + 2)]
            for q in range(n):
                t = q / n; P.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)); e = t * t * (3 - 2 * t); R.append(rs[i] + (rs[i + 1] - rs[i]) * e); C.append((i + t) / (N - 1))
        P.append(pts[-1]); R.append(rs[-1]); C.append(1)
        ca, cb = (c if isinstance(c, (tuple, list)) else (c, c)); ww = w if isinstance(w, list) else None
        for i in range(len(P) - 1):
            wi = w
            if ww: # one entry per point given
                f = C[i] * (N - 1); q = min(int(f), N - 2); wi = blendw(ww[q], ww[q + 1], f - q)
            s.cone(P[i], P[i + 1], R[i], R[i + 1], (mixc(ca, cb, C[i]), mixc(ca, cb, C[i + 1])), k=k if k is not None else min(R[i], R[i + 1]) * .4, w=wi, **o)
    def ell(s, at, r, c=0x888888, R=None, **o):
        r = np.ones(3) * r; return s._add(ELL, T(at, R), r, (-r, r), c, y=(-r[1], r[1]), **o)
    def box(s, at, half, c=0x888888, R=None, r=.01, taper=0, **o):
        h = np.asarray(half, float); e = h * (1 + abs(taper)); return s._add(BOX, T(at, R), [*h, min(r, h.min() * .98), taper], (-e, e), c, y=(-h[1], h[1]), **o)
    def torus(s, at, R0, r, c=0x888888, R=None, arc=0, flat=1, **o):
        q = R0 + r; return s._add(TORUS, T(at, R), [R0, r, arc, flat], ((-q, -r / math.sqrt(flat), -q), (q, r / math.sqrt(flat), q)), c, y=(-r, r), **o)
    def cyl(s, a, b, r1, r2=None, c=0x888888, rnd=.005, ref=None, sx=1, sz=1, **o):
        a, b = np.asarray(a, float), np.asarray(b, float); r2 = r1 if r2 is None else r2; h = np.linalg.norm(b - a); r = max(r1, r2); m = T(a, frame(b - a, ref)); m[:3, 0] *= sx; m[:3, 2] *= sz
        return s._add(CYL, m, [h, r1, r2, min(rnd, h * .49, min(r1, r2) * .98 + 1e-5)], ((-r, 0, -r), (r, h, r)), c, y=(0, h), **o)
    def lathe(s, prof, at=None, c=0x888888, shell=0, rnd=.003, sides=0, facet=0, **o):
        p = np.asarray(prof, F); r = float(p[:, 0].max()) * (1 + facet) + shell; a = s._aux(p)
        return s._add(LATHE, T() if at is None else at, [shell, 0 if shell else rnd, sides, facet], ((-r, p[:, 1].min() - shell - rnd, -r), (r, p[:, 1].max() + shell + rnd, r)), c, y=(float(p[:, 1].min()), float(p[:, 1].max())), aux=a, naux=len(p), **o)
    def plate(s, pts, th, at=None, c=0x888888, edge=0, bend=0, bendy=0, rnd=.003, **o):
        p = np.asarray(pts, F); a = s._aux(p); m = np.abs(p).max(0); z = th + abs(bend) * m[0] ** 2 + abs(bendy) * m[1] ** 2
        return s._add(PLATE, T() if at is None else at, [th, edge, bend, min(rnd, th * .9), bendy], ((p[:, 0].min(), p[:, 1].min(), -z), (p[:, 0].max(), p[:, 1].max(), z)), c, y=(float(p[:, 1].min()), float(p[:, 1].max())), aux=a, naux=len(p), **o)
    def loft(s, rings, at=None, c=0x888888, shell=0, folds=8, arc=None, rnd=.004, swirl=0, **o):
        """Rings from bottom to top: (y, rx, rz[, cx, cz, fold, square])."""
        r = np.array([list(q) + [0, 0, 0, 2][len(q) - 3:] for q in rings], F); r = r[np.argsort(r[:, 0], kind='stable')]; a = s._aux(r); e = 1 + np.abs(r[:, 5]).max() * 1.3
        x = (np.abs(r[:, 3]) + r[:, 1] * e).max() + .004; z0 = (r[:, 4] - r[:, 2] * e).min() - .004; z1 = (r[:, 4] + r[:, 2] * e).max() + .004
        a0, a1 = arc or (0, 0)
        return s._add(LOFT, T() if at is None else at, [shell, folds, a0, a1, rnd, swirl], ((-x, r[0, 0], z0), (x, r[-1, 0], z1)), c, y=(float(r[0, 0]), float(r[-1, 0])), aux=a, naux=len(r), **o)
    def vol(s, id, box, grow=0, c=0x888888, rnd=.004, fold=0, folds=9, y=None, **o):
        """Part of a measured body (see flesh.py), let out by `grow`; box: lo and hi corners."""
        lo, hi = np.asarray(box[0], float), np.asarray(box[1], float); a = s._aux(np.r_[lo, hi]); lo, hi = np.maximum(lo, (-1.05, -.03, -.3)), np.minimum(hi, (1.05, 1.95, .32)); lo[0] = -hi[0] if lo[0] <= 0 else lo[0]; o.pop('mir', None)
        return s._add(VOL, T(), [id, grow, rnd, fold, folds], (lo, hi), c, y=y or (lo[1], hi[1]), aux=a, naux=6, mir=False, **o)
    def paint(s, on, fn, *a, soft=.004, **o):
        """Colours the surface of a group wherever a shape touches it: s.paint('head', s.ell, at, r, c)."""
        return fn(*a, op=2, k=soft, on=on, metal=o.pop('metal', -1), glow=o.pop('glow', -1), **o)
    def cut(s, fn, *a, **o): return fn(*a, op=1, **o)
    def split(s, pattern):
        """The shapes of the groups that match, as a clay of their own; the rest stays here."""
        import re, copy
        ids = {i for n, i in s.groups.items() if re.match(pattern, n)}; o = copy.copy(s); hit = [int(q['group']) in ids or (int(q['op']) == 2 and int(q['paintgroup']) in ids) for q in s.P]; o.P = [q for q, h in zip(s.P, hit) if h]; o.w = [q for q, h in zip(s.w, hit) if h]; r = copy.copy(s); r.P = [q for q, h in zip(s.P, hit) if not h]; r.w = [q for q, h in zip(s.w, hit) if not h]; return r, o
    def arrays(s): return np.array(s.P, PRIM), (np.concatenate(s.aux) if s.aux else np.zeros(1)).astype(F)

def blendw(a, b, t):
    A = {a: 1.0} if isinstance(a, str) else dict(a); B = {b: 1.0} if isinstance(b, str) else dict(b); o = {k: v * (1 - t) for k, v in A.items()}
    for k, v in B.items(): o[k] = o.get(k, 0) + v * t
    return o
other = lambda n: n[:-2] + '_r' if n.endswith('_l') else n[:-2] + '_l' if n.endswith('_r') else n

# ------------------------------------------------------------------ clay → mesh
def mesh(clay, lo, hi, h, tris, keep=True):
    from skimage.measure import marching_cubes
    import fast_simplification
    P, A = clay.arrays(); lo = np.asarray(lo, F); n = np.maximum(8, np.ceil((np.asarray(hi) - lo) / h).astype(int) + 1); g = np.empty((n[2], n[1], n[0]), F)
    L.grid(ptr(P), len(P), ptr(A), ptr(lo), ctypes.c_float(h), *map(int, n), ptr(g))
    # Closed where the box cuts, except on the mirror line.
    v, f, _, _ = marching_cubes(g, 0.0); v = v[:, ::-1] * h + lo; f = f[:, ::-1]
    v, f = v.astype(F), f.astype(np.int32)
    # Drop crumbs.
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    m = coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (len(v), len(v))); _, lab = connected_components(m, False); cnt = np.bincount(lab[f[:, 0]], minlength=lab.max() + 1); f = f[cnt[lab[f[:, 0]]] > 40]
    if len(f) > tris: v, f = fast_simplification.simplify(v, f, target_count=int(tris), agg=5)
    v, f = np.asarray(v, F).copy(), np.asarray(f, np.int32)
    used = np.unique(f); re = -np.ones(len(v), int); re[used] = np.arange(len(used)); v = v[used]; f = re[f].astype(np.int32)
    nor = np.zeros_like(v); seam = None
    if clay.mirror:
        e = np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1); _, inv, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); b = np.unique(e[c[inv.ravel()] == 1]); seam = b[v[b, 0] < h * 3]
    v = np.ascontiguousarray(v); L.settle(ptr(P), len(P), ptr(A), len(v), ptr(v), ptr(nor), ctypes.c_float(h * .8), 3)
    if seam is not None and len(seam): v[seam, 0] = 0; nor[seam, 0] = 0
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    # Triangles face the way the surface does.
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fl = (fn * nor[f].sum(1)).sum(1) < 0
    if fl.mean() > .5: f = f[:, ::-1]
    return v, nor, np.ascontiguousarray(f)

def weights(clay, v, tau=.014):
    """Who carries each corner: the shapes of its own group, by nearness."""
    P, A = clay.arrays(); n = len(P); d = np.empty((len(v), n), F); t = np.empty_like(d); v = np.ascontiguousarray(v, F)
    L.reach(ptr(P), n, ptr(A), len(v), ptr(v), ptr(d), ptr(t)); d[:, P['op'] != 0] = 9
    first = d.argmin(1); same = P['group'][None] == P['group'][first][:, None]; e = np.exp(-np.maximum(0, d - d.min(1, keepdims=True)) / tau) * same; e[:, P['op'] != 0] = 0
    names = clay.pose.order; ix = {q: i for i, q in enumerate(names)}; W = np.zeros((len(v), len(names)), F)
    for i in range(n):
        if P['op'][i] != 0 or e[:, i].max() < 1e-3: continue
        spec, mir = clay.w[i]; q = e[:, i]
        def put(b, k):
            if isinstance(b, dict): [put(n_, k * f_) for n_, f_ in b.items()]
            else: W[:, ix[other(b) if mir else b]] += q * k
        if callable(spec): spec = spec(v * (np.array([-1, 1, 1], F) if mir else 1))
        if isinstance(spec, str): put(spec, 1.0)
        elif isinstance(spec, dict): [put(b, k) for b, k in spec.items()]
        elif isinstance(spec, (list, tuple)): # [(t, bone), …] along the shape's axis
            for a in range(len(spec)):
                ta, b = spec[a]; k = np.ones(len(v), F); x = t[:, i]
                if a > 0: k *= np.clip((x - spec[a - 1][0]) / (ta - spec[a - 1][0] + 1e-6), 0, 1)
                if a < len(spec) - 1: k *= np.clip((spec[a + 1][0] - x) / (spec[a + 1][0] - ta + 1e-6), 0, 1)
                put(b, k)
        else: put('spine_03', 1.0)
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True) + 1e-9; return o.astype(np.uint8), w

# ------------------------------------------------------------------ painting
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise3(p, s, seed=0):
    """Cheap smooth noise from a few crossed waves."""
    r = np.random.default_rng(seed); o = 0
    for _ in range(5): d = r.normal(size=3) * s; o = o + np.sin(p @ d.astype(F) + r.random() * 6.28 + 1.7 * np.sin(p @ (r.normal(size=3) * s * .6).astype(F)))
    return (o / 3.2).astype(F)
g0 = lambda g: np.clip(g * 3, 0, 1)
def paint(raw, pos, look):
    """raw: r g b metal glow ao wide curv n(3) group → sRGB colour."""
    c = raw[:, :3].copy(); metal, glow, ao, wide, curv = (raw[:, i] for i in range(3, 8)); n = raw[:, 8:11]; H = look.get('height', 1.8)
    if 'top' in look: # what has settled on everything that faces up: moss, snow, sand, ash
        tc, amount, lim = look['top']; u = n[:, 1] + .22 * noise3(pos, 9, 5) + .12 * noise3(pos, 40, 6); k = smooth(lim, lim + .22, u) * amount * (glow < .3); f = noise3(pos * F([1, .3, 1]), 120, 7); c += (rgb(tc) * (1 + .22 * f)[:, None] - c) * k[:, None]; metal = metal * (1 - k)
    if look.get('face') is not None: # a face is lit kindly
        f = raw[:, 11] == look['face']; ao = np.where(f, 1 - (1 - ao) * .5, ao); wide = np.where(f, 1 - (1 - wide) * .6, wide); curv = np.where(f, np.maximum(curv, curv * .55), curv)
    warm, cool = rgb(look.get('light', 0xfff0d0)), rgb(look.get('shadow', 0x3a2c58))
    # Uneven colour, as from a brush that is running dry.
    a, b = noise3(pos, 26, 1), noise3(pos * F([1, .35, 1]), 90, 2); c *= (1 + .07 * a + .05 * b)[:, None]; c += (a * .018)[:, None] * F([1, .1, -1])
    key = n @ F(np.array([.2, .8, .55]) / .991); L1 = smooth(-.55, .85, key); y = np.clip(pos[:, 1] / H, 0, 1)
    v = (.66 + .5 * L1) * (.84 + .2 * smooth(0, .75, y))
    # Metal is painted as reflections: bright band up high, dark horizon, warm bounce from below.
    r = n[:, 1] + .12 * a + .1 * n[:, 0]; band = .52 + .62 * smooth(.02, .5, r) - .34 * smooth(.62, 1, r) + .34 * smooth(-.15, -.75, r); band += .3 * np.exp(-((r - .45) / .1) ** 2)
    v = v * (1 - metal * .85) + band * metal * .85 * (.7 + .4 * L1)
    out = c * v[:, None]; sat = out.mean(1, keepdims=True)
    shade = 1 - np.clip(ao * .45 + wide * .62, 0, 1); shade = np.clip(shade * 1.25, 0, .92)
    dark = out * (cool * .75 + .12) * 1.1 + cool * .015; out = out + (dark - out) * shade[:, None]
    out = sat * -.02 + out * 1.02
    # Dust and mud from the ground up, and a little soot in every hollow.
    if look.get('bump'): mud = np.clip(smooth(.42, .0, y) * (.34 + .3 * a) * (1 - g0(glow)), 0, .5)[:, None]; out = out * (1 - mud) + F([.27, .2, .14]) * (.55 + .6 * L1[:, None]) * mud
    crease = np.clip(-curv * 1.7 - .06, 0, 1) * .46; out = out * (1 - crease[:, None] * (1 - cool * .55))
    edge = np.clip(curv * 1.5 - .1, 0, 1) * (.5 + .5 * smooth(-.5, .5, n[:, 1])) * (.72 + .28 * b); k = edge * (.38 + .34 * metal); lite = np.clip(c * 1.45 + warm * (.1 + .16 * metal)[:, None], 0, 1); out = out + (lite - out) * np.clip(k, 0, 1)[:, None]
    g = np.clip(glow, 0, 1)[:, None]; out = out * (1 - g) + np.clip(c * (1 + .25 * smooth(-.2, .8, n[:, 2]))[:, None], 0, 1) * g
    return np.clip(out, 0, 1)

def tangents(v, f, uv, who, n):
    """The frame the shader makes out of a triangle's texture directions, for each texel."""
    a, b, c = (v[f[:, i]] for i in range(3)); s, t, r = (uv[f[:, i]] for i in range(3)); e1, e2 = b - a, c - a
    d1, d2 = t - s, r - s; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
    fn = np.cross(e1, e2); q = (fn ** 2).sum(1, keepdims=True) + 1e-20
    # The way u and v grow along the surface.
    gu = (np.cross(e2, fn) * d1[:, :1] + np.cross(fn, e1) * d2[:, :1]) / q; gv = (np.cross(e2, fn) * d1[:, 1:] + np.cross(fn, e1) * d2[:, 1:]) / q; out = []
    for g in (gu, gv): g = g[who]; g = g - n * (g * n).sum(1, keepdims=True); out.append(g)
    k = 1 / (np.maximum(np.linalg.norm(out[0], axis=1), np.linalg.norm(out[1], axis=1))[:, None] + 1e-9); return out[0] * k, out[1] * k
def bake(parts, size, look):
    """parts: [(clay, v, n, f, texel scale)] → one atlas. Returns uv'd meshes, colour and mask."""
    import xatlas
    at = xatlas.Atlas()
    for clay, v, n, f, s in parts: at.add_mesh(v * s, f.astype(np.uint32), n)
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.6; co.max_cost = 3.0
    po = xatlas.PackOptions(); po.resolution = size; po.padding = 3; po.bilinear = True; po.create_image = False
    at.generate(co, po); W, Hh = at.width, at.height; big = max(W, Hh); out = []; col = np.zeros((size, size, 3), F); msk = np.zeros((size, size, 3), F); m = np.zeros((size, size), np.uint8); bump = np.zeros((size, size, 2), F)
    if at.atlas_count > 1:  # did not fit: let xatlas choose, then squeeze
        po.resolution = 0; at = xatlas.Atlas(); [at.add_mesh(v * s, f.astype(np.uint32), n) for _, v, n, f, s in parts]; at.generate(co, po); big = max(at.width, at.height)
    for i, (clay, v, n, f, s) in enumerate(parts):
        vm, fi, uv = at[i]; uv = uv * F([at.width, at.height]) / big; v2, n2 = np.ascontiguousarray(v[vm], F), np.ascontiguousarray(n[vm], F); fi = np.ascontiguousarray(fi.astype(np.int32)); uv = np.ascontiguousarray(uv, F)
        pp, nn, mk, wh = np.zeros((size, size, 3), F), np.zeros((size, size, 3), F), np.zeros((size, size), np.uint8), np.zeros((size, size), np.int32); L.raster(len(fi), ptr(fi), ptr(uv), ptr(v2), ptr(n2), size, ptr(pp), ptr(nn), ptr(mk), ptr(wh))
        ok = (mk > 0) & (m < mk); p, q = np.ascontiguousarray(pp[ok]), nn[ok]; q = np.ascontiguousarray(q / (np.linalg.norm(q, axis=1, keepdims=True) + 1e-9)); P, A = clay.arrays(); raw = np.empty((len(p), 12), F); L.bake(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(q), ptr(raw))
        if look.get('all') is not None and clay.mirror: P2, A2 = look['all']; sh = np.empty(len(p), F); L.shadow(ptr(P2), len(P2), ptr(A2), len(p), ptr(p), ptr(q), ptr(sh)); raw[:, 5] = np.minimum(raw[:, 5], .3 + .7 * sh); raw[:, 6] = np.minimum(raw[:, 6], .35 + .65 * sh)
        col[ok] = paint(raw, p, look); msk[ok, 0] = raw[:, 3]; msk[ok, 1] = raw[:, 4]; msk[ok, 2] = np.isin(raw[:, 11], [clay.groups[g] for g in getattr(clay, 'bareskin', ()) if g in clay.groups]); m = np.maximum(m, mk); out.append((vm, fi, uv))
        tu, tv = tangents(v2, fi, uv, wh[ok], q); d = raw[:, 8:11]; bump[ok, 0] = (d * tu).sum(1) / ((tu ** 2).sum(1) + 1e-6); bump[ok, 1] = (d * tv).sum(1) / ((tv ** 2).sum(1) + 1e-6)
    # Fill the gaps between the islands with their nearest colour, then brush.
    from scipy.ndimage import distance_transform_edt
    ix = distance_transform_edt(m == 0, return_distances=False, return_indices=True); col = col[ix[0], ix[1]]; msk = msk[ix[0], ix[1]]; bump = bump[ix[0], ix[1]]
    im = (np.clip(col, 0, 1) * 255).astype(np.uint8); br = cv2.edgePreservingFilter(im, flags=1, sigma_s=5, sigma_r=.16); im = cv2.addWeighted(im, .45, br, .55, 0); sharp = cv2.GaussianBlur(im, (0, 0), 1.6); im = cv2.addWeighted(im, 1.45, sharp, -.45, 0)
    return out, im, msk, np.clip(bump, -.95, .95)

def octo(n):
    n = n / (np.abs(n).sum(1, keepdims=True) + 1e-9); x, y = n[:, 0].copy(), n[:, 1].copy(); b = n[:, 2] < 0; x2, y2 = (1 - np.abs(y)) * np.sign(x + 1e-12), (1 - np.abs(x)) * np.sign(y + 1e-12); x[b], y[b] = x2[b], y2[b]; return np.stack([x, y], 1)
def optimise(f, nv):
    import meshoptimizer as mo
    try:
        out = np.zeros(f.size, np.uint32); mo.optimize_vertex_cache(out, f.astype(np.uint32).ravel(), f.size, nv); return out.reshape(-1, 3).astype(np.int32)
    except Exception: return f

def write(path, meshes, im, msk, meta, q=82, keep_order=False, bump=None, keys=None):
    """One file: header, corners, triangles, two pictures. Coordinates are 16-bit."""
    V = np.concatenate([m['v'] for m in meshes]); N = np.concatenate([m['n'] for m in meshes]); U = np.concatenate([m['uv'] for m in meshes]); off = np.cumsum([0] + [len(m['v']) for m in meshes]); Fi = np.concatenate([m['f'] + o for m, o in zip(meshes, off)])
    # Corners in the order triangles use them: packs better.
    if keep_order: seq = np.arange(len(V))
    else:
        cut = sum(len(m['f']) for m in meshes if not m.get('kind')); Fi = np.concatenate([optimise(q, len(V)) for q in (Fi[:cut], Fi[cut:]) if len(q)]); meta = {**meta, **(dict(hat=[cut, len(Fi) - cut]) if cut < len(Fi) else {})}; order = np.full(len(V), -1); u, first = np.unique(Fi.ravel(), return_index=True); seq = u[np.argsort(first)]; order[seq] = np.arange(len(seq)); V, N, U = V[seq], N[seq], U[seq]; Fi = order[Fi]
    lo, hi = V.min(0), V.max(0); span = float((hi - lo).max()); q16 = np.round((V - lo) / span * 65535).astype(np.uint16); no = np.round(octo(N) * 127).astype(np.int8); uv = np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)
    ok1, c = cv2.imencode('.webp', im[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, q]); mm = cv2.resize((np.clip(msk, 0, 1) * 255).astype(np.uint8), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); ok2, k = cv2.imencode('.webp', mm[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 70])
    nm = b''
    if bump is not None: # the relief: how far the surface leans, along u in the left half and along v in the right
        b = (np.concatenate([bump[..., 0], bump[..., 1]], 1) * 127.5 + 127.5); b = cv2.resize(b, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA) if bump.shape[0] > 1100 else b; nm = cv2.imencode('.webp', np.repeat(np.clip(b + .5, 0, 255).astype(np.uint8)[..., None], 3, 2), [cv2.IMWRITE_WEBP_QUALITY, 58])[1].tobytes()
    cols = [q16.T, uv.T]; geo = b''.join([np.ascontiguousarray(np.diff(a.astype(np.int32), axis=1, prepend=0).astype(np.uint16)).view(np.uint8).reshape(a.shape[0], -1, 2).transpose(0, 2, 1).tobytes() for a in cols]); geo += np.diff(no.astype(np.int32), axis=0, prepend=0).astype(np.int8).T.tobytes()
    meta = dict(meta); meta.update(nv=len(V), nt=len(Fi), lo=[round(float(x), 5) for x in lo], span=round(span, 6))
    if 'si' in meshes[0]:
        si = np.concatenate([m['si'] for m in meshes])[seq]; sw = np.round(np.concatenate([m['sw'] for m in meshes])[seq] * 255).astype(np.uint8); geo += si.T.tobytes() + sw.T.tobytes(); meta['skin'] = 1
    if keys:
        meta['keys'] = []
        for key, d in keys.items(): d = d[seq]; m = float(np.abs(d).max()) + 1e-6; meta['keys'].append([key, round(m, 5)]); geo += np.diff(np.round(d / m * 127).astype(np.int32), axis=0, prepend=0).astype(np.int8).T.tobytes()
    idx = np.diff(Fi.ravel(), prepend=0).astype(np.int32); idx = ((idx + 32768) & 65535) - 32768; z = ((idx << 1) ^ (idx >> 31)).astype(np.uint16); assert len(V) < 65536; geo += z.view(np.uint8).reshape(-1, 2).T.tobytes()
    g = gzip.compress(geo, 9, mtime=0); meta.update(geo=len(g), col=len(c), msk=len(k), **(dict(nrm=len(nm)) if nm else {})); h = json.dumps(meta, separators=(',', ':'), default=lambda q: int(sum(int(round(float(c) * 255)) << s for c, s in zip(q, (16, 8, 0)))) if hasattr(q, '__len__') else float(q)).encode(); os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(struct.pack('<I', len(h)) + h + g + c.tobytes() + k.tobytes() + nm); return len(V), len(Fi), (4 + len(h) + len(g)) // 1024, len(c) // 1024, (len(k) + len(nm)) // 1024

def ishead(w): return w == 'Head' or (isinstance(w, dict) and w.get('Head', 0) >= .5) or (isinstance(w, list) and any(ishead(q[1] if isinstance(q, tuple) else q) for q in w))
SKIN = ('skin', 'arm', 'hand', 'leg', 'foot')
def figure(name, body, extra, look, tris=(5200, 2600, 1500), size=1024, h=.0052, headh=.0034):
    """body: mirrored clay of the whole figure; extra: clay for one-sided things (may be None).
    What sits on the head is a piece of its own, so the game can take it off."""
    pose = body.pose; whole = body; P, _ = body.arrays(); look = {**look, 'all': body.arrays()} if look.get('bump') else look; hi = P['hi'][P['op'] == 0].max(0) + .02; lo = P['lo'][P['op'] == 0].min(0) - .02; parts = []; top = hi[1]
    inv = {i: n for n, i in body.groups.items()}; heads = {inv[int(q['group'])] for q, (w, _) in zip(body.P, body.w) if q['op'] == 0 and ishead(w)} - set(SKIN) - {'neckstub'} - set(look.get('keep', ())); gear = None
    if getattr(body, 'face', None): body, _ = body.split('neckstub$')
    if heads: body, gear = body.split('(' + '|'.join(re.escape(n) for n in heads) + ')$')
    P, _ = body.arrays(); hi = P['hi'][P['op'] == 0].max(0) + .02
    if look.get('split', True): # what moves by itself is made by itself: plates, cloth
        for pat, share in ((r'(paul|ptrim|pspike|phorn|pgem|pskull|elbow|knee|furpad|lf\d|leaf)', .26), (r'(cape|clasp)', .16), (r'tab[fb]$', .1), (r'(skirt|sk\d|tas)', .24)):
            body, o = body.split(pat); E, _ = o.arrays(); u = E['op'] == 0
            if not u.any(): continue
            a, z = E['lo'][u].min(0) - .02, E['hi'][u].max(0) + .02; a[0] = 0; e = mesh(o, a, z, h, int(tris[0] * share)); parts.append((o, *e, 1.0, ''))
        hi = body.arrays()[0]; hi = hi['hi'][hi['op'] == 0].max(0) + .02; P, _ = body.arrays()
    # The hands on a finer grid than the rest.
    wrist = pose('hand_l')[0] + .012
    if hasattr(body, 'm') and look.get('hands', True):
        b = mesh(body, (0, lo[1], lo[2]), (wrist, hi[1], hi[2]), h, tris[0]); parts.append((body, *b, 1.0, '')); hd = mesh(body, (wrist - .004, pose('hand_l')[1] - .2, -.25), (hi[0], pose('hand_l')[1] + .16, .2), .0034, 1500); parts.append((body, *hd, 1.15, ''))
    else: b = mesh(body, (0, lo[1], lo[2]), hi, h, tris[0]); parts.append((body, *b, 1.0, ''))
    if gear is not None:
        E, _ = gear.arrays(); u = E['op'] == 0; a, z = E['lo'][u].min(0) - .02, E['hi'][u].max(0) + .02; a[0] = 0; parts.append((gear, *mesh(gear, a, z, headh, tris[1]), look.get('facescale', 1.5), 'hode'))
    if extra is not None and len(extra.P):
        ein = {i: n for n, i in extra.groups.items()}; E, _ = extra.arrays(); u = E['op'] == 0; e = mesh(extra, E['lo'][u].min(0) - .02, E['hi'][u].max(0) + .02, look.get('extrah', .006), tris[2]); parts.append((extra, *e, look.get('extrascale', .8), ''))
    uvd, im, msk, bump = bake([p[:5] for p in parts], size, look); ms = []
    for (clay, v, n, f, s, kind), (vm, fi, uv) in zip(parts, uvd):
        si, sw = weights(clay, v); d = dict(v=v[vm], n=n[vm], uv=uv, f=fi, si=si[vm], sw=sw[vm], kind=kind, clay=clay); ms.append(d)
        if clay.mirror:
            names = pose.order; sw_ix = np.array([names.index(other(q)) for q in names], np.uint8); ms.append(dict(v=v[vm] * F([-1, 1, 1]), n=n[vm] * F([-1, 1, 1]), uv=uv, f=fi[:, ::-1], si=sw_ix[si[vm]], sw=sw[vm], kind=kind, clay=clay))
    # The figure proper first, then what can be taken off.
    ms.sort(key=lambda m: m['kind'] != ''); keys = None
    if hasattr(whole, 'm') and look.get('keys'):
        import flesh; keys = {}
        for k, o in look['keys'].items(): keys[k] = np.concatenate([flesh.shift(whole, m['v'], **o) * (m['kind'] == '') if m['clay'].mirror else np.zeros_like(m['v']) for m in ms])
    meta = dict(build={k: round(float(q), 4) for k, q in pose.build.items() if q != 1}, top=round(float(top), 3), **look.get('meta', {})); face = getattr(whole, 'face', None)
    if face: meta['face'] = {k: x for k, x in face.items() if x is not None}
    if heads: meta['cover'] = 'hette' if 'hood' in heads else 'hatt' if any(re.match(r'(hat$|helm|bucket|pot|lamp|kap)', q) for q in heads) else 'ingen'
    r = write(os.path.join(ROOT, 'public', 'figures', name + '.fig'), ms, im, msk, meta, bump=bump if look.get('bump') else None, keys=keys)
    if os.environ.get('PREVIEW'): cv2.imwrite(f"{os.environ['PREVIEW']}/{name}_atlas.jpg", im[..., ::-1]); shots(f"{os.environ['PREVIEW']}/{name}.jpg", ms, im, msk, views=((.45, .12), (PI_ := 3.1416 + .5, .12), (0, 0)))
    print(f'{name}: {r[0]} corners, {r[1]} triangles, shape {r[2]} kB, paint {r[3]}+{r[4]} kB', flush=True)

def propkit(name, items, size=2048, q=84):
    """items: (part name, clay, metres per unit, triangles, texel weight, look) → one atlas for a whole place."""
    import xatlas
    parts, info = [], []
    for nm, clay, unit, tris, dens, look in items:
        P, _ = clay.arrays(); u = P['op'] == 0; lo, hi = P['lo'][u].min(0), P['hi'][u].max(0); big = (hi - lo).max(); v, n, f = mesh(clay, lo - .02, hi + .02, max(.0045, min(.011, big / 190)), tris)
        if look.get('ground', True): # nobody sees under a thing that stands on the floor
            keep = ~((n[f][:, :, 1] < -.9).all(1) & (v[f][:, :, 1] < lo[1] + .03).all(1)); f = np.ascontiguousarray(f[keep])
        parts.append((clay, v, n, f, dens)); info.append((nm, unit, look))
    # Each part is painted with its own light and settling, into the shared picture.
    at = xatlas.Atlas(); [at.add_mesh(v * s, f.astype(np.uint32), n) for _, v, n, f, s in parts]; co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.4; po = xatlas.PackOptions(); po.padding = 4; po.bilinear = True; po.resolution = 0; at.generate(co, po); tpu = at.texels_per_unit * size / max(at.width, at.height) * .985
    for _ in range(8):
        at = xatlas.Atlas(); [at.add_mesh(v * s, f.astype(np.uint32), n) for _, v, n, f, s in parts]; po.resolution = size; po.texels_per_unit = tpu; at.generate(co, po)
        if at.atlas_count == 1 and max(at.width, at.height) <= size: break
        tpu *= .96
    col = np.zeros((size, size, 3), F); msk = np.zeros((size, size, 3), F); m = np.zeros((size, size), np.uint8); ms = []; meta = []; v0 = t0 = 0
    for i, ((clay, v, n, f, s), (nm, unit, look)) in enumerate(zip(parts, info)):
        vm, fi, uv = at[i]; uv = uv * F([at.width, at.height]) / size; v2, n2 = np.ascontiguousarray(v[vm], F), np.ascontiguousarray(n[vm], F); fi = optimise(np.ascontiguousarray(fi.astype(np.int32)), len(vm)); fi = np.ascontiguousarray(fi); uv = np.ascontiguousarray(uv, F); pp, nn, mk, wh = np.zeros((size, size, 3), F), np.zeros((size, size, 3), F), np.zeros((size, size), np.uint8), np.zeros((size, size), np.int32); L.raster(len(fi), ptr(fi), ptr(uv), ptr(v2), ptr(n2), size, ptr(pp), ptr(nn), ptr(mk), ptr(wh)); ok = (mk > 0) & (m < mk); p, qn = np.ascontiguousarray(pp[ok]), nn[ok]; qn = np.ascontiguousarray(qn / (np.linalg.norm(qn, axis=1, keepdims=True) + 1e-9)); P, A = clay.arrays(); raw = np.empty((len(p), 12), F); L.bake(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(qn), ptr(raw)); hh = float(v[:, 1].max()) or 1; col[ok] = paint(raw, p, {'height': hh * 1.2, **look}); msk[ok, 0] = raw[:, 3]; msk[ok, 1] = raw[:, 4]; m = np.maximum(m, mk)
        ms.append(dict(v=v2 * unit, n=n2, uv=uv, f=fi)); meta.append([nm, v0, len(v2), t0, len(fi)]); v0 += len(v2); t0 += len(fi)
    from scipy.ndimage import distance_transform_edt
    ix = distance_transform_edt(m == 0, return_distances=False, return_indices=True); col = col[ix[0], ix[1]]; msk = msk[ix[0], ix[1]]; im = (np.clip(col, 0, 1) * 255).astype(np.uint8); br = cv2.edgePreservingFilter(im, flags=1, sigma_s=5, sigma_r=.16); im = cv2.addWeighted(im, .45, br, .55, 0); sharp = cv2.GaussianBlur(im, (0, 0), 1.6); im = cv2.addWeighted(im, 1.45, sharp, -.45, 0)
    r = write(os.path.join(ROOT, 'public', 'figures', name + '.fig'), ms, im, msk, dict(parts=meta), q, keep_order=True)
    if os.environ.get('PREVIEW'):
        outs = []
        for d, (nm, *_ ) in zip(ms, meta): shots(f'/tmp/_p.png', [d], im, msk, views=((.5, .2),), size=360, face=False); o = cv2.imread('/tmp/_p.png'); cv2.putText(o, nm, (8, 22), 0, .6, (255, 255, 255), 1, cv2.LINE_AA); outs.append(o)
        while len(outs) % 6: outs.append(np.full_like(outs[0], 74))
        cv2.imwrite(f"{os.environ['PREVIEW']}/{name}.jpg", np.vstack([np.hstack(outs[i:i + 6]) for i in range(0, len(outs), 6)]))
    print(f'{name}: {r[0]} corners, {r[1]} triangles, shape {r[2]} kB, paint {r[3]}+{r[4]} kB, {tpu:.0f} px/unit', flush=True)

def shots(path, ms, im, msk, views=((.45, .12), (PI_ := 3.1416 + .5, .12)), size=900, face=True, top=None):
    """Turnaround picture straight from the mesh, for looking at while sculpting."""
    V = np.concatenate([m['v'] for m in ms]); N = np.concatenate([m['n'] for m in ms]); U = np.ascontiguousarray(np.concatenate([m['uv'] for m in ms]), F); off = np.cumsum([0] + [len(m['v']) for m in ms]); Fi = np.ascontiguousarray(np.concatenate([m['f'] + o for m, o in zip(ms, off)]), np.int32); out = []; mk = np.ascontiguousarray((np.clip(msk, 0, 1) * 255).astype(np.uint8)); im = np.ascontiguousarray(im)
    H = V[:, 1].max(); span_ = max(H - V[:, 1].min(), (V[:, 0].max() - V[:, 0].min()) if not face else 0, (V[:, 2].max() - V[:, 2].min()) if not face else 0); jobs = [(a, p, V[:, 1].min() * .5 + H * .5, (H if face else span_) * (1.08 if face else 1.25)) for a, p in views] + ([(.35, .02, H * .86 if top is None else top, .52)] if face else [])
    for a, p, cy, span in jobs:
        R = rot(p) @ rot(0, -a, 0); q = (V - [0, cy, 0]) @ R.T; n = np.ascontiguousarray((N @ R.T).astype(F)); s = size / span; xyz = np.ascontiguousarray(np.stack([q[:, 0] * s + size * .5, size * .5 - q[:, 1] * s, q[:, 2]], 1).astype(F)); o = np.full((size, size, 3), 74, np.uint8); z = np.full((size, size), -1e9, F)
        L.picture(len(Fi), ptr(Fi), ptr(xyz), ptr(U), ptr(n), ptr(im), im.shape[0], ptr(mk), size, size, ptr(o), ptr(z)); out.append(o)
    cv2.imwrite(path, np.hstack(out)[..., ::-1])
