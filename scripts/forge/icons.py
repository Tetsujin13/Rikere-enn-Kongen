"""Icons from the same bench as the figures: each is a small sculpture, lit and
painted like everything else, with a little magic drawn behind or in front.
One picture per sign the game uses (they are keyed by the emoji in the data).

  python3 scripts/forge/icons.py [names…]   → src/assets/icons/{icons,tiles}.webp, src/ui/icons.json
"""
from arms import *
from mobs import beast
import sys, zlib
S, OUT = 232, 116
G, SI, IR, BR, RED, WD, LE, BO = 0xe2ae48, 0xc9d2e0, 0x7a8498, 0xb87838, 0xb8302c, 0x8a5a34, 0x7a4428, 0xe4d8b4
FIRE, ICE, ARC, NAT, SHA, HOL = 0xff7a1a, 0x9fe4ff, 0xc77dff, 0x7dff5a, 0xa45cff, 0xffe48a
class Ic(Clay):
    def __init__(s): super().__init__(None, True); s.c = v3(0, 0, 0); s.r = .5; s.bulk = 1
class Hd(Hold):
    def __init__(h, s, at=None, k=1.0): h.s = h.x = s; h.at = T() if at is None else at; h.bone = None; h.k = k
def held(s, fn, *a, az=0, pos=(0, 0, 0), k=1.0, ay=0, **o):
    m = s.mirror; s.mirror = False
    with Hd(s, T(pos, rot(0, 0, az) @ rot(0, ay, 0), k)) as h: fn(h, *a, **o)
    s.mirror = m
O = {}
def obj(f): O[f.__name__] = f; return f
def solo(s): s.mirror = False; return s
EDGE = PI / 2  # blades lie across x: turn them to face us
# ---------------------------------------------------------------- weapons
@obj
def swords(s): [held(s, sword, SI, G, az=q * .7, pos=(q * .28, -.36, q * .05), ay=EDGE, l=.86, w=.06, gem=RED) for q in (1, -1)]
@obj
def bigsword(s): held(s, sword, SI, G, az=-.72, pos=(-.42, -.4, 0), ay=EDGE, l=1.0, w=.085, guard=.2, gem=RED)
@obj
def runesword(s): held(s, sword, 0x4a5468, 0x8a94ac, az=-.72, pos=(-.42, -.4, 0), ay=EDGE, l=1.0, w=.085, guard=.2, glow=ICE, serr=1)
@obj
def daggers(s): [held(s, dagger, SI, G, az=q * .62, pos=(q * .24, -.3, q * .04), ay=EDGE, k=1.55) for q in (1, -1)]
@obj
def knife(s): held(s, dagger, SI, BR, az=-.7, pos=(-.32, -.34, 0), ay=EDGE, k=1.9, curve=.1)
@obj
def axe(s): held(s, greataxe, SI, G, WD, az=-.6, pos=(-.3, -.36, 0), ay=EDGE, k=1.15)
@obj
def handaxe(s): held(s, axe1, SI, G, WD, az=-.6, pos=(-.3, -.26, 0), ay=EDGE, k=1.6)
@obj
def hammer(s): held(s, warhammer, SI, G, WD, az=-.65, pos=(-.36, -.38, 0), ay=EDGE, gem=HOL, k=1.5, long=.62)
@obj
def smithhammer(s): held(s, warhammer, IR, BR, WD, az=-.65, pos=(-.36, -.38, 0), ay=EDGE, k=1.35, long=.62)
@obj
def wand(s): held(s, staff, WD, G, ARC, az=-.62, pos=(-.2, -.2, 0), k=1.5, lo=-.4, hi=.4)
@obj
def staffwood(s): held(s, staff, 0x7a5a30, 0x5fb040, NAT, az=-.62, pos=(-.2, -.2, 0), k=1.5, lo=-.4, hi=.4)
@obj
def staffdark(s): held(s, staff, 0x3a2434, 0x8a4ac0, 0x7dff5a, az=-.62, pos=(-.2, -.2, 0), k=1.5, lo=-.4, hi=.4)
@obj
def scepter(s): held(s, staff, 0xe8dcc0, G, HOL, az=-.62, pos=(-.2, -.2, 0), k=1.5, lo=-.4, hi=.4)
@obj
def pickaxe(s): solo(s); held(s, lambda h: h.pole(-.5, .5, .035, WD), az=-.6); s.group('p', .02); at = T((0, 0, 0), rot(0, 0, -.6)); [s.tube([(at @ v4)[:3] for v4 in (np.array([0, .42, 0, 1]), np.array([q * .25, .4, 0, 1]), np.array([q * .5, .22, 0, 1]))], [.07, .055, .008], (IR, SI), metal=1, relief=DENT) for q in (1, -1)]
@obj
def shield(s): P = [(-.5, .5), (-.3, .56), (0, .62), (.3, .56), (.5, .5), (.53, .1), (.4, -.3), (0, -.68), (-.4, -.3), (-.53, .1)]; s.group('r', 0); s.plate(P, .05, c=(tone(G, .7), G), bend=.35, metal=1, rnd=.02, mir=False); s.group('f', 0); s.plate([(x * .84, y * .84) for x, y in P], .07, c=(0x1f3f7a, 0x3f7ac8), bend=.35, rnd=.015, relief=DENT, mir=False, metal=.3); s.group('c', 0); s.box((0, .0, .06), (.05, .46, .04), G, r=.015, metal=1); s.box((0, .12, .05), (.36, .05, .04), G, r=.015, metal=1); s.ell((0, .12, .1), .12, G, metal=1); s.group('g', 0); s.ell((0, .12, .17), .075, 0xff5a3a, glow=.8)
@obj
def roundshield(s): s.group('r', 0); s.lathe([(.001, .18), (.3, .13), (.56, 0)], T(R=rot(PI / 2)), (0x6a3a20, 0xa86838), shell=.03, relief=WOOD); s.group('t', 0); s.torus((0, 0, .0), .56, .06, G, R=rot(PI / 2), metal=1); s.lathe([(.001, .3), (.12, .27), (.2, .17)], T(R=rot(PI / 2)), G, shell=.03, metal=1); [s.ell((.42 * math.cos(a), .42 * math.sin(a), .1), .035, SI, metal=1) for a in (-1.2, -.4, .4, 1.2)]
@obj
def bow_(s):
    solo(s); s.group('b', .01); P = [(-.1, .0), (.14, .2), (.16, .4), (.02, .62), (-.1, .72)]
    R = rot(0, 0, -.5)
    for q in (1, -1): s.tube([R @ v3(-p[0] - .05, q * p[1], 0) for p in P], [.055, .06, .05, .035, .015], (WD, 0xc88a4a), relief=WOOD); s.group('s', 0); s.cone(R @ v3(.05, q * .7, 0), R @ v3(.32, 0, 0), .009, .009, 0xf4ecd8); s.group('b', .01)
    s.group('a', 0); s.cone(R @ v3(.34, 0, .02), R @ v3(-.62, 0, .02), .02, .02, 0xb08850); s.cone(R @ v3(-.55, 0, .02), R @ v3(-.78, 0, .02), .075, .004, SI, metal=1); [s.plate([(0, 0), (.12, .09), (.26, .09), (.16, 0)], .012, T(R @ v3(.16, 0, .02), R @ np.diag([1, q, 1.])), RED) for q in (1, -1)]
@obj
def arrows(s):
    solo(s)
    for i, (a, x) in enumerate(((-.95, .1), (-.7, 0), (-.45, -.1))): R = rot(0, 0, a); o = v3(x, x, i * .06 - .06); s.group('a%d' % i, 0); s.cone(o + R @ v3(0, -.6, 0), o + R @ v3(0, .5, 0), .022, .022, 0xb08850); s.cone(o + R @ v3(0, .45, 0), o + R @ v3(0, .75, 0), .085, .004, SI, metal=1); [s.plate([(0, -.6), (.1, -.62), (.1, -.42), (0, -.3)], .012, T(o, R @ np.diag([q, 1, 1.])), RED if i % 2 else 0xe8e0c8) for q in (1, -1)]
@obj
def target(s): s.group('t', 0); [s.lathe([(.001, .05 + i * .02), (r, .05 + i * .02), (r, -.05)], T(R=rot(PI / 2)), c, relief=(1, .004, 30)) for i, (r, c) in enumerate(((.62, 0xd8c8a0), (.46, 0xb8302c), (.3, 0xe8dcc0), (.14, 0xd8402c)))]; solo(s); s.group('a', 0); s.cone((.0, 0, .1), (.36, .3, .7), .025, .025, WD); [s.plate([(0, 0), (.09, .06), (.09, .22), (0, .2)], .01, T((.3, .25, .6), frame((.36, .3, .6)) @ rot(0, a, 0)), NAT) for a in (0, 2.1, 4.2)]
@obj
def crossbolt(s): O['arrows'](s)
@obj
def scissor(s): O['daggers'](s)
# ---------------------------------------------------------------- body, beasts, faces
def sk(s, c=BO, eye=None, y=0, k=1.0): s.group('sk', .06); s.ell((0, .16 + y, -.05), (.46 * k, .42 * k, .5), (tone(c, .85), c), relief=(1, .006, 14)); s.box((0, -.24 + y, .1), (.24 * k, .18, .2), (tone(c, .7), c), r=.08); s.ell((.27 * k, -.02 + y, .3), (.13, .09, .1), c); s.cut(s.ell, (.185 * k, .06 + y, .42), (.135, .125, .16), 0x140c18, k=.02, carvepaint=True); s.cut(s.cone, (0, -.16 + y, .5), (0, -.05 + y, .4), .07, .03, 0x140c18, k=.01, carvepaint=True); [s.cut(s.box, (x, -.3 + y, .3), (.009, .09, .1), 0x2a1c18, r=.004, k=.01, carvepaint=True) for x in (.0, .075, .15)]; eye is not None and (s.group('e', 0) or s.ell((.185 * k, .05 + y, .34), .06, eye, glow=1))
@obj
def skull(s): sk(s)
@obj
def skullfire(s): sk(s, eye=FIRE)
@obj
def skullcold(s): sk(s, 0xb8c8d8, eye=ICE)
@obj
def skullhorn(s): sk(s, 0xc85a40, eye=0xffd040); s.group('h', .01); s.tube([(.3, .38, 0), (.55, .5, 0), (.62, .72, .05), (.5, .86, .1)], [.12, .1, .07, .01], (0x3a2c28, BO), relief=(6, .008, 40))
@obj
def heart(s): s.group('h', .12); s.ell((.22, .16, 0), (.29, .29, .2), 0xe03838); s.cone((.16, .1, 0), (0, -.52, 0), .24, .03, (0xd02c30, 0x8c1420), k=.12)
@obj
def heartgold(s): s.group('h', .12); s.ell((.22, .16, 0), (.29, .29, .2), G, metal=.6); s.cone((.16, .1, 0), (0, -.52, 0), .24, .03, (G, 0xa86820), k=.12, metal=.6)
@obj
def heartgreen(s): s.group('h', .12); s.ell((.22, .16, 0), (.29, .29, .2), 0x58d060, glow=.25); s.cone((.16, .1, 0), (0, -.52, 0), .24, .03, (0x48c850, 0x1c7838), k=.12, glow=.25)
def dropo(s, c, glow=.0): s.group('d', .1); s.ell((0, -.18, 0), (.38, .38, .32), (tone(c, .6), c), glow=glow, mir=False); s.cone((0, .0, 0), (0, .62, 0), .3, .015, (c, tone(c, 1.2)), k=.14, glow=glow); s.group('hi', 0); solo(s); s.ell((-.15, -.1, .28), (.05, .1, .03), 0xffffff, glow=.7, R=rot(0, 0, -.3))
@obj
def blood(s): dropo(s, 0xd82830)
@obj
def water(s): dropo(s, 0x3f9ce8, .25)
@obj
def fist(s):
    solo(s); c = 0xd89868; s.group('f', .02); s.box((0, -.05, 0), (.3, .24, .2), (tone(c, .8), c), r=.12); [s.box((-.23 + i * .155, .2 - .015 * abs(i - 1.2), .1), (.075, .13, .17), (tone(c, .9), tone(c, 1.08)), r=.065, k=.008) for i in range(4)]; s.cone((-.28, -.12, .14), (.08, -.02, .3), .09, .075, c, k=.01); s.group('b', .01); s.cyl((0, -.36, 0), (0, -.7, -.02), .24, .28, (LE, tone(LE, 1.3)), relief=LEATHER_R); [s.torus((0, y, 0), .255, .028, G, metal=1) for y in (-.38, -.62)]
@obj
def palm(s):
    solo(s); c = 0xe0a878; s.group('f', .03); s.box((0, -.16, 0), (.24, .24, .09), (tone(c, .85), c), r=.085); [s.cone((-.18 + i * .12, .02, 0), ((-.18 + i * .12) * 1.5, .46 + .08 * (i in (1, 2)), .03), .062, .048, c, k=.015) for i in range(4)]; s.tube([(.2, -.2, .02), (.38, -.04, .06), (.44, .14, .08)], [.08, .062, .045], c); s.group('b', .01); s.cyl((0, -.4, 0), (0, -.7, 0), .18, .24, (0xc8b088, 0xf0e0b8)); s.torus((0, -.42, 0), .19, .03, G, metal=1)
