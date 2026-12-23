"""The ten classes. Each has its own silhouette: you should know them from their shadow."""
import os
from arms import *
GOLD, BRASS, STEEL, IRON, LEATHER, DARKL = 0xe6b04a, 0xc98f3c, 0xb6bdcc, 0x767a8a, 0x7a4a2a, 0x442c20
def warrior():
    s = Human(dict(shoulders=1.14, arms=1.04, hands=1.15, legs=1.06), bulk=1.2, chest=1.12, waist=.92, head=1.1); sk = 0xc88a62; RED = 0x9a2c22
    s.torso(sk, False); s.arm(sk); s.legs(0x4a3830, False); s.head(sk, eye=0x6a8a5a, brow=0x6a2e14, jaw=.9, nose=.6, brows=.8, age=.35, stubble=0x6a2e14); s.hair('topknot', 0x9a3f18); s.beard(0x9a3f18, 'braid')
    s.trousers(0x5a4438); s.boots(DARKL, .5, buckle=BRASS, toe=IRON); s.greave(IRON, GOLD, 1.06, spike=True); s.tunic(0x5a3a2a, grow=.012); s.cuirass(RED, GOLD, grow=.03, gem=0xffb040); s.belt(DARKL, GOLD, shape='round', gem=0xffb040, studs=4, h=.044, grow=.046)
    s.tabard(0x8a261c, .44, GOLD, wide=.34, flare=.8, grow=.055, both=True); s.tassets(RED, GOLD, 2, 1.08); s.pauldron(RED, GOLD, 1.3, 3, spikes=0, horn=0xe8dab4); s.bracer(IRON, GOLD, 1.12, spikes=2); s.gloves(DARKL, long=.2); s.collar(0x5a3a2a, fur=True)
    with Hold(s) as h: greataxe(h, 0xc4cad8, GOLD, 0x6a4026, 1.02, glow=0xff7a28)
    return s, dict(style='twohand', size=1.04)
def paladin():
    s = Human(dict(shoulders=1.13, hands=1.12, legs=1.07, arms=1.02), bulk=1.16, waist=.93, chest=1.1, head=1.08); sk = 0xe0a880; WH = 0xe6e8f0; BL = 0x2f5fae
    s.torso(sk, False); s.arm(BL, sk); s.legs(0x4a4a58, False); s.head(sk, eye=0x3f78c8, brow=0xa8792f, jaw=.75, nose=.45, brows=.5); s.hair('swept', 0xe0b050); s.trousers(0x4a5270); s.boots(WH, .4, metal=1, toe=GOLD); s.greave(WH, GOLD, 1.08, thigh=True); s.tunic(BL, grow=.012); s.sleeve(BL, to=1.0)
    s.cuirass(WH, GOLD, grow=.032, gem=0x7ad0ff); s.belt(0x5a3a24, GOLD, gem=0x7ad0ff, h=.042, grow=.046); s.skirt(BL, .52, GOLD, flare=.75, folds=8, arc=(.42, 2 * PI - .42), grow=.036); s.tabard(0xf0e8d4, .36, GOLD, wide=.3, both=False, grow=.056); s.tassets(WH, GOLD, 2, 1.1)
    s.pauldron(WH, GOLD, 1.5, 3, gem=0x7ad0ff, kind='flare'); s.bracer(WH, GOLD, 1.14, gem=0x7ad0ff); s.gloves(0x6a4a2c, long=.2); s.cape(BL, .2, hem=GOLD, wide=.95); s.collar(WH, GOLD, h=.07, open=.8, flare=.035)
    def sun(x, P, at, W, t, g):
        x.group('em', 0); x.torus(P(0, 0, .004), .1, .013, t, R=rot(0), metal=1, w=W); x.ell(P(0, 0, .0), (.062, .022, .062), g, glow=.8, w=W)
        for i in range(12): a = i * PI / 6; l = .235 if i % 3 == 0 else .17; x.cone(P(.108 * math.cos(a), .108 * math.sin(a), .003), P(l * math.cos(a), l * math.sin(a), .002), .017, .002, t, metal=1, w=W)
    shield(s, 'kite', BL, GOLD, 1.08, sun, 0x8adcff)
    with Hold(s) as h: warhammer(h, WH, GOLD, 0x7a5030, gem=0x7ad0ff, k=.92, long=.62)
    return s, dict(style='onehand', size=1.05)
