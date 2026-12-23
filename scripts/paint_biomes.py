"""The surfaces of the six newer places, painted with the tools in paint_textures.py.

    python3 scripts/paint_biomes.py [name ...]
"""
import sys
from paint_textures import *
import paint_textures as P

def crag(name, seed, cols, shadow, light, n=25, moss=None, aspect=.85, tilt=.75, crack=10, grain=.16, strata=0, k=None, extra=None):
    """Broken rock: big slanted faces with bright chipped edges."""
    idm, d, U, V = cells_voronoi(seed, n, 30, 1, aspect); r = np.random.default_rng(seed + 50); a = r.random(idm.max() + 1) * 6.283; tx, ty = np.cos(a)[idm] * tilt, np.sin(a)[idm] * tilt * .7 - .25
    i2, d2, _, _ = cells_voronoi(seed + 7, n * 5, 18, 0, aspect); b2 = np.random.default_rng(seed + 51).random(i2.max() + 1) * 6.283
    face = (U - .5) * tx + (V - .5) * ty; f2 = np.cos(b2)[i2] * (XX % 64) / 64 * .0 + per_cell(i2, seed + 8, -.5, .5) * .16
    h = .45 + face * .5 + f2 * smooth(0, 10, d2) + per_cell(idm, seed + 9, -.12, .12) - smooth(9, -2, d) * .3 + (noise(seed + 10, 10, 160, .9) - .5) * grain - cracks(seed + 11, crack, 2.4) * .25
    if strata: h += .07 * np.sin((YY / S + .05 * noise(seed + 12, 3, 12)) * 6.283 * strata)
    h = (h - h.min()) / (h.max() - h.min()); base = palette(idm, seed + 13, cols); base = mix(base, rgb(shadow)[None, None] * 1.9, noise(seed + 14, 3, 12) * .35); base = base * (.92 + .3 * (f2 + .1))[..., None]
    c = paint(h, base, rgb(shadow), rgb(light), {**dict(hi=.5, lo=.55, edge=.75, light=.8), **(k or {})})
    if moss: m = smooth(.5, .74, noise(seed + 15, 3, 30) * .8 + smooth(12, -3, d) * .25); tx_ = noise(seed + 16, 50, 260, .4); c = mix(c, rgb(moss)[None, None] * (.55 + .9 * tx_[..., None]), m * .88); h = h + m * tx_ * .08
    if extra is not None: c, h = extra(c, h, idm, d)
    save(name, brush(c, 8, 18, .4), h)
