// Everything solid in a dungeon laid out in metres: the outline of the walls,
// the lie of the ground, pools, ledges to climb and every piece that stands on
// the floor. The renderer draws from this and the simulation walks on it, so
// what you see is what you bump into, stand on and fall off.

import type { CastleLayout, TilePos } from '../types';
import { BRITTLE, EDGES, SOFT, SOLID_DECOR, partsOf, type Prop } from './dressing';
import { areaHeight } from './height';
import { cosine, dice, insideLoop, NATURAL, noise, outlinesOf, sine, type Edge, type Outline, type Portal } from './outline';
import { SOLIDS } from './solids';
import type { TilesetId } from './tilesets';

type Area = CastleLayout['areas'][number];

/** An upright box (half sizes hx, hy along (ux, uy)) or cylinder (hy = 0, radius hx), between two heights. */
export interface Solid { x: number; y: number; ux: number; uy: number; hx: number; hy: number; lo: number; hi: number; /** The breakable it belongs to, −1 = stands for ever. */ of: number }
/** Something the dressing put there. */
export interface Piece { p: Prop; x: number; y: number; z: number; yaw: number; size: number; of: number }
/** A ledge or a block to jump up on. */
export interface Ledge { x: number; y: number; yaw: number; w: number; d: number; lo: number; hi: number; kind: 'blokk' | 'hylle' | 'soyle' }
export interface Brittle { id: number; x: number; y: number; z: number; r: number; part: string; /** At the top of a climb: worth the trouble. */ prize: boolean }
export interface Dais { x: number; y: number; r: number; h: number }

export interface Relief {
  width: number;
  height: number;
  natural: boolean;
  outlines: Outline[];
  portals: Portal[];
  /** Area under each tile (its middle inside the outline), pools left out; −1 = rock. */
  own: Int16Array;
  /** Area of each pool tile. */
  pool: Int16Array;
  poolKind: 'lava' | 'water' | 'ice' | null;
  /** Metres to the nearest wall at tile corners (0 in rock). */
  far: Float32Array;
  solids: Solid[];
  pieces: Piece[];
  /** Pieces of the decoration, by its place in the list. */
  decor: { index: number; brittle: number }[];
  ledges: Ledge[];
  daises: Dais[];
  brittle: Brittle[];
  /** The lie of an area's floor anywhere, also just outside it. */
  lie(area: number, x: number, y: number): number;
  /** The ground without the round steps in the middle of halls (they are drawn on their own). */
  ground(x: number, y: number): number;
  /** The ground you stand on. */
  height_(x: number, y: number): number;
  /** Walls and solids near a tile. */
  wallsAt(tx: number, ty: number): readonly Edge[];
  solidsAt(tx: number, ty: number): readonly Solid[];
}

export const POOL: Partial<Record<TilesetId, 'lava' | 'water' | 'ice'>> = { grotte: 'water', skog: 'water', isen: 'ice', slagg: 'lava' };
/** How far below the floor a pool lies, and how deep you sink in it. */
export const POOL_TOP = 0.42;
export const POOL_BED = 0.8;

/** Trees: how thick the trunk is where you walk into it. */
const TRUNK: Readonly<Record<string, number>> = { eik: 0.42, host: 0.42, gran: 0.34, snogran: 0.34 };

const cache = new WeakMap<CastleLayout, Relief>();
export function reliefOf(L: CastleLayout, W: number, H: number): Relief {
  const known = cache.get(L);
  if (known && known.width === W && known.height === H) return known;
  const r = build(L, W, H);
  cache.set(L, r);
  return r;
}

/** Metres from a point to a stretch of wall. */
export function toEdge(e: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number): number {
  const dx = e.x1 - e.x0, dy = e.y1 - e.y0, q = dx * dx + dy * dy;
  const t = q > 0 ? Math.max(0, Math.min(1, ((x - e.x0) * dx + (y - e.y0) * dy) / q)) : 0;
  const ax = x - e.x0 - dx * t, ay = y - e.y0 - dy * t;
  return Math.sqrt(ax * ax + ay * ay);
}