def deathknight():
    s = Human(dict(shoulders=1.14, legs=1.09, hands=1.15, arms=1.03), bulk=1.15, waist=.92, chest=1.1, head=1.07); sk = 0x9db4cc; PL = 0x3a4560; IC = 0x6fd4ff; TR = 0x8a9ab8
    s.torso(sk, False); s.arm(0x232838, sk); s.legs(0x20242e, False); s.head(sk, eye=IC, glow=1, brow=0xd8e4f0, jaw=.6, cheeks=.1, age=.5); s.hair('long', 0xe4eef8); s.trousers(0x262c3c); s.boots(PL, .5, metal=1, toe=TR); s.greave(PL, TR, 1.1, spike=True, thigh=True); s.tunic(0x232838, grow=.012); s.sleeve(0x232838, to=1.0)
    s.cuirass(PL, TR, grow=.032, gem=IC); s.belt(0x1c2028, TR, shape='skull', h=.044, grow=.046); s.skirt(0x2a3c5e, .34, None, flare=.8, ragged=9, arc=(.5, 2 * PI - .5), grow=.036); s.tabard(0x22304c, .3, TR, wide=.27, both=False, grow=.056); s.tassets(PL, TR, 2, 1.05); s.pauldron(PL, TR, 1.55, 3, spikes=3, spike=0xa8e4ff, kind='point'); s.bracer(PL, TR, 1.15, spikes=2); s.gloves(0x1c2028, long=.2); s.cape(0x24385a, .16, ragged=8, clasp=IC); s.collar(0x5a6478, fur=True)
    # An open crowned helm.
    C = s.c; r = s.r; s.group('helm', .02); s.lathe([(.001, 1.22 * r), (.42 * r, 1.14 * r), (.82 * r, .82 * r), (.99 * r, .35 * r), (1.0 * r, .16 * r)], T(C + v3(0, 0, -.1 * r), np.diag([.94, 1, 1.1])), (tone(PL, .9), tone(PL, 1.15)), shell=.012, metal=1, w='Head', relief=DENT); s.group('helmt', 0); s.torus(C + v3(0, .2 * r, -.1 * r), 1.0 * r, .013, TR, R=np.diag([.94, 1, 1.1]), metal=1, w='Head'); s.cone(C + v3(0, .32 * r, .97 * r), C + v3(0, -.22 * r, 1.12 * r), .016, .009, TR, metal=1, w='Head', flat=.6)
    s.box(C + v3(.72 * r, -.3 * r, .36 * r), (.012, .4 * r, .22 * r), PL, R=rot(0, .5, -.05), r=.01, metal=1, w='Head'); s.group('horns', .01); s.tube([C + v3(.7, .72, .1) * r, C + v3(1.35, 1.05, .1) * r, C + v3(1.62, 1.75, .28) * r, C + v3(1.3, 2.35, .55) * r], [.24 * r, .2 * r, .13 * r, .01 * r], (0x59708c, 0xc8f0ff), relief=(6, .003, 80), w='Head')
    with Hold(s) as h: sword(h, 0xa8c4dc, TR, 0x1c2028, l=1.16, w=.066, guard=.17, two=True, glow=IC, gem=IC, serr=1, wing=.5, th=.017)
    return s, dict(style='twohand', size=1.07)
