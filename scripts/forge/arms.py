"""Things to hold. Made along +y from the fist; blades lie in the plane the arm swings in."""
from human import *
Q = rot(0, PI / 2, 0)
def arcpts(cx, cy, r, a0, a1, n=8): return [(cx + r * math.cos(a0 + (a1 - a0) * i / (n - 1)), cy + r * math.sin(a0 + (a1 - a0) * i / (n - 1))) for i in range(n)]
class Hold:
    def __init__(h, s, side='r', k=1.0, clay=None):
        h.s = s; h.x = clay or s.x; h.at = s.grip(side, k); h.bone = 'hand_' + side; h.k = k
    def __enter__(h): h.old = (h.x.base, h.x.defw); h.x.base = h.old[0] @ h.at; h.x.defw = h.bone; return h
    def __exit__(h, *a): h.x.base, h.x.defw = h.old
    def g(h, n, k=0): h.x.group(n, k); return h.x
    def pole(h, a, b, r=.02, c=0x7a4a28, wrap=0x3a2418, metal=0, bend=0):
        x = h.g('pole', .004); n = 6; x.tube([(bend * math.sin(PI * i / (n - 1)), a + (b - a) * i / (n - 1), 0) for i in range(n)], [r * (1.06 if i in (0, n - 1) else .96) for i in range(n)], (tone(c, .85), tone(c, 1.12)), relief=WOOD if not metal else DENT, metal=metal, n=2)
        if wrap is not None: x = h.g('wrap', .003); [x.torus((0, y, 0), r * 1.02, .0062, wrap, R=rot(.18), relief=LEATHER_R) for y in np.arange(-.075, .08, .0125)]
    def ring(h, y, R, r=.008, c=0xd8b060, metal=1, **o): h.g('rings').torus((0, y, 0), R, r, c, metal=metal, **o)
    def spike(h, p, d, r, c, metal=1, name='spk', **o): h.g(name).cone(p, np.array(p) + np.array(d), r, .0015, (tone(c, .75), tone(c, 1.2)), metal=metal, **o)
    def gem(h, p, r, c, tall=1.0, name='gem'): h.g(name).ell(p, (r, r * tall, r), c, glow=.95)
    def crystal(h, y, r, l, c, name='cry', tilt=0, off=(0, 0, 0)):
        h.g(name).lathe([(.0008, 0), (r * .72, .0), (r, l * .45), (r * .62, l * .78), (.0008, l)], T(np.array([0, y, 0]) + off, rot(tilt, .4)), (tone(c, .8), tone(c, 1.25)), sides=6, facet=.09, glow=.9)
def greataxe(h, metal, trim, wood, k=1.0, glow=None, double=True):
    h.pole(-.42, .79, .022, wood); x = h.x
    for q in ((1, -1) if double else (1,)):
        f = 1 if q > 0 else .82; pts = [(.012, -.085), (.07, -.075), (.15, -.12), (.225, -.225)] + [(.2 + .11 * math.cos(a), .23 * math.sin(a) * 1.02) for a in np.linspace(-1.35, 1.35, 9)] + [(.225, .225), (.15, .11), (.07, .075), (.012, .085)]; at = T((0, .66, 0), rot(0, PI / 2 * q, 0) @ np.eye(3), k * f)
        g = h.g('axe%d' % q); g.plate(pts, .021, at, (tone(metal, .85), tone(metal, 1.1)), edge=.05, metal=1, relief=DENT); g.cut(g.cyl, (at @ v3(.115, .02, -.05).tolist().__add__([1]))[:3] if False else (at @ np.array([.118, 0, -.05, 1]))[:3], (at @ np.array([.118, 0, .05, 1]))[:3], .021 * k, c=tone(metal, .4), k=.002, carvepaint=True)
        g = h.g('axet%d' % q); g.plate([(.0, -.1), (.075, -.088), (.09, -.03), (.09, .03), (.075, .088), (.0, .1)], .028, at, trim, metal=1, rnd=.008, relief=DENT)
        if glow is not None: g = h.g('axeg%d' % q); g.plate([(.165, -.12), (.18, -.11), (.2, 0), (.18, .11), (.165, .12), (.185, 0)], .0235, at, glow, glow=.9)
    h.g('hub').cyl((0, .53, 0), (0, .8, 0), .038 * k, .034 * k, tone(trim, .95), rnd=.008, metal=1); h.ring(.53, .038 * k); h.ring(.8, .036 * k); h.spike((0, .8, 0), (0, .15, 0), .03, metal); h.ring(-.4, .024, .009, trim); h.spike((0, -.41, 0), (0, -.09, 0), .024, trim)