@obj
def eye(s): s.group('w', 0); s.ell((0, 0, 0), (.6, .36, .34), 0xf0e6d4); s.group('i', 0); s.ell((0, 0, .2), (.24, .24, .19), 0x3c9ad8, glow=.3); s.group('p', 0); s.ell((0, 0, .33), (.09, .15, .08), 0x0c0814); solo(s); s.group('l', .02); [s.tube([(-.66, 0, .05), (-.3, q * .3, .24), (.3, q * .3, .24), (.66, 0, .05)], [.03, .07, .07, .03], 0xa85a48) for q in (1, -1)]; s.group('h', 0); s.ell((-.08, .1, .39), .035, 0xffffff, glow=1)
@obj
def evileye(s): s.group('w', 0); s.ell((0, 0, 0), (.6, .36, .34), 0xffc040, glow=.5); s.group('p', 0); s.ell((0, 0, .3), (.07, .3, .1), 0x180810); solo(s); s.group('l', .02); [s.tube([(-.68, 0, .05), (-.3, q * .32, .24), (.3, q * .32, .24), (.68, 0, .05)], [.03, .1, .1, .03], 0x4a2060) for q in (1, -1)]; [s.cone((x, .36, .2), (x * 1.3, .62, .1), .06, .005, 0x381848) for x in (-.35, 0, .35)]
@obj
def boot(s): solo(s); s.group('b', .06); s.loft([(-.36, .17, .2, -.12, 0), (0, .16, .18, -.12, 0), (.5, .24, .22, -.14, 0)], c=(tone(LE, .8), tone(LE, 1.4)), relief=LEATHER_R); s.ell((.18, -.4, 0), (.36, .17, .19), tone(LE, 1.2), relief=LEATHER_R); s.group('s', 0); s.box((.08, -.57, 0), (.5, .05, .2), 0x2c1c18, r=.04); s.group('t', 0); s.torus((-.14, .5, 0), .24, .05, G, metal=1); s.torus((-.12, -.18, 0), .19, .035, G, R=rot(0, 0, .15), metal=1)
@obj
def wingboot(s): O['boot'](s); s.group('w', .006); [s.plate([(0, 0), (-.18, .05), (-.46 + .05 * i, .16), (-.2, .15), (0, .12)], .025, T((-.2, -.18 + i * .16, .2), rot(0, .2, -.25 + .1 * i)), 0xf4f0e4) for i in range(3)]
@obj
def paw(s): solo(s); c = 0x8a5a34; s.group('p', .05); s.ell((0, -.2, 0), (.33, .27, .14), c, relief=FUR); s.group('t', .02); [s.ell((x, y, .02), (.115, .15, .12), c, relief=FUR, R=rot(0, 0, -x * .8)) for x, y in ((-.38, .1), (-.14, .3), (.14, .3), (.38, .1))]; s.group('d', 0); s.ell((0, -.2, .12), (.2, .15, .05), 0x3a2420); [s.ell((x * 1.0, y, .12), (.06, .075, .04), 0x3a2420) for x, y in ((-.38, .1), (-.14, .3), (.14, .3), (.38, .1))]; s.group('c', 0); [s.tube([(x, y + .1, .05), (x * 1.25, y + .3, .12), (x * 1.3, y + .42, .22)], [.05, .035, .004], BO) for x, y in ((-.38, .1), (-.14, .3), (.14, .3), (.38, .1))]
@obj
def claws(s): solo(s); [s.group('c%d' % i, 0) or s.tube([(-.4 + i * .27, .5, 0), (-.3 + i * .27, .1, .16), (-.42 + i * .27, -.5, .1)], [.11, .085, .004], (BO, 0x5a4030), relief=(6, .004, 40)) for i in range(4)]
@obj
def fangs(s): s.group('g', .04); s.tube([(0, .34, .1), (.35, .28, 0), (.55, .1, -.15)], [.13, .13, .1], 0xb84048); s.group('t', 0); s.cone((.3, .26, .08), (.26, -.52, .16), .12, .005, (0xffffff, BO)); s.cone((.1, .25, .14), (.1, .0, .2), .07, .02, BO); s.cone((.48, .18, -.04), (.47, -.08, 0), .07, .02, BO)
@obj
def tooth(s): O['fangs'](s)
def hd(s, *a, **k): beast(s, *a, **k); s.base = np.eye(4)
@obj
def wolf(s): hd(s, 0x7c8698, 0xffd040, .8, teeth=2)
@obj
def bear(s): hd(s, 0x7a4a2c, 0x402010, .5, w=.4, ears='round', teeth=1)
@obj
def cat(s): hd(s, 0x4a3a68, 0x9cff60, .32, w=.3, teeth=1, nose=0xd07080)
@obj
def lion(s): s.group('m', .05); [s.cone((math.sin(a) * .3, math.cos(a) * .3, -.15), (math.sin(a) * .74, math.cos(a) * .74, -.28), .17, .03, (0x8a4a1c, 0xc8782c), relief=HAIR) for a in np.linspace(.0, PI, 10)]; hd(s, 0xd89a48, 0xffe070, .5, w=.36, ears='round', teeth=1, fluff=False)
@obj
def hare(s): s.group('e', .03); s.cone((.14, .3, -.1), (.26, 1.0, -.2), .12, .05, 0xc8b090, flat=.5); s.cut(s.cone, (.14, .4, .0), (.25, .95, -.1), .06, .03, 0xe0a0a0, carvepaint=True); hd(s, 0xd0b898, 0x301810, .25, w=.26, ears='', nose=0xd07080, teeth=1)
@obj
def sheep(s): s.group('w', .05); [s.ell((math.sin(a) * .42, .1 + math.cos(a) * .42, -.1), .2, 0xf0e8d8, relief=FUR) for a in np.linspace(0, PI, 7)]; s.ell((0, .1, -.2), .48, 0xe8e0d0, relief=FUR); hd(s, 0x4a4048, 0xffe8a0, .35, w=.3, ears='droop', teeth=0, fluff=False, skullw=.8)
@obj
def boar(s): hd(s, 0x5a4038, 0xff8040, .75, w=.42, teeth=0, nose=0xc88878); s.group('k', 0); s.tube([(.17, -.2, .5), (.32, -.12, .6), (.33, .1, .62)], [.06, .05, .005], BO)
@obj
def bull(s): hd(s, 0x6a3a28, 0xff7040, .75, w=.44, ears='droop', teeth=0, nose=0x2a1818, drop=.1); s.group('h', .01); s.tube([(.3, .4, -.05), (.6, .46, 0), (.72, .7, .15)], [.1, .09, .008], (0x4a3a30, BO), relief=(6, .006, 40))
@obj
def dragon(s): hd(s, 0x3f8a50, 0xffc030, .9, w=.36, ears='fin', earc=0x9a3030, relief=(6, .012, 30), fluff=False, nose=None, teeth=3); s.group('h', .01); s.tube([(.2, .4, -.1), (.35, .66, -.25), (.4, .9, -.5)], [.09, .07, .006], (0x3a3028, BO), relief=(6, .006, 40))
@obj
def snake(s):
    solo(s); g = 0x4a9a3c; s.group('b', .01); s.tube([(.45, -.52, 0), (-.3, -.5, .12), (-.46, -.22, .1), (.1, -.14, .06), (.4, .06, .0), (.1, .26, .05), (-.12, .36, .14)], [.03, .11, .13, .14, .14, .13, .12], (0x2c6a30, g), relief=(6, .01, 30), n=5); s.group('h', .04); s.ell((-.22, .42, .22), (.22, .15, .2), g, relief=(6, .006, 40)); s.group('e', 0); [s.ell((-.24 + q * .13, .5, .34), .045, 0xffd030, glow=.8) for q in (1, -1)]; s.group('f', 0); [s.cone((-.24 + q * .07, .36, .38), (-.25 + q * .07, .2, .42), .025, .003, 0xffffff) for q in (1, -1)]; s.group('t', 0); s.tube([(-.24, .36, .4), (-.32, .26, .56), (-.42, .3, .6)], [.02, .016, .004], 0xd82840)
@obj
def eagle(s): solo(s); w = 0xf0ead8; s.group('h', .03); s.ell((.05, .12, 0), (.4, .38, .36), w, relief=FUR); [s.cone((.2, .1 - i * .15, 0), (.62, -.1 - i * .2, -.1), .16, .02, (w, 0xc0a880), relief=HAIR) for i in range(4)]; s.cone((.1, -.1, 0), (.18, -.6, -.05), .32, .3, (0x5a3a28, 0x7a5030), relief=HAIR); s.group('b', .02); s.tube([(-.24, .12, .1), (-.5, .08, .14), (-.62, -.18, .14)], [.17, .13, .01], 0xf0a830); s.group('e', 0); s.ell((-.13, .22, .3), .07, 0xffb020, glow=.6); s.ell((-.15, .22, .355), .032, 0x180c08); s.group('o', .01); s.cone((-.3, .33, .24), (.05, .34, .34), .05, .04, 0xd8d0bc)
@obj
def owl(s): c = 0x8a6440; s.group('b', .04); s.ell((0, -.1, 0), (.46, .56, .36), (0xc8a878, c), relief=FUR); s.cone((.26, .34, .1), (.42, .7, .05), .12, .01, c); s.group('d', 0); s.ell((.19, .18, .27), (.2, .2, .1), 0xe8d8b0); s.group('e', 0); s.ell((.18, .18, .36), .105, 0xffb020, glow=.7); s.ell((.17, .18, .44), .05, 0x100808); s.group('k', 0); s.cone((0, .1, .38), (0, -.08, .5), .06, .005, 0xe0a040)
@obj
def bat(s): s.group('w', .004); s.plate([(.0, .1), (.2, .3), (.5, .52), (.86, .3), (.8, -.1), (.66, .02), (.54, -.24), (.4, -.02), (.22, -.28), (.1, -.1)], .02, T(R=rot(0, -.3, 0)), (0x3a1c50, 0x7a3c98), edge=.02, bend=.2); s.tube([(.1, .12, .05), (.48, .5, .16), (.84, .3, .3)], [.045, .035, .02], 0x2c1438); s.group('b', .04); s.ell((0, -.02, .1), (.16, .24, .16), 0x3a2048, relief=FUR); s.ell((0, .24, .16), (.17, .16, .15), 0x4a2858, relief=FUR); s.cone((.1, .32, .14), (.17, .56, .1), .07, .01, 0x4a2858); s.group('e', 0); s.ell((.07, .26, .3), .035, 0xff4030, glow=1)
@obj
def wing(s): s.group('w', .008); [s.plate([(0, 0), (.09, .16), (.07, .46 + .05 * (5 - i)), (0, .56 + .05 * (5 - i)), (-.06, .4), (-.05, .12)], .022, T((.08 + .02 * i, .24 - .09 * i, .02 * i), rot(0, 0, -.35 - .24 * i)), (tone(0xf0ead8, .85), 0xffffff)) for i in range(7)]; s.group('g', 0); s.ell((0, .1, .16), .12, HOL, glow=.8)
@obj
def imp(s): c = 0xc84438; hd(s, c, 0xffe040, .25, w=.26, nose=None, teeth=2, relief=(1, .004, 20), fluff=False); s.group('h', .01); s.tube([(.2, .42, 0), (.3, .7, -.05), (.18, .9, .1)], [.09, .06, .006], (0x2a1818, 0x8a6a58))
@obj
def troll(s): s.group('h', .06); c = 0x7a9a4a; s.ell((0, .1, 0), (.42, .4, .4), c, relief=(1, .006, 14)); s.box((0, -.28, .1), (.32, .18, .28), c, r=.12); s.cone((0, .28, .32), (.3, .2, .28), .1, .07, tone(c, .85)); s.cone((0, .08, .4), (0, -.04, .56), .09, .12, tone(c, 1.1)); s.cone((.4, .1, 0), (.8, .3, -.1), .13, .02, c); s.group('e', 0); s.ell((.17, .1, .38), .065, 0xffc030, glow=.8); s.group('t', 0); s.cone((.17, -.3, .36), (.2, -.02, .44), .055, .006, BO); s.group('m', 0); s.tube([(0, -.26, .4), (.28, -.24, .3)], [.03, .02], 0x2a1810)
@obj
def mask(s): s.group('m', 0); s.loft([(-.5, .14, .12, 0, .0), (-.1, .38, .2), (.3, .42, .22), (.5, .3, .16)], c=(0xe8e0d8, 0xffffff), rnd=.02); s.cut(s.ell, (.17, .1, .22), (.12, .07, .14), 0x140814, k=.01, carvepaint=True, R=rot(0, 0, .3)); s.cut(s.tube, [(0, -.22, .2), (.14, -.18, .18), (.2, -.08, .16)], [.022, .02, .008], 0x140814, k=.01, carvepaint=True); s.group('g', 0); s.box((0, .36, .2), (.04, .1, .04), G, r=.01, metal=1); s.ell((0, .3, .24), .06, 0xd83040, glow=.6)
@obj
def ghost(s): c = 0xb8a8f0; s.group('g', .08); s.ell((0, .2, 0), (.4, .4, .32), c, glow=.4); solo(s); [s.tube([(x, .1, 0), (x * 1.1, -.3, 0), (x * 1.3 + .06, -.62 + .1 * abs(x), 0)], [.24, .17, .02], (c, 0x6a50c8), glow=.4) for x in (-.26, 0, .26)]; s.group('e', 0); [s.ell((q * .15, .24, .29), (.075, .11, .06), 0x180c30) for q in (1, -1)]; s.ell((0, .02, .32), (.07, .1, .04), 0x180c30)
@obj
def angel(s): O['wing'](s); s.group('h', 0); s.torus((0, .56, .1), .2, .035, G, R=rot(.35), metal=1, glow=.4)
@obj
def hood(s): solo(s); c = 0x4a3a78; s.group('h', .05); s.lathe(curve([(.5, -.6), (.44, -.2), (.42, .1), (.34, .4), (.12, .62), (.001, .68)]), c=(tone(c, .7), tone(c, 1.3)), relief=CLOTH); s.cut(s.ell, (0, .08, .34), (.28, .34, .3), 0x08050e, k=.03, carvepaint=True); s.group('e', 0); [s.ell((q * .11, .1, .22), (.06, .035, .04), 0xc77dff, glow=1, R=rot(0, 0, q * .3)) for q in (1, -1)]; s.group('c', 0); s.ell((0, -.36, .42), .07, G, metal=1)
@obj
def wizard(s): solo(s); c = 0x3a4aa8; s.group('h', .04); s.tube([(0, -.3, 0), (0, .1, 0), (.08, .42, 0), (.3, .62, .02)], [.4, .28, .14, .01], (tone(c, .8), tone(c, 1.3)), relief=CLOTH, n=5); s.group('b', 0); s.cyl((0, -.42, 0), (0, -.36, 0), .68, .62, c, rnd=.025); s.torus((0, -.26, 0), .4, .05, G, metal=1); s.group('s', 0); s.ell((-.02, -.24, .42), .08, HOL, glow=.8)
@obj
def helm(s): s.group('h', .02); s.lathe(curve([(.4, -.4), (.43, 0), (.36, .32), (.001, .48)]), c=(IR, SI), metal=1, relief=DENT); s.cut(s.box, (0, -.04, .4), (.3, .055, .2), 0x0a0810, r=.02, carvepaint=True); s.cut(s.box, (0, -.3, .4), (.05, .22, .2), 0x0a0810, r=.02, carvepaint=True); s.group('t', 0); s.box((0, .2, .3), (.04, .28, .16), G, r=.02, metal=1); s.torus((0, -.38, 0), .41, .04, G, metal=1); s.group('p', .02); [s.cone((0, .45, -.05 - i * .06), (0, .72 - i * .1, -.2 - i * .12), .07, .02, RED, relief=HAIR) for i in range(4)]
@obj
def smith(s): O['troll'](s)
# ---------------------------------------------------------------- things
@obj
def crown(s): s.group('c', 0); s.lathe([(.46, -.3), (.5, .02)], c=(tone(G, .8), G), shell=.045, metal=1); s.group('p', .01); [s.cone((math.sin(a) * .5, -.02, math.cos(a) * .5), (math.sin(a) * .6, .42, math.cos(a) * .6), .12, .02, G, metal=1, flat=.4, ref=(math.sin(a), 0, math.cos(a))) or s.ell((math.sin(a) * .6, .45, math.cos(a) * .6), .055, G, metal=1) for a in np.arange(4) * PI / 4 + 0]; s.ell((0, .45, .6), .055, G, metal=1); s.group('g', 0); s.ell((0, -.13, .52), (.1, .1, .06), 0xe02838, glow=.5); s.ell((.32, -.13, .4), (.07, .07, .06), 0x3880f0, glow=.5); s.group('v', 0); s.ell((0, -.02, 0), (.43, .32, .43), 0x8c1c30, relief=CLOTH)
@obj
def trophy(s): s.group('c', .01); s.lathe(curve([(.3, -.56), (.27, -.48), (.07, -.4), (.06, -.2), (.24, -.08), (.38, .16), (.42, .5)]), c=(tone(G, .8), G), shell=.03, metal=1); s.tube([(.38, .4, 0), (.66, .36, 0), (.6, .06, 0), (.3, -.02, 0)], [.04] * 4, G, metal=1); s.ell((0, -.0, 0), (.3, .1, .3), G, metal=1)
@obj
def medal(s): s.group('r', 0); s.plate([(.02, .1), (.2, .1), (.38, .66), (.12, .66)], .02, c=RED); s.group('m', 0); s.cyl((0, -.2, -.05), (0, -.2, .07), .38, .36, G, rnd=.03, metal=1); s.torus((0, -.2, .07), .3, .03, tone(G, .8), R=rot(PI / 2), metal=1); s.group('s', 0); s.plate([(.24 * (1 if i % 2 == 0 else .45) * math.sin(i * PI / 5), -.2 + .24 * (1 if i % 2 == 0 else .45) * math.cos(i * PI / 5)) for i in range(10)], .1, c=tone(G, 1.2), metal=1, mir=False)
@obj
def star(s): s.group('s', .01); s.plate([(.66 * (1 if i % 2 == 0 else .46) * math.sin(i * PI / 5), .66 * (1 if i % 2 == 0 else .46) * math.cos(i * PI / 5)) for i in range(10)], .12, c=(tone(G, .85), 0xffd860), edge=.34, metal=.6, mir=False, glow=.15)
@obj
def coins(s):
    solo(s); r = np.random.default_rng(3); s.group('c', 0)
    for i, (x, z, n) in enumerate(((-.3, .1, 3), (.3, .05, 5), (0, .3, 2), (.02, -.15, 7))):
        for q in range(n): dx, dz = (r.random(2) - .5) * .05; s.cyl((x + dx, -.45 + q * .105, z + dz), (x + dx, -.36 + q * .105, z + dz), .24, .24, tone(G, .9 + .25 * r.random()), rnd=.02, metal=1)
    s.group('d', 0); s.cyl((.44, -.42, .42), (.5, -.12, .5), .22, .22, G, rnd=.02, metal=1) if False else s.torus((.02, -.24, .3), .17, .025, tone(G, .75), metal=1)