def shaman():
    s = Human(dict(shoulders=1.1, hands=1.12, arms=1.03, legs=1.05), bulk=1.13, waist=.94, chest=1.08, head=1.1); sk = 0x9a6844; TQ = 0x2a8a94; BN = 0xe6d8b0; HD = 0x8a5c36
    s.torso(sk); s.paint('skin', s.box, (0, s.pel[1] - .06, 0), (.4, .1, .4), 0x6a4a30, soft=.01, mir=False); s.arm(sk); s.legs(sk, False); s.head(sk, eye=0x38c8d8, brow=0x1c1210, jaw=.8, nose=.75, brows=.6, wide=1.03); s.hair('braids', 0x2a1a16); s.trousers(0x6a4a30); s.boots(HD, .7, cuff=0xd8c49a, buckle=0xd0a050)
    # War paint across the face and arms.
    C, r = s.c, s.r; s.paint('head', s.box, C + v3(0, -.13, .9) * r, np.array((.62, .06, .5)) * r, 0x3ad0dc, soft=.02 * r, mir=False); s.paint('head', s.box, C + v3(.0, .75, .7) * r, np.array((.05, .3, .5)) * r, 0x3ad0dc, soft=.02 * r, mir=False); [s.paint('arm', s.torus, lerp(s.sh, s.el, t), .06, .012, 0x3ad0dc, R=frame((1, 0, 0)), soft=.003) for t in (.5, .66)]
    s.strap(LEATHER, 0xd0a050, -1, wide=.036); s.belt(HD, 0xd0a050, shape='round', gem=0x40e0e8, h=.046, grow=.03, pouches=2); s.skirt(TQ, .52, 0xe0b060, flare=.75, folds=9, arc=(.55, 2 * PI - .55), name='sk1'); s.tabard(0xa8522c, .4, 0xe0b060, wide=.4, grow=.045); s.furpad(0x8a6a4c, 1.5); s.pauldron(BN, 0x6a4326, 1.25, 1, horn=BN, metal=0, relief=LEATHER_R, ridge=False, up=.03, skull=True); s.bracer(HD, 0xd0a050, 1.08, metal=0, elbow=False, gem=0x40e0e8, relief=LEATHER_R)
    # A tooth necklace.
    s.group('neckl', 0); P = [s.front(x, y, .02) for x, y in ((0, s.nk[1] - .15), (.05, s.nk[1] - .125), (.09, s.nk[1] - .08), (.1, s.nk[1] - .035))]; s.tube(P, [.006] * 4, 0x4a2c1c, w='spine_03'); [s.cone(p, p + v3(0, -.045, .012), .011, .002, BN, w='spine_03') for p in (P[0], lerp(P[0], P[1], .6), P[1], lerp(P[1], P[2], .6), P[2])]
    s.group('headb', 0); s.torus(C + v3(0, .42, -.12) * r, .92 * r, .06 * r, 0xa8522c, R=rot(-.1) @ np.diag([.93, 1, 1.05]), w='Head'); s.group('horn', .01); s.tube([C + v3(.6, .8, -.1) * r, C + v3(1.1, 1.3, -.2) * r, C + v3(1.05, 1.95, -.05) * r, C + v3(.7, 2.25, .15) * r], [.2 * r, .17 * r, .11 * r, .012 * r], (0x7a6248, BN), relief=(6, .003, 80), w='Head')
    shield(s, 'round', TQ, 0xd0a050, 1.0, None, 0x50f0f0, wood=True)
    with Hold(s) as h: axe1(h, 0xa8dce4, 0xd0a050, 0x6a4326, 1.15, glow=0x50f0f0, feather=0xd86a3a)
    return s, dict(style='onehand', size=1.03)
def hunter():
    s = Human(dict(legs=1.08, shoulders=.95, hips=1.0), bulk=.95, female=True, chest=1, head=1.06); sk = 0xd89a70; GR = 0x557232; LT = 0x8a5a32; CU = 0xd09a48
    s.torso(sk, False); s.arm(sk); s.legs(0x5a4430, False); s.head(sk, eye=0x4f9a4a, brow=0x7a3414, jaw=.12, nose=.25, cheeks=.6, brows=.15, lips=0xc06a5a); s.hair('tail', 0xb04e1e); s.trousers(0x5c4632, grow=.008); s.boots(LT, .86, cuff=0xb89468, buckle=CU); s.tunic(0xe0d2ac, grow=.01); s.sleeve(0xe0d2ac, to=.8, puff=.8, cuff=LT)
    s.cuirass(LT, CU, grow=.022, abs_=False, ribs=False, metal=0, relief=LEATHER_R); s.belt(DARKL, CU, shape='round', gem=0x8ad04a, h=.034, grow=.034, pouches=2); s.skirt(GR, .66, CU, flare=.62, folds=8, arc=(.36, 2 * PI - .36), grow=.026, ragged=0); s.skirt(tone(GR, .8), .56, None, flare=.55, folds=8, arc=(1.5, 2 * PI - 1.5), grow=.02, name='sk2'); s.hood(GR, CU, up=False); s.cape(GR, .5, hem=CU, wide=.72, clasp=CU); s.pauldron(LT, CU, 1.12, 3, metal=0, ridge=True, relief=LEATHER_R); s.bracer(LT, CU, 1.1, metal=0, elbow=False, relief=LEATHER_R); s.gloves(DARKL, long=.2)
    [s.group('leaf%d' % i) or s.plate([(0, 0), (.022, .03), (.022, .06), (0, .1), (-.022, .06), (-.022, .03)], .004, T(s.sh + v3(.02 + .02 * i, .12, -.05 + .05 * i), rot(.4 * (i - 1), 0, -1.0 + .3 * i)), (tone(GR, .9), 0xa8cc58), bend=5, w='clavicle_l') for i in range(3)]
    quiver(s, LT, CU, 0x9ccb58); bow(s, 0x9a6032, CU, 1.1, wing=True); arrow(s)
    return s, dict(style='ranged', size=1.0)