def blade(h, y0, l, w, metal, fuller=None, glow=None, tip=.16, th=.013, serr=0, curve=0, edge=None, waist=.0):
    n = 9; R, L_ = [], []
    for i in range(n):
        t = i / (n - 1) * (1 - tip); q = w * (1 - .22 * t - waist * math.sin(PI * min(1, t * 1.6))); s_ = serr * (.012 if i % 2 else 0); cx = curve * t * t; R.append((cx + q + s_, l * t)); L_.append((cx - q - s_, l * t))
    pts = R + [(curve, l)] + L_[::-1]; at = T((0, y0, 0), Q); g = h.g('blade'); g.plate(pts, th, at, (tone(metal, .85), tone(metal, 1.12)), edge=w * .85, metal=1, rnd=.001)
    if fuller is not None: f = [(w * .2, l * .04), (w * .16, l * .62), (0, l * .7), (-w * .16, l * .62), (-w * .2, l * .04)]; h.g('fuller').plate(f, th * 1.03, at, glow if glow is not None else fuller, metal=0 if glow is not None else 1, glow=.95 if glow is not None else 0)
def sword(h, metal, trim, grip=0x3a2418, l=.82, w=.042, guard=.13, two=False, glow=None, gem=None, wing=.3, **o):
    p0 = -.24 if two else -.085; h.g('hilt', .003); h.x.cyl((0, p0, 0), (0, .06, 0), .0165, .0175, grip, relief=LEATHER_R); [h.x.torus((0, y, 0), .0175, .005, tone(grip, 1.3), R=rot(.2)) for y in np.arange(p0 + .02, .05, .017)]
    g = h.g('guard', .01); [g.tube([(0, .075, 0), (0, .078, q * guard * .55), (0, .078 + guard * wing, q * guard)], [.02, .015, .011], (tone(trim, .9), trim), metal=1) for q in (-1, 1)]; g.box((0, .08, 0), (.024, .026, .034), trim, r=.008, metal=1); [g.ell((0, .078 + guard * wing, q * guard), .017, trim, metal=1) for q in (-1, 1)]
    if gem is not None: h.gem((.022, .08, 0), .013, gem); h.gem((-.022, .08, 0), .013, gem)
    g = h.g('pommel', .006); g.ell((0, p0 - .018, 0), (.027, .024, .027), trim, metal=1); g.cone((0, p0 - .035, 0), (0, p0 - .06, 0), .012, .005, trim, metal=1); blade(h, .098, l, w, metal, fuller=tone(metal, .55), glow=glow, **o)
