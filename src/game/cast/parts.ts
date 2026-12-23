// Bodies, heads, clothes, armour and weapons for figures. Everything is placed
// from the joints, so it fits any build.

import * as THREE from 'three';
import { hash, lathe, rock, shard } from '../world/kit';
import { shade, slab, smooth, V, type Ring, type Sculpt, type Weights } from './sculpt';

export const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : V(...s));

export interface BodyLook {
  /** 1 = lean grown person. */
  bulk: number;
  belly?: number;
  chest?: number;
  arms?: number;
  legs?: number;
  head?: number;
  skin: number;
  /** Colours of the clothes on each part; skin if left out. */
  torso?: number;
  sleeves?: number;
  gloves?: number;
  trousers?: number;
  boots?: number;
  /** Trim along hems and cuffs. */
  trim?: number;
}

/** Painted cloth: lighter on top, darker and redder below, with a hem. */
const cloth = (c: number, hem?: number, from = 0.93) => (_p: THREE.Vector3, t: number) => (hem !== undefined && t > from ? shade(hem, 1) : shade(c, 1.18 - 0.42 * t));
const plain = (c: number, y0: number, y1: number) => (p: THREE.Vector3) => shade(c, 0.72 + 0.48 * smooth(y0, y1, p.y));

export function body(s: Sculpt, l: BodyLook): void {
  const pel = s.j('pelvis'), s1 = s.j('spine_01'), s2 = s.j('spine_02'), s3 = s.j('spine_03'), neck = s.j('neck_01'), head = s.j('Head');
  const sh = s.j('upperarm_l'), el = s.j('lowerarm_l'), ha = s.j('hand_l');
  const th = s.j('thigh_l'), kn = s.j('calf_l'), an = s.j('foot_l'), ba = s.j('ball_l');
  const b = l.bulk, belly = l.belly ?? 0, chest = l.chest ?? 1, arm = (l.arms ?? 1) * b, leg = (l.legs ?? 1) * b;
  const hip = th.x + 0.075 * leg, broad = sh.x;
  const mid = (a: THREE.Vector3, c: THREE.Vector3, k: number) => a.clone().lerp(c, k);
  const off = (p: THREE.Vector3, y: number, z = 0) => p.clone().add(V(0, y, z));
  // ---- torso
  const pecs = (a: number) => 1 + 0.1 * chest * Math.exp(-(((Math.abs(a > Math.PI ? a - Math.PI * 2 : a) - 0.45) / 0.4) ** 2));
  const gut = (k: number) => (a: number) => 1 + belly * k * Math.max(0, Math.cos(a)) ** 1.5;
  const rings: Ring[] = [
    { at: off(pel, -0.12), rx: hip * 0.72, rz: 0.1 * b, w: [['pelvis', 1]] },
    { at: off(pel, -0.02), rx: hip * 1.08, rz: 0.135 * b, w: [['pelvis', 1]], form: gut(0.5) },
    { at: off(s1, 0.02), rx: hip * 0.98, rz: 0.125 * b, w: [['pelvis', 0.4], ['spine_01', 0.6]], form: gut(1) },
    { at: off(s2, 0), rx: (hip * 0.5 + broad * 0.42), rz: 0.125 * b * chest, w: [['spine_01', 0.4], ['spine_02', 0.6]], form: gut(0.8) },
    { at: off(s3, 0), rx: broad * 0.9, rz: 0.15 * b * chest, w: [['spine_02', 0.35], ['spine_03', 0.65]], form: pecs },
    { at: off(s3, (neck.y - s3.y) * 0.5), rx: broad * 0.98, rz: 0.145 * b * chest, w: [['spine_03', 1]], form: pecs },
    { at: off(neck, -0.045), rx: broad * 0.66, rz: 0.1 * b, w: [['spine_03', 1]] },
    { at: off(neck, 0.02), rx: 0.075 * b, rz: 0.075 * b, w: [['spine_03', 0.5], ['neck_01', 0.5]] },
  ];
  const tc = l.torso ?? l.skin;
  s.tube(l.torso !== undefined ? 'cloth' : 'hide', rings, plain(tc, pel.y - 0.1, neck.y), { sides: 16 });
  s.tube('hide', [
    { at: off(neck, -0.03), rx: 0.07 * b, rz: 0.075 * b, w: [['neck_01', 1]] },
    { at: off(head, 0.04), rx: 0.062 * b, rz: 0.068 * b, w: [['neck_01', 0.5], ['Head', 0.5]] },
  ], shadeOf(l.skin, 0.85));
  // ---- arms
  const A = (p: THREE.Vector3, r: number, w: Weights, z = r): Ring => ({ at: p, rx: r * arm, rz: z * arm, w });
  const sleeve = l.sleeves ?? l.skin;
  const upper = [
    A(mid(sh, V(0, sh.y, sh.z), 0.35), 0.075, [['clavicle_l', 0.6], ['spine_03', 0.4]]),
    A(sh, 0.082, [['clavicle_l', 0.35], ['upperarm_l', 0.65]], 0.088),
    A(mid(sh, el, 0.4), 0.07, [['upperarm_l', 1]], 0.078),
    A(mid(sh, el, 0.88), 0.052, [['upperarm_l', 0.8], ['lowerarm_l', 0.2]]),
    A(mid(el, ha, 0.12), 0.055, [['upperarm_l', 0.2], ['lowerarm_l', 0.8]]),
    A(mid(el, ha, 0.35), 0.058, [['lowerarm_l', 1]]),
    A(mid(el, ha, 0.92), 0.04, [['lowerarm_l', 0.85], ['hand_l', 0.15]]),
  ];
  s.limbs(l.sleeves !== undefined ? 'cloth' : 'hide', upper, (_p, t) => (l.trim !== undefined && l.sleeves !== undefined && t > 0.93 ? shade(l.trim, 1) : shade(sleeve, 1.12 - 0.35 * t)), { sides: 10 });
  hands(s, l.gloves ?? l.skin, arm * 1.18, l.gloves !== undefined);
  // ---- legs
  const L = (p: THREE.Vector3, r: number, w: Weights, z = r): Ring => ({ at: p, rx: r * leg, rz: z * leg, w });
  s.limbs(l.trousers !== undefined ? 'cloth' : 'hide', [
    L(off(th, 0.03), 0.095, [['pelvis', 0.5], ['thigh_l', 0.5]], 0.11),
    L(mid(th, kn, 0.18), 0.098, [['thigh_l', 1]], 0.108),
    L(mid(th, kn, 0.6), 0.078, [['thigh_l', 1]], 0.085),
    L(off(kn, 0.02), 0.058, [['thigh_l', 0.5], ['calf_l', 0.5]], 0.064),
    L(mid(kn, an, 0.28).add(V(0, 0, -0.015)), 0.064, [['calf_l', 1]], 0.072),
    L(mid(kn, an, 0.92), 0.042, [['calf_l', 0.8], ['foot_l', 0.2]], 0.046),
  ], (_p, t) => shade(l.trousers ?? l.skin, 1.05 - 0.4 * t), { sides: 10 });
  const boot = l.boots ?? l.skin;
  if (l.boots !== undefined) s.limbs('cloth', [
    L(mid(kn, an, 0.34), 0.082, [['calf_l', 1]], 0.09),
    L(mid(kn, an, 0.4), 0.078, [['calf_l', 1]], 0.086),
    L(mid(kn, an, 0.85), 0.058, [['calf_l', 0.7], ['foot_l', 0.3]], 0.064),
    L(off(an, -0.03), 0.06, [['foot_l', 1]], 0.07),
  ], (_p, t) => shade(t < 0.14 && l.trim !== undefined ? l.trim : boot, 1.1 - 0.35 * t), { sides: 10 });
  s.limbs(l.boots !== undefined ? 'cloth' : 'hide', [
    { at: V(an.x, 0.05 * leg, an.z - 0.06 * leg), rx: 0.05 * leg, rz: 0.045 * leg, w: [['foot_l', 1]] },
    { at: V(an.x, 0.062 * leg, an.z + 0.01), rx: 0.056 * leg, rz: 0.06 * leg, w: [['foot_l', 1]] },
    { at: V(an.x, 0.05 * leg, ba.z), rx: 0.064 * leg, rz: 0.046 * leg, w: [['foot_l', 0.6], ['ball_l', 0.4]] },
    { at: V(an.x, 0.036 * leg, ba.z + 0.1 * leg), rx: 0.05 * leg, rz: 0.032 * leg, w: [['ball_l', 1]] },
  ], shade2(boot, 0.8), { sides: 10 });
}
const shadeOf = (c: number, k: number) => () => shade(c, k);
const shade2 = shadeOf;

