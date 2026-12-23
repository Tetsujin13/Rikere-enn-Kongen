"""The frames round everything: brass, iron and leather from the same bench as
the figures. Writes src/assets/ui/*.webp (nine-slice where noted in frames.css).

  python3 scripts/forge/ui.py [names…]
"""
from icons import *
from PIL import Image
frame_ = frame
DST = os.path.join(ROOT, 'src', 'assets', 'ui')
def plain(s, W, H, unit, ss=2, warm=1.0, bright=1.0):
    """Straight from the front; `unit` pixels to one unit of clay. Transparent where there is nothing."""
    P, A = s.arrays(); w, h_ = W * ss, H * ss; h = 1 / (unit * ss); u = P['op'] == 0; z0, z1 = float(P['lo'][u, 2].min()), float(P['hi'][u, 2].max()); z0 = max(z0, z1 - .5); nz = int((z1 - z0) / h) + 6; o = np.array([-w / 2 * h, -h_ / 2 * h, z0 - 2 * h], F); step = max(1, int(np.ceil(w * h_ * nz / 9e7))); hz = h
    # In slabs, so wide things fit in memory.
    top = np.full((h_, w), -1); val = np.zeros((h_, w, 2), F); slab = max(8, int(6e7 // (w * h_)))
    for a in range(0, nz, slab - 1):
        g = np.empty((min(slab, nz - a + 1), h_, w), F); oo = o + F([0, 0, a * hz]); L.grid(ptr(P), len(P), ptr(A), ptr(oo), ctypes.c_float(h), w, h_, g.shape[0], ptr(g)); inside = g[:-1] < 0; hit = inside.any(0); t = inside.shape[0] - 1 - inside[::-1].argmax(0); ys, xs = np.where(hit); top[ys, xs] = a + t[ys, xs]; val[ys, xs, 0] = g[t[ys, xs], ys, xs]; val[ys, xs, 1] = g[t[ys, xs] + 1, ys, xs]
    ys, xs = np.where(top >= 0); a, b = val[ys, xs, 0], val[ys, xs, 1]; t = np.clip(a / (a - b + 1e-9), 0, 1); p = np.ascontiguousarray(np.stack([o[0] + xs * h, o[1] + ys * h, o[2] + (top[ys, xs] + t) * hz], 1).astype(F)); nr = np.zeros_like(p); L.settle(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(nr), ctypes.c_float(h), 1); nr = np.ascontiguousarray(nr / (np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9), F); raw = np.empty((len(p), 12), F)
    L.bake(ptr(P), len(P), ptr(A), len(p), ptr(p), ptr(nr), ptr(raw)); col = paint(raw, p - F([0, -h_ / 2 * h, 0]), {'height': h_ * h * 1.6}); key = np.clip(nr @ F(np.array([-.42, .66, .62])), 0, 1); hv = F(np.array([-.32, .55, 1.0]) / np.linalg.norm([-.32, .55, 1.0])); sp = np.clip(nr @ hv, 0, 1) ** 22 * (.08 + .6 * raw[:, 3]); gl = raw[:, 4:5]; lit = (col * (.5 + .8 * key)[:, None] + sp[:, None] * F([1, .92, .74])) * bright; col = np.clip(lit * (1 - gl) + col * 1.1 * gl, 0, 1); im = np.zeros((h_, w, 4), F); im[h_ - 1 - ys, xs, :3] = col; im[h_ - 1 - ys, xs, 3] = 1; im[..., :3] *= im[..., 3:]; im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA); im[..., :3] /= np.maximum(im[..., 3:], 1e-3); return im
def shade(im, r=6, dy=4, k=.7):
    a = cv2.GaussianBlur(im[..., 3], (0, 0), r); a = np.clip(np.roll(a, dy, 0) * 1.3, 0, 1) * k; o = im[..., 3] + a * (1 - im[..., 3]); return np.dstack([im[..., :3] * (im[..., 3] / np.maximum(o, 1e-3))[..., None], o])
def save(n, im, q=88): os.makedirs(DST, exist_ok=True); Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(DST, n + '.webp'), quality=q, method=6); print(n, im.shape[1], 'x', im.shape[0], os.path.getsize(os.path.join(DST, n + '.webp')) // 1024, 'kB', flush=True)
def bar_(s, a, b, r, c, **o): s.cyl(a, b, r, r, c, rnd=min(r * .5, .02), **o)
def rect(s, hw, hh, r, c, z=0, name='r', **o):
    s.group(name, .004); [bar_(s, (-hw, q * hh, z), (hw, q * hh, z), r, c, **o) for q in (1, -1)]; [bar_(s, (q * hw, -hh, z), (q * hw, hh, z), r, c, **o) for q in (1, -1)]
UI = {}
def ui(f): UI[f.__name__] = f; return f
def corner(s, hw, hh, k, c, gem, flour=True):
    for sx in (1, -1):
        for sy in (1, -1):
            b = s.base; s.base = T((sx * hw, sy * hh, 0), np.diag([sx, sy, 1.])); s.group('k', .012 * k); s.ell((0, 0, .03), (.115 * k, .115 * k, .08), c, metal=1)
            if flour: s.tube([(-.05 * k, .02 * k, .03), (-.2 * k, .07 * k, .04), (-.33 * k, .0, .04), (-.27 * k, -.06 * k, .05)], [.045 * k, .036 * k, .024 * k, .02 * k], c, metal=1); s.tube([(.02 * k, -.05 * k, .03), (.07 * k, -.2 * k, .04), (.0, -.33 * k, .04), (-.06 * k, -.27 * k, .05)], [.045 * k, .036 * k, .024 * k, .02 * k], c, metal=1); s.cone((.03 * k, .03 * k, .02), (.15 * k, .15 * k, .0), .05 * k, .004, c, metal=1)
            s.group('kg', 0); s.ell((0, 0, .09), (.062 * k, .062 * k, .045 * k), gem, glow=.55); s.group('kr', 0); s.torus((0, 0, .08), .07 * k, .016 * k, tone(c, 1.2), R=rot(PI / 2), metal=1); s.base = b
@ui
def frame(): # nine-slice, 64 px corners of 256
    s = solo(Ic()); rect(s, .86, .86, .05, (0x5a3f20, 0xc9964a), metal=1, relief=DENT); rect(s, .77, .77, .028, 0x3a3038, z=-.02, name='i', metal=1); rect(s, .925, .925, .024, 0x4a3420, z=-.02, name='o', metal=1); corner(s, .86, .86, .8, 0xd8a650, 0xe03828); save('frame', shade(plain(s, 256, 256, 128), 5, 3, .55))
@ui
def thin(): # nine-slice, 24 px corners of 96: lists, tooltips, slots in menus
    s = solo(Ic()); rect(s, .84, .84, .07, (0x5a3f20, 0xb8863e), metal=1, relief=DENT); [s.group('b', 0) or s.ell((x * .84, y * .84, .05), .12, 0xd8a650, metal=1) for x in (1, -1) for y in (1, -1)]; save('thin', plain(s, 96, 96, 48))
@ui
def button(): # nine-slice, 32 px corners of 192 × 80
    for n, face in (('button', (0x5a1418, 0xa02c28)), ('button_on', (0x7c2018, 0xd8503a)), ('button_dim', (0x2a2628, 0x544c4c))):
        s = solo(Ic()); s.group('f', 0); s.box((0, 0, -.08), (1.12, .42, .1), face, r=.05, relief=(1, .006, 9)); rect(s, 1.13, .42, .055, (0x6a4a22, 0xd8a24a), metal=1, relief=DENT, name='q'); [s.group('b', 0) or s.ell((x * 1.13, y * .42, .05), .085, 0xe8b85c, metal=1) for x in (1, -1) for y in (1, -1)]; save(n, plain(s, 192, 80, 76))
@ui
def slot(): # one place on the action bar, 128 px, open in the middle
    s = solo(Ic()); rect(s, .82, .82, .1, (0x3a3440, 0x7a7488), metal=1, relief=DENT); rect(s, .7, .7, .035, 0xc08c40, z=.05, name='i', metal=1); [s.group('b', 0) or s.ell((x * .83, y * .83, .07), .1, 0xc99a4c, metal=1) for x in (1, -1) for y in (1, -1)]; save('slot', plain(s, 128, 128, 66))
@ui
def ring(): # round a face, 192 px
    s = solo(Ic()); s.group('r', .01); s.torus((0, 0, 0), .74, .1, (0x7a5426, 0xd8a24a), R=rot(PI / 2), metal=1, relief=DENT); s.torus((0, 0, .06), .66, .03, 0x3a3038, R=rot(PI / 2), metal=1); s.torus((0, 0, .06), .82, .025, 0xf0c468, R=rot(PI / 2), metal=1)
    [s.group('s%d' % i, .02) or s.tube([(math.sin(a) * .78, math.cos(a) * .78, .04), (math.sin(a) * .93, math.cos(a) * .93, .05), (math.sin(a + .14) * 1.0, math.cos(a + .14) * 1.0, .0)], [.07, .05, .005], 0xd8a24a, metal=1) for i, a in enumerate((-2.4, -1.57, -.74, .74, 1.57, 2.4))]; s.group('g', 0); s.ell((0, .78, .1), (.1, .1, .07), 0xe03828, glow=.55); s.torus((0, .78, .09), .11, .026, 0xf0c468, R=rot(PI / 2), metal=1); save('ring', shade(plain(s, 192, 192, 92), 4, 3, .5))
@ui
def orb(): # the housing of a life or power globe, 320 px, open in the middle
    s = solo(Ic()); s.group('r', .02); s.torus((0, 0, 0), .72, .085, (0x4a3a34, 0x9a7a54), R=rot(PI / 2), metal=1, relief=DENT); s.torus((0, 0, .07), .655, .03, 0xe0ac54, R=rot(PI / 2), metal=1); s.torus((0, 0, .04), .8, .028, 0xd8a24a, R=rot(PI / 2), metal=1)
    for q in (1, -1): # two horned heads hold it
        s.group('c%d' % q, .03); s.tube([(q * .28, -.86, .1), (q * .62, -.72, .16), (q * .84, -.34, .16), (q * .83, .1, .13), (q * .66, .42, .15)], [.17, .15, .12, .09, .05], (0x5a4438, 0xa8824e), metal=1, relief=DENT, n=6); [s.torus(p_, r_, .016, 0xe0ac54, R=frame_(d_), metal=1) for p_, r_, d_ in (((q * .8, -.42, .16), .142, (.3 * q, 1, 0)), ((q * .845, -.1, .145), .118, (0, 1, 0)), ((q * .8, .18, .14), .092, (-.2 * q, 1, 0)))]; s.group('h%d' % q, .03); s.ell((q * .6, .5, .2), (.13, .11, .12), 0xb88c50, metal=1); s.cone((q * .56, .46, .24), (q * .4, .4, .3), .085, .05, 0xb88c50, metal=1); s.tube([(q * .67, .56, .16), (q * .84, .72, .14), (q * .8, .92, .16)], [.055, .04, .004], 0xe8d8a8); s.tube([(q * .58, .6, .16), (q * .62, .78, .12), (q * .52, .9, .14)], [.045, .032, .004], 0xe8d8a8); s.group('e%d' % q, 0); s.ell((q * .55, .54, .3), .032, 0xff5a20, glow=1)
        [s.group('sp%d' % q, 0) or s.cone((q * .9 * math.cos(a), .9 * math.sin(a), .12), (q * 1.06 * math.cos(a), 1.06 * math.sin(a), .06), .05, .004, 0xd8a24a, metal=1) for a in (-.62, -.34, -.06)]
    s.group('m', .03); s.ell((0, -.84, .2), (.2, .15, .14), 0xc89a50, metal=1); s.group('mg', 0); s.ell((0, -.83, .33), (.09, .075, .05), 0xe03828, glow=.6); s.torus((0, -.83, .31), .095, .024, 0xf0c468, R=rot(PI / 2), metal=1); save('orb', shade(plain(s, 320, 320, 146), 6, 5, .6))
@ui
def plank(): # nine-slice, 40 px corners of 240 × 104: what the bar stands on
    s = solo(Ic()); s.group('f', 0); s.box((0, 0, -.1), (1.42, .54, .12), (0x2a2024, 0x4a3c3e), r=.04, relief=(1, .012, 5)); rect(s, 1.42, .56, .065, (0x5a4020, 0xb8863e), metal=1, relief=DENT, name='q'); rect(s, 1.31, .45, .02, 0x8a6430, z=.01, name='i', metal=1); [s.group('b', 0) or (s.ell((x * 1.42, y * .56, .06), .105, 0xd8a650, metal=1)) for x in (1, -1) for y in (1, -1)]; save('plank', shade(plain(s, 240, 104, 78), 4, 3, .5))
@ui
def housing(): # nine-slice, 20 px corners of 160 × 48: health and cast bars, open in the middle
    s = solo(Ic()); rect(s, 1.46, .38, .075, (0x4a3a34, 0xb08444), metal=1, relief=DENT); rect(s, 1.37, .29, .02, 0x1c161a, z=.0, name='i'); [s.group('b', .01) or (s.ell((x * 1.46, 0, .05), (.1, .22, .1), 0xd8a650, metal=1)) for x in (1, -1)]; save('housing', plain(s, 160, 48, 52))
@ui
def cards(): # the cards of a run, 280 × 400, one per rarity; the window for the picture is open
    for n, c, g, k in (('vanlig', (0x4a4448, 0x9a94a0), 0x8c8894, 0), ('sjelden', (0x1c3f78, 0x5a9ae8), 0x50b0ff, 1), ('episk', (0x48207c, 0xb070f0), 0xc878ff, 2), ('legende', (0x7a4a10, 0xffc04a), 0xff7a20, 3)):
        s = solo(Ic()); s.group('f', 0); s.box((0, 0, -.12), (.9, 1.32, .1), (0x1e1618, 0x3a2c30), r=.06, relief=(1, .014, 4)); rect(s, .9, 1.32, .06, c, metal=1, relief=DENT, name='q'); rect(s, .81, 1.23, .02, 0xc9964a, z=.0, name='i', metal=1); corner(s, .9, 1.32, .72 + .12 * k, 0xd8a650, g, flour=k > 0)
        # A round window near the top.
        s.group('w', .01); s.torus((0, .56, .02), .47, .065, c, R=rot(PI / 2), metal=1, relief=DENT); s.torus((0, .56, .08), .41, .024, 0xf0c468, R=rot(PI / 2), metal=1); [s.cut(s.cyl, (0, .56, -.4), (0, .56, .4), .4, c=0x100c10, on=a) for a in ('f',)]
        if k > 0: [s.group('wg', .01) or s.cone((q * .5, .56, .06), (q * (.74 + .03 * k), .56 + .08 * k * 0, .04), .055, .004, 0xd8a650, metal=1) for q in (1, -1)]
        if k > 1: [s.group('wt', .01) or s.tube([(q * .1, 1.05, .08), (q * .28, 1.14, .1), (q * .4, 1.05, .08)], [.04, .035, .01], 0xe0ac54, metal=1) for q in (1, -1)]; s.group('wx', 0); s.ell((0, 1.06, .12), (.08, .08, .06), g, glow=.7)
        s.group('l', 0); s.box((0, -.06, .0), (.62, .012, .02), 0xc9964a, metal=1); save('card_' + n, shade(plain(s, 280, 400, 134), 5, 4, .55), 86)
@ui
def leather(): # a dark hide that tiles
    n = 256; r = np.random.default_rng(4); f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2
    def nz(p, lo): a = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) / (f + lo) ** p).real; return (a - a.mean()) / a.std()
    big, fine = nz(1.1, 2e-4), nz(.55, 2e-3); h = big * .5 + fine * .5; gx, gy = np.roll(h, 1, 1) - h, np.roll(h, 1, 0) - h; l = 1 + .5 * gx + .7 * gy + .06 * big; c = rgb(0x2a2024) * l[..., None].astype(F) + F([.012, .004, 0]) * big[..., None]; save('leather', c, 78)
    big, fine = nz(1.2, 2e-4), nz(.5, 3e-3); h = big * .4 + fine * .4; l = 1 + .1 * (np.roll(h, 1, 1) - h) + .16 * (np.roll(h, 1, 0) - h) + .035 * big; save('parchment', rgb(0xd8c49a) * l[..., None].astype(F) + F([.012, 0, -.02]) * big[..., None], 78)
@ui
def cursors(): # 40 px, the point in the upper left corner
    from icons import solo as _s
    s = solo(Ic()); s.group('p', 0); s.plate([(-.86, .86), (.5, .28), (.02, .06), (-.24, -.52)], .09, c=(0xa86a28, 0xf4cc70), edge=.16, metal=1, rnd=.01); s.group('t', .01); s.tube([(-.1, .12, -.03), (.3, -.28, -.02), (.62, -.62, 0)], [.1, .1, .07], (0x4a3a34, 0x8a6a4a), metal=1); s.group('g', 0); s.ell((.02, .02, .1), .09, 0xe03828, glow=.5); save('cursor', plain(s, 40, 40, 21, ss=5), 92)
    s = solo(Ic()); held(s, sword, SI, G, az=.785, pos=(.42, -.42, 0), ay=EDGE, l=1.42, w=.12, guard=.24, gem=RED); save('cursor_sword', plain(s, 40, 40, 21, ss=5), 92)
if __name__ == '__main__':
    for k, f in UI.items():
        if len(sys.argv) < 2 or k in sys.argv[1:]: f()