def rogue():
    s = Human(dict(legs=1.07, shoulders=1.0), bulk=.98, head=1.07); sk = 0xc89070; BK = 0x33303f; WN = 0x8a2440; SV = 0xb8bccc; PO = 0x9af05a
    s.torso(sk, False); s.arm(0x2b2935, sk); s.legs(0x26242e, False); s.head(sk, eye=0xe8c040, brow=0x1c1418, jaw=.5, nose=.45, brows=.5, lid=.03); s.trousers(0x2b2935, grow=.008); s.boots(0x211d28, .8, cuff=0x4a4456, buckle=SV); s.greave(0x3f3a4e, SV, .98, metal=0, relief=LEATHER_R); s.tunic(BK, grow=.014); s.sleeve(0x2b2935, to=1.9)
    s.cuirass(0x453f56, SV, grow=.024, abs_=True, ribs=False, metal=0, relief=LEATHER_R, line=False); s.belt(WN, SV, h=.034, grow=.036, pouches=2, studs=1); s.strap(WN, SV, 1); s.strap(WN, SV, -1); s.skirt(BK, .58, WN, flare=.55, folds=8, arc=(.5, 2 * PI - .5), grow=.028)
    C, r = s.c, s.r; s.hood(BK, WN, peak=.7); s.group('mask', .01); s.ell(C + v3(0, -.52, .3) * r, np.array((.6, .5, .72)) * r, (tone(WN, .7), WN), w='Head', relief=CLOTH); s.cone(C + v3(0, -.24, .9) * r, C + v3(0, -.5, .92) * r, .18 * r, .14 * r, WN, w='Head', k=.1 * r)
    s.pauldron(0x453f56, SV, 1.12, 3, spikes=1, spike=SV, kind='point', metal=0, relief=LEATHER_R); s.bracer(0x453f56, SV, 1.08, metal=0, relief=LEATHER_R, elbow=False, spikes=2); s.gloves(0x211d28, long=.2); s.cape(0x3a2032, .5, ragged=7, wide=.8, clasp=SV)
    for q in (.4, .62, .84): s.x.group('knife%d' % int(q * 9)); p = s.th + v3(.085, -.04 - q * .16, .03); s.x.cone(p, p + v3(.01, -.08, 0), .009, .002, SV, metal=1, w='thigh_l')
    for sd in 'rl':
        with Hold(s, sd) as h: h.x.groups = {k: v for k, v in h.x.groups.items()}; pre = h.g; h.g = (lambda n, k=0, pre=pre, sd=sd: pre(sd + n, k)); dagger(h, 0xc8ccdc, SV, glow=PO, k=1.22, curve=.07)
    return s, dict(style='dual', size=1.0)