@obj
def pouch(s): solo(s); s.group('p', .04); s.lathe(curve([(.001, -.56), (.36, -.5), (.46, -.16), (.3, .16), (.13, .28), (.22, .48)]), c=(tone(LE, .9), tone(LE, 1.6)), relief=LEATHER_R); s.group('t', 0); s.torus((0, .27, 0), .15, .045, G, metal=1); [s.cyl((x, y, .3 + z), (x + .02, y + .02, .36 + z), .13, .13, G, rnd=.02, metal=1) for x, y, z in ((.34, -.46, .14), (-.3, -.5, .16))]
@obj
def gem(s): s.group('g', 0); s.lathe([(.001, -.58), (.5, .1), (.34, .36), (.001, .36)], T(R=rot(.35, .3)), (0x2050c8, 0x70c8ff), sides=8, facet=.05, glow=.4, mir=False)
@obj
def crystal(s): solo(s); [s.group('c%d' % i, 0) or s.lathe([(.001, 0), (r * .8, 0), (r, l * .6), (.001, l)], T((x, -.55, z), rot(0, i, a)), (0x3a78d8, 0xd8f6ff), sides=6, facet=.08, glow=.45) for i, (x, z, r, l, a) in enumerate(((0, 0, .2, 1.2, 0), (-.2, .08, .15, .85, .4), (.2, .06, .15, .92, -.35), (-.08, .2, .1, .5, .2), (.14, .2, .1, .45, -.2)))]
@obj
def iceblock(s): s.group('b', .0); solo(s); s.box((0, 0, 0), (.42, .5, .36), (0x5aa8e0, 0xc8f0ff), R=rot(.15, .6, .05), r=.08, relief=(1, .02, 5), glow=.3); s.group('x', 0); [s.cone((x, -.35, .3), (x * 1.3, .1, .5), .1, .004, 0xe8faff, glow=.3) for x in (-.3, .05, .35)]
@obj
def snow(s):
    solo(s); s.group('s', .01)
    for i in range(6):
        R = rot(0, 0, i * PI / 3); s.cone((0, 0, 0), R @ v3(0, .66, 0), .06, .045, (0xffffff, 0x9fdcff), glow=.35)
        for y, l in ((.3, .2), (.48, .15)): [s.cone(R @ v3(0, y, 0), R @ v3(q * l, y + l * .7, 0), .042, .025, 0xd8f4ff, glow=.35) for q in (1, -1)]
    s.ell((0, 0, 0), (.14, .14, .09), 0xffffff, glow=.5)
