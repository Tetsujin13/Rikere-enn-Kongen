"""The people in your own castle: smith, merchant, miner, builder, trainer, scribe and herald."""
from heroes import *
M = {}
def one(f): M[f.__name__] = f; return f
@one
def smed():
    s = Human(dict(shoulders=1.2, arms=1.06, hands=1.25, legs=.94), bulk=1.32, belly=.5, chest=1.08, head=1.12); sk = 0xb87a56; LE = 0x5c3a24
    s.torso(sk); s.arm(sk); s.legs(0x3a302c, False); s.head(sk, eye=0x5a7a9a, brow=0x3a2a22, jaw=.8, nose=.9, brows=.8, age=.5, cheeks=.7); s.beard(0x4a3228, 'full'); s.trousers(0x4a3e3a); s.boots(0x3a261c, .6, buckle=IRON)
    s.tabard(LE, .3, 0x8a5a34, wide=.72, flare=.9, grow=.03, both=False); s.group('apron', .01); s.loft(s.rings(.022, s.pel[1] + .02, s.s3[1] + .06), c=(tone(LE, .8), LE), shell=.014, arc=(-1.0, 1.0), w=s.trunk, relief=LEATHER_R); s.tube([s.front(s.sh[0] * .42, s.s3[1] + .05, .03), s.front(s.sh[0] * .4, s.nk[1] - .05, .022), v3(s.sh[0] * .4, s.nk[1] + .03, -.03), s.back(s.sh[0] * .2, s.nk[1] - .08, .02)], [.014] * 4, tone(LE, .8), w=s.trunk, relief=LEATHER_R)
    s.belt(0x2e1e18, BRASS, h=.034, grow=.036, pouches=2); s.bracer(LE, BRASS, 1.06, metal=0, elbow=False, relief=LEATHER_R); s.gloves(0x4a2e1e, long=.3)
    C, r = s.c, s.r; s.group('band', 0); s.torus(C + v3(0, .5, -.12) * r, .94 * r, .08 * r, 0x8a3a2a, R=rot(-.1) @ np.diag([.93, 1, 1.05]), w='Head')
    with Hold(s) as h: warhammer(h, 0x8a90a0, IRON, 0x7a5030, k=.62, long=.36)
    return s, dict(style='onehand', size=1.02)
@one
def kjopmann():
    s = Human(dict(shoulders=1.0, legs=.88, hands=1.08), bulk=1.18, belly=1.35, head=1.16); sk = 0xe0a880; GN = 0x3f7a5a; WI = 0x8a2c3c
    s.torso(sk, False); s.arm(GN, sk); s.legs(0x4a3a4a, False); s.head(sk, eye=0x5a8a4a, brow=0x5a3a22, jaw=.35, nose=.9, cheeks=.95, brows=.35); s.trousers(WI, puff=.8); s.boots(0x5a3a26, .55, cuff=0xc8a878); s.tunic(0xf0e2c0, grow=.012); s.sleeve(GN, to=1.9, flare=.5, cuff=GOLD, puff=.7); s.skirt(GN, .42, GOLD, flare=.55, folds=8, arc=(.42, 2 * PI - .42), grow=.022)
    s.cuirass(GN, GOLD, grow=.022, ribs=False, metal=0, relief=CLOTH); s.belt(WI, GOLD, shape='round', gem=0xffd060, h=.036, grow=.04, pouches=3); s.collar(0xe8d8b0, fur=True)
    C, r = s.c, s.r; [s.curl([(.06, -.42, 1.0), (.3, -.46, .98), (.55, -.36, .82), (.68, -.18, .74)], [.07, .09, .06, .012], 0x5a3a22)]; s.group('hat', .02); s.lathe([(.001, 1.5 * r), (.6 * r, 1.45 * r), (1.0 * r, 1.05 * r), (.98 * r, .62 * r), (.9 * r, .5 * r)], T(C + v3(0, -.05, -.08) * r, rot(-.1, 0, .12)), (tone(WI, .8), WI), rnd=.006, w='Head', relief=SOFT, mir=False); s.group('hatb', 0); s.torus(C + v3(0, .52, -.1) * r, .95 * r, .09 * r, GOLD, R=rot(-.1), metal=1, w='Head'); s.x.group('fjaer', 0); s.x.plate([(0, 0), (.03, .1), (.02, .24), (-.03, .34), (-.05, .2), (-.03, .06)], .005, T(C + v3(.8, .6, -.1) * r, rot(-.5, .3, -.5)), (0xe8c050, 0x4aa8b8), bend=3, w='Head')
    s.x.group('sekk', .02); s.x.ell(v3(-.02, s.s2[1] + .04, -.27), (.19, .24, .15), (0x6a4a2e, 0x9a7048), w='spine_03', relief=LEATHER_R); s.x.cone(v3(-.02, s.s3[1] + .1, -.25), v3(-.02, s.s3[1] + .2, -.25), .09, .05, 0x9a7048, w='spine_03', relief=LEATHER_R); s.x.torus(v3(-.02, s.s3[1] + .13, -.25), .075, .012, GOLD, w='spine_03')
    return s, dict(style='unarmed', size=.98)
