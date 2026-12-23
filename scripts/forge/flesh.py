"""Real anatomy: MakeHuman's base body and shape targets (released as CC0),
stood up in our rest pose and bound to our skeleton.

  python3 flesh.py /path/to/makehuman/data     writes flesh/<body>.npz

Only the results are kept in the repository. MakeHuman's data is CC0 (public
domain); see https://github.com/makehumancommunity/makehuman, LICENSE.ASSETS.md.
"""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'flesh')
SRC = sys.argv[1] if len(sys.argv) > 1 and __name__ == '__main__' else '/home/claude/mh/mh1/makehuman/data'
F = np.float64

class Source:
    def __init__(s, root=SRC):
        s.root = root; v, f, uv, fu, grp, g = [], [], [], [], [], None; s.groups = {}
        for l in open(f'{root}/3dobjs/base.obj'):
            q = l.split()
            if not q: continue
            if q[0] == 'v': v.append([float(x) for x in q[1:4]])
            elif q[0] == 'vt': uv.append([float(x) for x in q[1:3]])
            elif q[0] == 'g': g = q[1]
            elif q[0] == 'f': c = [p.split('/') for p in q[1:]]; f.append([int(p[0]) - 1 for p in c]); fu.append([int(p[1]) - 1 if len(p) > 1 and p[1] else 0 for p in c]); s.groups.setdefault(g, []).append(len(f) - 1)
        s.v = np.array(v, F); s.f = f; s.uv = np.array(uv, F); s.fu = fu; sk = json.load(open(f'{root}/rigs/default.mhskel')); s.bones = sk['bones']; s.joints = sk['joints']; s.w = json.load(open(f'{root}/rigs/default_weights.mhw'))['weights']; s._t = {}
    def target(s, name):
        if name not in s._t:
            d = np.zeros_like(s.v)
            for l in open(f'{s.root}/targets/{name}.target'):
                if l[0] == '#' or not l.strip(): continue
                a = l.split(); d[int(a[0])] = [float(x) for x in a[1:4]]
            s._t[name] = d
        return s._t[name]
    def shape(s, mix):
        v = s.v.copy()
        for n, k in mix.items():
            for q in ([n] if not n.startswith('*') else ['armslegs/l' + n[1:], 'armslegs/r' + n[1:]]): v += s.target(q) * k
        return v
    def joint(s, v, b, e='head'): return v[s.joints[s.bones[b][e]]].mean(0)

# ---- our bones ← theirs
def bone_of(b):
    side = '_l' if b.endswith('.L') else '_r' if b.endswith('.R') else ''; n = b.split('.')[0]
    if n in ('root', 'pelvis', 'spine05'): return 'pelvis'
    if n == 'spine04': return 'spine_01'
    if n == 'spine03': return 'spine_02'
    if n in ('spine02', 'spine01', 'breast'): return 'spine_03'
    if n.startswith('neck'): return 'neck_01'
    if n in ('clavicle', 'shoulder01'): return 'clavicle' + side
    if n.startswith('upperarm'): return 'upperarm' + side
    if n == 'lowerarm02': return 'ftwist' + side
    if n.startswith('lowerarm'): return 'lowerarm' + side
    if n == 'wrist' or n.startswith('metacarpal'): return 'hand' + side
    if n.startswith('finger'): a, i = n[6:].split('-'); return ['thumb', 'index', 'middle', 'ring', 'pinky'][int(a) - 1] + f'_0{i}' + side
    if n.startswith('upperleg'): return 'thigh' + side
    if n.startswith('lowerleg'): return 'calf' + side
    if n == 'foot': return 'foot' + side
    if n.startswith('toe'): return 'ball' + side
    return 'Head'
def unit(a): return a / (np.linalg.norm(a) + 1e-12)
def basis(y, z):
    y = unit(y); z = unit(z - y * z.dot(y)); return np.stack([np.cross(y, z), y, z], 1)
FING = ['thumb', 'index', 'middle', 'ring', 'pinky']