def dagger(h, metal, trim, glow=None, k=1.0, **o): sword(h, metal, trim, l=.36 * k, w=.032 * k, guard=.075, glow=glow, wing=-.25, curve=o.pop('curve', .05), tip=.25, th=.01, **o)
def warhammer(h, metal, trim, wood, gem=None, k=1.0, long=.7, wrap=0x5a3420):
    h.pole(-.3, long - .02, .02, wood, wrap); y = long; g = h.g('mh', .0); g.box((0, y, 0), (.066 * k, .078 * k, .09 * k), metal, r=.018, metal=1, relief=DENT)
    for q in (-1, 1): g = h.g('mf%d' % q, .006); g.box((0, y, q * .125 * k), (.088 * k, .1 * k, .034 * k), (tone(metal, .85), tone(metal, 1.15)), r=.02, metal=1, relief=DENT); g.box((0, y, q * .158 * k), (.07 * k, .082 * k, .012 * k), tone(metal, 1.2), r=.01, metal=1); g = h.g('mt%d' % q); [g.box((0, y, q * z * k), (.093 * k, .105 * k, .007), trim, r=.006, metal=1) for z in (.094, .15)]
    if gem is not None: [h.gem((q * .066 * k, y, 0), .03 * k, gem) for q in (-1, 1)]; [h.g('gt').torus((q * .066 * k, y, 0), .034 * k, .008, trim, R=rot(0, 0, PI / 2), metal=1) for q in (-1, 1)]
    h.g('cap').cyl((0, y + .07 * k, 0), (0, y + .115 * k, 0), .05 * k, .028 * k, trim, rnd=.008, metal=1); h.spike((0, y + .11 * k, 0), (0, .09 * k, 0), .024, metal); h.g('soc').cyl((0, y - .17 * k, 0), (0, y - .07 * k, 0), .026, .036 * k, trim, rnd=.006, metal=1); h.ring(-.3, .023, .009, trim); h.g('pm').ell((0, -.325, 0), .026, trim, metal=1)
def mace(h, metal, trim, wood=0x5a3a24, k=1.0):
    h.pole(-.2, .5, .018, wood); y = .56; h.g('mc').ell((0, y, 0), (.055 * k, .07 * k, .055 * k), metal, metal=1)
    for i in range(7): a = i / 7 * 2 * PI; h.g('fl%d' % i).plate([(.03, -.085), (.085, -.05), (.1, 0), (.085, .05), (.03, .085)], .009, T((0, y, 0), rot(0, a, 0), k), (tone(metal, .9), tone(metal, 1.15)), edge=.02, metal=1)
    h.ring(y - .09 * k, .028, .01, trim); h.ring(y + .085 * k, .02, .01, trim); h.spike((0, y + .08 * k, 0), (0, .07, 0), .018, trim); h.g('pm').ell((0, -.21, 0), .024, trim, metal=1)
def axe1(h, metal, trim, wood, k=1.0, glow=None, feather=None):
    h.pole(-.26, .56, .0185, wood); pts = [(.01, -.045), (.07, -.05), (.14, -.13)] + [(.135 + .075 * math.cos(a), .15 * math.sin(a) + .01) for a in np.linspace(-1.25, 1.3, 8)] + [(.13, .13), (.07, .055), (.01, .05)]; at = T((0, .46, 0), rot(0, PI / 2 * 1, 0), k); h.g('ax').plate(pts, .016, at, (tone(metal, .85), tone(metal, 1.15)), edge=.045, metal=1, relief=DENT)
    if glow is not None: h.g('axg').plate([(.1, -.07), (.115, -.065), (.13, .0), (.115, .08), (.1, .085), (.112, 0)], .019, at, glow, glow=.9)
    h.g('hub').cyl((0, .4, 0), (0, .53, 0), .03, .028, trim, rnd=.006, metal=1); h.spike((0, .46, -.02), (0, .02, -.11 * k), .022, metal); h.spike((0, .53, 0), (0, .07, 0), .018, trim); h.ring(-.25, .02, .008, trim)
    if feather is not None: [h.g('fe%d' % i).plate([(-.006, 0), (.006, 0), (.017, -.08), (.004, -.145), (-.014, -.09)], .003, T((.02 * math.cos(i * 2.1), .37, .02 * math.sin(i * 2.1)), rot(.25 * math.cos(i * 2.1 + 1), i * 2.1, .2)), (feather, tone(feather, .6))) for i in range(3)]