def druid():
    s = Human(dict(shoulders=1.05, legs=1.06, hands=1.08), bulk=1.05, head=1.1); sk = 0xb07c58; MO = 0x5a7c34; BRK = 0x7a5836; LG = 0xc8dc78; AN = 0xd8c398
    s.torso(sk); s.paint('skin', s.box, (0, s.pel[1] - .06, 0), (.4, .1, .4), 0x6a5236, soft=.01, mir=False); s.arm(sk); s.legs(sk, False); s.head(sk, eye=0xf0c040, glow=0, brow=0x7a3c18, jaw=.6, nose=.6, brows=.6, ears='long'); s.hair('wild', 0x94501f); s.beard(0x94501f, 'long'); s.trousers(0x6a5236); s.boots(BRK, .62, cuff=0x9a7a50); s.skirt(MO, .24, LG, flare=.95, folds=10, arc=(.5, 2 * PI - .5)); s.tabard(BRK, .32, LG, wide=.36, grow=.042, both=False); s.belt(0x5a3c22, LG, shape='round', gem=0xa8f060, grow=.034, pouches=2)
    s.strap(BRK, LG, -1, wide=.034); s.group('neckl', 0); P = [s.front(x, y, .02) for x, y in ((0, s.nk[1] - .16), (.05, s.nk[1] - .13), (.09, s.nk[1] - .08), (.1, s.nk[1] - .035))]; s.tube(P, [.006] * 4, 0x4a2c1c, w='spine_03'); [s.ell(p, .014, col, w='spine_03') for p, col in ((P[0], 0xa8f060), (lerp(P[0], P[1], .6), 0x8a5a30), (P[1], 0xd8c398), (lerp(P[1], P[2], .6), 0x8a5a30), (P[2], 0xd8c398))]; [s.paint('skin', s.tube, [s.front(.04 + .03 * i, s.s3[1] + .09 - .05 * i, .0), s.front(.12, s.s3[1] + .06 - .05 * i, .0), s.front(.17, s.s3[1] + .09 - .05 * i, .0)], [.007, .011, .003], 0x3f6a34, soft=.004) for i in range(3)]
    s.furpad(0x7a5a3a, 1.42); s.pauldron(BRK, 0xa88a58, 1.3, 1, metal=0, ridge=False, up=.03, relief=BARK); q = np.random.default_rng(3)
    for i in range(16): a = i * 2.4; t = math.sqrt((i + .5) / 16); p = s.sh + v3(.03 + math.cos(a) * .12 * t, .185 - .09 * t * t, math.sin(a) * .13 * t); s.group('lf%d' % (i % 5)); s.plate([(0, 0), (.026, .035), (.025, .07), (0, .115), (-.025, .07), (-.026, .035)], .004, T(p, rot(0, PI / 2 - a, 0) @ rot(.35 + 1.1 * t)), (tone(MO, .85 + .3 * (i % 3)), (0xa8cc58, 0x86b048, 0xd8a83c)[i % 3]), bend=5, w={'clavicle_l': .4, 'upperarm_l': .6})
    s.bracer(BRK, 0xa88a58, 1.12, metal=0, relief=BARK, elbow=False); C, r = s.c, s.r; s.group('antler', .012); K = dict(relief=TWIG, w='Head')
    s.tube([C + v3(.45, .95, -.05) * r, C + v3(.85, 1.6, -.2) * r, C + v3(1.5, 2.1, -.25) * r, C + v3(1.75, 2.9, -.05) * r], [.13 * r, .12 * r, .095 * r, .015 * r], (0x8a6a48, AN), **K); s.tube([C + v3(.85, 1.6, -.2) * r, C + v3(.7, 2.2, .1) * r, C + v3(.75, 2.6, .3) * r], [.1 * r, .07 * r, .012 * r], AN, **K); s.tube([C + v3(1.4, 2.02, -.25) * r, C + v3(2.0, 2.15, -.1) * r, C + v3(2.3, 2.5, .05) * r], [.09 * r, .065 * r, .012 * r], AN, **K); s.group('circlet', 0); s.torus(C + v3(0, .5, -.12) * r, .93 * r, .055 * r, 0xa88a58, R=rot(-.12) @ np.diag([.93, 1, 1.05]), w='Head', relief=BARK); s.ell(C + v3(0, .58, .86) * r, np.array((.1, .13, .06)) * r, 0xa8f060, glow=.9, w='Head')
    with Hold(s) as h: staff(h, 0x7a5430, 0xa88a58, 0xb8f868, 'root', 1.15)
    return s, dict(style='caster', size=1.03)
