"""The head everybody wears: one mesh, a long list of ways to change it, and a painted skin.
The game bends it into every race and face (src/game/cast/heads.ts).   python3 heads.py"""
from forge import *
import flesh, gzip
from flesh import tri, normals
T_DIR = os.path.join(flesh.SRC, 'targets')
# name: (what a positive value does, what a negative value does); * = both sides.
E2 = lambda n: [f'eyes/l-{n}', f'eyes/r-{n}']; EAR = lambda n: [f'ears/l-{n}', f'ears/r-{n}']; CH = lambda n: [f'cheek/l-{n}', f'cheek/r-{n}']
pair = lambda f, n, a='incr', b='decr': ([f'{f}/{n}-{a}'], [f'{f}/{n}-{b}'])
S = dict(
    fett=pair('head', 'head-fat'), dybde=pair('head', 'head-scale-depth'), bredde=pair('head', 'head-scale-horiz'), hoyde=pair('head', 'head-scale-vert'),
    oval=(['head/head-oval'], []), rund=(['head/head-round'], []), firkant=(['head/head-square'], []), kantet=(['head/head-rectangular'], []), spiss=(['head/head-invertedtriangular'], []), bred_kjeve=(['head/head-triangular'], []), diamant=(['head/head-diamond'], []),
    panne=pair('forehead', 'forehead-scale-vert'), tinning=pair('forehead', 'forehead-temple'), panne_fram=(['forehead/forehead-trans-forward'], ['forehead/forehead-trans-backward']), pannebule=pair('forehead', 'forehead-nubian'),
    bryn_vinkel=(['eyebrows/eyebrows-angle-up'], ['eyebrows/eyebrows-angle-down']), bryn_hoyde=(['eyebrows/eyebrows-trans-up'], ['eyebrows/eyebrows-trans-down']), bryn_fram=(['eyebrows/eyebrows-trans-forward'], ['eyebrows/eyebrows-trans-backward']),
    oye=(E2('eye-scale-incr'), E2('eye-scale-decr')), oye_bredde=(E2('eye-trans-out'), E2('eye-trans-in')), oye_hoyde=(E2('eye-trans-up'), E2('eye-trans-down')), oye_krok=(E2('eye-corner2-up'), E2('eye-corner2-down')), oye_indre=(E2('eye-corner1-up'), E2('eye-corner1-down')), oye_apent=(E2('eye-height2-incr'), E2('eye-height2-decr')), oye_fold=(E2('eye-epicanthus-in'), E2('eye-epicanthus-out')), oye_pose=(E2('eye-bag-incr'), E2('eye-bag-decr')), oye_lokk=(E2('eye-eyefold-up'), E2('eye-eyefold-down')),
    nese_hoyde=pair('nose', 'nose-scale-vert'), nese_bredde=pair('nose', 'nose-scale-horiz'), nese_dybde=pair('nose', 'nose-scale-depth'), nese_kul=pair('nose', 'nose-hump'), nese_bue=(['nose/nose-curve-convex'], ['nose/nose-curve-concave']), nese_tipp=(['nose/nose-point-up'], ['nose/nose-point-down']), nese_tipp_bredde=pair('nose', 'nose-point-width'), nese_volum=pair('nose', 'nose-volume'), nesebor=pair('nose', 'nose-nostrils-width'), nese_rygg=pair('nose', 'nose-width1'), nese_midt=pair('nose', 'nose-width2'), nese_vinger=pair('nose', 'nose-width3'), nese_flat=(['nose/nose-compression-compress'], ['nose/nose-compression-uncompress']), nese_gresk=pair('nose', 'nose-greek'),
    munn_bredde=pair('mouth', 'mouth-scale-horiz'), munn_hoyde=pair('mouth', 'mouth-scale-vert'), munn_dybde=pair('mouth', 'mouth-scale-depth'), overleppe=pair('mouth', 'mouth-upperlip-volume'), underleppe=pair('mouth', 'mouth-lowerlip-volume'), smil=(['mouth/mouth-angles-up'], ['mouth/mouth-angles-down']), munn_opp=(['mouth/mouth-trans-up'], ['mouth/mouth-trans-down']), munn_fram=(['mouth/mouth-trans-forward'], ['mouth/mouth-trans-backward']), furer=(['mouth/mouth-laugh-lines-in'], ['mouth/mouth-laugh-lines-out']),
    hake_bredde=pair('chin', 'chin-width'), hake_hoyde=pair('chin', 'chin-height'), hake_fram=pair('chin', 'chin-prominent'), underbitt=pair('chin', 'chin-prognathism'), kjeve=pair('chin', 'chin-bones'), hakekloft=pair('chin', 'chin-cleft'), kjeve_ned=pair('chin', 'chin-jaw-drop'),
    kinnbein=(CH('cheek-bones-incr'), CH('cheek-bones-decr')), kinn=(CH('cheek-volume-incr'), CH('cheek-volume-decr')), kinn_inn=(CH('cheek-inner-incr'), CH('cheek-inner-decr')),
    ore=(EAR('ear-scale-incr'), EAR('ear-scale-decr')), ore_spiss=(EAR('ear-shape-pointed'), EAR('ear-shape-round')), ore_ut=(EAR('ear-wing-incr'), EAR('ear-wing-decr')), ore_rot=(EAR('ear-rot-backward'), EAR('ear-rot-forward')), ore_flipp=(EAR('ear-lobe-incr'), EAR('ear-lobe-decr')), ore_hoy=(EAR('ear-scale-vert-incr'), EAR('ear-scale-vert-decr')),
    hals=pair('neck', 'neck-scale-horiz'), hals_dybde=pair('neck', 'neck-scale-depth'), dobbelhake=pair('neck', 'neck-double'))
