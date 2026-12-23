"""Measures what is solid in every sculpted piece: a few upright boxes and
cylinders per piece, read from the drawn geometry itself, so the collision is
what you see. Needs the dev server (npm run dev -- --port 5199).

    python3 scripts/measure-props.py  → src/core/dungeon/solids.ts
"""
import json, os
from playwright.sync_api import sync_playwright

JS = r"""
async () => {
  const F = await import('/src/game/cast/figures.ts');
  const kits = ['felles','grotte','gruve','hav','isen','krypt','pyramide','skog','slagg','smaa','solkloster'];
  await Promise.all(kits.map(k => F.loadFigure('kit_' + k)));
  const S = 0.06, out = {};
  for (const kit of kits) {
    const f = F.figureOf('kit_' + kit);
    for (const [part, g] of f.parts) {
      if (part.startsWith('klippe')) continue;
      const p = g.attributes.position, ix = g.index;
      const cells = new Map();
      const n = ix ? ix.count : p.count;
      const v = i => { const k = ix ? ix.getX(i) : i; return [p.getX(k), p.getY(k), p.getZ(k)]; };
      for (let i = 0; i < n; i += 3) {
        const a = v(i), b = v(i + 1), c = v(i + 2);
        const m = Math.max(1, Math.ceil(Math.max(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]), Math.hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2]), Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2])) / (S * .8)));
        for (let u = 0; u <= m; u++) for (let w = 0; w <= m - u; w++) {
          const s = u / m, t = w / m, r = 1 - s - t;
          const x = a[0]*r+b[0]*s+c[0]*t, y = a[1]*r+b[1]*s+c[1]*t, z = a[2]*r+b[2]*s+c[2]*t;
          const key = Math.floor(x / S) + ',' + Math.floor(z / S);
          let e = cells.get(key); if (!e) cells.set(key, e = [Math.floor(x/S), Math.floor(z/S), 1e9, -1e9, []]);
          e[2] = Math.min(e[2], y); e[3] = Math.max(e[3], y); e[4].push(y);
        }
      }
      // What a body can bump into: the part of each column that starts below the shoulders, up to the first gap.
      const cols = [];
      for (const e of cells.values()) {
        e[4].sort((q, w) => q - w);
        let top = -1;
        const low = e[4].filter(y => y < 1.7 && y > 0.12);
        if (!low.length) continue;
        top = low[low.length - 1];
        for (const y of e[4]) if (y > top) { if (y - top < 0.8) top = y; else break; }
        cols.push([(e[0] + .5) * S, (e[1] + .5) * S, top]);
      }
      out[kit + '/' + part] = { tall: g.boundingBox ? g.boundingBox.max.y : 0, cols };
    }
  }
  return out;
}
"""

def hull_fill(pts):
    """Occupied cells with their insides filled (a hollow thing is still solid)."""
    import numpy as np
    from scipy import ndimage
    S = .06
    a = np.array(pts); i = np.round(a[:, 0] / S - .5).astype(int); j = np.round(a[:, 1] / S - .5).astype(int)
    m = np.zeros((i.max() - i.min() + 3, j.max() - j.min() + 3), bool); m[i - i.min() + 1, j - j.min() + 1] = True
    m = ndimage.binary_fill_holes(ndimage.binary_closing(np.pad(m, 4), iterations=2))[4:-4, 4:-4]
    u, w = np.nonzero(m)
    return np.stack([(u + i.min() - 1 + .5) * S, (w + j.min() - 1 + .5) * S], 1)