def strokes(seed, n, l, w, cols, base, ang=-1.57, spread=.7, layers=4, curl=.4):
    """Thousands of small tapering strokes, dark ones first: grass, moss, fur, kelp."""
    im = np.zeros((S, S, 3), np.float32); im[:] = rgb(base); H = np.zeros((S, S), np.float32); r = np.random.default_rng(seed); cols = [rgb(c) for c in cols]
    for L_ in range(layers):
        t = (L_ + 1) / layers
        for _ in range(n // layers):
            x, y = r.random(2) * S; a = ang + (r.random() - .5) * 2 * spread; ll = l * (.6 + .8 * r.random()); c = cols[r.integers(len(cols))] * (.45 + .65 * t) * (.88 + .24 * r.random()); b = (r.random() - .5) * curl; p = [(x, y)]
            for i in range(3): p.append((p[-1][0] + np.cos(a) * ll / 3, p[-1][1] + np.sin(a) * ll / 3)); a += b
            for ox in (-S, 0, S):
                if not -l < x + ox < S + l: continue
                for oy in (-S, 0, S):
                    if not -l < y + oy < S + l: continue
                    for i in range(3):
                        q0, q1 = (int(p[i][0] + ox), int(p[i][1] + oy)), (int(p[i + 1][0] + ox), int(p[i + 1][1] + oy)); ww = max(1, int(round(w * (1 - i * .3)))); cv2.line(im, q0, q1, [float(z) for z in c * (1 + .12 * i)], ww, cv2.LINE_AA); cv2.line(H, q0, q1, float(t * (.6 + .2 * i)), ww, cv2.LINE_AA)
    return im, H
def pebbles(c, h, seed, n, cols, amount, shadow, light):
    idm, d, _, _ = cells_voronoi(seed, n, 9, 5); pick = per_cell(idm, seed + 1, 0, 1); st = (pick < amount) * smooth(-2, 9, d + (pick - amount) * 25); hp = st * .5; hh = h * (1 - st * .6) + hp
    pc = paint(hh, palette(idm, seed + 2, cols), rgb(shadow), rgb(light), dict(hi=.4)); return mix(c, pc, np.clip(st * 1.4, 0, 1)), hh

def T_sol_vault(): blocks('sol_vault', 180, cells_rows(180, 8, 5, 4, 4, .12), ['#b8a284', '#a8927a', '#c8b494', '#9c8878'], None, '#43324c', '#ffeccb', bevel=9, rough=.16, crack=8, grime='#5a4a4c')
# ---- Lysgrotta
def T_grotte_wall(): crag('grotte_wall', 1000, ['#4a6a80', '#54788c', '#3f5a74', '#607f8c', '#4c5c7c'], '#141a38', '#c8f4f0', moss='#2f8a80')
def T_grotte_floor():
    n = noise(1020, 3, 20); h = n * .3 + noise(1021, 12, 140, .8) * .14 - cracks(1022, 12) * .2; base = mix(rgb('#4a5c6c')[None, None], rgb('#667c84')[None, None], n); base = mix(base, rgb('#3a4662')[None, None], noise(1023, 2, 8) * .6); c = paint(h, base, rgb('#161a34'), rgb('#c0ece8'), dict(hi=.4)); c, h = pebbles(c, h, 1024, 144, ['#6c8490', '#5a7084', '#86989a'], .3, '#161a34', '#d8fff4'); m = smooth(.6, .8, noise(1025, 3, 30)); t = noise(1026, 50, 260, .4); c = mix(c, rgb('#2f9484')[None, None] * (.5 + t[..., None]), m * .8); save('grotte_floor', brush(c), h)
# ---- Tåkeskogen
def T_skog_grass():
    im, H = strokes(1100, 15000, 44, 5, ['#5a9a2c', '#76b43a', '#8cc84c', '#3f8434', '#a4d05a'], '#234a24', spread=1.0); r = np.random.default_rng(1101); im = im * (.82 + .34 * noise(1102, 2, 8))[..., None]; im = mix(im, im * rgb('#f0d060') * 1.3, noise(1103, 2, 7) * .35)
    for _ in range(46): # small flowers
        x, y = (r.random(2) * (S - 40) + 20).astype(int); c = [rgb(q) for q in ('#fff4d8', '#ffd860', '#e8a0d8')][r.integers(3)]; [cv2.circle(im, (int(x + 6 * np.cos(a)), int(y + 6 * np.sin(a))), 4, [float(z) for z in c], -1, cv2.LINE_AA) for a in np.arange(5) * 1.257]; cv2.circle(im, (int(x), int(y)), 3, (.9, .6, .15), -1, cv2.LINE_AA)
    save('skog_grass', im, H * .5)
def T_skog_dirt():
    n = noise(1120, 4, 50); h = n * .3 + (noise(1121, 30, 240, .5) - .5) * .16; base = mix(rgb('#6a4c30')[None, None], rgb('#94703f')[None, None], n); base = mix(base, rgb('#4e3a30')[None, None], noise(1122, 2, 9) * .55); c = paint(h, base, rgb('#2c1f28'), rgb('#ffe0a4'), dict(hi=.35)); c, h = pebbles(c, h, 1123, 100, ['#9a9284', '#8a8078', '#b0a48c'], .34, '#2c1f2c', '#fff0cc'); r = np.random.default_rng(1124)
    for _ in range(150):
        x, y = r.random(2) * S; a = r.random() * 6.28; k = 9 + 7 * r.random(); pts = np.array([(-1, 0), (-.3, .42), (.5, .3), (1, 0), (.5, -.3), (-.3, -.42)]) * k; R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); q = rgb(['#c8762c', '#d89a34', '#a8542c', '#8a9a3c'][r.integers(4)]) * (.8 + .4 * r.random())
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): p = (pts @ R.T + [x + ox, y + oy]).astype(np.int32); cv2.fillPoly(c, [p + 3], (.16, .1, .1), cv2.LINE_AA); cv2.fillPoly(c, [p], [float(z) for z in q], cv2.LINE_AA)
    save('skog_dirt', brush(c, 6, 14, .6), h)