def pot(s, c): solo(s); s.group('l', 0); s.lathe(curve([(.001, -.54), (.32, -.5), (.44, -.2), (.3, .1), (.13, .2), (.12, .3)]), c=(tone(c, .6), c), glow=.35); s.group('h', 0); s.ell((-.2, -.1, .36), (.05, .14, .04), 0xffffff, glow=.7, R=rot(0, 0, -.3)); s.ell((.1, -.3, .4), .035, 0xffffff, glow=.6); s.group('n', 0); s.torus((0, .2, 0), .14, .045, G, metal=1); s.cyl((0, .28, 0), (0, .5, 0), .12, .15, 0xb08050, rnd=.03, relief=WOOD); s.torus((0, -.5, 0), .27, .05, G, metal=1)
@obj
def potion(s): pot(s, 0xe83848)
@obj
def poison(s): pot(s, 0x6ae838)
@obj
def manapot(s): pot(s, 0x3f8cf8)
@obj
def book(s): solo(s); s.group('c', 0); s.base = T(R=rot(.35, -.5, .12)); s.box((0, 0, 0), (.42, .54, .13), (0x4a1c58, 0x8a3a90), r=.03, relief=LEATHER_R); s.group('p', 0); s.box((.03, 0, 0), (.42, .5, .1), 0xe8dcb8, r=.01); s.group('t', 0); [s.box((x, y, 0), (.08, .08, .15), G, r=.02, metal=1) for x in (-.36, .36) for y in (-.48, .48)]; s.torus((0, .02, .13), .2, .03, G, R=rot(PI / 2), metal=1); s.group('e', 0); s.ell((0, .02, .13), (.1, .1, .05), ARC, glow=.9)
@obj
def scroll(s): solo(s); s.group('p', 0); s.base = T(R=rot(0, -.15, -.12)); s.plate([(-.34, -.5), (.34, -.5), (.34, .5), (-.34, .5)], .02, c=(0xd8c490, 0xf4e8c4), bend=.2); s.group('r', .0); [s.cyl((-.42, y, .05), (.42, y, .05), .1, .1, 0xe0cc98, rnd=.03) for y in (.52, -.52)]; [s.cyl((q * .4, y, .05), (q * .54, y, .05), .06, .075, RED, rnd=.02) for y in (.52, -.52) for q in (1, -1)]; s.group('i', 0); [s.box((-.02, .3 - i * .13, .03), (.24 - .05 * (i % 2), .016, .02), 0x5a3a28, r=.008) for i in range(5)]; s.group('w', 0); s.cyl((.16, -.32, 0), (.16, -.32, .08), .11, .1, RED, rnd=.03)
def rune(s, c=0x8a90a0, g=ICE): solo(s); s.group('r', .02); s.box((0, 0, 0), (.36, .52, .16), (tone(c, .7), c), r=.14, relief=STONE); s.group('g', 0); [s.cone((x0, y0, .16), (x1, y1, .16), .035, .035, g, glow=1) for x0, y0, x1, y1 in ((0, -.32, 0, .34), (0, .34, .18, .16), (0, .1, .18, -.06))]
@obj
def runestone(s): rune(s)
@obj
def rune2(s): rune(s, 0x6a4a40, FIRE)
@obj
def rune3(s): rune(s, 0x7a7088, HOL)
@obj
def totem(s): s.group('t', .02); s.cyl((0, -.62, 0), (0, .3, 0), .25, .27, (0x5a3420, WD), relief=WOOD, rnd=.04); s.box((0, .36, .03), (.32, .24, .27), 0xa86838, r=.08, relief=WOOD); s.cone((.28, .4, 0), (.62, .62, -.05), .1, .02, 0xb8302c, flat=.4, ref=(0, 0, 1)); s.group('f', 0); s.cone((0, .36, .28), (0, .2, .42), .06, .07, 0xc88848); s.box((0, .16, .28), (.2, .045, .04), BO, r=.02); s.group('e', 0); s.ell((.14, .42, .29), .065, 0xffb030, glow=1); [s.torus((0, y, 0), .27, .035, c, relief=LEATHER_R) for y, c in ((-.02, RED), (-.18, 0x3f8c8c), (-.42, G))]
@obj
def moai(s): s.group('t', .04); c = 0x8a8a90; s.box((0, 0, 0), (.32, .6, .26), (tone(c, .7), c), r=.12, relief=STONE); s.box((0, .22, .24), (.33, .07, .1), c, r=.04, relief=STONE); s.box((0, .0, .3), (.07, .2, .1), tone(c, 1.1), r=.04, relief=STONE); s.box((0, -.3, .26), (.16, .05, .07), tone(c, .8), r=.03); s.group('e', 0); s.ell((.16, .1, .26), (.065, .04, .04), FIRE, glow=1)
@obj
def horn(s): solo(s); s.group('h', .01); s.tube([(-.6, .16, 0), (-.3, -.24, .05), (.1, -.3, .1), (.42, .1, .1), (.46, .5, .14)], [.04, .09, .15, .22, .3], (0x5a3c28, BO), relief=(6, .004, 20), n=5); s.group('t', 0); [s.torus(p, r, .045, G, R=frame(d), metal=1) for p, r, d in (((.46, .5, .14), .3, (.05, 1, .1)), ((.1, -.3, .1), .16, (1, .3, 0)), ((-.52, .05, .01), .07, (-.6, .8, 0)))]; s.group('i', 0); s.ell((.465, .52, .145), (.27, .04, .27), 0x1a0e0a)
@obj
def drum(s): s.group('d', 0); s.cyl((0, -.4, 0), (0, .3, 0), .46, .52, (0x8c2c24, 0xc04a30), rnd=.03, relief=WOOD); s.group('s', 0); s.cyl((0, .28, 0), (0, .36, 0), .5, .48, 0xf0dcb0, rnd=.03); [s.torus((0, y, 0), .52, .045, G, metal=1) for y in (.28, -.38)]; [s.cone((math.sin(a) * .52, .26, math.cos(a) * .52), (math.sin(a + .3) * .48, -.36, math.cos(a + .3) * .48), .022, .022, 0xe8d8a8) for a in np.linspace(-.1, 2.8, 6)]
@obj
def bell(s): s.group('b', .01); s.lathe(curve([(.5, -.44), (.46, -.36), (.34, -.16), (.29, .16), (.18, .36), (.001, .4)]), c=(tone(G, .8), G), metal=1); s.torus((0, .47, 0), .1, .035, G, R=rot(PI / 2), metal=1); s.torus((0, -.24, 0), .39, .025, tone(G, 1.15), metal=1); s.group('k', 0); s.ell((0, -.52, 0), .12, IR, metal=1)
@obj
def candle(s): solo(s); s.group('c', .02); s.cyl((0, -.4, 0), (0, .24, 0), .2, .18, (0xd8c898, 0xfff4d8), rnd=.05); [s.cone((x, .22, z), (x * 1.05, y, z * 1.05), .05, .06, 0xfff0d0) for x, z, y in ((.16, .1, -.08), (-.12, .15, -.2), (.0, .2, .02))]; s.group('d', 0); s.lathe([(.3, -.52), (.46, -.44), (.5, -.36)], c=G, shell=.04, metal=1); s.group('w', 0); s.cone((0, .24, 0), (0, .32, 0), .015, .01, 0x201010)
@obj
def chain(s): solo(s); [s.group('c%d' % i, 0) or s.torus((-.42 + i * .28, .42 - i * .28, 0), .21, .062, (IR, SI), R=rot(0, 0, -PI / 4) @ rot(0 if i % 2 else PI / 2, 0, 0) @ rot(PI / 2 * 0), metal=1, relief=DENT) for i in range(4)]
@obj
def lock(s): s.group('l', 0); s.box((0, -.2, 0), (.42, .34, .2), (tone(G, .75), G), r=.08, metal=1, relief=DENT); s.group('b', 0); s.tube([(.26, .1, 0), (.26, .36, 0), (.14, .52, 0), (0, .56, 0)], [.07] * 4, SI, metal=1, n=5); s.group('k', 0); s.ell((0, -.14, .2), (.085, .085, .04), 0x100808); s.cone((0, -.16, .2), (0, -.36, .2), .035, .055, 0x100808)
@obj
def key(s): solo(s); s.base = T(R=rot(0, 0, -.7)); s.group('k', .01); s.torus((0, .42, 0), .19, .06, G, R=rot(PI / 2), metal=1); s.cone((0, .2, 0), (0, -.6, 0), .055, .05, G, metal=1); [s.box((.14, y, 0), (.13, .05, .035), G, r=.015, metal=1) for y in (-.52, -.36)]; s.ell((0, .18, 0), .09, G, metal=1)
@obj
def castle(s): c = 0x9a94a8; s.group('c', 0); s.box((0, -.22, 0), (.42, .36, .2), (tone(c, .7), c), r=.02, relief=STONE); s.cyl((.46, -.58, 0), (.46, .24, 0), .2, .18, (tone(c, .75), tone(c, 1.05)), relief=STONE, rnd=.02); s.cyl((0, -.3, -.12), (0, .4, -.12), .22, .2, (tone(c, .75), c), relief=STONE, rnd=.02, mir=False); s.group('r', 0); s.cyl((.46, .22, 0), (.46, .7, 0), .27, .012, (0x7a2430, 0xc04848)); s.cyl((0, .38, -.12), (0, .95, -.12), .3, .012, (0x7a2430, 0xc04848), mir=False); s.group('g', 0); s.cut(s.box, (0, -.42, .2), (.13, .2, .15), 0x1a1018, r=.02, carvepaint=True, on='c'); s.ell((.46, .06, .18), (.045, .08, .04), 0xffc860, glow=1); s.box((0, -.4, .19), (.12, .18, .02), 0x3a2418, relief=WOOD)
@obj
def pillar(s): c = 0xc8ccd8; s.group('p', .01); s.lathe([(.24, -.46), (.21, .4)], c=(tone(c, .75), c), sides=12, facet=.06); [s.box((0, y, 0), (w, .06, w), c, r=.02, relief=STONE) for y, w in ((-.58, .4), (-.48, .32), (.44, .3), (.55, .38))]
@obj
def tomb(s): c = 0x8c90a0; s.group('t', .02); s.box((0, -.08, 0), (.36, .44, .12), (tone(c, .65), c), r=.05, relief=STONE); s.cyl((0, .3, -.12), (0, .3, .12), .36, .36, c, rnd=.04, relief=STONE); s.box((0, -.56, .04), (.52, .08, .26), tone(c, .8), r=.03, relief=STONE); s.group('x', 0); s.box((0, .2, .13), (.045, .24, .03), 0x3a3444, r=.01); s.box((0, .28, .13), (.16, .045, .03), 0x3a3444, r=.01)
@obj
def coffin(s): P = [(-.2, .64), (.2, .64), (.36, .3), (.22, -.64), (-.22, -.64), (-.36, .3)]; s.group('c', 0); s.plate(P, .14, c=(0x4a2c20, 0x8a5634), relief=WOOD, rnd=.02, mir=False); s.plate([(x * .8, y * .84) for x, y in P], .18, c=(0x5a3828, 0xa06a40), relief=WOOD, rnd=.02, mir=False); s.group('g', 0); s.box((0, .14, .19), (.045, .26, .02), G, r=.01, metal=1); s.box((0, .24, .19), (.15, .045, .02), G, r=.01, metal=1)
@obj
def chest(s): s.group('w', 0); s.box((0, -.26, 0), (.54, .28, .36), (0x6a3a20, 0xa8683a), r=.03, relief=WOOD); s.cyl((-.54, .02, 0), (.54, .02, 0), .37, .37, (0x8a5030, 0xb87844), rnd=.03, relief=WOOD); s.group('t', 0); [s.box((x, -.1, 0), (.05, .47, .4), G, r=.02, metal=1) for x in (.34,)]; s.cyl((.3, .02, 0), (.38, .02, 0), .41, .41, G, rnd=.02, metal=1); s.box((0, .0, .02), (.57, .04, .39), G, r=.015, metal=1); s.box((0, -.02, .39), (.1, .13, .05), G, r=.03, metal=1); s.ell((0, -.03, .45), .035, 0x100808)
@obj
def gift(s): s.group('b', 0); s.box((0, -.18, 0), (.42, .36, .42), (0x8c2030, 0xd84048), R=rot(0, .5), r=.04, mir=False); s.group('r', 0); s.box((0, -.18, 0), (.09, .38, .44), G, R=rot(0, .5), r=.02, metal=.7, mir=False); s.box((0, -.18, 0), (.44, .38, .09), G, R=rot(0, .5), r=.02, metal=.7, mir=False); s.tube([(0, .2, 0), (.22, .5, .05), (.4, .36, .08), (0, .2, .02)], [.04, .08, .07, .04], G, metal=.7)
@obj
def barrel(s): s.group('b', 0); s.lathe(curve([(.34, -.58), (.45, 0), (.34, .58)]), c=(0x7a4626, 0xb87844), relief=WOOD, sides=14, facet=.03); s.group('h', 0); [s.torus((0, y, 0), r, .045, IR, metal=1) for y, r in ((-.42, .39), (.42, .39), (-.14, .445), (.14, .445))]
@obj
def bomb(s): solo(s); s.group('b', 0); s.ell((0, -.12, 0), .48, (0x181c28, 0x4a5068), metal=.7); s.cyl((.16, .24, .1), (.24, .42, .15), .14, .14, IR, rnd=.03, metal=1); s.group('f', 0); s.tube([(.24, .4, .15), (.3, .56, .16), (.46, .6, .14)], [.035] * 3, 0xd8c08a); s.group('g', 0); s.ell((.5, .61, .14), .1, 0xffd860, glow=1)
@obj
def trap(s): s.group('t', 0); s.torus((0, -.2, 0), .54, .055, (IR, SI), R=rot(.25), metal=1); [s.cone((math.sin(a) * .52, -.18 + math.cos(a) * .13, math.cos(a) * .5), (math.sin(a) * .4, .24 + math.cos(a) * .1, math.cos(a) * .36), .085, .004, SI, metal=1) for a in np.linspace(.2, PI - .2, 7)]; s.cyl((0, -.26, 0), (0, -.2, .05), .2, .18, G, metal=1, rnd=.02)
@obj
def spikes(s): solo(s); s.group('b', 0); s.box((0, -.46, 0), (.6, .1, .34), 0x6a6474, r=.03, relief=STONE); [s.group('s%d' % i, 0) or s.cone((x, -.42, z), (x * 1.05, y, z), .1, .004, (IR, 0xeef4ff), metal=1) for i, (x, z, y) in enumerate(((-.4, .1, .4), (-.13, .18, .56), (.14, .14, .44), (.42, .1, .5), (-.26, -.12, .3), (.02, -.12, .34), (.28, -.12, .28)))]
@obj
def brazier(s): s.group('b', .01); s.lathe(curve([(.1, -.3), (.34, -.2), (.5, .1)]), c=(tone(IR, .7), IR), shell=.04, metal=1, relief=DENT); s.cone((.12, -.28, .1), (.34, -.66, .26), .045, .035, IR, metal=1); s.torus((0, .1, 0), .5, .05, BR, metal=1); s.group('c', 0); [s.ell((x, .1, z), .13, 0xff8030, glow=.9) for x, z in ((.12, .1), (.3, .0), (.14, .26))]
@obj
def torch(s): solo(s); s.group('t', .01); s.cone((.3, -.66, 0), (-.04, .1, 0), .055, .08, WD, relief=WOOD); s.lathe([(.09, 0), (.19, .16), (.2, .24)], T((-.08, .08, 0), rot(0, 0, .4)), IR, shell=.03, metal=1)
@obj
def lantern(s): s.group('l', 0); s.cyl((0, -.42, 0), (0, .16, 0), .28, .26, 0xffc850, glow=.9); s.group('m', .01); [s.cyl((0, y, 0), (0, y + .09, 0), r, r2, BR, rnd=.02, metal=1) for y, r, r2 in ((-.54, .38, .34), (.14, .34, .2), (.24, .2, .1))]; [s.cone((math.sin(a) * .3, -.46, math.cos(a) * .3), (math.sin(a) * .28, .18, math.cos(a) * .28), .03, .03, BR, metal=1) for a in (0, .8, 1.6, 2.4)]; s.torus((0, .48, 0), .16, .035, BR, R=rot(PI / 2), metal=1)
def treeo(s, c): s.group('t', .04); s.cone((0, -.64, 0), (0, .0, 0), .13, .08, WD, relief=BARK); [s.cone((0, -.6, 0), (x, -.68, z), .06, .02, WD, relief=BARK) for x, z in ((.3, .1), (.1, .3))]; s.group('l', .05); solo(s); [s.ell((x, y, z), r, tone(c, k), relief=(4, .03, 24)) for x, y, z, r, k in ((0, .36, 0, .32, 1.15), (-.3, .1, .05, .26, .95), (.3, .12, .02, .27, 1), (0, .08, .2, .28, 1.05), (.12, .3, .2, .2, 1.2))]
@obj
def tree(s): treeo(s, 0x4f9a3c)
@obj
def pine(s): s.group('t', .02); s.cone((0, -.68, 0), (0, -.3, 0), .1, .08, WD, relief=BARK); s.group('l', .01); [s.cone((0, y, 0), (0, y + h, 0), r, .01, (0x1c5a30, 0x5cb050), relief=(4, .04, 22)) for y, h, r in ((-.4, .52, .46), (-.1, .5, .37), (.2, .48, .27))]
def leafo(s, c, a=-.6): solo(s); s.base = T(R=rot(-.2, .2, a)); s.group('l', 0); s.plate([(0, -.5), (.18, -.32), (.3, 0), (.2, .32), (0, .64), (-.2, .32), (-.3, 0), (-.18, -.32)], .03, c=(tone(c, .7), tone(c, 1.25)), edge=.2, bend=-.6, rnd=.01); s.group('v', .004); s.cone((0, -.72, .03), (0, .55, .05), .035, .008, tone(c, 1.5)); [s.cone((0, y, .045), (q * .2, y + .16, -.0), .014, .005, tone(c, 1.45)) for y in (-.26, -.04, .18) for q in (1, -1)]
@obj
def leaf(s): leafo(s, 0x5fb040)
@obj
def vine(s): solo(s); s.group('v', .01); s.tube([(-.5, -.5, 0), (-.1, -.3, .1), (-.2, .1, .15), (.2, .2, .08), (.1, .5, .0), (.36, .6, 0)], [.09, .08, .07, .06, .045, .01], (0x4a3420, 0x6a9a3c), relief=BARK, n=5); s.group('l', 0); [s.plate([(0, 0), (.1, .1), (.09, .24), (0, .36), (-.09, .24), (-.1, .1)], .014, T(p, rot(0, .2, a)), (0x3a7a30, 0x8ce060), edge=.05) for p, a in (((-.1, -.28, .16), -1.4), ((-.22, .04, .2), 1.0), ((.18, .2, .14), -1.0), ((.1, .42, .06), 1.1), ((-.36, -.4, .08), .4))]; [s.cone(p, q, .035, .003, BO) for p, q in (((-.18, -.1, .16), (.02, -.04, .24)), ((0, .17, .14), (.04, .36, .2)))]
@obj
def flower(s): solo(s); s.group('p', .01); [s.plate([(0, .08), (.15, .22), (.17, .42), (0, .6), (-.17, .42), (-.15, .22)], .03, T(R=rot(0, 0, i * 2 * PI / 5) @ rot(.3)), (0xf8c0d8, 0xe85a98), bend=-1, edge=.06) for i in range(5)]; s.group('c', 0); s.ell((0, 0, .06), (.13, .13, .1), 0xffd040, relief=(1, .01, 40), glow=.2)
@obj
def sprout(s): solo(s); s.group('d', .03); s.ell((0, -.5, 0), (.44, .15, .3), 0x5a3a24, relief=(4, .02, 24)); s.group('s', .01); s.tube([(0, -.45, 0), (.03, -.1, .02), (0, .1, 0)], [.06, .05, .04], 0x6ab040); s.group('l', 0); [s.plate([(0, 0), (.13, .12), (.15, .32), (0, .56), (-.13, .34), (-.1, .12)], .025, T((0, .06, 0), rot(0, 0, a) @ rot(.2)), (0x4a9a30, 0xa8f068), edge=.08) for a in (.85, -.75)]
@obj
def mushroom(s): s.group('s', .03); s.lathe(curve([(.2, -.58), (.15, -.3), (.13, .0)]), c=(0xc8b890, 0xf4e8cc)); s.group('c', 0); s.lathe(curve([(.1, -.02), (.5, -.08), (.5, .1), (.3, .42), (.001, .52)]), c=(0x9a1c28, 0xe04838)); s.group('d', 0); [s.ell(p, r, 0xfff4e0) for p, r in (((0, .22, .42), .09), ((.27, .3, .24), .07), ((.38, .06, .32), .06))]
@obj
def rock(s): solo(s); s.group('r', .02); c = 0x8a7a68; s.box((0, -.1, 0), (.42, .36, .34), (tone(c, .65), c), R=rot(.3, .5, .2), r=.16, relief=STONE); s.box((.24, .24, .06), (.22, .2, .2), tone(c, 1.15), R=rot(.2, .9, .5), r=.09, relief=STONE); s.box((-.36, -.36, .16), (.18, .16, .16), tone(c, .9), R=rot(.5, .2, .3), r=.08, relief=STONE)
@obj
def wall(s): solo(s); r = np.random.default_rng(5); s.group('m', 0); s.box((0, 0, -.04), (.56, .48, .1), 0x4a4048); [s.group('b%d' % (i % 5), 0) or s.box((x, y, .02), (.17, .09, .12), tone(0xa05a40, .8 + .5 * r.random()), r=.03, relief=STONE) for i, (x, y) in enumerate([(-.38 + q * .38 + (.0 if w % 2 else .1) - .05, -.38 + w * .2) for w in range(5) for q in range(3)])]
@obj
def volcano(s): solo(s); s.group('v', .02); s.lathe(curve([(.7, -.56), (.42, -.2), (.22, .16), (.2, .2)]), c=(0x3a2c30, 0x6a4c48), relief=STONE); s.group('l', .01); s.ell((0, .2, 0), (.2, .06, .2), FIRE, glow=1); [s.tube([(x * .4, .2, .16), (x, -.1, .34), (x * 1.5, -.5, .6)], [.05, .06, .05], (0xffb030, 0xff4a10), glow=1) for x in (-.24, .1, .3)]
@obj
def sun(s): solo(s); s.group('s', 0); s.ell((0, 0, 0), .34, 0xffd040, glow=.6); s.group('r', 0); [s.cone((math.sin(a) * .38, math.cos(a) * .38, 0), (math.sin(a) * (.7 if i % 2 else .58), math.cos(a) * (.7 if i % 2 else .58), 0), .1, .005, (0xffc030, 0xff8020), glow=.6) for i, a in enumerate(np.arange(12) * PI / 6)]
@obj
def moon(s): solo(s); s.group('m', 0); s.ell((0, 0, 0), (.58, .58, .2), 0xe8ecff, glow=.4, relief=(1, .014, 8)); s.cut(s.ell, (.3, .12, .02), (.5, .5, .5), 0x9098d0, k=.02, carvepaint=True)
@obj
def darkmoon(s): solo(s); s.group('m', 0); s.ell((0, 0, 0), .5, (0x140a24, 0x4a2c78), relief=(1, .016, 8)); s.group('r', 0); s.torus((0, 0, -.1), .54, .03, SHA, R=rot(PI / 2), glow=1)
@obj
def orb(s): solo(s); s.group('o', 0); s.ell((0, .06, 0), .4, (0x4a20a0, 0xc080ff), glow=.5); s.ell((-.14, .22, .32), (.08, .06, .04), 0xffffff, glow=1); s.group('b', .01); s.lathe(curve([(.4, -.56), (.3, -.44), (.2, -.32), (.26, -.24)]), c=G, shell=.04, metal=1); [s.tube([(math.sin(a) * .24, -.3, math.cos(a) * .24), (math.sin(a) * .43, -.1, math.cos(a) * .43), (math.sin(a) * .42, .06, math.cos(a) * .42)], [.05, .04, .01], G, metal=1) for a in (-.9, .9, 2.4, 3.9)]
def ballo(s, c, c2): solo(s); s.group('o', 0); s.ell((0, 0, 0), .42, (c2, c), glow=.75, relief=(1, .02, 7))
@obj
def blueball(s): ballo(s, 0x9fe4ff, 0x2060d8)
@obj
def fireball(s): ballo(s, 0xffd050, 0xff4a10)
@obj
def shadowball(s): ballo(s, 0xb070ff, 0x3a1088)
@obj
def greenball(s): ballo(s, 0xa0ff70, 0x1c8a30)
@obj
def cross(s): s.group('c', .01); s.box((0, -.02, 0), (.1, .6, .08), (tone(G, .85), G), r=.03, metal=1); s.box((0, .18, 0), (.38, .1, .08), G, r=.03, metal=1); [s.ell(p, .12, G, metal=1) for p in ((0, .6, 0), (0, -.62, 0), (.42, .18, 0))]; s.group('g', 0); s.ell((0, .18, .09), (.12, .12, .07), 0xfff0a0, glow=1)
@obj
def scales(s): s.group('s', .01); s.cone((0, -.56, 0), (0, .5, 0), .05, .04, G, metal=1); s.lathe([(.28, -.62), (.22, -.54), (.05, -.48)], c=G, metal=1); s.cone((0, .4, 0), (.46, .34, 0), .04, .03, G, metal=1); s.ell((0, .54, 0), .08, G, metal=1); [s.cone((.46, .34, 0), (.46 + q * .16, -.04, 0), .012, .012, G, metal=1) for q in (1, -1)]; s.lathe([(.001, -.2), (.14, -.16), (.21, -.04)], T((.46, 0, 0)), G, shell=.02, metal=1)
@obj
def beads(s): solo(s); s.group('b', 0); [s.ell((math.sin(a) * .4, .16 + math.cos(a) * .42, 0), .085, 0x8a4a28 if i % 4 else G, metal=0 if i % 4 else 1) for i, a in enumerate(np.linspace(.35, 2 * PI - .35, 15) + PI)]; s.group('c', .01); s.box((0, -.5, 0), (.05, .2, .04), G, r=.015, metal=1); s.box((0, -.45, 0), (.14, .05, .04), G, r=.015, metal=1)
@obj
def brain(s): s.group('b', .015); c = 0xe88aa0; [s.tube([(.06 + .05 * i, .36 - .08 * i, .22 - .1 * i), (.2 + .06 * i, .3 - .1 * i, .3 - .14 * i), (.16 + .08 * i, .06 - .06 * i, .36 - .1 * i), (.32 + .02 * i, -.1, .24 - .1 * i), (.12, -.22, .3 - .1 * i)], [.085] * 5, (tone(c, .75), c), n=4) for i in range(4)]; s.ell((.16, .06, 0), (.36, .38, .3), tone(c, .8)); s.cone((0, -.2, -.05), (0, -.6, -.1), .12, .07, tone(c, .75))
@obj
def mirror(s): s.group('f', 0); s.torus((0, .16, 0), .38, .07, G, R=rot(PI / 2), metal=1); s.cone((0, -.24, 0), (0, -.66, 0), .07, .05, G, metal=1); s.group('g', 0); s.ell((0, .16, -.01), (.37, .37, .05), (0x4a78c8, 0xd8f0ff), glow=.4, mir=False); s.group('j', 0); s.ell((0, .6, .02), .08, ARC, glow=.8); solo(s); s.group('h', 0); s.box((-.1, .24, .045), (.03, .14, .005), 0xffffff, R=rot(0, 0, -.6), glow=.8)
@obj
def feather(s): solo(s); s.base = T(R=rot(0, 0, -.6)); s.group('f', 0); s.plate([(0, -.3), (.14, -.2), (.2, .1), (.12, .5), (0, .72), (-.14, .4), (-.18, .05), (-.12, -.2)], .03, c=(0xc0c8e0, 0xffffff), edge=.16, relief=(6, .01, 60)); s.group('q', 0); s.cone((0, -.7, .02), (0, .6, .03), .03, .008, 0xd8b070)
@obj
def anvil(s): solo(s); s.group('a', .02); s.box((0, .14, 0), (.4, .13, .18), (IR, SI), r=.03, metal=1, relief=DENT); s.cone((-.34, .16, 0), (-.76, .24, 0), .12, .01, SI, metal=1); s.box((0, -.12, 0), (.18, .18, .13), IR, r=.03, metal=1); s.box((0, -.38, 0), (.36, .1, .2), tone(IR, .9), r=.03, metal=1, relief=DENT)
@obj
def bag(s): s.group('b', .03); c = 0x8a5a34; s.box((0, -.14, 0), (.42, .42, .26), (tone(c, .8), c), r=.14, relief=LEATHER_R); s.box((0, .1, .08), (.44, .22, .26), tone(c, 1.3), r=.12, relief=LEATHER_R, k=0); s.group('t', 0); s.box((.2, -.0, .33), (.05, .2, .03), tone(c, .6), r=.015); s.box((.2, -.12, .36), (.075, .06, .03), G, r=.015, metal=1); s.cyl((-.46, .44, 0), (.46, .44, 0), .13, .13, 0x4a7a8c, rnd=.04, relief=CLOTH)
@obj
def meat(s): solo(s); s.group('m', .04); s.ell((-.08, .08, 0), (.44, .36, .3), (0x7a3420, 0xc8703c), R=rot(0, 0, -.5), relief=(1, .014, 12)); s.group('b', .02); s.cone((.18, -.18, 0), (.5, -.48, 0), .08, .06, BO); [s.ell(p, .1, BO) for p in ((.56, -.44, 0), (.46, -.56, 0))]
@obj
def apple(s): s.group('a', .04); s.ell((.14, -.1, 0), (.36, .42, .38), (0x9a1420, 0xe83c34)); s.group('s', 0); solo(s); s.cone((0, .26, 0), (.06, .52, 0), .03, .03, WD); s.plate([(0, 0), (.1, .1), (.12, .24), (0, .3), (-.06, .14)], .015, T((.04, .4, 0), rot(0, 0, -1.1)), 0x6ac040, edge=.05)
@obj
def bones(s): solo(s); [s.group('b%d' % i, .02) or s.cone(a := v3(-q * .42, -.42, i * .1), b := v3(q * .42, .42, i * .1), .075, .075, BO) or [s.ell(p + d, .11, BO) for p, w in ((a, -1), (b, 1)) for d in (v3(q * w * .09, 0, 0), v3(0, w * .09, 0))] for i, q in enumerate((1, -1))]
@obj
def gear(s): solo(s); s.group('g', 0); s.cyl((0, 0, -.1), (0, 0, .1), .42, .42, BR, rnd=.03, metal=1, relief=DENT); [s.box((math.sin(a) * .47, math.cos(a) * .47, 0), (.1, .12, .1), BR, R=rot(0, 0, -a), r=.02, metal=1) for a in np.arange(8) * PI / 4]; s.cut(s.cyl, (0, 0, -.2), (0, 0, .2), .16, c=0x2a1810, carvepaint=True); s.group('r', 0); s.torus((0, 0, .1), .28, .03, G, R=rot(PI / 2), metal=1)
@obj
def hourglass(s): s.group('f', 0); [s.cyl((0, y, 0), (0, y + .1, 0), .36, .36, G, rnd=.03, metal=1) for y in (-.62, .52)]; s.cone((.3, -.55, .05), (.3, .55, .05), .035, .035, G, metal=1); s.group('g', .02); s.lathe(curve([(.001, -.5), (.24, -.44), (.22, -.24), (.04, 0), (.22, .24), (.24, .44), (.001, .5)]), c=0xa8d8e8, glow=.3); s.group('s', 0); s.cone((0, -.5, .06), (0, -.2, .1), .22, .05, 0xffc850, glow=.4)
@obj
def telescope(s): solo(s); s.group('t', 0); d = v3(.8, .5, .3); d /= np.linalg.norm(d); [s.cyl(d * a, d * b, r, r, c, rnd=.02, metal=1) for a, b, r, c in ((-.7, -.25, .12, BR), (-.3, .2, .16, LE), (.15, .6, .2, BR))]; [s.torus(d * a, r, .035, G, R=frame(d), metal=1) for a, r in ((-.7, .12), (-.27, .16), (.17, .2), (.6, .2))]; s.group('g', 0); s.cyl(d * .59, d * .62, .19, .17, 0x9fe4ff, glow=.6)
@obj
def compass(s): s.group('c', 0); s.cyl((0, 0, -.1), (0, 0, .06), .56, .56, G, rnd=.04, metal=1); s.group('f', 0); s.cyl((0, 0, .0), (0, 0, .08), .46, .46, 0xf0e4c0); solo(s); s.group('n', 0); s.base = T(R=rot(0, 0, -.5)); s.plate([(-.08, 0), (.08, 0), (0, .4)], .03, T((0, 0, .1)), RED, edge=.05); s.plate([(-.08, 0), (.08, 0), (0, -.4)], .03, T((0, 0, .1)), 0x3a4a68, edge=.05); s.ell((0, 0, .13), .05, G, metal=1)
@obj
def web(s): O['chain'](s)
@obj
def bug(s): c = 0x6aa030; s.group('b', .02); s.ell((.12, -.1, 0), (.3, .4, .26), (tone(c, .6), c), metal=.3); s.ell((0, .32, .06), (.22, .18, .17), 0x2a3420, metal=.3); s.group('l', 0); [s.tube([(.2, y, 0), (.5, y + .14, .1), (.64, y - .1, 0)], [.045, .035, .012], 0x2a3420) for y in (.16, -.1, -.34)]; s.tube([(.08, .42, .1), (.18, .62, .16), (.34, .68, .14)], [.03, .022, .01], 0x2a3420); s.group('e', 0); s.ell((.13, .38, .16), .06, 0xff5030, glow=.8)
@obj
def robot(s): O['helm'](s)
@obj
def runner(s): O['wingboot'](s)
@obj
def rings(s): solo(s); s.group('r', 0); s.torus((0, -.12, 0), .4, .075, G, R=rot(1.2, .3), metal=1); s.group('g', 0); s.lathe([(.001, -.2), (.2, .02), (.14, .12), (.001, .12)], T((-.04, .34, .1), rot(.3)), (0xc02040, 0xff7088), sides=6, facet=.06, glow=.4)
@obj
def note(s): solo(s); s.group('n', .01); [s.ell((x, y, 0), (.17, .13, .1), G, R=rot(0, 0, .4), metal=.7) for x, y in ((-.34, -.42), (.24, -.3))]; [s.cone((x + .14, y, 0), (x + .14, y + .9, 0), .035, .035, G, metal=.7) for x, y in ((-.34, -.4), (.24, -.28))]; s.box((.09, .53, 0), (.32, .08, .05), G, R=rot(0, 0, .2), r=.02, metal=.7)
@obj
def banner(s): solo(s); s.group('p', 0); s.cone((-.36, -.7, 0), (-.36, .68, 0), .04, .035, WD, relief=WOOD); s.ell((-.36, .7, 0), .07, G, metal=1); s.group('f', 0); s.plate([(-.34, .58), (.5, .5), (.36, .26), (.52, .0), (-.34, -.04)], .02, c=(0x8c1c28, 0xe04440), bend=.1, relief=CLOTH); s.group('e', 0); s.ell((.02, .28, .03), (.13, .13, .03), G, metal=1)
@obj
def speaker(s): O['horn'](s)
@obj
def scythe(s): solo(s); held(s, lambda h: h.pole(-.75, .55, .035, 0x4a3430), az=-.4); s.group('b', 0); s.plate([(-.18, .5), (.2, .6), (.52, .46), (.74, .12), (.5, .3), (.2, .38), (-.16, .36)], .03, T((-.02, .02, 0)), (IR, 0xe8f0ff), edge=.08, metal=1)
@obj
def pumpkin(s): O['skullfire'](s)