function hands(s: Sculpt, c: number, k: number, gloved: boolean): void {
  const stuff = gloved ? 'cloth' : 'hide';
  const ha = s.j('hand_l'), mi = s.j('middle_01_l'), pi = s.j('pinky_01_l'), ix = s.j('index_01_l');
  const mz = (ix.z + pi.z) / 2;
  s.limbs(stuff, [
    { at: ha.clone().add(V(-0.012, 0, 0)), rx: 0.034 * k, rz: 0.03 * k, w: [['hand_l', 1]] },
    { at: V(ha.x + (mi.x - ha.x) * 0.55, ha.y, mz), rx: 0.05 * k, rz: 0.03 * k, w: [['hand_l', 1]] },
    { at: V(mi.x + 0.01, mi.y, mz), rx: 0.046 * k, rz: 0.024 * k, w: [['hand_l', 1]] },
  ], shadeOf(c, 1), { sides: 8, axis: V(0, 1, 0) });
  for (const f of ['index', 'middle', 'pinky', 'thumb']) {
    const n = [1, 2, 3].map((i) => `${f}_0${i}_l`), q = [...n.map((x) => s.j(x)), s.j(`${f}_04_leaf_l`)];
    const r = (f === 'thumb' ? 0.0175 : f === 'pinky' ? 0.0165 : 0.0185) * k;
    if (f === 'pinky') q.forEach((p) => (p.z += 0.004));
    s.limbs(stuff, [
      { at: q[0]!, rx: r, rz: r, w: [['hand_l', 0.5], [n[0]!, 0.5]] },
      { at: q[1]!, rx: r * 1.02, rz: r, w: [[n[0]!, 0.5], [n[1]!, 0.5]] },
      { at: q[2]!, rx: r * 0.95, rz: r * 0.95, w: [[n[1]!, 0.5], [n[2]!, 0.5]] },
      { at: q[3]!, rx: r * 0.6, rz: r * 0.6, w: [[n[2]!, 1]] },
    ], shadeOf(c, 0.94), { sides: 6 });
  }
}

/** Radius of a head of size 1. */
export const HEAD = 0.13;

export interface HeadLook {
  size: number;
  skin: number;
  /** Jaw width and drop, brow, nose length. */
  jaw?: number;
  brow?: number;
  nose?: number;
  cheeks?: number;
  ears?: 'person' | 'long' | 'none';
  eyes?: number;
  glow?: boolean;
  tusks?: number;
  beard?: number;
  /** Extra stretch: tall, wide. */
  shape?: [number, number, number];
}

/** A head from one ball of clay: sockets pushed in, brow, cheeks, jaw and nose pulled out. */
export function head(s: Sculpt, l: HeadLook): THREE.Vector3 {
  const h = s.j('Head');
  const r = HEAD * l.size;
  const c = V(0, h.y + r * 1.0, h.z + 0.02);
  const [kx, ky, kz] = l.shape ?? [1, 1, 1];
  const jaw = l.jaw ?? 0.4, brow = l.brow ?? 0.4, cheeks = l.cheeks ?? 0.3;
  const g = new THREE.SphereGeometry(1, 28, 22);
  const p = g.getAttribute('position');
  const q = new THREE.Vector3();
  const bump = (x: number, y: number, x0: number, y0: number, sx: number, sy: number) => Math.exp(-(((x - x0) / sx) ** 2) - ((y - y0) / sy) ** 2);
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const { x, y, z } = q;
    const front = smooth(0.1, 0.7, z), ax = Math.abs(x);
    let d = 1;
    if (front > 0) {
      d -= 0.17 * front * bump(ax, y, 0.36, 0.08, 0.19, 0.13);
      d += 0.13 * brow * front * bump(ax, y, 0.3, 0.3, 0.3, 0.1);
      d += 0.12 * cheeks * front * bump(ax, y, 0.5, -0.16, 0.2, 0.17);
      d += 0.16 * jaw * front * bump(ax, y, 0.1, -0.74, 0.42, 0.2);
      d -= 0.05 * front * bump(ax, y, 0, -0.47, 0.32, 0.045);
    }
    // Narrow towards the chin, flat at the neck.
    const low = smooth(-0.1, -0.95, y);
    const w = 0.86 - 0.24 * low * (1 - jaw * 0.6);
    p.setXYZ(i, x * d * w * kx, y * d * (y < 0 ? 1.12 : 1) * ky, z * d * (z < 0 ? 0.98 : 1) * kz);
  }
  g.computeVertexNormals();
  s.fix('hide', 'Head', g, M(c.x, c.y, c.z, 0, 0, 0, r), (v) => {
    const y = (v.y - c.y) / r, x = Math.abs(v.x) / r;
    const warm = Math.exp(-((x - 0.42) ** 2) / 0.05 - (y + 0.2) ** 2 / 0.05);
    return shade(l.skin, 0.8 + 0.3 * smooth(-0.9, 0.5, y)).lerp(new THREE.Color(l.skin).multiply(new THREE.Color(1.25, 0.8, 0.75)), warm * 0.4);
  });
  if (l.nose !== 0) {
    const n = l.nose ?? 0.5;
    s.fix('hide', 'Head', lathe([[0.001, 0], [0.13, 0.05], [0.16 + n * 0.05, 0.2], [0.09, 0.5], [0.001, 0.62]], 8), M(c.x, c.y - r * 0.34, c.z + r * (0.8 * kz + 0.02), -0.25 - n * 0.35, 0, 0, [r, r * 0.95, r * (0.9 + n)]), shadeOf(l.skin, 1.06));
  }
  for (const e of [-1, 1]) {
    s.fix(l.glow ? 'glow' : 'metal', 'Head', new THREE.SphereGeometry(0.13, 10, 8), M(c.x + e * r * 0.32 * kx, c.y + r * 0.08 * ky, c.z + r * 0.76 * kz, 0, 0, 0, [r, r * 0.8, r]), shadeOf(l.eyes ?? 0xf4efe0, l.glow ? 1 : 1.5));
    if (!l.glow) s.fix('metal', 'Head', new THREE.SphereGeometry(0.066, 8, 6), M(c.x + e * r * 0.31 * kx, c.y + r * 0.075 * ky, c.z + r * 0.862 * kz, 0, 0, 0, r), shadeOf(0x1a1210, 1));
    if (l.ears !== 'none') {
      const long = l.ears === 'long';
      s.fix('hide', 'Head', lathe([[0.001, 0], [0.17, 0.05], [0.2, 0.25], [0.12, long ? 0.75 : 0.42], [0.001, long ? 1.25 : 0.52]], 7), M(c.x + e * r * 0.78 * kx, c.y - r * 0.12, c.z - r * 0.05, 0.1, 0, e * (long ? -1.15 : -0.45), [r, r, r * 0.45]), shadeOf(l.skin, 0.95));
    }
    if (l.tusks) s.fix('metal', 'Head', lathe([[0.001, 0], [0.09, 0], [0.07, 0.3], [0.001, 0.62]], 7), M(c.x + e * r * 0.3 * kx, c.y - r * 0.68, c.z + r * 0.72 * kz, 0.25, 0, e * -0.18, r * l.tusks), shadeOf(0xf0e4c4, 1.1));
  }
  if (l.beard !== undefined) {
    // Locks from ear to ear, longest at the chin, and a moustache.
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * (2.7 - row * 0.5), len = (0.55 + 0.75 * Math.cos(a) ** 2) * (1 - row * 0.25);
      s.fix('hide', 'Head', lathe([[0.001, -len], [0.12, -len * 0.62], [0.23, -len * 0.15], [0.2, 0.12], [0.001, 0.24]], 7), M(c.x + Math.sin(a) * r * 0.66, c.y - r * (0.42 + row * 0.16), c.z + Math.cos(a) * r * (0.62 + row * 0.14), -0.12, a, 0, r), shadeOf(l.beard, 0.85 + 0.3 * hash(i, row)));
    }
    for (const e of [-1, 1]) s.fix('hide', 'Head', lathe([[0.001, 0], [0.11, 0.08], [0.09, 0.3], [0.001, 0.55]], 6), M(c.x + e * r * 0.04, c.y - r * 0.34, c.z + r * 0.92, 0.2, 0, e * -2.0, r), shadeOf(l.beard, 1.1));
  }
  return c;
}

