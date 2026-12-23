"""What stands in the dungeons, place by place. Each piece is modelled about one unit tall and scaled up on export."""
from arms import *
IRON2, GOLD2, WD, WD2 = 0x6e6a78, 0xe6b04a, 0x9a6236, 0x6e4426
KITS = {}
def kitof(f): KITS[f.__name__] = f; return f
class Piece(Clay):
    def __init__(s): super().__init__(None, mirror=False)
def item(name, unit=1.0, tris=900, dens=1.0, **look):
    def w(fn): s = Piece(); s.group('a', .01); fn(s); LIST.append((name, s, unit, tris, dens, look)); return fn
    return w
LIST = []
STN = (7, .0045, 10); ROUGH = (1, .005, 13); GRAIN = (2, .0035, 46, .1)
q_ = lambda seed: np.random.default_rng(seed)
def two(c, a=.72, b=1.15): return (tone(c, a), tone(c, b))
# ------------------------------------------------------------------ rock
def cliff(s, c, seed, wide=1.0, tall=1.4, deep=.42, blocky=.0, lean=.06, slabs=11, relief=ROUGH, columns=False, c2=None):
    """A wall of big broken blocks: front at z = 0, back into the rock."""
    q = q_(seed)
    if columns: # basalt
        n = 9
        for r in range(2):
            for i in range(n):
                x = -wide / 2 + (i + .5 * r + .25) * wide / n; h = tall * (.62 + .42 * q.random()) * (1 if r else .72 + .3 * math.sin(i)); w = wide / n * .62; s.group('c%d%d' % (r, i % 9), 0); s.cyl((x, -.02, -.1 - .16 * r + .05 * q.random()), (x + (q.random() - .5) * .04, h, -.13 - .18 * r), w, w * .94, two(tone(c, .85 + .3 * q.random())), rnd=.012, relief=relief) if False else s.lathe([(.001, 0), (w, 0), (w * .97, h - .02), (w * .88, h), (.001, h + .01)], T((x, -.02, -.08 - .17 * r + .06 * q.random()), rot(.03 * (q.random() - .5), q.random(), .04 * (q.random() - .5))), two(tone(c, .85 + .3 * q.random())), sides=6, facet=.075, rnd=.006, relief=relief)
        s.group('back'); s.box((0, tall * .36, -.38), (wide * .5, tall * .36, .14), tone(c, .6), r=.03); return
    rows = 4
    for r in range(rows):
        n = 2 + (r + seed) % 2
        for i in range(n):
            w = wide / n * (.62 + .16 * q.random()); h = tall / rows * (.66 + .2 * q.random()); x = -wide / 2 + (i + .5) * wide / n + (q.random() - .5) * .1; y = tall * (r + .45) / rows; z = -.2 - lean * r * 1.0 - .06 * q.random(); s.group('r%d%d' % (r, i), .006); cc = tone(c if c2 is None or q.random() < .7 else c2, .82 + .36 * q.random()); s.box((x, y, z), (w, h, deep * .5), two(cc, .7, 1.15), R=rot((q.random() - .5) * .28, (q.random() - .5) * .5, (q.random() - .5) * .3), r=.028 + .02 * q.random(), taper=(q.random() - .5) * .3, relief=relief); s.box((x + (q.random() - .5) * w, y + (q.random() - .5) * h, z + .08), (w * .5, h * .55, deep * .42), two(tone(cc, 1.06), .7, 1.15), R=rot((q.random() - .5) * .5, (q.random() - .5) * .9, (q.random() - .5) * .7), r=.022, relief=relief, k=.0)
    for i in range(slabs // 3): x = (q.random() - .5) * wide; s.group('f%d' % i, .005); k = .07 + .07 * q.random(); s.box((x, k * .5, .02 + .05 * q.random()), (k * 1.2, k, k), two(tone(c, .9 + .3 * q.random())), R=rot(*(q.random(3) * 1.2)), r=.02, relief=relief)
def boulder(s, c, seed, relief=ROUGH, flat=.8):
    q = q_(seed)
    for i in range(6): k = (.5, .36, .33, .28, .22, .18)[i]; a = q.random() * 6.28; o = 0 if i == 0 else .3 + .05 * i; s.group('b%d' % i, .01); s.box((math.cos(a) * o, k * flat * .8, math.sin(a) * o), (k * .86, k * flat, k * .8), two(tone(c, .8 + .35 * q.random()), .65, 1.18), R=rot(*((q.random(3) - .5) * 1.1)), r=k * .1, taper=(q.random() - .5) * .4, relief=relief)
def spikes_up(s, c, seed, n=5, h=1.0, r=.16, relief=ROUGH, spread=.24, down=False):
    q = q_(seed)
    for i in range(n): a = i * 2.4; o = 0 if i == 0 else spread * (.7 + .5 * q.random()); hh = h if i == 0 else h * (.3 + .4 * q.random()); rr = r if i == 0 else r * (.5 + .3 * q.random()); x, z = math.cos(a) * o, math.sin(a) * o; s.group('s%d' % i, .02); P = curve([(.0008, hh), (rr * .16, hh * .82), (rr * .42, hh * .45), (rr * .85, hh * .12), (rr * 1.15, 0)], 3); P = [(p[0], p[1]) for p in P] + [(.001, 0)]; s.lathe(P, T((x, 0, z), rot((q.random() - .5) * .16, 0, (q.random() - .5) * .16) @ (np.diag([1, 1, 1.])) ), two(c, .75, 1.2), relief=relief)
def crystals_(s, c, seed, n=7, stone=None, glow=.75):
    q = q_(seed)
    if stone is not None: s.group('st', .02); [s.box((math.cos(i * 2.1) * .2, .04, math.sin(i * 2.1) * .2), (.16, .09, .14), two(stone), R=rot(*q.random(3)), r=.03, relief=ROUGH) for i in range(4)]
    for i in range(n): a = i * 2.4; o = 0 if i == 0 else .14 + .1 * q.random(); h = 1.0 if i == 0 else .35 + .4 * q.random(); r = .12 if i == 0 else .05 + .05 * q.random(); t = 0.06 if i == 0 else .25 + .4 * q.random(); s.group('k%d' % i, 0); s.lathe([(.001, 0), (r * .8, 0), (r, h * .55), (r * .6, h * .82), (.001, h)], T((math.cos(a) * o, 0, math.sin(a) * o), rot(0, -a + PI / 2, 0) @ rot(t)), (tone(c, .45), tone(c, 1.35)), sides=6, facet=.085, glow=glow, rnd=.002)
# ------------------------------------------------------------------ green things
def tree(s, bark_, leaf, seed, h=1.5, twist=1.0, crown=7, blossom=None, bare=False):
    q = q_(seed); s.group('trunk', .05); P = [(0, -.02, 0), (.05 * twist, h * .2, .03), (-.05 * twist, h * .42, .05), (.06 * twist, h * .62, -.02)]; s.tube(P, [.15, .105, .09, .075], two(bark_, .7, 1.1), relief=(2, .012, 26, .14), n=4); [s.tube([(0, .1, 0), (math.cos(a) * .16, .05, math.sin(a) * .16), (math.cos(a) * .34, -.03, math.sin(a) * .34)], [.085, .055, .012], two(bark_, .65, 1), relief=(2, .01, 26, .14)) for a in np.arange(5) * 1.257 + q.random()]
    tips = []
    for i in range(6): a = i * 2.4 + q.random() * .5; y0 = h * (.44 + .05 * i); r1 = .24 + .16 * q.random(); m = np.array([math.cos(a) * r1, y0 + .12, math.sin(a) * r1]); e = m + np.array([math.cos(a + .6) * .24, .16 + .1 * q.random(), math.sin(a + .6) * .24]); s.group('trunk', .03); s.tube([(.02 * twist, y0 - .05, 0), m, e], [.058, .036, .012], two(bark_, .75, 1.1), relief=(2, .008, 30, .14)); tips.append(e)
    if bare: return
    tips += [np.array([.04, h * .95, 0]), np.array([-.2, h * .8, .16])]
    for i, e in enumerate(tips): # clumps built of overlapping leaf fans
        R = .25 + .09 * q.random(); s.group('cl%d' % i, .03); cc = tone(leaf if blossom is None or i % 3 else blossom, .85 + .3 * q.random()); s.ell(e + [0, .02, 0], (R * .82, R * .6, R * .82), tone(cc, .5), relief=(1, .02, 14))
        for j in range(34):
            u = (j + .5) / 34; y = 1 - 1.55 * u; rr = math.sqrt(max(0, 1 - y * y)); b = j * 2.39996; d = np.array([math.cos(b) * rr, y, math.sin(b) * rr]); p = e + d * [R * .85, R * .62, R * .85]; s.group('lf%d' % ((i * 26 + j) % 44), 0); k = .095 + .035 * q.random(); s.plate([(0, -.2 * k), (.5 * k, .1 * k), (.42 * k, .7 * k), (0, 1.25 * k), (-.42 * k, .7 * k), (-.5 * k, .1 * k)], .006, T(p, frame(d + [0, -.75, 0], d)), (tone(cc, .7 + .25 * y), tone(cc, 1.05 + .35 * max(0, y))), bend=2.5)
def pine(s, bark_, leaf, seed, h=1.7, snow=False):
    q = q_(seed); s.group('trunk', .02); s.tube([(0, -.02, 0), (.01, h * .5, 0), (0, h * .97, 0)], [.085, .055, .015], two(bark_, .7, 1.1), relief=(2, .008, 30, .14)); [s.tube([(0, .06, 0), (math.cos(a) * .18, -.02, math.sin(a) * .18)], [.05, .012], bark_) for a in np.arange(4) * 1.57]
    for t in range(7):
        y = h * (.24 + .11 * t); R = .42 * (1 - t / 8.2); n = 11 - t
        for i in range(n): a = i / n * 6.283 + t * .5; d = np.array([math.cos(a), -.42 - .1 * q.random(), math.sin(a)]); s.group('b%d' % ((t * 11 + i) % 50), 0); L_ = R * (1 + .15 * q.random()); s.plate([(0, 0), (.24 * L_, .3 * L_), (.2 * L_, .7 * L_), (0, 1.12 * L_), (-.2 * L_, .7 * L_), (-.24 * L_, .3 * L_)], .012, T((0, y + .1, 0), frame(d, (0, 1, 0))), (tone(leaf, .6), tone(leaf, 1.25)), bend=-1.8, relief=(2, .008, 60, .2))
def fern(s, c, seed, n=9, l=.6, up=.9):
    q = q_(seed)
    for i in range(n):
        a = i / n * 6.283 + q.random() * .3; k = l * (.75 + .4 * q.random()); d = np.array([math.cos(a), 0, math.sin(a)]); s.group('f%d' % i, .004); P = [np.array([0, 0, 0.]), d * k * .35 + [0, k * up * .5, 0], d * k * .75 + [0, k * up * .62, 0], d * k * 1.1 + [0, k * up * .36, 0]]; s.tube(P, [.014, .012, .009, .003], tone(c, .7))
        for j in range(8):
            t = .18 + .8 * j / 8; f = t * 3; m = min(2, int(f)); p = P[m] + (P[m + 1] - P[m]) * (f - m); tdir = P[m + 1] - P[m]; tdir /= np.linalg.norm(tdir); side = np.cross(tdir, (0, 1, 0)); side /= np.linalg.norm(side) + 1e-6; w = k * .3 * math.sin(PI * (t * .85 + .12)); [s.plate([(0, 0), (.22 * w, .4 * w), (0, w), (-.22 * w, .4 * w)], .0045, T(p, frame(side * sg + tdir * .6, (0, 1, 0))), (tone(c, .75), tone(c, 1.3))) for sg in (1, -1)]
def bush(s, c, seed, berry=None):
    q = q_(seed); [s.group('m%d' % i, .03) or s.ell((math.cos(i * 2.1) * .2 * (i > 0), .2 + .05 * (i == 0), math.sin(i * 2.1) * .2 * (i > 0)), (.24, .2, .24), tone(c, .5), relief=(1, .02, 16)) for i in range(4)]
    for j in range(70): a = j * 2.4; u = (j + .5) / 70; y = 1 - u * 1.2; rr = math.sqrt(max(0, 1 - y * y)); d = np.array([math.cos(a) * rr, max(-.1, y), math.sin(a) * rr]); p = np.array([0, .18, 0]) + d * [.4, .3, .4]; k = .1; s.group('l%d' % (j % 44), 0); s.plate([(0, -.2 * k), (.5 * k, .2 * k), (.4 * k, .8 * k), (0, 1.3 * k), (-.4 * k, .8 * k), (-.5 * k, .2 * k)], .005, T(p, frame(d + [0, -.35, 0], d)), (tone(c, .7), tone(c, 1.05 + .3 * max(0, y))), bend=2.5)
    if berry is not None: s.group('be', 0); [s.ell((math.cos(i * 1.9) * .36, .22 + .16 * q.random(), math.sin(i * 1.9) * .36), .028, berry, glow=.25) for i in range(9)]
def shroom(s, cap_, spot, seed, n=5, stem=0xe0d4b8, glow=.35):
    q = q_(seed)
    for i in range(n):
        a = i * 2.4; o = 0 if i == 0 else .2 + .14 * q.random(); h = .8 if i == 0 else .22 + .3 * q.random(); R = h * (.5 + .15 * q.random()); x, z = math.cos(a) * o, math.sin(a) * o; tl = (q.random() - .5) * .3; s.group('m%d' % i, .01); s.tube([(x, -.02, z), (x + tl * h * .3, h * .5, z), (x + tl * h * .5, h * .92, z)], [h * .13, h * .085, h * .1], two(stem, .6, 1.1), relief=(2, .004, 50, .12)); at = T((x + tl * h * .5, h * .86, z), rot(tl * .4, 0, -tl)); s.group('c%d' % i, .01); s.lathe(curve([(h * .08, -.01 * h), (R * .8, -.1 * h), (R, -.03 * h), (R * .92, .14 * h), (R * .55, .32 * h), (.001, .4 * h)]), at, (tone(cap_, .7), tone(cap_, 1.25)), relief=(1, .004, 22), glow=glow * .5)
        for j in range(7): b = j * 2.4; t = math.sqrt((j + .4) / 8); p = (at @ np.array([math.cos(b) * R * t * .92, h * (.4 - .36 * t * t), math.sin(b) * R * t * .92, 1]))[:3]; s.paint('c%d' % i, s.ell, p, R * (.1 + .07 * q.random()), spot, soft=.004, glow=glow + .4)
# ------------------------------------------------------------------ wood and iron
def crate_(s, x=0, y=0, z=0, k=.5, yaw=0):
    b0 = s.base; s.base = b0 @ T((x, y, z), rot(0, yaw, 0), k); s.group('box', 0); [s.box((0, .16 + .225 * i, 0), (.46, .105, .46), two(tone(WD, .85 + .1 * i)), r=.012, relief=GRAIN) for i in range(4)]; s.group('fr', .003)
    for a in (-1, 1):
        for b in (-1, 1): s.box((a * .45, .5, b * .45), (.07, .5, .07), two(WD2, .8, 1.3), r=.014, relief=GRAIN)
        for yy in (.06, .94): s.box((0, yy, a * .46), (.44, .065, .065), two(WD2, .9, 1.35), r=.014); s.box((a * .46, yy, 0), (.065, .065, .44), two(WD2, .9, 1.35), r=.014)
        s.cone((-.36, .14, a * .47), (.36, .86, a * .47), .05, .05, two(WD2, .9, 1.3), flat=.5, ref=(0, 0, 1)); s.cone((a * .47, .14, -.36), (a * .47, .86, .36), .05, .05, two(WD2, .9, 1.3), flat=.5, ref=(1, 0, 0))
    s.group('na', 0); [s.ell((a * .45, yy, b * .525), .022, IRON2, metal=1) for a in (-1, 1) for b in (-1, 1) for yy in (.07, .93)]; s.base = b0
def barrel_(s, c=WD, hoop=IRON2, powder=False):
    s.group('st', 0)
    for i in range(12): a = i / 12 * 6.283; P = [(.3, .0), (.375, .28), (.39, .5), (.375, .72), (.3, .97)]; s.tube([(math.cos(a) * r, y, math.sin(a) * r) for r, y in P], [.088, .104, .108, .104, .088], two(tone(c, .85 + .25 * ((i * 5) % 4) / 3)), flat=.42, ref=(math.cos(a), 0, math.sin(a)), relief=GRAIN, k=.001)
    s.group('in'); s.cyl((0, .03, 0), (0, .95, 0), .31, .31, tone(c, .7), relief=(2, .003, 20, 1)); s.group('ho', 0); [s.cyl((0, y - .035, 0), (0, y + .035, 0), r, r, hoop, metal=1, rnd=.01, relief=DENT) for y, r in ((.16, .405), (.84, .405), (.38, .447), (.62, .447))]; [s.ell((math.cos(a) * .45, y, math.sin(a) * .45), .016, tone(hoop, 1.3), metal=1) for a in np.arange(6) * 1.047 for y in (.38, .62)]
    if powder:
        s.group('mk', 0); s.box((0, .5, .455), (.17, .15, .012), 0xf0dca8, r=.01); s.paint('mk', s.ell, (0, .53, .45), (.07, .065, .05), 0x2a1a1a, soft=.004); s.paint('mk', s.box, (0, .45, .45), (.035, .03, .05), 0x2a1a1a, soft=.004); [s.paint('mk', s.ell, (e * .028, .53, .45), (.017, .02, .05), 0xf0dca8, soft=.003) for e in (-1, 1)]; s.group('fu', .004); s.tube([(0, .94, 0), (.04, 1.05, 0), (-.02, 1.13, .03), (.03, 1.2, .05)], [.022, .02, .018, .014], 0xd8c49a); s.group('sp'); s.ell((.03, 1.22, .05), .035, 0xffb030, glow=1)
def chest_(s, lid=False, c=0x9a4a2a, tr=GOLD2):
    W, D, H = .62, .4, .42
    if not lid:
        s.group('b', 0); [s.box((0, .07 + .125 * i, 0), (W, .06, D), two(tone(c, .85 + .12 * i)), r=.012, relief=(2, .003, 9, 1)) for i in range(3)]; s.group('g', 0); [s.box((x, H * .5 - .01, 0), (.055, H * .5 + .01, D + .022), tr, r=.014, metal=1, relief=DENT) for x in (-.5, 0, .5)]; [s.box((0, y, 0), (W + .02, .034, D + .02), tr, r=.012, metal=1, relief=DENT) for y in (.03, H - .02)]; [s.box((x, .2, z), (.07, .2, .07), tr, r=.02, metal=1) for x in (-.58, .58) for z in (-.37, .37)]; s.group('in', 0); s.box((0, H - .015, 0), (W - .05, .02, D - .05), 0x5a2a18, r=.004); q = q_(4); s.group('co', 0); [s.cyl(p, p + v3(.006 * (q.random() - .5), .013, .006 * (q.random() - .5)), .05, .05, (0xf0b83c, 0xffe48a), rnd=.004, metal=1, glow=.25) for p in [v3((q.random() - .5) * 1.0, H + .01 + .05 * q.random(), (q.random() - .5) * .58) for _ in range(46)]]; [s.ell((x, H + .07, z), (.045, .05, .045), cc, glow=.6) for x, z, cc in ((-.3, .1, 0xff5a6a), (.2, -.1, 0x5ad8ff), (.36, .14, 0x8aff7a))]; s.group('lk', 0); s.box((0, .27, D + .035), (.095, .115, .02), tone(tr, 1.1), r=.02, metal=1); s.cut(s.ell, (0, .29, D + .06), (.022, .022, .02), 0x1a1014, carvepaint=True); s.cut(s.box, (0, .25, D + .06), (.011, .035, .02), 0x1a1014, carvepaint=True); s.group('ha', 0); [s.torus((x * 1.02, .22, 0), .085, .016, tr, R=rot(0, 0, PI / 2), metal=1) for x in (-W, W)]
    else: # hinge along the back edge, at z = 0
        s.group('l', 0); n = 7
        for i in range(n): a = PI * (i + .5) / n; s.box((0, math.sin(a) * D * .72, D + math.cos(a) * D * .95), (W, .1, .035), two(tone(c, .85 + .06 * i)), R=rot(-a), r=.012, relief=(2, .003, 9, 1))
        s.group('g', 0); [s.tube([(x, math.sin(a) * D * .8, D + math.cos(a) * D * 1.02) for a in np.linspace(0, PI, 9)], [.045] * 9, tr, metal=1, relief=DENT, k=.0) for x in (-.5, 0, .5)]; s.box((0, .025, D), (W + .02, .028, D + .02), tr, r=.012, metal=1); s.group('gm'); s.ell((0, D * .4, D * 1.96), (.055, .06, .035), 0x5ad8ff, glow=.9); s.torus((0, D * .4, D * 1.94), .062, .016, tr, R=rot(PI / 2), metal=1)
def vase_(s, c=0xb8683c, band=0xe8c878, h=1.0): s.lathe(curve([(.001, 0), (.2, 0), (.24, .06), (.36, .36), (.33, .6), (.16, .78), (.13, .86), (.2, .97), (.17, .985), (.1, .88), (.001, .86)]), c=two(c), relief=(6, .0015, 160)); [s.paint('a', s.cyl, (0, y, 0), (0, y + t, 0), .5, .5, band, soft=.004) for y, t in ((.24, .03), (.5, .03), (.64, .02))]; [s.paint('a', s.ell, (math.cos(a) * .36, .39, math.sin(a) * .36), (.045, .07, .045), band, soft=.004) for a in np.arange(9) * .698]
def statue_base(s, c, w=.42): s.group('ba', 0); s.box((0, .06, 0), (w, .06, w), two(c), r=.015, relief=STN); s.box((0, .17, 0), (w * .84, .055, w * .84), two(tone(c, 1.05)), r=.012, relief=STN)
def robed(s, c, arms=True, hood=True, tall=1.0):
    """A stone keeper, hands together."""
    s.group('bo', .02); s.loft([(.2, .26, .22, 0, 0, .05), (.5, .2, .17, 0, .01, .07), (.85, .16, .13, 0, .01, .05), (1.05, .21, .14, 0, 0, .03), (1.2, .23, .12, 0, -.01, 0), (1.28, .1, .09, 0, 0, 0)], c=two(c), folds=11, relief=STN)
    if hood: s.group('hd', .02); s.ell((0, 1.4, -.01), (.12, .15, .135), two(c), relief=STN); s.cone((0, 1.45, -.05), (0, 1.52, -.14), .09, .02, c, k=.04); s.cut(s.ell, (0, 1.38, .13), (.075, .1, .08), tone(c, .4), k=.012, carvepaint=True); s.group('fc', .01); s.ell((0, 1.38, .05), (.06, .085, .06), tone(c, .8))
    if arms: s.group('ar', .02); [s.tube([(e * .2, 1.17, 0), (e * .27, .98, .06), (e * .15, .86, .17), (e * .03, .92, .2)], [.075, .085, .085, .04], two(c), relief=STN) for e in (-1, 1)]
def flame_(s, p, k, c=(0xff6a18, 0xffe070)): s.group('fl', .03); [s.tube([np.array(p) + [x * k, 0, z * k], np.array(p) + [x * 1.4 * k, .16 * k, z * 1.4 * k], np.array(p) + [x * .4 * k, h * k, z * .4 * k]], [.1 * k, .075 * k, .006], c, glow=1) for x, z, h in ((0, 0, .5), (.08, .03, .36), (-.07, .05, .4), (.01, -.09, .33))]
def pillar_masonry(s, c, trim, h=1.0, kind='round', bands=()):
    """One unit of width; stretched to the height of the room by the builder, so only the ends carry detail."""
    s.group('pb', 0); s.box((0, .035, 0), (.17, .035, .17), two(c), r=.01, relief=STN); s.box((0, .09, 0), (.15, .025, .15), two(tone(c, 1.08)), r=.01, relief=STN)
# ================================================================== the kits
@kitof
def felles():
    @item('kiste', 1.25, 2600, 1.5)
    def _(s): chest_(s)
    @item('lokk', 1.25, 1100, 1.4)
    def _(s): chest_(s, True)
    @item('kasse', 1.0, 900, .8)
    def _(s): crate_(s, k=.95)
    @item('toenne', 1.05, 1500, .8)
    def _(s): barrel_(s)
    @item('krutt', 1.0, 1700, .9)
    def _(s): barrel_(s, 0xb84a2c, 0x5a5664, True)
    @item('krukke', .85, 700, .7)
    def _(s): vase_(s)
    @item('piggplate', 1.0, 1500, .9)
    def _(s):
        s.box((0, .025, 0), (.47, .03, .47), two(0x8a8088), r=.015, relief=STN); s.group('r', 0); [s.box((0, .055, z * .43), (.46, .02, .035), IRON2, r=.01, metal=1) for z in (-1, 1)]; [s.box((x * .43, .055, 0), (.035, .02, .46), IRON2, r=.01, metal=1) for x in (-1, 1)]; [s.cut(s.cyl, (x * .24, .03, z * .24), (x * .24, .09, z * .24), .075, .075, 0x120c10, carvepaint=True) or s.torus((x * .24, .056, z * .24), .08, .014, IRON2, metal=1) for x in (-1, 0, 1) for z in (-1, 0, 1)]; [s.ell((x * .43, .075, z * .43), .024, 0xa09cb0, metal=1) for x in (-1, 1) for z in (-1, 1)]
    @item('pigger', 1.0, 900, .8, ground=False)
    def _(s): [s.lathe([(.001, .62), (.016, .5), (.05, .06), (.055, 0), (.001, 0)], T((x * .24, 0, z * .24), rot(.06 * z, 0, -.06 * x)), (0x5a5664, 0xe8ecf8), sides=4, facet=.1, metal=1) for x in (-1, 0, 1) for z in (-1, 0, 1)]; [s.paint('a', s.cyl, (x * .24, .44, z * .24), (x * .24, .7, z * .24), .06, .06, 0xa02828, soft=.03) for x in (-1, 0, 1) for z in (-1, 0, 1) if (x + z) % 2]
    @item('flammehode', 1.0, 2200, 1.0)
    def _(s): # a brass beast that breathes fire
        s.box((0, .16, -.05), (.36, .16, .34), two(0x7a7480), r=.03, relief=STN); s.group('h', .05); C = two(0xb87a34, .7, 1.2); K = dict(metal=.9, relief=DENT); s.ell((0, .56, -.02), (.27, .26, .3), C, **K); s.cone((0, .5, .15), (0, .46, .42), .2, .16, C, **K); s.cone((0, .4, .1), (0, .3, .36), .17, .12, C, **K); s.cut(s.cone, (0, .4, .2), (0, .39, .6), .07, .13, 0x2a100c, k=.02, carvepaint=True); [s.cone((e * .08, .72, .16), (e * .24, .7, .1), .06, .04, C, **K) for e in (-1, 1)]; s.group('ho', .01); [s.tube([(e * .2, .7, -.08), (e * .36, .86, -.12), (e * .34, 1.05, -.02)], [.07, .05, .006], (0x4a3430, 0xd8c8a0), relief=(6, .003, 90)) for e in (-1, 1)]; s.group('ey', 0); [s.ell((e * .13, .62, .22), (.045, .035, .03), 0xffb030, glow=1) for e in (-1, 1)]; s.group('te', 0); [s.cone((e * (.05 + .05 * i), .47 - .0 * i, .42 - .03 * i), (e * (.05 + .05 * i), .38, .44 - .03 * i), .02, .002, 0xf0e4c4) for e in (-1, 1) for i in range(3)]; s.group('gl'); s.ell((0, .39, .2), (.09, .08, .1), 0xff7a20, glow=1)
    @item('pilhode', 1.0, 2000, .9)
    def _(s): # a grinning stone totem
        c = 0x8f8a90; s.box((0, .1, 0), (.36, .1, .34), two(c), r=.02, relief=STN); s.box((0, .52, 0), (.3, .34, .28), two(c), r=.05, taper=.08, relief=STN); s.box((0, .96, 0), (.34, .1, .32), two(tone(c, 1.05)), r=.03, relief=STN); s.group('fa', .01); s.box((0, .74, .27), (.26, .05, .06), tone(c, 1.1), r=.02, relief=STN); s.box((0, .6, .3), (.05, .1, .06), tone(c, 1.1), r=.02, relief=STN); s.group('a'); [s.cut(s.box, (e * .14, .65, .3), (.07, .045, .07), 0x1a1016, R=rot(0, 0, e * -.2), k=.006, carvepaint=True) for e in (-1, 1)]; s.cut(s.box, (0, .4, .32), (.19, .075, .14), 0x1a1016, k=.006, carvepaint=True); s.group('ey'); [s.ell((e * .14, .65, .24), .035, 0xffa040, glow=1) for e in (-1, 1)]; s.group('ar', 0); s.cone((0, .4, .1), (0, .4, .32), .014, .014, WD); s.cone((0, .4, .3), (0, .4, .4), .035, .002, 0xc8ccd8, metal=1)
    @item('barrikade', 1.0, 1700, .9)
    def _(s): [s.group('p%d' % i, 0) or s.box((-.4 + .2 * i, .52 + .04 * (i % 2), 0), (.09, .52, .05), two(tone(WD, .8 + .12 * (i % 3))), R=rot(0, .05 * (-1) ** i, .03 * (-1) ** i), r=.015, relief=GRAIN) for i in range(5)]; [s.group('t%d' % i, 0) or s.cone((-.4 + .2 * i, 1.04 + .04 * (i % 2), 0), (-.4 + .2 * i, 1.2 + .04 * (i % 2), 0), .08, .005, two(WD, .9, 1.4), flat=.6) for i in range(5)]; s.group('c', 0); [s.box((0, y, .075), (.49, .07, .035), two(WD2, .9, 1.4), r=.014, relief=(2, .003, 9, 1)) for y in (.28, .78)]; s.cone((-.44, .3, .1), (.44, .78, .1), .06, .06, two(WD2, .9, 1.4), flat=.5, ref=(0, 0, 1)); s.group('i', 0); [s.ell((-.4 + .2 * i, y, .12), .024, IRON2, metal=1) for i in range(5) for y in (.28, .78)]
    @item('bjorn', 1.0, 700, .7)
    def _(s): s.torus((0, .05, 0), .36, .028, IRON2, metal=1, relief=DENT); s.box((0, .05, 0), (.4, .022, .05), IRON2, r=.01, metal=1); s.cyl((0, .04, 0), (0, .085, 0), .12, .11, 0x9a5a34, metal=1, relief=DENT); [s.torus((e * .46, .05, 0), .05, .016, IRON2, metal=1) for e in (-1, 1)]
    @item('bjornkjeft', 1.0, 900, .7, ground=False)
    def _(s): s.torus((0, 0, 0), .35, .024, 0x8a8696, R=rot(0, 0, 0), arc=1.5, metal=1, relief=DENT); [s.cone((math.sin(a) * .35, 0, math.cos(a) * .35), (math.sin(a) * .31, .15, math.cos(a) * .31), .032, .002, (0x7a7686, 0xe0e4f0), metal=1) for a in np.linspace(-1.4, 1.4, 9)]
    @item('hjul', 1.0, 1900, .9, ground=False)
    def _(s): [s.torus((0, 0, z), .46, .04, WD2, R=rot(PI / 2), relief=ROUGH) for z in (-.2, .2)]; [s.group('b%d' % (i % 7), 0) or s.box((math.cos(a) * .46, math.sin(a) * .46, 0), (.035, .05, .21), two(WD), R=rot(0, 0, a), r=.012) for i, a in enumerate(np.arange(14) * .4488)]; s.group('sp', 0); [s.cone((math.cos(a) * .5, math.sin(a) * .5, z), (math.cos(a) * .64, math.sin(a) * .64, z), .035, .003, 0xd0d4e0, metal=1) for a in np.arange(9) * .698 for z in (-.12, .12)]; s.group('ax', 0); [s.box((0, 0, z), (.43, .025, .02), WD2, R=rot(0, 0, a), r=.01) for a in (0, 1.047, 2.094) for z in (-.22, .22)]; s.cyl((0, 0, -.3), (0, 0, .3), .05, .05, IRON2, metal=1)
    @item('hamster', .42, 1300, .7)
    def _(s):
        C = 0xe0a050; F_ = (2, .012, 26, .3); s.group('b', .08); s.ell((0, .38, -.05), (.36, .34, .46), two(C), relief=F_); s.ell((0, .5, .38), (.28, .27, .28), C, relief=F_); s.ell((0, .24, .12), (.26, .2, .32), 0xfff0d8, relief=F_, k=.03); [s.ell((e * .14, .42, .52), (.15, .13, .13), 0xfff0d8, relief=F_) for e in (-1, 1)]; [s.ell((e * .2, .76, .28), (.1, .1, .04), C) for e in (-1, 1)]; s.group('e', 0); [s.ell((e * .13, .58, .6), .05, 0x181018) for e in (-1, 1)]; [s.ell((e * .15, .6, .64), .016, 0xffffff, glow=.8) for e in (-1, 1)]; s.ell((0, .49, .66), (.04, .03, .03), 0xe87a80); [s.ell((e * .2, .06, z), (.08, .06, .12), 0xf0b8a0) for e in (-1, 1) for z in (.2, -.3)]; s.group('hb', 0); s.torus((0, .72, .38), .2, .03, 0xd84a3a, R=rot(.5))
    @item('luke', 1.0, 500, .9)
    def _(s): [s.box((x * .47, .03, 0), (.045, .035, .5), two(0x7a7480), r=.01, relief=STN) or s.box((0, .03, x * .47), (.5, .035, .045), two(0x7a7480), r=.01, relief=STN) for x in (-1, 1)]
    @item('lukedor', 1.0, 500, .9, ground=False)
    def _(s): [s.group('p%d' % i, 0) or s.box((-.32 + .16 * i, 0, 0), (.074, .024, .42), two(tone(WD, .8 + .1 * (i % 3))), r=.01, relief=(2, .003, 60, .2)) for i in range(5)]; s.group('i', 0); [s.box((0, .028, z), (.4, .012, .035), IRON2, r=.006, metal=1) for z in (-.28, .28)]; s.torus((0, .05, .1), .06, .012, IRON2, metal=1)
    @item('gullhaug', 1.0, 1700, 1.0)
    def _(s): q = q_(9); s.group('m', .03); s.ell((0, 0, 0), (.62, .24, .5), 0xd89a2c, metal=1, relief=(1, .012, 24)); s.group('c', 0); [s.cyl(p, p + d * .02, .062, .062, (0xf0b83c, 0xffe89a), rnd=.005, metal=1, glow=.2) for p, d in [((v3(math.cos(a) * .62 * r, .25 * math.sqrt(max(0, 1 - r * r)) + .01, math.sin(a) * .5 * r)), v3((q.random() - .5) * 1.2 + math.cos(a) * r * .6, 1, (q.random() - .5) * 1.2 + math.sin(a) * r * .6) / 1.3) for a, r in [(i * 2.4, math.sqrt((i + .5) / 62)) for i in range(62)]]]; s.group('g', 0); [s.ell(p, .055, c, glow=.6) for p, c in (((.2, .24, .1), 0xff5a6a), ((-.25, .2, .16), 0x5ad8ff), ((-.05, .27, -.1), 0x9aff7a))]; s.group('k', .004); s.lathe([(.001, 0), (.07, 0), (.02, .03), (.02, .12), (.08, .18), (.1, .3), (.085, .3), (.001, .2)], T((.34, .14, -.12), rot(.5, 0, -.5)), GOLD2, metal=1)
    @item('fyrfat', 1.2, 2600, .9)
    def _(s): [s.tube([(math.cos(a) * .3, 0, math.sin(a) * .3), (math.cos(a) * .14, .34, math.sin(a) * .14), (math.cos(a) * .3, .68, math.sin(a) * .3)], [.03, .024, .028], IRON2, metal=1, relief=DENT) for a in np.arange(3) * 2.094]; s.group('b', 0); s.lathe(curve([(.02, .5), (.2, .54), (.36, .7), (.4, .82)]), c=two(0xa87a3c), shell=.024, metal=1, relief=DENT); s.torus((0, .82, 0), .4, .028, GOLD2, metal=1); s.group('k', .01); [s.box((math.cos(i * 2.4) * .2 * (i > 0), .76, math.sin(i * 2.4) * .2 * (i > 0)), (.08, .06, .07), (0x2a1a1c, 0xff7a20), R=rot(i, i * 2), r=.02, glow=.4) for i in range(6)]
    @item('lykt', .55, 800, .8, ground=False)
    def _(s): s.tube([(0, .5, 0), (0, .62, .25), (0, .48, .5), (0, .36, .5)], [.05, .04, .03, .02], IRON2, metal=1); s.box((0, .45, .02), (.12, .28, .03), two(IRON2), r=.02, metal=1, relief=DENT); s.group('l', 0); s.cyl((0, -.18, .5), (0, -.13, .5), .16, .17, GOLD2, metal=1); s.lathe([(.18, .16), (.1, .26), (.03, .34), (.001, .34)], T((0, 0, .5)), GOLD2, metal=1); [s.cone((math.cos(a) * .13, -.15, .5 + math.sin(a) * .13), (math.cos(a) * .13, .18, .5 + math.sin(a) * .13), .014, .014, GOLD2, metal=1) for a in np.arange(6) * 1.047]; s.group('g'); s.ell((0, .02, .5), (.1, .15, .1), 0xffd070, glow=1)
    @item('benk', 1.0, 700, .7)
    def _(s): [s.group('p%d' % i, 0) or s.box((0, .42, -.12 + .16 * i), (.9, .035, .075), two(tone(WD, .85 + .15 * i)), r=.014, relief=(2, .003, 9, 1)) for i in range(2)]; [s.group('l%d' % e, 0) or s.box((e * .74, .2, -.04), (.05, .2, .19), two(WD2, .8, 1.3), r=.02, relief=GRAIN) for e in (-1, 1)]; s.box((0, .2, -.04), (.72, .035, .03), WD2, r=.01)
    @item('bord', 1.0, 1700, .9)
    def _(s): [s.group('p%d' % i, 0) or s.box((0, .8, -.36 + .24 * i), (1.0, .04, .116), two(tone(WD, .8 + .1 * (i % 3))), r=.014, relief=(2, .003, 9, 1)) for i in range(4)]; [s.group('l', 0) or s.cone((x * .8, .0, z * .36), (x * .74, .77, z * .3), .06, .05, two(WD2, .8, 1.3), relief=GRAIN) for x in (-1, 1) for z in (-1, 1)]; s.group('bk', 0); [s.box((-.5, .87 + .07 * i, .05), (.17 - .01 * i, .032, .13), c, R=rot(0, .3 + .5 * i, 0), r=.008) or s.box((-.49, .87 + .07 * i, .056), (.17 - .01 * i, .022, .13), 0xf0e4c4, R=rot(0, .3 + .5 * i, 0), r=.004) for i, c in enumerate((0x8a2a2a, 0x2a5a8a, 0x3a7a3a))]; s.group('mu', .004); s.lathe([(.001, 0), (.08, 0), (.09, .16), (.075, .16), (.001, .05)], T((.1, .84, .16)), GOLD2, metal=1); s.group('ca', .01); s.lathe(curve([(.001, 0), (.09, 0), (.05, .08), (.04, .24), (.001, .25)]), T((.55, .84, -.1)), 0xf0dcb0, relief=(2, .006, 40, .2)); s.group('fl'); s.ell((.55, 1.13, -.1), (.022, .05, .022), 0xffc850, glow=1); s.group('sk', .02); s.ell((.2, .92, -.2), (.08, .085, .1), 0xe0d2a8); s.box((.2, .86, -.12), (.05, .035, .04), 0xd4c498, r=.015); [s.cut(s.ell, (.2 + e * .035, .925, -.11), (.022, .022, .03), 0x20141a, carvepaint=True) for e in (-1, 1)]
    @item('hodeskaller', .8, 1500, .8)
    def _(s):
        for i, (x, y, z, a) in enumerate(((0, 0, .1, .1), (.38, 0, -.05, -.5), (-.36, 0, 0, .6), (.05, .3, -.02, .2), (-.1, 0, -.36, 2.6))): R = rot(0, a, 0); o = np.array([x, y, z]); s.group('s%d' % i, .03); s.ell(o + [0, .2, 0], (.18, .185, .22), two(0xd8caa2), R=R, relief=(1, .003, 20)); s.box(o + R @ v3(0, .07, .12), (.1, .07, .08), 0xccbc92, R=R, r=.03); [s.cut(s.ell, o + R @ v3(e * .075, .2, .2), (.05, .05, .07), 0x20141c, R=R, k=.01, carvepaint=True) for e in (-1, 1)]; s.cut(s.ell, o + R @ v3(0, .12, .22), (.018, .035, .04), 0x20141c, R=R, carvepaint=True); s.group('t%d' % i, 0); [s.box(o + R @ v3((j - 1.5) * .038, .045, .195), (.015, .028, .014), 0xf0e6c8, R=R, r=.005) for j in range(4)]
    @item('bein', 1.0, 900, .6)
    def _(s): q = q_(6); [s.group('b%d' % i, .02) or (s.cone(p, p + d, .025, .025, two(0xd8caa2)), s.ell(p, .045, 0xe4d8b4), s.ell(p + d, .045, 0xe4d8b4)) for i, (p, d) in enumerate([(v3((q.random() - .5) * .9, .035 + .03 * i, (q.random() - .5) * .9), v3(math.cos(i * 1.3), .02, math.sin(i * 1.3)) * .42) for i in range(6)])]; s.group('r', .01); [s.tube([(-.1 + .1 * i, .03, -.3), (-.12 + .1 * i, .24, -.18), (-.1 + .1 * i, .2, .02)], [.02, .02, .008], 0xd0c298) for i in range(4)]
    @item('vaapen', 1.1, 2000, .9)
    def _(s): [s.box((x * .55, .5, 0), (.05, .5, .08), two(WD2, .8, 1.3), r=.015, relief=GRAIN) for x in (-1, 1)]; [s.box((0, y, z), (.6, .04, .035), two(WD, .8, 1.2), r=.012, relief=(2, .003, 9, 1)) for y, z in ((.28, .09), (.82, .02))]; [s.group('w%d' % i, 0) or s.plate([(-.04, .3), (.04, .3), (.045, .95), (0, 1.1), (-.045, .95)], .014, T((-.38 + .25 * i, .02, .13), rot(-.1)), (0x8a8ea0, 0xe0e6f4), edge=.03, metal=1) for i in (0, 1)]; [s.group('h%d' % i, 0) or (s.box((-.38 + .25 * i, .3, .12), (.1, .022, .03), GOLD2, r=.008, metal=1), s.cone((-.38 + .25 * i, .12, .13), (-.38 + .25 * i, .3, .12), .02, .02, 0x4a2a1c)) for i in (0, 1)]; s.group('ax', 0); s.cone((.14, .02, .14), (.14, 1.05, .05), .022, .022, WD); s.plate([(0, -.1), (.14, -.16), (.2, 0), (.14, .16), (0, .1)], .018, T((.15, .9, .07), rot(-.1)), (0x8a8ea0, 0xe0e6f4), edge=.05, metal=1); s.group('sh', 0); s.cyl((.38, .36, .11), (.38, .37, .17), .2, .19, 0x2f5fae, metal=.4, relief=DENT); s.torus((.38, .365, .15), .2, .022, GOLD2, R=rot(PI / 2 - .1), metal=1); s.ell((.38, .37, .17), .05, GOLD2, metal=1)
@kitof
def solkloster():
    C = 0xd4bc90; D = 0xc0a47c
    @item('statue', 2.2, 1900, 1.0)
    def _(s): statue_base(s, C); robed(s, C); s.group('be', .004); s.lathe(curve([(.02, .2), (.06, .19), (.08, .1), (.12, .02), (.13, 0)]), T((0, .74, .24)), GOLD2, shell=.014, metal=1, relief=DENT); s.torus((0, .97, .24), .03, .012, GOLD2, R=rot(PI / 2), metal=1); s.group('su', 0); s.torus((0, 1.42, -.14), .24, .016, GOLD2, R=rot(PI / 2), metal=1); [s.cone((math.sin(a) * .25, 1.42 + math.cos(a) * .25, -.14), (math.sin(a) * .34, 1.42 + math.cos(a) * .34, -.14), .02, .003, GOLD2, metal=1) for a in np.arange(12) * .5236]
    @item('klokke', 2.0, 1800, .9)
    def _(s): [s.box((x * .5, .6, 0), (.07, .6, .09), two(WD2, .8, 1.3), r=.02, relief=GRAIN) for x in (-1, 1)]; [s.box((x * .5, .05, 0), (.1, .05, .26), two(WD2, .8, 1.3), r=.02) for x in (-1, 1)]; s.box((0, 1.24, 0), (.68, .08, .1), two(WD), r=.02, relief=(2, .003, 9, 1)); s.group('be', .004); s.lathe(curve([(.05, .5), (.14, .48), (.19, .3), (.23, .12), (.33, .01), (.34, -.02)]), T((0, .48, 0)), (0xb0782c, 0xf0c05a), shell=.022, metal=1, relief=DENT); [s.torus((0, y, 0), r, .012, 0xffd880, metal=1) for y, r in ((.5, .335), (.63, .24), (.86, .2))]; s.group('c'); s.ell((0, .46, 0), .06, IRON2, metal=1)
    @item('pult', 1.5, 1300, .8)
    def _(s): s.lathe(curve([(.001, 0), (.24, 0), (.22, .06), (.09, .14), (.07, .4), (.09, .62), (.16, .68), (.001, .7)]), c=two(C), relief=STN); s.group('t', 0); s.box((0, .76, .02), (.3, .03, .22), two(WD), R=rot(-.0 + .4), r=.015, relief=(2, .003, 9, 1)); s.group('b', 0); [s.box((e * .13, .815, .0), (.13, .02, .17), 0xf4e8cc, R=rot(.4, 0, e * -.08), r=.01, relief=(4, .001, 300)) for e in (-1, 1)]; s.box((0, .795, .01), (.28, .012, .19), 0x8a2a2a, R=rot(.4), r=.006); s.group('r', 0); s.box((0, .8, .2), (.015, .1, .004), 0xd84a3a, r=.002)
    @item('lysestake', 1.7, 1500, .8)
    def _(s): s.lathe(curve([(.001, 0), (.2, 0), (.18, .03), (.05, .08), (.03, .3), (.055, .42), (.03, .52), (.028, .8), (.05, .84), (.001, .86)]), c=GOLD2, metal=1); [s.group('ar', .004) or (s.tube([(0, .6, 0), (math.cos(a) * .16, .58, math.sin(a) * .16), (math.cos(a) * .24, .7, math.sin(a) * .24)], [.018, .016, .014], GOLD2, metal=1), s.cyl((math.cos(a) * .24, .7, math.sin(a) * .24), (math.cos(a) * .24, .72, math.sin(a) * .24), .045, .05, GOLD2, metal=1)) for a in np.arange(5) * 1.257]; s.group('c', 0); [s.cyl(p, np.array(p) + [0, .13, 0], .024, .022, 0xf4e4bc) or s.ell(np.array(p) + [0, .16, 0], (.014, .035, .014), 0xffc850, glow=1) for p in [(math.cos(a) * .24, .72, math.sin(a) * .24) for a in np.arange(5) * 1.257] + [(0, .86, 0)]]
    @item('ruin', 2.0, 1300, .8, top=(0x6f8f3c, .8, .62))
    def _(s): s.cyl((0, .0, 0), (0, .16, 0), .34, .32, two(C), rnd=.02, relief=STN); s.group('d', 0); [s.cyl((.01 * i, .16 + .26 * i, 0), (.01 * i, .41 + .26 * i, .01), .25, .245, two(tone(D, .92 + .1 * i)), rnd=.02, relief=STN) for i in range(3)]; s.cut(s.box, (.12, 1.02, 0), (.34, .12, .5), tone(C, .8), R=rot(0, .4, .5), carvepaint=True); s.group('f', 0); s.cyl((.5, .2, .1), (.72, .22, .5), .2, .2, two(D), rnd=.02, relief=STN); [s.group('b%d' % i, 0) or s.box((-.45 + .3 * i, .07, .42 - .2 * i), (.12, .08, .1), two(D), R=rot(i, i * 2), r=.025, relief=STN) for i in range(2)]
@kitof
def krypt():
    C = 0x7c869c; JA = 0x7affc0; BO = 0xd8caa2
    @item('statue', 2.3, 1900, 1.0)
    def _(s): statue_base(s, C); robed(s, C); s.group('fc'); s.group('ey', 0); [s.ell((e * .028, 1.4, .105), (.014, .011, .012), JA, glow=1) for e in (-1, 1)]; s.group('ur', .004); s.lathe(curve([(.001, 0), (.05, 0), (.1, .08), (.09, .16), (.05, .2), (.06, .23)]), T((0, .82, .24)), two(0x6a7488), metal=.4); s.group('fl', .02); s.tube([(0, 1.03, .24), (.02, 1.1, .24), (0, 1.2, .24)], [.045, .035, .003], (0x3ad89a, 0xd8ffe8), glow=1); s.group('wi', .008); [s.plate([(0, 0), (.16, .26), (.34, .36), (.42, .2), (.36, -.06), (.28, -.36), (.18, -.22), (.1, -.42), (.02, -.24)], .022, T((e * .1, 1.08, -.13), rot(0, e * .45, 0) @ np.diag([e, 1, 1.])), two(C), relief=(2, .008, 26, .3), edge=.04) for e in (-1, 1)]
    @item('gravkiste', 2.2, 1500, 1.0)
    def _(s): s.box((0, .05, 0), (.27, .05, .54), two(C), r=.015, relief=STN); s.box((0, .2, 0), (.22, .12, .49), two(tone(C, .9)), r=.012, relief=STN); s.group('l', 0); s.box((.03, .355, .02), (.26, .035, .53), two(tone(C, 1.08)), R=rot(0, .07, 0), r=.015, relief=STN); s.group('f', .02); K = dict(relief=STN); s.ell((.03, .41, -.36), (.06, .05, .075), tone(C, 1.1), **K); s.loft([(-.28, .1, .035), (0, .11, .05), (.32, .07, .03)], T((.03, .39, .06), rot(PI / 2, .07, 0)), tone(C, 1.1), relief=STN); s.group('s', 0); s.box((.03, .45, .1), (.012, .012, .26), tone(C, 1.25), R=rot(0, .07, 0), r=.005); s.box((.03, .45, -.08), (.06, .012, .014), tone(C, 1.25), r=.005); [s.group('p%d' % i, 0) or s.box((e * .225, .2, -.33 + .22 * i), (.012, .08, .07), tone(C, 1.15), r=.006, relief=STN) for i in range(4) for e in (-1, 1)]
    @item('gravstein', 1.4, 800, .8, top=(0x3f6a56, .7, .7))
    def _(s): P = [(-.3, 0), (.3, 0), (.31, .62), (.2, .84), (0, .93), (-.2, .84), (-.31, .62)]; s.plate(P, .085, T((0, 0, 0), rot(-.05, 0, .04)), two(C), rnd=.02, relief=STN); s.group('r', 0); s.plate([(p[0] * .78, .1 + p[1] * .78) for p in P], .095, T((0, 0, 0), rot(-.05, 0, .04)), tone(C, .85), rnd=.012, relief=STN); s.group('u', .01); s.ell((0, .56, .1), (.075, .085, .04), BO); s.box((0, .47, .1), (.045, .035, .03), BO, r=.012); [s.cut(s.ell, (e * .03, .56, .135), (.02, .022, .02), 0x1a1020, carvepaint=True) for e in (-1, 1)]; s.group('b'); s.box((0, .04, 0), (.42, .05, .18), two(C), r=.02, relief=STN)
    @item('gargoyle', 1.7, 2200, .9)
    def _(s): statue_base(s, C, .34); K = dict(relief=STN); c = two(tone(C, 1.02)); s.group('g', .04); s.ell((0, .5, -.03), (.17, .2, .16), c, **K); s.ell((0, .78, .12), (.13, .13, .14), c, **K); s.cone((0, .74, .2), (0, .7, .32), .075, .05, c, **K); [s.tube([(e * .12, .36, .02), (e * .24, .46, .14), (e * .2, .24, .18)], [.1, .07, .045], c, **K) for e in (-1, 1)]; [s.tube([(e * .15, .62, .02), (e * .23, .46, .14), (e * .15, .28, .24)], [.06, .05, .04], c, **K) for e in (-1, 1)]; s.group('h', .01); [s.tube([(e * .07, .88, .1), (e * .15, .98, .06), (e * .14, 1.08, .1)], [.035, .026, .004], tone(C, 1.2)) for e in (-1, 1)]; s.group('ey', 0); [s.ell((e * .055, .81, .235), .018, JA, glow=1) for e in (-1, 1)]; s.group('w', .006); [s.plate([(0, 0), (.12, .3), (.4, .42), (.5, .24), (.42, .1), (.4, -.08), (.28, -.02), (.2, -.16), (.1, -.1)], .016, T((e * .08, .56, -.14), rot(0, e * .5, 0) @ np.diag([e, 1, 1.])), c, edge=.03, **K) for e in (-1, 1)]
    @item('urne', 1.0, 700, .7)
    def _(s): vase_(s, 0x5a6480, 0x9ac8b0)
    @item('skallepilar', 1.9, 2400, .9)
    def _(s):
        statue_base(s, C, .3); s.group('c', 0); s.cyl((0, .2, 0), (0, 1.2, 0), .16, .15, tone(C, .6), relief=STN)
        for r in range(5):
            for i in range(6): a = i * 1.047 + r * .52; p = v3(math.cos(a) * .17, .3 + .18 * r, math.sin(a) * .17); R = rot(0, PI / 2 - a, 0); s.group('s%d' % ((r * 6 + i) % 30), .01); s.ell(p, (.07, .078, .07), two(tone(BO, .85 + .05 * r)), R=R); s.box(p + R @ v3(0, -.055, .04), (.035, .026, .025), tone(BO, .9), R=R, r=.01); [s.cut(s.ell, p + R @ v3(e * .026, .0, .062), (.017, .018, .02), 0x1a1020, R=R, carvepaint=True) for e in (-1, 1)]
        s.group('t', 0); s.box((0, 1.24, 0), (.26, .05, .26), two(C), r=.015, relief=STN); s.group('fl', .03); s.tube([(0, 1.3, 0), (.04, 1.42, 0), (0, 1.62, 0)], [.1, .08, .004], (0x3ad89a, 0xd8ffe8), glow=1)
@kitof
def gruve():
    C, C2 = 0x8a7664, 0x6e626a
    for i in range(3): item('klippe%d' % i, 5.0, 2000, .55)(lambda s, i=i: cliff(s, C, 20 + i, c2=0xa8703c))
    for i in range(2): item('stein%d' % i, 1.4, 500, .5)(lambda s, i=i: boulder(s, (C, C2)[i], 30 + i))
    @item('dryppstein', 2.6, 700, .5)
    def _(s): spikes_up(s, C, 5, 4)
    @item('krystall', 1.8, 1100, .8)
    def _(s): crystals_(s, 0x4ab4ff, 3, stone=C)
    @item('vogn', 1.25, 2200, 1.0)
    def _(s):
        s.group('b', 0); [s.box((0, .52, e * .36), (.56, .22, .03), two(0x8a6250), R=rot(e * -.12), r=.015, metal=.7, relief=DENT) or s.box((e * .56, .52, 0), (.03, .22, .36), two(0x7a5648), R=rot(0, 0, e * -.12), r=.015, metal=.7, relief=DENT) for e in (-1, 1)]; s.box((0, .32, 0), (.52, .03, .34), 0x5a4a4a, r=.01, metal=.7); s.group('r', 0); [s.box((0, .73, e * .39), (.62, .028, .032), IRON2, r=.01, metal=1) or s.box((e * .6, .73, 0), (.032, .028, .4), IRON2, r=.01, metal=1) for e in (-1, 1)]; s.group('w', 0); [s.cyl((x * .34, .16, z * .33), (x * .34, .16, z * .41), .15, .15, two(0x4a4652), metal=1, rnd=.012) or s.cyl((x * .34, .16, z * .4), (x * .34, .16, z * .45), .05, .04, GOLD2, metal=1) for x in (-1, 1) for z in (-1, 1)]; q = q_(3); [s.group('o%d' % i, 0) or s.box((-.4 + .2 * (i % 5), .74 + .05 * q.random(), -.2 + .2 * (i // 5)), (.12, .1, .11), two(tone(C, .8 + .3 * q.random())), R=rot(*q.random(3) * 3), r=.03, relief=ROUGH) for i in range(15)]; [s.group('k%d' % i, 0) or s.lathe([(.001, 0), (.05, 0), (.06, .14), (.001, .24)], T((x, .82, z), rot(.4 * i, i)), (0x2a7ad0, 0x9ae4ff), sides=6, facet=.09, glow=.9) for i, (x, z) in enumerate(((.2, .1), (-.15, -.08), (.0, .16)))]
    @item('hakke', 1.2, 1100, .7)
    def _(s): [s.box((0, y, 0), (.36, .18, .3), two(WD), r=.02, relief=(2, .003, 9, 1)) for y in (.18,)]; s.group('p', .004); s.cone((.1, .3, .1), (.42, 1.05, -.05), .026, .024, WD2, relief=GRAIN); s.tube([(.18, 1.06, .14), (.42, 1.08, -.05), (.62, .96, -.26)], [.008, .045, .006], (0x8a8c98, 0xe0e4f0), metal=1); s.group('l', 0); s.lathe([(.001, .36), (.1, .36), (.1, .4), (.001, .4)], T((-.16, 0, .05)), GOLD2, metal=1); s.ell((-.16, .5, .05), (.07, .09, .07), 0xffd070, glow=1); s.lathe([(.11, .6), (.03, .68), (.001, .68)], T((-.16, 0, .05)), GOLD2, metal=1); [s.cone((-.16 + math.cos(a) * .09, .4, .05 + math.sin(a) * .09), (-.16 + math.cos(a) * .09, .6, .05 + math.sin(a) * .09), .01, .01, GOLD2, metal=1) for a in np.arange(4) * 1.57]
    @item('statue', 2.1, 1700, .9)
    def _(s): statue_base(s, C); c = two(tone(C, 1.1)); K = dict(relief=STN); s.group('b', .04); s.ell((0, .52, 0), (.23, .26, .18), c, **K); s.ell((0, .92, .02), (.15, .16, .15), c, **K); [s.tube([(e * .2, .7, 0), (e * .32, .54, .08), (e * .12, .5, .2)], [.09, .08, .07], c, **K) for e in (-1, 1)]; [s.cone((e * .11, .4, 0), (e * .13, .24, .02), .1, .11, c, **K) for e in (-1, 1)]; s.cone((0, .9, .14), (0, .84, .27), .05, .06, c, **K); [s.cone((e * .13, .93, 0), (e * .33, 1.02, -.06), .05, .008, c, **K) for e in (-1, 1)]; [s.group('bd%d' % i, .01) or s.cone((x, .82, .12), (x * .8, .56 - .06 * (2 - abs(i - 2)), .19), .05, .012, tone(C, .95), relief=(2, .004, 50, .1)) for i, x in enumerate((-.1, -.05, 0, .05, .1))]; s.group('h', 0); s.lathe(curve([(.21, .0), (.17, .03), (.15, .1), (.08, .17), (.001, .19)]), T((0, .98, .01)), GOLD2, metal=.8, relief=DENT); s.group('p', .004); s.cone((.0, .24, .28), (0, .98, .26), .024, .022, WD2); s.tube([(-.22, .9, .27), (0, 1.0, .26), (.22, .9, .27)], [.006, .035, .006], 0xb8bccc, metal=1)
@kitof
def grotte():
    C, C2 = 0x567890, 0x4a6080; MO = (0x2f9a88, .85, .6)
    for i in range(3): item('klippe%d' % i, 5.0, 2000, .55, top=MO)(lambda s, i=i: cliff(s, C, 40 + i, c2=C2))
    for i in range(2): item('stein%d' % i, 1.4, 500, .5, top=MO)(lambda s, i=i: boulder(s, C, 50 + i))
    @item('dryppstein', 2.6, 800, .5)
    def _(s): spikes_up(s, 0x6a90a0, 6, 5)
    @item('storsopp', 4.2, 1900, .8)
    def _(s): shroom(s, 0x3a7ac8, 0xaef4ff, 3, 3, glow=.4)
    @item('sopper', 1.3, 1700, .7)
    def _(s): shroom(s, 0x8a4cc0, 0xffb8f0, 5, 7, glow=.5)
    @item('krystall', 1.9, 1100, .8)
    def _(s): crystals_(s, 0x5affe0, 8, stone=C)
    @item('statue', 2.2, 1700, .9, top=MO)
    def _(s): statue_base(s, C); K = dict(relief=STN); c = two(tone(C, 1.1)); s.group('b', .04); s.loft([(.2, .16, .15), (.5, .2, .18), (.8, .16, .14), (1.05, .15, .13)], c=c, **K); s.group('c', .01); s.lathe(curve([(.06, 0), (.36, -.05), (.42, .01), (.36, .15), (.2, .3), (.001, .34)]), T((0, 1.04, 0)), c, **K); s.group('f', 0); [s.ell((e * .07, .9, .125), (.03, .045, .02), 0x7affe8, glow=1) for e in (-1, 1)]; [s.group('sp%d' % i, 0) or s.ell((math.cos(a) * .27, 1.2, math.sin(a) * .27), (.05, .02, .05), 0x7affe8, glow=.8) for i, a in enumerate(np.arange(6) * 1.047)]; s.group('ar', .03); [s.tube([(e * .17, .72, 0), (e * .27, .56, .08), (e * .06, .52, .2)], [.06, .055, .05], c, **K) for e in (-1, 1)]; s.group('o'); s.ell((0, .56, .22), .075, 0x7affe8, glow=1)
    @item('bregne', 1.3, 1500, .6)
    def _(s): fern(s, 0x2fa890, 4, 9)
    @item('rot', 2.4, 1100, .5, top=MO)
    def _(s): [s.tube([(-.7, -.05, z), (-.35, .22 + .1 * i, z + .05), (.1, .18 + .13 * i, z - .05), (.45, .05, z + .1), (.8, -.06, z)], [.09, .08, .075, .06, .03], two(0x5a5058), relief=BARK) for i, z in enumerate((-.08, .06))]
@kitof
def skog():
    C, C2 = 0x98947e, 0x84867e; MO = (0x6a9a32, .95, .5); B_ = 0x7a5a3e
    for i in range(3): item('klippe%d' % i, 4.6, 2000, .55, top=MO)(lambda s, i=i: cliff(s, C, 60 + i, c2=C2))
    for i in range(2): item('stein%d' % i, 1.3, 500, .5, top=MO)(lambda s, i=i: boulder(s, C, 70 + i))
    @item('eik', 6.0, 5600, .75)
    def _(s): tree(s, B_, 0x5f9a34, 3, 1.4, 1.2)
    @item('host', 5.4, 5200, .7)
    def _(s): tree(s, 0x6a4c40, 0xe08a30, 7, 1.35, -1.3, blossom=0xd85a34)
    @item('gran', 5.5, 2600, .6)
    def _(s): pine(s, 0x6a4c38, 0x3f7a4a, 5)
    @item('stubbe', 1.4, 1200, .6, top=(0x6a9a32, .7, .75))
    def _(s): s.group('t', .04); s.lathe([(.3, .0), (.26, .2), (.27, .42), (.23, .46), (.001, .45)], c=two(B_), relief=(2, .014, 22, .14)); [s.tube([(math.cos(a) * .2, .14, math.sin(a) * .2), (math.cos(a) * .42, .05, math.sin(a) * .42), (math.cos(a) * .62, -.03, math.sin(a) * .62)], [.09, .06, .012], two(B_, .7, 1), relief=(2, .008, 26, .14)) for a in np.arange(5) * 1.257]; s.paint('t', s.cyl, (0, .435, 0), (0, .6, 0), .235, .235, 0xd8b078, soft=.004); [s.paint('t', s.torus, (0, .455, 0), r, .008, 0x9a6a40, soft=.004) for r in (.05, .1, .15, .2)]; s.group('m', .01); [s.lathe(curve([(.02, 0), (.07, -.01), (.075, .02), (.04, .06), (.001, .07)]), T((math.cos(a) * .27, y, math.sin(a) * .27)), (0xc84a30, 0xf08a50)) for a, y in ((.5, .3), (.9, .2), (2.8, .26))]
    @item('stokk', 2.4, 1200, .5, top=MO)
    def _(s): s.cone((-.62, .17, 0), (.62, .15, .06), .17, .15, two(B_), relief=(2, .012, 24, .14)); s.cut(s.cone, (.5, .15, .055), (.9, .15, .08), .1, .11, 0x3a2418, carvepaint=True); s.cone((-.2, .25, 0), (-.28, .46, .06), .05, .035, B_, relief=BARK, k=.03); s.group('m', .01); [s.lathe(curve([(.02, 0), (.06, -.01), (.065, .02), (.035, .05), (.001, .06)]), T((x, .31, .02)), (0xd8a050, 0xf8d890)) for x in (.05, .14, .26)]
    @item('busk', 1.7, 1900, .6)
    def _(s): bush(s, 0x4f8f34, 2, 0xe04a4a)
    @item('hostbusk', 1.5, 1800, .55)
    def _(s): bush(s, 0xd08434, 6)
    @item('bregne', 1.5, 1500, .6)
    def _(s): fern(s, 0x5a9a3a, 5, 10)
    @item('runestein', 2.0, 1300, .9, top=MO)
    def _(s): s.plate([(-.27, 0), (.28, 0), (.24, .7), (.1, 1.1), (-.08, 1.15), (-.24, .75)], .12, T((0, 0, 0), rot(-.04, 0, .03)), two(C), rnd=.05, relief=STN); s.group('r', 0); R_ = [[(-.1, .3), (-.1, .5), (.02, .42)], [(.1, .34), (.02, .44), (.12, .52)], [(-.06, .62), (.06, .74), (-.06, .82)], [(.06, .6), (.06, .72)], [(0, .9), (.05, .98), (-.04, 1.02)]]; [s.tube([(p[0], p[1], .125) for p in l], [.014] * len(l), 0x9affc0, glow=1, n=1) for l in R_]
    @item('statue', 2.3, 1900, .9, top=MO)
    def _(s): statue_base(s, C); K = dict(relief=STN); c = two(tone(C, 1.05)); s.group('b', .05); s.ell((0, .55, -.12), (.17, .2, .3), c, **K); s.ell((0, .62, .12), (.14, .2, .16), c, **K); s.cone((0, .72, .14), (0, 1.02, .24), .1, .08, c, **K); s.ell((0, 1.1, .28), (.08, .09, .1), c, **K); s.cone((0, 1.08, .34), (0, 1.02, .48), .055, .035, c, **K); [s.cone((e * .09, .5, z), (e * .09, .22, z + .02), .06, .035, c, **K) for e in (-1, 1) for z in (.16, -.3)]; [s.cone((e * .07, 1.14, .26), (e * .18, 1.18, .2), .035, .008, c, **K) for e in (-1, 1)]; s.group('an', .01); [(s.tube([(e * .04, 1.18, .24), (e * .14, 1.36, .2), (e * .26, 1.5, .22), (e * .28, 1.7, .3)], [.026, .022, .018, .004], c, **K), s.tube([(e * .13, 1.35, .2), (e * .1, 1.5, .28)], [.018, .004], c, **K), s.tube([(e * .25, 1.49, .22), (e * .38, 1.56, .26)], [.016, .004], c, **K)) for e in (-1, 1)]
    @item('ruin', 2.4, 1600, .7, top=MO)
    def _(s): [s.group('s%d' % i, 0) or s.box((-.02 * (i % 2), .11 + .22 * i, 0), (.24 - .01 * i, .108, .2), two(tone(C, .9 + .06 * (i % 3))), R=rot(0, .06 * (-1) ** i, .02 * (-1) ** i), r=.02, relief=STN) for i in range(5)]; s.group('t', 0); s.box((.18, 1.2, 0), (.42, .1, .22), two(C), R=rot(0, 0, .1), r=.02, relief=STN); [s.group('f%d' % i, 0) or s.box((.5 + .22 * i, .1, .1 - .2 * i), (.14, .1, .13), two(C), R=rot(i, i * 2, .4), r=.025, relief=STN) for i in range(2)]; s.group('v', .004); [s.tube([(x, 1.32, .2), (x + .05, .9, .24), (x - .03, .45, .22), (x + .04, .1, .25)], [.016, .014, .012, .006], 0x4f7a2c) for x in (-.12, .08)]; [s.group('l%d' % (i % 8), 0) or s.plate([(0, 0), (.035, .035), (0, .09), (-.035, .035)], .004, T((-.12 + .2 * (i % 2) + .03 * math.sin(i), 1.2 - .1 * i, .25), rot(.3, 0, PI + .6 * math.sin(i * 2))), (0x4f8a30, 0x9ac850)) for i in range(11)]
    @item('lyktestolpe', 2.6, 900, .6)
    def _(s): s.tube([(0, 0, 0), (.03, .5, 0), (-.02, .9, .0), (.08, 1.12, 0), (.26, 1.1, 0)], [.05, .042, .038, .03, .018], two(B_), relief=BARK); s.group('l', 0); s.cone((.26, 1.1, 0), (.26, 1.0, 0), .006, .006, IRON2); s.lathe([(.07, .92), (.02, .99), (.001, 1.0)], T((.26, 0, 0)), GOLD2, metal=1); s.cyl((.26, .73, 0), (.26, .755, 0), .06, .065, GOLD2, metal=1); [s.cone((.26 + math.cos(a) * .055, .75, math.sin(a) * .055), (.26 + math.cos(a) * .055, .93, math.sin(a) * .055), .007, .007, GOLD2, metal=1) for a in np.arange(4) * 1.57]; s.group('g'); s.ell((.26, .83, 0), (.04, .06, .04), 0xffe48a, glow=1)
@kitof
def pyramide():
    C, G, L_, TQ_ = 0xd8b27a, 0xf0b83c, 0x2a62b8, 0x30c0b4; SA_ = (0xe8c07a, .9, .7)
    def bands(s, h, r, y0): [s.paint('a', s.cyl, (0, y0 + .035 * i, 0), (0, y0 + .035 * i + .026, 0), r * 1.6, r * 1.6, (L_, G, 0xc8482c, TQ_)[i % 4], soft=.003) for i in range(6)]
    @item('soyle', 1.0, 2000, 1.3, ground=False)
    def _(s): # drawn 1 m wide and stretched in height
        s.lathe(curve([(.001, 0), (.3, 0), (.3, .035), (.22, .05), (.235, .3), (.215, .7), (.18, .8), (.2, .82), (.3, .9), (.36, .965), (.3, .985), (.001, .99)], 4), c=two(C), relief=(1, .002, 20), sides=14, facet=.022); bands(s, 1, .25, .55); bands(s, 1, .3, .07); s.group('p', 0); [s.plate([(0, 0), (.05, .05), (.04, .12), (0, .15), (-.04, .12), (-.05, .05)], .012, T((math.cos(a) * .23, .81, math.sin(a) * .23), rot(0, PI / 2 - a, 0) @ rot(.62)), (L_, TQ_) if i % 2 else (G, 0xfff0b0), bend=2) for i, a in enumerate(np.arange(14) * .4488)]
    @item('obelisk', 3.4, 1400, .8, top=SA_)
    def _(s): statue_base(s, C, .28); s.box((0, .72, 0), (.13, .5, .13), two(C), r=.01, taper=-.18, relief=STN); s.group('t', 0); s.lathe([(.001, .19), (.135, 0), (.001, 0)], T((0, 1.215, 0), rot(0, PI / 4, 0)), (G, 0xfff0b0), sides=4, facet=.2, metal=1); s.group('g', 0); [s.torus((0, .4 + .19 * i, .135 - .006 * i), .045, .01, (TQ_, G, L_, G)[i], R=rot(PI / 2), glow=.7 if i % 2 == 0 else .2) or s.box((0, .31 + .19 * i, .14 - .006 * i), (.06, .008, .006), G, r=.003, metal=1) for i in range(4)]
    @item('statue', 2.4, 2200, 1.0, top=SA_)
    def _(s): # a seated king with a sun for a crown
        s.box((0, .1, 0), (.34, .1, .4), two(C), r=.015, relief=STN); s.box((0, .42, -.14), (.27, .24, .2), two(tone(C, .95)), r=.015, relief=STN); s.box((0, .78, -.3), (.25, .4, .05), two(C), r=.02, relief=STN); K = dict(relief=STN); c = two(tone(C, 1.08)); s.group('b', .03); s.loft([(.62, .15, .12), (.85, .17, .12), (1.02, .23, .11), (1.1, .1, .08)], T((0, 0, -.12)), c, **K); [s.tube([(e * .1, .66, -.1), (e * .1, .64, .18), (e * .1, .24, .2)], [.085, .075, .06], c, **K) for e in (-1, 1)]; [s.tube([(e * .22, 1.02, -.12), (e * .24, .82, -.06), (e * .11, .74, .14)], [.055, .05, .045], c, **K) for e in (-1, 1)]; s.ell((0, 1.22, -.1), (.095, .12, .1), c, **K); s.group('h', .015); s.ell((0, 1.27, -.12), (.125, .1, .12), L_); s.cone((.12, 1.2, -.1), (.13, 1.02, -.03), .04, .045, L_); s.cone((-.12, 1.2, -.1), (-.13, 1.02, -.03), .04, .045, L_); [s.paint('h', s.box, (0, .98 + .06 * i, 0), (1, .013, 1), G, soft=.002) for i in range(8)]; s.group('s', 0); s.cyl((0, 1.5, -.13), (0, 1.5, -.1), .13, .13, (G, 0xfff0b0), metal=1); s.ell((0, 1.5, -.1), (.07, .07, .02), 0xff9a40, glow=.9); s.group('e', 0); [s.ell((e * .038, 1.225, -.015), (.02, .011, .01), TQ_, glow=1) for e in (-1, 1)]; s.group('sc', .004); s.cone((.11, .66, .2), (.11, 1.0, .1), .014, .014, G, metal=1)
    @item('sarkofag', 2.3, 2200, 1.0)
    def _(s):
        s.box((0, .06, 0), (.3, .06, .56), two(C), r=.015, relief=STN); s.group('k', .02); s.box((0, .22, .06), (.2, .1, .42), two(L_), r=.05, metal=.1); s.ell((0, .24, -.4), (.16, .13, .16), two(L_)); s.group('l', .02); s.box((0, .33, .1), (.17, .05, .38), G, r=.045, metal=1, relief=DENT); s.ell((0, .36, -.38), (.11, .1, .12), G, metal=1); s.box((0, .33, .48), (.11, .09, .05), G, r=.03, metal=1); [s.paint('l', s.box, (0, .4, -.02 + .1 * i), (.3, .3, .022), (L_, TQ_, 0xc8482c)[i % 3], soft=.003) for i in range(5)]; s.group('f', .01); s.ell((0, .43, -.38), (.07, .035, .085), 0xe8a868); [s.paint('f', s.ell, (e * .028, .46, -.4), (.016, .03, .009), 0x142a4a, soft=.002) for e in (-1, 1)]; s.group('a', .01); [s.tube([(e * .15, .39, -.18), (e * .06, .42, -.08), (-e * .06, .42, -.14)], [.03, .028, .022], (G, 0xfff0b0), metal=1) for e in (-1, 1)]
    @item('krukke', 1.0, 900, .7)
    def _(s): vase_(s, 0xd0a878, L_); s.group('h', .02); s.ell((0, 1.04, 0), (.15, .14, .15), two(0x4a4458)); s.cone((0, 1.02, .08), (0, .98, .26), .07, .04, 0x4a4458); [s.cone((e * .08, 1.12, -.02), (e * .1, 1.3, -.03), .05, .006, 0x4a4458) for e in (-1, 1)]; s.group('e', 0); [s.ell((e * .06, 1.08, .12), .02, G, glow=.8) for e in (-1, 1)]
    @item('palme', 4.8, 2400, .7)
    def _(s):
        s.group('t', .004); n = 13
        for i in range(n): t = i / n; x = .16 * math.sin(t * 1.5); s.lathe([(.001, 0), (.07 - .018 * t, 0), (.085 - .02 * t, .085), (.06, .1), (.001, .1)], T((x, t * 1.05, 0), rot(0, i, -.14 * math.cos(t * 1.5))), two(0x9a7448, .65, 1.15), relief=(2, .004, 40, .2))
        top = np.array([.16, 1.08, 0]); s.group('c'); [s.ell(top + [math.cos(a) * .07, -.05, math.sin(a) * .07], .05, 0x7a4a28) for a in np.arange(4) * 1.57]
        for i in range(10):
            a = i * .628; d = np.array([math.cos(a), 0, math.sin(a)]); u = .3 if i % 2 else .16; P = [top, top + d * .28 + [0, u, 0], top + d * .56 + [0, u * .7, 0], top + d * .8 + [0, -.12 + u * .2, 0]]; s.group('f%d' % i, .003); s.tube(P, [.016, .013, .009, .003], 0x5a7a34)
            for j in range(9): t = .12 + .86 * j / 9; f = t * 3; m = min(2, int(f)); p = P[m] + (P[m + 1] - P[m]) * (f - m); td = P[m + 1] - P[m]; td /= np.linalg.norm(td); sd = np.cross(td, (0, 1, 0)); sd /= np.linalg.norm(sd) + 1e-6; w = .27 * math.sin(PI * (t * .8 + .15)); [s.plate([(0, 0), (.16 * w, .35 * w), (0, w), (-.16 * w, .35 * w)], .005, T(p, frame(sd * sg + td * .7 + [0, -.35, 0], (0, 1, 0))), (tone(0x4f8a3a, .75), tone(0x7ab04a, 1.15))) for sg in (1, -1)]
    @item('sandhaug', 2.6, 500, .35)
    def _(s): s.group('d', .1); s.ell((0, -.08, 0), (.6, .26, .42), (0xc89850, 0xf0cc84), relief=(4, .004, 60)); s.ell((.34, -.1, .16), (.36, .2, .3), (0xc89850, 0xf0cc84), relief=(4, .004, 60)); s.group('v', .004); s.lathe(curve([(.001, 0), (.05, 0), (.09, .1), (.05, .2), (.06, .24)]), T((-.16, .1, .12), rot(.7, 0, .5)), 0xb8683c)
    @item('blokker', 2.0, 900, .6, top=SA_)
    def _(s): [s.group('b%d' % i, 0) or s.box(p, h, two(tone(C, .88 + .08 * i)), R=rot(*a), r=.025, relief=STN) for i, (p, h, a) in enumerate((((0, .17, 0), (.3, .17, .2), (0, .2, 0)), ((.42, .13, .22), (.18, .13, .16), (0, .8, 0)), ((-.05, .47, -.02), (.2, .13, .16), (0, -.3, .06)), ((-.42, .1, .2), (.13, .1, .14), (.3, 1, .2))))]
    @item('fat', 1.5, 2200, .8)
    def _(s): s.lathe(curve([(.001, 0), (.2, 0), (.16, .06), (.07, .16), (.09, .5), (.07, .56), (.001, .56)]), c=two(C), relief=STN); s.group('b', 0); s.lathe(curve([(.04, .56), (.22, .62), (.34, .76)]), c=G, shell=.022, metal=1, relief=DENT); s.torus((0, .76, 0), .34, .024, (G, 0xfff0b0), metal=1); s.group('k'); [s.box((math.cos(i * 2.4) * .16 * (i > 0), .72, math.sin(i * 2.4) * .16 * (i > 0)), (.07, .05, .06), (0x2a1a1c, 0xff7a20), R=rot(i, i * 2), r=.02, glow=.4) for i in range(6)]
@kitof
def hav():
    C = 0x74aca6; CO, PE, DP_ = 0xf0705a, 0xf4e8ec, 0x2a5a8a; MO = (0x3f8a5a, .75, .66)
    @item('soyle', 1.0, 2000, 1.3, ground=False)
    def _(s): # twisted shaft with shells
        s.group('sh', .01); s.lathe(curve([(.001, 0), (.31, 0), (.3, .035), (.24, .055), (.2, .07), (.19, .86), (.24, .885), (.34, .95), (.34, .985), (.001, .99)], 4), c=two(C), relief=(1, .002, 20)); [s.tube([(math.cos(a + t * 5) * .2, .08 + .77 * t, math.sin(a + t * 5) * .2) for t in np.linspace(0, 1, 9)], [.036] * 9, two(tone(C, 1.12)), k=.006) for a in np.arange(5) * 1.257]; s.group('s', 0); [s.plate([(0, 0), (.09, .03), (.1, .08), (.05, .115), (0, .125), (-.05, .115), (-.1, .08), (-.09, .03)], .014, T((math.cos(a) * .25, .86, math.sin(a) * .25), rot(0, PI / 2 - a, 0) @ rot(.5)), (CO, PE), bend=2, relief=(2, .004, 60, .2)) for a in np.arange(8) * .785]
    @item('korall0', 1.9, 2000, .7)
    def _(s):
        q = q_(3); s.group('c', .02)
        def br(p, d, l, r, n):
            e = p + d * l; s.tube([p, (p + e) / 2 + q.normal(size=3) * .03, e], [r, r * .85, r * .7], (tone(CO, .8), tone(0xffa088, 1.05)), relief=(1, .005, 40))
            if n == 0: s.ell(e, r * .95, 0xffd0c0); return
            for i in range(2 + (n > 1)): a = q.random() * 6.28; dd = d + np.array([math.cos(a), .35, math.sin(a)]) * 1.05; br(e, dd / np.linalg.norm(dd), l * .8, r * .72, n - 1)
        br(np.array([0, -.02, 0.]), np.array([0, 1, 0.]), .32, .07, 3)
    @item('korall1', 1.5, 1500, .7)
    def _(s): # brain coral and tubes
        s.group('b', .01); s.ell((-.12, .14, 0), (.32, .26, .3), two(0x9a6ad0), relief=(4, .014, 60)); [s.group('t%d' % i, 0) or s.lathe(curve([(.05, 0), (.065, h * .5), (.09, h), (.06, h), (.04, h * .7), (.001, h * .6)]), T((.24 + .13 * math.cos(i * 1.4), 0, .1 + .15 * math.sin(i * 1.4)), rot(.12 * math.sin(i * 2), 0, -.15 * math.cos(i * 1.4))), (0xd88a30, 0xffd870), relief=(6, .003, 70)) for i, h in enumerate((.55, .4, .62, .32, .46))]; s.group('s', .004); [s.tube([(-.3, .3, .16), (-.3 + .13 * math.cos(a), .33, .16 + .13 * math.sin(a))], [.032, .008], 0xff8a5a) for a in np.arange(5) * 1.257]
    @item('tang', 2.6, 1600, .5)
    def _(s): q = q_(5); [s.group('k%d' % i, .002) or s.tube([(x0 + .09 * math.sin(t * 5 + i), t * h, z0 + .07 * math.cos(t * 4 + i * 2)) for t in np.linspace(0, 1, 9)], [.02, .035, .045, .05, .05, .046, .04, .028, .004], (tone(0x2f7a4a, .7), tone(0x8ac85a, 1.1)), flat=.14, ref=(math.cos(i), 0, math.sin(i))) for i, (x0, z0, h) in enumerate([(math.cos(j * 2.4) * .2, math.sin(j * 2.4) * .2, .8 + .7 * q.random()) for j in range(10)])]
    @item('musling', 1.4, 1700, .9)
    def _(s):
        for up in (0, 1): s.group('m%d' % up, .004); m = T((0, .12, -.3), rot(-.95 if up else .08)); s.lathe(curve([(.001, -.0), (.2, .02), (.34, .09), (.4, .19)]) , m @ T((0, 0, .32), None) @ T((0, 0, 0), np.diag([1.15, -1 if up else 1, .95])) if False else T((0, .02 if not up else .3, 0 if not up else -.24), rot(0 if not up else -1.15) @ np.diag([1.15, 1, .95])), (0xa89ac8, PE), shell=.022, sides=13, facet=.05)
        s.group('t', .02); s.ell((0, .1, .02), (.32, .07, .26), 0xf0a0a8, relief=(1, .008, 14)); s.group('p'); s.ell((0, .22, .05), .12, 0xf4f8ff, glow=.75)
    @item('anker', 2.0, 1300, .8, top=MO)
    def _(s): R = rot(.25, 0, .3); at = lambda *p: R @ v3(*p) + v3(.1, .02, 0); K = dict(metal=.7, relief=(1, .006, 24)); c = two(0x7a6a64); s.group('a', .02); s.cone(at(0, .1, 0), at(0, 1.0, 0), .05, .045, c, **K); [s.tube([at(0, .08, 0), at(e * .25, .14, 0), at(e * .42, .38, 0)], [.06, .055, .03], c, **K) for e in (-1, 1)]; [s.plate([(-.09, -.04), (.09, -.04), (0, .16)], .03, T(at(e * .42, .36, 0), R @ rot(0, 0, e * -.5)), c, **K) for e in (-1, 1)]; s.cone(at(-.2, .86, 0), at(.2, .86, 0), .035, .035, c, **K); s.torus(at(0, 1.08, 0), .08, .024, c, R=R @ rot(PI / 2), **K); s.group('c', 0); [s.torus((-.05 - .1 * i, .06 + .02 * (i % 2), .1 + .05 * i), .06, .018, two(0x6a5e5c), R=rot(PI / 2 * (i % 2), .5), metal=.7) for i in range(6)]
    @item('statue', 2.4, 2100, 1.0, top=MO)
    def _(s): # the drowned king
        statue_base(s, C); K = dict(relief=STN); c = two(tone(C, 1.06)); s.group('b', .04); s.tube([(0, .24, .05), (.12, .4, -.02), (-.05, .62, 0), (0, .85, 0)], [.13, .17, .17, .15], c, relief=(3, .004, 22, 3), n=4); s.tube([(.05, .25, .1), (.3, .28, .16), (.36, .44, .1)], [.1, .06, .03], c, **K); s.loft([(.85, .15, .11), (1.02, .18, .12), (1.18, .23, .11), (1.26, .09, .08)], c=c, **K); s.ell((0, 1.38, .01), (.095, .115, .1), c, **K); [s.tube([(e * .22, 1.18, 0), (e * .32, 1.0, .05), (e * (.36 if e > 0 else .16), .92 if e < 0 else 1.1, .18)], [.055, .05, .035], c, **K) for e in (-1, 1)]; s.group('bd', .02); [s.cone((x, 1.32, .08), (x * 1.3, 1.1 + abs(x) * .6, .13), .035, .008, tone(C, .95), relief=(2, .003, 60, .1)) for x in (-.06, -.02, .02, .06)]; s.group('cr', .006); [s.cone((math.cos(a) * .085, 1.46, math.sin(a) * .09), (math.cos(a) * .12, 1.62, math.sin(a) * .125), .022, .004, (CO, 0xffd0c0)) for a in np.arange(7) * .8976]; s.group('tr', .004); s.cone((.37, .3, .2), (.37, 1.5, .18), .02, .018, GOLD2, metal=1); [s.cone((.37 + x, 1.48, .18), (.37 + x * 1.2, 1.72 - abs(x) * .6, .18), .018, .003, GOLD2, metal=1) for x in (-.09, 0, .09)]; s.box((.37, 1.48, .18), (.1, .016, .016), GOLD2, metal=1)
    @item('amfora', 1.0, 1500, .6, top=MO)
    def _(s): s.lathe(curve([(.001, 0), (.06, 0), (.24, .3), (.27, .55), (.12, .78), (.09, .92), (.15, 1.0), (.08, .96), (.001, .9)]), T((0, .16, 0), rot(.9, .4, 0)), two(0xc87a54), relief=(6, .0015, 160)); s.group('h', .01); s.group('b'); [s.group('n%d' % i, .004) or s.lathe([(.04, 0), (.025, .035), (.015, .035), (.001, .015)], T((.1 * math.cos(i * 2), .36 - .02 * i, .2 + .1 * i), rot(.6, i)), 0xe8e0d0) for i in range(4)]
    for i in range(2): item('stein%d' % i, 1.5, 700, .5, top=MO)(lambda s, i=i: (boulder(s, 0x5a8490, 80 + i), [s.group('ba%d' % (j % 9), .003) or s.lathe([(.06, 0), (.035, .05), (.02, .05), (.001, .02)], T((math.cos(j * 2.4) * .4, .3 + .1 * math.sin(j), math.sin(j * 2.4) * .36), rot(.5 * math.sin(j * 2.4), 0, -.5 * math.cos(j * 2.4))), 0xe0dccc) for j in range(9)]))
    @item('ribbein', 3.2, 1300, .5, top=MO)
    def _(s): s.tube([(-.6, .06, 0), (0, .1, 0), (.6, .05, 0)], [.05, .06, .04], two(0xd8d0b0), relief=(1, .005, 20)); [s.tube([(-.42 + .21 * i, .1, 0), (-.44 + .21 * i, .26 + .05 * (i % 3), e * .3), (-.4 + .21 * i, .56 + .06 * (i % 2), e * .28), (-.34 + .21 * i, .74, e * .1)], [.034, .03, .024, .006], two(0xd8d0b0)) for i in range(5) for e in (-1, 1)]
@kitof
def isen():
    C, C2 = 0x86c0e4, 0x6aa0d4; SN_ = (0xf4faff, .97, .42); K_ = (1, .003, 9)
    for i in range(3): item('klippe%d' % i, 5.0, 2000, .55, top=SN_)(lambda s, i=i: cliff(s, C, 90 + i, c2=C2, relief=K_))
    for i in range(2): item('stein%d' % i, 1.5, 500, .5, top=SN_)(lambda s, i=i: boulder(s, (0x7a8aa8, C)[i], 100 + i, relief=(ROUGH, K_)[i]))
    @item('istapp', 2.6, 700, .5)
    def _(s): spikes_up(s, 0x9ad8f4, 7, 6, relief=K_)
    @item('iskrystall', 2.1, 1300, .8)
    def _(s): crystals_(s, 0x8adcff, 11, 8, stone=0xd8ecf8, glow=.45)
    @item('snogran', 5.2, 2700, .6, top=(0xf6fbff, .97, .25))
    def _(s): pine(s, 0x5a4a48, 0x3a6a6a, 9)
    @item('snohaug', 2.4, 400, .35)
    def _(s): s.group('d', .1); s.ell((0, -.06, 0), (.6, .26, .44), (0xb8d0ee, 0xffffff), relief=(1, .008, 8)); s.ell((.34, -.08, .18), (.34, .2, .3), (0xb8d0ee, 0xffffff), relief=(1, .008, 8)); s.ell((-.3, -.08, -.1), (.3, .22, .3), (0xb8d0ee, 0xffffff), relief=(1, .008, 8))
    @item('soyle', 1.0, 1900, 1.2, ground=False)
    def _(s): c = 0x7a94b8; s.box((0, .03, 0), (.32, .03, .32), two(c), r=.012, relief=STN); s.box((0, .08, 0), (.27, .022, .27), two(c), r=.01, relief=STN); s.lathe([(.24, .1), (.23, .84), (.001, .84), (.001, .1)], None, two(c), sides=8, facet=.04, relief=STN); s.box((0, .87, 0), (.27, .03, .27), two(c), r=.01, relief=STN); s.box((0, .94, 0), (.34, .04, .34), two(c), r=.015, relief=STN); s.group('r', 0); [s.tube([(math.cos(a) * .245 + .0, .3 + .03 * i, math.sin(a) * .245), (math.cos(a) * .25, .5, math.sin(a) * .25)], [.012, .012], 0x9af0ff, glow=1, n=1) for i, a in enumerate(np.arange(4) * 1.57 + .39)]; [s.box((math.cos(a) * .25, .4, math.sin(a) * .25), (.045, .009, .01), 0x9af0ff, R=rot(0, PI / 2 - a, .5), r=.003, glow=1) for a in np.arange(4) * 1.57 + .39]; s.group('ic', .01); [s.cone((math.cos(a) * .3, .91, math.sin(a) * .3), (math.cos(a) * .3, .91 - l, math.sin(a) * .3), .028, .002, (0xe8faff, 0x8ad0f4)) for a, l in zip(np.arange(9) * .7, (.12, .2, .08, .16, .1, .22, .09, .14, .18))]
    @item('statue', 2.5, 2100, 1.0, top=SN_)
    def _(s): # a giant's head half out of the snow
        c = two(0x7a94b8); K = dict(relief=STN); s.group('h', .08); s.ell((0, .5, 0), (.34, .42, .34), c, **K); s.cone((.04, .66, .28), (.26, .64, .16), .08, .06, c, **K); s.cone((-.04, .66, .28), (-.26, .64, .16), .08, .06, c, **K); s.cone((0, .6, .32), (0, .42, .42), .055, .08, c, **K); [s.ell((e * .2, .4, .26), (.1, .09, .09), c, **K) for e in (-1, 1)]; [s.cut(s.ell, (e * .14, .56, .34), (.075, .045, .07), 0x2a3a5a, k=.02, carvepaint=True) for e in (-1, 1)]; s.group('e', 0); [s.ell((e * .14, .56, .28), (.05, .03, .03), 0x9af0ff, glow=1) for e in (-1, 1)]; s.group('bd', .02); [s.cone((x, .32, .3), (x * 1.25, -.02 + abs(x) * .2, .36), .075, .03, tone(0x7a94b8, 1.1), relief=(2, .006, 40, .1)) for x in np.linspace(-.24, .24, 6)]; s.group('ho', .02); [s.tube([(e * .28, .78, 0), (e * .52, .86, .04), (e * .6, 1.12, .12), (e * .5, 1.3, .24)], [.1, .09, .06, .008], (0x5a6a88, 0xe0ecf8), relief=(6, .006, 50)) for e in (-1, 1)]; s.group('cr', .01); s.torus((0, .8, 0), .3, .035, 0x8a9ab8, R=rot(-.1), metal=.8)
    @item('runestein', 2.1, 1200, .8, top=SN_)
    def _(s): s.plate([(-.26, 0), (.26, 0), (.22, .75), (.12, 1.08), (-.1, 1.02), (-.25, .7)], .11, T((0, 0, 0), rot(-.05, 0, -.05)), two(0x7a8aa8), rnd=.05, relief=STN); s.group('r', 0); [s.tube([(p[0], p[1], .115) for p in l], [.014] * len(l), 0x9af0ff, glow=1, n=1) for l in ([(0, .25), (0, .85)], [(-.12, .45), (0, .55), (.12, .45)], [(-.12, .65), (0, .75), (.12, .65)], [(-.08, .3), (.08, .3)])]
@kitof
def slagg():
    C, C2 = 0x52444c, 0x6a4c48; AS_ = (0x8a7a7c, .6, .7); CP = 0xd87a34; LV = 0xffa030
    for i in range(3): item('klippe%d' % i, 5.0, 2000, .55)(lambda s, i=i: cliff(s, C, 110 + i, columns=i != 1, c2=C2))
    for i in range(2): item('stein%d' % i, 1.4, 600, .5)(lambda s, i=i: (boulder(s, C, 120 + i), s.group('hot') or s.ell((0, .22, 0), (.4, .24, .36), 0xff6a18, glow=1)))
    @item('pigg', 2.8, 800, .5)
    def _(s): spikes_up(s, C, 12, 5, r=.18)
    @item('soyle', 1.0, 1900, 1.2, ground=False)
    def _(s): s.box((0, .035, 0), (.34, .035, .34), two(C), r=.012, relief=STN); s.lathe([(.25, .06), (.24, .88), (.001, .88), (.001, .06)], None, two(C), sides=8, facet=.04, relief=STN); s.box((0, .93, 0), (.34, .045, .34), two(C), r=.012, relief=STN); s.group('b', 0); [s.lathe([(.27, y), (.27, y + .035), (.001, y + .035), (.001, y)], None, (tone(CP, .7), CP), sides=8, facet=.04, metal=1, relief=DENT) for y in (.1, .36, .62, .83)]; [s.ell((math.cos(a) * .265, y + .017, math.sin(a) * .265), .014, 0xffc080, metal=1) for a in np.arange(8) * .785 for y in (.1, .36, .62, .83)]; s.group('g', 0); [s.box((math.cos(a) * .24, .5, math.sin(a) * .24), (.022, .06, .012), LV, R=rot(0, PI / 2 - a, 0), r=.006, glow=1) for a in np.arange(4) * 1.57]
    @item('ambolt', 1.4, 1500, .9)
    def _(s): s.cyl((0, 0, 0), (0, .36, 0), .28, .25, two(WD2, .7, 1.2), relief=(2, .012, 26, .14), rnd=.02); s.group('r', 0); [s.torus((0, y, 0), .27, .016, IRON2, metal=1) for y in (.08, .3)]; s.group('a', .02); K = dict(metal=1, relief=DENT); c = (0x4a4652, 0x9a98a8); s.box((0, .41, 0), (.2, .04, .13), c, r=.015, **K); s.box((0, .5, 0), (.12, .07, .08), c, r=.02, **K); s.box((.02, .62, 0), (.26, .065, .11), c, r=.015, **K); s.cone((-.22, .63, 0), (-.5, .66, 0), .075, .008, c, **K); s.group('s', 0); s.box((.1, .7, 0), (.16, .012, .025), LV, R=rot(0, .3, 0), r=.004, glow=1); s.group('h', .004); s.cone((.22, .72, .1), (-.1, .74, -.06), .018, .018, WD); s.box((-.1, .74, -.06), (.05, .045, .08), c, R=rot(0, .46, 0), r=.01, **K)
    @item('ovn', 2.8, 2500, .9)
    def _(s): # a furnace with a face
        s.loft([(0, .5, .42), (.3, .48, .4), (.7, .36, .32), (.95, .22, .22), (1.3, .17, .17), (1.5, .2, .2)], c=two(C2), relief=(5, .008, 15), rnd=.01); s.cut(s.ell, (0, .3, .42), (.24, .18, .16), 0x2a100c, k=.01, carvepaint=True); [s.cut(s.ell, (e * .16, .62, .36), (.07, .05, .1), 0x2a100c, R=rot(0, 0, e * .4), k=.01, carvepaint=True) for e in (-1, 1)]; s.group('g'); s.ell((0, .3, .2), (.26, .19, .16), 0xff8a28, glow=1); [s.ell((e * .15, .62, .22), (.07, .05, .07), LV, glow=1) for e in (-1, 1)]; s.group('b', 0); [s.loft([(y, a, b), (y + .05, a - .005, b - .005)], c=(tone(CP, .7), CP), metal=1, relief=DENT) for y, a, b in ((.02, .52, .44), (.78, .32, .29), (1.42, .2, .2))]; [s.group('t%d' % i, 0) or s.cone((x, .13, .41 - abs(x) * .3), (x, .26, .42 - abs(x) * .3), .035, .004, 0x9a98a8, metal=1) for i, x in enumerate((-.14, -.05, .05, .14))]
    @item('digel', 2.0, 1500, .8)
    def _(s): [s.box((x * .42, .5, 0), (.05, .5, .07), two(IRON2, .6, 1.1), r=.015, metal=1, relief=DENT) for x in (-1, 1)]; s.box((0, 1.02, 0), (.5, .05, .06), two(IRON2, .6, 1.1), r=.015, metal=1, relief=DENT); s.group('p', .004); s.lathe(curve([(.02, .42), (.2, .46), (.27, .66), (.25, .84)]), c=two(0x5a4a50), shell=.026, metal=.8, relief=DENT); s.torus((0, .84, 0), .26, .028, CP, metal=1); s.group('l'); s.cyl((0, .7, 0), (0, .8, 0), .23, .235, LV, glow=1, relief=(1, .006, 14)); s.group('c', 0); [s.torus((x * .27, .88 + .05 * i, 0), .03, .01, IRON2, R=rot(PI / 2 * (i % 2), 0), metal=1) for x in (-1, 1) for i in range(3)]
    @item('statue', 2.4, 2000, .9)
    def _(s): # the first smith
        statue_base(s, C); K = dict(relief=STN); c = two(tone(C, 1.35)); s.group('b', .04); s.loft([(.6, .16, .13), (.8, .17, .13), (1.02, .26, .14), (1.14, .12, .09)], c=c, **K); [s.cone((e * .1, .62, 0), (e * .13, .24, .02), .1, .08, c, **K) for e in (-1, 1)]; s.ell((0, 1.24, .02), (.1, .12, .105), c, **K); [s.tube([(e * .25, 1.04, 0), (e * .35, .84, .08), (e * .08, .78, .24)], [.08, .07, .055], c, **K) for e in (-1, 1)]; s.group('be', .02); [s.cone((x, 1.18, .09), (x * 1.2, .92 + abs(x) * .5, .16), .04, .01, tone(C, 1.2), relief=(2, .004, 50, .1)) for x in (-.07, -.025, .025, .07)]; s.group('e', 0); [s.ell((e * .04, 1.26, .11), (.018, .012, .012), LV, glow=1) for e in (-1, 1)]; s.group('h', .004); s.cone((0, .24, .28), (0, .98, .26), .028, .028, tone(C, .9)); s.box((0, 1.0, .26), (.17, .085, .085), (tone(CP, .7), CP), r=.02, metal=1, relief=DENT)
    @item('barrer', 1.0, 900, .7)
    def _(s): [s.group('i%d' % i, 0) or s.box((x, y, z), (.16, .05, .075), (0xc87a2c, 0xffd070), R=rot(0, a, 0), taper=-.2, r=.01, metal=1) for i, (x, y, z, a) in enumerate(((-.18, .05, -.1, 0), (.18, .05, -.1, 0), (-.18, .05, .1, 0), (.18, .05, .1, 0), (-.1, .15, 0, 1.57), (.12, .15, 0, 1.57), (0, .25, 0, .2)))]
    @item('kjetting', 2.4, 1300, .6, ground=False)
    def _(s): [s.group('k%d' % (i % 2), 0) or s.torus((0, 1.0 - .085 * i, 0), .05, .016, two(IRON2, .6, 1.1), R=rot(PI / 2, 0, 0) if i % 2 else rot(0, 0, PI / 2), metal=1) for i in range(10)]; s.group('h', .006); s.tube([(0, .16, 0), (.0, .06, .02), (.07, -.03, .02), (.1, .06, .02), (.07, .1, .02)], [.022, .024, .024, .018, .004], two(IRON2, .7, 1.2), metal=1)
@kitof
def biller():
    """Beetles in three makes: powder, gold and embers."""
    def shell(s, c, band, eye, spine, cargo):
        K = dict(relief=(1, .006, 20)); s.group('b', .03); s.ell((0, .47, -.12), (.44, .34, .56), two(c, .6, 1.2), **K); s.ell((0, .42, .42), (.3, .24, .24), two(tone(c, .85)), **K); s.ell((0, .38, .66), (.21, .17, .17), two(tone(c, .75)), **K); s.cut(s.cone, (0, .84, .3), (0, .84, -.75), .02, .02, tone(c, .35), k=.02, carvepaint=True)
        s.group('r', 0); [s.torus((0, .46, z), r, .028, band, R=rot(PI / 2) @ np.diag([1.05, 1, .8]), metal=1, relief=DENT) for z, r in ((.16, .385), (-.12, .435), (-.42, .36))]; s.group('m', .01); [s.tube([(e * .1, .33, .78), (e * .2, .31, .94), (e * .08, .3, 1.06)], [.045, .04, .006], (0x2a2430, tone(band, 1.1))) for e in (-1, 1)]; [s.tube([(e * .1, .5, .74), (e * .2, .68, .92), (e * .3, .66, 1.08)], [.018, .014, .008], 0x2a2430) for e in (-1, 1)]; s.group('e', 0); [s.ell((e * .14, .44, .77), .062, eye, glow=1) for e in (-1, 1)]
        q = q_(3); [s.group('s%d' % i, 0) or s.cone((math.cos(a) * .3, .68 + .06 * q.random(), -.12 + math.sin(a) * .36), (math.cos(a) * .46, .9 + .1 * q.random(), -.12 + math.sin(a) * .52), .05, .004, two(spine, .7, 1.3)) for i, a in enumerate(np.arange(9) * .698)]; cargo(s)
    def keg(s): s.group('k', 0); s.lathe(curve([(.001, 0), (.12, 0), (.16, .12), (.16, .2), (.12, .32), (.001, .32)]), T((0, .74, -.14)), 0xb84a2c, relief=GRAIN); [s.torus((0, y, -.14), .155, .014, IRON2, metal=1) for y in (.82, .98)]; s.tube([(0, 1.05, -.14), (.04, 1.13, -.12), (0, 1.2, -.1)], [.015, .013, .012], 0xd8c49a); s.ell((0, 1.23, -.1), .04, 0xffb030, glow=1)
    def sun(s): s.group('k', 0); s.ell((0, .9, -.14), .17, (0xf0a030, 0xffe89a), glow=.9); s.torus((0, .9, -.14), .22, .025, GOLD2, R=rot(PI / 2), metal=1); [s.cone((math.cos(a) * .23, .9 + math.sin(a) * .23, -.14), (math.cos(a) * .34, .9 + math.sin(a) * .34, -.14), .03, .003, GOLD2, metal=1) for a in np.arange(8) * .785]
    def coal(s): q = q_(2); [s.group('k%d' % i, 0) or s.box((math.cos(i * 2.4) * .16 * (i > 0), .8 + .05 * q.random(), -.14 + math.sin(i * 2.4) * .18 * (i > 0)), (.1, .09, .1), (0x2a1a1c, 0xff7a20), R=rot(i, i * 2), r=.03, glow=.5) for i in range(6)]; flame_(s, (0, .85, -.14), .9)
    item('krutt', 1.0, 3200, 1.0, ground=False)(lambda s: shell(s, 0x4a5f9a, 0xd09a3c, 0xffd040, 0x9aa8d8, keg)); item('gull', 1.0, 3200, 1.0, ground=False)(lambda s: shell(s, 0x2a8a8a, 0xf0b83c, 0xff9a30, 0xf0c860, sun)); item('glo', 1.0, 3200, 1.0, ground=False)(lambda s: shell(s, 0x4a3840, 0xd87a34, 0xffe050, 0xff8a30, coal))
    @item('bein', 1.0, 500, .8, ground=False)
    def _(s): s.tube([(0, .0, 0), (.2, .12, 0), (.36, -.12, 0), (.44, -.4, 0)], [.055, .05, .038, .008], (0x4a4458, 0x2a2430), relief=(1, .004, 26)); s.group('j'); s.ell((.2, .12, 0), .058, 0x6a6480)
@kitof
def smaa():
    """What lies about on the floors: nobody trips over it, everybody would miss it."""
    def flat_(s): s.mirror = False; return s
    def stones(seed, c, n=7, big=.13, spread=.42, **k):
        def f(s):
            q = q_(seed); flat_(s)
            for i in range(n): a, r, z = i * 2.4 + q.random(), spread * q.random() ** .7, big * (.45 + .55 * q.random()); s.group('r%d' % (i % 9), 0); s.box((math.cos(a) * r, z * .42, math.sin(a) * r), (z, z * .6, z * .8), two(c, .75, 1.2), R=rot(q.random() * .7, q.random() * 6, q.random() * .7), r=z * .3, relief=STN, **k)
        return f
    item('grus', 1.0, 300, .5)(stones(1, 0xb0a488)); item('grusmork', 1.0, 300, .5)(stones(2, 0x6a6474)); item('grusrod', 1.0, 300, .5)(stones(3, 0x5a4448)); item('grusblaa', 1.0, 300, .5)(stones(4, 0x5f86a0)); item('grussand', 1.0, 300, .5)(stones(5, 0xd8b078))
    @item('isbiter', 1.0, 320, .5)
    def _(s): q = q_(6); flat_(s); [s.group('i%d' % (i % 8), 0) or s.lathe([(.001, 0), (.07 * z, .02), (.06 * z, .16 * z), (.001, .34 * z)], T((math.cos(i * 2.4) * r, -.01, math.sin(i * 2.4) * r), rot((q.random() - .5) * 1.5, i, (q.random() - .5) * 1.5)), (0x6ab0e8, 0xe8faff), sides=5, facet=.08, glow=.2) for i in range(8) for z, r in ((.6 + .7 * q.random(), .38 * q.random()),)]
    @item('glor', 1.0, 340, .5)
    def _(s): q = q_(7); flat_(s); [s.group('g%d' % (i % 9), 0) or s.box((math.cos(i * 2.4) * r, .04, math.sin(i * 2.4) * r), (z, z * .7, z * .8), (0xff7a20, 0x3a2428) if i % 3 else 0x3a2a2c, R=rot(i, i * 2, i * .5), r=z * .3, relief=STN, glow=.6 if i % 3 else 0) for i in range(10) for z, r in ((.05 + .045 * q.random(), .4 * q.random() ** .6),)]
    @item('mynter', 1.0, 420, .7)
    def _(s): q = q_(8); flat_(s); [s.group('m%d' % (i % 9), 0) or s.cyl((math.cos(i * 2.4) * r, .005 + .012 * (i % 3), math.sin(i * 2.4) * r), (math.cos(i * 2.4) * r + (q.random() - .5) * .02, .026 + .012 * (i % 3), math.sin(i * 2.4) * r + (q.random() - .5) * .02), .055, .055, tone(GOLD2, .85 + .4 * q.random()), rnd=.006, metal=1) for i in range(13) for r in (.34 * q.random() ** .7,)]
    @item('skaar', 1.0, 320, .6)
    def _(s): q = q_(9); flat_(s); c = 0xb8683c; s.cut_ = 0; s.group('b', 0); s.lathe([(.001, 0), (.13, 0), (.17, .08), (.2, .16)], T((.05, 0, 0), rot(0, .4, .25)), two(c), shell=.014, sides=0); [s.group('p%d' % i, 0) or s.plate([(-.07, -.05), (.06, -.07), (.09, .03), (.0, .08)], .012, T((math.cos(i * 1.4 + 1) * .3, .02, math.sin(i * 1.4 + 1) * .28), rot(PI / 2 + .2 * q.random(), 0, i * 1.7)), two(c, .8, 1.2), bend=1.5) for i in range(5)]
    @item('bok', 1.0, 340, 1.0)
    def _(s): flat_(s); s.group('c', 0); [s.box((e * .13, .03, 0), (.13, .012, .18), 0x7a2430, R=rot(0, 0, e * .1), r=.008, relief=LEATHER_R) for e in (-1, 1)]; s.group('p', 0); [s.box((e * .12, .055, 0), (.115, .018, .165), two(0xf0e4c4, .9, 1.05), R=rot(0, 0, e * .14), r=.01) for e in (-1, 1)]; s.group('i', 0); [s.box((e * .12, .078 + .0 * i, -.11 + i * .045), (.08, .004, .008), 0x5a4030, R=rot(0, 0, e * .14), r=.002) for e in (-1, 1) for i in range(5)]; s.group('l', 0); s.plate([(-.1, -.14), (.1, -.14), (.1, .14), (-.1, .14)], .005, T((.42, .012, .1), rot(PI / 2, 0, .5)), 0xe8dab4, bend=.5); s.plate([(-.1, -.14), (.1, -.14), (.1, .14), (-.1, .14)], .005, T((-.34, .012, -.22), rot(PI / 2, 0, -.8)), 0xdccda4, bend=.4)
    @item('kvist', 1.0, 420, .6)
    def _(s): q = q_(11); flat_(s); [s.group('k%d' % i, 0) or s.tube([(-.3 * z, .02, i * .12 - .14), (0, .035, i * .1 - .1), (.3 * z, .02, i * .16 - .2)], [.02, .018, .008], (0x5a3c28, 0x8a6240), relief=TWIG, n=2) for i in range(3) for z in (.7 + .5 * q.random(),)]; [s.group('l%d' % (i % 8), 0) or s.plate([(0, -.05), (.03, -.02), (.035, .02), (0, .07), (-.035, .02), (-.03, -.02)], .004, T((math.cos(i * 2.4) * r, .02 + .01 * (i % 3), math.sin(i * 2.4) * r), rot(PI / 2 + .3 * (q.random() - .5), 0, i * 1.9)), (0xc85a20, 0xe8a030) if i % 3 else 0x7a9a30, bend=6) for i in range(11) for r in (.45 * q.random() ** .6,)]
    @item('skjell', 1.0, 420, .8)
    def _(s): flat_(s); s.group('s', .01); [s.cone((0, .035, 0), (math.sin(i * 1.2566) * .17, .015, math.cos(i * 1.2566) * .17), .045, .014, (0xf08050, 0xffb080), relief=(1, .004, 60)) for i in range(5)]; [s.group('k%d' % i, 0) or s.lathe([(.001, .05), (.05, .035), (.075, 0)], T((x, 0, z), rot(.2, a), k), c, sides=11, facet=.06, shell=.006) for i, (x, z, a, k, c) in enumerate(((.3, .12, 0, 1.2, 0xf8d8e0), (-.28, .2, 2, 1, 0xf0e8d0), (-.2, -.28, 4, .9, 0xe8b8c8), (.26, -.24, 1, 1.1, 0xfff0e0)))]; s.group('p', 0); s.ell((.05, .03, -.36), .03, 0xffffff, metal=.4)
    @item('smaasopp', 1.0, 520, .8)
    def _(s): q = q_(13); flat_(s); [s.group('s%d' % (i % 7), .004) or s.lathe([(.018 * z, 0), (.014 * z, .09 * z)], T((x, 0, y)), 0xe8e0d0) or s.lathe([(.016 * z, .08 * z), (.075 * z, .075 * z), (.055 * z, .13 * z), (.001, .155 * z)], T((x, 0, y)), (0x7a40d0, 0xff90e8) if i % 2 else (0x2090c0, 0x80ffe8), glow=.55) for i in range(7) for x, y, z in ((math.cos(i * 2.4) * .3 * q.random() ** .6, math.sin(i * 2.4) * .3 * q.random() ** .6, .8 + 1.1 * q.random()),)]
    @item('halm', 1.0, 420, .6)
    def _(s): q = q_(14); flat_(s); [s.group('h%d' % (i % 9), 0) or s.cone((math.cos(a) * r - math.cos(b) * .13, .015 + .01 * (i % 3), math.sin(a) * r - math.sin(b) * .13), (math.cos(a) * r + math.cos(b) * .13, .02 + .015 * (i % 3), math.sin(a) * r + math.sin(b) * .13), .012, .006, 0xe0c060 if i % 2 else 0xb89840) for i in range(16) for a, r, b in ((q.random() * 6.28, .36 * q.random() ** .6, q.random() * 3.14),)]
    @item('tau', 1.0, 380, .7)
    def _(s): flat_(s); s.group('t', 0); [s.torus((0, .03 + i * .035, 0), .17 - .012 * i, .022, two(0xb89058, .8, 1.15), relief=(6, .004, 40)) for i in range(3)]; s.tube([(.17, .02, 0), (.3, .02, .1), (.36, .02, .28), (.22, .02, .36)], [.02] * 4, 0xb89058, relief=(6, .004, 40))
    @item('tuer', 1.0, 380, .6)
    def _(s): q = q_(16); flat_(s); [s.group('t%d' % (i % 7), .01) or s.cone((x * .3, 0, y * .3), (x * .3 + x * .12, .16 + .14 * z, y * .3 + y * .12), .022, .002, (0x2a6a48, 0x60d090)) for i in range(16) for x, y, z in ((math.cos(i * 2.4) * q.random(), math.sin(i * 2.4) * q.random(), q.random()),)]
    @item('snotue', 1.0, 160, .5)
    def _(s): flat_(s); s.group('s', .08); s.ell((0, -.02, 0), (.4, .09, .3), 0xf4faff); s.ell((.2, -.01, .14), (.22, .07, .18), 0xe4f0ff)
    @item('sandtue', 1.0, 160, .5)
    def _(s): flat_(s); s.group('s', .08); s.ell((0, -.02, 0), (.46, .07, .32), 0xe8c078); s.ell((.22, -.01, .12), (.2, .05, .2), 0xf0cc88)
@kitof
def magi():
    """What flies, falls and fights beside you: blades, arrows, a totem, a wolf."""
    from arms import Hold, dagger, warhammer
    class Free(Hold):
        def __init__(h, s, at): h.s = h.x = s; h.at = at; h.bone = None; h.k = 1.0
    def flat_(s): s.mirror = False; return s
    @item('dolk', 1.0, 700, .9, ground=False)
    def _(s):
        with Free(flat_(s), T((0, -.18, 0))) as h: dagger(h, 0xd4dcea, GOLD2, k=1.35)
    @item('hammer', 1.6, 900, 1.0, ground=False)
    def _(s):
        with Free(flat_(s), T((0, -.4, 0))) as h: warhammer(h, 0xe8d8a0, GOLD2, 0x6a4028, gem=0xffe890, k=1.5, long=.62)
    @item('pil', 1.0, 260, .6, ground=False)
    def _(s): flat_(s); s.cone((0, 0, -.42), (0, 0, .36), .021, .021, 0xb08850); s.group('t', 0); s.cone((0, 0, .34), (0, 0, .5), .036, .002, 0xdfe6ee, metal=1); [s.group('f%d' % i, 0) or s.plate([(0, -.4), (.055, -.42), (.055, -.3), (0, -.22)], .004, T(R=rot(0, 0, i * 2.094) @ rot(PI / 2, 0, 0)), 0xb83a2c if i else 0xf0e4c4) for i in range(3)]
    @item('bolt', 1.0, 260, .6, ground=False)
    def _(s): flat_(s); s.cone((0, 0, -.34), (0, 0, .3), .018, .016, 0x4a3c34); s.group('t', 0); s.cone((0, 0, .26), (0, 0, .46), .045, .002, 0x8a94a8, metal=1); [s.group('f%d' % i, 0) or s.plate([(0, -.34), (.05, -.36), (.05, -.24), (0, -.16)], .005, T(R=rot(0, 0, i * PI / 2) @ rot(PI / 2, 0, 0)), 0x3a4458) for i in range(4)]
    @item('meteor', 1.0, 500, .8, ground=False)
    def _(s): flat_(s); s.group('g', 0); s.ell((0, 0, 0), .3, (0xff5a10, 0xffc850), glow=1); q = q_(8); [s.group('r%d' % i, 0) or s.box(d * .24, (.16, .13, .1), two(0x4a3834, .7, 1.2), R=frame(d) @ rot(PI / 2), r=.04, relief=STN) for i, d in enumerate((v3(0, 1, 0), v3(.9, .2, .3), v3(-.8, .3, .4), v3(.2, -.8, .5), v3(-.3, -.5, -.8), v3(.5, .4, -.8), v3(0, .2, 1), v3(-.6, -.6, .4)))]
    @item('totem', 1.7, 1500, 1.0)
    def _(s):
        s.cyl((0, 0, 0), (0, .5, 0), .15, .16, two(0x7a4a2c, .7, 1.2), rnd=.03, relief=GRAIN); s.group('b', .01); [s.torus((0, y, 0), .16, .022, c) for y, c in ((.08, 0xb8302c), (.3, 0x3f8c8c), (.46, GOLD2))]; s.group('h', .02); s.box((0, .66, .02), (.2, .16, .17), two(0xa86838, .8, 1.2), r=.05, relief=GRAIN); s.cone((0, .66, .18), (0, .56, .27), .04, .045, 0xc88848); s.box((0, .54, .18), (.12, .028, .03), 0xe4d8b4, r=.012); s.cone((.18, .7, 0), (.42, .86, -.04), .07, .012, 0xb8302c, flat=.35, ref=(0, 0, 1)); s.group('e', 0); s.ell((.085, .7, .185), .04, 0xffb030, glow=1); s.group('f', .004); [s.cone((x, .8, 0), (x * 1.6, 1.0 - abs(x) * .8, -.05), .04, .008, c, flat=.4, ref=(0, 0, 1)) for x, c in ((.0, 0xe8e0c8), (.09, 0x3f8c8c))]
    FURW = (2, .008, 40, .16)
    @item('ulv', 1.6, 2600, 1.2, ground=False)
    def _(s):
        c = 0x6c7688; C = (tone(c, 1.35), c); s.group('b', .06); K = dict(relief=FURW); s.cone((0, .56, -.34), (0, .6, .24), .15, .19, C, **K); s.ell((0, .56, .2), (.17, .21, .2), C, **K); s.cone((0, .62, .28), (0, .8, .48), .15, .12, C, **K); [s.cone((.08, .66 - i * .06, .3), (.15, .5 - i * .1, .36), .07, .01, tone(c, 1.2), **K) for i in range(2)]; s.tube([(0, .6, -.36), (0, .52, -.56), (0, .36, -.72), (0, .34, -.88)], [.06, .085, .08, .01], (c, tone(c, .7)), **K); s.group('h', .04); s.ell((0, .84, .54), (.125, .12, .13), c, relief=(2, .004, 60, .1)); s.cone((0, .81, .62), (0, .77, .82), .075, .045, tone(c, 1.2)); s.cone((0, .76, .6), (0, .725, .77), .045, .03, tone(c, 1.5)); s.cone((.065, .92, .5), (.095, 1.07, .46), .05, .008, c, flat=.5); s.group('n', 0); s.ell((0, .795, .835), (.026, .02, .018), 0x1c1418); s.group('e', 0); s.ell((.062, .875, .625), (.022, .017, .02), 0xffd040, glow=1); s.group('t', 0); s.cone((.03, .755, .75), (.03, .715, .76), .012, .002, 0xf4ecd8)
    @item('ulvbein', 1.6, 420, .8, ground=False)
    def _(s): flat_(s); c = 0x6c7688; s.group('l', .03); s.cone((0, .02, -.01), (0, -.2, .03), .075, .05, (tone(c, 1.2), c), relief=FURW); s.cone((0, -.2, .03), (0, -.42, -.03), .045, .032, tone(c, 1.1), relief=FURW); s.ell((0, -.46, .02), (.042, .032, .065), tone(c, 1.3))
if __name__ == '__main__':
    import time
    for n in sys.argv[1:] or KITS:
        t = time.time(); LIST.clear(); KITS[n](); LIST.extend([(nm + '_', cl, u, max(260, int(tr * .2)), de * .3, lk) for nm, cl, u, tr, de, lk in list(LIST) if nm.startswith('klippe') or nm in ('eik', 'host', 'gran', 'snogran', 'storsopp', 'palme')]); propkit('kit_' + n, list(LIST), 1024 if n in ('biller', 'magi', 'smaa') else 2048); print('  %.0f s' % (time.time() - t), flush=True)