def T_skog_rock(): crag('skog_rock', 1140, ['#8c8a7c', '#9c9884', '#7a7c78', '#a8a088', '#74746c'], '#2a2a3c', '#fff6d4', moss='#5f8f30')
def T_bark():
    g = noise(1160, 5, 120, .8, stretch=(5, .7)); r2 = np.abs(noise(1161, 4, 40, .9, stretch=(4, .6)) - .5) * 2; h = g * .4 + r2 * .5; base = mix(rgb('#5a4030')[None, None], rgb('#94714c')[None, None], h[..., None].mean(2)); m = smooth(.6, .8, noise(1162, 3, 24)); c = paint(h, base, rgb('#241826'), rgb('#ffe2b0'), dict(hi=.45, edge=.6)); c = mix(c, rgb('#6a9a38')[None, None] * (.6 + .7 * noise(1163, 50, 200, .4)[..., None]), m * .75); save('bark', brush(c), h)
# ---- Solkongens pyramide
GLY = ['sun', 'wave', 'step', 'eye', 'bird', 'spiral', 'reed', 'cup', 'moon', 'gate']
def glyph(im, kind, cx, cy, s, v=1.):
    L = lambda pts, t=.13: cv2.polylines(im, [np.int32([[cx + x * s, cy + y * s] for x, y in pts])], False, v, max(2, int(t * s)), cv2.LINE_AA); C = lambda x, y, r, t=.13: cv2.circle(im, (int(cx + x * s), int(cy + y * s)), int(r * s), v, max(2, int(t * s)) if t > 0 else -1, cv2.LINE_AA)
    if kind == 'sun': C(0, 0, .32); C(0, 0, .1, -1); [L([(np.cos(a) * .5, np.sin(a) * .5), (np.cos(a) * .8, np.sin(a) * .8)]) for a in np.arange(8) * .785]
    if kind == 'wave': [L([(x, y + .14 * np.sin(x * 9)) for x in np.linspace(-.7, .7, 24)]) for y in (-.4, 0, .4)]
    if kind == 'step': L([(-.7, .6), (-.7, .2), (-.3, .2), (-.3, -.2), (.1, -.2), (.1, -.6), (.6, -.6), (.6, .6), (-.7, .6)])
    if kind == 'eye': L([(-.8, 0), (-.3, -.35), (.3, -.35), (.8, 0), (.3, .3), (-.3, .3), (-.8, 0)]); C(0, 0, .16, -1); L([(-.1, .35), (-.2, .75)]); L([(.2, .35), (.55, .7)])
    if kind == 'bird': L([(-.6, -.45), (-.35, -.6), (-.15, -.4), (-.1, 0), (.35, .15), (.75, .1)]); L([(-.15, -.4), (-.4, .1), (-.05, .4), (.35, .15)]); L([(-.05, .4), (-.05, .75), (.15, .75)]); C(-.35, -.45, .05, -1)
    if kind == 'spiral': L([(np.cos(a) * a * .065, np.sin(a) * a * .065) for a in np.linspace(1, 11, 60)])
    if kind == 'reed': [L([(x, .7), (x + .05, -.4)]) for x in (-.4, 0, .4)]; [C(x + .05, -.55, .12, -1) for x in (-.4, 0, .4)]
    if kind == 'cup': L([(-.55, -.5), (-.4, .1), (0, .3), (.4, .1), (.55, -.5), (-.55, -.5)]); L([(0, .3), (0, .65)]); L([(-.35, .68), (.35, .68)])
    if kind == 'moon': L([(.35, -.65), (-.2, -.5), (-.45, 0), (-.2, .5), (.35, .65), (.0, .3), (-.1, 0), (0, -.3), (.35, -.65)])
    if kind == 'gate': L([(-.6, .7), (-.45, -.55), (.45, -.55), (.6, .7)]); L([(-.7, -.68), (.7, -.68)]); L([(-.18, .7), (-.18, .05), (.18, .05), (.18, .7)])