/** A skull on the neck: bone, black sockets, teeth and a light inside. */
export function skullHead(s: Sculpt, size: number, eye: number, bone = 0xe4d9b8): THREE.Vector3 {
  const h = s.j('Head'), r = HEAD * 0.98 * size, c = V(0, h.y + r * 1.02, h.z + 0.02);
  const g = new THREE.SphereGeometry(1, 24, 18), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = smooth(0.1, 0.6, z), ax = Math.abs(x);
    const d = 1 - 0.34 * f * Math.exp(-(((ax - 0.36) / 0.2) ** 2) - ((y + 0.02) / 0.19) ** 2) - 0.26 * f * Math.exp(-((x / 0.11) ** 2) - ((y + 0.36) / 0.15) ** 2) + 0.07 * f * Math.exp(-(((ax - 0.55) / 0.18) ** 2) - ((y + 0.32) / 0.1) ** 2);
    const pinch = 1 - 0.34 * smooth(-0.25, -0.85, y);
    p.setXYZ(i, x * d * 0.88 * pinch, y * d, z * d);
  }
  g.computeVertexNormals();
  s.fix('hide', 'Head', g, M(c.x, c.y, c.z, 0, 0, 0, r), (v) => {
    const y = (v.y - c.y) / r, x = Math.abs(v.x) / r, z = (v.z - c.z) / r;
    const hole = z > 0.3 ? Math.max(Math.exp(-(((x - 0.32) / 0.17) ** 2) - ((y + 0.02) / 0.17) ** 2), Math.exp(-((x / 0.09) ** 2) - ((y + 0.36) / 0.13) ** 2)) : 0;
    return shade(bone, 0.75 + 0.35 * smooth(-0.8, 0.6, y)).lerp(new THREE.Color(0x120a10), Math.min(1, hole * 1.6));
  });
  s.fix('hide', 'Head', slab(1.0, 0.34, 0.75, 0.12), M(c.x, c.y - r * 1.22, c.z + r * 0.22, 0.12, 0, 0, r), shadeOf(bone, 0.85));
  for (let i = 0; i < 6; i++) s.fix('metal', 'Head', slab(0.13, 0.26, 0.09, 0.03), M(c.x + (i - 2.5) * r * 0.145, c.y - r * 0.99, c.z + r * (0.62 - Math.abs(i - 2.5) * 0.045), 0, 0, 0, r), shadeOf(0xf4ecd4, 1.05));
  for (const e of [-1, 1]) s.fix('glow', 'Head', new THREE.SphereGeometry(0.1, 8, 6), M(c.x + e * r * 0.3, c.y, c.z + r * 0.56, 0, 0, 0, r), shadeOf(eye, 1));
  return c;
}

/** Bones without flesh. */
export function bonesBody(s: Sculpt, bone = 0xdccfa8): void {
  const J = (n: string) => s.j(n);
  const paint = shadeOf(bone, 0.95);
  const stick = (a: THREE.Vector3, b: THREE.Vector3, r: number, w: string) => {
    const at = (k: number, q: number): Ring => ({ at: a.clone().lerp(b, k), rx: r * q, rz: r * q, w: [[w, 1]] });
    s.limbs('hide', [at(0, 1.7), at(0.1, 1.5), at(0.22, 0.8), at(0.5, 0.72), at(0.78, 0.8), at(0.9, 1.5), at(1, 1.6)], paint, { sides: 7 });
  };
  stick(J('upperarm_l'), J('lowerarm_l'), 0.026, 'upperarm_l');
  const el = J('lowerarm_l'), ha = J('hand_l');
  stick(el.clone().add(V(0, 0, 0.018)), ha.clone().add(V(0, 0, 0.014)), 0.016, 'lowerarm_l');
  stick(el.clone().add(V(0, 0, -0.018)), ha.clone().add(V(0, 0, -0.014)), 0.014, 'lowerarm_l');
  stick(J('thigh_l'), J('calf_l'), 0.034, 'thigh_l');
  stick(J('calf_l'), J('foot_l'), 0.028, 'calf_l');
  hands(s, bone, 0.85, false);
  const an = J('foot_l'), ba = J('ball_l');
  s.limbs('hide', [
    { at: V(an.x, 0.05, an.z - 0.05), rx: 0.036, rz: 0.035, w: [['foot_l', 1]] },
    { at: V(an.x, 0.045, ba.z), rx: 0.045, rz: 0.026, w: [['foot_l', 1]] },
    { at: V(an.x, 0.025, ba.z + 0.1), rx: 0.04, rz: 0.018, w: [['ball_l', 1]] },
  ], paint, { sides: 8 });
  // Spine, ribs, hips.
  const line: [string, number][] = [['pelvis', 0], ['spine_01', 0], ['spine_02', 0], ['spine_03', 0], ['neck_01', 0], ['Head', 0]];
  for (let i = 0; i < line.length - 1; i++) {
    const a = J(line[i]![0]), b = J(line[i + 1]![0]);
    for (let k = 0; k < 3; k++) s.fix('hide', line[i]![0], slab(0.06, 0.036, 0.06, 0.014), M(0, a.y + ((b.y - a.y) * k) / 3, a.z + ((b.z - a.z) * k) / 3 - 0.03), paint);
  }
  const lo = J('spine_02').y + 0.02, hi = J('neck_01').y - 0.05, wide = J('upperarm_l').x;
  for (let i = 0; i < 6; i++) {
    const t = i / 5, y = lo + (hi - lo) * t, w = wide * (0.62 + 0.24 * Math.sin((0.2 + t * 0.75) * Math.PI)), d = 0.1 + 0.03 * Math.sin(t * Math.PI);
    s.fix('hide', i < 2 ? 'spine_02' : 'spine_03', new THREE.TorusGeometry(1, 0.085, 5, 18, Math.PI * 1.72).rotateZ(-Math.PI * 0.36), M(0, y, 0, Math.PI / 2 + 0.22, 0, 0, [w, d, 0.16]), shadeOf(bone, 0.8 + t * 0.25));
  }
  s.fix('hide', 'spine_03', slab(0.05, 0.2, 0.03, 0.012), M(0, hi - 0.2, 0.115, -0.12), paint);
  for (const e of [-1, 1]) {
    s.fix('hide', 'pelvis', new THREE.SphereGeometry(0.09, 10, 8), M(e * 0.075, J('pelvis').y + 0.02, 0, 0, e * 0.5, 0, [1, 0.95, 0.5]), paint);
    s.fix('hide', 'spine_03', slab(0.05, wide * 0.9, 0.03, 0.012), M(e * 0.02, hi + 0.03, 0.05, 0, 0, -e * 1.5), paint);
  }
}