# ---------------------------------------------------------------- light, camera
def look_at(s, ax, ay, az, k):
    """Turns the finished clay in front of the camera."""
    P, A = s.arrays(); V = T(R=rot(ax, ay, az), s=1.0); Vi = np.linalg.inv(V)
    for q in P:
        m = np.vstack([q['m'].reshape(3, 4), [0, 0, 0, 1]]) @ Vi; q['m'] = m[:3].ravel(); lo, hi = q['lo'].copy(), q['hi'].copy(); c = np.array([[lo[0] if i & 1 else hi[0], lo[1] if i & 2 else hi[1], lo[2] if i & 4 else hi[2]] for i in range(8)]) @ V[:3, :3].T; q['lo'], q['hi'] = c.min(0), c.max(0)
    return P, A
def shoot(name, view=(.22, -.3, 0), fit=.92):
    s = Ic(); O[name](s); P, A = look_at(s, *view, 1); u = P['op'] == 0; lo, hi = P['lo'][u].min(0), P['hi'][u].max(0)
    # A quick look first to find the real outline, then the picture itself.
    for pas in range(2):
        n = 72 if pas == 0 else S; c = (lo + hi) / 2; span = max(hi[0] - lo[0], hi[1] - lo[1]) * (1.04 if pas == 0 else 1 / fit); h = span / n; nz = int(np.ceil((hi[2] - lo[2]) / h)) + 6; o = np.array([c[0] - span / 2, c[1] - span / 2, lo[2] - 3 * h], F); g = np.empty((nz, n, n), F); L.grid(ptr(P), len(P), ptr(A), ptr(o), ctypes.c_float(h), n, n, nz, ptr(g)); inside = g < 0; hit = inside.any(0); top = nz - 1 - inside[::-1].argmax(0)
        if pas == 0: ys, xs = np.where(hit); lo = np.array([o[0] + (xs.min() - 1) * h, o[1] + (ys.min() - 1) * h, lo[2]]); hi = np.array([o[0] + (xs.max() + 2) * h, o[1] + (ys.max() + 2) * h, hi[2]])
    ys, xs = np.where(hit); z = top[ys, xs]; z1 = np.minimum(z + 1, nz - 1); a, b = g[z, ys, xs], g[z1, ys, xs]; t = np.clip(a / (a - b + 1e-9), 0, 1); p = np.stack([o[0] + xs * h, o[1] + ys * h, o[2] + (z + t) * h], 1).astype(F); p = np.ascontiguousarray(p); nr = np.zeros_like(p); L.settle(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(nr), ctypes.c_float(h * .8), 1); nr = np.ascontiguousarray(nr / (np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9), F)
    raw = np.empty((len(p), 12), F); L.bake(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(nr), ptr(raw)); H = hi[1] - lo[1]; col = paint(raw, p - F([0, lo[1], 0]), {'height': H * 1.05})
    # The light of a small stage: warm from upper left, a cool rim behind.
    key = np.clip(nr @ F(np.array([-.45, .62, .64])), 0, 1); rim = np.clip(1 - nr[:, 2], 0, 1) ** 2.4; gl = raw[:, 4:5]; hv = F(np.array([-.3, .5, 1.0]) / np.linalg.norm([-.3, .5, 1.0])); sp = np.clip(nr @ hv, 0, 1) ** 26 * (.12 + .75 * raw[:, 3]); lit = col * (.62 + .72 * key)[:, None] + sp[:, None] * F([1, .94, .8]) + (rim * (.5 + .5 * smooth(-.4, .6, nr[:, 0])))[:, None] * F([.42, .5, .72]) * .7; col = np.clip(lit * (1 - gl) + col * 1.12 * gl, 0, 1)
    im = np.zeros((S, S, 3), F); al = np.zeros((S, S), F); im[S - 1 - ys, xs] = col; al[S - 1 - ys, xs] = 1; gw = np.zeros((S, S), F); gw[S - 1 - ys, xs] = raw[:, 4]
    return im, al, gw

# ---------------------------------------------------------------- brush magic (premultiplied light)
yy, xx = np.mgrid[0:S, 0:S].astype(F); X, Y = (xx - S / 2) / (S / 2), (S / 2 - yy) / (S / 2); RR = np.hypot(X, Y); TH = np.arctan2(Y, X)
def fbm(sc, seed, oct_=4):
    r = np.random.default_rng(seed); o = np.zeros((S, S), F); a = 1
    for i in range(oct_): n = max(2, int(sc * 2 ** i)); o += a * cv2.resize(r.random((n + 3, n + 3)).astype(F), (S, S), interpolation=cv2.INTER_CUBIC); a *= .5
    return (o / 1.875 - .5) * 2
def warp(im, k, sc, seed): return cv2.remap(im, xx + fbm(sc, seed) * k * S, yy + fbm(sc, seed + 9) * k * S, cv2.INTER_LINEAR)
def ink(c, a): return rgb(c)[None, None] * np.clip(a, 0, 1)[..., None], np.clip(a, 0, 1)
def heat(m, c): # light to dark: white core, own colour, deeper rim
    m = np.clip(m, 0, 1.4)[..., None]; c = rgb(c); return np.clip(c * m + (1 - c) * smooth(.62, 1.25, m) * .95, 0, 1) * np.clip(m * 1.5, 0, 1), np.clip(m[..., 0] * 1.5, 0, 1)