def staff(h, wood, trim, glow, top='crystal', k=1.0, metal=0, lo=-.78, hi=.78):
    h.pole(lo, hi, .0185 * k ** .5, wood, metal=metal); h.ring(lo + .02, .02, .01, trim); h.spike((0, lo + .02, 0), (0, -.07, 0), .02, trim)
    [h.ring(y, .022, .007, trim) for y in (hi - .24, hi - .21)]; g = h.g('neck', .008); g.lathe([(.001, 0), (.024, 0), (.04, .03), (.026, .06), (.034, .1), (.05, .135), (.001, .135)], T((0, hi - .06, 0), None, k), trim, metal=1); y = hi + .07 * k
    if top == 'crystal':
        for i in range(3): a = i / 3 * 2 * PI + .5; c, z = math.cos(a), math.sin(a); g = h.g('prong%d' % i, .004); g.tube([(c * .03 * k, y - .02, z * .03 * k), (c * .095 * k, y + .07 * k, z * .095 * k), (c * .085 * k, y + .19 * k, z * .085 * k), (c * .035 * k, y + .27 * k, z * .035 * k)], [.018 * k, .016 * k, .012 * k, .002], (trim, tone(trim, 1.2)), metal=1)
        h.crystal(y - .01, .05 * k, .25 * k, glow)
    if top == 'orb':
        h.gem((0, y + .1 * k, 0), .078 * k, glow); h.gem((-.02, y + .13 * k, .03), .05 * k, tone(glow, 1.5), name='gem')
        for i in range(4): a = i / 4 * 2 * PI; c, z = math.cos(a), math.sin(a); h.g('claw%d' % i, .004).tube([(c * .03, y - .01, z * .03), (c * .1 * k, y + .05 * k, z * .1 * k), (c * .085 * k, y + .15 * k, z * .085 * k)], [.017, .013, .002], trim, metal=1)
    if top == 'root': # living wood curling round a light
        for i in range(4):
            a = i / 4 * 2 * PI; P = [(.02 * math.cos(a), y - .1, .02 * math.sin(a))] + [((.03 + .085 * math.sin(PI * t)) * k * math.cos(a + 2.2 * t), y - .08 + .36 * k * t, (.03 + .085 * math.sin(PI * t)) * k * math.sin(a + 2.2 * t)) for t in (.25, .5, .75, 1)]; h.g('root', .006).tube(P, [.02, .018, .015, .011, .003], (wood, tone(wood, 1.25)), relief=BARK, n=4)
        h.gem((0, y + .07 * k, 0), .042 * k, glow)
        for i in range(7): a = i * 2.4; t = .2 + .1 * i; c, z = math.cos(a), math.sin(a); h.g('leaf%d' % i).plate([(0, 0), (.02, .025), (.022, .05), (0, .09), (-.022, .05), (-.02, .025)], .0035, T((c * .085 * k, y - .08 + t * .4 * k, z * .085 * k), rot(0, PI / 2 - a, 0) @ rot(.9)), (tone(0x5f8f3c, .8), 0x9ccb58), bend=6)
    if top == 'skull':
        S_ = T((0, y + .09 * k, .0), rot(-PI / 2, 0, 0) @ rot(0, PI, 0), k); b0 = h.x.base; h.x.base = b0 @ S_; g = h.g('sk', .02); g.ell((0, .02, -.01), (.062, .06, .072), 0xdccfa8, relief=(1, .001, 60)); g.box((0, -.045, .03), (.032, .028, .03), 0xcfc09a, r=.012); [g.cut(g.ell, (q * .025, .005, .06), (.017, .017, .02), 0x180c18, k=.004, carvepaint=True) for q in (-1, 1)]; [h.g('se').ell((q * .025, .005, .045), .01, glow, glow=1) for q in (-1, 1)]
        for q in (-1, 1): g = h.g('sh%d' % q, .004); g.tube([(q * .045, .05, -.01), (q * .11, .1, -.01), (q * .13, .18, .01), (q * .09, .25, .03)], [.021, .019, .013, .002], (0x4a3c34, 0xb8a684), relief=(6, .002, 110))
        h.x.base = b0
    if top == 'crook':
        P = [(0, y - .06, 0)] + [(0, y + .115 * k + .105 * k * math.sin(a), .105 * k * math.cos(a)) for a in np.linspace(-PI * .75, PI * 1.02, 9)]; h.g('crook', .004).tube(P, [.02] * 7 + [.016, .012, .006], (trim, tone(trim, 1.15)), metal=1); h.gem((0, y + .115 * k, 0), .036 * k, glow)
        for i in range(8): a = i / 8 * 2 * PI; h.g('ray%d' % i).cone((0, y + .115 * k + .045 * k * math.sin(a), .045 * k * math.cos(a)), (0, y + .115 * k + .08 * k * math.sin(a), .08 * k * math.cos(a)), .007, .001, trim, metal=1)