def priest():
    s = Human(dict(shoulders=.92, hips=1.0, legs=1.06), bulk=.92, female=True, head=1.06); sk = 0xe8b48e; IV = 0xf0e6d0; BL = 0x5f88d0; 
    s.torso(sk, False); s.arm(IV, sk); s.legs(IV, False); s.head(sk, eye=0x4a8ad8, brow=0xb08848, jaw=.08, nose=.2, cheeks=.5, brows=.1, lips=0xd07a6e); s.hair('long', 0xf0d288); s.boots(0xc9a050, .4); s.skirt(IV, .05, GOLD, flare=1.2, folds=11, fold=.08); s.tunic(IV, grow=.012); s.sleeve(IV, to=1.92, flare=1.1, cuff=GOLD); s.tabard(BL, .12, GOLD, wide=.3, grow=.034, flare=1.2); s.cuirass(0xf4ecd8, GOLD, grow=.02, abs_=False, ribs=False, gem=0xfff0a0, metal=0, relief=CLOTH); s.belt(GOLD, 0xfff0c0, gem=0x8ad4ff, h=.03, grow=.03); s.pauldron(IV, GOLD, 1.18, 2, kind='flare', gem=0x8ad4ff, metal=0, relief=CLOTH); s.collar(BL, GOLD, h=.1, open=.75, flare=.05); s.cape(BL, .1, hem=GOLD, wide=.85, clasp=None)
    C, r = s.c, s.r; s.group('tiara', 0); s.torus(C + v3(0, .62, -.1) * r, .88 * r, .04 * r, GOLD, R=rot(-.2) @ np.diag([.95, 1, 1.05]), metal=1, w='Head'); s.cone(C + v3(0, .7, .78) * r, C + v3(0, 1.25, .72) * r, .06 * r, .01 * r, GOLD, metal=1, w='Head', mir=False); s.cone(C + v3(.24, .7, .72) * r, C + v3(.34, 1.08, .66) * r, .05 * r, .01 * r, GOLD, metal=1, w='Head'); s.ell(C + v3(0, .72, .84) * r, np.array((.08, .11, .05)) * r, 0x8ad4ff, glow=.9, w='Head'); s.group('halo', 0); s.torus(C + v3(0, .55, -1.25) * r, 1.45 * r, .035 * r, 0xffe48a, R=rot(PI / 2 - .08), glow=1, w='Head')
    for i in range(7): a = PI / 2 + (i - 0) * PI / 6; s.cone(C + v3(1.5 * math.cos(a) * -1, .55 + 1.5 * math.sin(a), -1.25) * r, C + v3(1.85 * math.cos(a) * -1, .55 + 1.85 * math.sin(a), -1.28) * r, .05 * r, .008 * r, 0xffe48a, glow=1, w='Head')
    with Hold(s) as h: staff(h, 0xf0e4c8, GOLD, 0xfff0a0, 'crook', 1.08)
    return s, dict(style='caster', size=.99)
def mage():
    s = Human(dict(shoulders=1.0, legs=1.05), bulk=.98, chest=.85, head=1.09); sk = 0xdca47c; BU = 0x3450b4; PU = 0x5c3a9c; ICE = 0x78dcff; WHT = 0xe4e8f0
    s.torso(sk, False); s.arm(BU, sk); s.legs(0x2c3570, False); s.head(sk, eye=0x4ab4f0, brow=0xe8ecf4, jaw=.4, nose=.8, brows=.7, age=.8, cheeks=.6); s.hair('long', WHT); s.beard(WHT, 'long'); s.boots(0x4a3260, .4); s.skirt(BU, .05, GOLD, flare=1.2, folds=10, fold=.08); s.tunic(BU, grow=.014); s.sleeve(BU, to=1.92, flare=1.25, cuff=GOLD); s.tabard(PU, .1, GOLD, wide=.33, grow=.036, flare=1.2); s.cuirass(PU, GOLD, grow=.022, abs_=False, ribs=False, gem=ICE, metal=0, relief=CLOTH, line=True); s.belt(LEATHER, GOLD, shape='round', gem=ICE, h=.034, grow=.032, pouches=2); s.collar(PU, GOLD, h=.12, open=.7, flare=.06); s.pauldron(PU, GOLD, 1.3, 2, kind='flare', metal=.15, relief=CLOTH, spikes=3, spike=ICE); s.cape(0x283a8a, .1, hem=GOLD, wide=.95, clasp=GOLD); s.gloves(0x4a3260, long=.12)
    C, r = s.c, s.r; H = 'Head'; s.group('hat', .02); s.lathe([(.8 * r, .0), (1.5 * r, -.1 * r), (2.0 * r, -.02 * r), (2.04 * r, .02 * r), (1.5 * r, .02 * r), (.8 * r, .16 * r)], T(C + v3(0, .5, -.1) * r, rot(-.14)), (tone(BU, .8), BU), rnd=.006, w=H, relief=SOFT, mir=False); s.tube([C + v3(0, .52, -.1) * r, C + v3(0, 1.2, -.22) * r, C + v3(.0, 1.95, -.55) * r, C + v3(.0, 2.35, -1.25) * r, C + v3(0, 2.1, -1.9) * r], [.98 * r, .78 * r, .5 * r, .27 * r, .03 * r], (BU, tone(BU, 1.2)), w=H, relief=(4, .006, 42), k=.02, mir=False); s.group('hatb', 0); s.torus(C + v3(0, .72, -.13) * r, .96 * r, .1 * r, GOLD, R=rot(-.14), metal=1, flat=.35, w=H); s.ell(C + v3(0, .8, .88) * r, np.array((.16, .19, .08)) * r, ICE, glow=.95, w=H)
    for a, y, z in ((.5, 1.25, .45), (.35, 1.75, -.05), (.62, 1.3, -.3)): s.paint('hat', s.ell, C + v3(a, y, z) * r, .11 * r, 0xffe08a, soft=.02 * r)
    s.group('hatb'); s.ell(C + v3(0, 2.02, -1.95) * r, .13 * r, GOLD, metal=1, w=H)
    with Hold(s) as h: staff(h, 0x7a5236, GOLD, ICE, 'crystal', 1.2)
    return s, dict(style='caster', size=1.02)
