// Hair, beards and what is worn on the face. Every lock is laid out strand by
// strand: it leaves the scalp the way it is combed, falls, and is pushed out of
// whatever it meets: the skull, the neck, the shoulders and the cape.

import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { HAIRS } from '../../core/hero/look';

type P3 = [number, number, number];
/** Where things are on this particular head, in metres in the rest pose. */
export interface HeadPlan {
  centre: THREE.Vector3;
  /** Distance from the centre to the skin in a direction. */
  skin(x: number, y: number, z: number): number;
  eye: THREE.Vector3;
  eyeR: number;
  lobe: THREE.Vector3;
  nose: THREE.Vector3;
  mouth: THREE.Vector3;
  mouthW: number;
  chin: THREE.Vector3;
  brow: THREE.Vector3;
  neck: THREE.Vector3;
  /** Shoulder joint (left), and how much the clothes add. */
  shoulder: THREE.Vector3;
  cloth: number;
  /** 1 for a grown human head. */
  scale: number;
}
export type Swatch = 'har' | 'skjegg' | 'gull' | 'staal' | 'bein' | 'laer' | 'glass' | 'stein' | 'horn' | 'stoff';

/** Collects triangles with a place in the picture for each corner. */
export class Pile {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  constructor(private place: (s: Swatch, u: number, v: number) => [number, number]) {}
  corner(p: P3, n: P3, s: Swatch, u: number, v: number): number {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(...this.place(s, u, v));
    return this.pos.length / 3 - 1;
  }
  geometry(g: THREE.BufferGeometry, m: THREE.Matrix4, s: Swatch): void {
    const q = g.index ? g : g, p = q.getAttribute('position'), n = q.getAttribute('normal'), uv = q.getAttribute('uv'), o = this.pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m);
      b.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.corner([a.x, a.y, a.z], [b.x, b.y, b.z], s, uv ? uv.getX(i) : 0.5, uv ? uv.getY(i) : 0.5);
    }
    if (q.index) for (let i = 0; i < q.index.count; i++) this.idx.push(o + q.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(o + i);
  }
}

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const deg = Math.PI / 180;
/** Lowest elevation where hair grows, by angle from the front (degrees). */
function hairline(az: number): number {
  const a = Math.min(180, Math.abs(az) / deg), T: [number, number][] = [[0, 29], [30, 31], [50, 27], [62, 12], [74, -4], [84, -6], [96, 10], [108, 8], [122, -14], [145, -30], [180, -36]];
  for (let i = 1; i < T.length; i++) if (a <= T[i]![0]) { const [a0, e0] = T[i - 1]!, [a1, e1] = T[i]!; return (e0 + ((a - a0) / (a1 - a0)) * (e1 - e0)) * deg; }
  return -32 * deg;
}
export { hairline };

interface Combed {
  /** Which way the lock leaves (a pull on the direction). */
  comb: (d: THREE.Vector3) => THREE.Vector3;
  length: (d: THREE.Vector3, az: number, r: number) => number;
  /** Stands off the scalp (metres), and how much it lifts at the root. */
  off: number;
  lift: number;
  fall: number;
  wave?: number;
  curl?: number;
  width: number;
  only?: (az: number, el: number) => boolean;
  gather?: THREE.Vector3;
  many?: number;
}