def soft(m, s): return cv2.GaussianBlur(m.astype(F), (0, 0), s)
FX = {}
def fx(f): FX[f.__name__] = f; return f
@fx
def flame(c, seed=1, base=-.75, w=.62, h=1.5):
    n, n2 = fbm(3, seed, 3), fbm(7, seed + 4, 3); y = (Y - base) / h; sway = X + (.16 * n + .07 * n2) * np.clip(y, 0, 1) * 1.6; m = np.zeros((S, S), F)
    for cx, k, wd in ((0, 1.0, .62), (-.5, .72, .4), (.5, .66, .42), (-.24, .9, .36), (.27, .84, .34)):
        t = np.clip(y / k, -.2, 1.2); half = w * wd * np.sqrt(np.clip((t + .12) / .3, 0, 1)) * np.clip(1.02 - t, 0, 1) ** .72 + 1e-3; m = np.maximum(m, np.clip(1 - np.abs(sway - cx * w) / half, 0, 1) * smooth(-.12, .06, t) * (t < 1.02))
    m = np.clip(m * 1.7, 0, 1) * (1.12 - .55 * np.clip(y, 0, 1)); m = np.maximum(m, soft(m, 11) * .5); q = np.clip(m, 0, 1.2)[..., None]; deep, own, core = rgb(c) * F([.8, .3, .25]), rgb(c), np.clip(rgb(c) * .35 + F([.75, .62, .3]), 0, 1)
    col = deep * (1 - smooth(.12, .5, q)) + own * smooth(.12, .5, q); col = col * (1 - smooth(.55, 1.0, q)) + core * smooth(.55, 1.0, q); a = np.clip(q * 2.1, 0, 1); return col * a, a[..., 0]
@fx
def bolts(c, seed=1, n=2):
    r = np.random.default_rng(seed); im = np.zeros((S, S), F)
    for b in range(n):
        x, y = S * (.72 - .4 * b / max(1, n - 1) + .1 * r.random()), -6.; pts = [(x, y)]
        while y < S * .98: y += S * (.1 + .08 * r.random()); x += S * (r.random() - .56) * .3; pts.append((x, y))
        pts = np.array(pts, np.float32); [cv2.line(im, tuple(int(q * 8) for q in pts[i]), tuple(int(q * 8) for q in pts[i + 1]), 1, max(2, int(9 - 7 * i / len(pts))), cv2.LINE_AA, 3) for i in range(len(pts) - 1)]
        k = len(pts) // 2; q = pts[k]; e = q + np.array([(r.random() - .2) * .34, .24]) * S; cv2.line(im, tuple(int(v * 8) for v in q), tuple(int(v * 8) for v in e), .8, 3, cv2.LINE_AA, 3)
    return heat(np.maximum(im * 1.25, soft(im, 9) * 1.9), c)
@fx
def swirl(c, seed=1, turns=2.2, inner=.05): m = .5 + .5 * np.sin(TH * 2 + RR * turns * 5.2 + seed); m = np.clip(m ** 3 * 1.5, 0, 1) * smooth(.98, .5, RR) * (.5 + smooth(.5, .0, RR)); return heat(warp(m, .025, 6, seed), c)
@fx
def rays(c, seed=1, n=14): m = (.5 + .5 * np.cos(TH * n / 1. + 2 * fbm(3, seed, 2))) ** 4 * smooth(1.02, .1, RR); return heat(m * .95 + np.exp(-(RR / .5) ** 2) * .85, c)
@fx
def glow(c, seed=1, r=.62): return heat(np.exp(-(RR / r) ** 2.4) * (1.0 + .3 * fbm(5, seed)), c)
@fx
def slash(c, seed=1, n=1, k=1.0):
    m = np.zeros((S, S), F)
    for i in range(n): d = np.hypot(X + .55 - i * .24, Y + .7 - i * .1) - 1.12; a = np.arctan2(Y + .7, X + .55); m = np.maximum(m, np.exp(-np.where(d > 0, d / .02, -d / .12)) * smooth(.05, .5, a) * smooth(1.6, 1.1, a))
    return heat(m * 1.25 * k, c)
@fx
def gashes(c, seed=1, n=3):
    m = np.zeros((S, S), F)
    for i in range(n): u = (X + Y * .45) - (-.42 + i * .42 / (n - 1) * 2 * 1.0); v = Y - .1 * (i - 1); m = np.maximum(m, np.clip(1 - np.abs(u + .1 * v * v) / (.075 * np.sqrt(np.clip(1 - (v / .8) ** 2, 0, 1)) + 1e-3), 0, 1))
    return heat(np.maximum(m * 1.5, soft(m, 7) * .9), c)
@fx
def sparks(c, seed=1, n=26, lo=.25, hi=.95):
    r = np.random.default_rng(seed); m = np.zeros((S, S), F)
    for _ in range(n): a, q, z = r.random() * 6.28, lo + (hi - lo) * r.random(), 1.2 + 2.6 * r.random() ** 2; cv2.circle(m, (int((.5 + .5 * q * math.cos(a)) * S * 8), int((.5 - .5 * q * math.sin(a)) * S * 8)), int(z * 8), float(.7 + .5 * r.random()), -1, cv2.LINE_AA, 3)
    return heat(np.maximum(m, soft(m, 4) * 2.2), c)
@fx
def twinkle(c, seed=1, n=5):
    r = np.random.default_rng(seed); m = np.zeros((S, S), F)
    for _ in range(n): cx, cy, z = (r.random() - .5) * 1.4, (r.random() - .5) * 1.4, .1 + .16 * r.random(); a, b = np.abs(X - cx) / z, np.abs(Y - cy) / z; m = np.maximum(m, np.clip(1.3 - (np.sqrt(a) + np.sqrt(b)), 0, 1) * 1.6)
    return heat(np.maximum(m, soft(m, 5) * 1.2), c)
@fx
def ring(c, seed=1, r=.72, w=.05): m = np.exp(-((RR - r) / w) ** 2) * (.8 + .3 * fbm(6, seed)); return heat(np.maximum(m * 1.1, np.exp(-((RR - r) / (w * 3.4)) ** 2) * .5), c)
@fx
def waves(c, seed=1, n=3): m = np.zeros((S, S), F); [m.__iadd__(np.exp(-((RR * 1.0 - (.42 + .24 * i)) / .035) ** 2) * (np.abs(np.arctan2(Y, X)) < .85) * (1 - .22 * i)) for i in range(n)]; return heat(np.maximum(m, soft(m, 5)), c)
@fx
def streaks(c, seed=1, n=9):
    r = np.random.default_rng(seed); m = np.zeros((S, S), F)
    for _ in range(n): y0, l, x0 = r.random() * 1.7 - .85, .5 + .8 * r.random(), r.random() * .8 - .9; v = Y - y0 - .0 * X; m = np.maximum(m, np.exp(-(v / .018) ** 2) * smooth(x0, x0 + .25, X) * smooth(x0 + l, x0 + l - .5, X) * (.5 + .5 * r.random()))
    return heat(np.maximum(m, soft(m, 3) * .8), c)
@fx
def twister(c, seed=1):
    t = (Y + .8) / 1.6; w = .1 + .62 * np.clip(t, 0, 1) ** 1.2; cx = .12 * np.sin(t * 5); u = (X - cx) / w; b = .5 + .5 * np.sin((t * 9 + u * .9 + .6 * u * u) * 3.4); m = np.clip(1 - u * u, 0, 1) ** .5 * (.35 + .8 * b) * smooth(-.02, .05, t) * smooth(1.04, .96, t); return heat(warp(m, .012, 7, seed), c)
@fx
def wave(c, seed=1):
    d = np.hypot(X - .06, Y - .02); a = np.arctan2(Y - .02, X - .06); m = np.zeros((S, S), F)
    for i in range(4): m = np.maximum(m, np.exp(-((d - (.66 - i * .15) + .07 * a) / .055) ** 2) * smooth(-1.4, -.6, a) * (1.05 - .14 * i))
    m = np.maximum(m, smooth(.02, .3, -(Y + .28) + .1 * np.sin(X * 7)) * smooth(1.05, .7, np.abs(X)) * (.55 + .3 * np.sin(Y * 26 + 5 * fbm(3, seed)))); return heat(m, c)
@fx
def cloud(c, seed=1, y=.3):
    m = np.zeros((S, S), F)
    for cx, cy, r in ((-.36, 0, .28), (.0, .14, .36), (.36, .0, .3), (.1, -.08, .3), (-.16, -.06, .3)): m = np.maximum(m, smooth(r, r * .72, np.hypot(X - cx, Y - y - cy)) * (.62 + .5 * (Y - y - cy + r) / (2 * r)))
    a = np.clip(m * 1.6, 0, 1); return rgb(c)[None, None] * (m * a)[..., None], a
@fx
def rain(c, seed=1, n=12):
    r = np.random.default_rng(seed); m = np.zeros((S, S), F)
    for _ in range(n): x, y = r.random() * 1.3 - .6, r.random() * .8 - .75; u = (X - x) + (Y - y) * .22; m = np.maximum(m, np.exp(-(u / .016) ** 2) * smooth(y - .16, y - .1, Y) * smooth(y + .16, y - .05, Y))
    return heat(np.maximum(m * 1.2, soft(m, 3)), c)
@fx
def comet(c, seed=1): u, v = (X + .16 + Y + .2) / 1.414, (Y + .2 - X - .16) / 1.414; tail = np.exp(-(v / (.1 + .2 * np.clip(u, 0, 2))) ** 2) * smooth(-.15, .05, u) * smooth(1.35, .1, u) * (.8 + .5 * fbm(6, seed)); return heat(np.maximum(tail, np.exp(-(np.hypot(X + .16, Y + .2) / .26) ** 3) * 1.4), c)
@fx
def burst(c, seed=1, n=9): r_ = .56 + .3 * np.abs(((TH * n / 6.283 + .13 * seed) % 1) * 2 - 1) ** 1.2 + .06 * fbm(5, seed); m = smooth(r_, r_ * .35, RR); return heat(m * 1.35, c)
@fx
def smoke(c, seed=1): m = smooth(.95, .2, RR) * np.clip(.5 + .9 * fbm(3, seed, 5), 0, 1); return ink(c, m * .85)
@fx
def bubble(c, seed=1): m = np.exp(-((RR - .74) / .07) ** 2) + .22 * smooth(.76, .7, RR) + 1.1 * np.exp(-(((X + .36) / .16) ** 2 + ((Y - .42) / .09) ** 2)); return heat(m * .8, c)
@fx
def drips(c, seed=1, n=6):
    r = np.random.default_rng(seed); m = np.zeros((S, S), F)
    for _ in range(n): x, y, z = r.random() * 1.5 - .75, r.random() * 1.4 - .7, .035 + .05 * r.random(); m = np.maximum(m, smooth(z, z * .5, np.hypot(X - x, (Y - y) * .75)))
    return ink(c, m)
@fx
def webx(c, seed=1): m = np.zeros((S, S), F); [np.maximum(m, np.exp(-(np.sin((TH - i * PI / 8)) * RR / .012) ** 2), out=m) for i in range(8)]; sp = RR * (1 + .08 * np.cos(TH * 16)); [np.maximum(m, np.exp(-((sp - r) / .013) ** 2), out=m) for r in (.2, .4, .6, .8)]; return heat(m * smooth(1, .85, RR) * .95, c)
@fx
def sigil(c, seed=1): m = np.exp(-((RR - .8) / .022) ** 2) + np.exp(-((RR - .62) / .014) ** 2); [np.maximum(m, np.exp(-((np.cos(PI / 3 * np.round((TH - o) / (PI / 1.5)) * 2 - (TH - o)) * RR - .31) / .014) ** 2) * (RR < .64), out=m) for o in (PI / 2, -PI / 2)]; return heat(np.maximum(m, soft(m, 4) * 1.2), c)

# ---------------------------------------------------------------- what a hero wears
@obj
def breastplate(s): s.group('b', .03); s.loft([(-.5, .3, .2), (-.18, .33, .22), (.16, .46, .28), (.4, .4, .22)], c=(IR, SI), metal=1, relief=DENT); s.cut(s.ell, (0, .5, .06), (.2, .2, .3), 0x1a1012, k=.03, carvepaint=True); s.group('p', .02); s.ell((.5, .32, 0), (.24, .2, .26), (tone(G, .75), G), metal=1); s.torus((.5, .2, 0), .2, .035, SI, metal=1); s.group('t', 0); s.torus((0, -.48, 0), .3, .045, G, metal=1, flat=.7); s.cone((0, -.4, .23), (0, .22, .3), .03, .05, G, metal=1); s.ell((0, .1, .3), (.1, .13, .05), 0x3880f0, glow=.5)
@obj
def gauntlet(s): solo(s); s.group('f', .02); s.box((0, .16, 0), (.26, .22, .17), (IR, SI), r=.09, metal=1); [s.box((-.2 + i * .135, .42 - .02 * abs(i - 1.3), .06), (.062, .15, .13), (IR, SI), r=.05, metal=1, k=.006) for i in range(4)]; s.cone((-.26, .08, .1), (-.02, .24, .24), .08, .06, SI, metal=1, k=.01); s.group('c', .01); s.lathe([(.22, -.05), (.3, -.3), (.42, -.62)], c=(IR, SI), shell=.04, metal=1, relief=DENT); s.group('g', 0); [s.torus((0, y, 0), r, .035, G, metal=1) for y, r in ((-.08, .235), (-.6, .42))]; s.ell((0, .2, .18), (.09, .09, .05), 0xe03038, glow=.5)
@obj
def bracer(s): solo(s); s.base = T(R=rot(.1, .2, -.5)); s.group('b', .01); s.lathe([(.26, -.5), (.3, 0), (.38, .5)], c=(tone(LE, .8), tone(LE, 1.5)), shell=.05, relief=LEATHER_R); s.group('p', .01); s.box((0, 0, .3), (.16, .36, .06), (IR, SI), r=.05, metal=1); s.group('g', 0); [s.torus((0, y, 0), r, .04, G, metal=1) for y, r in ((-.48, .27), (.48, .385))]; s.ell((0, .04, .38), (.09, .13, .05), 0x40c070, glow=.5)
@obj
def belt(s): solo(s); s.group('b', .0); s.torus((0, 0, -.1), .52, .13, (tone(LE, .8), tone(LE, 1.4)), R=rot(.35), relief=LEATHER_R, flat=.45); s.group('k', .01); s.torus((0, -.18, .42), .2, .055, G, R=rot(PI / 2 - .1), metal=1); s.box((0, -.18, .4), (.12, .12, .04), IR, r=.03, metal=1); s.group('h', .02); s.box((-.38, -.32, .26), (.13, .15, .09), tone(LE, 1.2), r=.05, relief=LEATHER_R); s.box((-.38, -.22, .3), (.14, .06, .08), tone(LE, .9), r=.03); s.ell((-.38, -.26, .39), .035, G, metal=1)
@obj
def trousers(s): s.group('l', .05); s.loft([(.2, .4, .22), (.56, .36, .2)], c=(0x3a4668, 0x6a7ca8), relief=CLOTH); s.tube([(.17, .24, 0), (.24, -.2, .03), (.25, -.62, 0)], [.2, .17, .13], (0x3a4668, 0x6a7ca8), relief=CLOTH); s.group('k', .01); s.ell((.24, -.16, .16), (.13, .15, .08), SI, metal=1); s.group('t', 0); s.torus((0, .54, 0), .36, .06, LE, flat=.7, relief=LEATHER_R); s.ell((0, .54, .24), (.09, .08, .05), G, metal=1); s.torus((.25, -.6, 0), .14, .04, G, metal=1)
@obj
def charm(s): solo(s); s.group('c', 0); s.torus((0, .02, 0), .44, .08, (tone(G, .8), G), R=rot(PI / 2), metal=1); s.group('g', 0); s.ell((0, .02, 0), (.33, .33, .16), (0x5a20a0, 0xd090ff), glow=.5); s.group('s', .01); [s.cone((math.sin(a) * .44, .02 + math.cos(a) * .44, 0), (math.sin(a) * .68, .02 + math.cos(a) * .68, 0), .08, .01, G, metal=1) for a in np.arange(6) * PI / 3]
@obj
def door(s): solo(s); s.group('d', .0); s.box((0, -.04, 0), (.36, .56, .06), (0x6a3a20, 0xa86838), r=.02, relief=WOOD); s.group('i', 0); [s.box((0, y, .07), (.37, .05, .02), IR, r=.01, metal=1) for y in (-.36, .3)]; s.torus((.22, -.06, .1), .08, .022, G, R=rot(PI / 2), metal=1); s.group('f', .01); [s.box((q * .43, -.04, 0), (.08, .62, .12), 0x9a9488, r=.03, relief=DENT) for q in (1, -1)]; s.box((0, .62, 0), (.52, .1, .13), 0x9a9488, r=.03, relief=DENT)
@obj
def check(s): solo(s); s.group('c', .02); s.cone((-.5, .02, 0), (-.16, -.4, 0), .1, .13, (0x3a9a2c, 0xa8f070), glow=.3); s.cone((-.16, -.4, 0), (.56, .52, 0), .13, .07, (0x3a9a2c, 0xa8f070), glow=.3)
@obj
def crossx(s): solo(s); s.group('c', .02); [s.cone((-.46, q * .46, 0), (.46, -q * .46, 0), .12, .12, (0x9a1c14, 0xf05038), glow=.2) for q in (1, -1)]
@obj
def arrowleft(s): solo(s); s.group('c', .01); s.plate([(-.62, 0), (-.06, .5), (-.06, .2), (.6, .2), (.6, -.2), (-.06, -.2), (-.06, -.5)], .1, c=(tone(G, .8), 0xffd870), edge=.1, metal=.8, mir=False)
@obj
def jester(s): s.group('f', .03); s.ell((0, -.12, 0), (.32, .38, .3), 0xe8b088); s.ell((0, -.16, .3), (.07, .07, .09), 0xe07858); s.ell((.13, -.02, .25), (.05, .06, .04), 0xffffff); s.ell((.13, -.03, .285), (.024, .035, .02), 0x201018); solo(s); s.tube([(-.16, -.28, .22), (0, -.35, .27), (.16, -.28, .22)], [.018, .03, .018], 0x7a1c20); s.group('h', .03); [s.tube([(q * .06, .12, 0), (q * .34, .46, 0), (q * .66, .3, .04), (q * .72, .02, .06)], [.26, .2, .13, .05], c, relief=CLOTH, n=5) for q, c in ((1, 0xc02c30), (-1, 0x2c58b0))]; s.group('b', 0); [s.ell((q * .73, -.06, .07), .09, G, metal=1) for q in (1, -1)]; s.torus((0, .1, 0), .33, .05, G, metal=1)