class Flesh:
    """One body in our rest pose: corners in metres, faces, weights on our bones."""
    def __init__(s, src, mix, pose, thick=1.0, hand=1.0, scale=.108):
        v = src.shape(mix) * scale; ground = v[sorted({i for q in src.groups['body'] for i in src.f[q]}), 1].min(); v[:, 1] -= ground; s.src = src; J = lambda b, e='head': src.joint(v, b, e)
        names = pose.order; ix = {n: i for i, n in enumerate(names)}; N = len(v); W = np.zeros((N, len(names)))
        for b, l in src.w.items():
            for i, k in l: W[i, ix[bone_of(b)]] += k
        W /= W.sum(1, keepdims=True) + 1e-12; P = pose; M = {}
        def seg(n, a, b, z, A, B, Z, tx=1.0, tz=None, ly=None):
            """Takes the stretch a→b (front z) to A→B (front Z), thicker or thinner across."""
            tz = tx if tz is None else tz; k = np.linalg.norm(B - A) / np.linalg.norm(b - a) if ly is None else ly; R = basis(B - A, Z) @ np.diag([tx, k, tz]) @ basis(b - a, z).T; M[n] = (R, A - R @ a)
        up, fw, side = np.array([0, 1., 0]), np.array([0, 0, 1.]), np.array([1., 0, 0])
        # Trunk: heights from joints, all upright. The front stays the front.
        hip = J('upperleg01.L'); hs = [hip[1], J('spine04')[1], J('spine03')[1], J('spine02')[1], J('neck01')[1], J('head')[1], J('head', 'tail')[1]]
        T_ = [P('thigh_l')[1], P('spine_01')[1], P('spine_02')[1], P('spine_03')[1], P('neck_01')[1], P('Head')[1]]; hb = [hs[0], hs[1] + .03, hs[2] + .045, hs[3] + .06, hs[4], hs[5]]; wide = pose('upperarm_l')[0] / J('upperarm01.L')[0]; z0 = lambda y: 0
        zs = lambda b: J(b)[2]; zt = lambda n: P(n)[2]
        for n, i, tx in (('pelvis', 0, P('thigh_l')[0] / hip[0] * .97), ('spine_01', 1, lerp1(1, wide, .25)), ('spine_02', 2, lerp1(1, wide, .5)), ('spine_03', 3, lerp1(1, wide, .85)), ('neck_01', 4, 1.0)):
            ky = (T_[i + 1] - T_[i]) / (hb[i + 1] - hb[i]); R = np.diag([tx * thick, ky, thick]); dz = -.018; M[n] = (R, np.array([0, T_[i], dz]) - R @ np.array([0, hb[i], 0]))
        hk = pose.build['neck'] * mixhead(mix); R = np.eye(3) * hk; M['Head'] = (R, np.array([0, P('Head')[1] + .036, -.012]) - R @ np.array([0, hs[5] + .012, J('head')[2] - .01])); s.headk = hk; s.headM = M['Head']
        for e, sd in ((1, '.L'), (-1, '.R')):
            t = '_l' if e > 0 else '_r'; m = np.array([e, 1, 1.]); p = lambda n: P(n + '_l') * m
            c0, sh, el, wr = J('clavicle' + sd), J('upperarm01' + sd), J('lowerarm01' + sd), J('wrist' + sd); kn = J('finger3-1' + sd); idx, pnk = J('finger2-1' + sd), J('finger5-1' + sd)
            # Front of the elbow: away from the way it bends.
            arm = unit(el - sh); fore = unit(wr - el); bend = unit(fore - arm * fore.dot(arm)); tum = unit(idx - pnk) # towards the thumb
            # Upper arm: the crook of the elbow looks ahead. Forearm: rolls so that the back of the hand looks up.
            seg('upperarm' + t, sh, el, bend, p('upperarm'), p('lowerarm'), fw, thick * 1.04)
            seg('lowerarm' + t, el, wr, tum, p('lowerarm'), p('hand'), fw, thick); g = unit(tum - fore * tum.dot(fore)); h = unit(unit(bend - fore * bend.dot(fore)) + g); seg('_fore' + t, el, wr, h, p('lowerarm'), p('hand'), fw, thick)
            seg('hand' + t, wr, kn, tum, p('hand'), p('middle_01'), fw, hand)
            R, _ = M['upperarm' + t]; Rc = np.diag([(p('upperarm')[0] - p('clavicle')[0]) / (sh[0] - c0[0]), 1, 1]) * 1.0; a = .55; M['clavicle' + t] = (Rc, p('upperarm') - Rc @ sh)
            for i, fn in enumerate(FING):
                for q in (1, 2, 3):
                    a_, b_ = J(f'finger{i+1}-{q}' + sd), J(f'finger{i+1}-{q}' + sd, 'tail'); A, B = p(f'{fn}_0{q}'), p(f'{fn}_0{q+1}') if q < 3 else p(fn + '_04_leaf')
                    zz = tum if i else unit(np.cross(unit(b_ - a_), J('finger1-1' + sd) - kn)) * e; ZZ = fw if i else unit(np.cross(unit(B - A), np.array([.35 * e, .9, .3]))) * e
                    seg(f'{fn}_0{q}' + t, a_, b_, zz, A, B, ZZ, hand * (1.12 if i else 1.1))
            h1, k1, a1, b1 = J('upperleg01' + sd), J('lowerleg01' + sd), J('foot' + sd), J('toe2-1' + sd)
            seg('thigh' + t, h1, k1, fw, p('thigh'), p('calf'), fw, thick * 1.02); seg('calf' + t, k1, a1, fw, p('calf'), p('foot'), fw, thick)
            ft = unit((b1 - a1) * [1, 0, 1]); sc = (P('ball_l')[2] - P('foot_l')[2]) / np.linalg.norm((b1 - a1) * [1, 0, 1]); R = basis(up, fw) @ np.diag([1.06, 1, sc]) @ basis(up, ft).T; M['foot' + t] = (R, np.array([p('foot')[0], 0, P('foot_l')[2]]) - R @ (a1 * [1, 0, 1])); M['ball' + t] = M['foot' + t]
        # (The roll of the forearm is shared out along it.)
        out = np.zeros_like(v); tot = np.zeros((N, 1))
        for b, l in src.w.items():
            n = bone_of(b); R, o = M['_fore' + n[-2:]] if b.startswith('lowerarm01') else M['lowerarm' + n[-2:]] if n.startswith('ftwist') else M[n]; i = [q[0] for q in l]; k = np.array([q[1] for q in l])[:, None]; np.add.at(out, i, k * (v[i] @ R.T + o)); np.add.at(tot, i, k)
        out /= tot + 1e-12
        s.v = out; s.w = W; s.names = names; s.M = M; s.raw = v
        s.eyes = {sd: out[src.joints[src.bones['eye.' + sd]['head']]].mean(0) for sd in 'LR'}