export function growHair(pile: Pile, plan: HeadPlan, style: number, low: boolean, cover: 'ingen' | 'hatt' | 'hette'): void {
  const id = HAIRS[style]?.id ?? 'kort';
  if (id === 'skallet' || id === 'snau' || cover === 'hette') return;
  const k = plan.scale, rng = createRng(400 + style * 31), C = plan.centre;
  const back = v(0, 0.15, -1);
  const S: Record<string, Combed> = {
    kort: { comb: (d) => v(d.x * 0.5, 0.1, d.z > 0.3 ? 0.9 : -0.9), length: (_, az, r) => (Math.abs(az) < 0.9 ? 0.05 : 0.042) + r * 0.012, off: 0.006, lift: 0.45, fall: 0.15, width: 0.021 },
    bakover: { comb: () => back, length: (d, _a, r) => 0.1 + Math.max(0, d.y) * 0.05 + r * 0.02, off: 0.007, lift: 0.3, fall: 0.05, width: 0.022 },
    lugg: { comb: (d) => v(d.x > -0.15 ? 1.1 : -0.7, -0.15, d.z > 0.15 ? 0.45 : -0.7), length: (d, az, r) => (Math.abs(az) < 1.1 && d.y > 0.4 ? 0.13 : 0.07) + r * 0.02, off: 0.008, lift: 0.5, fall: 0.55, width: 0.022 },
    rufsete: { comb: (d) => v(d.x * 1.4 + 0.3, 0.35, d.z * 0.9 + 0.1), length: (_d, _a, r) => 0.075 + r * 0.045, off: 0.01, lift: 1.0, fall: 0.35, wave: 0.6, width: 0.024 },
    halvlangt: { comb: (d) => v(d.x > 0 ? 1 : -1, 0, d.z > 0.2 ? 0.1 : -0.5), length: (d, _a, r) => 0.2 + Math.max(0, d.y) * 0.1 + r * 0.03, off: 0.009, lift: 0.2, fall: 1.0, wave: 0.15, width: 0.026 },
    langt: { comb: (d) => v(d.x > 0 ? 1 : -1, 0, -0.25), length: (d, az, r) => 0.36 + Math.max(0, d.y) * 0.12 + (Math.abs(az) > 2 ? 0.1 : 0) + r * 0.05, off: 0.01, lift: 0.18, fall: 1.0, wave: 0.18, width: 0.028 },
    bob: { comb: (d) => v(d.x > 0 ? 1 : -1, 0, d.z > 0.4 ? 0.5 : -0.2), length: (d) => 0.15 + Math.max(0, d.y) * 0.13, off: 0.014, lift: 0.2, fall: 1.0, width: 0.03 },
    krøller: { comb: (d) => v(d.x, 0.2, d.z), length: (_d, _a, r) => 0.075 + r * 0.03, off: 0.012, lift: 1.1, fall: 0.6, curl: 1, width: 0.024, many: 1.35 },
    hestehale: { comb: () => back, length: () => 0.3, off: 0.007, lift: 0.1, fall: 0, width: 0.024, gather: v(0, 0.25, -1.02) },
    hoyhale: { comb: () => v(0, 1, -0.5), length: () => 0.3, off: 0.007, lift: 0.1, fall: 0, width: 0.024, gather: v(0, 0.86, -0.62) },
    knute: { comb: () => v(0, 0.6, -0.8), length: () => 0.3, off: 0.007, lift: 0.1, fall: 0, width: 0.024, gather: v(0, 0.62, -0.88) },
    flette: { comb: () => back, length: () => 0.3, off: 0.007, lift: 0.1, fall: 0, width: 0.024, gather: v(0, 0.02, -1.02) },
    fletter: { comb: (d) => v(d.x > 0 ? 1 : -1, -0.2, -0.2), length: () => 0.3, off: 0.007, lift: 0.1, fall: 0, width: 0.024, gather: v(0.86, -0.2, -0.42) },
    hanekam: { comb: (d) => v(0, 1, d.z * 0.4 - 0.5), length: (d) => 0.1 + Math.max(0, d.y) * 0.03, off: 0.004, lift: 2.4, fall: 0, width: 0.024, only: (az, el) => Math.abs(Math.sin(az) * Math.cos(el)) < 0.17, many: 2.2 },
    kriger: { comb: () => v(0, 1, -0.4), length: () => 0.3, off: 0.006, lift: 0.1, fall: 0, width: 0.023, gather: v(0, 0.95, -0.3), only: (_a, el) => el > 30 * deg },
    krone: { comb: (d) => v(d.x, -0.9, d.z), length: () => 0.045, off: 0.008, lift: 0.3, fall: 0.5, width: 0.022, only: (_a, el) => el < 34 * deg },
  };
  const s = S[id];
  if (!s) return;
  const spots: { d: THREE.Vector3; az: number; el: number }[] = [];
  const want = Math.round((low ? 46 : 118) * (s.many ?? 1)), total = want * 2.1;
  for (let i = 0; i < total; i++) {
    // Even points on a sphere, a little shaken.
    const y = 1 - (2 * (i + 0.5)) / total, r = Math.sqrt(1 - y * y), a = i * 2.39996 + (rng.next() - 0.5) * 0.2;
    const d = v(r * Math.sin(a), y, r * Math.cos(a)), az = Math.atan2(d.x, d.z), el = Math.asin(d.y);
    if (el < hairline(az) || (s.only && !s.only(az, el))) continue;
    if (cover === 'hatt' && el > 6 * deg) continue;
    spots.push({ d, az, el });
  }
  const wide = low ? 1.6 : 1;
  const nape = (id === 'flette' || id === 'hestehale') ? 1 : 0;
  for (const { d, az } of spots) {
    const r = rng.next(), R = plan.skin(d.x, d.y, d.z);
    const p = C.clone().addScaledVector(d, R - 0.004 * k), pts = [p.clone()], ups = [d.clone()];
    const gather = s.gather ? s.gather.clone() : null;
    if (gather && id === 'fletter' && d.x < 0) gather.x *= -1;
    const goal = gather ? C.clone().addScaledVector(gather.clone().normalize(), plan.skin(...(gather.clone().normalize().toArray() as P3)) + 0.006 * k) : null;
    const len = goal ? p.distanceTo(goal) * 1.35 : s.length(d, az, r) * k;
    const n = low ? 5 : goal ? 6 : len > 0.2 ? 11 : 7, step = len / n;
    const dir = s.comb(d).normalize();
    dir.addScaledVector(d, -dir.dot(d) * (s.lift > 1.5 ? 0.2 : 1)).addScaledVector(d, s.lift).normalize();
    const phase = r * 6.28, swirl = v(rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (goal) {
        // Pulled tight over the skull to where it is tied.
        const q = pts[0]!.clone().lerp(goal, t).sub(C), l = q.length();
        q.divideScalar(l);
        const h = plan.skin(q.x, q.y, q.z) + (0.004 + s.off * Math.sin(Math.PI * Math.min(1, t + 0.15))) * k;
        p.copy(C).addScaledVector(q, h);
        pts.push(p.clone());
        ups.push(q);
        continue;
      }
      // Combed near the root, pulled down further out, and never stiff.
      const hold = s.lift > 1.5 ? 1 : Math.max(0, 1 - t * 1.6);
      if (i > 1) { const c = s.comb(d).normalize(), o = p.clone().sub(C).normalize(); c.addScaledVector(o, -c.dot(o)); dir.multiplyScalar(0.7).addScaledVector(c, hold * 0.55); }
      dir.y -= s.fall * (0.25 + t * 1.3);
      if (s.wave) dir.addScaledVector(v(Math.sin(phase + t * 9) * 0.35, 0, Math.cos(phase * 1.7 + t * 8) * 0.3), s.wave);
      if (s.curl) dir.addScaledVector(v(Math.sin(phase + t * 8), Math.cos(phase + t * 8), Math.sin(phase * 2 + t * 7)), 0.75);
      dir.addScaledVector(swirl, 0.12).normalize();
      if (i === 2 && s.lift < 1.5) { const o = p.clone().sub(C).normalize(); dir.addScaledVector(o, -Math.max(0, dir.dot(o)) * 0.8).normalize(); }
      p.addScaledVector(dir, step);
      const up = clear(p, plan, s.off * (0.8 + r * 0.7) * k);
      // Long hair frames the face; only a fringe hangs into it.
      if (id !== 'lugg' && id !== 'kort' && id !== 'rufsete' && id !== 'krøller' && p.z > C.z + 0.02 * k && p.y < plan.eye.y + 0.05 * k) { const w = 0.068 * k * Math.min(1, (plan.eye.y + 0.05 * k - p.y) / (0.03 * k)); if (Math.abs(p.x) < w) { p.x = (p.x || d.x) < 0 ? -w : w; clear(p, plan, s.off * k); } }
      pts.push(p.clone());
      ups.push(up);
      if (i > 1) dir.copy(p).sub(pts[i - 1]!).normalize();
    }
    lock(pile, pts, ups, s.width * 1.5 * k * (0.8 + r * 0.45) * wide, goal ? 0.5 : 0.04, 'har', r, (goal ? 0.2 : 0.23));
  }
  if (cover === 'hatt' && !['langt', 'halvlangt', 'fletter', 'flette', 'hestehale', 'bob'].includes(id)) return;
  // What is tied up.
  const tied = (at: THREE.Vector3, down: THREE.Vector3, len: number, thick: number, end: 'hale' | 'flette') => {
    if (end === 'flette') {
      let p = at.clone();
      const dir = down.clone().normalize(), m = low ? 7 : 11;
      for (let i = 0; i < m; i++) {
        const q = p.clone().addScaledVector(dir, len / m);
        clear(q, plan, thick * 0.9);
        const t = i / m, r = thick * (1 - 0.45 * t);
        for (const e of [-1, 1]) pile.geometry(new THREE.SphereGeometry(1, low ? 6 : 8, low ? 4 : 6), new THREE.Matrix4().compose(p.clone().lerp(q, 0.5).add(v(e * r * 0.45, 0, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, e * 0.65)), v(r * 0.72, (len / m) * 0.95, r * 0.8)), 'har');
        dir.lerp(q.clone().sub(p).normalize(), 0.5);
        dir.y -= 0.35;
        dir.normalize();
        p = q;
      }
      pile.geometry(new THREE.TorusGeometry(thick * 0.55, thick * 0.2, 6, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z), 'laer');
      lock(pile, [p.clone(), p.clone().add(v(0, -0.03 * k, 0)), p.clone().add(v(0, -0.065 * k, 0))], [v(0, 0, -1), v(0, 0, -1), v(0, 0, -1)], thick * 1.2, 0.05, 'har', 0.5, 0.6);
      return;
    }
    const m = low ? 7 : 16;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * 6.283, side = v(Math.cos(a), 0, Math.sin(a)), p = at.clone().addScaledVector(side, thick * 0.3), dir = down.clone().normalize().addScaledVector(side, 0.35), pts = [p.clone()], ups = [side.clone()], n = low ? 5 : 9, L = len * (0.8 + rng.next() * 0.3);
      for (let j = 1; j <= n; j++) {
        dir.y -= 0.3;
        dir.addScaledVector(side, -0.06 * j * 0.3).normalize();
        p.addScaledVector(dir, L / n);
        clear(p, plan, thick * 0.55 + 0.004);
        pts.push(p.clone());
        ups.push(side.clone());
      }
      lock(pile, pts, ups, thick * 0.95 * (low ? 1.4 : 1), 0.04, 'har', rng.next(), 0.5);
    }
  };
  const goalOf = (g: THREE.Vector3) => { const q = g.clone().normalize(); return C.clone().addScaledVector(q, plan.skin(q.x, q.y, q.z) + 0.012 * k); };
  const ring = (at: THREE.Vector3, r: number, tilt: number) => pile.geometry(new THREE.TorusGeometry(r, r * 0.36, 6, 14), new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)), v(1, 1, 1)), 'laer');
  if (id === 'hestehale') { const g = goalOf(s.gather!); ring(g, 0.018 * k, 0.2); tied(g, v(0, -0.2, -1), 0.34 * k, 0.034 * k, 'hale'); }
  if (id === 'hoyhale') { const g = goalOf(s.gather!); ring(g, 0.02 * k, -0.9); tied(g, v(0, 0.75, -0.8), 0.42 * k, 0.036 * k, 'hale'); }
  if (id === 'kriger') { const g = goalOf(s.gather!); ring(g, 0.02 * k, -1.2); tied(g, v(0, 1, -0.6), 0.24 * k, 0.03 * k, 'hale'); }
  if (id === 'flette' && nape) { const g = goalOf(s.gather!); tied(g, v(0, -0.6, -0.8), 0.4 * k, 0.03 * k, 'flette'); }
  if (id === 'fletter') for (const e of [-1, 1]) { const g = s.gather!.clone(); g.x *= e; tied(goalOf(g), v(e * 0.35, -1, 0.35), 0.34 * k, 0.024 * k, 'flette'); }
  if (id === 'knute') {
    const g = goalOf(s.gather!).addScaledVector(s.gather!.clone().normalize(), 0.022 * k);
    pile.geometry(new THREE.SphereGeometry(0.038 * k, 12, 9), new THREE.Matrix4().makeTranslation(g.x, g.y, g.z), 'har');
    for (let i = 0; i < (low ? 0 : 7); i++) { const a = (i / 7) * 6.283, ax = v(Math.cos(a), Math.sin(a) * 0.8, 0.4).normalize(), pts: THREE.Vector3[] = [], ups: THREE.Vector3[] = []; for (let j = 0; j <= 7; j++) { const q = v(0, 0, 1).cross(ax).normalize().applyAxisAngle(ax, (j / 7) * 3.6 + i); pts.push(g.clone().addScaledVector(q, 0.04 * k)); ups.push(q); } lock(pile, pts, ups, 0.022 * k, 0.4, 'har', i / 7, 0.5); }
  }
}