def bow(s, wood, trim, k=1.0, glow=None, string=0xf0ead8, wing=False):
    h = Hold(s, 'l', k)
    with h:
        x = h.x; P = [(0, .0), (.022, .1), (.012, .26), (-.05, .43), (-.105, .56), (-.085, .655), (-.05, .69)]
        for q in (-1, 1): h.g('limb', .01).tube([(p[0] * 1, q * p[1], 0) for p in P], [.022, .02, .0185, .016, .013, .011, .005], (wood, tone(wood, 1.2)), relief=WOOD, flat=1.2, n=4); [h.g('bt').torus((p[0], q * p[1], 0), .021, .007, trim, R=rot(0, 0, q * a), metal=1) for p, a in ((P[1], 0), (P[2], .3), (P[3], .5))]
        for q in (-1, 1):
            if wing: [h.g('bw%d%d' % (q, i)).plate([(0, 0), (.05 + .02 * i, .03), (.085 + .03 * i, .1), (.02, .07)], .006, T((.0 - .02 * i, q * (.16 + .1 * i), 0), rot(0, 0, 0) @ np.diag([1, q, 1.])), trim, metal=1, edge=.02) for i in range(3)]
            h.g('string').cone((-.066, q * .672, 0), (-.105 / k, 0, 0), .0028, .0028, string if glow is None else glow, glow=.8 if glow is not None else 0, w=[(0, 'hand_l'), (1, 'nock')])
        h.g('bg', .002); [x.torus((.004, y, 0), .023, .006, 0x3a2418, relief=LEATHER_R) for y in np.arange(-.06, .065, .012)]
def arrow(s, k=1.0, fletch=0x9ccb58, metal=0xc8ccd8):
    """The arrow on the string; the game hides it when it is not needed."""
    x = s.x; o = s.j('arrow'); W = 'arrow'; x.group('sarrow', 0); x.cone(o, o + v3(.72, 0, 0), .0052, .005, 0xa88454, w=W); x.group('shead', 0); x.cone(o + v3(.71, 0, 0), o + v3(.8, 0, 0), .017, .001, metal, metal=1, flat=.4, w=W)
    for q in range(3): x.group('sfl%d' % q, 0); x.plate([(0, .02), (.022, .035), (.022, .1), (0, .125)], .002, T(o, frame((1, 0, 0)) @ rot(0, q * 2.09, 0)), fletch, w=W)
def quiver(s, c, trim, fletch=0xd8d0b0, side=-1):
    x = s.x; x.group('quiver', .004); a, b = v3(side * -.02, s.s1[1] - .02, -.19 * s.bulk - .01), v3(side * .15, s.nk[1] + .035, -.205 * s.bulk - .01); x.cyl(a, b, .046, .062, (tone(c, .8), c), w='spine_03', relief=LEATHER_R, rnd=.01); d = (b - a) / np.linalg.norm(b - a); x.group('qt'); [x.torus(a + d * t * np.linalg.norm(b - a), r, .008, trim, R=frame(d), metal=1, w='spine_03') for t, r in ((.12, .05), (.93, .062))]
    for i in range(6): p = b + v3(math.cos(i * 1.1) * .032, 0, math.sin(i * 1.1) * .032); e = p + d * (.12 + .02 * (i % 3)); x.group('arr'); x.cone(p - d * .05, e, .005, .005, 0x9a7448, w='spine_03'); [x.group('fl%d' % (i % 3)) or x.plate([(0, -.07), (.021, -.055), (.021, -.01), (0, .004)], .002, T(e, frame(d) @ rot(0, q * 2.09, 0)), fletch if i % 2 else trim, w='spine_03') for q in range(3)]