def lerp1(a, b, t): return a + (b - a) * t
def mixhead(m): return m.get('_head', 1.0)

def body_faces(src, group='body'): return [src.f[q] for q in src.groups[group]]
def tri(fs): return np.array([t for q in fs for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))[:len(q) - 2]], np.int32)
def normals(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n, f[:, i], c) for i in range(3)]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

MALE = {'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': .62, 'macrodetails/universal-male-young-averagemuscle-averageweight': .38, 'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': .6}
FEMALE = {'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-maxmuscle-averageweight': .45, 'macrodetails/universal-female-young-averagemuscle-averageweight': .55, 'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions': .7, 'breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness': .5}

# ------------------------------------------------------------------ for the sculptor
HEADK = 1.1 # heroes have a little more head than most
HEAD_R, HEAD_C = .118, (0, .1, .04) # the head in the old units hats were made in; measured below
def volume(v, nor, f, lo, h, n, band=.05):
    import ctypes, forge
    from scipy.ndimage import distance_transform_edt, label
    v, nor, f = (np.ascontiguousarray(a) for a in (v, nor, f)); d = np.empty((n[2], n[1], n[0]), np.float32); forge.L.mesh_volume(len(f), forge.ptr(f), forge.ptr(v), forge.ptr(nor), forge.ptr(lo), ctypes.c_float(h), *map(int, n), ctypes.c_float(band), forge.ptr(d))
    far = d > 1e8; lab, k = label(far); e, ix = distance_transform_edt(far, return_indices=True); near = d[tuple(ix)]; d[far] = (np.sign(near) * (np.abs(near) + e * h))[far]; return np.ascontiguousarray(d)
def whole(d, h):
    """Folded skin (an armpit on a heavy body) can leave lumps of "inside" hanging in the air: only the body itself counts."""
    from scipy.ndimage import label
    lab, n = label(d < 0)
    if n < 2: return d
    c = np.bincount(lab.ravel()); c[0] = 0; bad = (lab > 0) & (lab != c.argmax()); d = d.copy(); d[bad] = np.maximum(-d[bad], h); return d