// ------------------------------------------------------------------ clothes

/** A robe or skirt from the waist down; the legs move it. */
export function skirt(s: Sculpt, o: { color: number; hem: number; to: number; flare?: number; girth?: number; split?: boolean; ragged?: boolean }): void {
  const pel = s.j('pelvis'), kn = s.j('calf_l'), th = s.j('thigh_l');
  const top = s.j('spine_01').y + 0.03, end = o.to, flare = o.flare ?? 1, g = o.girth ?? 1;
  const r0 = (th.x + 0.085) * g;
  for (const half of o.split ? [0, 1] : [2]) {
    const a0 = half === 2 ? 0 : half * Math.PI + 0.28, a1 = half === 2 ? Math.PI * 2 : (half + 1) * Math.PI - 0.28;
    s.drape(9, half === 2 ? 28 : 12, (u, v) => {
      const a = a0 + (a1 - a0) * u;
      const fold = 1 + 0.07 * v * Math.sin(a * 9);
      const r = (r0 + v * 0.17 * flare) * fold;
      const y = top + (end - top) * v + (o.ragged && v > 0.95 ? 0.1 * hash(Math.round(u * 28), 3) : 0);
      return V(Math.sin(a) * r, y, Math.cos(a) * r * 0.82 + pel.z);
    }, (u, v) => {
      const a = a0 + (a1 - a0) * u, x = Math.sin(a);
      const leg = smooth(0.1, 0.55, v) * 0.85, low = smooth(kn.y + 0.05, kn.y - 0.25, top + (end - top) * v) * 0.6;
      const L = smooth(-0.55, 0.55, x);
      return [['pelvis', 1 - leg], ['thigh_l', leg * L * (1 - low)], ['thigh_r', leg * (1 - L) * (1 - low)], ['calf_l', leg * L * low], ['calf_r', leg * (1 - L) * low]];
    }, (_p, t, u) => (t > 0.9 ? shade(o.hem, 1) : shade(o.color, (1.12 - 0.45 * t) * (1 + 0.09 * Math.sin((a0 + (a1 - a0) * u) * 9)))));
  }
}

/** A strip in front (and behind) with a border. */
export function tabard(s: Sculpt, color: number, hem: number, to: number, w = 0.13, depth = 0.165, over?: { to: number; flare?: number; girth?: number }): void {
  const y0 = s.j('spine_01').y + 0.05, z = s.j('pelvis').z;
  // Over a skirt it lies on the outside of it, all the way down.
  const lie = (v: number) => {
    if (!over) return depth + 0.05 * v;
    const top = y0 - 0.02, q = Math.max(0, Math.min(1, (top - (y0 + (to - y0) * v)) / (top - over.to)));
    return Math.max(depth * (1 - q), ((s.j('thigh_l').x + 0.085) * (over.girth ?? 1) + q * 0.17 * (over.flare ?? 1)) * 1.07 * 0.82 + 0.022);
  };
  for (const f of [1, -1]) s.drape(7, 4, (u, v) => V((u - 0.5) * 2 * w * f * (1 + v * 0.18), y0 + (to - y0) * v, z + f * lie(v)), (_u, v) => {
    const k = over ? smooth(0.1, 0.55, v) * 0.85 : smooth(0.15, 0.8, v) * 0.6;
    return [['pelvis', 1 - k], ['thigh_l', k / 2], ['thigh_r', k / 2]];
  }, (_p, t, u) => (t > 0.9 || u < 0.13 || u > 0.87 ? shade(hem, 1) : shade(color, 1.1 - 0.35 * t)));
}

export function cape(s: Sculpt, color: number, hem: number, to: number, o: { wide?: number; ragged?: boolean } = {}): void {
  const n = s.j('neck_01'), sh = s.j('upperarm_l').x * (o.wide ?? 1), pel = s.j('pelvis').y;
  s.drape(12, 12, (u, v) => {
    const a = (u - 0.5) * 2;
    const y = n.y + 0.02 + (to - n.y) * v + (o.ragged && v > 0.95 ? 0.13 * hash(Math.round(u * 12), 7) : 0);
    return V(-a * sh * (0.75 + 0.55 * v), y - Math.abs(a) * 0.06 * (1 - v), -0.13 - 0.09 * smooth(0, 0.25, v) - 0.13 * v + 0.12 * a * a * (1 - v * 0.6) + 0.025 * Math.sin(a * 8) * v);
  }, (_u, v) => {
    const y = n.y + (to - n.y) * v;
    const low = smooth(pel + 0.3, pel - 0.2, y);
    return [['spine_03', 1 - smooth(0.05, 0.6, v)], ['spine_01', smooth(0.05, 0.6, v) * (1 - low)], ['pelvis', low * 0.8], ['thigh_l', low * 0.1], ['thigh_r', low * 0.1]];
  }, (_p, t, u) => (t > 0.93 || u < 0.05 || u > 0.95 ? shade(hem, 1) : shade(color, (1.1 - 0.4 * t) * (1 + 0.12 * Math.sin((u - 0.5) * 16)))));
}

/** A hood over the head, open in front, with a cowl on the shoulders. */
export function hood(s: Sculpt, c: THREE.Vector3, size: number, color: number, lining: number, peak = 0.35): void {
  const r = HEAD * size;
  const g = new THREE.SphereGeometry(1, 22, 18), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // The opening: pushed in, so the face sits in shadow.
    const open = smooth(0.35, 0.62, z) * smooth(0.78, 0.45, y) * smooth(-0.95, -0.6, y) * smooth(0.72, 0.5, Math.abs(x));
    const back = z < 0 && y > 0 ? 1 + peak * y * -z : 1;
    p.setXYZ(i, x * 1.2, y * 1.28 + 0.02, (z - open * 1.05) * 1.24 * back);
  }
  g.computeVertexNormals();
  s.fix('cloth', 'Head', g, M(c.x, c.y - r * 0.02, c.z - r * 0.06, 0, 0, 0, r), (v) => {
    const z = (v.z - c.z) / r, y = (v.y - c.y) / r;
    return z < 0.55 && z > -0.55 && Math.abs((v.x - c.x) / r) < 0.72 && y < 0.8 && y > -0.95 ? shade(lining, 0.35) : shade(color, 0.85 + 0.25 * smooth(-1, 1, y));
  });
  // Rolled edge round the opening.
  s.fix('cloth', 'Head', new THREE.TorusGeometry(0.8, 0.11, 7, 22), M(c.x, c.y - r * 0.1, c.z + r * 0.8, -0.08, 0, 0, [r * 0.98, r * 1.28, r]), shadeOf(lining, 1));
  collar(s, color, lining);
}
export function collar(s: Sculpt, color: number, hem: number): void {
  const n = s.j('neck_01'), sh = s.j('upperarm_l').x;
  s.tube('cloth', [
    { at: V(0, n.y + 0.07, n.z), rx: 0.1, rz: 0.1, w: [['neck_01', 1]] },
    { at: V(0, n.y + 0.02, n.z), rx: 0.15, rz: 0.13, w: [['spine_03', 1]] },
    { at: V(0, n.y - 0.05, n.z), rx: sh * 0.98, rz: 0.17, w: [['spine_03', 0.8], ['clavicle_l', 0.1], ['clavicle_r', 0.1]] },
    { at: V(0, n.y - 0.14, n.z + 0.005), rx: sh * 1.16, rz: 0.2, w: [['spine_03', 1]] },
  ], cloth(color, hem, 0.9), { sides: 20, open: true });
}