def build():
    src = flesh.source(); pose = Pose(); base = {'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': .5, 'macrodetails/universal-male-young-averagemuscle-averageweight': .5}
    b = flesh.Flesh(src, base, pose); H, neck = b.names.index('Head'), b.names.index('neck_01'); v = b.v; k = flesh.HEADK
    bf = [src.groups['body'][i] for i in range(len(src.groups['body']))]; low = pose('neck_01')[1] - .035
    hv = b.w[:, H] + b.w[:, neck]; keep = [q for q in bf if v[src.f[q], 1].mean() > low - .55 * abs(v[src.f[q], 0].mean()) + .02 and hv[src.f[q]].mean() > .02 and abs(v[src.f[q], 0]).max() < .125]
    # Corners by position and by place in the picture.
    key, corner, faces = {}, [], []
    for q in keep:
        c = []
        for a, u in zip(src.f[q], src.fu[q]):
            if (a, u) not in key: key[(a, u)] = len(corner); corner.append((a, u))
            c.append(key[(a, u)])
        faces.append(c)
    vi = np.array([c[0] for c in corner]); ui = np.array([c[1] for c in corner]); f = tri(faces); ul, weld = np.unique(vi, return_inverse=True)
    # The head is a little larger than life; the neck runs into the shoulders as it is.
    hw = b.w[:, H]; J = pose('Head') + [0, .03, 0]; big = lambda p: J + (p - J) * (1 + (k - 1) * hw[:, None]); A = np.zeros((len(v), 3, 3))
    for i, n in enumerate(b.names):
        if b.w[:, i].any() and n in b.M: A += b.w[:, i, None, None] * b.M[n][0][None]
    A *= (1 + (k - 1) * hw)[:, None, None]; lin = lambda d: np.einsum('nij,nj->ni', A, d * .108); P0 = big(v)
    # Eyeballs: where, how big; they follow the changes too.
    ev = [np.unique([i for q in src.groups[f'helper-{s}-eye'] for i in src.f[q]]) for s in 'lr']; HR = b.M['Head'][0] * k
    eye = [P0[e].mean(0) for e in ev]; rad = np.linalg.norm(P0[ev[0]] - eye[0], axis=1).max(); print('eye', eye[0].round(4), rad.round(4), 'corners', len(corner), 'triangles', len(f))
    def delta(d): return lin(d)[ul], [((d[e] * .108) @ HR.T).mean(0) for e in ev], (np.linalg.norm(((d[ev[0]] - d[ev[0]].mean(0)) * .108 @ HR.T + (P0[ev[0]] - eye[0])), axis=1).max() / rad - 1)
    keys = {}
    mix = lambda m: src.shape(m) - src.v; B0 = mix(base)
    fem = mix({'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-maxmuscle-averageweight': .3, 'macrodetails/universal-female-young-averagemuscle-averageweight': .7}); keys['kvinne'] = fem - B0
    for r in ('african', 'asian'): keys[r] = mix({**base, 'macrodetails/caucasian-male-young': 0, f'macrodetails/{r}-male-young': 1}) - B0
    keys['alder'] = mix({'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-averagemuscle-averageweight': 1}) - mix({'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-averageweight': 1})
    for n in ('kvinne', 'alder'): # sizes differ: keep the face where it is
        c = keys[n][ev[0]].mean(0) * [0, 1, 1] ; keys[n] = keys[n] - c
    for n, (a, c) in S.items():
        for s_, l in (('+', a), ('-', c)):
            if l: keys[n + s_] = sum(src.target(q) for q in l)
    low_ = np.clip((P0[ul, 1] - (pose('neck_01')[1] - .03)) / .05, 0, 1) # the edge under the collar never moves
    names, blobs = [], []
    for n, d in keys.items():
        q, e, er = delta(d); q = q * low_[:, None]; m = np.abs(q).max(1); hit = np.flatnonzero(m > .00018); big_ = float(np.abs(q).max()) + 1e-9; z = np.round(q[hit] / big_ * 127).astype(np.int8); gap = np.diff(hit, prepend=0); run = b''.join(bytes([255] * (g // 255) + [g % 255]) for g in gap); names.append([n, len(hit), len(run), round(big_, 6), [round(float(x), 5) for x in e[0]], round(float(er), 4)]); blobs.append(run + z.T.tobytes())
    # ---- the picture
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    uv = src.uv[ui].copy(); _, isle = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (len(uv), len(uv))), False); count = np.bincount(isle); face_ = isle[np.argmin(np.linalg.norm(P0[vi] - (eye[0] * [0, 1, 1] + [0, -.03, .06]), axis=1))]
    # The face gets nearly the whole picture; sockets and gums a strip at the bottom. Turned upright.
    q = isle == face_; m = uv[q]; m = np.stack([m[:, 1], m[:, 0]], 1); up = np.corrcoef(m[:, 1], P0[vi][q][:, 1])[0, 1] < 0; m[:, 1] = m[:, 1] if up else -m[:, 1]; right = np.corrcoef(m[:, 0], P0[vi][q][:, 0])[0, 1] > 0; m[:, 0] = m[:, 0] if right else -m[:, 0]; lo, hi = m.min(0), m.max(0); print('face island', hi - lo, 'islands', count); m = (m - lo) / (hi - lo); mid = m[np.argmin(np.linalg.norm(P0[vi][q] - (eye[0] * [0, 1, 1] + [0, -.022, .05]), axis=1))]
    # The middle of the face is drawn larger than the back of the head.
    for x in (0, 1): e_ = m[:, x] - mid[x]; far_ = np.where(e_ > 0, 1 - mid[x], mid[x]); t_ = np.abs(e_) / far_; m[:, x] = mid[x] + np.sign(e_) * far_ * (1.75 * t_ - .75 * t_ ** 1.9 if False else t_ ** .8)
    w_ = [.99, .9]; uv[q] = m * w_ + [.005, .005]
    rest = [i for i in range(len(count)) if i != face_]
    for j, i in enumerate(rest): q = isle == i; m = uv[q]; lo, hi = m.min(0), m.max(0); uv[q] = (m - lo) / (hi - lo).max() * .08 + [.01 + .095 * j, .912]
    V = P0[vi].astype(F); N = normals(P0, tri([src.f[q] for q in bf]))[vi].astype(F); size = 1024
    # Shade from a fine grid of the head itself.
    af = tri([src.f[q] for q in bf]); av = P0.astype(F); an = normals(P0, af).astype(F); g = .0022; o = np.array([-.004, 1.40, -.14], F); n = np.ceil((np.array([.16, .5, .32])) / g).astype(int); d = flesh.volume(av, an, af, o, g, n, band=.02); L.set_volume(15, ptr(d), *map(int, n), ptr(o), ctypes.c_float(g))
    c = Clay(pose); c.group('head'); SK = 0xc8936c; c.vol(15, ((-1, 1.3, -.3), (1, 1.95, .3)), 0, SK, w='Head'); P_, A_ = c.arrays(); fi, U = np.ascontiguousarray(f, np.int32), np.ascontiguousarray(uv, F); pp, nn, mk, wh = np.zeros((size, size, 3), F), np.zeros((size, size, 3), F), np.zeros((size, size), np.uint8), np.zeros((size, size), np.int32); L.raster(len(fi), ptr(fi), ptr(U), ptr(np.ascontiguousarray(V)), ptr(np.ascontiguousarray(N)), size, ptr(pp), ptr(nn), ptr(mk), ptr(wh)); ok = mk > 0
    p, q = np.ascontiguousarray(pp[ok]), nn[ok]; q = np.ascontiguousarray(q / (np.linalg.norm(q, axis=1, keepdims=True) + 1e-9)); raw = np.empty((len(p), 12), F); L.bake(ptr(P_), len(P_), ptr(A_), len(p), ptr(p), ptr(q), ptr(raw)); raw[:, 5] = 1 - (1 - raw[:, 5]) * .75; raw[:, 6] = 1 - (1 - raw[:, 6]) * .55; raw[:, 7] *= .4; raw[:, 8:11] = q; raw[:, 5] = 1 - (1 - raw[:, 5]) * .6
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    ix = distance_transform_edt(~ok, return_distances=False, return_indices=True); fill = lambda a: a[ix[0], ix[1]]; col = np.zeros((size, size, 3), F); col[ok] = paint(raw, p, dict(height=1.85)); im = (fill(col) * 255).astype(np.uint8); im = cv2.addWeighted(im, .6, cv2.edgePreservingFilter(im, flags=1, sigma_s=5, sigma_r=.12), .4, 0)
    # What is where: lips, what blushes, and how deep a line would go.
    vm = lambda ns: np.clip(sum(np.linalg.norm(lin(sum(src.target(t) for t in S[n_][0])), axis=1) for n_ in ns), 0, None); lt = [src.target('mouth/mouth-' + n) for n in ('upperlip-volume-incr', 'lowerlip-volume-incr', 'upperlip-ext-up', 'lowerlip-ext-up', 'upperlip-ext-down', 'lowerlip-ext-down', "lowerlip-height-incr")]; lip = np.max([np.linalg.norm(d_, axis=1) / np.linalg.norm(d_, axis=1).max() for d_ in lt], 0); red = np.exp(-((P0 - (P0[ev[0]].mean(0) * [0, 1, 1] + [0, -.045, .045])) ** 2 / [.02 ** 2, .02 ** 2, .03 ** 2]).sum(1)) + .8 * np.exp(-(((np.abs(P0[:, 0]) - .045) / .022) ** 2 + ((P0[:, 1] - eye[0][1] + .038) / .02) ** 2)) * (P0[:, 2] > .04) + .7 * (np.abs(P0[:, 0]) > .088)
    def tex(a):
        w = np.zeros((size, size), F); t = fi[wh[ok]]; pa = V[t]; e0, e1, e2 = pa[:, 1] - pa[:, 0], pa[:, 2] - pa[:, 0], p - pa[:, 0]; d00, d01, d11, d20, d21 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1), (e2 * e0).sum(1), (e2 * e1).sum(1); dn = d00 * d11 - d01 * d01 + 1e-20; b1, b2 = (d11 * d20 - d01 * d21) / dn, (d00 * d21 - d01 * d20) / dn; at = a[vi][t]; w[ok] = np.clip(at[:, 0] * (1 - b1 - b2) + at[:, 1] * b1 + at[:, 2] * b2, 0, 1); return fill(w)
    cav = np.zeros((size, size), F); cav[ok] = np.clip((1 - raw[:, 5]) * .8 + np.clip(-raw[:, 7] * 2.2, 0, 1) * .5, 0, 1); aux = np.stack([smooth(.3, .62, tex(lip)), np.clip(tex(red), 0, 1), fill(cav)], 2); cv2.imwrite('/tmp/shots/head_col.jpg', im[..., ::-1]); cv2.imwrite('/tmp/shots/head_aux.jpg', (aux[..., ::-1] * 255).astype(np.uint8))
    # ---- fewer triangles for people in a crowd
    import fast_simplification
    vv, ff = P0[ul].astype(F), weld[f]; low_v, low_f = fast_simplification.simplify(vv, ff.astype(np.int32), target_count=2200, agg=3); from scipy.spatial import cKDTree
    near = cKDTree(V).query(low_v)[1]; lf = near[low_f]; lf = lf[(lf[:, 0] != lf[:, 1]) & (lf[:, 1] != lf[:, 2]) & (lf[:, 0] != lf[:, 2])]
    wt = np.stack([b.w[ul][:, H], b.w[ul][:, neck]], 1); wt = np.c_[wt, 1 - wt.sum(1)]
    pos = P0[ul]; mn, sp = pos.min(0), float((pos.max(0) - pos.min(0)).max()); geo = np.round((pos - mn) / sp * 65535).astype(np.uint16).T.tobytes() + (np.round(wt * 255).astype(np.uint8)).T.tobytes() + weld.astype(np.uint16).tobytes() + np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16).T.tobytes() + f.astype(np.uint16).tobytes() + lf.astype(np.uint16).tobytes() + b''.join(blobs)
    gz = gzip.compress(geo, 9, mtime=0); c1 = cv2.imencode('.webp', im[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 88])[1].tobytes(); c2 = cv2.imencode('.webp', cv2.resize((aux[..., ::-1] * 255).astype(np.uint8), (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])[1].tobytes()
    head = dict(nv=len(ul), nc=len(vi), nt=len(f), nl=len(lf), lo=[round(float(x), 5) for x in mn], span=round(sp, 6), joint=[round(float(x), 5) for x in pose('Head')], neck=[round(float(x), 5) for x in pose('neck_01')], eye=[round(float(x), 5) for x in eye[0]], eyer=round(float(rad), 5), keys=names, geo=len(gz), col=len(c1), aux=len(c2), skin=SK); h = json.dumps(head, separators=(',', ':')).encode(); open(os.path.join(ROOT, 'public', 'figures', 'hoder.fig'), 'wb').write(struct.pack('<I', len(h)) + h + gz + c1 + c2); print('kB', len(h) // 1024, len(gz) // 1024, len(c1) // 1024, len(c2) // 1024, 'keys', len(names), 'low', len(lf))
if __name__ == '__main__': build()