/** Pushes a point out of head, neck and shoulders. Returns which way is out. */
function clear(p: THREE.Vector3, plan: HeadPlan, off: number): THREE.Vector3 {
  const up = v(), k = plan.scale;
  for (let q = 0; q < 2; q++) {
    const d = p.clone().sub(plan.centre), l = d.length() || 1;
    d.divideScalar(l);
    const R = plan.skin(d.x, d.y, d.z) + off;
    if (q === 0) up.copy(d);
    if (l < R) p.copy(plan.centre).addScaledVector(d, R);
    // Neck: upright, from the chin down.
    if (p.y < plan.neck.y + 0.12 && p.y > plan.neck.y - 0.05) {
      const dx = p.x - plan.neck.x, dz = p.z - plan.neck.z - 0.005, h = Math.hypot(dx, dz) || 1e-3, r = 0.066 * k ** 0.5 + off;
      if (h < r) { p.x += (dx / h) * (r - h); p.z += (dz / h) * (r - h); up.set(dx / h, 0, dz / h); }
    }
    // Shoulders and back, clothes and cape included.
    const sh = plan.shoulder, top = sh.y + 0.012, c = plan.cloth;
    if (p.y < top + 0.13) {
      const x = Math.max(-sh.x, Math.min(sh.x, p.x)), y = Math.min(p.y, top - 0.035), ex = p.x - x, ey = p.y - y, ez = p.z + 0.012, rz = 0.115 + c, ry = 0.062 + c * 0.8 + 0.05 * Math.max(0, 1 - Math.abs(p.x) / 0.1);
      const e = Math.sqrt((ex / rz) ** 2 + (ey / ry) ** 2 + (ez / rz) ** 2) || 1e-3;
      if (e < 1 + off / rz) {
        const g = v(ex / rz ** 2, ey / ry ** 2, (ez || -0.01) / rz ** 2).normalize(), s = (1 + off / rz) / e;
        p.set(x + ex * s, y + ey * s, -0.012 + ez * s);
        up.copy(g);
      }
    }
  }
  return up;
}