def T_pyr_wall(): blocks('pyr_wall', 1200, cells_rows(1200, [1, .9, 1.1, 1], [2, 3, 2, 3], 6, 4, .22), ['#d8b47c', '#c9a068', '#e2c48c', '#b98f60', '#d0a874'], None, '#5a3648', '#fff2c4', bevel=12, rough=.17, crack=12, grime='#8a5a40')
def T_pyr_trim():
    # A cut frieze: signs between two bands, remains of paint in the cuts.
    g = np.zeros((S, S), np.float32); r = np.random.default_rng(1220); col = np.zeros((S, S, 3), np.float32); col[:] = rgb('#2f8f96')
    for j in range(2):
        for i in range(4): cx, cy = (i + .5) * S / 4, (j + .5) * S / 2; one = np.zeros_like(g); glyph(one, GLY[(i * 3 + j * 5 + 1) % len(GLY)], cx, cy, 92); g = np.maximum(g, one); col[one > .2] = rgb(['#2f8f96', '#c0502c', '#2c5aa8', '#e0a830'][(i + j * 2) % 4])
    y = (YY % (S / 2)); bnd = np.exp(-((np.minimum(y, S / 2 - y) - 46) / 7) ** 2); tri = (np.abs(((XX / S * 16) % 1) - .5) * 2 * 26 > np.abs(np.minimum(y, S / 2 - y) - 20) + 4) * 1.; g = cv2.GaussianBlur(g, (0, 0), 1.6); jt = smooth(5, 1, np.minimum(y, S / 2 - y)) + smooth(4, 1, np.abs((XX + (YY // (S / 2)) * 200) % (S / 2) - 6))
    h = .6 - g * .32 - bnd * .28 - tri * .14 - np.clip(jt, 0, 1) * .4 + (noise(1221, 10, 140, .8) - .5) * .14 - cracks(1222, 7) * .3; base = mix(rgb('#d8b47c')[None, None], rgb('#c49a64')[None, None], noise(1223, 3, 20)); base = mix(base, col, np.clip(g * 1.1, 0, 1) * (.45 + .5 * smooth(.3, .6, noise(1224, 5, 40)))); base = mix(base, rgb('#2f8f96')[None, None], tri * .5 * smooth(.35, .6, noise(1225, 5, 30)))
    save('pyr_trim', brush(paint(h, base, rgb('#5a3648'), rgb('#fff2c4')), 5, 14, .5), h)
def T_pyr_floor(): blocks('pyr_floor', 1240, cells_rows(1240, 3, [3, 2, 3], 6, 5, .25), ['#c8a470', '#b89060', '#d6b680', '#a88460'], None, '#5a3648', '#ffeebc', bevel=10, rough=.16, crack=14, grime='#9a6a48', k=dict(hi=.32, edge=.5))
def T_pyr_sand():
    w = noise(1260, 2, 10); rip = np.sin((YY + 90 * w + 14 * np.sin(XX / S * 6.283 * 3)) / S * 6.283 * 22); h = .5 + rip * .1 + w * .3 + (noise(1261, 80, 400, .2) - .5) * .06; base = mix(rgb('#d8a860')[None, None], rgb('#f0cc84')[None, None], w); save('pyr_sand', brush(paint(h, base, rgb('#8a4c48'), rgb('#fff4c8'), dict(hi=.35, lo=.35, edge=.3)), 5, 12, .5), h)
def T_pyr_stone(): smoothstone('pyr_stone', 1280, ['#cfa870', '#e6c68c', '#b98f68'], '#5a3648', '#fff4cc')
# ---- Det druknede palasset
def T_hav_wall(): blocks('hav_wall', 1300, cells_rows(1300, [1, .85, 1.1, .9], [3, 2, 3, 3], 8, 5, .3), ['#5f9a9c', '#4e868e', '#72aaa4', '#58808e', '#7aa49a'], None, '#142a44', '#d8fff0', bevel=14, rough=.18, crack=12, moss='#3a7a4c', grime='#2f5a66')
def T_hav_trim():
    # Rows of scallop shells.
    n = 6; c0 = S / n; row = np.floor(YY / c0); X = (XX + (row % 2) * c0 / 2) % c0 - c0 / 2; Y = YY % c0; q = np.hypot(X, Y - c0 * .02); a = np.arctan2(X, Y + 1); fan = np.abs(np.sin(a * 6)); ins = smooth(c0 * .56, c0 * .5, q) ; h = .35 + ins * (.3 + fan * .16 - q / c0 * .1) + (noise(1321, 10, 120, .8) - .5) * .12 - cracks(1322, 5) * .2
    base = mix(rgb('#6aa8a4')[None, None], rgb('#e8d4b8')[None, None], ins * (.3 + .35 * noise(1323, 3, 20))); save('hav_trim', brush(paint(h, base, rgb('#142a44'), rgb('#eafff4'))), h)
def T_hav_floor():
    # Mosaic: little tiles in rings, some missing, sand in between.
    cx, cy = S / 2, S / 2; dx, dy = XX - cx, YY - cy; q = np.hypot(dx, dy); a = np.arctan2(dy, dx) / 6.2832 + .5; ring = np.floor(q / 30); nn = np.maximum(6, np.round(ring * 6.283)); cell = np.floor(a * nn); d = np.minimum(np.minimum(q % 30, 30 - q % 30), np.minimum((a * nn) % 1, 1 - (a * nn) % 1) * 30 * 1.0); sq = q > S * .47
    gx, gy = np.floor(XX / 32), np.floor(YY / 32); d = np.where(sq, np.minimum(np.minimum(XX % 32, 32 - XX % 32), np.minimum(YY % 32, 32 - YY % 32)), d); idm = np.where(sq, (gx * 57 + gy * 131 + 7919) % 997, (ring * 211 + cell * 17) % 997).astype(np.int32); r = np.random.default_rng(1340); jit = r.random(1000)[idm]
    ang = a * 6.2832; col = np.zeros((S, S, 3), np.float32); star = np.cos(ang * 8) * 70 + S * .2; col[:] = rgb('#2f7f94'); col[q < star] = rgb('#f0dcb0'); col[q < S * .1] = rgb('#d8744c'); col[(q > S * .33) & (q < S * .37)] = rgb('#e0b45c'); col[(q > S * .4)] = rgb('#4aa0a0'); col[sq] = rgb('#3a8a98'); col[sq & ((gx + gy) % 2 == 0)] = rgb('#dfe4cc'); bnd = np.abs(np.minimum(np.minimum(XX, S - XX), np.minimum(YY, S - YY)) - 30) < 16; col[bnd & sq] = rgb('#c8603c')
    miss = smooth(.62, .72, noise(1341, 3, 30) * .8 + jit * .22); t = smooth(1, 4.5, d) * (1 - miss); h = t * (.4 + jit * .16) + noise(1342, 30, 200, .5) * .1; base = mix(np.broadcast_to(rgb('#b8a884'), (S, S, 3)).astype(np.float32) * (.8 + .3 * noise(1343, 5, 60)[..., None]), col * (.8 + .36 * jit)[..., None], np.clip(t * 1.3, 0, 1)); base = mix(base, rgb('#3a7a5c')[None, None], smooth(.62, .85, noise(1344, 3, 26)) * .55); save('hav_floor', brush(paint(h, base, rgb('#123040'), rgb('#e8fff4'), dict(hi=.35)), 4, 12, .6), h)
def T_hav_sand():
    w = noise(1360, 2, 10); rip = np.sin((XX * .3 + YY + 110 * w) / S * 6.283 * 18); h = .5 + rip * .1 + w * .3 + (noise(1361, 80, 400, .2) - .5) * .08; base = mix(rgb('#a89c7c')[None, None], rgb('#d8cca0')[None, None], w); c = paint(h, base, rgb('#2c4a60'), rgb('#f4ffe4'), dict(hi=.35, lo=.35)); c, h = pebbles(c, h, 1362, 196, ['#e8d8c0', '#d8a890', '#8ab0b0'], .12, '#2c4a60', '#ffffff'); save('hav_sand', brush(c, 5, 12, .5), h)
def T_hav_stone(): smoothstone('hav_stone', 1380, ['#6aa4a0', '#a0ccbc', '#4f8090'], '#142a44', '#ecfff6')
# ---- Frostborgen
def T_is_wall():
    def inner(c, h, idm, d): v = noise(1401, 3, 60, .8, stretch=(3, .6)); c = mix(c, rgb('#e8fcff')[None, None], smooth(.62, .9, v) * .5); c = mix(c, rgb('#1c5a9a')[None, None], smooth(.4, .1, v) * .4); return c, h
    crag('is_wall', 1400, ['#7ab8dc', '#92cce8', '#649fd0', '#a8dcf0', '#5a8cc4'], '#1c3a78', '#ffffff', tilt=1.1, grain=.06, crack=16, k=dict(hi=.6, edge=.95), extra=inner)
def T_is_snow():
    w = noise(1420, 2, 9); h = w * .5 + noise(1421, 8, 60, 1) * .12 + (noise(1422, 80, 400, .2) - .5) * .05; base = mix(rgb('#c4d8f0')[None, None], rgb('#f4faff')[None, None], w); c = paint(h, base, rgb('#6a88c8'), rgb('#ffffff'), dict(hi=.35, lo=.35, edge=.2)); r = np.random.default_rng(1423); [cv2.circle(c, (int(x), int(y)), 1, (1, 1, 1), -1, cv2.LINE_AA) for x, y in r.random((260, 2)) * S]; save('is_snow', brush(c, 5, 10, .5), h)
def T_is_floor():
    def f(c, h): return c
    idm, d, U, V = cells_voronoi(1440, 25, 16, 5); h = smooth(-3, 10, d) * .5 + per_cell(idm, 1441, -.06, .1) + noise(1442, 6, 60) * .1 - cracks(1443, 26, 1.6) * .16; base = palette(idm, 1444, ['#8cbcdc', '#a4d0e8', '#7aa8d0']); base = mix(base, rgb('#e4f6ff')[None, None], smooth(.55, .8, noise(1445, 3, 40)) * .7); c = paint(h, base, rgb('#24427e'), rgb('#ffffff'), dict(hi=.42, edge=.7)); c = mix(c, rgb('#f4fcff')[None, None], np.clip(cracks(1443, 26, 1.6), 0, 1) * .5); save('is_floor', brush(c), h)
def T_is_stone(): smoothstone('is_stone', 1460, ['#6f86ac', '#94aac8', '#5c6c98'], '#1e2c58', '#f0faff')
# ---- Slaggsmia
def _hot(name, m, size=(512, 512)): im = (np.clip(m, 0, 1) * 255).astype(np.uint8); cv2.imwrite(f'{OUT}/{name}_e.webp', cv2.resize(im, size, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])
def T_lava_wall(): crag('lava_wall', 1500, ['#4a3c44', '#564650', '#3c3440', '#64504e', '#42343c'], '#120a18', '#ffc890', n=36, aspect=.55, strata=0, crack=14)
def T_lava_floor():
    idm, d, U, V = cells_voronoi(1520, 36, 20, 4); h = smooth(-4, 14, d) * .6 + per_cell(idm, 1521, -.1, .12) + (noise(1522, 10, 140, .8) - .5) * .2 - cracks(1523, 10) * .2; hot = smooth(3, -5, d) * smooth(.42, .66, noise(1524, 2, 10)) ; base = palette(idm, 1525, ['#54444a', '#483a44', '#605052', '#6a5450']); c = brush(paint(h, base, rgb('#140a18'), rgb('#ffce98'), dict(hi=.38))); gl = np.clip(blur(hot, 9) * 1.1, 0, 1); c = mix(c, rgb('#ff5a14')[None, None], gl * .5); c = mix(c, rgb('#ffb040')[None, None], hot); save('lava_floor', c, h); _hot('lava_floor', np.clip(hot * 1.1 + gl * .45, 0, 1))
def T_lava_flow():
    n = noise(1540, 3, 30, 1.1); idm, d, _, _ = cells_voronoi(1541, 49, 34, 0, 1); crust = smooth(3, 16, d) * smooth(.3, .6, noise(1542, 3, 14)); c = mix(rgb('#ff6a14')[None, None], rgb('#ffd858')[None, None], smooth(.4, .85, n)); c = mix(c, rgb('#3a1a1c')[None, None] * (.8 + .6 * noise(1543, 14, 120, .8)[..., None]), crust * .92); c = mix(c, rgb('#ff8a24')[None, None], blur((d < 4).astype(np.float32), 5) * .7 * (crust > .1)); save('lava_flow', brush(c, 6, 16), None)
def T_lava_stone(): smoothstone('lava_stone', 1560, ['#54464e', '#6c5a5e', '#443844'], '#140a18', '#ffcc9c')
def T_lava_trim(): # riveted iron over dark stone
    x, y = XX / S, YY / S; h = .4 + (noise(1580, 8, 60) - .5) * .1; base = np.broadcast_to(rgb('#5a4c52'), (S, S, 3)).astype(np.float32) * (.85 + .3 * noise(1581, 4, 30)[..., None]); yy = np.abs((y * 2) % 1 - .5); band = smooth(.2, .19, yy); h = h + band * .16; base = mix(base, rgb('#8a5a3c')[None, None] * (.8 + .4 * noise(1582, 6, 60)[..., None]), band); rx = (x * 8) % 1 - .5; ry = np.minimum(np.abs(yy - .15), 1); rv = smooth(.03, .02, np.hypot(rx / 8, ry / 2)); h = h + rv * .2; base = mix(base, rgb('#c88a50')[None, None], rv); jt = smooth(.006, .002, np.abs(((x * 2 + np.floor(y * 2) * .5) % 1) - .5) / 2); h -= jt * .4; h -= cracks(1583, 5) * .2; save('lava_trim', brush(paint(h, base, rgb('#140a18'), rgb('#ffd4a0'))), h)

EMB = {}
def em(k):
    def w(f): EMB[k] = f; return f
    return w
_old = P.emblem
def emblem2(kind, g, cx, cy, s, col):
    if kind not in EMB: return _old(kind, g, cx, cy, s, col)
    im = np.zeros((S, S // 2), np.float32); Po = lambda pts, v=1.: cv2.fillPoly(im, [np.int32([[cx + x * s, cy + y * s] for x, y in pts])], v, cv2.LINE_AA); C = lambda x, y, r, v=1., t=-1: cv2.circle(im, (int(cx + x * s), int(cy + y * s)), int(r * s), v, int(t if t < 0 else t * s), cv2.LINE_AA); L = lambda pts, t: cv2.polylines(im, [np.int32([[cx + x * s, cy + y * s] for x, y in pts])], False, 1., int(t * s), cv2.LINE_AA); EMB[kind](Po, C, L); return im
P.emblem = emblem2
@em('sopp')
def _(Po, C, L): Po([(np.cos(a) * .9, -.05 + np.sin(a) * .8) for a in np.linspace(np.pi, 2 * np.pi, 24)]); Po([(-.22, -.1), (.22, -.1), (.3, .7), (0, .82), (-.3, .7)]); [C(x, y, r, 0.) for x, y, r in ((-.45, -.35, .13), (.1, -.55, .15), (.52, -.28, .1))]
@em('lauv')
def _(Po, C, L):
    for a in (-.9, 0, .9): R = lambda x, y: (x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)); Po([R(x, y - .1) for x, y in ((0, .1), (.26, -.3), (.2, -.65), (0, -.95), (-.2, -.65), (-.26, -.3))])
    L([(0, -.1), (0, .85)], .1)
@em('soloye')
def _(Po, C, L): C(0, -.25, .36, 1., .1); C(0, -.25, .14); [L([(np.cos(a) * .52, -.25 + np.sin(a) * .52), (np.cos(a) * .85, -.25 + np.sin(a) * .85)], .09) for a in np.arange(12) * .5236]; Po([(-.75, .85), (0, .5), (.75, .85)])
@em('skjell')
def _(Po, C, L): [L([(0, .6), (np.sin(a) * .95, .55 - np.cos(a) * 1.25)], .11) for a in np.linspace(-1, 1, 7)]; Po([(-.25, .55), (.25, .55), (.18, .8), (-.18, .8)]); L([(np.sin(a) * .95, .55 - np.cos(a) * 1.25) for a in np.linspace(-1, 1, 20)], .09)
@em('snofnugg')
def _(Po, C, L):
    for a in np.arange(6) * 1.0472:
        D = lambda r, o=0: (np.cos(a) * r - np.sin(a) * o, np.sin(a) * r + np.cos(a) * o); L([D(0), D(.92)], .09); [L([D(r), D(r + .2, q * .22)], .08) for r in (.4, .62) for q in (1, -1)]
@em('hammer')
def _(Po, C, L): Po([(-.6, -.7), (.6, -.7), (.6, -.25), (-.6, -.25)]); Po([(-.1, -.25), (.1, -.25), (.12, .5), (-.12, .5)]); [Po([(x, .9), (x + .22, .6), (x + .12, .3 - h), (x - .1, .55)]) for x, h in ((-.55, .1), (.42, .1), (-.2, .0), (.12, 0))]
def T_banners2():
    for n, k, a, b, g, sd in (('grotte', 'sopp', '#3a2c6a', '#5a4a9a', '#7af0e0', 1601), ('skog', 'lauv', '#2f5a2c', '#4f8a3a', '#ffd860', 1611), ('pyr', 'soloye', '#1f4a90', '#2f6ab8', '#ffc83c', 1621), ('hav', 'skjell', '#1c5a6a', '#2f8a92', '#ffd8c0', 1631), ('is', 'snofnugg', '#2f4a8a', '#4f74b8', '#e8faff', 1641), ('lava', 'hammer', '#6a1c14', '#9a3420', '#ffa83c', 1651)): banner(n + '_banner', k, a, b, g, sd)
def T_carpets2():
    for name, a, b, gold, sd in (('pyr_carpet', '#2456a0', '#8a2c1c', '#f0b83c', 1701), ('hav_carpet', '#2a7a86', '#1c4a66', '#f0c8a8', 1711), ('is_carpet', '#3a5aa0', '#26386e', '#d8f0ff', 1721), ('lava_carpet', '#8a2a18', '#4a1a18', '#f09a3c', 1731), ('skog_carpet', '#4a7a34', '#5a3f28', '#e8d070', 1741), ('grotte_carpet', '#4a3a8a', '#2a2a5a', '#6ae8d8', 1751)):
        x = XX / S; y = YY / S; e = np.minimum(x, 1 - x); c = np.broadcast_to(rgb(a), (S, S, 3)).copy(); c = np.where((e < .1)[..., None], rgb(b), c); m = np.abs(((y * 3) % 1) - .5) * 2; dia = np.abs(x - .5) * 2.6 + m * .9; z = np.abs(((y * 9) % 1) - .5) * 2
        g = (np.abs(e - .1) < .008) | (np.abs(e - .165) < .006) | (np.abs(e - .132 - .012 * (z - .5)) < .007) | (np.abs(dia - .8) < .03) | (dia < .22) | ((np.abs(dia - .5) < .02)); c = np.where(((dia < .8) & (dia > .5))[..., None], rgb(b) * 1.15, c); c = mix(c, rgb(gold)[None, None], cv2.GaussianBlur(g.astype(np.float32), (0, 0), 1.2)); wv = noise(sd, 90, 400, .2); c = c * (.74 + .42 * wv)[..., None] * (.8 + .34 * noise(sd + 1, 3, 12))[..., None]; save(name, c, None, 82, (512, 512))
if __name__ == '__main__':
    want = sys.argv[1:]
    mine = {k: f for k, f in list(globals().items()) if k.startswith('T_') and f.__module__ == '__main__'}
    for k, f in mine.items():
        if want and k[2:] not in want: continue
        try: f()
        except Exception as e: import traceback; traceback.print_exc(limit=-2)
