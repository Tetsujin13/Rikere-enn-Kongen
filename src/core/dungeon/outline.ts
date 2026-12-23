// The outline of every room and corridor: round halls, crosses, bent passages,
// caves with bays. A room keeps the box it was given; the outline lies inside
// it, and wherever two rooms meet they share one opening, so the way through
// is always seamless. Pure: only + − × ÷ and sqrt, so server and client agree.

import type { CastleLayout, Side4 } from '../types';
import type { TilesetId } from './tilesets';

type Area = CastleLayout['areas'][number];

export const FORMS = {
  auto: 'La spillet velge',
  rekt: 'Firkantet',
  aatte: 'Åttekantet',
  rund: 'Rund',
  kors: 'Kors',
  timeglass: 'Timeglass',
  apsis: 'Med rund ende',
  nisjer: 'Med nisjer',
  spiss: 'Avlang åttekant',
  vinkel: 'Vinkel',
  hule: 'Hule',
  bukter: 'Hule med bukter',
  kloeft: 'Kløft',
  sving: 'Svingete gang',
  knekk: 'Gang med knekk',
  rotunde: 'Gang med rundt rom',
} as const;
export type FormId = keyof typeof FORMS;

/** Grown, not built. */
export const NATURAL: ReadonlySet<TilesetId> = new Set<TilesetId>(['gruve', 'grotte', 'skog', 'isen', 'slagg']);

/** One stretch of outline: rock behind it (other −1) or the way into another room. (nx, ny) points into the room. */
export interface Edge { x0: number; y0: number; x1: number; y1: number; nx: number; ny: number; area: number; other: number; /** In a cleft nobody fits into: which way the wall it is in looks. */ cleft?: [number, number] }
export interface Portal { a: number; b: number; /** Side of `a` it is on. */ side: Side4; x0: number; y0: number; x1: number; y1: number }
export interface Outline { form: FormId; edges: Edge[]; pts: [number, number][] }

/** A number 0–1 that only depends on the whole numbers given. */
export function dice(a: number, b = 0, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** Soft noise, 0–1. */
export function noise(x: number, y: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = dice(i, j, seed), q = dice(i + 1, j, seed), r = dice(i, j + 1, seed), s = dice(i + 1, j + 1, seed);
  return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b;
}
const PI = 3.141592653589793;
/** Sine without the engine's own (which may differ in the last digit). */
export function sine(a: number): number {
  let x = a - 2 * PI * Math.floor((a + PI) / (2 * PI));
  if (x > PI / 2) x = PI - x;
  if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - q / 110)))));
}
export const cosine = (a: number): number => sine(a + PI / 2);

const flip: Record<Side4, Side4> = { N: 'S', S: 'N', E: 'W', W: 'E' };
const passage = (a: Area): boolean => !!a.rise || a.kind === 'gang';

/** Where rooms open into each other: once per pair and side. */
export function portalsOf(areas: readonly Area[]): Portal[] {
  const out: Portal[] = [];
  for (let i = 0; i < areas.length; i++) for (let j = i + 1; j < areas.length; j++) {
    const a = areas[i]!, b = areas[j]!;
    const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w), y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
    let side: Side4 | null = null;
    if (x1 - x0 >= 2.5) side = a.y + a.h === b.y ? 'S' : b.y + b.h === a.y ? 'N' : null;
    if (!side && y1 - y0 >= 2.5) side = a.x + a.w === b.x ? 'E' : b.x + b.w === a.x ? 'W' : null;
    if (!side) continue;
    const flat = side === 'N' || side === 'S';
    // A slope only opens at its top and bottom.
    const shut = (r: Area, s: Side4) => !!r.rise && s !== r.up && s !== flip[r.up ?? 'N'];
    if (shut(a, side) || shut(b, flip[side])) continue;
    let lo = flat ? x0 : y0, hi = flat ? x1 : y1;
    const seed = (a.seed ?? i) * 31 + (b.seed ?? j) * 17;
    const built = (a.steps && !!a.rise) || (b.steps && !!b.rise);
    // Stairs open over their whole width; other ways through are narrower than the room and seldom in the middle.
    const most = built ? 99 : passage(a) || passage(b) ? 6.2 + dice(seed, 1) * 1.6 : 11;
    const len = hi - lo, want = Math.min(built ? len : Math.max(3, len - 1), most);
    const slack = len - want, at = lo + slack * (0.5 + (dice(seed, 2) - 0.5) * 0.85);
    lo = Math.round(at * 4) / 4;
    hi = Math.round((at + want) * 4) / 4;
    const line = side === 'S' ? b.y : side === 'N' ? a.y : side === 'E' ? b.x : a.x;
    out.push(flat ? { a: i, b: j, side, x0: lo, y0: line, x1: hi, y1: line } : { a: i, b: j, side, x0: line, y0: lo, x1: line, y1: hi });
  }
  return out;
}