/** One lock: a flat, rounded strip that tapers to a point. */
export function lock(pile: Pile, pts: THREE.Vector3[], ups: THREE.Vector3[], width: number, tip: number, s: Swatch, shade: number, thick = 0.36): void {
  const n = pts.length - 1, first = pile.pos.length / 3, t = v(), side = v(), up = v();
  const X = [-1, -0.55, 0, 0.55, 1], Y = [0, 0.72, 1, 0.72, 0];
  for (let i = 0; i <= n; i++) {
    t.copy(pts[Math.min(n, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).normalize();
    up.copy(ups[i]!).addScaledVector(t, -ups[i]!.dot(t));
    if (up.lengthSq() < 1e-6) up.set(0, 1, 0).addScaledVector(t, -t.y);
    up.normalize();
    side.crossVectors(t, up);
    const f = i / n, w = (width / 2) * (tip + (1 - tip) * Math.sqrt(Math.max(0, 1 - f ** 2.4))) * (0.62 + 0.38 * Math.min(1, f * 5));
    for (let q = 0; q < 5; q++) {
      const a = X[q]!, h = Y[q]! * w * 2 * thick - w * 0.2;
      const nx = side.x * a * 0.85 + up.x * (0.35 + Y[q]! * 0.65), ny = side.y * a * 0.85 + up.y * (0.35 + Y[q]! * 0.65), nz = side.z * a * 0.85 + up.z * (0.35 + Y[q]! * 0.65), l = Math.hypot(nx, ny, nz) || 1;
      pile.corner([pts[i]!.x + side.x * a * w + up.x * h, pts[i]!.y + side.y * a * w + up.y * h, pts[i]!.z + side.z * a * w + up.z * h], [nx / l, ny / l, nz / l], s, (Math.floor(shade * 7.99) + (a * 0.46 + 0.5)) / 8, f);
    }
    if (i === 0) continue;
    for (let q = 0; q < 4; q++) { const a = first + (i - 1) * 5 + q, b = a + 5; pile.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
}

export function growBeard(pile: Pile, plan: HeadPlan, kind: number, low: boolean): void {
  if (kind < 2) return;
  const k = plan.scale, rng = createRng(900 + kind), C = plan.centre, M = plan.mouth;
  const chest = (p: THREE.Vector3, off: number) => { if (p.y < plan.neck.y - 0.01) { const z = plan.neck.z + 0.115 + plan.cloth + off - Math.max(0, p.y - plan.neck.y + 0.08) * 0.5; if (p.z < z) p.z = z; } };
  const grow = (root: THREE.Vector3, dir: THREE.Vector3, len: number, w: number, fall: number, tip = 0.05) => {
    const p = root.clone(), out = root.clone().sub(C).normalize(), pts = [p.clone()], ups = [out.clone()], n = low ? 4 : len > 0.12 ? 8 : 5, d = dir.clone().normalize();
    for (let i = 1; i <= n; i++) { d.y -= fall * 0.2; d.normalize(); p.addScaledVector(d, len / n); const q = p.clone().sub(C), l = q.length(); q.divideScalar(l); const R = plan.skin(q.x, q.y, q.z) + 0.003 * k; if (l < R && p.y > plan.chin.y - 0.02 * k) p.copy(C).addScaledVector(q, R); chest(p, 0.006); pts.push(p.clone()); ups.push(v(out.x, 0.15, Math.max(0.3, out.z))); }
    lock(pile, pts, ups, w * k * (low ? 1.5 : 1), tip, 'skjegg', rng.next(), 0.42);
  };
  const at = (x: number, y: number, inset = 0.003) => { const q = v(x, y - C.y, Math.max(0.03, M.z - C.z - Math.abs(x) * 0.55)).normalize(); return C.clone().addScaledVector(q, plan.skin(q.x, q.y, q.z) - inset * k); };
  const moustache = kind === 2 || kind >= 4 && kind !== 8 || kind === 3;
  if (moustache) for (const e of [-1, 1]) for (let i = 0; i < (low ? 3 : 7); i++) {
    const t = (i + 0.5) / (low ? 3 : 7);
    grow(at(e * (0.003 + t * 0.02) * k, M.y + (0.0135 - t * 0.003) * k), v(e * (0.7 + t * 0.3), -0.35 - t * 0.35, 0.35), (kind === 2 ? 0.05 : 0.04) * k * (1.1 - t * 0.35), 0.0125, kind === 2 ? 0.3 : 0.9);
  }
  if (kind === 2) return;
  // The cheeks and the chin.
  const L = [0, 0, 0, 0.05, 0.028, 0.075, 0.22, 0.17, 0.035][kind]! * k, N = low ? 34 : 92;
  for (let i = 0; i < N * 2.2; i++) {
    const a = (rng.next() * 2 - 1), x = a * plan.lobe.x * 0.94, f = Math.abs(a);
    const jaw = plan.chin.y + (plan.lobe.y - plan.chin.y) * f ** 1.7, top = f > 0.78 ? plan.lobe.y + 0.012 * k : M.y + (0.012 + (f - 0.3) * 0.055) * k, y = jaw - 0.012 * k + rng.next() * (top - jaw + 0.012 * k);
    if (Math.abs(x) < plan.mouthW * 1.04 && y > M.y - 0.0135 * k) continue;
    if (kind === 3 && (f > 0.24 || y > M.y - 0.013 * k)) continue;
    if (kind === 8 && f < 0.42) continue;
    const root = at(x, y), out = root.clone().sub(C).normalize(), mid = 1 - f;
    const len = kind === 8 ? L * (0.9 + rng.next() * 0.4) : L * (0.35 + 0.65 * mid) * (0.75 + rng.next() * 0.4) + 0.014 * k;
    grow(root, v(-x * (kind >= 6 ? 1.6 : 0.5) + out.x * 0.6, -0.75, out.z * 0.8 + 0.12), len, 0.0165, kind >= 5 ? 1.2 : 0.7);
  }
  if (kind === 7) {
    let y = plan.chin.y - 0.05 * k;
    for (let i = 0; i < 6; i++) { const r = 0.02 * k * (1 - i * 0.07), z = plan.chin.z + 0.012 * k; const p = v(0, y, z); chest(p, 0.02); for (const e of [-1, 1]) pile.geometry(new THREE.SphereGeometry(1, 8, 6), new THREE.Matrix4().compose(p.clone().add(v(e * r * 0.4, 0, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, e * 0.6)), v(r * 0.75, 0.018 * k, r * 0.7)), 'skjegg'); y -= 0.024 * k; }
    pile.geometry(new THREE.TorusGeometry(0.013 * k, 0.005 * k, 6, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, y + 0.008 * k, plan.chin.z + 0.014 * k), 'gull');
  }
}

/** A band round the head at a height; `tilt` lifts the front. */
function band(pile: Pile, plan: HeadPlan, el: number, tilt: number, h: number, s: Swatch, out = 0.004): void {
  const k = plan.scale, n = 40, f = pile.pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, e = el + tilt * Math.cos(a);
    for (const [q, dy] of [[0, -h / 2], [1, h / 2]] as const) {
      const d = v(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), r = plan.skin(d.x, d.y, d.z) + out * k, p = plan.centre.clone().addScaledVector(d, r);
      pile.corner([p.x, p.y + dy * k, p.z], [d.x, 0.1, d.z], s, i / n, q);
    }
    if (i) { const a0 = f + (i - 1) * 2; pile.idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); }
  }
}

export function wear(pile: Pile, plan: HeadPlan, extra: number, race: { tusks?: number; horns?: boolean }, woman: boolean): void {
  const k = plan.scale, M = new THREE.Matrix4(), place = (p: THREE.Vector3, e = new THREE.Euler(), s: THREE.Vector3 | number = 1) => M.compose(p, new THREE.Quaternion().setFromEuler(e), typeof s === 'number' ? v(s, s, s) : s);
  const E = plan.eye, tube = (pts: P3[], r0: number, r1: number, s: Swatch) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => v(...p))), g = new THREE.TubeGeometry(c, 14, 1, 8, false), p = g.getAttribute('position');
    for (let i = 0; i <= 14; i++) { const o = c.getPointAt(i / 14), r = r0 + (r1 - r0) * (i / 14) ** 0.8; for (let q = 0; q <= 8; q++) { const j = i * 9 + q; p.setXYZ(j, o.x + (p.getX(j) - o.x) * r, o.y + (p.getY(j) - o.y) * r, o.z + (p.getZ(j) - o.z) * r); } }
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), u); }
    pile.geometry(g, M.identity(), s);
  };
  if (race.tusks) for (const e of [-1, 1]) { const x = e * plan.mouthW * 0.72, y = plan.mouth.y - 0.004 * k, z = plan.mouth.z - 0.004 * k, l = (0.011 + 0.0105 * race.tusks) * k * (woman ? 0.6 : 1); tube([[x, y - 0.004 * k, z - 0.004 * k], [x * 1.12, y + l * 0.3, z + 0.012 * k], [x * 1.2, y + l * 0.75, z + 0.013 * k], [x * 1.12, y + l, z + 0.006 * k]], 0.0055 * k * (0.8 + race.tusks * 0.2), 0.0008, 'bein'); }
  if (race.horns) for (const e of [-1, 1]) {
    const d = v(e * 0.5, 0.72, 0.55).normalize(), o = plan.centre.clone().addScaledVector(d, plan.skin(d.x, d.y, d.z) - 0.008 * k), q = (x: number, y: number, z: number): P3 => [o.x + e * x * k, o.y + y * k, o.z + z * k];
    tube(woman ? [q(0, 0, 0), q(0.02, 0.05, 0.01), q(0.05, 0.1, -0.03), q(0.05, 0.13, -0.09)] : [q(0, 0, 0), q(0.045, 0.055, 0.0), q(0.1, 0.06, -0.07), q(0.095, 0.0, -0.14), q(0.07, -0.03, -0.15)], (woman ? 0.014 : 0.021) * k, 0.002, 'horn');
  }
  if (extra === 1) for (const e of [-1, 1]) { pile.geometry(new THREE.TorusGeometry(0.0095 * k, 0.0019 * k, 6, 16), place(v(e * (plan.lobe.x + 0.001), plan.lobe.y - 0.007 * k, plan.lobe.z), new THREE.Euler(0, Math.PI / 2, 0)), 'gull'); }
  if (extra === 2) pile.geometry(new THREE.TorusGeometry(0.0068 * k, 0.0016 * k, 6, 16), place(v(0, plan.nose.y - 0.0095 * k, plan.nose.z - 0.007 * k), new THREE.Euler(0.25, 0, 0)), 'gull');
  if (extra === 3) band(pile, plan, 0.56, 0.02, 0.026, 'stoff', 0.007);
  if (extra === 6) { band(pile, plan, 0.6, -0.06, 0.009, 'gull', 0.008); const d = v(0, 0.52, 0.85).normalize(), o = plan.centre.clone().addScaledVector(d, plan.skin(d.x, d.y, d.z) + 0.009 * k); pile.geometry(new THREE.OctahedronGeometry(0.0125 * k, 1), place(o, new THREE.Euler(), v(0.8, 1.25, 0.5)), 'stein'); for (const e of [-1, 1]) pile.geometry(new THREE.OctahedronGeometry(0.006 * k, 1), place(o.clone().add(v(e * 0.02 * k, 0.002, -0.004 * k)), new THREE.Euler(), v(0.8, 1.2, 0.5)), 'stein'); }
  if (extra === 4) {
    const p = v(-E.x, E.y - 0.001, E.z + plan.eyeR * 1.32);
    pile.geometry(new THREE.SphereGeometry(plan.eyeR * 1.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(Math.PI / 2), place(p.clone().add(v(-0.001, 0, -plan.eyeR * 1.0)), new THREE.Euler(0, -0.2, 0), v(1, 1.05, 0.8)), 'laer');
    const n = 30, f = pile.pos.length / 3;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, e = 0.1 + 0.42 * Math.sin(a * 1 + 0.1) * 1 + 0.12; const d = v(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), o = plan.centre.clone().addScaledVector(d, plan.skin(d.x, d.y, d.z) + 0.005 * k); for (const h of [-0.0035, 0.0035]) pile.corner([o.x, o.y + h * k, o.z], [d.x, d.y, d.z], 'laer', i / n, h > 0 ? 1 : 0); if (i) { const b = f + (i - 1) * 2; pile.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
  }
  if (extra === 5 || extra === 7) {
    const R = plan.eyeR * 1.35, z = E.z + plan.eyeR * 1.42, both = extra === 5 ? [-1, 1] : [1];
    for (const e of both) {
      const c = v(e * E.x, E.y - 0.002 * k, z);
      pile.geometry(new THREE.TorusGeometry(R, 0.0016 * k, 6, 22), place(c, new THREE.Euler(0, e * 0.12, 0)), 'gull');
      if (extra === 5) tube([[e * (E.x + R), E.y, z - 0.002], [e * (plan.lobe.x * 0.99), E.y + 0.004 * k, z - 0.035 * k], [e * (plan.lobe.x + 0.003), E.y + 0.006 * k, plan.lobe.z + 0.005]], 0.0014 * k, 0.0014 * k, 'gull');
    }
    if (extra === 5) tube([[-(E.x - R), E.y + 0.002, z], [0, E.y + 0.006 * k, z + 0.004 * k], [E.x - R, E.y + 0.002, z]], 0.0015 * k, 0.0015 * k, 'gull');
    else tube([[E.x + R * 0.8, E.y - R * 0.6, z], [E.x + R * 1.5, E.y - 0.05 * k, z - 0.01 * k], [E.x + R * 1.3, E.y - 0.1 * k, z - 0.03 * k]], 0.0009 * k, 0.0009 * k, 'gull');
  }
}