export function belt(s: Sculpt, color: number, buckle: number, girth = 1, depth = 1): void {
  const y = s.j('spine_01').y + 0.005, r = s.j('thigh_l').x + 0.085;
  s.fix('cloth', 'pelvis', new THREE.CylinderGeometry(1, 1, 0.075, 20, 1, true), M(0, y, s.j('pelvis').z, 0, 0, 0, [r * girth, 1, r * 0.86 * girth * depth]), shadeOf(color, 1));
  s.fix('metal', 'pelvis', slab(0.11, 0.1, 0.035, 0.015), M(0, y - 0.05, s.j('pelvis').z + r * 0.86 * girth * depth), shadeOf(buckle, 1.2));
}

// ------------------------------------------------------------------ armour

/** A big shoulder plate: a dome with a rolled edge, a ridge, and spikes or studs. */
/** Shoulder pieces hang between the collarbone and the arm, so they tip only a little when the arm drops. */
function pairW(s: Sculpt, stuff: 'metal' | 'cloth' | 'hide', g: THREE.BufferGeometry, at: THREE.Matrix4, paint: Parameters<Sculpt['fix']>[4]): void {
  for (const e of ['l', 'r'] as const) s.fix(stuff, [[`clavicle_${e}`, 0.72], [`upperarm_${e}`, 0.28]], g, e === 'l' ? at : new THREE.Matrix4().makeScale(-1, 1, 1).multiply(at), paint);
}
export function pauldrons(s: Sculpt, color: number, edge: number, size: number, o: { spikes?: number; layers?: number; stuff?: 'metal' | 'cloth' | 'hide' } = {}): void {
  const sh = s.j('upperarm_l');
  const x = sh.x + 0.045 * size, y = sh.y + 0.035 * size;
  for (let k = 0; k < (o.layers ?? 2); k++) {
    const q = size * (1 - k * 0.14);
    const dome = new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    pairW(s, o.stuff ?? 'metal', dome, M(x + k * 0.06 * size, y - k * 0.045 * size, sh.z, 0, 0, -0.5 - k * 0.32, [q, q * 0.78, q * 1.12]), (v) => shade(color, 0.8 + 0.4 * smooth(y - 0.12 * size, y + 0.12 * size, v.y)));
    pairW(s, 'metal', new THREE.TorusGeometry(0.15, 0.018, 6, 20).rotateX(Math.PI / 2), M(x + k * 0.06 * size, y - k * 0.045 * size, sh.z, 0, 0, -0.5 - k * 0.32, [q, q, q * 1.12]), shadeOf(edge, 1.15));
  }
  for (let i = 0; i < (o.spikes ?? 0); i++) {
    const a = ((i + 0.5) / (o.spikes ?? 1) - 0.5) * 1.9;
    pairW(s, 'metal', lathe([[0.001, 0], [0.034, 0], [0.024, 0.06], [0.001, 0.16]], 7), M(x + 0.075 * size, y + 0.085 * size, sh.z + Math.sin(a) * 0.12 * size, Math.sin(a) * 0.8, 0, -0.6, size), shadeOf(edge, 1.25));
  }
}

export function breastplate(s: Sculpt, color: number, edge: number, bulk: number, chest = 1): void {
  const s2 = s.j('spine_02'), s3 = s.j('spine_03'), n = s.j('neck_01'), broad = s.j('upperarm_l').x;
  const paint = (p: THREE.Vector3, _t: number, a: number) => {
    const f = Math.cos(a);
    return Math.abs(Math.sin(a)) < 0.09 && f > 0 ? shade(edge, 1.1) : shade(color, 0.78 + 0.42 * smooth(s2.y, n.y, p.y));
  };
  s.tube('metal', [
    { at: V(0, s2.y - 0.045, s2.z), rx: broad * 0.86, rz: 0.15 * bulk * chest, w: [['spine_02', 1]] },
    { at: V(0, s2.y + 0.02, s2.z), rx: broad * 0.88, rz: 0.158 * bulk * chest, w: [['spine_02', 1]] },
    { at: V(0, s3.y + 0.02, s3.z), rx: broad * 1.0, rz: 0.188 * bulk * chest, w: [['spine_03', 1]], form: (a) => 1 + 0.12 * Math.max(0, Math.cos(a)) ** 3 },
    { at: V(0, s3.y + (n.y - s3.y) * 0.6, s3.z), rx: broad * 0.98, rz: 0.17 * bulk * chest, w: [['spine_03', 1]] },
    { at: V(0, n.y - 0.03, n.z), rx: broad * 0.66, rz: 0.13 * bulk, w: [['spine_03', 1]] },
  ], paint, { sides: 22 });
  s.fix('metal', 'spine_03', new THREE.TorusGeometry(1, 0.12, 7, 22).rotateX(Math.PI / 2), M(0, n.y - 0.02, n.z, 0.1, 0, 0, [broad * 0.62, 0.16, 0.125 * bulk]), shadeOf(edge, 1.15));
}

export function bracers(s: Sculpt, color: number, edge: number, k: number): void {
  const el = s.j('lowerarm_l'), ha = s.j('hand_l');
  const at = (t: number, r: number): Ring => ({ at: el.clone().lerp(ha, t), rx: r * k, rz: r * k, w: [['lowerarm_l', 1]] });
  s.limbs('metal', [at(0.18, 0.082), at(0.25, 0.078), at(0.6, 0.066), at(0.9, 0.06), at(0.97, 0.072)], (_p, t) => shade(t < 0.12 || t > 0.86 ? edge : color, 1.12 - 0.25 * t), { sides: 12 });
}
export function greaves(s: Sculpt, color: number, edge: number, k: number): void {
  const kn = s.j('calf_l'), an = s.j('foot_l');
  const at = (t: number, r: number): Ring => ({ at: kn.clone().lerp(an, t).add(V(0, 0, 0.008)), rx: r * k, rz: r * 1.08 * k, w: [['calf_l', 1]] });
  s.limbs('metal', [at(0.1, 0.112), at(0.18, 0.106), at(0.5, 0.098), at(0.88, 0.078), at(0.96, 0.09)], (_p, t) => shade(t < 0.12 || t > 0.86 ? edge : color, 1.12 - 0.3 * t), { sides: 12 });
  s.pair('metal', 'calf_l', new THREE.SphereGeometry(0.055, 12, 8), M(kn.x, kn.y + 0.005, kn.z + 0.045 * k, 0, 0, 0, [k, k * 1.1, k * 0.6]), shadeOf(edge, 1.1));
}