def warlock():
    s = Human(dict(shoulders=1.02, legs=1.06), bulk=.98, head=1.07); sk = 0xb8958c; PL = 0x5a2550; NG = 0x271a34; FE = 0xa8f43c; BZ = 0x9a7a4a
    s.torso(sk, False); s.arm(PL, sk); s.legs(NG, False); s.head(sk, eye=FE, glow=1, brow=0x140c18, jaw=.45, nose=.6, cheeks=.05, brows=.8, age=.4); s.beard(0x1c1220, 'short'); s.boots(NG, .4); s.skirt(PL, .05, None, flare=1.15, folds=10, fold=.065, ragged=9); s.tunic(NG, grow=.014); s.sleeve(PL, to=1.9, flare=1.1, cuff=BZ); s.tabard(NG, .1, FE, wide=.3, grow=.036, flare=1.15); s.cuirass(0x43304c, BZ, grow=.022, abs_=False, ribs=True, gem=FE, metal=.3); s.belt(NG, BZ, shape='skull', h=.036, grow=.036, pouches=1); s.hood(PL, BZ, peak=.8); s.pauldron(0x4a3a56, BZ, 1.32, 2, spikes=4, kind='flare', spike=0xd8c8a0, skull=True); s.bracer(0x43304c, BZ, 1.02, metal=0, elbow=False); s.gloves(NG, long=.15); s.cape(NG, .1, ragged=8, wide=.95, clasp=BZ)
    C, r = s.c, s.r; s.group('horns', .01); s.tube([C + v3(.72, .85, .05) * r, C + v3(1.35, 1.0, -.1) * r, C + v3(1.7, .55, .1) * r, C + v3(1.45, .1, .5) * r, C + v3(1.15, .3, .72) * r], [.22 * r, .22 * r, .17 * r, .1 * r, .012 * r], (0x2c2028, 0x9a8468), relief=(6, .004, 70), w='Head')
    tome(s, 0x5a2550, BZ, FE)
    with Hold(s) as h: staff(h, 0x3a2838, BZ, FE, 'skull', 1.15)
    return s, dict(style='caster', size=1.03)
ALL = dict(warrior=warrior, paladin=paladin, deathknight=deathknight, shaman=shaman, hunter=hunter, rogue=rogue, druid=druid, priest=priest, mage=mage, warlock=warlock)
KEYS = dict(kvinne=dict(female=True, thick=.93), kraftig=dict(weight=.75, thick=1.08))
if __name__ == '__main__':
    import time
    for n in sys.argv[1:] or ALL:
        t = time.time(); s, meta = ALL[n](); Q = os.environ.get('QUICK'); figure('hero_' + n, s, s.x, dict(height=1.85, meta=meta, bump=True, keys=KEYS), tris=(7600, 4200, 3800), size=768 if Q else 2048, **(dict(h=.0075, headh=.0052) if Q else {})); print('  %.0f s, %d shapes' % (time.time() - t, len(s.P)))
