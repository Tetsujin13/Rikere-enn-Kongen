"""Brushwork for magic in the world: sixteen grey pictures in one sheet
(public/textures/fx_atlas.webp). The game gives them colour and light."""
import icons
icons.S = 256
from icons import *
import icons as I_
S = 256
yy, xx = np.mgrid[0:S, 0:S].astype(F); X, Y = (xx - S / 2 + .5) / (S / 2), (S / 2 - yy - .5) / (S / 2); RR = np.hypot(X, Y); TH = np.arctan2(Y, X)
I_.X, I_.Y, I_.RR, I_.TH, I_.xx, I_.yy = X, Y, RR, TH, xx, yy
fbm, soft, warp = I_.fbm, I_.soft, I_.warp
edge = smooth(.995, .93, RR)
def g(r, w): return np.exp(-((RR - r) / w) ** 2)
def shock(): m = smooth(.45, .86, RR + .05 * fbm(6, 1)) ** 2.2 * smooth(.97, .88, RR + .03 * fbm(9, 2)) * (.7 + .5 * fbm(14, 3, 2)); return m + g(.88, .02) * .7
def rune():
    m = g(.93, .012) + g(.86, .008) * .8 + g(.62, .01) + g(.3, .008) * .7
    for o in (PI / 2, -PI / 2): t = (TH - o + 7 * PI) % (2 * PI / 3) - PI / 3; m = np.maximum(m, np.exp(-((np.cos(t) * RR - .31) / .008) ** 2) * (RR < .63))
    k = (TH / (2 * PI) * 24) % 1; n = np.floor(TH / (2 * PI) * 24); b = np.sin(n * 12.9) * 43758.5 % 1; band = (np.abs(RR - .74) < .075); m += band * ((np.abs(k - .5) < .05) + (np.abs(k - .5 - (.22 * (b - .5) * 2) * np.sign(RR - .74) * (np.abs(RR - .74) / .075)) < .045)) * .85; return m + soft(m, 5) * .9 + .1 * smooth(.95, .3, RR)
def warn(): r = RR + .012 * fbm(12, 4); return (.34 + .16 * fbm(5, 5) + .2 * smooth(.2, .95, RR)) * smooth(.97, .94, r) + g(.95, .016) * .9 + .35 * smooth(.5, 1, np.cos(TH * 12)) * smooth(.62, .92, RR) * (RR < .95)
def swirl(): m = np.clip(.5 + .5 * np.sin(TH * 3 + RR * 9), 0, 1) ** 2.4 * smooth(1, .6, RR) * smooth(.0, .3, RR); return warp(m, .03, 5, 2) * 1.2
def burst(): a = np.abs(((TH * 11 / 6.283) % 1) * 2 - 1); r = .45 + .5 * a ** 1.5 * (.7 + .5 * np.sin(TH * 5 + 1)) + .06 * fbm(6, 3); m = smooth(r, r * .3, RR); return m + np.exp(-(RR / .3) ** 2)
def slash(): d = np.hypot(X, Y + .1) - .74; a = np.arctan2(Y + .1, X); m = np.exp(-np.where(d > 0, d / .02, -d / (.03 + .3 * smooth(2.7, 1.2, a)))) * smooth(.1, .5, a) * smooth(3.0, 2.0, a); return m * (.8 + .5 * fbm(12, 2, 2)) + soft(m, 6) * .4
def select():
    m = g(.8, .02) * .9 + g(.7, .008) * .5; t = (TH + PI / 4) % (PI / 2) - PI / 4; u, v = RR * np.cos(t), RR * np.sin(t); tri = (np.abs(v) < (u - .62) * .62) & (u < .84) & (u > .62); m = m * (np.abs(t) > .2) + soft(tri, 1.2) * 1.05; return m + soft(m, 7) * .7