@one
def gruvesjef():
    s = Human(dict(shoulders=1.12, legs=.76, arms=1.0, hands=1.3, neck=.7), bulk=1.2, belly=.6, head=1.32); sk = 0xc89070; BL = 0x48607a
    s.torso(sk, False); s.arm(BL, sk); s.legs(0x4a3a30, False); s.head(sk, eye=0x4a90b0, brow=0xc8c0b0, jaw=.6, nose=1.5, cheeks=.8, brows=.9, age=.6); s.beard(0xd8d0c0, 'braid'); s.trousers(0x5a4634); s.boots(0x3a2a20, .7, buckle=BRASS); s.tunic(BL, grow=.014); s.sleeve(BL, to=1.2, cuff=0x8a5a32); s.belt(0x3a261c, BRASS, h=.044, grow=.03, pouches=2); s.strap(0x6a4226, BRASS, 1); s.bracer(0x6a4226, BRASS, 1.0, metal=0, elbow=False, relief=LEATHER_R)
    C, r = s.c, s.r; s.group('helm', .02); s.lathe([(.001, 1.2 * r), (.5 * r, 1.1 * r), (.88 * r, .75 * r), (1.0 * r, .4 * r), (1.22 * r, .34 * r), (1.22 * r, .27 * r), (.9 * r, .3 * r)], T(C + v3(0, .0, -.08) * r, np.diag([.96, 1, 1.08])), (0x8a7a58, 0xc8a858), rnd=.006, metal=1, w='Head', relief=DENT); s.group('lamp', .0); s.cyl(C + v3(0, .74, .8) * r, C + v3(0, .76, 1.12) * r, .22 * r, .26 * r, BRASS, metal=1, w='Head'); s.ell(C + v3(0, .76, 1.13) * r, np.array((.19, .19, .06)) * r, 0xffe8a0, glow=1, w='Head')
    with Hold(s) as h: h.pole(-.34, .5, .02, 0x7a5030); g = h.g('hakke', .008); [g.tube([(0, .47, 0), (0, .5, q * .14), (0, .45, q * .28)], [.03, .024, .004], (0x8a90a0, 0xb8bccc), metal=1) for q in (-1, 1)]; h.g('hh').cyl((0, .43, 0), (0, .54, 0), .032, .03, IRON, metal=1)
    return s, dict(style='onehand', size=.96)
@one
def byggmester():
    s = Human(dict(shoulders=.96, legs=1.02, hands=1.05), bulk=.98, female=True, head=1.08); sk = 0x8a5a3c; YE = 0xc88a34; BR = 0x5a3a28
    s.torso(sk, False); s.arm(0xe8dcc0, sk); s.legs(BR, False); s.head(sk, eye=0x6a4a2a, brow=0x1c1210, jaw=.1, nose=.35, cheeks=.6, brows=.15, lips=0x9a4a42); s.hair('bob', 0x241816); s.trousers(0x6a5440); s.boots(BR, .8, cuff=0xa88458, buckle=BRASS); s.tunic(0xe8dcc0, grow=.012); s.sleeve(0xe8dcc0, to=1.35, puff=.6, cuff=BR); s.cuirass(YE, BRASS, grow=.02, metal=0, relief=LEATHER_R); s.belt(BR, BRASS, h=.034, grow=.034, pouches=3); s.skirt(YE, .72, None, flare=.4, folds=7, arc=(.5, 2 * PI - .5), grow=.024); s.gloves(BR, long=.2)
    # Rolled plans on her back, a rule in her hand.
    x = s.x; x.group('ruller', .0); [x.cyl(v3(-.12 + .09 * i, s.s1[1] + .06 + .03 * i, -.2), v3(.02 + .09 * i, s.nk[1] + .12 + .03 * i, -.22), .035, .035, (0xd8c8a0, 0xf0e6c8), w='spine_03', rnd=.004) for i in range(3)]; x.group('rem', 0); x.torus(v3(.02, s.s3[1] + .06, -.21), .13, .012, BR, R=rot(PI / 2), w='spine_03', flat=1)
    with Hold(s) as h: g = h.g('linjal'); g.box((0, .2, 0), (.008, .34, .022), (0xb88a50, 0xe0b878), r=.004); [h.g('merker').box((.009, -.1 + .055 * i, .008), (.002, .003, .012 if i % 2 else .018), 0x3a2418, r=.001) for i in range(12)]
    return s, dict(style='onehand', size=.99)
