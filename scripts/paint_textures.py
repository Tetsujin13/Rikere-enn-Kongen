"""Paints the dungeon textures (all original, made from noise and brush work).

Every surface starts as a height field. Colour then comes in layers, the way a
painter works: a local colour for each stone, cool shadow in the joints, warm
light from the upper left, a bright stroke along worn edges, stains, and last a
filter that turns noise into brush strokes.

    python3 scripts/paint_textures.py [name ...]
"""
import sys, os
import numpy as np, cv2
S = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'textures')
PREVIEW = os.environ.get('PREVIEW')

def rgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], np.float32) / 255
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t, np.float32)
    return a + (b - a) * (t[..., None] if t.ndim == 2 else t)
def blur(a, s):
    a = np.asarray(a, np.float32)
    p = int(s * 3) + 2
    q = cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_WRAP)
    return cv2.GaussianBlur(q, (0, 0), s)[p:-p, p:-p]
def noise(seed, f0, f1=None, slope=1.0, size=S, stretch=(1, 1)):
    """Tileable noise with detail between f0 and f1 waves per tile, 0..1."""
    f1 = f1 or f0 * 16
    r = np.random.default_rng(seed)
    F = np.fft.rfft2(r.standard_normal((size, size)))
    fy = np.fft.fftfreq(size)[:, None] * size * stretch[1]; fx = np.fft.rfftfreq(size)[None] * size * stretch[0]
    f = np.sqrt(fx * fx + fy * fy)
    F *= np.where((f >= f0 * .5) & (f <= f1), 1 / np.maximum(f, f0) ** (slope + 1), 0)
    n = np.fft.irfft2(F, (size, size)); lo, hi = np.percentile(n, [1, 99])
    return np.clip((n - lo) / (hi - lo), 0, 1).astype(np.float32)
YY, XX = np.mgrid[0:S, 0:S].astype(np.float32)

def cells_rows(seed, rows, per, warp=7, gap=5, jitter=.3):
    """Blocks in courses: returns (id, distance to edge in px, u, v inside the block)."""
    r = np.random.default_rng(seed)
    wx = (noise(seed + 1, 5, 40) - .5) * 2 * warp; wy = (noise(seed + 2, 5, 40) - .5) * 2 * warp
    X = (XX + wx) % S; Y = (YY + wy) % S
    if np.isscalar(rows): rows = np.full(rows, S / rows)
    rows = np.asarray(rows, float); rows = rows / rows.sum() * S; top = np.concatenate([[0], np.cumsum(rows)])
    idm = np.zeros((S, S), np.int32); d = np.zeros((S, S), np.float32); U = np.zeros_like(d); V = np.zeros_like(d); k = 1
    for i in range(len(rows)):
        n = per if np.isscalar(per) else per[i % len(per)]
        w = 1 + (r.random(n) - .5) * 2 * jitter; w = w / w.sum() * S; off = r.random() * S
        L = np.concatenate([[0], np.cumsum(w)]); my = (Y >= top[i]) & (Y < top[i + 1])
        xx = (X - off) % S
        for j in range(n):
            m = my & (xx >= L[j]) & (xx < L[j + 1])
            dx = np.minimum(xx - L[j], L[j + 1] - xx)[m]; dy = np.minimum(Y - top[i], top[i + 1] - Y)[m]
            c = 16. # rounded corners
            qx = np.maximum(c - dx, 0); qy = np.maximum(c - dy, 0)
            d[m] = np.where((dx < c) & (dy < c), c - np.sqrt(qx * qx + qy * qy), np.minimum(dx, dy)) - gap
            U[m] = ((xx - L[j]) / w[j])[m]; V[m] = ((Y - top[i]) / rows[i])[m]; idm[m] = k; k += 1
    return idm, d, U, V