def fit(cells):
    """The circle or turned box that covers the cells best."""
    import numpy as np
    S = .06; A = len(cells) * S * S
    c = (cells.max(0) + cells.min(0)) / 2; d = np.hypot(*(cells - c).T)
    best = None
    for r in np.linspace(max(.05, d.max() * .6), d.max() + .02, 9):
        inn = (d <= r).sum() * S * S; iou = inn / (A + np.pi * r * r - inn)
        if best is None or iou > best[0]: best = (iou * 1.03, ['o', *c, r])
    for deg in range(0, 90, 6):
        t = np.radians(deg); R = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]); q = cells @ R.T
        for cut in (0, 2, 5):
            lo, hi = np.percentile(q, [cut, 100 - cut], axis=0); lo = lo - S / 2; hi = hi + S / 2
            inn = ((q >= lo) & (q <= hi)).all(1).sum() * S * S; box = np.prod(hi - lo); iou = inn / (A + box - inn)
            if iou > best[0]:
                m = R.T @ ((lo + hi) / 2); best = (iou, ['x', *m, *((hi - lo) / 2), deg])
    return best

def main():
    import numpy as np
    from scipy import ndimage
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        g = b.new_page(); g.goto('http://localhost:5199/#galleri-hoder:1:1:1'); raw = g.evaluate(JS); b.close()
    out = {}
    for name, v in sorted(raw.items()):
        cols = np.array(v['cols']) if v['cols'] else np.zeros((0, 3))
        prims = []
        if len(cols):
            tops = cols[:, 2]
            # From the ground up: each level is what still stands above the last one.
            level = 0.0; left = cols[tops > .3]
            for _ in range(4):
                if len(left) < 4: break
                cells = hull_fill(left[:, :2]); lab_src = cells
                # Separate feet are separate things.
                S = .06; i = np.round(lab_src[:, 0] / S - .5).astype(int); j = np.round(lab_src[:, 1] / S - .5).astype(int)
                m = np.zeros((i.max() - i.min() + 1, j.max() - j.min() + 1), bool); m[i - i.min(), j - j.min()] = True
                lab, k = ndimage.label(ndimage.binary_dilation(np.pad(m, 1)))
                top = float(np.percentile(left[:, 2], 30)); more = left[left[:, 2] > top + .45]
                if len(more) < max(6, len(left) * .06): top = float(np.percentile(left[:, 2], 75)); more = more[:0]
                ids = lab[i - i.min() + 1, j - j.min() + 1]
                for q in range(1, k + 1):
                    part = lab_src[ids == q]
                    if len(part) < 5: continue
                    near = left[[(np.abs(part - c[:2]).sum(1).min() < .13) for c in left]]
                    t = min(top, float(np.percentile(near[:, 2], 80))) if len(near) else top
                    prims.append([fit(part)[1], level, t])
                left = more; level = top
        flat = []
        for f, lo, hi in prims:
            if hi < .3: continue
            r = lambda x: round(float(x), 2)
            flat.append([r(f[1]), r(f[2]), r(f[3]), 0, 0, r(lo), r(hi)] if f[0] == 'o' else [r(f[1]), r(f[2]), r(f[3]), r(f[4]), int(f[5]), r(lo), r(hi)])
        if any(w in name for w in ('gran', 'palme', 'eik', '/host_', 'skog/host')) and not name.endswith('busk'):
            # A trunk, however wide the crown.
            flat = [f for f in flat if abs(f[0]) + abs(f[1]) < .7 and f[2] > .3][:3]
            if flat: flat[-1][6] = 6.0
        out[name] = flat[:7]
    body = ',\n'.join(f"  '{k}': {json.dumps(v)}" for k, v in out.items() if v)
    open(os.path.join(os.path.dirname(__file__), '../src/core/dungeon/solids.ts'), 'w').write(
        '// Measured from the drawn pieces by scripts/measure-props.py. Do not edit.\n'
        '// x, z, then radius (cylinder: half depth 0) or half width, half depth, turn in degrees; from and to in metres.\n'
        'export const SOLIDS: Readonly<Record<string, readonly (readonly [number, number, number, number, number, number, number])[]>> = {\n' + body + ',\n};\n')
    print(len(out), sum(len(v) for v in out.values()))

if __name__ == '__main__': main()