class Measured:
    """What the clothes need to know about a body: distances, thickness, weights."""
    def __init__(s, src, mix, pose, thick=1.0, hand=1.0):
        import ctypes, forge
        from scipy.spatial import cKDTree
        b = s.body = Flesh(src, mix, pose, thick, hand); fs = body_faces(src); s.f = tri(fs); s.v = b.v.astype(np.float32); used = np.unique(s.f); s.pose = pose
        # Closed for measuring: eye sockets and mouth don't matter below the neck.
        s.nor = normals(b.v, s.f).astype(np.float32); s.tree = cKDTree(b.v[used]); s.used = used
        top = pose('Head')[1] + .06; s.id = []
        for i, (lo, hi, h) in enumerate((((-.02, -.03, -.26), (pose('hand_l')[0] + .03, top, .27), .0055), ((pose('hand_l')[0] - .05, pose('hand_l')[1] - .13 * max(1, hand), -.2), (pose('middle_04_leaf_l')[0] + .05, pose('hand_l')[1] + .08 * max(1, hand), .13 * max(1, hand)), .0032))):
            n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; d = volume(s.v, s.nor, s.f, np.array(lo, np.float32), h, n); d = whole(d, h); k = Measured.count; Measured.count += 1; Measured.keep.append(d); forge.L.set_volume(k % 16, forge.ptr(d), int(n[0]), int(n[1]), int(n[2]), forge.ptr(np.array(lo, np.float32)), ctypes.c_float(h)); s.id.append(k % 16)
            if i == 0: s.vol0 = (d, np.array(lo), h)
        # Front and back of the trunk as pictures.
        v = b.v[used]; t = v[(np.abs(v[:, 0]) < pose('upperarm_l')[0] * 1.02) & (v[:, 1] > pose('thigh_l')[1] - .3) & (v[:, 1] < pose('Head')[1])]; s.trunk = t
    count, keep = 0, []
    def at(s, p):
        """Signed distance at points (trunk, legs, arms)."""
        from scipy.ndimage import map_coordinates
        d, lo, h = s.vol0; q = (np.abs(p * [1, 0, 0]) + p * [0, 1, 1] - lo) / h; return map_coordinates(d, q[:, ::-1].T, order=1, mode='nearest')
    def ray(s, x, y, back=False):
        """z of the skin straight ahead (or behind) at x, y."""
        z = np.arange(.28, -.02, -.004) if not back else np.arange(-.3, .02, .004); p = np.stack([np.full(len(z), abs(x)), np.full(len(z), y), z], 1).astype(np.float32); d = s.at(p); i = np.argmax(d < 0); return float(z[i]) if (d < 0).any() else 0.0
    def slice(s, y):
        """Half width, half depth and middle of the trunk at a height."""
        lim = s.pose('upperarm_l')[0] * .93; t = s.trunk; d = .014
        while True:
            q = t[np.abs(t[:, 1] - y) < d]
            if len(q) > 24 or d > .2: break
            d *= 1.5
        rx = min(lim, float(np.abs(q[:, 0]).max())); zf, zb = float(np.percentile(q[:, 2], 98)), float(np.percentile(q[:, 2], 2)); return rx, (zf - zb) / 2, (zf + zb) / 2
    def round(s, axis, at, a, b):
        """Radius of a limb round the point `at` (biggest of the ring): axis 0 for arms, 1 for legs. Returns (across 1, across 2, shift 1, shift 2)."""
        v = s.body.v[s.used]; u = [1, 2] if axis == 0 else [0, 2]; d = .012
        while True:
            q = v[(np.abs(v[:, axis] - at) < d) & (v[:, 0] > 0)][:, u]; q = q[(np.abs(q - [a, b]) < .16).all(1)]
            if len(q) > 9 or d > .1: break
            d *= 1.4
        lo, hi = q.min(0), q.max(0); return (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2
    def weights(s, p):
        d, i = s.tree.query(p, k=5); k = 1 / (d + .004) ** 2; k /= k.sum(1, keepdims=True); W = (s.body.w[s.used][i] * k[..., None]).sum(1); return {n: W[:, j] for j, n in enumerate(s.body.names) if W[:, j].max() > 1e-3}
_src = None
def source():
    global _src; _src = _src or Source(); return _src
def mixed(muscle=.62, weight=0.0, female=False, belly=0.0):
    """Shape targets for a build: muscle 0–1, weight −1–1."""
    g = 'female' if female else 'male'; o = {f'macrodetails/caucasian-{g}-young': 1}; A = {'min': max(0, 1 - 2 * muscle), 'average': 1 - abs(2 * muscle - 1), 'max': max(0, 2 * muscle - 1)}; B = {'min': max(0, -weight), 'average': 1 - abs(weight), 'max': max(0, weight)}
    for a, ka in A.items():
        for b, kb in B.items():
            k = ka * kb
            if k > 1e-3: o[f'macrodetails/universal-{g}-young-{a}muscle-{b}weight'] = k; o[f'macrodetails/proportions/{g}-young-{a}muscle-{b}weight-idealproportions'] = k * .6
            if k > 1e-3 and female: o[f'breast/female-young-{a}muscle-{b}weight-averagecup-maxfirmness'] = k * .6
    return o

def shift(clay, v, **other):
    """How far each corner of a finished figure moves when the body under it has another shape."""
    from scipy.spatial import cKDTree
    a = clay.m; b = Flesh(source(), mixed(**{**dict(muscle=clay.muscle, weight=clay.fat), **{k: q for k, q in other.items() if k != 'thick'}}), clay.pose, clay.thick * other.get('thick', 1), clay.handk); u = a.used; src = a.body.v[u]; d = b.v[u] - src; mirror = np.abs(v) * [1, 0, 0] + v * [0, 1, 1]
    dist, i = cKDTree(src).query(mirror, k=6); k = 1 / (dist + .008) ** 2; k /= k.sum(1, keepdims=True); o = (d[i] * k[..., None]).sum(1); o *= np.exp(-np.maximum(0, dist[:, :1] - .06) / .14); o[:, 0] *= np.where(v[:, 0] < 0, -1, 1); o[np.abs(v[:, 0]) < 1e-4, 0] = 0; return o