def cells_voronoi(seed, n, warp=10, gap=5, aspect=1.0, grid=True):
    r = np.random.default_rng(seed)
    g = int(np.sqrt(n)); pts = []
    for y in range(g):
        for x in range(g): pts.append(((x + .5 + (y % 2) * .5 * grid + (r.random() - .5) * .75) / g * S, (y + .5 + (r.random() - .5) * .75) / g * S))
    P = np.array(pts, np.float32)
    X = XX + (noise(seed + 1, 4, 40) - .5) * 2 * warp; Y = YY + (noise(seed + 2, 4, 40) - .5) * 2 * warp
    f1 = np.full((S, S), 1e9, np.float32); f2 = f1.copy(); idm = np.zeros((S, S), np.int32); cx = np.zeros_like(f1); cy = np.zeros_like(f1)
    for i, (px, py) in enumerate(P):
        dx = (X - px + S / 2) % S - S / 2; dy = ((Y - py + S / 2) % S - S / 2) * aspect
        q = np.sqrt(dx * dx + dy * dy); near = q < f1
        f2 = np.where(near, f1, np.minimum(f2, q)); idm = np.where(near, i + 1, idm); cx = np.where(near, dx, cx); cy = np.where(near, dy, cy); f1 = np.minimum(f1, q)
    R = S / g / 2
    return idm, (f2 - f1) * .5 - gap, cx / R * .5 + .5, cy / R * .5 + .5

def cracks(seed, n=9, w=2.2):
    r = np.random.default_rng(seed); im = np.zeros((S * 3, S * 3), np.uint8)
    for _ in range(n):
        x, y = r.random(2) * S; a = r.random() * 6.28
        for br in range(2):
            px, py, b = x, y, a + br * (r.random() * 1.4 - .7); t = w * (1 - .35 * br)
            for k in range(r.integers(8, 20)):
                b += (r.random() - .5) * 1.3; qx = px + np.cos(b) * 17; qy = py + np.sin(b) * 17
                for ox in (0, S, 2 * S):
                    for oy in (0, S, 2 * S): cv2.line(im, (int(px + ox), int(py + oy)), (int(qx + ox), int(qy + oy)), 255, max(1, int(round(t))), cv2.LINE_AA)
                px, py = qx, qy; t *= .93
    a = im.reshape(3, S, 3, S).max((0, 2)); return blur(a.astype(np.float32) / 255, .8)

def lit(h, scale=1.0):
    """Painted light from the upper left: -1 (away) .. 1 (towards)."""
    gx = cv2.Sobel(cv2.copyMakeBorder(h, 4, 4, 4, 4, cv2.BORDER_WRAP), cv2.CV_32F, 1, 0, ksize=3)[4:-4, 4:-4]
    gy = cv2.Sobel(cv2.copyMakeBorder(h, 4, 4, 4, 4, cv2.BORDER_WRAP), cv2.CV_32F, 0, 1, ksize=3)[4:-4, 4:-4]
    return np.tanh((gx * .55 + gy * .85) * scale * 6)

def paint(h, base, shadow, light, k=dict()):
    """Height + local colour → painted surface."""
    h = np.asarray(h, np.float32); base = np.asarray(base, np.float32)
    ao = np.clip((blur(h, 14) - h) * 2.2, 0, 1) * k.get('ao', 1)
    ao2 = np.clip((blur(h, 5) - h) * 3, 0, 1) * k.get('ao', 1)
    L = lit(blur(h, 1.6), k.get('light', 1))
    broad = lit(blur(h, 7), 2.2)
    c = base * (1 + .16 * broad[..., None])
    c = mix(c, shadow[None, None] * .9, np.clip(ao * .75 + ao2 * .5, 0, .92))
    c = mix(c, light[None, None], np.clip(L, 0, 1) * k.get('hi', .42))
    c = mix(c, shadow[None, None] * .55, np.clip(-L, 0, 1) * k.get('lo', .5))
    edge = np.clip((blur(h, 1.2) - blur(h, 6)) * 9 - .25, 0, 1) * noise(77, 6, 60)
    c = mix(c, light[None, None] * 1.08, edge * k.get('edge', .6))
    return np.clip(c, 0, 1)