function build(L: CastleLayout, W: number, H: number): Relief {
  const areas = L.areas, set = L.look ?? 'solkloster', natural = NATURAL.has(set);
  const { outlines, portals } = outlinesOf(areas, natural);
  const own = new Int16Array(W * H).fill(-1), pool = new Int16Array(W * H).fill(-1);
  areas.forEach((a, i) => {
    const pts = outlines[i]!.pts;
    for (let y = Math.max(0, a.y - 1); y < Math.min(H, a.y + a.h + 1); y++) for (let x = Math.max(0, a.x - 1); x < Math.min(W, a.x + a.w + 1); x++) if (insideLoop(pts, x + 0.5, y + 0.5)) own[y * W + x] = i;
  });

  // ---------------------------------------------------------------- walls near a tile
  const CELL = 2, CW = Math.ceil(W / CELL) + 1;
  const wallBin = new Map<number, Edge[]>();
  const cells = (x0: number, y0: number, x1: number, y1: number, m: number, fn: (k: number) => void) => {
    for (let j = Math.floor((Math.min(y0, y1) - m) / CELL); j <= Math.floor((Math.max(y0, y1) + m) / CELL); j++) for (let i = Math.floor((Math.min(x0, x1) - m) / CELL); i <= Math.floor((Math.max(x0, x1) + m) / CELL); i++) fn(j * CW + i);
  };
  for (const o of outlines) for (const e of o.edges) if (e.other < 0) cells(e.x0, e.y0, e.x1, e.y1, 1.6, (k) => { const l = wallBin.get(k); if (l) l.push(e); else wallBin.set(k, [e]); });
  const NOTHING: readonly never[] = [];
  const wallsAt = (tx: number, ty: number): readonly Edge[] => wallBin.get(Math.floor(ty / CELL) * CW + Math.floor(tx / CELL)) ?? NOTHING;

  // Metres to the nearest wall, swept over the tile corners.
  const far = new Float32Array((W + 1) * (H + 1)).fill(0), FAR = 9;
  areas.forEach((a, i) => {
    const o = outlines[i]!, w = o.edges.filter((e) => e.other < 0);
    for (let y = a.y; y <= a.y + a.h; y++) for (let x = a.x; x <= a.x + a.w; x++) {
      if (x < 0 || y < 0 || x > W || y > H) continue;
      if (!insideLoop(o.pts, x + 0.001, y + 0.001)) continue;
      let d = FAR;
      for (const e of w) { const q = toEdge(e, x, y); if (q < d) d = q; }
      const k = y * (W + 1) + x;
      if (d > far[k]!) far[k] = d;
    }
  });
  const farAt = (x: number, y: number): number => {
    const i = Math.max(0, Math.min(W - 1, Math.floor(x))), j = Math.max(0, Math.min(H - 1, Math.floor(y))), u = x - i, v = y - j;
    const a = far[j * (W + 1) + i]!, b = far[j * (W + 1) + i + 1]!, c = far[(j + 1) * (W + 1) + i]!, d = far[(j + 1) * (W + 1) + i + 1]!;
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };

  // ---------------------------------------------------------------- what must stay clear
  const spots: [number, number, number][] = [[L.start.x, L.start.y, 5], [L.vault.x, L.vault.y, 4.5]];
  for (const p of L.placements) spots.push([p.tile.x, p.tile.y, p.kind === 'trap' ? 2.6 : 2.4]);
  for (const p of L.decor ?? []) spots.push([p.tile.x, p.tile.y, 2.2]);
  for (const p of L.pillars ?? []) spots.push([p.x + 0.5, p.y + 0.5, 3]);
  for (const f of L.folk ?? []) spots.push([f.x - 0.5, f.y - 0.5, 2.6]);
  const doors = portals.map((p): [number, number, number] => [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, Math.max(p.x1 - p.x0, p.y1 - p.y0) / 2 + 2.6]);
  const clearOf = (x: number, y: number, m: number, withDoors = true): boolean => {
    for (const [sx, sy, r] of spots) if ((sx + 0.5 - x) * (sx + 0.5 - x) + (sy + 0.5 - y) * (sy + 0.5 - y) < (r + m) * (r + m)) return false;
    if (withDoors) for (const [sx, sy, r] of doors) if ((sx - x) * (sx - x) + (sy - y) * (sy - y) < (r + m) * (r + m)) return false;
    return true;
  };

  // ---------------------------------------------------------------- pools
  const poolKind = POOL[set] ?? null;
  if (poolKind) areas.forEach((a, i) => {
    if (a.rise || a.open || a.kind === 'gang' || Math.min(a.w, a.h) < 16) return;
    const seed = a.seed ?? i, tiles: number[] = [];
    const most = a.kind === 'bossrom' ? 0.62 : 0.55;
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
      if (own[y * W + x] !== i || !clearOf(x + 0.5, y + 0.5, 0.4)) continue;
      const n = noise(x / 7.5 + 11, y / 7.5, seed + 900) * 0.8 + noise(x / 3.1, y / 3.1, seed + 901) * 0.2, near = Math.max(0, 1 - farAt(x + 0.5, y + 0.5) / 7);
      // The boss needs the middle of his room.
      const mid = a.kind === 'bossrom' ? Math.max(0, 1 - (((x - a.x - a.w / 2) / (a.w / 2)) ** 2 + ((y - a.y - a.h / 2) / (a.h / 2)) ** 2) * 1.6) : 0;
      if (n + near * 0.13 - mid * 0.5 > most + 0.08) tiles.push(y * W + x);
    }
    for (const t of tiles) { own[t] = -1; pool[t] = i; }
    // No crumbs, and no single tiles of land out in it.
    for (let r = 0; r < 2; r++) for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
      const t = y * W + x, wet = pool[t] === i;
      if (!wet && own[t] !== i) continue;
      let n = 0;
      for (const d of [1, -1, W, -W]) if (pool[t + d] === i) n++;
      if (wet && n < 2) { pool[t] = -1; own[t] = i; } else if (!wet && n >= 3 && clearOf(x + 0.5, y + 0.5, 0.4)) { own[t] = -1; pool[t] = i; }
    }
    // Dry-shod from every mouth to every other, and to everyone who stands here.
    const seeds = portals.filter((p) => p.a === i || p.b === i).map((p) => {
      const inX = p.side === 'E' || p.side === 'W' ? ((p.a === i) === (p.side === 'E') ? -1 : 0) : 0, inY = p.side === 'N' || p.side === 'S' ? ((p.a === i) === (p.side === 'S') ? -1 : 0) : 0;
      return (Math.floor((p.y0 + p.y1) / 2) + inY) * W + Math.floor((p.x0 + p.x1) / 2) + inX;
    });
    for (const [sx, sy] of spots) if (own[sy * W + sx] === i) seeds.push(sy * W + sx);
    if (seeds.length) {
      const seen = new Uint8Array(W * H), wide = (t: number) => own[t] === i && [1, -1, W, -W].every((d) => pool[t + d] !== i);
      const q = [seeds[0]!];
      seen[seeds[0]!] = 1;
      while (q.length) { const t = q.pop()!; for (const d of [1, -1, W, -W]) if (!seen[t + d] && (wide(t + d) || (own[t + d] === i && seeds.includes(t + d)))) { seen[t + d] = 1; q.push(t + d); } }
      if (seeds.some((s) => own[s] === i && !seen[s] && ![1, -1, W, -W].some((d) => seen[s + d]))) for (let t = 0; t < pool.length; t++) if (pool[t] === i) { pool[t] = -1; own[t] = i; }
    }
  });

  // ---------------------------------------------------------------- the lie of the ground
  // How much of the bumps is let through: none beside steps, pools and drops.
  const calm = new Float32Array((W + 1) * (H + 1)).fill(1);
  const hush = (x: number, y: number, r: number) => {
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const X = x + i, Y = y + j;
      if (X < 0 || Y < 0 || X > W || Y > H) continue;
      const v = Math.sqrt(i * i + j * j) / r, k = Y * (W + 1) + X;
      if (v < calm[k]!) calm[k] = v < 0.34 ? 0 : (v - 0.34) / 0.66;
    }
  };
  for (let t = 0; t < pool.length; t++) if (pool[t]! >= 0 && [1, -1, W, -W].some((d) => own[t + d]! >= 0)) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) hush((t % W) + i, Math.floor(t / W) + j, 2.4);
  areas.forEach((a) => { if (a.rise && a.steps) { for (let x = a.x - 1; x <= a.x + a.w + 1; x++) for (let y = a.y - 1; y <= a.y + a.h + 1; y++) { calm[y * (W + 1) + x] = 0; } for (let x = a.x; x <= a.x + a.w; x += 2) { hush(x, a.y, 4); hush(x, a.y + a.h, 4); } for (let y = a.y; y <= a.y + a.h; y += 2) { hush(a.x, y, 4); hush(a.x + a.w, y, 4); } } });
  hush(L.vault.x, L.vault.y, 4);
  hush(L.vault.x + 1, L.vault.y + 1, 4);
  for (const p of L.pillars ?? []) hush(p.x + 1, p.y + 1, 3);
  for (const p of L.placements) if (p.kind === 'trap') hush(p.tile.x, p.tile.y, 3);
  const yard = areas.some((a) => a.open);
  const big = natural ? 0.85 : yard ? 0.2 : 0.13, small = natural ? 0.24 : yard ? 0.05 : 0.04;
  const wave = (x: number, y: number): number => {
    const n = noise(x / 6.3, y / 6.3, 4001) - 0.5, m = noise(x / 2.4, y / 2.4, 4002) - 0.5;
    // It banks up against the rock.
    const near = natural ? Math.max(0, 1 - farAt(x, y) / 2.6) : 0;
    return n * 2 * big + m * 2 * small + near * near * 0.5;
  };
  const bump = (x: number, y: number): number => {
    const i = Math.max(0, Math.min(W - 1, Math.floor(x))), j = Math.max(0, Math.min(H - 1, Math.floor(y))), u = x - i, v = y - j;
    const p = j * (W + 1) + i, q = p + W + 1;
    const c = (calm[p]! + (calm[p + 1]! - calm[p]!) * u) * (1 - v) + (calm[q]! + (calm[q + 1]! - calm[q]!) * u) * v;
    return c > 0 ? wave(x, y) * c : 0;
  };
  /** The area a point belongs to; just outside the outline, the nearest one. */
  const areaAt = (x: number, y: number): number => {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return -1;
    const t = ty * W + tx, a = own[t]! >= 0 ? own[t]! : pool[t]!;
    if (a >= 0) return a;
    let best = -1, bd = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = tx + i, Y = ty + j;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const o = own[Y * W + X]! >= 0 ? own[Y * W + X]! : pool[Y * W + X]!;
      const d = (X + 0.5 - x) * (X + 0.5 - x) + (Y + 0.5 - y) * (Y + 0.5 - y);
      if (o >= 0 && d < bd) { bd = d; best = o; }
    }
    return best;
  };
  const lie = (i: number, x: number, y: number): number => areaHeight(areas[i]!, x, y) + bump(x, y);
  const ground = (x: number, y: number): number => {
    const i = areaAt(x, y);
    if (i < 0) return 0;
    const a = areas[i]!, t = Math.floor(y) * W + Math.floor(x);
    if (pool[t] === i) return (a.floor ?? 0) - POOL_BED;
    return areaHeight(a, x, y) + bump(x, y);
  };

  // ---------------------------------------------------------------- round steps in the middle of built halls
  const daises: Dais[] = [];
  if (!natural && !yard) areas.forEach((a, i) => {
    if (a.rise || a.kind === 'gang' || Math.min(a.w, a.h) < 20) return;
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2, seed = a.seed ?? i;
    if (a.kind !== 'bossrom' && dice(seed, 31) < 0.45) return;
    const R = a.kind === 'bossrom' ? Math.min(a.w, a.h) * 0.2 : 4.4 + dice(seed, 32) * 1.6;
    if (farAt(cx, cy) < Math.min(8.9, R + 2.5) || (L.pillars ?? []).some((p) => (p.x + 1 - cx) ** 2 + (p.y + 1 - cy) ** 2 < (R + 2) ** 2)) return;
    daises.push({ x: cx, y: cy, r: R, h: 0.34 });
    if (a.kind === 'bossrom' || dice(seed, 33) < 0.6) daises.push({ x: cx, y: cy, r: R - 1, h: 0.34 });
  });
  const rise = (x: number, y: number): number => {
    let h = 0;
    for (const d of daises) {
      const q = (x - d.x) * (x - d.x) + (y - d.y) * (y - d.y);
      if (q < d.r * d.r) h += d.h;
    }
    return h;
  };
  const height_ = (x: number, y: number): number => ground(x, y) + (daises.length ? rise(x, y) : 0);

  // ---------------------------------------------------------------- things
  const solids: Solid[] = [], solidBin = new Map<number, Solid[]>(), brittle: Brittle[] = [], pieces: Piece[] = [], ledges: Ledge[] = [];
  const addSolid = (s: Solid) => {
    solids.push(s);
    const r = s.hy ? Math.sqrt(s.hx * s.hx + s.hy * s.hy) : s.hx;
    cells(s.x - r, s.y - r, s.x + r, s.y + r, 1.4, (k) => { const l = solidBin.get(k); if (l) l.push(s); else solidBin.set(k, [s]); });
  };
  /** The solid parts of a sculpted piece where it stands. */
  const place = (p: Prop, x: number, y: number, z: number, yaw: number, size: number, of: number) => {
    const [kit, part, k0] = p, k = k0 * size;
    if (SOFT.has(part)) return;
    const trunk = TRUNK[part];
    if (trunk) { addSolid({ x, y, ux: 1, uy: 0, hx: trunk * k, hy: 0, lo: z - 1, hi: z + 7 * k, of }); return; }
    const C = cosine(yaw), S = sine(yaw);
    for (const [lx, lz, hx, hy, deg, lo, hi] of SOLIDS[`${kit}/${part}`] ?? []) {
      if (hi * k < 0.3) continue;
      const c = cosine((deg * 3.141592653589793) / 180), s = sine((deg * 3.141592653589793) / 180);
      addSolid({ x: x + (lx * C + lz * S) * k, y: y + (-lx * S + lz * C) * k, ux: c * C + s * S, uy: -c * S + s * C, hx: hx * k, hy: hy * k, lo: z + lo * k, hi: z + hi * k, of });
    }
  };
  const breakable = (part: string, x: number, y: number, z: number, r: number, prize = false): number => {
    brittle.push({ id: brittle.length, x, y, z, r, part, prize });
    return brittle.length - 1;
  };
  const boxAt = (x: number, y: number, yaw: number, w: number, d: number, lo: number, hi: number) => addSolid({ x, y, ux: cosine(yaw), uy: -sine(yaw), hx: w / 2, hy: d / 2, lo, hi, of: -1 });

  for (const p of L.pillars ?? []) {
    const x = p.x + 1, y = p.y + 1, z = ground(x, y);
    if (own[p.y * W + p.x]! < 0) continue;
    addSolid({ x, y, ux: 1, uy: 0, hx: natural ? 1.05 : 0.98, hy: 0, lo: z - 1, hi: z + 60, of: -1 });
  }
  {
    const x = L.vault.x + 0.5, y = L.vault.y + 0.5;
    place(['felles', 'kiste', 1], x, y, ground(x, y), 0, 1.35, -1);
  }
  for (const f of L.folk ?? []) { const z = height_(f.x, f.y); addSolid({ x: f.x, y: f.y, ux: 1, uy: 0, hx: 0.42, hy: 0, lo: z, hi: z + 1.9, of: -1 }); }
  // Decoration, piece by piece, turned the way it was set.
  const decor = (L.decor ?? []).map((d, index) => {
    const x = d.tile.x + 0.5, y = d.tile.y + 0.5;
    if (own[d.tile.y * W + d.tile.x]! < 0) return { index, brittle: -1 };
    const z = height_(x, y), yaw = (-d.rotation * 3.141592653589793) / 180, C = cosine(yaw), S = sine(yaw);
    let last = -1;
    for (const q of partsOf(set, d.piece, index * 37 + 5)) {
      const px = x + q.dx * C + q.dz * S, py = y - q.dx * S + q.dz * C;
      const wood = BRITTLE.has(q.p[1]) && d.piece !== 'esse';
      // What stands on something goes with it.
      const of = wood ? (q.dy > 0.3 && last >= 0 ? last : (last = breakable(q.p[1], px, py, z, 0.5 * q.p[2] * q.size))) : -1;
      pieces.push({ p: q.p, x: px, y: py, z: z + q.dy, yaw: yaw + q.yaw, size: q.size, of });
      place(q.p, px, py, z + q.dy, yaw + q.yaw, q.size, of);
    }
    for (const [lx, lz, hx, hy, lo, hi] of SOLID_DECOR[d.piece] ?? []) addSolid({ x: x + lx * C + lz * S, y: y - lx * S + lz * C, ux: C, uy: -S, hx, hy, lo: z + lo, hi: z + hi, of: -1 });
    return { index, brittle: last };
  });

  // A railing where one floor ends high over the next.
  for (const p of portals) {
    const flat = p.side === 'N' || p.side === 'S', s = p.side === 'S' || p.side === 'E' ? 1 : -1, mx = (p.x0 + p.x1) / 2, my = (p.y0 + p.y1) / 2;
    const ha = areaHeight(areas[p.a]!, mx, my), hb = areaHeight(areas[p.b]!, mx, my);
    if (Math.abs(ha - hb) < 0.7) continue;
    // `a` lies on the near side of the line, `b` beyond it.
    const back = (ha > hb ? -s : s) * 0.35, len = Math.max(p.x1 - p.x0, p.y1 - p.y0), z = Math.max(ha, hb);
    addSolid({ x: mx + (flat ? 0 : back), y: my + (flat ? back : 0), ux: flat ? 1 : 0, uy: flat ? 0 : 1, hx: len / 2, hy: 0.2, lo: z, hi: z + 0.95, of: -1 });
  }

  // ---------------------------------------------------------------- ledges to climb, with something at the top
  const busy = (x: number, y: number, r: number) => solids.some((s) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < (r + Math.max(s.hx, s.hy)) * (r + Math.max(s.hx, s.hy)));
  areas.forEach((a, i) => {
    if (a.rise || a.kind === 'gang' || Math.min(a.w, a.h) < 18) return;
    const seed = a.seed ?? i, o = outlines[i]!, c = a.ceiling ?? 5;
    // Under a vault there is less room along the walls.
    const room = a.open ? 5.5 : natural ? c - 3.4 : c * 0.62 - 2.2, steps = Math.max(0, Math.min(5, Math.floor(room / 1.05)));
    if (steps < 2) return;
    const walls = o.edges.filter((e) => e.other < 0);
    const count = a.w * a.h > 1500 ? 2 : 1;
    let made = 0;
    for (let t = 0; t < 26 && made < count; t++) {
      // Follow the wall from somewhere, a block for every step up.
      let k = Math.floor(dice(seed, t, 41) * walls.length), at = dice(seed, t, 42);
      const way: { x: number; y: number; yaw: number; w: number; d: number }[] = [];
      let good = true;
      for (let s = 0; s <= steps && good; s++) {
        const top = s === steps, w = top ? 3.4 : 1.7 - s * 0.05, d = top ? 2.3 : 1.55;
        const e = walls[k];
        if (!e) { good = false; break; }
        const len = Math.sqrt((e.x1 - e.x0) ** 2 + (e.y1 - e.y0) ** 2);
        const px = e.x0 + (e.x1 - e.x0) * at, py = e.y0 + (e.y1 - e.y0) * at, back = d / 2 - (natural ? 0.5 : 0.12);
        const x = px + e.nx * back, y = py + e.ny * back;
        const q = own[Math.floor(py + e.ny * d) * W + Math.floor(px + e.nx * d)];
        if (len < 0.6 || q !== i || !clearOf(x, y, top ? 1.8 : 0.9) || busy(x, y, w / 2 + 0.2) || way.some((v) => (v.x - x) ** 2 + (v.y - y) ** 2 < 4)) { good = false; break; }
        way.push({ x, y, yaw: 0, w, d });
        const v = way[way.length - 1]! as { nx?: number; ny?: number };
        v.nx = e.nx;
        v.ny = e.ny;
        // On along the wall to the next one.
        let go = s === steps - 1 ? 3.5 : 2.55 + s * 0.1, u = at * len;
        for (let n = 0; n < 8 && go > 0; n++) {
          const f = walls[k]!, l = Math.sqrt((f.x1 - f.x0) ** 2 + (f.y1 - f.y0) ** 2);
          if (u + go <= l) { at = (u + go) / l; go = 0; break; }
          go -= l - u;
          u = 0;
          const next = walls[(k + 1) % walls.length]!;
          if (Math.abs(next.x0 - f.x1) + Math.abs(next.y0 - f.y1) > 0.1) { good = false; break; }
          k = (k + 1) % walls.length;
          at = 0;
        }
      }
      if (!good || way.length !== steps + 1) continue;
      const base = Math.min(...way.map((v) => ground(v.x, v.y)));
      way.forEach((v, s) => {
        const n = v as typeof v & { nx: number; ny: number }, top = s === steps;
        // Yaw of a face that looks along (nx, ny), without the engine's own arctangent.
        const hi = base + (s + 1) * 1.05, lo = top && steps > 2 ? hi - 0.55 : ground(v.x, v.y) - 0.6;
        ledges.push({ x: v.x, y: v.y, yaw: angle(n.nx, n.ny), w: v.w, d: v.d, lo, hi, kind: top ? 'hylle' : 'blokk' });
        addSolid({ x: v.x, y: v.y, ux: n.ny, uy: -n.nx, hx: v.w / 2, hy: v.d / 2, lo, hi, of: -1 });
        if (top) for (const [q, part, size] of [[-0.95, 'kiste', 0.62], [0.35, 'krukke', 0.8], [1.15, 'krukke', 0.62]] as const) {
          const x = v.x + n.ny * q - n.nx * 0.35, y = v.y - n.nx * q - n.ny * 0.35, id = breakable(part, x, y, hi, 0.5, part === 'kiste');
          pieces.push({ p: ['felles', part, 1], x, y, z: hi, yaw: angle(n.nx, n.ny) + (part === 'kiste' ? 0 : q), size, of: id });
          place(['felles', part, 1], x, y, hi, angle(n.nx, n.ny) + (part === 'kiste' ? 0 : q), size, id);
        }
      });
      made++;
    }
  });

  // ---------------------------------------------------------------- what gathers along the walls
  for (const o of outlines) for (const e of o.edges) {
    const a = areas[e.area]!;
    if (e.other >= 0 || (a.rise && a.steps)) continue;
    const len = Math.sqrt((e.x1 - e.x0) ** 2 + (e.y1 - e.y0) ** 2), n = e.cleft ? 0 : Math.round(len / 2.7);
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, wx = e.x0 + (e.x1 - e.x0) * t, wy = e.y0 + (e.y1 - e.y0) * t, s = dice(Math.round(wx * 9), Math.round(wy * 9), 7);
      if (s > (a.kind === 'gang' || a.rise ? 0.34 : 0.5)) continue;
      const list = EDGES[set], sum = list.reduce((q, l) => q + l[0], 0);
      let pick = dice(Math.round(wx * 9), Math.round(wy * 9), 8) * sum;
      const p = (list.find((l) => (pick -= l[0]) < 0) ?? list[0]!)[1], size = 0.8 + dice(Math.round(wx * 9), Math.round(wy * 9), 9) * 0.4;
      const wood = BRITTLE.has(p[1]), many = wood && s < 0.24 ? 3 : 1;
      for (let m = 0; m < many; m++) {
        const off = 0.62 + (m === 2 ? 0.75 : 0), slide = m === 1 ? 0.95 : m === 2 ? 0.45 : 0, k = size * (m ? 0.82 : 1);
        const x = wx + e.nx * off + ((e.x1 - e.x0) / len) * slide, y = wy + e.ny * off + ((e.y1 - e.y0) / len) * slide;
        if (own[Math.floor(y) * W + Math.floor(x)] !== e.area || !clearOf(x, y, 0.2, true) || busy(x, y, 0.35)) continue;
        const z = height_(x, y), yaw = dice(Math.round(x * 9), Math.round(y * 9), 10) * 6.28;
        const id = wood ? breakable(p[1], x, y, z, 0.5 * p[2] * k) : -1;
        pieces.push({ p, x, y, z, yaw, size: k, of: id });
        place(p, x, y, z, yaw, k, id);
      }
    }
  }
  const solidsAt = (tx: number, ty: number): readonly Solid[] => solidBin.get(Math.floor(ty / CELL) * CW + Math.floor(tx / CELL)) ?? NOTHING;
  return { width: W, height: H, natural, outlines, portals, own, pool, poolKind, far, solids, pieces, decor, ledges, daises, brittle, lie, ground, height_, wallsAt, solidsAt };
}