def smoke(): return smooth(.95, .15, RR + .22 * fbm(3, 8, 5)) * (.62 + .5 * fbm(5, 9, 5))
def flame(): c, a = I_.FX['flame'](0xffffff, 3, -.92, .7, 1.75); q = soft(a, 13); return a * (.12 + 1.05 * q ** 2.2) * (1.05 - .55 * smooth(-.6, .9, Y))
def frost():
    m = np.zeros((S, S), F)
    for i in range(6):
        c, s = math.cos(i * PI / 3), math.sin(i * PI / 3); u, v = X * c + Y * s, -X * s + Y * c; m = np.maximum(m, np.exp(-(v / .018) ** 2) * smooth(.95, .8, u) * (u > 0))
        for r, l in ((.3, .22), (.5, .26), (.7, .18)):
            for q in (1, -1): w = u - r - np.abs(v) * .7; m = np.maximum(m, np.exp(-(w / .016) ** 2) * (v * q > 0) * smooth(l, l * .6, np.abs(v)) * (u > 0))
    return m + soft(m, 6) * .8 + smooth(.98, .7, RR) * .16 * (1 + fbm(9, 2))
def glint(): a, b = np.abs(X), np.abs(Y); return np.clip(.9 - (np.sqrt(a) + np.sqrt(b)) * .92, 0, 1) * 2.4 + np.exp(-(RR / .16) ** 2)
def cracks():
    r = np.random.default_rng(6); im = np.zeros((S, S), F)
    def run(p, a, l, w):
        while l > 0 and w > .4: q = p + np.array([math.cos(a), math.sin(a)]) * 11; cv2.line(im, tuple(int(v * 8) for v in p), tuple(int(v * 8) for v in q), 1., max(1, int(w)), cv2.LINE_AA, 3); r.random() < .16 and run(q, a + (r.random() - .5) * 2, l * .5, w * .6); p = q; a += (r.random() - .5) * .8; l -= 11; w *= .92
    [run(np.array([S / 2., S / 2.]), i / 11 * 2 * PI + r.random() * .4, 92 + 24 * r.random(), 6) for i in range(11)]; return im + soft(im, 5) * 1.0 + np.exp(-(RR / .2) ** 2) * .5
def thorns(): t = (TH / (2 * PI) * 20) % 1 - .5; h = .6 + .36 * (1 - np.abs(t) * 2) ** 1.4; m = ((RR > .5) & (RR < h)).astype(F); return soft(m, 1) * (.55 + .6 * smooth(.5, .95, RR)) + g(.54, .03) * .6
def glow(): return np.exp(-(RR / .42) ** 2)
def rays(): return (.5 + .5 * np.cos(TH * 14 + 1.4 * np.sin(TH * 3))) ** 3 * smooth(1, .1, RR) * .8 + np.exp(-(RR / .3) ** 2)
def bubbles():
    r = np.random.default_rng(3); m = smooth(.98, .3, RR + .14 * fbm(4, 4)) * (.3 + .28 * fbm(5, 5))
    for _ in range(26): a, q, z = r.random() * 6.28, r.random() ** .6 * .82, .04 + .07 * r.random(); d = np.hypot(X - q * math.cos(a), Y - q * math.sin(a)); m = np.maximum(m, np.exp(-((d - z) / .012) ** 2) * .8 + (d < z) * .28)
    return m
NAMES = ['shock', 'rune', 'warn', 'swirl', 'burst', 'slash', 'select', 'smoke', 'flame', 'frost', 'glint', 'cracks', 'thorns', 'glow', 'rays', 'bubbles']
G_ = globals(); cells = [np.clip(G_[n]() * edge, 0, 1).astype(F) for n in NAMES]
at = np.vstack([np.hstack(cells[i:i + 4]) for i in range(0, 16, 4)]); im = (at * 255 + .5).astype(np.uint8)
cv2.imwrite(os.path.join(ROOT, 'public', 'textures', 'fx_atlas.webp'), cv2.merge([im, im, im]), [cv2.IMWRITE_WEBP_QUALITY, 82]); cv2.imwrite('/tmp/fx.jpg', im); print(os.path.getsize(os.path.join(ROOT, 'public', 'textures', 'fx_atlas.webp')) // 1024, 'kB')