def brush(c, sp=7, sr=16, keep=.35):
    """Noise into strokes: a mean-shift pass and a directional smear."""
    im = np.ascontiguousarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); c = np.asarray(c, np.float32); p = 32
    q = cv2.copyMakeBorder(im, p, p, p, p, cv2.BORDER_WRAP)
    m = cv2.pyrMeanShiftFiltering(q, sp, sr, maxLevel=1)[p:-p, p:-p].astype(np.float32) / 255
    # Smear along slowly turning directions.
    ang = noise(5, 2, 6); out = np.zeros_like(m); w = np.zeros((S, S, 1), np.float32)
    for a in range(4):
        t = a / 4 * np.pi; ker = np.zeros((13, 13), np.float32); cv2.line(ker, (int(6 - 6 * np.cos(t)), int(6 - 6 * np.sin(t))), (int(6 + 6 * np.cos(t)), int(6 + 6 * np.sin(t))), 1, 1); ker /= ker.sum()
        f = cv2.filter2D(cv2.copyMakeBorder(m, 8, 8, 8, 8, cv2.BORDER_WRAP), -1, ker)[8:-8, 8:-8]
        ww = np.exp(-((ang * 4 - a - .5) ** 2) * 3)[..., None]; out += f * ww; w += ww
    m2 = out / w
    r = m * .55 + m2 * .45
    return np.clip(mix(r, c, np.float32(keep) * np.ones((S, S), np.float32)), 0, 1)

def per_cell(idm, seed, lo, hi):
    r = np.random.default_rng(seed); return (lo + r.random(idm.max() + 1) * (hi - lo)).astype(np.float32)[idm]
def palette(idm, seed, cols, weights=None):
    r = np.random.default_rng(seed); C = np.array([rgb(c) for c in cols]); pick = r.choice(len(C), idm.max() + 1, p=weights)
    b = C[pick] * (1 + (r.random((idm.max() + 1, 1)) - .5) * .22); return b[idm].astype(np.float32)