type Chain = [number, number][];
/** Value of a chain at t (from the left, or the right, where it jumps). */
function evalAt(c: Chain, t: number, after: boolean): number {
  let i = 0;
  while (i < c.length - 1 && (after ? c[i + 1]![0] <= t : c[i + 1]![0] < t)) i++;
  const p = c[i]!, q = c[Math.min(c.length - 1, i + 1)]!;
  if (q[0] - p[0] < 1e-6) return q[1];
  const k = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0])));
  return p[1] + (q[1] - p[1]) * k;
}
/** Widens the room between t = a and b so that the wall is no further in than v. */
function open(c: Chain, a: number, b: number, v: number, flank: number, L: number): Chain {
  const out: Chain = [];
  const a0 = Math.max(0, a - flank), b0 = Math.min(L, b + flank);
  for (const p of c) if (p[0] < a0 - 1e-6) out.push(p);
  if (a > 1e-6) out.push([a0, evalAt(c, a0, false)]);
  out.push([a, Math.min(v, evalAt(c, a, true))]);
  for (const p of c) if (p[0] > a + 1e-6 && p[0] < b - 1e-6 && p[1] < v) out.push(p);
  out.push([b, Math.min(v, evalAt(c, b, false))]);
  if (b < L - 1e-6) out.push([b0, evalAt(c, b0, true)]);
  for (const p of c) if (p[0] > b0 + 1e-6) out.push(p);
  return out;
}

/** Which form a room gets when nobody chose one. */
export function formOf(a: Area, natural: boolean): FormId {
  if (a.form && a.form !== 'auto') return a.form;
  if (a.rise && a.steps) return 'rekt';
  const s = a.seed ?? a.x * 7 + a.y * 13, r = dice(s, 5), long = Math.max(a.w, a.h), short = Math.min(a.w, a.h);
  if (passage(a)) return natural ? 'sving' : long > 13 && short >= 7 && r < 0.4 ? 'rotunde' : r < 0.75 ? 'knekk' : 'nisjer';
  if (natural) return short < 15 ? 'hule' : (['bukter', 'hule', 'kloeft', 'bukter'] as const)[Math.floor(r * 4)]!;
  if (a.pillars) return (['kors', 'aatte', 'apsis', 'nisjer'] as const)[Math.floor(r * 4)]!;
  if (short < 14) return (['aatte', 'apsis', 'rund', 'spiss'] as const)[Math.floor(r * 4)]!;
  return long / short > 1.5 ? (['timeglass', 'spiss', 'apsis', 'nisjer', 'vinkel'] as const)[Math.floor(r * 5)]! : (['rund', 'kors', 'aatte', 'timeglass', 'vinkel', 'apsis'] as const)[Math.floor(r * 6)]!;
}