/** The yaw that looks along (x, y): atan2(x, y), worked out by hand so every machine gets the same. */
export function angle(x: number, y: number): number {
  const ax = Math.abs(x), ay = Math.abs(y), q = Math.max(ax, ay) > 0 ? Math.min(ax, ay) / Math.max(ax, ay) : 0, s = q * q;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * q + q;
  if (ax > ay) r = 1.57079637 - r;
  if (y < 0) r = 3.14159274 - r;
  return x < 0 ? -r : r;
}

/** Room for a body of this size, clear of the walls. */
export function roomFor(outline: Outline, x: number, y: number, r: number): boolean {
  if (!insideLoop(outline.pts, x, y)) return false;
  for (const e of outline.edges) if (e.other < 0 && toEdge(e, x, y) < r) return false;
  return true;
}
/** The tile nearest (x, y) with that much room round it (which is not taken), or null. */
export function nearestRoom(outline: Outline, at: TilePos, r: number, taken: (x: number, y: number) => boolean): TilePos | null {
  for (let ring = 0; ring < 26; ring++) {
    let best: TilePos | null = null, bd = 1e9;
    for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
      const x = at.x + i, y = at.y + j, d = i * i + j * j;
      if (d < bd && !taken(x, y) && roomFor(outline, x + 0.5, y + 0.5, r)) { bd = d; best = { x, y }; }
    }
    if (best) return best;
  }
  return null;
}
export type { Area as ReliefArea };