def shield(s, kind, face, trim, k=1.0, emblem=None, gem=None, metal=1, wood=False):
    x = s.x; e, h = s.el, s.ha; f = s.bulk ** .5; at = T((e[0] + (h[0] - e[0]) * .72, e[1] + .085 * f, e[2]), rot(-PI / 2), k); W = 'lowerarm_l'
    if kind == 'round': P = arcpts(0, 0, .33, 0, 2 * PI * 23 / 24, 24)
    elif kind == 'kite': P = [(-.29, .3), (-.2, .36), (0, .4), (.2, .36), (.29, .3), (.31, .1), (.26, -.15), (.14, -.42), (0, -.58), (-.14, -.42), (-.26, -.15), (-.31, .1)]
    elif kind == 'tower': P = [(-.3, .46), (-.16, .54), (0, .57), (.16, .54), (.3, .46), (.33, .0), (.3, -.5), (.12, -.56), (0, -.52), (-.12, -.56), (-.3, -.5), (-.33, 0)]
    elif kind == 'shell': P = [(0, -.3)] + [(.36 * math.sin(a) * (1 + .05 * (i % 2)), .05 + .32 * math.cos(a) * (1 + .05 * (i % 2)) * 1.0) for i, a in enumerate(np.linspace(2.4, -2.4, 17))]
    else: P = [(-.3, .42), (.3, .42), (.31, -.42), (-.31, -.42)]
    inner = [(p[0] * .87, p[1] * .87) for p in P]; bend = .55 if kind != 'round' else .35; by = .0 if kind != 'round' else .35; x.group('shr', 0); x.plate(P, .02, at, (tone(trim, .8), tone(trim, 1.1)), bend=bend, bendy=by, metal=1, rnd=.01, w=W); x.group('shf', 0); x.plate(inner, .026, at, (tone(face, .7), tone(face, 1.1)), bend=bend, bendy=by, metal=0 if wood else metal * .6, rnd=.006, relief=WOOD if wood else DENT, w=W)
    P3 = lambda u, v, d=0: (at @ np.array([u, v, .026 + d - bend * u * u - by * v * v, 1]))[:3]
    if emblem: emblem(x, P3, at, W, trim, gem)
    else:
        x.group('boss', 0); m = T(P3(0, .02), rot(PI / 2 - PI / 2) @ rot(0, 0, 0), k); x.lathe([(.001, .07), (.05, .06), (.085, .03), (.1, .0)], m, trim, shell=.01, metal=1, w=W); [x.ell(P3(math.cos(a) * .135, .02 + math.sin(a) * .135), .013, tone(trim, 1.2), metal=1, w=W) for a in np.arange(8) * PI / 4]
        if gem is not None: x.group('sgem'); x.ell(P3(0, .02, .065), .034 * k, gem, glow=.9, w=W)
def tome(s, c, trim, glow, side='l'):
    h = Hold(s, side)
    with h:
        x = h.x; b0 = x.base; x.base = b0 @ T((-.035, .0, .0), rot(0, 0, 0)); h.g('cover'); [x.box((-.012, .0, q * .075), (.008, .125, .078), (tone(c, .8), c), R=rot(0, q * -.22, 0), r=.006, relief=LEATHER_R) for q in (-1, 1)]; h.g('pages'); [x.box((.008, 0, q * .07), (.012, .112, .068), 0xe8dcb8, R=rot(0, q * -.22, 0), r=.006, relief=(4, .001, 380)) for q in (-1, 1)]; h.g('runes'); [x.box((.022, .075 - i * .032, q * .066), (.003, .006, .04 - .008 * (i % 3)), glow, R=rot(0, q * -.22, 0), r=.002, glow=1) for q in (-1, 1) for i in range(5)]; h.g('bk'); [x.box((-.016, a * .108, q * .13), (.01, .02, .022), trim, r=.004, R=rot(0, q * -.22, 0), metal=1) for q in (-1, 1) for a in (-1, 1)]; x.base = b0