/** Walls of a form as insets from the two long sides: t along the room, then how far in. */
function sides(form: FormId, L: number, B: number, seed: number, mouths: [number, number][]): [Chain, Chain] {
  const same = (c: Chain): [Chain, Chain] => [c, c.map((p) => [...p] as [number, number])];
  const m = Math.min(L, B);
  switch (form) {
    case 'aatte': case 'spiss': {
      const k = form === 'aatte' ? 0.28 : 0.24, c = m * k, d = form === 'aatte' ? c : Math.min(L * 0.3, c * 1.7);
      return same([[0, c], [d, 0], [L - d, 0], [L, c]]);
    }
    case 'rund': {
      const c: Chain = [], n = m > 20 ? 10 : 8;
      for (let i = 0; i <= n; i++) { const a = ((i + 0.5) / (n + 1)) * PI; c.push([(L / 2) * (1 - cosine(a) / cosine(PI / 2 / (n + 1))), (B / 2) * (1 - sine(a))]); }
      return same(c);
    }
    case 'kors': {
      const a = L * 0.27, d = B * 0.22;
      return same([[0, d], [a, d], [a, 0], [L - a, 0], [L - a, d], [L, d]]);
    }
    case 'timeglass': {
      const d = B * 0.2;
      return same([[0, 0], [L * 0.3, 0], [L * 0.42, d], [L * 0.58, d], [L * 0.7, 0], [L, 0]]);
    }
    case 'apsis': {
      const r = Math.min(B / 2, L * 0.45), turn = dice(seed, 8) < 0.5, c: Chain = [[0, 0]];
      for (let i = 0; i <= 4; i++) { const a = (i / 4.6) * (PI / 2); c.push([L - r + r * sine(a) / sine((4 / 4.6) * (PI / 2)), (B / 2) * (1 - cosine(a))]); }
      return same(turn ? c.map(([t, s]) => [L - t, s] as [number, number]).reverse() : c);
    }
    case 'nisjer': {
      const d = Math.min(1.7, B * 0.16), n = Math.max(1, Math.floor(L / 8.5)), c: Chain = [[0, d]];
      for (let i = 0; i < n; i++) { const t = ((i + 0.5) * L) / n, w = Math.min(2.2, L / n / 4); c.push([t - w, d], [t - w, 0], [t + w, 0], [t + w, d]); }
      c.push([L, d]);
      return same(c);
    }
    case 'vinkel': {
      const a = L * 0.46, d = B * 0.42, cut: Chain = [[0, d], [a - 2, d], [a + 1, 0], [L, 0]], full: Chain = [[0, 0], [L, 0]];
      const back = dice(seed, 9) < 0.5 ? cut : cut.map(([t, s]) => [L - t, s] as [number, number]).reverse();
      return dice(seed, 10) < 0.5 ? [back, full] : [full, back];
    }
    case 'hule': case 'bukter': case 'kloeft': {
      // Bays and noses: a slow wave each side, closed in towards the ends.
      const deep = form === 'hule' ? 0.2 : form === 'bukter' ? 0.34 : 0.3, wave = form === 'bukter' ? 11 : form === 'kloeft' ? 15 : 17;
      const one = (k: number): Chain => {
        const c: Chain = [], n = Math.max(3, Math.round(L / 3.4));
        for (let i = 0; i <= n; i++) {
          const t = (i / n) * L, e = Math.min(t, L - t) / Math.max(4, L * 0.22);
          const end = e < 1 ? (1 - Math.sqrt(1 - (1 - e) * (1 - e))) * 0.62 : 0;
          const w = noise(t / wave + 3, 0.5, seed * 3 + k), f = noise(t / 4.2, 0.5, seed * 3 + k + 50);
          let d = Math.max(0, w - 0.3) * 1.43 * deep + (f - 0.4) * 0.05;
          // A canyon leans the same way on both sides.
          if (form === 'kloeft') d = Math.max(0, 0.16 + (k ? -1 : 1) * (noise(t / wave, 2.5, seed) - 0.5) * 0.75);
          c.push([t, Math.max(0, Math.min(0.72, end + d)) * (B / 2)]);
        }
        return c;
      };
      return [one(0), one(1)];
    }
    case 'sving': case 'knekk': case 'rotunde': {
      // A way from one mouth to the other. It swings from side to side, and is never one width for long.
      const [p, q] = mouths as [[number, number], [number, number]];
      const c0 = (p[0] + p[1]) / 2, c1 = (q[0] + q[1]) / 2, w0 = p[1] - p[0], w1 = q[1] - q[0];
      const l: Chain = [], r: Chain = [];
      const put = (t: number, mid: number, wide: number) => {
        const h = Math.min(wide, B) / 2, x = Math.max(h, Math.min(B - h, mid));
        l.push([t, x - h]);
        r.push([t, B - x - h]);
      };
      put(0, c0, w0);
      if (form === 'sving') {
        const n = Math.max(3, Math.round(L / 3.2)), amp = Math.max(0, B / 2 - 2.6), ph = dice(seed, 3) < 0.5 ? 1 : -1, turns = Math.max(0.5, L / 26);
        for (let i = 1; i < n; i++) {
          const u = i / n, fade = Math.min(1, Math.min(u, 1 - u) * 4);
          const mid = c0 + (c1 - c0) * u + (B / 2 - (c0 + (c1 - c0) * u)) * 0.5 * fade + ph * sine(u * turns * 2 * PI) * amp * 0.95 * fade;
          put(u * L, mid, 4.6 + noise(u * L / 5, 1.5, seed) * 4.6);
        }
      } else if (form === 'knekk') {
        const ph = dice(seed, 3) < 0.5 ? 1 : -1, w = Math.min(6.4, B * 0.7), side = ph > 0 ? B - w / 2 : w / 2;
        if (L > 9) { put(Math.min(3.2, L * 0.24), c0, w0); put(L * 0.42, side, w); put(L * 0.62, side, w); put(L - Math.min(3.2, L * 0.24), c1, w1); }
      } else {
        const R = Math.min(B / 2, L * 0.34), n = 4;
        put(L / 2 - R, c0 + (c1 - c0) * 0.3, Math.min(w0, w1));
        for (let i = 0; i <= n; i++) { const a = ((i + 0.5) / (n + 1)) * PI; put(L / 2 - R * cosine(a), B / 2, Math.max(5, 2 * R * sine(a))); }
        put(L / 2 + R, c0 + (c1 - c0) * 0.7, Math.min(w0, w1));
      }
      put(L, c1, w1);
      return [l, r];
    }
    default: {
      // Not even a plain room has bare corners.
      const c = B > 9 && L > 9 ? Math.min(1.6, m * 0.08) : 0;
      return same(c ? [[0, c], [c, 0], [L - c, 0], [L, c]] : [[0, 0], [L, 0]]);
    }
  }
}