/** Helmets sit on the middle of the head. */
export function helm(s: Sculpt, c: THREE.Vector3, size: number, kind: 'bucket' | 'crest' | 'pot' | 'crown' | 'mitre' | 'horned', color: number, edge: number): void {
  const r = HEAD * size;
  const at = (y: number, z = 0, k: number | [number, number, number] = 1, rx = 0) => M(c.x, c.y + y * r, c.z + z * r, rx, 0, 0, typeof k === 'number' ? k * r : [k[0] * r, k[1] * r, k[2] * r]);
  if (kind === 'crown') {
    s.fix('metal', 'Head', new THREE.CylinderGeometry(0.98, 0.94, 0.3, 20, 1, true), at(0.55, -0.02), shadeOf(edge, 1.1));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, tall = i % 3 === 0 ? 0.95 : 0.55; s.fix('metal', 'Head', lathe([[0.001, 0], [0.13, 0], [0.1, 0.3], [0.001, 1]], 5), M(c.x + Math.sin(a) * r * 0.96, c.y + r * 0.66, c.z + Math.cos(a) * r * 0.94, Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22, [r, r * tall, r]), shadeOf(color, 1.15)); }
    s.fix('glow', 'Head', shard(0.13, 0.4), at(0.45, 0.98), shadeOf(0x60ffb0, 0.8));
    return;
  }
  if (kind === 'mitre') {
    s.fix('cloth', 'Head', lathe([[1.0, 0], [1.08, 0.3], [1.02, 0.9], [0.72, 1.6], [0.001, 2.25]], 18), at(0.28, -0.08, [1, 1, 0.94]), (v) => { const y = (v.y - c.y) / r - 0.28; return y < 0.3 || Math.abs(v.x) < r * 0.13 ? shade(edge, 1.1) : shade(color, 0.85 + y * 0.15); });
    s.fix('metal', 'Head', new THREE.TorusGeometry(0.26, 0.06, 6, 16), at(1.05, 0.93, 1, -0.2), shadeOf(edge, 1.2));
    return;
  }
  const dome = new THREE.SphereGeometry(1.1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  s.fix('metal', 'Head', dome, at(0.05, -0.04, [1.0, 1.12, 1.06]), (v) => shade(color, 0.75 + 0.4 * smooth(-0.2, 1.2, (v.y - c.y) / r)));
  if (kind === 'pot') {
    s.fix('metal', 'Head', new THREE.TorusGeometry(1.2, 0.2, 6, 24).rotateX(Math.PI / 2), at(0.1, -0.02, [1, 0.6, 1.06]), shadeOf(edge, 0.95));
    s.fix('metal', 'Head', new THREE.CylinderGeometry(0.2, 0.26, 0.26, 10).rotateX(Math.PI / 2), at(0.62, 1.0), shadeOf(0xd8a24a, 1.1));
    s.fix('glow', 'Head', new THREE.SphereGeometry(0.17, 8, 6), at(0.62, 1.12), shadeOf(0xffe0a0, 1));
    return;
  }
  if (kind === 'bucket') {
    s.fix('metal', 'Head', new THREE.CylinderGeometry(1.1, 0.98, 1.25, 22, 1, true), at(-0.42, -0.02, [1, 1, 1.05]), (v) => {
      const y = (v.y - c.y) / r, x = Math.abs(v.x) / r, z = v.z - c.z;
      return z > 0 && ((Math.abs(y - 0.06) < 0.1 && x < 0.8) || (x < 0.08 && y < 0.1)) ? shade(0x08060a, 1) : shade(color, 0.8 + 0.3 * smooth(-1, 0.6, y));
    });
    for (const e of [-1, 1]) s.fix('metal', 'Head', slab(0.78, 0.1, 0.12, 0.03), M(c.x + e * r * 0.44, c.y + r * 0.16, c.z + r * 0.98, 0, e * 0.42, 0, r), shadeOf(edge, 1.15));
    for (const e of [-1, 1]) s.fix('glow', 'Head', new THREE.SphereGeometry(0.09, 8, 6), at(0.05, 0.98).multiply(M(e * 0.34, 0, 0)), shadeOf(0xffd070, 0.9));
    s.fix('metal', 'Head', slab(0.14, 1.0, 0.12, 0.04), at(-1.0, 1.02), shadeOf(edge, 1.1));
  } else {
    // Open face, cheek plates and a nose guard.
    s.fix('metal', 'Head', slab(0.16, 0.75, 0.14, 0.05), at(-0.42, 1.08), shadeOf(edge, 1.1));
    for (const e of [-1, 1]) s.fix('metal', 'Head', slab(0.16, 1.05, 0.8, 0.06), M(c.x + e * r * 0.92, c.y - r * 0.92, c.z + r * 0.2, 0, 0, e * 0.1, r), shadeOf(color, 0.95));
    s.fix('metal', 'Head', new THREE.TorusGeometry(1.1, 0.1, 6, 24).rotateX(Math.PI / 2), at(0.12, -0.03, [1, 1, 1.06]), shadeOf(edge, 1.15));
  }
  if (kind === 'crest' || kind === 'bucket') s.fix('metal', 'Head', new THREE.TorusGeometry(1.12, 0.1, 5, 18, Math.PI).rotateY(Math.PI / 2), at(0.12, -0.04, [1.2, 1.16, 1.06]), shadeOf(edge, 1.15));
  if (kind === 'horned') for (const e of [-1, 1]) {
    const g = lathe([[0.001, 0], [0.3, 0], [0.24, 0.5], [0.13, 1.1], [0.001, 1.7]], 8), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.3 * y * y * -0.5); }
    g.computeVertexNormals();
    s.fix('hide', 'Head', g, M(c.x + e * r * 0.95, c.y + r * 0.45, c.z, 0, e < 0 ? Math.PI : 0, -1.0, r), shadeOf(0xe8d8b0, 1));
  }
}

// ------------------------------------------------------------------ in the hands

/** The grip: weapons are made along +z from here, the way a fist holds them. */
function grip(s: Sculpt, side: 'l' | 'r'): THREE.Vector3 {
  const h = s.j(`hand_${side}`), m = s.j(`middle_01_${side}`), k = s.j(`index_01_${side}`), p = s.j(`pinky_01_${side}`);
  return V(h.x + (m.x - h.x) * 0.95, h.y - 0.035, (k.z + p.z) / 2);
}
const alongZ = () => new THREE.Matrix4().makeRotationX(Math.PI / 2);
export type Weapon = 'sword' | 'greatsword' | 'axe' | 'hammer' | 'bell' | 'pick' | 'staff' | 'wand' | 'dagger' | 'crook' | 'lantern' | 'censer' | 'club' | 'scythe' | 'torch';