def save(name, c, h=None, q=86, size=None):
    if h is not None: h = np.asarray(h, np.float32)
    im = (np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]
    if size: im = cv2.resize(im, size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/{name}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
    if h is not None:
        g = cv2.resize(h, (512, 512), interpolation=cv2.INTER_AREA); lo, hi = np.percentile(g, [.5, 99.5]); g = np.clip((g - lo) / (hi - lo), 0, 1)
        gx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)); gy = (np.roll(g, -1, 0) - np.roll(g, 1, 0))
        n = np.dstack([-gx * 3.2, gy * 3.2, np.ones_like(g)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        cv2.imwrite(f'{OUT}/{name}_n.webp', ((n[..., ::-1] * .5 + .5) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
    if PREVIEW: cv2.imwrite(f'{PREVIEW}/{name}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'kB', flush=True)

def blocks(name, seed, cells, cols, weights, shadow, light, bevel=13, rough=.16, crack=8, moss=None, grime='#3a2c2a', topfade=0, flat=False, k={}):
    idm, d, U, V = cells
    body = smooth(-3, bevel, d)
    h = body * (.62 + per_cell(idm, seed + 9, -.12, .16)) + body * (noise(seed + 3, 3, 14) - .5) * .16 + body * (noise(seed + 4, 18, 160, .7) - .5) * rough
    chips = smooth(.62, .8, noise(seed + 5, 14, 70)) * smooth(bevel * 2.6, 0, d) * body; h -= chips * .28
    ck = cracks(seed + 6, crack) * body if crack else 0 * h; h = h - ck * .4
    base = palette(idm, seed + 7, cols, weights)
    # Each stone runs from a lighter top to a darker, redder foot.
    base = base * (1.1 - .26 * np.clip(V, 0, 1))[..., None]
    base = mix(base, base * rgb('#c9b4d8') * 1.1, noise(seed + 8, 3, 9) * .4)
    base = mix(base, rgb(grime)[None, None], smooth(.55, .95, noise(seed + 10, 4, 30)) * .42)
    base = mix(np.broadcast_to(rgb(shadow) * .8, base.shape).astype(np.float32), base, smooth(-4, 3, d))
    c = paint(h, base, rgb(shadow), rgb(light), k)
    if moss:
        mm = smooth(.5, .72, noise(seed + 11, 4, 40) * .75 + smooth(12, -4, d) * .35) * smooth(18, 0, d); tex = noise(seed + 12, 40, 200, .5)
        c = mix(c, rgb(moss)[None, None] * (.65 + .7 * tex[..., None]), mm * .8); h = h + mm * tex * .1
    c = brush(c); save(name, c, h); return c, h

def T_sol_wall():
    blocks('sol_wall', 100, cells_rows(100, [1, .82, 1.1, .78, 1], [3, 4, 3, 4, 3], 6, 4), ['#cdb58e', '#bfa27c', '#d9c6a4', '#a98f78', '#c8b9a6'], None, '#4a3550', '#fff0cc', moss='#6f7f3e', crack=10)
def T_sol_trim():
    # Carved band: big smooth blocks with a cut border and a leaf-like roll.
    idm, d, U, V = cells_rows(140, 2, 2, 2, 4, .02)
    body = smooth(-3, 10, d); cut = np.exp(-((d - 34) / 6) ** 2); roll = np.exp(-((d - 62) / 12) ** 2)
    h = body * .6 - cut * .28 + roll * .2 + body * (noise(143, 10, 120, .8) - .5) * .13 - cracks(144, 5) * .3
    base = palette(idm, 145, ['#dcc9a4', '#cdb791', '#e3d5b8']) * (1.08 - .2 * V)[..., None]; base = mix(base, rgb('#7b6484')[None, None], smooth(.6, 1, noise(146, 4, 20)) * .3)
    save('sol_trim', brush(paint(h, base, rgb('#54405c'), rgb('#fff6dc'))), h)
def T_sol_floor():
    # 2 × 2 big squares with a small dark diamond on each crossing.
    n = 2; c0 = S / n; wx = (noise(161, 5, 40) - .5) * 7; X = (XX + wx) % c0; Y = (YY + np.roll(wx, 300, 1)) % c0
    ex = np.minimum(X, c0 - X); ey = np.minimum(Y, c0 - Y); dia = ex + ey; R = 118.
    isd = dia < R; d = np.where(isd, (R - dia) * .707, np.minimum(np.minimum(ex, ey), (dia - R) * .707)) - 4
    gx = (((XX + wx) + c0 / 2) // c0 % n).astype(int); gy = (((YY) + c0 / 2) // c0 % n).astype(int); sx = ((XX + wx) // c0 % n).astype(int); sy = (YY // c0 % n).astype(int)
    idm = np.where(isd, 5 + gx + gy * n, 1 + sx + sy * n).astype(np.int32)
    blocks('sol_floor', 160, (idm, d, X / c0, Y / c0 * .5 + .25), ['#c4ad88', '#b69a78', '#cfbd9c'], None, '#44324a', '#ffedc8', bevel=9, rough=.12, crack=12, k=dict(hi=.32, edge=.5))
    im = cv2.imread(f'{OUT}/sol_floor.webp')[..., ::-1].astype(np.float32) / 255; g = im.mean(2, keepdims=True)
    im = np.where((isd & (d > 1))[..., None], g * rgb('#5f86a8') * 1.75, im); save('sol_floor', im)
def T_sol_vault():
    # Painted night sky, flaking off the plaster, with hand-set gold stars.
    n1 = noise(181, 3, 12); base = mix(rgb('#27406e')[None, None], rgb('#3f6a95')[None, None], n1); base = mix(base, rgb('#1c2a55')[None, None], noise(182, 5, 30) * .5)
    r = np.random.default_rng(183); star = np.zeros((S, S), np.float32)
    g = 6
    for y in range(g):
        for x in range(g):
            px = (x + .5 + (y % 2) * .5 + (r.random() - .5) * .3) / g * S; py = (y + .5 + (r.random() - .5) * .3) / g * S; R = 15 + r.random() * 13
            dx = (XX - px + S / 2) % S - S / 2; dy = (YY - py + S / 2) % S - S / 2; a = np.arctan2(dy, dx) + r.random(); q = np.hypot(dx, dy)
            star = np.maximum(star, smooth(2, -2, q - R * (.45 + .55 * np.abs(np.cos(a * 4)) ** 3)))
    h = noise(184, 8, 100) * .25 + star * .3; flake = smooth(.66, .74, noise(185, 3, 40)); h -= flake * .35
    base = mix(base, rgb('#e0b04c')[None, None] * (.8 + .5 * noise(186, 20, 80)[..., None]), star); base = mix(base, rgb('#bda587')[None, None], flake)
    save('sol_vault', brush(paint(h, base, rgb('#231a3a'), rgb('#ffe9b8'), dict(hi=.25, edge=.35))), h)

def T_gruve_wall():
    # Layered rock: slanted, broken shelves.
    w = noise(201, 3, 24); Y = (YY + w * 150 + 26 * np.sin(XX / S * 6.283 * 2)) ; shelf = (Y / S * 6) % 1; idy = np.floor(Y / S * 6) % 6
    vor = cells_voronoi(203, 49, 26, 2, .75); idm, d, _, _ = vor
    face = smooth(-2, 24, d) * .55 + per_cell(idm, 204, 0, .4); h = face + (1 - shelf) * .35 + (noise(205, 8, 150, .9) - .5) * .3 - cracks(206, 12, 3) * .3
    h = h / h.max(); base = palette(idm, 207, ['#7d6a5d', '#8f7763', '#6b5c5c', '#9a8068', '#5f5560']); base = mix(base, rgb('#a8683c')[None, None], smooth(.6, .85, noise(208, 3, 20, 1, stretch=(1, 3))) * .55)
    base *= (.82 + .36 * (1 - shelf))[..., None]
    save('gruve_wall', brush(paint(h, base, rgb('#2a2038'), rgb('#f3d3a4'), dict(hi=.5, lo=.6)), 9, 20), h)
def T_gruve_floor():
    idm, d, _, _ = cells_voronoi(221, 196, 9, 6); big = per_cell(idm, 222, 0, 1); st = (big > .62) * smooth(-2, 12, d + (big - .8) * 20)
    dirt = noise(223, 4, 60); h = dirt * .3 + st * .5 + (noise(224, 30, 220, .5) - .5) * .14
    base = mix(rgb('#6a4a34')[None, None], rgb('#8c6a48')[None, None], dirt); base = mix(base, rgb('#4b3a38')[None, None], noise(225, 3, 10) * .5); base = mix(base, palette(idm, 226, ['#8b7b6c', '#77696a', '#9c8a74']), st)
    save('gruve_floor', brush(paint(h, base, rgb('#2c1f2c'), rgb('#f0cd9c'), dict(hi=.35)), 8, 18), h)
def T_planks():
    idm, d, U, V = cells_rows(241, 6, [1, 2, 1, 2, 2, 1], 2.5, 3, .3)
    grain = noise(243, 6, 260, .55, stretch=(6, .5)); knots = smooth(.8, .95, noise(244, 5, 24, stretch=(1.6, .8)))
    h = smooth(-2, 9, d) * .6 + grain * .22 - knots * .12 + per_cell(idm, 245, -.06, .1)
    base = palette(idm, 246, ['#8a5a34', '#7a4c2c', '#9a6b40', '#6d4630']); base = mix(base, rgb('#3e2418')[None, None], smooth(.45, .1, grain) * .55); base = mix(base, rgb('#4a2a1a')[None, None], knots * .7)
    nail = np.zeros((S, S), np.float32)
    save('planks', brush(paint(h, base, rgb('#2b1622'), rgb('#ffd9a0'), dict(hi=.4)), 5, 14, .45), h)

def T_krypt_wall():
    blocks('krypt_wall', 300, cells_rows(300, [1, .7, 1.15, .8], [2, 3, 3, 4], 11, 6, .38), ['#5c6478', '#4d5468', '#6d7488', '#575a70', '#66707a'], None, '#15142a', '#c3dcea', bevel=17, rough=.22, crack=16, moss='#3f6a56', grime='#2a2a3c')
def T_krypt_trim():
    idm, d, U, V = cells_rows(340, 2, 2, 3, 5, .02); body = smooth(-3, 12, d); g = np.exp(-((d - 40) / 7) ** 2)
    chev = np.abs(((U * 6 + np.abs(V - .5) * 2) % 1) - .5) * 2; pat = smooth(.35, .5, chev) * (np.abs(V - .5) < .16) * (d > 52)
    h = body * .6 - g * .3 + pat * .14 + body * (noise(343, 8, 120, .8) - .5) * .18 - cracks(344, 9, 3) * .35
    base = palette(idm, 345, ['#6f778c', '#646b82', '#7d8496']) * (1.1 - .25 * V)[..., None]
    save('krypt_trim', brush(paint(h, base, rgb('#19172f'), rgb('#cfe4ee'))), h)
def T_krypt_floor():
    blocks('krypt_floor', 360, cells_voronoi(360, 25, 14, 6), ['#59606f', '#4c5264', '#686e7c', '#545568'], None, '#131226', '#b6cfdd', bevel=12, rough=.2, crack=18, moss='#34584c', grime='#26263a', k=dict(hi=.3, edge=.5))
def T_krypt_vault():
    blocks('krypt_vault', 380, cells_rows(380, 9, 5, 4, 4, .1), ['#5a4c5c', '#4e4456', '#665468', '#564a50'], None, '#120f22', '#a9a6c4', bevel=9, rough=.2, crack=8, grime='#221d30')

def emblem(kind, g, cx, cy, s, col):
    im = np.zeros((S, S // 2), np.float32); P = lambda pts: cv2.fillPoly(im, [np.int32([[cx + x * s, cy + y * s] for x, y in pts])], 1, cv2.LINE_AA); C = lambda x, y, r, v=1., t=-1: cv2.circle(im, (int(cx + x * s), int(cy + y * s)), int(r * s), v, int(t if t < 0 else t * s), cv2.LINE_AA)
    if kind == 'sol':  # a bell inside a sun
        for i in range(16):
            a = i / 16 * 6.283; w = .11; r1 = 1.0 if i % 2 else .84; P([(np.cos(a - w) * .66, np.sin(a - w) * .66), (np.cos(a) * r1, np.sin(a) * r1), (np.cos(a + w) * .66, np.sin(a + w) * .66)])
        C(0, 0, .6, 1., .06); P([(-.1, -.4), (.1, -.4), (.2, -.2), (.25, .12), (.38, .26), (-.38, .26), (-.25, .12), (-.2, -.2)]); C(0, .34, .08)
    if kind == 'gruve':  # crossed picks over a crystal
        for m in (-1, 1): P([(m * -.62, .72), (m * -.5, .8), (m * .56, -.5), (m * .44, -.58)]); P([(m * .1, -.78), (m * .52, -.66), (m * .86, -.2), (m * .5, -.44), (m * .2, -.62)])
        P([(0, -.36), (.2, .0), (.1, .44), (-.1, .44), (-.2, .0)])
    if kind == 'krypt':  # an urn with a flame
        P([(-.3, .1), (.3, .1), (.42, .3), (.3, .66), (.16, .8), (-.16, .8), (-.3, .66), (-.42, .3)]); P([(-.36, 0), (.36, 0), (.36, .08), (-.36, .08)])
        P([(0, -.92), (.14, -.6), (.3, -.36), (.2, -.1), (-.2, -.1), (-.3, -.4), (-.12, -.52)]); C(-.62, .4, .08); C(.62, .4, .08)
    return im
def banner(name, kind, a, b, gold, seed):
    W = S // 2; fold = .5 + .5 * np.sin(XX[:, :W] / W * 6.283 * 2.5 + noise(seed, 2, 5)[:, :W] * 3); wv = noise(seed + 1, 60, 300, .3)[:, :W]
    c = mix(rgb(a)[None, None], rgb(b)[None, None], fold) * (.86 + .22 * wv)[..., None]; c = c * (1.12 - .3 * YY[:, :W] / S)[..., None]
    x = XX[:, :W]; y = YY[:, :W]; ed = np.minimum(np.minimum(x, W - x), y + 12); foot = S * .86 + (S * .13) * (1 - np.abs(x / W - .5) * 2)
    ed = np.minimum(ed, (foot - y) * .9); band = (np.abs(ed - 34) < 9) | (np.abs(ed - 56) < 3.5); em = np.maximum(emblem(kind, None, W / 2, S * .4, W * .34, 1), band.astype(np.float32)); em = cv2.GaussianBlur(em, (0, 0), 1)
    gl = mix(rgb(gold)[None, None] * .62, rgb(gold)[None, None] * 1.25, np.clip(fold * .6 + (1 - y / S) * .4, 0, 1)); sh = cv2.GaussianBlur(np.roll(em, (5, 4), (0, 1)), (0, 0), 4)
    c = c * (1 - .45 * sh)[..., None]; c = mix(c, gl * (.8 + .4 * wv)[..., None], em)
    al = (smooth(0, 3, foot - y - 20 * noise(seed + 2, 30, 80)[:, :W] * (y > S * .5)) * 255).astype(np.uint8)
    im = np.dstack([(np.clip(c, 0, 1) * 255).astype(np.uint8)[..., ::-1], al]); cv2.imwrite(f'{OUT}/{name}.webp', cv2.resize(im, (384, 768), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 86])
    if PREVIEW: cv2.imwrite(f'{PREVIEW}/{name}.jpg', im[..., :3])
    print(name)
def T_banners():
    banner('sol_banner', 'sol', '#1d4a72', '#2f7196', '#e8b84e', 401); banner('gruve_banner', 'gruve', '#6b3a1c', '#a35f2a', '#d8d0b8', 411); banner('krypt_banner', 'krypt', '#2c2440', '#4a3a62', '#8fd8b0', 421)
def T_carpets():
    for name, a, b, gold, sd in (('sol_carpet', '#1f4d74', '#163756', '#d9aa4a', 431), ('gruve_carpet', '#7a4a28', '#5c3520', '#c9a878', 441), ('krypt_carpet', '#46305c', '#2f2044', '#86b8a0', 451)):
        x = XX / S; y = YY / S; e = np.minimum(x, 1 - x); c = np.broadcast_to(rgb(a), (S, S, 3)).copy(); c = np.where((e < .1)[..., None], rgb(b), c)
        dia = np.abs(((y * 4) % 1) - .5) + np.abs(((x - .5) * 3) ) ; z = np.abs(((y * 12) % 1) - .5)
        g = (np.abs(e - .1) < .008) | (np.abs(e - .17) < .008) | ((np.abs(e - .135) < .02 * (1 - z * 2) + .004)) | (np.abs(dia - .42) < .02) | (dia < .13)
        c = np.where((dia < .4)[..., None], c * .82, c); c = mix(c, rgb(gold)[None, None], cv2.GaussianBlur(g.astype(np.float32), (0, 0), 1.2))
        wv = noise(sd, 90, 400, .2); c = c * (.76 + .4 * wv)[..., None] * (.82 + .3 * noise(sd + 1, 3, 12))[..., None]; save(name, c, None, 84, (512, 512))
def T_glass():
    # The bell window: a sunrise over hills, in leaded panes.
    W, H = 512, S; x = (XX[:H, :W]) / W; y = YY[:H, :W] / H; r = np.random.default_rng(501); pts = np.column_stack([r.random(150), r.random(150) * 2])
    d1 = np.full((H, W), 9., np.float32); d2 = d1.copy(); idm = np.zeros((H, W), int)
    for i, (px, py) in enumerate(pts):
        q = np.hypot(x - px, y * 2 - py); m = q < d1; d2 = np.where(m, d1, np.minimum(d2, q)); idm = np.where(m, i, idm); d1 = np.minimum(d1, q)
    cx, cy = pts[idm, 0], pts[idm, 1]; q = np.hypot(cx - .5, cy - .8); a = np.arctan2(cy - .8, cx - .5)
    col = np.zeros((H, W, 3), np.float32); ray = np.sin(a * 9) > 0
    col[:] = rgb('#2d5f9a'); col[ray & (q < .95)] = rgb('#e9a83a'); col[(~ray) & (q < .95)] = rgb('#d86a2e'); col[q < .3] = rgb('#fff0b0'); col[cy > 1.3 + .1 * np.sin(cx * 9)] = rgb('#3f8f6a'); col[cy > 1.65] = rgb('#26606a')
    v = (.75 + r.random(150) * .5)[idm]; c = col * v[..., None] * (.75 + .5 * noise(503, 6, 60)[:H, :W])[..., None]; lead = smooth(.012, .02, d2 - d1); c = c * lead[..., None]
    im = (np.clip(c, 0, 1) * 255).astype(np.uint8)[..., ::-1]; cv2.imwrite(f'{OUT}/sol_glass.webp', cv2.resize(im, (384, 768)), [cv2.IMWRITE_WEBP_QUALITY, 88]); print('glass')
    if PREVIEW: cv2.imwrite(f'{PREVIEW}/sol_glass.jpg', im)
def T_materials():
    # Light grey strokes for the figures' own clothes, metal and skin: vertex colours give the hue.
    for name, sd in (('m_cloth', 601), ('m_metal', 611), ('m_hide', 621)):
        if name == 'm_cloth':  # soft folds and a fine weave
            f = noise(sd, 4, 26, 1, stretch=(.5, 1.6)); h = f * .35 + noise(sd + 1, 90, 400, .2) * .05; v = .8 + .22 * f + .06 * noise(sd + 1, 90, 400, .2)
        elif name == 'm_metal':  # hammered plate, a few scratches
            n = noise(sd, 6, 26); h = n * .22 - cracks(sd + 3, 6, 1.1) * .12; v = .82 + .2 * n
        else:  # skin: broad painted strokes
            n = noise(sd, 5, 30, 1.1); h = n * .12 + noise(sd + 1, 40, 160, .6) * .03; v = .84 + .18 * n
        c = paint(h, np.broadcast_to(np.float32([1, 1, 1]), (S, S, 3)) * np.clip(v, 0, 1)[..., None], np.float32([.55, .48, .62]), np.float32([1, 1, .98]), dict(hi=.25, lo=.25, edge=.2)); save(name, brush(c), h, 84, (512, 512))
def smoothstone(name, seed, cols, shadow, light):
    # Dressed stone without joints: for steps, arches, shafts and mouldings.
    n = noise(seed, 3, 14); g = noise(seed + 1, 20, 160, .8); h = n * .3 + g * .1 - cracks(seed + 2, 9) * .22 - smooth(.8, .93, noise(seed + 3, 9, 40)) * .1
    base = mix(rgb(cols[0])[None, None], rgb(cols[1])[None, None], n); base = mix(base, rgb(cols[2])[None, None], noise(seed + 4, 4, 18) * .5)
    save(name, brush(paint(h, base, rgb(shadow), rgb(light), dict(hi=.35, edge=.45))), h)
def T_smooth():
    smoothstone('sol_stone', 701, ['#cbb48c', '#e0cda6', '#b49c8c'], '#54405c', '#fff4d8'); smoothstone('krypt_stone', 721, ['#5f677c', '#7b8399', '#575672'], '#19172f', '#cfe4ee')
if __name__ == '__main__':
    want = sys.argv[1:]
    for k, f in list(globals().items()):
        if k.startswith('T_') and (not want or k[2:] in want): f()