# ---------------------------------------------------------------- the list: sign → (behind, thing, in front)
def i_(o=None, *back, front=(), view=None, fit=.86): return dict(o=o, back=back, front=front, view=view, fit=fit)
FR = lambda *a: a
SLV = 0xe8f0ff
I = {
 # the fight
 '⚔️': i_('swords', ('glow', SLV, 2, .5)), '⚔': '⚔️', '🐂': i_('bull', ('streaks', 0xffb060)), '🩸': i_('blood', ('gashes', 0xd01820)), '⚡': i_(None, ('bolts', 0x8fd0ff, 4, 3), ('glow', 0x4a80ff, 2, .5)), '🏆': i_('trophy', ('rays', HOL)), '📣': i_('horn', ('waves', 0xffc060)), '🪓': i_('axe', ('slash', 0xff5038)), '🌪️': i_('bigsword', ('twister', 0xc8d8f0)), '🛡️': i_('shield', ('glow', 0x6ab0ff)),
 '🦵': i_('boot', ('gashes', 0xd02020)), '🔪': i_('knife', ('slash', SLV)), '😤': i_('troll', ('flame', FIRE, 3, -.9, .8)), '😱': i_('ghost', ('waves', SHA)), '💀': i_('skull', ('glow', 0xd04040)), '🌀': i_(None, ('swirl', SLV, 1), ('glow', 0x90a8d8, 1, .4), front=FR(('slash', SLV, 1, 1, .7))), '🧛': i_('fangs', ('glow', 0xd01830), front=FR(('drips', 0xc01020, 3, 4))), '👹': i_('skullhorn', ('flame', FIRE, 5, -.9, .85)), '🔰': i_('roundshield', ('burst', HOL, 2)), '🏰': i_('castle', ('rays', 0xffd890)),
 '✝️': i_('bigsword', ('rays', HOL), front=FR(('twinkle', HOL, 3))), '⚖️': i_('scales', ('rays', HOL)), '🌟': i_('star', ('rays', HOL)), '🔆': i_('sun', ('sigil', HOL)), '🔨': i_('hammer', ('burst', HOL, 4)), '✨': i_(None, ('glow', HOL, 3, .4), ('twinkle', 0xfff0b0, 7, 9)), '📿': i_('beads', ('rays', HOL, 2)), '🫧': i_('shield', front=FR(('bubble', HOL)), fit=.6), '🔏': i_('scroll', ('rays', HOL)), '🌩️': i_('hammer', ('bolts', 0xffe890, 6, 2)), '😇': i_('angel', ('rays', HOL)), '🙌': i_('palm', ('rays', HOL), ('glow', HOL, 1, .7)), '💥': i_(None, ('burst', 0xff8a30, 2, 11), ('sparks', 0xffe0a0, 3)), '🗼': i_('candle', ('rays', HOL), front=FR(('flame', 0xffb040, 2, .1, .24, .75))), '🥏': i_('roundshield', ('streaks', HOL)), '⚜️': i_('cross', ('rays', HOL)), '🔥': i_(None, ('flame', FIRE, 1, -.88, .8, 1.7), ('sparks', 0xffc060, 2, 12)),
 '🧊': i_('iceblock', ('glow', ICE)), '🦠': i_('greenball', ('smoke', 0x3f7a28), front=FR(('drips', 0x9cf060, 5, 9))), '⚰️': i_('coffin', ('glow', 0x60ffa0)), '♨️': i_('blood', ('flame', 0xe02030, 4, -.9, .85)), '☠️': i_('skull', ('smoke', 0x58a030, 4)), '💢': i_('runesword', ('burst', 0x80c8ff, 3)), '🟢': i_('hood', front=FR(('bubble', 0x70ff90)), fit=.7), '🧟': i_('skullcold', ('glow', 0x60ffa0)), '🥶': i_('skullcold', ('glow', ICE), front=FR(('sparks', 0xffffff, 6, 20))), '⛓️': i_('chain', ('glow', ICE)), '❤️‍🔥': i_('heart', ('flame', FIRE, 3, -.9, .9)), '🗡️': i_('daggers', ('glow', SLV)), '🌨️': i_('snow', ('cloud', 0x9ab0d0, 1, .2), ('streaks', ICE)), '🏛️': i_('pillar', ('glow', ICE)), '🪦': i_('tomb', ('smoke', 0x4a6a58)), '🦇': i_('bat', ('glow', SHA)),
 '🪨': i_('rock', ('burst', 0xc89858, 5)), '🌊': i_(None, ('wave', 0x4ab4f8), ('sparks', 0xd8f4ff, 4, 14)), '🗿': i_('totem', ('flame', FIRE, 2, -.8, .85)), '🔵': i_('blueball', ('bolts', 0x80c0ff, 9, 3)), '❄️': i_('snow', ('glow', ICE)), '🔗': i_('chain', ('bolts', 0x80d0ff, 5, 2)), '💧': i_('water', ('glow', 0x4ab0ff)), '🌍': i_('rock', ('sigil', NAT)), '🌋': i_('volcano', ('flame', FIRE, 6, -.1, .5, 1.0), ('smoke', 0x4a2820)), '🥁': i_('drum', ('waves', 0xff7040)), '👺': i_('imp', ('flame', FIRE, 7, -.9, .85)), '🫨': i_('rock', ('waves', 0xc89858), ('burst', 0x8a6a40, 3)), '🐺': i_('wolf', ('glow', 0x90b0e0)), '🌧️': i_(None, ('rain', 0x80d0ff, 3, 16), front=FR(('cloud', 0xa8bcd8, 1, .26))),
 '🏹': i_('bow_', ('glow', ARC)), '🎯': i_('target', ('glow', 0xffd080)), '🐍': i_('snake', ('glow', NAT)), '💫': i_(None, ('swirl', HOL, 2, 1.6), ('twinkle', 0xfff0c0, 5, 7)), '🤸': i_('wingboot', ('streaks', SLV)), '🎆': i_('arrows', ('sparks', 0xffb060, 5, 34)), '🗯️': i_('fangs', ('burst', 0xe04030, 3)), '🪤': i_('trap', ('glow', ICE)), '🙅': i_('palm', ('ring', 0xffd080)), '😡': i_('wolf', ('flame', 0xe02828, 3, -.9, .85)), '🦁': i_('lion', ('glow', 0x80ffd0)), '🔭': i_('telescope', ('glow', 0xffd080)), '🦅': i_('eagle', ('rays', 0xb8d8ff)), '💣': i_('bomb', ('burst', FIRE, 2)), '🐉': i_('dragon', ('smoke', 0x3f7a38)),
 '✂️': i_('daggers', ('gashes', SLV, 1, 2)), '👁️': i_('eye', ('gashes', 0xc02028)), '🏃': i_('wingboot', ('streaks', 0xffe080)), '💨': i_(None, ('streaks', SLV, 5, 16), ('swirl', 0xa8c0e0, 3, 1.2)), '👣': i_('boot', ('smoke', 0x40206a)), '🌸': i_('flower', ('glow', 0xff90c0)), '👊': i_('fist', ('burst', 0xffb040, 2)), '🧪': i_('poison', ('smoke', 0x3f7a28)), '🫥': i_('hood', ('smoke', 0x30204a)), '🧥': i_('hood', ('glow', SHA)), '🎭': i_('mask', ('glow', 0xe04060)), '💉': i_('knife', front=FR(('drips', 0xd01828, 2, 8))), '💃': i_('daggers', ('swirl', SHA)),
 '🍃': i_('leaf', ('swirl', NAT)), '🌙': i_('moon', ('sparks', 0xc8d0ff)), '🌱': i_('sprout', ('glow', NAT)), '🐈': i_('cat', ('glow', SHA)), '🐾': i_('paw', ('gashes', 0xd02828)), '🐻': i_('bear', ('glow', 0xffa050)), '💚': i_('heartgreen', ('rays', NAT)), '🌿': i_('vine', ('glow', NAT)), '⭐': i_('star', ('glow', ARC), ('sparks', 0xd8b0ff)), '🌳': i_('tree', ('glow', NAT)), '🌠': i_('star', ('comet', ARC), view=(.2, -.3, .3), fit=.5), '🌲': i_('pine', ('glow', NAT)), '🦷': i_('fangs', ('glow', 0xff9060)), '😾': i_('cat', ('gashes', 0xe03030)), '☮️': i_('owl', ('rays', NAT)),
 '☀️': i_('sun', ('rays', HOL)), '🌑': i_('darkmoon', ('smoke', 0x3a1a60)), '🧠': i_('brain', ('glow', SHA), ('bolts', SHA, 3, 2)), '👻': i_('ghost', ('smoke', 0x3a2070)), '🌫️': i_('hood', ('smoke', 0x6a50a0, 3)), '💪': i_('fist', ('rays', 0xffc060)), '👼': i_('angel', ('glow', HOL)), '🎶': i_('note', ('rays', HOL)), '🕳️': i_('darkmoon', ('swirl', SHA, 1, 2.6)), '💛': i_('heartgold', ('rays', HOL)),
 '🔮': i_('orb', ('sparks', ARC)), '🟣': i_('shadowball', ('swirl', SHA)), '🐑': i_('sheep', ('twinkle', ARC)), '🧱': i_('iceblock', ('ring', ICE)), '🪞': i_('mirror', ('twinkle', ICE)), '☄️': i_('fireball', ('comet', FIRE), view=(.2, -.3, .2), fit=.42), '🌌': i_(None, ('swirl', ARC, 2), ('sparks', 0xf0d8ff, 7, 40)), '🌞': i_('fireball', ('flame', FIRE, 3, -.9, .95, 1.8)), '😈': i_('imp', ('glow', 0xc04020)), '👤': i_('hood', ('glow', 0x80ffb0)), '🎇': i_('fireball', ('burst', FIRE, 3, 13), ('sparks', 0xffd080)),
 # talents
 '🔊': i_('horn', ('waves', 0xffe080)), '🧘': i_('beads', ('ring', 0x90e0ff)), '🎁': i_('gift', ('twinkle', HOL)), '👑': i_('crown', ('rays', HOL)), '🌬️': i_(None, ('streaks', ICE, 6, 18), ('swirl', ICE, 2, 1.4)), '🕊️': i_('angel', ('glow', 0xffffff)), '⚒️': i_('smithhammer', ('sparks', FIRE, 3, 30)), '🔒': i_('lock', ('glow', 0xffd080)), '🎖️': i_('medal', ('rays', HOL)), '🏅': i_('medal', ('glow', HOL)), '🤐': i_('lock', ('smoke', 0x4a3070)), '📖': i_('book', ('glow', ARC)), '⏩': i_('wingboot', ('streaks', NAT)), '😠': i_('bull', ('flame', 0xe02828, 4, -.9, .85)), '🧭': i_('compass', ('glow', 0xffd080)), '💡': i_('lantern', ('rays', HOL)), '🙏': i_('palm', ('rays', HOL, 3)), '🤲': i_('palm', ('glow', NAT)), '🐢': i_('roundshield', ('ring', NAT)), '🩹': i_('potion', ('glow', 0xff8080)), '🏔️': i_('rock', ('glow', ICE)), '🧙': i_('wizard', ('sparks', ARC)), '❤️': i_('heart', ('glow', 0xff5050)), '🎒': i_('bag', ('glow', 0xffd080)), '💎': i_('gem', ('twinkle', ICE)), '🚪': i_('castle', ('glow', 0xffc060)), '🐌': i_('boot', ('webx', ICE)),
 '📢': i_('horn', ('waves', 0xff7040)), '♾️': i_('rings', ('swirl', ARC)), '🏚️': i_('tomb', ('glow', 0x60ffa0)), '🪱': i_('bug', ('smoke', 0x4a6a28)), '🦉': i_('owl', ('glow', ARC)), '🌾': i_('feather', ('glow', NAT)), '🍀': i_('sprout', ('twinkle', NAT)), '🔦': i_('torch', ('glow', 0xffc060), front=FR(('flame', FIRE, 3, .0, .3, .95))), '🔁': i_('hourglass', ('swirl', ARC)), '⛈️': i_(None, ('bolts', 0x90d0ff, 7, 2), front=FR(('cloud', 0x7a8cb0, 1, .32))), '🤝': i_('fist', ('glow', HOL)), '🍖': i_('meat', ('glow', 0xffb060)), '🖤': i_('heart', ('smoke', 0x3a1a60)), '🖐️': i_('palm', ('glow', 0xffd080)), '🖐': '🖐️', '🤫': i_('hood', ('glow', 0x4060a0)), '🕸️': i_('bug', ('webx', 0xd8e0f0)), '🔋': i_('runestone', ('bolts', 0x80c0ff, 5, 2)), '🌃': i_('moon', ('smoke', 0x283058)), '☢️': i_('greenball', ('ring', NAT)), '🤧': i_('poison', ('burst', NAT, 3)), '🫂': i_('heartgold', ('ring', HOL)), '💗': i_('heart', ('rays', 0xff90b0)), '📚': i_('book', ('rays', 0xffd080)), '🌕': i_('moon', ('rays', 0xd8e0ff)), '🌵': i_('vine', ('burst', NAT, 3)), '🌘': i_('moon', ('glow', SHA)), '✊': i_('fist', ('ring', HOL)), '🐇': i_('hare', ('streaks', SLV)), '☯️': i_('rings', ('rays', HOL)), '🐆': i_('cat', ('streaks', 0xffc060)), '🐅': i_('cat', ('flame', FIRE, 4, -.9, .85)), '🌼': i_('flower', ('rays', HOL)), '🍎': i_('apple', ('glow', NAT)), '🙇': i_('beads', ('glow', HOL)), '⛪': i_('bell', ('rays', HOL)), '😔': i_('mask', ('glow', 0x6080c0)), '🌡️': i_('potion', ('flame', FIRE, 5, -.9, .8)), '🧓': i_('wizard', ('glow', HOL)), '💦': i_('water', ('drips', 0x60b8f8, 4, 10)), '🎲': i_('gem', ('glow', 0xffd080)), '🤮': i_('poison', ('drips', 0x80e040, 3, 9)), '⚗️': i_('poison', ('glow', NAT)), '🙈': i_('hood', ('smoke', 0x50409a, 5)), '🏴‍☠️': i_('skull', ('streaks', SLV)), '🤺': i_('swords', ('streaks', SLV)), '🥷': i_('hood', ('slash', SLV)), '🏁': i_('banner', ('streaks', SLV)), '🪚': i_('axe', ('gashes', 0xd02020)), '👂': i_('horn', ('ring', 0xffd080)), '🎩': i_('wizard', ('smoke', 0x30204a)), '📞': i_('bell', ('waves', 0xffd080)), '🔍': i_('mirror', ('glow', 0xffd080)), '🕺': i_('wingboot', ('swirl', SHA)), '🔤': i_('scroll', ('glow', 0xffd080)), '💓': i_('heart', ('waves', 0xff6070)), '🔣': i_('rune2', ('glow', FIRE)), '🔷': i_('gem', ('ring', ICE)), '⬛': i_('runestone', ('smoke', 0x303848)), '🤖': i_('helm', ('glow', ICE)), '😶': i_('mask', ('smoke', 0x30304a)), '🩵': i_('heart', ('glow', ICE)), '🍽️': i_('meat', ('smoke', 0x4a2a20)), '🤢': i_('poison', ('ring', NAT)), '⚱️': i_('tomb', ('sparks', 0xc0a0ff)), '🦟': i_('bug', ('swirl', 0x90c040)), '☣️': i_('greenball', ('sigil', NAT)), '🍢': i_('arrows', ('drips', 0xd02020, 3, 9)), '🧹': i_('scythe', ('slash', SLV)), '🥵': i_('imp', ('burst', FIRE, 3)), '🚫': i_('shield', ('ring', 0xff5040)), '🍷': i_('trophy', ('drips', 0xc01828, 4, 8)), '🥩': i_('meat', ('drips', 0xc01828, 4, 8)), '🛁': i_('water', ('ring', 0x60b8f8)), '👀': i_('evileye', ('glow', FIRE)), '🏯': i_('castle', ('glow', 0xff8060)), '🍳': i_('brazier', ('flame', FIRE, 3, -.05, .4, .95)), '🐕': i_('wolf', ('glow', 0xffc060)), '🦡': i_('bear', ('gashes', 0xc02020)), '📉': i_('chain', ('smoke', 0x402848)), '🪡': i_('arrows', ('glow', 0xffd080)), '🧐': i_('eye', ('glow', 0xffd080)), '👾': i_('evileye', ('swirl', SHA)), '🧨': i_('bomb', ('sparks', FIRE)), '🔫': i_('bow_', ('burst', FIRE, 3)), '🎢': i_('wingboot', ('burst', HOL, 3)), '⏱️': i_('hourglass', ('glow', 0xffd080)), '😴': i_('moon', ('swirl', 0x8090e0)), '🪷': i_('flower', ('sigil', ARC)), '⏳': i_('hourglass', ('streaks', HOL)), '😖': i_('skull', ('swirl', SHA)), '😩': i_('ghost', ('gashes', SHA)), '🌚': i_('darkmoon', ('sparks', SHA)), '🤪': i_('mask', ('swirl', 0xff80c0)), '🪄': i_('wand', ('twinkle', ARC)), '✴️': i_('star', ('burst', FIRE, 3)), '🧯': i_('manapot', ('glow', ICE)), '🔹': i_('gem', ('glow', ICE)), '💔': i_('heart', ('gashes', 0x401020)), '💠': i_('gem', ('sigil', ICE)),
 # the rest of the game
 '💰': i_('pouch', ('glow', 0xffd060)), '📜': i_('scroll', ('glow', 0xffe0a0)), '👥': i_('helm', ('ring', 0x80b0ff)), '🔇': i_('horn', ('smoke', 0x404048)), '⛏️': i_('pickaxe', ('sparks', 0xffd080)), '🪙': i_('coins', ('glow', 0xffd060)), '🧺': i_('bag', ('glow', NAT)), '🧑‍🏭': i_('anvil', ('sparks', FIRE)), '🧔‍♂️': i_('troll', ('glow', 0xffc060)), '🕯️': i_('candle', ('glow', 0xffb050), front=FR(('flame', 0xffb040, 2, .1, .24, .75))), '🕯': '🕯️', '📦': i_('chest', ('glow', 0xffd080)), '🛢': i_('barrel', ('glow', 0xd89050)), '🏛': '🏛️', '🏺': i_('barrel', ('smoke', 0x584838)), '🪑': i_('barrel'), '🍽': i_('meat'), '⚰': '⚰️', '🦴': i_('bones', ('glow', 0xd8c8a0)), '🟥': i_('banner', ('glow', 0xff8060)), '➶': i_('arrows', ('streaks', 0xffd080)), '☸': i_('gear', ('ring', SLV)), '⬚': i_('spikes', ('glow', 0xff6040)), '💾': i_('book', ('glow', 0x80c0ff)), '⚠': i_('spikes', ('burst', FIRE, 2)), '🏪': i_('chest'),
 # powers, lifts and traps by name
 'auto-kniver': i_('daggers', ('swirl', SLV, 2)), 'auto-lyn': i_('blueball', ('bolts', 0x90d8ff, 8, 4), fit=.4), 'auto-frostpuls': i_('snow', ('ring', ICE)), 'auto-ildregn': i_('fireball', ('comet', FIRE, 4), fit=.42, view=(.2, -.3, .2)), 'auto-aander': i_('ghost', ('swirl', SHA)), 'auto-torner': i_('roundshield', ('burst', NAT, 3, 15)), 'auto-lysbronn': i_('sun', ('ring', HOL), ('rays', HOL)), 'auto-glodspor': i_('boot', ('flame', FIRE, 3, -.95, .9, 1.4)), 'auto-giftsky': i_('skull', ('smoke', 0x58b030, 2), ('ring', NAT)), 'auto-hammer': i_('hammer', ('bolts', HOL, 5, 2), ('burst', HOL, 3)),
 'lift-styrke': i_('fist', ('flame', FIRE, 3, -.9, .85)), 'lift-hurtighet': i_('daggers', ('streaks', 0xffe080)), 'lift-blikk': i_('eagle', ('glow', 0xffd060)), 'lift-hud': i_('shield', ('ring', SLV)), 'lift-hjerte': i_('heart', ('rays', 0xff7070)), 'lift-fot': i_('wingboot', ('streaks', NAT)), 'lift-torst': i_('fangs', ('drips', 0xd01828, 3, 9), ('glow', 0xc01020)), 'lift-flyt': i_('hourglass', ('swirl', 0x80c0ff)),
 'attack': i_('bigsword', ('slash', SLV)), 'dash': i_('wingboot', ('streaks', 0xffffff, 3)), 'potion': i_('potion', ('glow', 0xff6060)), 'mob': i_('troll', ('glow', 0xd04030)), 'boss': i_('skullhorn', ('glow', 0xff5030)), 'lager': i_('chest', ('rays', 0xffd060)), 'bygg': i_('castle', ('glow', 0x80b0ff)), 'raid': i_('swords', ('rays', 0xff8050)), 'helt': i_('helm', ('rays', 0xffd080)), 'by': i_('anvil', ('flame', FIRE, 3, -.6, .6, 1.1)), 'oppdrag': i_('scroll', ('rays', 0xffe0a0)), 'venner': i_('banner', ('rays', 0x80c0ff)), 'stige': i_('trophy', ('rays', HOL)), 'ild': i_('brazier', ('flame', FIRE, 3, -.05, .42, 1.0)), 'terning': i_('gem', ('swirl', 0xffd060)),
 'slot-weapon': i_('bigsword'), 'slot-offhand': i_('shield'), 'slot-head': i_('helm'), 'slot-neck': i_('beads'), 'slot-chest': i_('breastplate'), 'slot-arms': i_('gauntlet'), 'slot-wrist': i_('bracer'), 'slot-waist': i_('belt'), 'slot-legs': i_('trousers'), 'slot-feet': i_('boot'), 'slot-ring': i_('rings'), 'slot-trinket': i_('charm'),
 'arm-warrior': i_('bigsword', ('glow', SLV, 2, .4)), 'arm-paladin': i_('hammer', ('glow', HOL, 2, .5)), 'arm-deathknight': i_('runesword', ('glow', ICE, 2, .5)), 'arm-shaman': i_('axe', ('glow', 0x60b0ff, 2, .5)), 'arm-hunter': i_('bow_'), 'arm-rogue': i_('daggers'), 'arm-druid': i_('staffwood', ('glow', NAT, 2, .5)), 'arm-priest': i_('scepter', ('glow', HOL, 2, .5)), 'arm-mage': i_('wand', ('glow', ARC, 2, .5)), 'arm-warlock': i_('staffdark', ('glow', SHA, 2, .5)),
 'ja': i_('check'), 'nei': i_('crossx'), 'tilbake': i_('arrowleft'), 'stjerne': i_('star'), 'narr': i_('jester', ('glow', 0xffc060)), 'inngang': i_('door', ('glow', 0xffb050)),
}
def compose(q, cache={}):
    base = np.zeros((S, S, 3), F); al = np.zeros((S, S), F)
    def over(c, a):
        nonlocal base, al
        base = base * (1 - a[..., None]) + c; al = al * (1 - a) + a
    def light(c, a):
        nonlocal base, al
        base = 1 - (1 - base) * (1 - np.clip(c, 0, 1)); al = np.maximum(al, a)
    for f in q['back']: c, a = FX[f[0]](*f[1:]); (over if f[0] in ('smoke', 'cloud', 'drips') else light)(c, a)
    if q['o']:
        k = (q['o'], q['view'], q['fit'])
        if k not in cache: cache[k] = shoot(q['o'], q['view'] or (.22, -.3, 0), q['fit'])
        im, a, gw = cache[k]; edge = soft(a, 2.2); sh = np.clip(cv2.warpAffine(soft(a, 5), F([[1, 0, 5], [0, 1, 7]]), (S, S)) * 1.1, 0, 1) * .62; over(np.zeros((S, S, 3), F), sh); over(np.zeros((S, S, 3), F) + F([.05, .03, .06]) * np.clip(edge * 1.8, 0, 1)[..., None], np.clip(edge * 1.8, 0, 1)); a1 = soft(a, .7); over(im * a[..., None] * (a1 / np.maximum(a, 1e-3))[..., None].clip(0, 1), np.minimum(a, a1))
        if gw.max() > .5: c = im * gw[..., None]; light(np.dstack([soft(c[..., i], 7) for i in range(3)]) * 1.1, soft(gw * a, 7) * .8)
    for f in q['front']: c, a = FX[f[0]](*f[1:]); (over if f[0] in ('smoke', 'cloud', 'drips') else light)(c, a)
    # Unpremultiply for the picture file.
    base = cv2.resize(base, (OUT, OUT), interpolation=cv2.INTER_AREA); al = cv2.resize(al, (OUT, OUT), interpolation=cv2.INTER_AREA); return np.dstack([np.clip(base / np.maximum(al, 1e-3)[..., None], 0, 1), np.clip(al, 0, 1)])
