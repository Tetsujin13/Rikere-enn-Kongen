"""Bodies, faces and gear out of clay. Units are metres in the rest pose (arms straight out, facing +z)."""
from forge import *
PI = math.pi
DEEPER = .62
HEADW = 'Head'
def lerp(a, b, t): return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t
def sm(a, b, x): return smooth(a, b, np.asarray(x, float))
def curve(p, n=3):
    """A smooth line through the given points."""
    p = [np.asarray(q, float) for q in p]; o = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for q in range(n): t = q / n; o.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return [(max(.0008, q[0]), q[1]) for q in o] + [tuple(p[-1])]
CLOTH = (1, .0016, 34); SOFT = (1, .0028, 16); LEATHER_R = (1, .0014, 70); FUR = (2, .010, 46, .16); HAIR = (2, .0042, 72, .10); WOOD = (2, .0030, 60, .12); DENT = (1, .0016, 22); STONE = (7, .005, 11); BARK = (2, .006, 34, .12); TWIG = (2, .0022, 60, .1)

class Human(Clay):
    def __init__(s, build=None, bulk=1.0, chest=1.0, belly=0.0, waist=1.0, female=False, arm=1.0, leg=1.0, head=1.12, **kw):
        super().__init__(Pose(**(build or {}))); s.bulk, s.chest, s.belly, s.waist, s.female, s.armk, s.legk = bulk, chest, belly, waist, female, arm, leg; s.r = .104 * head; s.x = Clay(s.pose, mirror=False)
        J = s.j; s.sh, s.el, s.ha, s.th, s.kn, s.an, s.ba = (J(n + '_l') for n in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')); s.pel, s.s1, s.s2, s.s3, s.nk, s.hd = (J(n) for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'))
        s.c = s.hd + v3(0, s.r * .92, .012 + s.r * .05); s.torsoW = None
    # ---- weights along the trunk, by height
    def trunk(s, p):
        y = p[:, 1]; ys = [s.pel[1] - .05, s.s1[1], s.s2[1], s.s3[1], s.nk[1] - .01, s.hd[1] + .01]; bs = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']; o = {}
        for i, b in enumerate(bs):
            k = np.ones(len(y), F)
            if i: k *= np.clip((y - ys[i - 1]) / (ys[i] - ys[i - 1]), 0, 1)
            if i < len(bs) - 1: k *= np.clip((ys[i + 1] - y) / (ys[i + 1] - ys[i]), 0, 1)
            o[b] = k
        # Cloth and muscle over the shoulder follow the arm.
        a = sm(s.sh[0] * .62, s.sh[0] * 1.15, p[:, 0]) * (y > s.s3[1] - .02); [o.__setitem__(b, o[b] * (1 - a)) for b in o]; o['clavicle_l'] = a * (1 - sm(s.sh[0] * .9, s.sh[0] * 1.25, p[:, 0])); o['upperarm_l'] = a - o['clavicle_l']; return o
    def skirtw(s, p, top=None, side=.07, hold=.86):
        """A hanging skirt: held by the hips, swung by the legs."""
        top = top or s.pel[1] + .02; y = p[:, 1]; k = sm(top, s.kn[1] + .08, y) * hold; side = sm(-side, side, p[:, 0]); low = sm(s.kn[1] + .06, s.an[1] + .1, y) * .5
        return {'pelvis': 1 - k, 'thigh_l': k * side * (1 - low), 'calf_l': k * side * low, 'thigh_r': k * (1 - side) * (1 - low), 'calf_r': k * (1 - side) * low}
    def tabw(s, p, nm):
        """A loose strip on its own joints."""
        y = p[:, 1]; b = ['pelvis'] + [f'{nm}_{i}' for i in range(1, 5)]; ys = [s.j(q)[1] for q in b[1:]]; at = [ys[0] + .02] + [ys[0] - .05] + ys[1:]; o = {}
        for i in range(5):
            k = np.ones(len(y), F)
            if i: k *= np.clip((at[i - 1] - y) / (at[i - 1] - at[i]), 0, 1)
            if i < 4: k *= np.clip((y - at[i + 1]) / (at[i] - at[i + 1]), 0, 1)
            o[b[i]] = k
        return o
    def capew(s, p):
        # Hangs on its own chain of joints, which the game swings.
        y = p[:, 1]; ys = [s.j('cape_%d' % i)[1] for i in range(1, 6)]; o = {}; b = ['spine_03'] + ['cape_%d' % i for i in range(1, 6)]; at = [ys[0] + .05] + [ys[0] - .06] + ys[1:]
        for i in range(6):
            k = np.ones(len(y), F)
            if i: k *= np.clip((at[i - 1] - y) / (at[i - 1] - at[i]), 0, 1)
            if i < 5: k *= np.clip((y - at[i + 1]) / (at[i] - at[i + 1]), 0, 1)
            o[b[i]] = k
        return o
    # ---------------------------------------------------------------- the body itself
    def rings(s, grow=0.0, lo=None, hi=None, folds=0.0):
        """The trunk as rings; clothes use the same ones, a little larger."""
        b, ch, be = s.bulk, s.chest, s.belly; hip = s.th[0] + .078 * b * s.legk; sh = s.sh[0]; w = s.waist * (.86 if s.female else 1); g = grow
        R = [(s.pel[1] - .13, hip * .74, .098 * b, -.012), (s.pel[1] - .03, hip * (1.06 if s.female else .98), .125 * b, -.014), (s.s1[1] + .01, (hip * .9 * w + be * .05), .112 * b * w + be * .085, .004 + be * .055), (s.s2[1] + .015, hip * .5 * w + sh * .43 + be * .03, .115 * b * w + be * .07, .008 + be * .045),
             (s.s3[1] - .02, sh * .87, .138 * b * ch, .01 + be * .012), (s.s3[1] + .07, sh * .93, .142 * b * ch, .002), (s.nk[1] - .055, sh * .76, .112 * b, -.012), (s.nk[1] - .012, sh * .42, .082 * b, -.026), (s.nk[1] + .03, .068 * b ** .5, .07 * b ** .5, -.026)]
        out = [(y, rx + g, rz + g, 0, cz, folds, 2.35) for y, rx, rz, cz in R]
        if lo is not None: out = [q for q in out if q[0] > lo + .02]; out = [s._at(R, lo, g, folds)] + out
        if hi is not None: out = [q for q in out if q[0] < hi - .02] + [s._at(R, hi, g, folds)]
        return out
    def _at(s, R, y, g, folds=0):
        ys = [q[0] for q in R]; return (y, *(float(np.interp(y, ys, [q[i] for q in R])) + (g if i < 3 else 0) for i in (1, 2)), 0, float(np.interp(y, ys, [q[3] for q in R])), folds, 2.35)
    def at_y(s, y, g=0): q = s._at([(a[0], a[1], a[2], a[4]) for a in s.rings()], y, g); return q[1], q[2], q[4]
    def front(s, x, y, g=0.0):
        rx, rz, cz = s.at_y(y, g); return v3(x, y, cz + rz * math.sqrt(max(.02, 1 - min(1, abs(x) / rx) ** 2.35)))
    def back(s, x, y, g=0.0):
        rx, rz, cz = s.at_y(y, g); return v3(x, y, cz - rz * math.sqrt(max(.02, 1 - min(1, abs(x) / rx) ** 2.35)))
    def torso(s, skin, bare=True):
        s.group('skin', .035); b = s.bulk; s.loft(s.rings(), c=(tone(skin, .92), skin), w=s.trunk, rnd=.02)
        y3, z = s.s3[1], .11 * b * s.chest
        if s.female:
            for q in (1,): s.ell((s.sh[0] * .42, y3 + .012, .098 * b), (.07 * b, .068 * b, .07 * b), skin, w='spine_03', k=.03)
        else:
            s.ell((s.sh[0] * .45, y3 + .045, .088 * b * s.chest), (s.sh[0] * .5, .075 * b, .062 * b), skin, R=rot(-.15, .22, -.12), w='spine_03', k=.022)
        if bare:
            for i, y in enumerate((s.s2[1] + .055, s.s2[1] - .005, s.s1[1] + .035)): s.ell((.034 * b, y, s.front(.03, y)[2] - .012), (.034 * b, .027, .02), skin, w=s.trunk, k=.014) if s.belly < .3 else None
            s.ell((s.sh[0] * .55, y3 - .03, -.085 * b), (.09 * b, .13, .05 * b), skin, w='spine_03', k=.03); s.cone((.03, s.nk[1] - .03, .06 * b), (s.sh[0] * .85, s.nk[1] - .025, .02), .012, c=skin, w=s.trunk, k=.02)
        s.cone((s.sh[0] * .25, s.nk[1] + .012, -.045), (s.sh[0] * .95, s.sh[1] + .035 * b, -.05), .042 * b, .045 * b, skin, w=s.trunk, k=.05)
        s.cone(s.nk + v3(0, -.03, .0), s.hd + v3(0, .045, .008), .058 * b ** .6 * (.88 if s.female else 1.08), .054 * b ** .6 * (.86 if s.female else 1.05), tone(skin, .86), w=[(0, 'neck_01'), (1, 'Head')], k=.03); return s
    def arm(s, skin, hand=None, thumb=True):
        b = s.bulk * s.armk; sh, el, ha = s.sh, s.el, s.ha; s.group('arm', .03); U, W_ = 'upperarm_l', 'lowerarm_l'; f = .84 if s.female else 1
        s.ell(sh + v3(.012, .008, 0), (.075 * b * f, .068 * b * f, .075 * b * f), skin, w={'upperarm_l': .75, 'clavicle_l': .25}, k=.04); s.cone(sh, el, .056 * b * f, .043 * b * f, skin, w=U); s.ell(lerp(sh, el, .48) + v3(0, .018 * b, .012), (.085, .036 * b * f, .038 * b * f), skin, w=U, k=.03); s.ell(lerp(sh, el, .52) + v3(0, -.016 * b, -.014), (.09, .034 * b * f, .036 * b * f), skin, w=U, k=.03)
        s.cone(el, ha, .043 * b * f, .031 * b * f, skin, w=W_); s.ell(lerp(el, ha, .27), (.085, .046 * b * f, .05 * b * f), skin, w=W_, k=.03); s.hand(hand or skin, b * (.86 if s.female else 1.02)); return s
    def hand(s, c, b=1.0, nails=True):
        J = s.j; s.group('hand', .012); ha = s.ha; m = J('middle_01_l'); r = .0165 * b ** .5 * s.pose.build['hands']; kn = [J(f + '_01_l') for f in ('index', 'middle', 'ring', 'pinky')]
        s.cone(ha + v3(-.02, 0, 0), ha + v3(.01, 0, 0), .031 * b, .034 * b, c, w='hand_l', k=.03); s.box(lerp(ha, m, .58) + v3(0, -.002, -.004), ((m[0] - ha[0]) * .46, .019 * b, .044 * b ** .5 * s.pose.build['hands']), c, r=.018, w='hand_l', k=.03); s.ell(lerp(ha, J('thumb_01_l'), .8) + v3(.012, -.012, 0), (.034 * b, .02 * b, .022 * b), c, w={'hand_l': .6, 'thumb_01_l': .4}, k=.02)
        for f, q in (('index', 1.0), ('middle', 1.06), ('ring', 1.0), ('pinky', .86), ('thumb', 1.12)):
            p = [J(f'{f}_0{i}_l') for i in (1, 2, 3)] + [J(f + '_04_leaf_l')]; names = [f'{f}_0{i}_l' for i in (1, 2, 3)]
            for i in range(3): s.cone(p[i], p[i + 1], r * q * (1.05 - .08 * i), r * q * (.98 - .1 * i), (c, tone(c, 1.06)), w=names[i], k=.006)
            if f != 'thumb': s.ell(p[0] + v3(0, .009 * b, 0), r * 1.02 * q, tone(c, 1.08), w='hand_l', k=.012)
        return s
    def legs(s, skin, foot=True):
        b = s.bulk * s.legk; th, kn, an, ba = s.th, s.kn, s.an, s.ba; s.group('leg', .035); T_, C_ = 'thigh_l', 'calf_l'; o = v3(.012 * b, 0, .012)
        s.ell(th + v3(.012, -.05, -.03), (.08 * b, .085, .08 * b), skin, w={'pelvis': .5, T_: .5}, k=.05); s.cone(th + v3(.005, -.02, 0), kn + v3(0, .03, .004), .087 * b, .054 * b, skin, w=[(0, {'pelvis': .35, T_: .65}), (.25, T_), (1, T_)]); s.ell(lerp(th, kn, .42) + o, (.075 * b, .15, .072 * b), skin, w=T_, k=.04); s.ell(kn + v3(0, .0, .03), (.043 * b, .05, .034 * b), skin, w={T_: .5, C_: .5}, k=.03)
        s.cone(kn, an + v3(0, .03, 0), .05 * b, .034 * b, skin, w=C_); s.ell(lerp(kn, an, .3) + v3(.004, 0, -.028), (.05 * b, .11, .05 * b), skin, w=C_, k=.04)
        if foot: s.foot(skin, b)
        return s
    def foot(s, c, b=1.0):
        an, ba = s.an, s.ba; s.group('foot', .025); s.cone(an + v3(0, .02, -.005), an + v3(0, -.035, -.025), .036 * b, .036 * b, c, w='foot_l'); s.cone(an + v3(0, -.01, .02), ba + v3(0, .02, .02), .036 * b, .03 * b, c, w=[(0, 'foot_l'), (1, 'foot_l')])
        for i in range(4): s.cone(ba + v3((i - 1.6) * .021 * b, .008, .02), ba + v3((i - 1.6) * .024 * b, .003, .075 - .009 * i), .0165 * b, .014 * b, c, w='ball_l', k=.006)
        return s
    # ---------------------------------------------------------------- faces
    def head(s, skin, eye=0x4a7aa8, brow=0x4a3020, jaw=.5, nose=.5, cheeks=.4, brows=.4, lips=None, ears='person', glow=0, age=0.0, stubble=None, sclera=0xe9e2d6, tusks=0, scar=False, lid=.0, mouth=True, wide=1.0):
        r, c = s.r, s.c; fe = s.female; s.group('head', .3 * r); s.defw = HEADW; B = T(c, None, r); old = s.base; s.base = old @ B; U = r # shapes below in head units
        dark = tone(skin, .8); red = np.clip(rgb(skin) * (F([1.04, .95, .935]) if fe else F([1.05, .92, .9])), 0, 1); K = lambda q: q * r
        s.ell((0, .24, -.14), (.80 * wide, .84, .96), skin); s.ell((0, -.16, .22), ((.555 if fe else .6) * wide, .8, .66), skin, k=K(.25)); s.ell((0, -.56 - .05 * jaw, .32), (((.31 if fe else .37) + .2 * jaw) * wide, .36, .46), (mixc(dark, skin, .5), skin), k=K(.25)); s.ell((0, -.84 - .06 * jaw, .54), (.15 + .1 * jaw, .15, .16), skin, k=K(.2))
        if jaw > .3: s.ell((.42 * wide, -.5, .1), (.13 + .1 * jaw, .26, .3), skin, k=K(.2))
        s.ell((.46 * wide, -.09, .53), (.17 + .05 * cheeks, .12 + .03 * cheeks, .2), red, k=K(.18)); s.cone((.04, .2, .86), (.5 * wide, .2, .6), .045 + .06 * brows, .04 + .05 * brows, skin, k=K(.14)) if not fe else None
        s.cut(s.ell, (.3 * wide, .0, .95), (.2, .12, .16), tone(skin, .92), k=K(.14), carvepaint=True); n = nose
        s.cone((0, .14, .84), (0, -.2, 1.0 + .16 * n), .075, .085 + .05 * n, skin, k=K(.12)); s.ell((0, -.23, 1.0 + .17 * n), (.1 + .05 * n, .09 + .04 * n, .1 + .04 * n), red, k=K(.06)); s.ell((.1 + .03 * n, -.26, .95 + .06 * n), (.06 + .03 * n, .055, .08), red, k=K(.06)); s.cut(s.ell, (.06 + .02 * n, -.325, .97 + .09 * n), (.035, .03, .05), tone(skin, .35), k=K(.03), carvepaint=True)
        if mouth:
            lp = lips if lips is not None else np.clip(rgb(skin) * F([1.05, .74, .72]), 0, 1); full = .042 if fe else .03; s.ell((0, -.5, .74), (.25, .19, .22), skin, k=K(.2)); m = .175 if fe else .21; s.tube([(m, -.487, .82), (.09, -.475, .93), (0, -.488, .955)], [.012, full, full * .9], lp, k=K(.03)); s.tube([(m - .02, -.515, .83), (.08, -.565, .92), (0, -.572, .94)], [.012, full * 1.1, full * 1.2], lp, k=K(.03)); s.cut(s.tube, [(m, -.498, .88), (.09, -.52, .985), (0, -.525, 1.005)], [.004, .009, .01], np.clip(rgb(skin) * F([.5, .34, .32]), 0, 1), k=K(.02), carvepaint=True)
        # Lids first, then the eye itself behind them.
        up = tone(skin, .82 if not fe else .74); s.tube([(.13, .02, .84), (.3 * wide, .12 - lid, .885), (.47 * wide, .05 if fe else .03, .74)], [.024 if fe else .03, .036 if fe else .046, .024 if fe else .03], up, k=K(.05)); s.tube([(.14, -.03, .835), (.3 * wide, -.09 + lid * .4, .862), (.47 * wide, .005, .74)], [.014, .02, .016], tone(skin, .93), k=K(.06))
        if fe: s.group('lash', .0); s.tube([(.14, .012, .885), (.3 * wide, .082 - lid, .935), (.51 * wide, .085, .76)], [.007, .015, .009], 0x20161c, w=HEADW)
        s.group('eyes', 0); e = v3(.295 * wide, .008, .7); s.ell(e, .18, sclera, glow=glow, w=HEADW); g = max(glow, .0)
        s.paint('eyes', s.ell, e + v3(-.012, 0, .165), (.082, .086, .05), (tone(eye, 1.35), tone(eye, .7)), soft=.012 * r, glow=max(.12, glow)); s.paint('eyes', s.ell, e + v3(-.012, 0, .18), (.038, .042, .05), 0x08060c, soft=.01 * r) if not glow else None; s.paint('eyes', s.ell, e + v3(.022, .04, .17), (.02, .02, .05), 0xffffff, soft=.008 * r, glow=.6, mir=True) if not glow else None
        if brow is not None: s.group('brow', .004); s.tube([(.1, .225 - .035 * brows, .925), (.3 * wide, .30 - .05 * brows, .90), (.53 * wide, .22, .68)], [.036 if not fe else .02, .044 if not fe else .024, .012], brow, relief=(2, .02 * r, 14, .3), w=HEADW, k=K(.03))
        s.group('head')
        if stubble is not None: s.paint('head', s.ell, (0, -.66, .42), (.66, .42, .66), lerp(rgb(skin), rgb(stubble), .45), soft=.25 * r)
        for q in range(int(age * 4)): s.cut(s.tube, [(.12, .36 + q * .09, .86 - q * .05), (0, .34 + q * .09, .9 - q * .05)], [.008, .012], dark, k=K(.03))
        if age > .3: s.cut(s.tube, [(.17, -.22, .92), (.28, -.42, .82), (.3, -.56, .72)], [.01, .018, .008], dark, k=K(.05))
        s.paint('head', s.ell, (.42 * wide, -.2, .7), (.16, .13, .3), np.clip(rgb(skin) * F([1.06, .88, .86]), 0, 1), soft=.16 * r)
        if scar: s.x.base = B; s.x.groups.setdefault('scar', 0); s.x.base = np.eye(4)
        if ears == 'person': s.group('ear', K(.05)); s.ell((.78 * wide, -.02, -.04), (.07, .2, .13), skin, R=rot(0, .35, -.12), w=HEADW); s.torus((.83 * wide, .0, -.05), .13, .035, red, R=rot(0, .35, PI / 2 - .12) @ rot(0, 0, 0), w=HEADW); s.cut(s.ell, (.87 * wide, -.02, .0), (.05, .1, .07), dark, k=K(.04), carvepaint=True)
        if ears == 'long':
            s.group('ear', K(.05)); s.tube([(.68 * wide, -.02, .0), (1.05, .14, -.12), (1.5, .3, -.36), (1.95, .42, -.62)], [.13, .16, .11, .02], (red, skin), flat=.45, ref=(0, .3, 1), k=K(.06), w=HEADW); s.cut(s.tube, [(.8, .02, .08), (1.1, .14, -.03), (1.5, .29, -.27)], [.05, .075, .03], tone(red, .72), k=K(.05), carvepaint=True)
        if tusks: s.group('tusk', 0); s.tube([(.2, -.6, .86), (.24, -.5 + .06 * tusks, 1.0), (.23, -.36 + .2 * tusks, .98)], [.055, .05, .012], (0xc9b88c, 0xf2e8cc), w=HEADW)
        s.base = old; s.defw = None; return s
    def skull(s, bone=0xd9cba4, eye=0x6fffb8, jawdrop=.0):
        r, c = s.r, s.c; s.group('head', .16 * r); old = s.base; s.base = old @ T(c, None, r); s.defw = HEADW; K = lambda q: q * r; dk = tone(bone, .3); R1 = (1, .014 * r, 5)
        s.ell((0, .26, -.12), (.82, .82, .96), (tone(bone, .85), bone), relief=R1); s.ell((0, -.12, .42), (.56, .5, .46), bone, k=K(.2)); s.ell((.5, -.1, .46), (.2, .13, .26), bone, k=K(.12)); s.cone((.1, .24, .82), (.52, .22, .56), .1, .08, tone(bone, 1.05), k=K(.1)); s.box((0, -.42, .6), (.32, .14, .24), bone, r=.08, k=K(.12)); s.cone((0, .08, .82), (0, -.08, .93), .06, .07, bone, k=K(.06))
        s.cut(s.ell, (.3, -.0, .86), (.22, .19, .3), dk, R=rot(0, 0, -.2), k=K(.05), carvepaint=True); s.cut(s.ell, (.05, -.24, .92), (.07, .12, .2), dk, R=rot(0, 0, .3), k=K(.03), carvepaint=True); s.cut(s.ell, (.62, -.32, .3), (.12, .16, .3), dk, k=K(.06), carvepaint=True)
        d = jawdrop; s.group('jaw', .08 * r); s.tube([(.6, -.18, -.02), (.56, -.62 - d, .12), (.3, -.86 - d, .58), (0, -.9 - d, .74)], [.09, .11, .11, .12], bone, k=K(.08)); s.group('teeth', 0)
        for i in range(4): s.box((.05 + i * .085, -.6, .84 - .035 * i * i * .5), (.036, .075, .05), 0xefe4c4, r=.02); s.box((.05 + i * .085, -.76 - d, .8 - .03 * i * i * .5), (.034, .06, .05), 0xe4d6b0, r=.02)
        s.group('eyes', 0); s.ell((.3, -.01, .6), .1, eye, glow=1); s.base = old; s.defw = None; return s
    def curl(s, pts, rs, c, long=False, **o):
        """One lock of hair, given in head units; long ones rest on the shoulders."""
        r, C = s.r, s.c; P = [C + np.array(p) * r for p in pts]; w = [HEADW] * len(P)
        if long: w = [HEADW if p[1] > s.nk[1] + .03 else {'spine_03': 1.0} if p[1] < s.nk[1] - .06 else {'Head': .3, 'spine_03': .7} for p in P]
        c2 = c if isinstance(c, tuple) else (tone(c, 1.12), tone(c, .8)); s.tube(P, [q * r for q in rs], c2, w=w, relief=(2, .022 * r, 7.5 / r, .1), k=o.pop('k', .05 * r), **o)
    def cap(s, c, y=.0, front=.35, grow=1.0):
        """Hair close to the skull."""
        s.group('hair', .06 * s.r); r, C = s.r, s.c; old = s.base; s.base = old @ T(C, None, r); s.ell((0, .3, -.16), np.array((.87, .85, 1.0)) * grow, (tone(c, .8), tone(c, 1.1)), w=HEADW, relief=(2, .034 * r, 9, .06)); s.cut(s.ell, (0, -.35 + y, .95), (.72, .78, .72 + front * .1), c, k=.08 * r); s.cut(s.box, (0, -1.35 + y, 0), (1.2, .85, 1.3), c, k=.05 * r); s.base = old
    def hair(s, style, c):
        q = np.random.default_rng(7); cu = s.curl
        if style in ('short', 'swept', 'long', 'bob', 'braids', 'tail', 'wild'): s.cap(c, .0 if style != 'bob' else .1)
        if style in ('short', 'swept'):
            for x, z, l, t in ((.1, .72, .5, .3), (.34, .62, .5, .5), (.55, .4, .45, .8), (.7, .05, .42, 1.1), (.15, .35, .5, .1), (.42, .2, .5, .5), (.2, -.2, .5, .1), (.5, -.35, .5, .6), (.12, -.7, .5, .1), (.45, -.75, .5, .4)):
                Y = lambda x, z: .3 + .86 * math.sqrt(max(.03, 1 - min(.97, (x / .9) ** 2 + ((z + .16) / 1.02) ** 2))); up = .09 if style == 'swept' else .15; cu([(x, Y(x, z) - .08, z + .04), (x + .05 * t, Y(x, z - .2) + up, z - .2), (x + .12 * t, Y(x, z - .5) + up, z - .5), (x + .2 * t, Y(x, z - .75) + up * 1.6, z - .5 - l * .75)], [.15, .19, .16, .02], c)
            cu([(.06, 1.02, .6), (.2, 1.16, .74), (.42, 1.0, .82)], [.16, .13, .02], c, mir=False); cu([(.77, .1, .2), (.8, -.2, .18), (.74, -.42, .2)], [.1, .08, .02], c)
        if style in ('long', 'wild'):
            for i in range(9):
                a = .75 + i / 8 * (PI - .75); x, z = math.sin(a) * .8, math.cos(a) * .9 - .12; w = .12 * math.sin(i * 2.1) * (2 if style == 'wild' else 1); cu([(x * .75, .75, z * .75), (x * 1.08, .15, z), (x * 1.18 + w, -.8, z - .1), (x * 1.3, -1.6 + .2 * math.sin(i * 1.7), z - .28), (x * 1.22 + w, -2.2 + .35 * math.sin(i * 2.7), z - .36)], [.18, .24, .23, .18, .03], c, long=True)
            for x0 in (.12, .36): cu([(x0, 1.02, .42), (x0 + .28, .72, .72), (.74, .15, .5), (.84, -.4, .36)], [.14, .15, .14, .04], c)
        if style == 'bob':
            for i in range(10): a = .55 + i / 9 * (PI - .55); x, z = math.sin(a) * .84, math.cos(a) * .94 - .1; cu([(x * .6, .92, z * .6), (x * 1.06, .3, z), (x * 1.14, -.35, z), (x * .95, -.86, z * .92 + .06)], [.18, .22, .22, .05], c)
            for x0, x1 in ((.0, .3), (.22, .52), (.42, .72)): cu([(x0, 1.04, .5), (x1 * .8, .72, .86), (x1, .34, .86 - x1 * .35)], [.16, .15, .04], c)
        if style == 'braids':
            for i in range(9): f = i / 8; cu([(.66 + .12 * f, .1 - 2.0 * f, .1 + .5 * f - .25 * f * f), (.66 + .12 * f + .05, .0 - 2.0 * f - .13, .13 + .5 * f - .25 * f * f)], [.15 - .04 * f, .13 - .04 * f], c, long=True, k=.01)
            for i in range(6): a = 1.9 + i * .24; x, z = math.sin(a) * .8, math.cos(a) * .9 - .1; cu([(x, .3, z), (x * 1.12, -.6, z - .05), (x * 1.1, -1.35, z - .22)], [.2, .2, .04], c, long=True)
            s.group('bead', 0); s.torus(s.c + v3(.80, -1.72, .33) * s.r, .1 * s.r, .05 * s.r, 0xe0b060, metal=1, w='spine_03')
        if style == 'tail':
            s.group('hair', .06 * s.r); cu([(0, .85, -.75), (0, 1.0, -1.15), (0, .45, -1.5), (0, -.5, -1.45), (.0, -1.35, -1.3), (.05, -1.85, -1.2)], [.2, .26, .3, .27, .19, .02], c, long=True, mir=False); cu([(0, .9, -.9), (.2, .6, -1.35), (.24, -.3, -1.42), (.16, -1.2, -1.3)], [.16, .2, .18, .03], c, long=True)
            for x0, x1 in ((.02, .32), (.28, .62)): cu([(x0, 1.06, .45), (x1 * .8, .8, .8), (x1 + .08, .34, .74 - x1 * .3), (x1 + .16, -.2, .66 - x1 * .3)], [.14, .13, .09, .02], c)
            s.group('tie', 0); s.torus(s.c + v3(0, .93, -.93) * s.r, .2 * s.r, .07 * s.r, 0xb04a3a, R=rot(1.0, 0, 0), w=HEADW)
        if style == 'mohawk':
            s.group('hair', .05 * s.r)
            for i in range(9): z = .75 - i * .21; y = .3 + .85 * math.sqrt(max(.03, 1 - ((z + .16) / 1.02) ** 2)); cu([(0, y - .1, z), (0, y + .34, z - .1), (0, y + .52 + .1 * (i % 2), z - .42)], [.17, .15, .03], c, mir=False)
        if style == 'topknot':
            s.cap(c, .02); s.group('hair'); cu([(0, 1.0, -.4), (0, 1.38, -.55), (0, 1.42, -.9), (0, .9, -1.35), (0, .0, -1.4)], [.16, .22, .2, .17, .03], c, mir=False); s.group('tie', 0); s.torus(s.c + v3(0, 1.17, -.46) * s.r, .16 * s.r, .06 * s.r, 0xd0a040, R=rot(-.3), metal=1, w=HEADW)
            for i in range(5): a = 1.2 + i * .42; x, z = math.sin(a) * .82, math.cos(a) * .92 - .1; cu([(x, .15, z), (x * .75, .8, z * .8 - .05), (0.02, 1.1, -.4)], [.1, .13, .1], c)
    def beard(s, c, kind='full'):
        s.group('beard', .05 * s.r); cu = s.curl; L_ = dict(short=.35, full=.75, long=1.5, braid=1.1)[kind]
        for x, z, l in ((.02, .74, 1.0), (.2, .68, .95), (.38, .5, .8), (.52, .26, .6), (.6, .04, .35)): cu([(x * 1.05, -.52 + x * .2, z + .12), (x * 1.08, -.86, z + .16), (x * .8, -.9 - L_ * l * .5, z + .14), (x * .45, -.9 - L_ * l, z + .02)], [.13, .17, .14, .02], c, long=kind == 'long')
        cu([(.03, -.4, 1.02), (.2, -.44, .98), (.36, -.62, .84), (.42, -.86, .74)], [.07, .09, .08, .015], tone(c, 1.1)); cu([(0, -.72, .84), (0, -1.0, .9)], [.1, .12], c, mir=False)
        if kind == 'braid':
            for i in range(5): cu([(0, -1.0 - i * .2, .82 - i * .03), (0, -1.16 - i * .2, .8 - i * .03)], [.17 - .02 * i, .14 - .02 * i], c, mir=False, k=.004)
            s.group('bead', 0); s.torus(s.c + v3(0, -1.9, .68) * s.r, .1 * s.r, .05 * s.r, 0xe0b060, metal=1, w=HEADW)
    # ---------------------------------------------------------------- clothes
    def tunic(s, c, lo=None, hi=None, grow=.012, folds=.02, neck=None, w=None, name='tunic', relief=CLOTH, **o):
        s.group(name, .02); lo = lo if lo is not None else s.pel[1] - .06; hi = hi if hi is not None else s.nk[1] - .005; s.loft(s.rings(grow, lo, hi, folds), c=(tone(c, .78), c), w=w or s.trunk, folds=11, relief=relief, rnd=.012, **o)
        if s.female: s.ell((s.sh[0] * .42, s.s3[1] + .012, .1 * s.bulk), np.ones(3) * (.07 * s.bulk + grow), c, w='spine_03', k=.035, relief=relief)
        else: s.ell((s.sh[0] * .45, s.s3[1] + .045, .088 * s.bulk * s.chest), (s.sh[0] * .5 + grow, .075 * s.bulk + grow, .062 * s.bulk + grow), c, R=rot(-.15, .22, -.12), w='spine_03', k=.03, relief=relief)
        s.cone((s.sh[0] * .3, s.nk[1] - .0, -.045), (s.sh[0] * .95, s.sh[1] + .035 * s.bulk, -.05), .045 * s.bulk + grow, .05 * s.bulk + grow, c, w=s.trunk, k=.05); return s
    def sleeve(s, c, to=.9, flare=0.0, cuff=None, puff=0.0, name='sleeve', relief=CLOTH):
        """to: 0 at the shoulder, 1 at the elbow, 2 at the wrist."""
        b = s.bulk * s.armk * (.86 if s.female else 1); s.group(name, .03); at = T(s.sh, frame((1, 0, 0))); ua, la = s.el[0] - s.sh[0], s.ha[0] - s.el[0]; pos = lambda t: ua * t if t < 1 else ua + la * (t - 1)
        rad = lambda t: float(np.interp(t, [0, .5, 1, 1.35, 2], [.078, .07, .056, .058, .045])) * b + .012 + puff * .03 * math.sin(PI * min(1, t / 1.1)) + flare * .075 * float(sm(1.05, 2, t)); W = [(0, {'clavicle_l': .35, 'upperarm_l': .65}), (min(.9, .18 / max(to, .2)), 'upperarm_l')]
        if to > 1.05: W += [(.93 / to, 'upperarm_l'), (1.1 / to, 'lowerarm_l'), (1, 'lowerarm_l')]
        else: W += [(1, 'upperarm_l')]
        rg = [(pos(t) - (.03 if t == 0 else 0), rad(t), rad(t) * (1.04 + flare * .2 * t), 0, 0, .035 if t > .2 else .01) for t in (0, .25, .5, .75, .95, 1.05, 1.25, 1.5, 1.75, 2) if t < to - .04] + [(pos(to), rad(to), rad(to) * (1.04 + flare * .2 * to), 0, -flare * .035, .05)]
        s.loft(rg, at, c=(c, tone(c, .8)), w=W, folds=6, relief=relief, rnd=.01, k=.03)
        if to > 1: s.ell(s.el + v3(0, 0, -.01), (.05, .055 * b + .012, .058 * b + .012), c, w={'upperarm_l': .5, 'lowerarm_l': .5}, k=.03, relief=relief)
        if cuff is not None:
            s.group(name + 'cuff', .0); x = s.sh[0] + pos(to); R = rad(to); s.cyl((x - .035, s.sh[1], s.sh[2] + flare * .035 * -1), (x + .004, s.sh[1], s.sh[2] - flare * .035), R + .004, R + .007, (tone(cuff, .9), cuff), rnd=.006, sz=1.04 + flare * .2 * to, w='lowerarm_l' if to > 1 else 'upperarm_l', metal=0)
        if flare > .3: # a wide sleeve is hollow, and lined
            o = v3(s.sh[0] + pos(to), s.sh[1], s.sh[2] - flare * .035); sz = 1.04 + flare * .2 * to; q = rad(to)
            for g in (name, name + 'cuff'):
                if g in s.groups: s.group(g); s.cut(s.cone, o + v3(.05, 0, 0), o - v3(.2, 0, 0), q * .78, .03, tone(cuff if cuff is not None else c, .34), flat=sz, ref=(0, 0, 1), k=.004, carvepaint=True)
        return s
    def trousers(s, c, to=None, grow=.012, relief=CLOTH, puff=0.0):
        b = s.bulk * s.legk; s.group('trousers', .03); th, kn, an = s.th, s.kn, s.an; to = to if to is not None else an[1] + .08; g = grow
        s.loft([(s.pel[1] - .14, s.th[0] + .055 * b, .1 * b + g, 0, -.012), (s.pel[1] - .02, s.th[0] + .078 * b + g, .128 * b + g, 0, -.014), (s.pel[1] + .05, (s.th[0] + .06 * b) + g, .12 * b + g + s.belly * .05, 0, -.004 + s.belly * .04)], c=c, w='pelvis', relief=relief, rnd=.02)
        L_ = lambda y: float(np.interp(y, [to, kn[1] - .1, kn[1], kn[1] + .1, (th[1] + kn[1]) / 2, th[1]], [.036 * b, .046 * b, .054 * b, .066 * b, .083 * b, .096 * b])) + g + puff * .035 * math.sin(PI * min(1, max(0, (y - to) / (th[1] - to))))
        ys = [to, kn[1] - .1, kn[1], kn[1] + .1, (th[1] + kn[1]) / 2, th[1] - .02]; s.loft([(y, L_(y), L_(y) * 1.03, th[0] + (.008 if y > kn[1] else 0), -.03 - (.014 if y < kn[1] else 0), .03) for y in ys if y >= to], c=(tone(c, .75), c), w=lambda p: s.legw(p), folds=7, relief=relief, rnd=.01, k=.04); return s
    def legw(s, p):
        y = p[:, 1]; a = sm(s.kn[1] + .045, s.kn[1] - .045, y); h = sm(s.th[1] - .1, s.th[1] + .03, y) * .7; return {'pelvis': h, 'thigh_l': (1 - a) * (1 - h), 'calf_l': a}
    def boots(s, c, top=.62, cuff=None, sole=0x2a1c18, buckle=None, toe=None, metal=0, heel=.0):
        """top: height as a share of the shin."""
        b = s.bulk * s.legk ** .5; an, ba, kn = s.an, s.ba, s.kn; s.group('boot', .022); y1 = an[1] + (kn[1] - an[1]) * top; R = LEATHER_R if not metal else DENT; z0 = an[2]
        s.loft([(an[1] - .01, .045 * b, .05 * b, an[0], z0), (an[1] + .06, .043 * b, .048 * b, an[0], z0 + .004), (lerp(an[1], y1, .55), .056 * b, .06 * b, an[0], z0 + .012), (y1, .066 * b, .07 * b, an[0], z0 + .02)], c=(tone(c, .85), c), w=lambda p: s.shinw(p), relief=R, metal=metal, rnd=.01)
        s.cone(an + v3(0, -.025, -.03), an + v3(0, -.03, .03), .046 * b, .044 * b, c, w='foot_l', relief=R, metal=metal); s.cone(an + v3(0, -.005, .035), ba + v3(0, .028, .02), .047 * b, .042 * b, c, w='foot_l', k=.03, relief=R, metal=metal); s.ell(ba + v3(0, .02, .05), (.049 * b, .036 * b, .066 * b), toe or c, w='ball_l', k=.02, relief=R, metal=metal if toe is None else 1)
        s.group('sole', .012); s.box(lerp(an, ba, .25) + v3(0, -.058 - 0, -.03), (.043 * b, .016, .062), sole, r=.012, w='foot_l'); s.box(ba + v3(0, -.008, .038), (.05 * b, .012, .066 * b), sole, r=.011, w='ball_l')
        if cuff is not None: s.group('bootcuff', .01); s.loft([(y1 - .055, .07 * b, .074 * b, an[0], z0 + .02), (y1 - .01, .077 * b, .081 * b, an[0], z0 + .022), (y1 + .012, .074 * b, .078 * b, an[0], z0 + .022)], c=(tone(cuff, .85), cuff), w='calf_l', rnd=.012, relief=SOFT)
        if buckle is not None:
            for i, f in enumerate((.0, .42)):
                y = lerp(an[1] + .035, y1 - .08, f); s.group('strap', .0); q = float(np.interp(y, [an[1], y1], [.047, .068])) * b; s.torus((an[0], y, z0 + .008), q, .011, tone(c, .55), w='calf_l' if i else {'calf_l': .5, 'foot_l': .5}, flat=.4); s.box((an[0], y, z0 + .008 + q + .008), (.016, .014, .006), buckle, r=.004, metal=1, w='calf_l' if i else {'calf_l': .5, 'foot_l': .5})
        return s
    def shinw(s, p): a = sm(s.an[1] + .035, s.an[1] - .015, p[:, 1]); return {'calf_l': 1 - a, 'foot_l': a}
    def gloves(s, c, cuff=None, long=.35, trim=None):
        b = s.bulk * s.armk * (.88 if s.female else 1.04); s.hand(c, b * 1.08); s.group('glove', .02); at = T(s.ha, frame((-1, 0, 0), (0, 0, 1))); l = (s.ha[0] - s.el[0]) * long + .02
        s.loft([(-.012, .037 * b, .04 * b), (.02, .038 * b, .041 * b), (l * .6, (.046 if long > .25 else .041) * b, (.049 if long > .25 else .043) * b), (l, (.056 if long > .25 else .042) * b, (.06 if long > .25 else .044) * b)], at, c=(tone(c, .9), c if cuff is None else cuff), w=[(0, 'hand_l'), (.3, 'lowerarm_l'), (1, 'lowerarm_l')], relief=LEATHER_R, rnd=.008)
        if trim is not None: s.group('glovetrim', 0); s.torus(s.ha + v3(-l, 0, 0), .056 * b, .009, trim, R=frame((1, 0, 0)), w='lowerarm_l', metal=1)
        return s
    def belt(s, c, buckle=0xd8b060, y=None, h=.036, grow=.03, gem=None, studs=0, pouches=0, shape='plate'):
        y = y if y is not None else s.pel[1] + .055; rx, rz, cz = s.at_y(y, grow); rx2, rz2, cz2 = s.at_y(y + h, grow); s.group('belt', 0); w = {'pelvis': .75, 'spine_01': .25}
        s.loft([(y - h, rx * 1.01, rz * 1.01, 0, cz), (y, rx, rz, 0, cz), (y + h, rx2, rz2, 0, cz2)], c=(tone(c, .8), tone(c, 1.1)), w=w, relief=LEATHER_R, rnd=.007)
        for q in (-1, 1): s.loft([(y + q * h * .82 - .005, rx + .004, rz + .004, 0, cz), (y + q * h * .82 + .005, rx + .004, rz + .004, 0, cz)], c=tone(c, .6), w=w, rnd=.002)
        z = cz + rz; s.group('buckle', 0); k = h * 1.3
        if shape == 'plate': s.box((0, y, z), (k * 1.15, k, .016), buckle, r=.01, metal=1, w=w, mir=False); s.box((0, y, z + .008), (k * .75, k * .62, .016), tone(buckle, .55) if gem is None else gem, r=.008, metal=1 if gem is None else 0, glow=0 if gem is None else .7, w=w, mir=False)
        elif shape == 'round': s.cyl((0, y, z - .01), (0, y, z + .018), k * 1.35, k * 1.15, buckle, rnd=.008, metal=1, w=w); s.ell((0, y, z + .016), (k * .7, k * .7, .014), gem if gem is not None else tone(buckle, 1.2), glow=.7 if gem is not None else 0, metal=0 if gem is not None else 1, w=w)
        elif shape == 'skull': s.ell((0, y + .008, z + .008), (k * .85, k * .8, .03), 0xe0d4b0, w=w, k=.02); s.box((0, y - k * .72, z + .008), (k * .5, k * .4, .02), 0xd4c69e, r=.01, w=w, k=.02); s.cut(s.ell, (k * .36, y, z + .036), (k * .24, k * .26, .016), 0x201018, w=w, k=.004, carvepaint=True)
        for i in range(studs): a = .55 + i * .42; s.group('stud', 0); s.ell((math.sin(a) * rx * 1.02, y, cz + math.cos(a) * rz * 1.02), (.011,) * 3, buckle, metal=1, w=w)
        for i in range(pouches):
            a = 1.15 + i * .75; p = v3(math.sin(a) * (rx + .018), y - .045, cz + math.cos(a) * (rz + .018)); R = rot(0, a, 0); s.group('pouch', .008); s.box(p, (.036, .042, .024), (tone(c, .9), tone(c, 1.25)), R=R, r=.014, relief=LEATHER_R, w={'pelvis': .8, 'thigh_l': .2}); s.box(p + v3(0, .022, 0) + R @ v3(0, 0, .008), (.038, .024, .022), tone(c, 1.35), R=R, r=.01, relief=LEATHER_R, w={'pelvis': .8, 'thigh_l': .2}, k=.0); s.ell(p + v3(0, .004, 0) + R @ v3(0, 0, .031), (.008,) * 3, buckle, metal=1, w={'pelvis': .8, 'thigh_l': .2}, k=0)
        return s
    def skirt(s, c, to, hem=None, flare=1.0, folds=9, fold=.075, top=None, arc=None, ragged=0, grow=.022, name='skirt', lining=None, relief=CLOTH, hemh=.035, shell=.016, w=None):
        """A skirt from the belt down to height `to`."""
        top = top if top is not None else s.pel[1] + .05; rx, rz, cz = s.at_y(top, grow); s.group(name, .01); f = flare * .16; L_ = top - to; _ = 0
        # Clears the thighs.
        hipx = s.th[0] + .112 * s.bulk * s.legk + grow; m = []; W = w or (lambda p: s.skirtw(p, hold=.7 if to < .2 else .86))
        for t in (0, .12, .3, .55, .8, 1.0): y = top - L_ * t; e = f * (t ** .85) * (L_ / .85) ** .6; m.append((y, max(rx, hipx * min(1, t * 5) if t > 0 else 0) + e, max(rz, (.115 + .03 * min(1, t * 4)) * s.bulk + grow) + e * .92, 0, cz - .004 * t, fold * min(1, t * 2.2), 2.1))
        s.loft(m, c=(tone(c, .72), c), shell=shell, folds=folds, arc=arc, w=W, relief=relief, rnd=.005)
        if ragged:
            for i in range(ragged): a = (i + .5) / ragged * PI; q = m[-1]; h = (.05 + .07 * ((i * 7 % 5) / 5)) * min(1, L_ / .5); s.cut(s.cone, (math.sin(a) * q[1], to - .02, cz + math.cos(a) * q[2]), (math.sin(a) * q[1] * .97, to + h, cz + math.cos(a) * q[2] * .97), .035, .008, c, ref=(math.sin(a), 0, math.cos(a)), k=.004)
        if hem is not None:
            lo, up = m[-1], m[-2]; t = min(.95, hemh / (up[0] - lo[0])); mid = tuple(lo[i] + (up[i] - lo[i]) * t for i in range(7)); s.loft([tuple(np.array(lo) + (.0, .004, .004, 0, 0, 0, 0)), tuple(np.array(mid) + (0, .004, .004, 0, 0, 0, 0))], c=(tone(hem, .85), hem), shell=shell + .007, folds=folds, arc=arc, w=W, rnd=.004, k=0); s.loft([tuple(np.array(mid) + (.008, .001, .001, 0, 0, 0, 0)), tuple(np.array(mid) + (.016, .001, .001, 0, 0, 0, 0))], c=tone(hem, .9), shell=shell + .004, folds=folds, arc=arc, w=W, rnd=.002, k=0)
        return m
    def tabard(s, c, to, hem=None, wide=.42, flare=1.0, both=True, emblem=None, top=None, grow=.034, ecol=None):
        """A strip hanging in front (and behind)."""
        flare = flare + (.14 if flare > .9 else .05)
        if to <= .22: grow += .022
        for q, nm in ((0, 'tabf'),) + (((PI, 'tabb'),) if both else ()): s.skirt(c, to, hem, flare, folds=5, fold=.028, arc=(q - wide, q + wide), grow=grow, name=nm, top=top, hemh=.028, shell=.012, w=(lambda p, nm=nm: s.tabw(p, nm)) if to > .22 else None)
        if emblem: # painted on the front piece
            y = lerp(top or s.pel[1], to, .55); rx, rz, cz = s.at_y(s.pel[1], grow); e = ecol or hem; s.group('tabf'); emblem(s, v3(0, y, 0), e)
        return s
    def cape(s, c, to, lining=None, hem=None, wide=1.0, ragged=0, clasp=0xd8b060, folds=11, fold=.085, collar=0):
        s.group('cape', .012); top = s.nk[1] - .005; sh = s.sh[0]; a = .98 * wide; ys = [top, top - .06, s.s3[1], s.s1[1], s.kn[1] + .1, to]; ys = [y for y in ys if y > to + .03] + [to]; rows = []
        for y in ys: t = (top - y) / (top - s.an[1]); rows.append((y, sh * .5 + sh * .62 * min(1, (top - y) / .09) + .13 * t, .1 * s.bulk + .075 * min(1, (top - y) / .09) + .18 * t, 0, -.035 - .03 * t, fold * min(1, t * 5), 2.2))
        s.loft(rows, c=(tone(c, .7), c), shell=.014, folds=folds, arc=(PI - a * 1.25, PI + a * 1.25), w=s.capew, relief=CLOTH, rnd=.005)
        q = rows[0 if rows[0][0] < rows[-1][0] else -1]
        for i in range(ragged): an = PI - a * 1.15 + (i + .5) / ragged * a * 1.15; h = .06 + .1 * ((i * 7 % 5) / 5); s.cut(s.cone, (math.sin(an) * q[1], to - .02, q[4] + math.cos(an) * q[2]), (math.sin(an) * q[1] * .97, to + h, q[4] + math.cos(an) * q[2] * .97), .04, .006, c, ref=(math.sin(an), 0, math.cos(an)), k=.004)
        if hem is not None and not ragged: lo = rows[-1]; up = rows[-2]; t = .04 / (up[0] - lo[0]); mid = tuple(lo[i] + (up[i] - lo[i]) * t for i in range(7)); s.loft([tuple(np.array(lo) + (0, .003, .003, 0, 0, 0, 0)), tuple(np.array(mid) + (0, .003, .003, 0, 0, 0, 0))], c=hem, shell=.02, folds=folds, arc=(PI - a * 1.25, PI + a * 1.25), w=s.capew, rnd=.004, k=0)
        if clasp is not None: s.group('clasp', 0); p = s.front(sh * .5, s.nk[1] - .06, .035); s.cyl(p - v3(0, 0, .01), p + v3(0, .004, .014), .026, .021, clasp, rnd=.006, metal=1, w='spine_03'); s.tube([p, s.front(.05, s.nk[1] - .085, .04), s.front(0, s.nk[1] - .092, .042)], [.006, .006, .006], clasp, metal=1, w='spine_03')
        return s
    def collar(s, c, trim=None, h=.09, open=.5, flare=.03, fur=False):
        s.group('collar', .015); y = s.nk[1] - .03; r = s.sh[0] * .5
        if fur:
            for i in range(15): a = .35 + i / 14 * (PI - .35); s.cone((math.sin(a) * r * 1.15, y - .01, -.03 + math.cos(a) * .105 * s.bulk), (math.sin(a) * r * 1.62, y + .02 - .03 * (i % 2), -.035 + math.cos(a) * .17 * s.bulk), .043, .012, (c, tone(c, 1.25)), w=s.trunk, relief=FUR, k=.02)
            return s
        s.loft([(y, r * 1.1, .09 * s.bulk, 0, -.028), (y + h * .5, r * 1.02 + flare * .5, .085 * s.bulk + flare * .4, 0, -.03), (y + h, r * 1.0 + flare, .085 * s.bulk + flare, 0, -.034)], c=(tone(c, .85), c), shell=.014, arc=(open, 2 * PI - open), w={'spine_03': .8, 'neck_01': .2}, relief=CLOTH)
        if trim is not None: s.loft([(y + h - .006, r * 1.0 + flare + .004, .085 * s.bulk + flare + .004, 0, -.034), (y + h + .008, r * 1.0 + flare + .005, .085 * s.bulk + flare + .005, 0, -.034)], c=trim, shell=.022, arc=(open - .03, 2 * PI - open + .03), w={'spine_03': .8, 'neck_01': .2}, metal=1, k=0)
        return s
    def hood(s, c, trim=None, up=True, peak=.5, deep=.0):
        r, C = s.r, s.c; s.group('hood', .02); sc = 1.14
        if up:
            B = s.base; s.base = B @ T(C, None, r); s.ell((0, .22, -.2), (1.0 * sc, 1.02 * sc, 1.16 * sc), (tone(c, .75), c), w=HEADW, relief=(1, .0016, 3.4)); s.cone((0, .7, -.6), (0, .98 + peak * .15, -1.15 - peak * .7), .6, .1, c, w=HEADW, k=.35 * r, relief=(1, .0016, 3.4)); s.cone((.42, -.5, .15), (.3, -1.25, .0), .72, .85, tone(c, .85), w={'Head': .5, 'neck_01': .5}, k=.25 * r, relief=(1, .0016, 3.4))
            s.cut(s.ell, (0, -.1, 1.0 + deep), (.70, .98, 1.0), tone(c, .25), k=.05 * r, carvepaint=True); s.cut(s.ell, (0, .1, -.05), (.93, .98, 1.02), tone(c, .22), k=.02 * r, carvepaint=True); s.cut(s.cone, (0, -.9, .8), (0, -1.6, .75), .5, .6, tone(c, .3), k=.04 * r, carvepaint=True)
            if trim is not None: s.group('hoodtrim', .01 * r); s.tube([(0, 1.0 + .1, .80), (.42, .84, .82), (.76, .2, .72), (.76, -.45, .66), (.5, -1.02, .66)], [.062, .066, .07, .066, .05], trim, w=HEADW, k=.03 * r)
            s.base = B
        s.group('hoodbase', .03); y = s.nk[1]; s.loft([(y - .085, s.sh[0] * .98, .135 * s.bulk + .02, 0, -.01, .03), (y - .045, s.sh[0] * .82, .125 * s.bulk + .02, 0, -.014, .035), (y - .005, s.sh[0] * .56, .1 * s.bulk + .014, 0, -.02, .05), (y + .03, .1, .1, 0, -.024, .04)], c=(tone(c, .8), c), w=s.trunk, folds=7, relief=CLOTH, rnd=.012)
        if not up:
            s.tube([(s.sh[0] * .42, y + .01, .02), (s.sh[0] * .5, y + .02, -.09), (0, y - .02, -.17)], [.04, .06, .085], c, w='spine_03', relief=CLOTH)
        return s
    # ---------------------------------------------------------------- armour
    def cuirass(s, c, trim, grow=.03, ribs=True, gem=None, abs_=True, metal=1, line=True, lo=None, relief=DENT):
        """Metal: a breastplate over a row of lames. Leather (metal < .5): a sewn and laced jerkin."""
        lo = lo if lo is not None else s.s1[1] - .02; hi = s.nk[1] - .045; b = s.bulk; cc = (tone(c, .78), tone(c, 1.05)); y3 = s.s3[1]; W = s.trunk; T_ = dict(metal=1, w=W, k=0); mid = y3 - (.05 if metal >= .5 else .0); O = dict(w=W, metal=metal, relief=relief)
        def band(y0, y1, g, col, th=.0, name='ctrim', **q): s.group(name, 0); a0, a1 = s.at_y(y0, grow + g), s.at_y(y1, grow + g); s.loft([(y0, a0[0] + th, a0[1] + th, 0, a0[2], 0, 2.35), (y1, a1[0], a1[1], 0, a1[2], 0, 2.35)], c=col, rnd=.004, w=W, **q)
        s.group('cuirass', .014)
        if metal >= .5:
            s.loft(s.rings(grow + .006, mid - .012, hi), c=cc, rnd=.012, **O)
            if s.female: s.ell((s.sh[0] * .42, y3 + .012, .102 * b), np.ones(3) * (.07 * b + grow * .9), cc, k=.03, **O)
            else: s.ell((s.sh[0] * .4, y3 + .035, .092 * b * s.chest), (s.sh[0] * .56 + grow * .7, .1 * b + grow * .6, .062 * b + grow), cc, R=rot(-.12, .2, -.1), k=.03, **O)
            s.cone(s.front(0, hi - .075, grow - .004), s.front(0, mid + .0, grow + .006), .013, .016, tone(c, 1.1), k=.03, **O)
            # A panel hammered into each half, and the shoulder blades behind.
            P = [s.front(x, y, grow + .03) for x, y in ((s.sh[0] * .16, y3 + .085), (s.sh[0] * .62, y3 + .075), (s.sh[0] * .74, y3 + .01), (s.sh[0] * .5, y3 - .035), (s.sh[0] * .14, y3 - .02), (s.sh[0] * .16, y3 + .085))]; s.groove(P, tone(c, .5), .0045)
            s.ell((s.sh[0] * .46, y3 + .03, -.1 * b), (s.sh[0] * .42, .12, .045 * b + grow), cc, R=rot(.1, -.25, .12), k=.02, **O); s.groove([s.back(.035, y3 + .1, grow + .02), s.back(.02, mid + .05, grow + .02)], tone(c, .5), .0045); s.groove([s.back(s.sh[0] * .25, y3 + .09, grow + .03), s.back(s.sh[0] * .7, y3 + .06, grow + .03), s.back(s.sh[0] * .5, y3 - .02, grow + .03), s.back(s.sh[0] * .2, y3 + .0, grow + .03)], tone(c, .5), .0045)
            n = 4 if mid - lo > .15 else 3; step = (mid - lo) / n
            for i in range(n): # each lame tucks in under the one above
                y0 = mid - (i + 1) * step; s.group('lame%d' % (i % 2), 0); g = .004 - .0012 * (i % 2); a0, a1, a2 = s.at_y(y0 - .006, grow + g + .008), s.at_y(y0 + step * .4, grow + g + .003), s.at_y(y0 + step + .004, grow + g - .006); s.loft([(y0 - .006, a0[0], a0[1], 0, a0[2], 0, 2.35), (y0 + step * .4, a1[0], a1[1], 0, a1[2], 0, 2.35), (y0 + step + .004, a2[0], a2[1], 0, a2[2], 0, 2.35)], c=(tone(c, 1.12), tone(c, .72)), rnd=.005, **O)
                for a in (.62, 1.45): s.group('rivet', 0); y = y0 + step * .34; q = s.at_y(y, grow + g + .008); s.ell((math.sin(a) * q[0], y, q[2] + math.cos(a) * q[1]), .0075, tone(trim, 1.05), metal=1, w=W, k=0)
            band(mid - .02, mid + .002, .014, (tone(trim, .8), trim), .003, metal=1)
            for x in (.3, .58): s.group('rivet', 0); q = s.front(s.sh[0] * x, mid - .009, grow + .018); s.ell(q, .0065, tone(trim, 1.2), metal=1, w=W, k=0)
        else:
            s.loft(s.rings(grow, lo, hi), c=cc, rnd=.012, **O)
            if s.female: s.ell((s.sh[0] * .42, y3 + .012, .102 * b), np.ones(3) * (.07 * b + grow * .9), cc, k=.03, **O)
            else: s.ell((s.sh[0] * .42, y3 + .04, .092 * b * s.chest), (s.sh[0] * .52 + grow * .7, .085 * b + grow * .7, .058 * b + grow), cc, R=rot(-.14, .2, -.1), k=.03, **O)
            D = dict(k=.006, carvepaint=True); sew = lambda pts: s.groove(pts, tone(c, .45), .0036)
            sew([s.front(s.sh[0] * .5, hi - .02, grow + .004), s.front(s.sh[0] * .42, y3 - .06, grow + .002), s.front(s.sh[0] * .36, lo + .02, grow + .002)]); sew([s.back(s.sh[0] * .45, hi - .02, grow + .002), s.back(s.sh[0] * .3, y3 - .06, grow + .002), s.back(s.sh[0] * .3, lo + .02, grow + .002)])
            for i in range(8): # stitches beside the seam
                f = (i + .5) / 8; y = lerp(hi - .03, lo + .03, f); x = s.sh[0] * float(np.interp(f, [0, .6, 1], [.5, .42, .36])); p = s.front(x + .012, y, grow + .003); s.group('stitch', 0); s.cone(p - v3(.005, 0, 0), p + v3(.005, 0, 0), .0024, .0024, tone(c, 1.9), w=W, k=0)
            if line: # laced up the front
                s.cut(s.tube, [s.front(0, hi - .06, grow + .003), s.front(0, y3 - .02, grow + .004), s.front(0, lo + .02, grow + .004)], [.008] * 3, tone(c, .35), k=.006, carvepaint=True); n = 6
                for i in range(n): y = lerp(hi - .085, lo + .05, i / (n - 1)); p, q = s.front(.024, y, grow + .005), s.front(0, y - .018, grow + .01); s.group('lace', 0); s.cone(p, q, .0045, .0045, tone(trim, .75), w=W, k=0); s.torus(p, .008, .003, trim, R=rot(PI / 2), metal=1, w=W, k=0)
        s.group('ctrim', 0); band(lo - .006, lo + .018, .017 if metal >= .5 else .008, (tone(trim, .8), trim), metal=1 if metal >= .5 else 0)
        N = [s.front(x, y, grow + .008) for x, y in ((0, hi - .065), (s.sh[0] * .25, hi - .045), (s.sh[0] * .5, hi - .005))]; s.tube(N, [.011, .011, .011], trim, **T_); s.tube([q + v3(0, -.02, .004) for q in N], [.0045] * 3, tone(trim, .8), **T_)
        s.tube([v3(s.sh[0] * .5, hi - .0, .07 * b), v3(s.sh[0] * .56, hi + .045, .0), v3(s.sh[0] * .5, hi + .0, -.09 * b)], [.018, .02, .018], tone(trim, .7), w=W, k=0, flat=1, relief=LEATHER_R)
        if gem is not None: # the device on the breast: a set stone with swept wings
            p = s.front(0, y3 + .045, grow + .018); s.group('gem', 0); s.torus(p, .032, .009, trim, R=rot(PI / 2), metal=1, w='spine_03'); s.ell(p, (.028, .032, .018), gem, glow=.85, w='spine_03'); s.group('wings', .004)
            for i, (x, y) in enumerate(((.125, .07), (.118, .022))): q = [s.skinof(s.front(a, y3 + .045 + e, grow + .03), .002) for a, e in ((.026, y * .18), (x * .55, y * .45 - .006), (x, y))]; s.tube(q, [.013, .019, .004], (tone(trim, .85), tone(trim, 1.2)), metal=1, w='spine_03', k=.004, flat=.55, ref=(0, 0, 1))
        return s
    def groove(s, pts, c, r=.004, n=4):
        """A line cut into whatever surface is there."""
        q = [np.asarray(p, float) for p in pts]; q = [s.skinof(lerp(q[i], q[i + 1], t / n)) for i in range(len(q) - 1) for t in range(n)] + [s.skinof(q[-1])]; s.cut(s.tube, q, [r] * len(q), c, k=.004, carvepaint=True, n=1)
    def skinof(s, p, off=.0):
        """The point pulled back onto the clay as it stands."""
        P, A = s.arrays(); q = np.ascontiguousarray(np.array([p], F)); n = np.zeros_like(q); L.settle(ptr(P), len(P), ptr(A), 1, ptr(q), ptr(n), ctypes.c_float(.002), 12); return q[0].astype(float) + n[0] * off
    def pauldron(s, c, trim, size=1.0, layers=3, spikes=0, spike=None, ridge=True, gem=None, metal=1, up=.0, kind='round', relief=DENT, horn=None, skull=False):
        """Stacked plates over the shoulder; the top one moves with the collarbone."""
        k = size * .86 * s.bulk ** .5; o = s.sh + v3(.0 + .012 * k, .022 + up, .0); tl = -.42
        for i in range(layers - 1, -1, -1):
            sc = k * (1 - .1 * i); w = 'pauld_l' if i == 0 else 'lame_l'; R = rot(0, 0, tl - .5 * i); p = o + v3(.032 * i * k, -.034 * i * k, 0); at = T(p, R); s.group(f'paul{i}', .008); cc = (tone(c, .72), tone(c, 1.12))
            if kind == 'round': prof = [(.001, .098), (.045, .094), (.082, .076), (.11, .04), (.12, -.004), (.128, -.018)]
            elif kind == 'flare': prof = [(.001, .09), (.05, .088), (.088, .068), (.116, .04), (.145, .034)]
            else: prof = [(.001, .135), (.03, .112), (.066, .08), (.106, .036), (.12, -.004), (.128, -.016)]
            # Solid, with a padded hollow underneath: seen from any side it is a thick plate.
            prof = curve([(x * sc, y * sc) for x, y in prof], 3); m = at.copy(); m[:3, 2] *= 1.16; e = prof[-1]; s.lathe(prof + [(e[0] * .93, e[1] - .004 * k), (e[0] * .8, e[1] + .012 * sc), (.001, e[1] + .02 * sc)], m, cc, rnd=.004, metal=metal, w=w, relief=relief)
            s.cut(s.ell, (at @ np.array([0, e[1] - .012, 0, 1]))[:3], (e[0] * .86, .03 * sc, e[0]), 0x2a1a16, R=R, k=.006, carvepaint=True)
            # A line hammered inside the rim, and a raised field over it.
            q3 = prof[-5]; m2 = at.copy(); m2[:3, 3] = (at @ np.array([0, q3[1], 0, 1]))[:3]; m2[:3, 2] *= 1.16; s._add(TORUS, m2, [q3[0], .0034 * k, 0, 1], ((-q3[0] - .01, -.01, -q3[0] - .01), (q3[0] + .01, .01, q3[0] + .01)), tone(c, .5), op=1, k=.004, carvepaint=True) if metal or i == 0 else None
            s.group(f'ptrim{i}', 0); q = at.copy(); q[:3, 3] = (at @ np.array([0, e[1], 0, 1]))[:3]; q[:3, 2] *= 1.16; s._add(TORUS, q, [e[0], .0105 * k ** .5, 0, 1], ((-e[0] - .02, -.02, -e[0] - .02), (e[0] + .02, .02, e[0] + .02)), trim, metal=1, w=w)
            for j in range(9): a = (j / 8 - .5) * 3.0; e2 = prof[-3]; s.ell((at @ np.array([math.cos(a) * e2[0] * 1.02, e2[1] + .004, math.sin(a) * e2[0] * 1.18, 1]))[:3], .0085 * k ** .5, tone(trim, 1.1), metal=1, w=w, k=0) if metal or i == 0 else None
            if i == 0:
                if ridge: s.tube([(at @ np.array([0, .118 * sc if kind != 'point' else .15 * sc, 0, 1]))[:3]] + [(at @ np.array([x * 1.03 + .004, y + .006, 0, 1]))[:3] for x, y in prof[2:]], [.013 * k ** .5] * len(prof[1:]), trim, metal=1, w=w, k=0)
                for j in range(spikes):
                    a = (j / max(1, spikes - 1) - .5) * (1.9 if spikes > 1 else 0); b0 = (at @ np.array([math.cos(a) * .072 * sc, .085 * sc, math.sin(a) * .085 * sc, 1]))[:3]; d = R @ v3(math.cos(a) * .55, 1, math.sin(a) * .75); d /= np.linalg.norm(d); s.group('pspike', 0); l = (.13 if spikes < 4 else .1) * k; s.cone(b0, b0 + d * l, .022 * k, .003, (tone(spike or trim, .7), tone(spike or trim, 1.25)), metal=metal if spike is None else 0, w=w)
                if horn is not None: b0 = (at @ np.array([.05 * sc, .1 * sc, 0, 1]))[:3]; s.group('phorn', .01); s.tube([b0, b0 + v3(.07, .09, 0) * k, b0 + v3(.06, .19, .0) * k, b0 + v3(-.01, .26, .0) * k], [.038 * k, .032 * k, .021 * k, .003], (tone(horn, .7), horn), relief=(6, .003, 90), w=w)
                if gem is not None: b0 = (at @ np.array([.088 * sc, .068 * sc, 0, 1]))[:3]; s.group('pgem', 0); s.torus(b0, .026 * k, .008, trim, R=R @ rot(0, 0, -.9), metal=1, w=w); s.ell(b0, .022 * k, gem, glow=.9, w=w)
                if skull:
                    b0 = (at @ np.array([.075 * sc, .085 * sc, 0, 1]))[:3]; R2 = rot(0, PI / 2, 0) @ rot(-.5); s.group('pskull', .02); s.ell(b0, (.042 * k, .04 * k, .05 * k), 0xe2d6b4, R=R2, w=w); s.box(b0 + R2 @ v3(0, -.03, .022) * k, (.022 * k, .02 * k, .022 * k), 0xd6c8a2, R=R2, r=.008, w=w); [s.cut(s.ell, b0 + R2 @ v3(q * .017, -.002, .042) * k, (.011 * k, .012 * k, .02 * k), 0x1a0e18, R=R2, k=.004, w=w, carvepaint=True) for q in (-1, 1)]
        return s
    def furpad(s, c, size=1.0, n=26):
        s.group('furpad', .02); k = size * s.bulk ** .5; o = s.sh + v3(.01, .035, 0); s.ell(o, (.1 * k, .05 * k, .115 * k), c, w={'clavicle_l': .4, 'upperarm_l': .6}, relief=FUR)
        for i in range(n): a = i / n * 2 * PI * 1.618 * 3; q = math.sqrt((i + .5) / n); p = o + v3(math.cos(a) * .085 * q * k, (.045 - .05 * q * q) * k, math.sin(a) * .1 * q * k); d = v3(math.cos(a) * q * 1.2 + .25, .55 - .9 * q, math.sin(a) * q); d /= np.linalg.norm(d); s.cone(p, p + d * .075 * k, .026 * k, .004, (tone(c, .9), tone(c, 1.35)), w={'clavicle_l': .4, 'upperarm_l': .6}, relief=(2, .004, 90, .1), k=.012)
        return s
    def bracer(s, c, trim, k=1.0, metal=1, spikes=0, gem=None, elbow=True, relief=DENT):
        b = s.bulk * s.armk * k * (.88 if s.female else 1); s.group('bracer', .008); at = T(s.el, frame((1, 0, 0))); l = s.ha[0] - s.el[0]; cc = (tone(c, 1.08), tone(c, .85))
        s.loft([(l * .16, .06 * b, .064 * b), (l * .4, .058 * b, .062 * b), (l * .75, .05 * b, .053 * b), (l * .96, .05 * b, .054 * b)], at, c=cc, w='lowerarm_l', metal=metal, relief=relief, rnd=.006); s.group('btrim', 0)
        for t, r in ((.16, .0615), (.96, .0525)): s.loft([(l * t - .012, r * b + .004, r * b * 1.06 + .004), (l * t + .012, r * b + .004, r * b * 1.06 + .004)], at, c=trim, w='lowerarm_l', metal=1, rnd=.006)
        s.tube([s.el + v3(l * .2, .062 * b, 0), s.el + v3(l * .55, .058 * b, 0), s.el + v3(l * .92, .052 * b, 0)], [.009, .011, .009], trim, metal=1, w='lowerarm_l', k=0)
        if elbow and metal: s.group('elbow', 0); s.lathe([(.001, .05 * b), (.03 * b, .042 * b), (.052 * b, .012 * b), (.056 * b, -.01)], T(s.el + v3(.0, .012, -.028 * b), rot(-1.2)), c, shell=.008, metal=metal, w='lowerarm_l'); s.cone(s.el + v3(0, .025, -.05 * b), s.el + v3(-.01, .045, -.1 * b), .02, .003, trim, metal=1, w='lowerarm_l')
        for i in range(spikes): p = s.el + v3(l * (.35 + .22 * i), .058 * b, -.008); s.group('bspike', 0); s.cone(p, p + v3(-.02, .07 * k, -.02), .015, .002, trim, metal=1, w='lowerarm_l')
        if gem is not None: p = s.el + v3(l * .55, .064 * b, 0); s.group('bgem', 0); s.ell(p, (.02, .012, .016), gem, glow=.9, w='lowerarm_l')
        return s
    def greave(s, c, trim, k=1.0, metal=1, knee=True, spike=False, relief=DENT, thigh=False):
        b = s.bulk * s.legk * k * 1.13; s.group('greave', .008); an, kn = s.an, s.kn; x, z = an[0], an[2]; cc = (tone(c, .8), tone(c, 1.08)); s.loft([(an[1] + .05, .05 * b, .055 * b, x, z + .008), (lerp(an[1], kn[1], .5), .06 * b, .066 * b, x, z + .014), (kn[1] - .05, .069 * b, .073 * b, x, z + .034)], c=cc, w='calf_l', metal=metal, relief=relief, rnd=.006)
        s.cone((x, an[1] + .07, z + .06 * b), (x, kn[1] - .08, z + .102 * b), .012, .014, tone(c, 1.15), w='calf_l', metal=metal, k=.02); s.group('gtrim', 0)
        for y, r, dz in ((an[1] + .05, .052, .008), (kn[1] - .055, .069, .034)): s.loft([(y - .012, r * b + .005, r * b * 1.08 + .005, x, z + dz), (y + .012, r * b + .005, r * b * 1.08 + .005, x, z + dz)], c=trim, w='calf_l', metal=1, rnd=.006)
        if knee:
            W = 'calf_l'; s.group('knee', 0); at = T(kn + v3(.0, .012, .028 * b), rot(1.35)); m = at.copy(); m[:3, 2] *= 1.25; s.lathe([(.001, .062 * b), (.035 * b, .05 * b), (.058 * b, .02 * b), (.066 * b, -.01)], m, cc, shell=.009, metal=metal, w=W, relief=relief); s.torus(kn + v3(0, .012, .03 * b), .066 * b, .009, trim, R=rot(1.35), metal=1, w=W); s.cone(kn + v3(0, .06 * b, .085 * b), kn + v3(0, -.05 * b, .092 * b), .009, .009, trim, metal=1, w=W)
            if spike: s.cone(kn + v3(0, .015, .085 * b), kn + v3(0, .045, .15 * b), .02, .002, trim, metal=1, w=W)
        if thigh: s.group('cuisse', 0); th = s.th; s.loft([(kn[1] + .08, .078 * b, .08 * b, kn[0] + .008, -.02), (lerp(kn[1], th[1], .55), .096 * b, .096 * b, kn[0] + .012, -.018), (th[1] - .09, .104 * b, .104 * b, kn[0] + .012, -.02)], c=cc, arc=(-1.7, 1.9), shell=.014, w='thigh_l', metal=metal, relief=relief); s.loft([(kn[1] + .075, .081 * b, .083 * b, kn[0] + .008, -.02), (kn[1] + .095, .083 * b, .084 * b, kn[0] + .008, -.02)], c=trim, arc=(-1.72, 1.92), shell=.02, w='thigh_l', metal=1)
        return s
    def tassets(s, c, trim, n=3, size=1.0, metal=1, l=.2, relief=DENT):
        """Plates hanging from the belt round the hips."""
        y = s.pel[1] + .03; rx, rz, cz = s.at_y(y, .035); ph = [.95, 1.75, 2.5][:n]
        for i, a in enumerate(ph):
            R = rot(0, a, 0) @ rot(.16 + .1 * math.sin(a)); p = v3(math.sin(a) * (rx + .012), y, cz + math.cos(a) * (rz + .012)); w = .085 * size; L_ = l * size; W = {'pelvis': .45, 'thigh_l': .55}; pts = [(-w, .01), (w, .01), (w * 1.08, -L_ * .7), (0, -L_), (-w * 1.08, -L_ * .7)]; s.group(f'tas{i}', 0); s.plate(pts, .008, T(p, R), (tone(c, .8), tone(c, 1.1)), bend=2.2, metal=metal, w=W, relief=relief, mir=True); s.group(f'tast{i}', 0); q = [(R @ v3(x * .99, yy, .006 - 2.2 * x * x)) + p for x, yy in pts[1:]] ; s.tube([q[0], q[1], q[2], q[3]], [.008] * 4, trim, metal=1, w=W, n=1, k=0, mir=True)
        return s
    def strap(s, c, stud=None, side=1, grow=.03, wide=.03, mir=False):
        """A shoulder belt across the chest and back (one-sided)."""
        for f in (s.front, s.back):
            pts = [f(side * s.sh[0] * .62, s.nk[1] - .05, grow), f(side * s.sh[0] * .3, s.s3[1] + .03, grow + .012), f(-side * .02, s.s2[1] + .04, grow), f(-side * s.th[0] * 1.1, s.pel[1] + .05, grow)]; s.group('strap2', 0); s.x.groups.setdefault('strap2', len(s.x.groups)); s.x.cur = s.x.groups['strap2']; s.x.tube(pts, [wide] * 4, (tone(c, .9), tone(c, 1.1)), flat=.32, ref=(0, 0, 1), w=s.trunk, relief=LEATHER_R, k=.01, n=4)
            if stud is not None: s.x.group('stud', 0); [s.x.ell(lerp(pts[i], pts[i + 1], q) + v3(0, 0, .011 if f is s.front else -.011), .008, stud, metal=1, w=s.trunk) for i in range(3) for q in (.2, .7)]
        return s
    # ---------------------------------------------------------------- the grip, for things in the hands
    def grip(s, side='r', k=1.0):
        f = 1 if side == 'l' else -1; h, m, i, p = s.j('hand_' + side), s.j('middle_01_' + side), s.j('index_01_' + side), s.j('pinky_01_' + side); pos = v3(h[0] + (m[0] - h[0]) * .95, h[1] - .036, (i[2] + p[2]) / 2); return T(pos, rot(PI / 2), k)