/** Outlines of all rooms, with the openings between them. */
export function outlinesOf(areas: readonly Area[], natural: boolean): { outlines: Outline[]; portals: Portal[] } {
  const portals = portalsOf(areas);
  const taken = (x: number, y: number, self: number, m: number) => areas.some((a, i) => i !== self && x > a.x - m && x < a.x + a.w + m && y > a.y - m && y < a.y + a.h + m);
  const outlines = areas.map((a, i): Outline => {
    const wild = natural && !a.open && !(a.rise && a.steps);
    const mine = portals.filter((p) => p.a === i || p.b === i).map((p) => ({ p, side: p.a === i ? p.side : flip[p.side], other: p.a === i ? p.b : p.a }));
    // Passages run between their mouths; rooms along their longer side.
    let alongX = a.w > a.h;
    if (a.rise) alongX = a.up === 'E' || a.up === 'W';
    else if (passage(a)) {
      const ends = (x: boolean) => mine.filter((m) => (m.side === 'E' || m.side === 'W') === x).length;
      if (ends(true) !== ends(false)) alongX = ends(true) > ends(false);
    }
    const L = alongX ? a.w : a.h, B = alongX ? a.h : a.w;
    const range = (p: Portal): [number, number] => (p.side === 'E' || p.side === 'W' ? [p.y0 - a.y, p.y1 - a.y] : [p.x0 - a.x, p.x1 - a.x]);
    const endOf = (s: Side4) => (alongX ? (s === 'W' ? 0 : s === 'E' ? 1 : -1) : s === 'N' ? 0 : s === 'S' ? 1 : -1);
    const mouth = (e: number): [number, number] => {
      const all = mine.filter((m) => endOf(m.side) === e).map((m) => range(m.p));
      return all.length ? [Math.min(...all.map((r) => r[0])), Math.max(...all.map((r) => r[1]))] : [B / 2 - Math.min(2.5, B / 2), B / 2 + Math.min(2.5, B / 2)];
    };
    const seed = a.seed ?? i;
    let form = formOf(a, natural);
    if (L < 6 || B < 6) form = passage(a) && natural && L >= 6 ? 'sving' : 'rekt';
    const mouths = [mouth(0), mouth(1)] as [[number, number], [number, number]];
    let [l, r] = sides(form, L, B, seed, mouths);
    const flank = wild ? 1.6 : 0;
    for (const m of mine) {
      const e = endOf(m.side), [lo, hi] = range(m.p);
      if (e >= 0) {
        const d = Math.min(2.4, L / 3), t0 = e ? L - d : 0, t1 = e ? L : d;
        l = open(l, t0, t1, lo, wild ? 2 : 0, L);
        r = open(r, t0, t1, B - hi, wild ? 2 : 0, L);
      } else if ((m.side === 'N' || m.side === 'W')) l = open(l, lo, hi, 0, flank, L);
      else r = open(r, lo, hi, 0, flank, L);
    }
    // Never narrower than a wide body needs.
    const least = Math.min(B, 4.2);
    for (const c of [l, r]) for (const p of c) { const o = evalAt(c === l ? r : l, p[0], true), over = p[1] + o - (B - least); if (over > 0) p[1] = Math.max(0, p[1] - over); }
    // Once round: down the first side, back up the other.
    const loop: [number, number][] = [...l.map(([t, s]): [number, number] => [t, s]), ...r.slice().reverse().map(([t, s]): [number, number] => [t, B - s])];
    const world = loop.map(([t, s]): [number, number] => (alongX ? [a.x + t, a.y + s] : [a.x + s, a.y + t]));
    const round = (v: number) => Math.round(v * 100) / 100;
    let pts: [number, number][] = [];
    for (const p of world) { const q: [number, number] = [round(p[0]), round(p[1])], last = pts[pts.length - 1]; if (!last || Math.abs(last[0] - q[0]) + Math.abs(last[1] - q[1]) > 0.05) pts.push(q); }
    if (pts.length > 1) { const f = pts[0]!, e = pts[pts.length - 1]!; if (Math.abs(f[0] - e[0]) + Math.abs(f[1] - e[1]) <= 0.05) pts.pop(); }
    // Which way round it goes decides which side is in.
    const area2 = pts.reduce((n, p, k) => { const q = pts[(k + 1) % pts.length]!; return n + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (area2 < 0) pts = pts.reverse();
    // Openings are stretches of their own.
    const edges: Edge[] = [];
    const add = (x0: number, y0: number, x1: number, y1: number, other: number, cleft?: [number, number]) => {
      const len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
      if (len < 0.02) return;
      edges.push({ x0, y0, x1, y1, nx: -(y1 - y0) / len, ny: (x1 - x0) / len, area: i, other, ...(cleft ? { cleft } : {}) });
    };
    pts.forEach((p, k) => {
      const q = pts[(k + 1) % pts.length]!;
      const onX = Math.abs(p[0] - q[0]) < 0.011, onY = Math.abs(p[1] - q[1]) < 0.011;
      const cuts = mine.filter(({ p: o }) => (o.side === 'E' || o.side === 'W' ? onX && Math.abs(p[0] - o.x0) < 0.011 && Math.min(p[1], q[1]) <= o.y0 + 0.02 && Math.max(p[1], q[1]) >= o.y1 - 0.02 : onY && Math.abs(p[1] - o.y0) < 0.011 && Math.min(p[0], q[0]) <= o.x0 + 0.02 && Math.max(p[0], q[0]) >= o.x1 - 0.02));
      const s = onX ? Math.sign(q[1] - p[1]) : Math.sign(q[0] - p[0]);
      cuts.sort((u, v) => ((onX ? u.p.y0 : u.p.x0) - (onX ? v.p.y0 : v.p.x0)) * s);
      let [cx, cy] = p;
      for (const { p: o, other } of cuts) {
        const f = s > 0 ? [o.x0, o.y0] : [o.x1, o.y1], e = s > 0 ? [o.x1, o.y1] : [o.x0, o.y0];
        add(cx, cy, f[0]!, f[1]!, -1);
        add(f[0]!, f[1]!, e[0]!, e[1]!, other);
        [cx, cy] = e as [number, number];
      }
      if (cuts.length || !wild) { wallPiece(cx, cy, q[0], q[1]); return; }
      // Rock is never straight for long.
      const len = Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2), n = Math.max(1, Math.round(len / 3.6));
      let px = cx, py = cy;
      for (let j = 1; j <= n; j++) {
        const u = j / n, out = j === n ? 0 : dice(seed, k, j) * 0.75, nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
        const x = p[0] + (q[0] - p[0]) * u + nx * out, y = p[1] + (q[1] - p[1]) * u + ny * out;
        wallPiece(px, py, round(x), round(y));
        px = round(x);
        py = round(y);
      }
    });
    /** A length of wall; now and then a cleft runs into it, too narrow for anyone. */
    function wallPiece(x0: number, y0: number, x1: number, y1: number): void {
      const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
      const key = dice(Math.round(x0 * 7 + x1 * 3), Math.round(y0 * 7 + y1 * 3), 77);
      if (len < (wild ? 2.6 : 4.5) || a.open || (a.rise && a.steps) || key > (wild ? 0.2 : 0.13)) { add(x0, y0, x1, y1, -1); return; }
      const ux = dx / len, uy = dy / len, at = len * (0.35 + 0.3 * dice(Math.round(x0 * 5), Math.round(y1 * 5), 78));
      const half = 0.27, deep = wild ? 1.5 + key * 7 : 1.1;
      const bx = x0 + ux * at + uy * (deep + 1.2), by = y0 + uy * at - ux * (deep + 1.2);
      if (taken(bx, by, i, 1.5)) { add(x0, y0, x1, y1, -1); return; }
      const f = (s: number, d: number): [number, number] => [round(x0 + ux * (at + s) + uy * d), round(y0 + uy * (at + s) - ux * d)];
      const lean = wild ? (key * 5 - 0.5) * 1.4 : 0;
      const path = wild ? [f(-half, 0), f(-half * 0.8 + lean * 0.5, deep * 0.55), f(lean, deep), f(half * 0.9 + lean * 0.5, deep * 0.5), f(half, 0)] : [f(-half, 0), f(-half, deep), f(half, deep), f(half, 0)];
      let from: [number, number] = [x0, y0];
      path.forEach((p, n) => { add(from[0], from[1], p[0], p[1], -1, n > 0 ? [-uy, ux] : undefined); from = p; });
      add(from[0], from[1], x1, y1, -1);
    }
    return { form, edges, pts: edges.map((e): [number, number] => [e.x0, e.y0]) };
  });
  return { outlines, portals };
}

/** Is a point inside a loop? */
export function insideLoop(pts: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!, b = pts[j]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
}