export function weapon(s: Sculpt, side: 'l' | 'r', kind: Weapon, c: { metal: number; edge: number; wood?: number; glow?: number }, k = 1): void {
  const g = grip(s, side), bone = `hand_${side}`;
  const base = M(g.x, g.y, g.z, 0, 0, 0, k).multiply(alongZ());
  const add = (stuff: 'metal' | 'cloth' | 'hide' | 'glow', shape: THREE.BufferGeometry, at: THREE.Matrix4, col: number, q = 1) => s.fix(stuff, bone, shape, base.clone().multiply(at), shadeOf(col, q));
  const wood = c.wood ?? 0x7a4a28;
  const pole = (a: number, b: number, r = 0.021) => {
    add('hide', new THREE.CylinderGeometry(r * 0.9, r, b - a, 8, 4), M(0, (a + b) / 2, 0), wood, 1.1);
    for (const y of [-0.05, 0, 0.05]) add('cloth', new THREE.TorusGeometry(r * 1.15, 0.006, 5, 10).rotateX(Math.PI / 2), M(0, y, 0), 0x3a2418);
  };
  const blade = (len: number, w: number, from: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w, 0); sh.lineTo(-w * 1.12, len * 0.5); sh.lineTo(-w * 0.8, len * 0.85); sh.lineTo(0, len); sh.lineTo(w * 0.8, len * 0.85); sh.lineTo(w * 1.12, len * 0.5); sh.lineTo(w, 0);
    const e = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: w * 0.3, bevelThickness: 0.012, bevelSegments: 1 }).translate(0, 0, -0.006);
    s.fix('metal', bone, e, base.clone().multiply(M(0, from, 0, 0, Math.PI / 2, 0)), shadeOf(c.metal, 1.25));
    if (c.glow) for (const q of [-1, 1]) add('glow', slab(0.012, len * 0.6, 0.004, 0.001), M(q * 0.02, from + len * 0.1, 0, 0, Math.PI / 2, 0), c.glow, 0.8);
  };
  switch (kind) {
    case 'dagger':
    case 'sword':
    case 'greatsword': {
      const len = kind === 'dagger' ? 0.36 : kind === 'sword' ? 0.82 : 1.25, w = kind === 'greatsword' ? 0.062 : 0.04;
      pole(kind === 'greatsword' ? -0.26 : -0.1, 0.08, 0.018);
      add('metal', slab(0.055, 0.05, kind === 'dagger' ? 0.16 : 0.28 + (len > 1 ? 0.1 : 0), 0.015), M(0, 0.07, 0), c.edge, 1.15);
      add('metal', new THREE.SphereGeometry(0.036, 10, 8), M(0, kind === 'greatsword' ? -0.28 : -0.12, 0), c.edge, 1.15);
      blade(len, w, 0.12);
      break;
    }
    case 'axe': {
      pole(-0.35, 0.62, 0.023);
      const sh = new THREE.Shape();
      sh.moveTo(0.02, -0.07); sh.quadraticCurveTo(0.16, -0.08, 0.27, -0.2); sh.quadraticCurveTo(0.36, 0, 0.27, 0.2); sh.quadraticCurveTo(0.16, 0.08, 0.02, 0.07);
      for (const q of [1, -1]) s.fix('metal', bone, new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 1 }).translate(0, 0, -0.01), base.clone().multiply(M(0, 0.5, 0, 0, q > 0 ? Math.PI / 2 : -Math.PI / 2, 0, q > 0 ? 1 : 0.72)), shadeOf(c.metal, 1.2));
      add('metal', slab(0.08, 0.18, 0.08, 0.02), M(0, 0.41, 0), c.edge, 1.1);
      break;
    }
    case 'hammer':
    case 'club':
      pole(-0.4, 0.66, 0.026);
      if (kind === 'club') { add('hide', lathe([[0.001, 0], [0.05, 0], [0.12, 0.3], [0.14, 0.5], [0.001, 0.62]], 9), M(0, 0.4, 0), wood, 1); for (let i = 0; i < 8; i++) add('metal', lathe([[0.001, 0], [0.022, 0], [0.001, 0.09]], 5), M(Math.sin(i * 2.4) * 0.12, 0.62 + (i % 4) * 0.08, Math.cos(i * 2.4) * 0.12, Math.PI / 2 * Math.cos(i * 2.4), 0, -Math.PI / 2 * Math.sin(i * 2.4)), c.metal, 1.2); break; }
      add('metal', slab(0.2, 0.22, 0.4, 0.035), M(0, 0.5, 0), c.metal, 1.1);
      for (const q of [-1, 1]) add('metal', slab(0.23, 0.25, 0.07, 0.03), M(0, 0.485, q * 0.17), c.edge, 1.15);
      add('metal', lathe([[0.001, 0], [0.05, 0], [0.001, 0.14]], 6), M(0, 0.72, 0), c.edge, 1.15);
      break;
    case 'bell': {
      pole(-0.45, 0.85, 0.03);
      const bell = lathe([[0.001, 0.5], [0.09, 0.49], [0.15, 0.4], [0.18, 0.18], [0.25, 0.04], [0.27, 0], [0.22, 0], [0.12, 0.3], [0.001, 0.42]], 16);
      add('metal', slab(0.12, 0.12, 0.72, 0.03), M(0, 0.78, 0), c.edge, 1);
      for (const q of [-1, 1]) add('metal', bell, M(0, 0.84, q * 0.1, q * Math.PI / 2), c.metal, 1.2);
      break;
    }
    case 'pick': {
      pole(-0.3, 0.6, 0.022);
      for (const q of [-1, 1]) add('metal', lathe([[0.001, 0], [0.045, 0], [0.035, 0.16], [0.001, 0.36]], 6), M(0, 0.56, q * 0.03, q * 1.75, 0, 0, [0.7, 1, 1]), c.metal, 1.15);
      add('metal', slab(0.08, 0.1, 0.1, 0.02), M(0, 0.51, 0), c.edge, 1);
      break;
    }
    case 'staff':
    case 'crook':
    case 'lantern':
      pole(-0.75, 0.85, 0.02);
      add('metal', lathe([[0.022, 0], [0.05, 0.03], [0.03, 0.1], [0.05, 0.16], [0.022, 0.2]], 9), M(0, 0.7, 0), c.edge, 1.15);
      if (kind === 'crook') {
        add('metal', new THREE.TorusGeometry(0.13, 0.024, 7, 20, Math.PI * 1.5), M(0, 1.03, 0, 0, Math.PI / 2, -Math.PI / 2), c.edge, 1.2);
        add('glow', new THREE.SphereGeometry(0.05, 10, 8), M(0, 1.03, 0), c.glow ?? 0xffd890, 0.9);
      } else if (kind === 'lantern') {
        add('metal', slab(0.03, 0.03, 0.3, 0.01), M(0, 0.88, 0.12), c.edge, 1);
        for (const y of [0.52, 0.78]) add('metal', slab(0.18, 0.04, 0.18, 0.015), M(0, y, 0.24), c.edge, 1.05);
        add('glow', slab(0.12, 0.22, 0.12, 0.02), M(0, 0.56, 0.24), c.glow ?? 0xffc060, 1);
      } else {
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add('metal', lathe([[0.001, 0], [0.024, 0], [0.018, 0.16], [0.001, 0.3]], 6), M(Math.sin(a) * 0.05, 0.86, Math.cos(a) * 0.05, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35), c.edge, 1.15); }
        add('glow', shard(0.05, 0.22), M(0, 0.9, 0), c.glow ?? 0x60b0ff, 0.95);
      }
      break;
    case 'wand':
      pole(-0.08, 0.3, 0.014);
      add('metal', lathe([[0.014, 0], [0.035, 0.03], [0.014, 0.07]], 8), M(0, 0.26, 0), c.edge, 1.2);
      add('glow', new THREE.OctahedronGeometry(0.045), M(0, 0.38, 0, 0, 0, 0, [1, 1.5, 1]), c.glow ?? 0xffe9a0, 1);
      break;
    case 'censer':
      for (let i = 0; i < 6; i++) add('metal', new THREE.TorusGeometry(0.022, 0.006, 5, 8), M(0, 0.02, 0.05 + i * 0.045, 0, (i % 2) * 1.5, 0), c.edge, 1);
      add('metal', lathe([[0.001, -0.1], [0.07, -0.08], [0.1, 0], [0.07, 0.07], [0.03, 0.13]], 10), M(0, 0.02, 0.4, Math.PI / 2), c.metal, 1.2);
      add('glow', new THREE.SphereGeometry(0.075, 10, 8), M(0, 0.02, 0.41), c.glow ?? 0xff8a30, 1);
      break;
    case 'torch':
      pole(-0.12, 0.34, 0.02);
      add('metal', lathe([[0.02, 0], [0.06, 0.06], [0.055, 0.1]], 8), M(0, 0.3, 0), c.edge, 1);
      add('glow', lathe([[0.001, 0], [0.055, 0.05], [0.045, 0.14], [0.001, 0.28]], 8), M(0, 0.36, 0), c.glow ?? 0xff9a30, 1.1);
      break;
    case 'scythe': {
      pole(-0.75, 0.85, 0.021);
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(0.36, 0.16, 0.66, -0.14); sh.quadraticCurveTo(0.36, 0.02, 0.02, -0.12);
      s.fix('metal', bone, new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }), base.clone().multiply(M(0, 0.82, 0, 0, -Math.PI / 2, 0)), shadeOf(c.metal, 1.25));
      add('metal', slab(0.07, 0.14, 0.07, 0.02), M(0, 0.73, 0), c.edge, 1.1);
      break;
    }
  }
}