TILE = dict(physical=(0x5a3a30, 0x1c1214), fire=(0x8a2c10, 0x1e0808), frost=(0x1f5688, 0x081424), arcane=(0x5a2c90, 0x140a28), nature=(0x2c6a30, 0x0a1a10), shadow=(0x40206a, 0x0c0616), holy=(0x9a7428, 0x241608), plain=(0x4a4038, 0x16120f), steel=(0x3a4a5c, 0x0e1218))
def tile(c0, c1, seed):
    n = fbm(4, seed, 5); st = fbm(3, seed + 5, 3); m = np.clip(1.05 - RR * .78 + .22 * n + .1 * np.sin((X * 2 + Y * 3 + st * 2.4) * 5), 0, 1.1)[..., None]; c = rgb(c1) * (1 - m) + rgb(c0) * m; c = c * (.8 + .35 * smooth(-1, 1, Y))[..., None]; b = np.maximum(np.abs(X), np.abs(Y)); c *= (1 - .72 * smooth(.84, 1.0, b))[..., None]; return cv2.resize(np.clip(c, 0, 1), (OUT, OUT), interpolation=cv2.INTER_AREA)
if __name__ == '__main__':
    only = sys.argv[1:]; names = [k for k, v in I.items() if isinstance(v, dict) and (not only or k in only)]; pics = []
    for k in names:
        pics.append(compose(I[k])); print(k, end=' ', flush=True)
    cols = 20; rows = -(-len(names) // cols); at = np.zeros((rows * OUT, cols * OUT, 4), F)
    for i, p in enumerate(pics): y, x = i // cols * OUT, i % cols * OUT; at[y:y + OUT, x:x + OUT] = p
    tl = np.hstack([tile(*v, i * 7 + 1) for i, v in enumerate(TILE.values())]); d = os.path.join(ROOT, 'src', 'assets', 'icons'); os.makedirs(d, exist_ok=True); u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    if only:
        bg = np.tile(tl[:, 7 * OUT:8 * OUT], (rows, cols, 1)); cv2.imwrite('/tmp/icons_some.png', u8(bg * (1 - at[..., 3:]) + at[..., :3] * at[..., 3:])[:, :min(cols, len(names)) * OUT, ::-1]); sys.exit()
    from PIL import Image
    Image.fromarray(u8(at)).save(os.path.join(d, 'icons.webp'), quality=80, method=6, exact=False); Image.fromarray(u8(tl)).save(os.path.join(d, 'tiles.webp'), quality=88, method=6)
    ix = {k: i for i, k in enumerate(names)}; ix.update({k: ix[v] for k, v in I.items() if isinstance(v, str)}); json.dump(dict(cols=cols, rows=rows, tiles=list(TILE), at=ix), open(os.path.join(ROOT, 'src', 'ui', 'icons.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    bg = np.tile(tl[:, 7 * OUT:8 * OUT], (rows, cols, 1)); cv2.imwrite('/tmp/icons_all.jpg', u8(bg * (1 - at[..., 3:]) + at[..., :3] * at[..., 3:])[..., ::-1]); print(len(names), at.shape)