@one
def vaapenmester():
    s = Human(dict(shoulders=1.12, legs=1.05, hands=1.1), bulk=1.1, head=1.08, waist=.95); sk = 0xd09a78; ST = 0x9aa2b4; RD = 0x7a2a30
    s.torso(sk, False); s.arm(0x3a3440, sk); s.legs(0x3a3440, False); s.head(sk, eye=0x6a7a8a, brow=0xb8b8c0, jaw=.7, nose=.6, brows=.6, age=.7, scar=False); s.hair('short', 0xc8c8d0); s.beard(0xc8c8d0, 'short'); s.trousers(0x443c48); s.boots(0x2c2228, .6, buckle=ST); s.greave(ST, BRASS, 1.02); s.tunic(RD, grow=.012); s.sleeve(0x3a3440, to=1.9); s.cuirass(ST, BRASS, grow=.026); s.belt(0x2c2228, BRASS, h=.038, grow=.042); s.skirt(RD, .5, BRASS, flare=.55, folds=8, arc=(.44, 2 * PI - .44), grow=.034); s.pauldron(ST, BRASS, 1.05, 2, ridge=True); s.bracer(ST, BRASS, 1.05); s.gloves(0x2c2228, long=.2); s.cape(RD, .3, hem=BRASS, wide=.85)
    with Hold(s) as h: sword(h, 0xc0c8d8, BRASS, 0x3a2418, l=.78)
    return s, dict(style='onehand', size=1.03)
@one
def skriver():
    s = Human(dict(shoulders=.88, legs=.98, hands=1.02), bulk=.86, head=1.12); sk = 0xe8c0a0; VI = 0x5a4488; 
    s.torso(sk, False); s.arm(VI, sk); s.legs(VI, False); s.head(sk, eye=0x4a6a9a, brow=0x8a8078, jaw=.25, nose=1.0, cheeks=.3, brows=.4, age=.7); s.hair('bob', 0xb0a8a0); s.boots(0x3a2a30, .3); s.skirt(VI, .07, GOLD, flare=.95, folds=9, fold=.06); s.tunic(VI, grow=.012); s.sleeve(VI, to=1.92, flare=.8, cuff=GOLD); s.tabard(0x3a2c5a, .14, GOLD, wide=.28, grow=.034, flare=.95); s.belt(0x8a6a3a, GOLD, h=.024, grow=.028, pouches=2); s.collar(0xf0e8d8, GOLD, h=.05, open=.6, flare=.03)
    C, r = s.c, s.r; s.group('hat', .02); s.lathe([(.001, 1.32 * r), (.62 * r, 1.26 * r), (.95 * r, .95 * r), (1.0 * r, .56 * r), (.92 * r, .5 * r)], T(C + v3(0, 0, -.1) * r, rot(-.12)), (tone(VI, .8), VI), rnd=.006, w='Head', relief=SOFT); s.group('briller', 0); [s.torus(C + v3(.3, .0, .98) * r, .2 * r, .018 * r, GOLD, R=rot(PI / 2), metal=1, w='Head'), s.cone(C + v3(.0, .03, 1.02) * r, C + v3(.12, .03, 1.0) * r, .018 * r, .018 * r, GOLD, metal=1, w='Head')]
    tome(s, 0x6a2a30, GOLD, 0xffe8a0)
    with Hold(s) as h: g = h.g('fjaer'); g.plate([(0, -.04), (.012, .02), (.035, .16), (.02, .3), (-.03, .36), (-.03, .18), (-.01, .02)], .003, T((0, .0, 0), rot(.1, .4, 0)), (0xf0ece0, 0xc8d8e8), bend=4)
    return s, dict(style='caster', size=.98)
@one
def herold():
    s = Human(dict(shoulders=.96, legs=1.02), bulk=.94, head=1.1); sk = 0xc88a64; BL = 0x2f5fae; GO = 0xe6b04a
    s.torso(sk, False); s.arm(GO, sk); s.legs(BL, False); s.head(sk, eye=0x4a6a3a, brow=0x2a1a14, jaw=.4, nose=.5, cheeks=.6, brows=.35); s.hair('swept', 0x3a2418); s.trousers(0xe8e0d0, puff=.5); s.boots(0x4a3024, .8, cuff=GO); s.tunic(BL, grow=.014); s.sleeve(GO, to=1.9, puff=1.0, cuff=BL); s.cuirass(BL, GO, grow=.018, metal=0, relief=CLOTH, line=False, gem=0xfff0a0); s.belt(0x4a3024, GO, h=.028, grow=.03, pouches=1); s.skirt(BL, .62, GO, flare=.5, folds=9, grow=.02); s.cape(BL, .5, hem=GO, wide=.7, clasp=GO)
    with Hold(s) as h: g = h.g('horn', .004); g.tube([(0, -.08, 0), (0, .1, 0), (0, .34, 0), (0, .46, 0)], [.012, .014, .02, .03], GOLD, metal=1); g.lathe([(.02, 0), (.05, .06), (.1, .1), (.095, .105), (.045, .068), (.001, .03)], T((0, .42, 0)), GOLD, metal=1); g = h.g('duk'); g.plate([(0, .06), (.0, .3), (.2, .3), (.17, .18), (.2, .06)], .003, T(None or (0, 0, 0), rot(0, PI / 2, 0)), (tone(BL, .8), BL), bend=1)
    return s, dict(style='onehand', size=.99)
if __name__ == '__main__':
    for n in sys.argv[1:] or M:
        s, meta = M[n](); Q = os.environ.get('QUICK'); figure('folk_' + n, s, s.x if len(s.x.P) else None, dict(height=1.85, meta=meta, bump=True), tris=(5200, 3000, 2000), size=768 if Q else 1536, **(dict(h=.0075, headh=.0052) if Q else {}))