export function bow(s: Sculpt, c: number, edge: number, k = 1): void {
  const g = grip(s, 'l');
  const n = 9, rings: Ring[] = [];
  for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * 2; rings.push({ at: V(g.x + (0.02 + 0.2 * (t * t - 1) * -1 * 0.9 - 0.18 + 0.1 * Math.max(0, Math.abs(t) - 0.75) * 4) * k, g.y, g.z + t * 0.62 * k), rx: (0.024 - 0.012 * Math.abs(t)) * k, rz: (0.028 - 0.012 * Math.abs(t)) * k, w: [['hand_l', 1]] }); }
  s.tube('hide', rings, (_p, t) => shade(Math.abs(t - 0.5) < 0.07 || t < 0.06 || t > 0.94 ? edge : c, 1.1), { sides: 7 });
  const a = rings[0]!.at, b = rings[n - 1]!.at;
  s.fix('cloth', 'hand_l', new THREE.CylinderGeometry(0.0035, 0.0035, a.distanceTo(b), 4).rotateX(Math.PI / 2), M((a.x + b.x) / 2, a.y, (a.z + b.z) / 2), shadeOf(0xf0ead8, 1));
}
export function crossbow(s: Sculpt, c: number, metal: number, k = 1): void {
  const g = grip(s, 'r');
  const base = M(g.x, g.y, g.z, 0, Math.PI / 2, 0, k);
  // The stock runs out along the fingers, so it points where the arm points.
  s.fix('hide', 'hand_r', slab(0.07, 0.07, 0.72, 0.02), base.clone().multiply(M(0, 0, -0.14)), shadeOf(c, 1));
  for (const e of [-1, 1]) s.fix('metal', 'hand_r', lathe([[0.001, 0], [0.024, 0], [0.012, 0.4]], 6), base.clone().multiply(M(0, 0.05, -0.42, 0.35, 0, e * -1.45)), shadeOf(metal, 1.1));
  s.fix('metal', 'hand_r', slab(0.1, 0.06, 0.1, 0.02), base.clone().multiply(M(0, 0.02, -0.44)), shadeOf(metal, 1.15));
  s.fix('metal', 'hand_r', lathe([[0.001, 0], [0.012, 0], [0.012, 0.4], [0.03, 0.42], [0.001, 0.5]], 5).rotateX(-Math.PI / 2), base.clone().multiply(M(0, 0.09, -0.04)), shadeOf(0xe0d8c8, 1.2));
}

export function shield(s: Sculpt, kind: 'kite' | 'tower' | 'door' | 'round', color: number, edge: number, k = 1): void {
  const el = s.j('lowerarm_l'), ha = s.j('hand_l');
  // Strapped along the forearm: its face is the back of the arm (+y in the rest pose).
  const at = M(el.x + (ha.x - el.x) * 0.78, el.y + 0.075, el.z, -Math.PI / 2, 0, 0, k);
  const sh = new THREE.Shape();
  if (kind === 'round') sh.absarc(0, 0, 0.36, 0, Math.PI * 2, false);
  else if (kind === 'kite') { sh.moveTo(-0.3, 0.36); sh.quadraticCurveTo(0, 0.48, 0.3, 0.36); sh.quadraticCurveTo(0.34, -0.12, 0, -0.62); sh.quadraticCurveTo(-0.34, -0.12, -0.3, 0.36); }
  else { sh.moveTo(-0.32, -0.55); sh.lineTo(-0.32, 0.5); sh.quadraticCurveTo(0, kind === 'tower' ? 0.68 : 0.5, 0.32, 0.5); sh.lineTo(0.32, -0.55); }
  const turn = at;
  const ex = (q: number, d: number) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 14 }).scale(q, q, 1);
  s.fix('metal', 'lowerarm_l', ex(1, 0.03), turn, shadeOf(edge, 1.1));
  s.fix(kind === 'door' ? 'hide' : 'metal', 'lowerarm_l', ex(0.86, 0.04), turn.clone().multiply(M(0, 0, 0.018)), shadeOf(color, 1));
  if (kind === 'door') for (const y of [-0.35, 0, 0.35]) s.fix('metal', 'lowerarm_l', slab(0.66, 0.07, 0.04, 0.012), turn.clone().multiply(M(0, y, 0.08)), shadeOf(edge, 1.05));
  else {
    s.fix('metal', 'lowerarm_l', new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), turn.clone().multiply(M(0, 0.02, 0.07)), shadeOf(edge, 1.2));
    for (let i = 0; i < 8; i++) s.fix('metal', 'lowerarm_l', slab(0.03, 0.13, 0.02, 0.008), turn.clone().multiply(M(0, 0.02, 0.075, 0, 0, (i / 8) * Math.PI * 2)).multiply(M(0, 0.12, 0)), shadeOf(edge, 1.1));
  }
}

/** Boulders grown on the shoulders and back. */
export function boulders(s: Sculpt, color: number, k: number): void {
  const sh = s.j('upperarm_l'), s3 = s.j('spine_03');
  for (let i = 0; i < 5; i++) s.pair('hide', 'upperarm_l', rock(i + 3, 0.12 * k * (0.7 + hash(i) * 0.6)), M(sh.x + 0.02 + hash(i, 1) * 0.1, sh.y + 0.07 * k + hash(i, 2) * 0.06, sh.z + (hash(i, 3) - 0.5) * 0.24 * k, i), shadeOf(color, 0.8 + hash(i, 4) * 0.4));
  for (let i = 0; i < 7; i++) s.fix('hide', 'spine_03', rock(i + 20, 0.13 * k * (0.7 + hash(i, 5) * 0.6)), M((hash(i, 6) - 0.5) * sh.x * 1.7, s3.y + (hash(i, 7) - 0.2) * 0.3, s3.z - 0.16 * k, i), shadeOf(color, 0.8 + hash(i, 8) * 0.4));
}
