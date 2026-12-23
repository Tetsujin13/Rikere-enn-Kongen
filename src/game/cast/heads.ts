// Heads. One sculpted head (public/figures/hoder.fig, made by
// scripts/forge/heads.py from CC0 anatomy) is bent into every race and face,
// painted, given eyes, hair and a beard, and put on a figure's shoulders.

import * as THREE from 'three';
import { BROWS, MARK_COLORS, RACES, shapeOf, skinOf, HAIRS, type Look } from '../../core/hero/look';
import { alongside, figureBytes, figurePaint, inflate } from './figures';
import { growBeard, growHair, hairline, Pile, wear, type HeadPlan, type Swatch } from './hair';
import type { Pose } from './rig';
import type { FigureLight } from './sculpt';

interface HeadFile {
  nv: number; nc: number; nt: number; nl: number;
  lo: [number, number, number]; span: number;
  joint: [number, number, number]; neck: [number, number, number]; eye: [number, number, number]; eyer: number;
  /** name, corners it moves, bytes of gaps, biggest move, how the (left) eye moves, how it grows */
  keys: [string, number, number, number, [number, number, number], number][];
  geo: number; col: number; aux: number; skin: number;
}
interface HeadData {
  f: HeadFile;
  /** Places (one per corner of the sculpt), and which bones hold them: head, neck, chest. */
  pos: Float32Array; wt: Uint8Array;
  weld: Uint16Array; uv: Float32Array; tri: Uint16Array; low: Uint16Array;
  keys: Map<string, { at: Uint16Array; d: Int8Array; max: number; eye: [number, number, number]; grow: number }>;
  col: ImageData; aux: ImageData;
  ear: Float32Array;
}
let data: HeadData | null = null;
let loading: Promise<void> | null = null;
export const headsReady = (): boolean => !!data;

export function loadHeads(): Promise<void> {
  loading ??= read().then((d) => void (data = d), (e: unknown) => console.warn('Fant ikke hodene.', e));
  return loading;
}

alongside.push(loadHeads);

async function pixels(b: Uint8Array): Promise<ImageData> {
  const im = await createImageBitmap(new Blob([b as BlobPart], { type: 'image/webp' }));
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  im.close();
  return g.getImageData(0, 0, c.width, c.height);
}

async function read(): Promise<HeadData> {
  const all = await figureBytes('hoder'), n = new DataView(all).getUint32(0, true);
  const f = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, n))) as HeadFile;
  let at = 4 + n;
  const take = (len: number) => new Uint8Array(all, (at += len) - len, len);
  const packed = take(f.geo), col = take(f.col), aux = take(f.aux), raw = await inflate(packed);
  let o = 0;
  const u16 = (count: number) => { const a = new Uint16Array(raw.buffer.slice(raw.byteOffset + o, raw.byteOffset + o + count * 2)); o += count * 2; return a; };
  const P = u16(f.nv * 3), pos = new Float32Array(f.nv * 3);
  for (let i = 0; i < f.nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = f.lo[k]! + (P[k * f.nv + i]! / 65535) * f.span;
  const wt = raw.slice(o, (o += f.nv * 3)), weld = u16(f.nc), U = u16(f.nc * 2), uv = new Float32Array(f.nc * 2);
  for (let i = 0; i < f.nc; i++) { uv[i * 2] = U[i]! / 65535; uv[i * 2 + 1] = U[f.nc + i]! / 65535; }
  const tri = u16(f.nt * 3), low = u16(f.nl * 3), keys: HeadData['keys'] = new Map();
  for (const [name, hits, bytes, max, eye, grow] of f.keys) {
    const idx = new Uint16Array(hits);
    let q = o, i = 0;
    for (let h = 0; h < hits; h++) { while (raw[q] === 255) { i += 255; q++; } i += raw[q++]!; idx[h] = i; }
    o += bytes;
    keys.set(name, { at: idx, d: new Int8Array(raw.buffer.slice(raw.byteOffset + o, raw.byteOffset + o + hits * 3)), max, eye, grow });
    o += hits * 3;
  }
  // The ears are what the ear slider moves.
  const ear = new Float32Array(f.nv), k = keys.get('ore_ut+')!;
  k.at.forEach((v, h) => { ear[v] = ss(0.12, 0.42, Math.hypot(k.d[h]!, k.d[h + k.at.length]!, k.d[h + k.at.length * 2]!) / 127) * ss(0.078, 0.086, Math.abs(pos[v * 3]!)); });
  return { f, pos, wt, weld, uv, tri, low, keys, col: await pixels(col), aux: await pixels(aux), ear };
}

/** The head's own height in the picture; hair, eyes and trinkets are painted in a strip below. */
const STRIP = 0.25;
const SW: Record<Swatch, [number, number, number, number]> = {
  // x, y, w, h in shares of the strip
  har: [0, 0, 0.42, 1], skjegg: [0.42, 0, 0.2, 1],
  gull: [0.88, 0.0, 0.05, 0.24], staal: [0.94, 0.0, 0.05, 0.24], bein: [0.88, 0.25, 0.05, 0.24], horn: [0.94, 0.25, 0.05, 0.24], laer: [0.88, 0.5, 0.05, 0.24], stoff: [0.94, 0.5, 0.05, 0.24], glass: [0.88, 0.75, 0.05, 0.24], stein: [0.94, 0.75, 0.05, 0.24],
};
const EYE: [number, number, number, number] = [0.625, 0, 0.25, 1];
const inStrip = ([x, y, w, h]: [number, number, number, number], u: number, v: number): [number, number] => [x + w * (0.03 + 0.94 * u), (1 + STRIP * (y + h * (0.03 + 0.94 * v))) / (1 + STRIP)];

export interface Head {
  mesh: THREE.SkinnedMesh;
  material: THREE.MeshStandardMaterial;
}
const shared = new Map<string, { geometry: THREE.BufferGeometry; map: THREE.Texture; mask: THREE.Texture; users: number }>();

/** The top of the head above its joint, metres. */
const CROWN = 0.2;

/** A head for a figure with this skeleton. `cover`: what the class wears on top. */
export function createHead(look: Look, pose: Pose, skeleton: THREE.Skeleton, light: FigureLight, o: { low?: boolean; cover?: 'ingen' | 'hatt' | 'hette'; cloth?: number; size?: number; glow?: boolean; eye?: number; skin?: number; hair?: number }): Head | null {
  if (!data) return null;
  const key = JSON.stringify([look, o, Object.values(pose.build)]);
  let s = shared.get(key);
  if (!s) {
    s = { ...sculpt(data, look, pose, o), users: 0 };
    shared.set(key, s);
    // Forget the oldest faces nobody wears.
    if (shared.size > 60) for (const [k, q] of shared) if (q.users === 0 && k !== key) { q.geometry.dispose(); q.map.dispose(); q.mask.dispose(); shared.delete(k); if (shared.size <= 40) break; }
  }
  const mine = s;
  mine.users++;
  const material = figurePaint({ map: s.map, mask: s.mask, relief: null }, light);
  material.addEventListener('dispose', () => void mine.users--);
  const mesh = new THREE.SkinnedMesh(s.geometry, material);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  return { mesh, material };
}

function sculpt(D: HeadData, look: Look, pose: Pose, o: { low?: boolean; cover?: 'ingen' | 'hatt' | 'hette'; cloth?: number; size?: number; glow?: boolean; eye?: number; skin?: number; hair?: number }): { geometry: THREE.BufferGeometry; map: THREE.Texture; mask: THREE.Texture } {
  const { f } = D, R = RACES[look.race], shape = shapeOf(look), nv = f.nv, P = D.pos.slice(), eye = [...f.eye] as [number, number, number];
  let eyeR = 1;
  for (const [name, v] of Object.entries(shape)) {
    const k = D.keys.get(name) ?? D.keys.get(name + (v >= 0 ? '+' : '-')), a = D.keys.has(name) ? v : Math.abs(v);
    if (!k || a === 0) continue;
    const n = k.at.length, q = (k.max * a) / 127;
    for (let i = 0; i < n; i++) { const j = k.at[i]! * 3; P[j]! += k.d[i]! * q; P[j + 1]! += k.d[n + i]! * q; P[j + 2]! += k.d[2 * n + i]! * q; }
    for (let c = 0; c < 3; c++) eye[c]! += k.eye[c]! * a;
    eyeR += k.grow * a;
  }
  // Some faces sit lower on the neck than others. Hats, hoods and helmets are made for one height of crown.
  let crown = -9;
  for (let i = 0; i < nv; i++) if (D.wt[i]! > 200 && D.ear[i]! < 0.05) crown = Math.max(crown, P[i * 3 + 1]!);
  const raise = (f.joint[1] + CROWN - crown) * 0.88;
  for (let i = 0; i < nv; i++) P[i * 3 + 1]! += (raise * D.wt[i]!) / 255;
  eye[1] += raise;
  // Long and big ears grow out of ordinary ones.
  let earTop = -9, earLow = 9;
  for (let i = 0; i < nv; i++) if (D.ear[i]! > 0.5) { earTop = Math.max(earTop, P[i * 3 + 1]!); earLow = Math.min(earLow, P[i * 3 + 1]!); }
  if (R.ears !== 'person') {
    const lang = R.ears === 'lang', L = lang ? (look.race === 'ork' ? 0.035 : look.race === 'hornfolk' ? 0.05 : 0.082) : look.race === 'goblin' ? 0.1 : 0.03;
    for (let i = 0; i < nv; i++) {
      const w = D.ear[i]!;
      if (w < 0.05) continue;
      const t = Math.max(0, (P[i * 3 + 1]! - earLow) / (earTop - earLow)), e = Math.sign(P[i * 3]!), q = w * t ** 1.6 * L, mid = 0.45;
      P[i * 3]! += e * q * 0.8 + e * w * 0.004;
      P[i * 3 + 1]! += q * (lang ? 0.62 : 0.32) + (t < mid ? 0 : 0);
      P[i * 3 + 2]! -= q * 0.62;
      if (!lang) { P[i * 3 + 1]! += (P[i * 3 + 1]! - (earLow + earTop) / 2) * w * 0.35; P[i * 3 + 2]! -= w * 0.004; }
    }
  }
  const size = o.size ?? 1, J0 = f.joint, N0 = f.neck, H = pose.joint('Head'), N = pose.joint('neck_01'), C3 = pose.joint('spine_03');
  // Onto this skeleton: every bone carries its share to where it is here.
  const base3 = 1.311, put = (x: number, y: number, z: number, wh: number, wn: number, wc: number): [number, number, number] => {
    const hx = H.x + (x - J0[0]) * size, hy = H.y + (y - J0[1]) * size, hz = H.z + (z - J0[2]) * size, g = 1 + (size - 1) * 0.5;
    const nx = N.x + (x - N0[0]) * g, ny = N.y + (y - N0[1]), nz = N.z + (z - N0[2]) * g;
    return [hx * wh + nx * wn + x * wc, hy * wh + ny * wn + (y - base3 + C3.y) * wc, hz * wh + nz * wn + z * wc];
  };
  const Q = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { const a = D.wt[i]! / 255, b = D.wt[nv + i]! / 255, r = put(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, a, b, 1 - a - b); Q[i * 3] = r[0]; Q[i * 3 + 1] = r[1]; Q[i * 3 + 2] = r[2]; }
  const E = new THREE.Vector3(...put(eye[0], eye[1], eye[2], 1, 0, 0)), er = f.eyer * eyeR * size;
  const plan = survey(D, Q, E, er, pose, size, o.cloth ?? 0.045);
  // ---- all the pieces in one mesh
  const pile = new Pile((s, u, v) => inStrip(SW[s], u, v)), nc = f.nc, tri = o.low ? D.low : D.tri;
  const n0 = new Float32Array(nv * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < D.tri.length; i += 3) {
    const [i0, i1, i2] = [D.weld[D.tri[i]!]! * 3, D.weld[D.tri[i + 1]!]! * 3, D.weld[D.tri[i + 2]!]! * 3];
    a.fromArray(Q, i0); b.fromArray(Q, i1).sub(a); c.fromArray(Q, i2).sub(a); b.cross(c);
    for (const j of [i0, i1, i2]) { n0[j]! += b.x; n0[j + 1]! += b.y; n0[j + 2]! += b.z; }
  }
  for (let i = 0; i < nc; i++) {
    const w = D.weld[i]! * 3, l = Math.hypot(n0[w]!, n0[w + 1]!, n0[w + 2]!) || 1;
    pile.pos.push(Q[w]!, Q[w + 1]!, Q[w + 2]!);
    pile.nor.push(n0[w]! / l, n0[w + 1]! / l, n0[w + 2]! / l);
    pile.uv.push(D.uv[i * 2]!, D.uv[i * 2 + 1]! / (1 + STRIP));
  }
  // Under a hood only the face is there: no nape and no ears to poke through the cloth.
  const hooded = o.cover === 'hette', wideAt = Math.max(...Array.from({ length: nc }, (_, i) => Math.abs(pile.pos[i * 3]!))) * 0.8;
  const under = (i: number) => pile.pos[i * 3 + 2]! < E.z - 0.105 || (Math.abs(pile.pos[i * 3]!) > wideAt * 0.86 && pile.pos[i * 3 + 2]! < E.z - 0.06);
  for (let t = 0; t < tri.length; t += 3) if (!hooded || !(under(tri[t]!) && under(tri[t + 1]!) && under(tri[t + 2]!))) pile.idx.push(tri[t]!, tri[t + 1]!, tri[t + 2]!);
  const headEnd = nc;
  for (const e of [-1, 1]) eyeball(pile, new THREE.Vector3(E.x * e, E.y, E.z), er * 0.985, e, !!o.low);
  growHair(pile, plan, look.hair, !!o.low, o.cover ?? 'ingen');
  growBeard(pile, plan, look.beard, !!o.low);
  wear(pile, plan, o.cover === 'hette' && (look.extra === 3 || look.extra === 6) ? 0 : look.extra, { ...(R.tusks ? { tusks: R.tusks } : {}), horns: !!R.horns && (o.cover ?? 'ingen') === 'ingen' }, look.sex === 'k');
  // ---- held by the bones
  const count = pile.pos.length / 3, si = new Uint8Array(count * 4), sw = new Uint8Array(count * 4), iH = pose.order.indexOf('Head'), iN = pose.order.indexOf('neck_01'), iC = pose.order.indexOf('spine_03');
  for (let i = 0; i < count; i++) {
    let wh = 1, wn = 0;
    if (i < headEnd) { const w = D.weld[i]!; wh = D.wt[w]! / 255; wn = D.wt[nv + w]! / 255; }
    else { const y = pile.pos[i * 3 + 1]!; wh = Math.max(0, Math.min(1, (y - (N.y - 0.05)) / 0.09)); wn = 0; }
    const q0 = Math.round(wh * 255), q1 = Math.round(wn * 255);
    si.set([iH, iN, iC, 0], i * 4);
    sw.set([q0, q1, 255 - q0 - q1, 0], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pile.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pile.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pile.uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(pile.idx, 1) : new THREE.Uint16BufferAttribute(pile.idx, 1));
  g.computeBoundingSphere();
  g.userData.shared = true;
  return { geometry: g, ...paintHead(D, look, o.low ? 512 : 1024, o.glow ?? !!R.glow, o.eye ?? R.eyes[look.eyes] ?? 0x5a3a20, o.skin ?? skinOf(look), o.cover === 'hette', o.hair) };
}

/** Finds the landmarks hair and trinkets are placed by. */
function survey(D: HeadData, Q: Float32Array, eye: THREE.Vector3, eyeR: number, pose: Pose, size: number, cloth: number): HeadPlan {
  const nv = D.f.nv, centre = new THREE.Vector3(0, eye.y + 0.022 * size, eye.z - 0.088 * size), NA = 72, NE = 37, far = new Float32Array(NA * NE);
  const lobe = new THREE.Vector3(9, 9, 0), nose = new THREE.Vector3(0, 0, -9), chin = new THREE.Vector3(0, 9, 0), neck = pose.joint('neck_01');
  let mx = 0;
  const mouth = new THREE.Vector3(), mk = D.keys.get('smil+')!;
  // The corners of the mouth are what a smile moves most.
  let best = -1;
  for (let i = 0; i < mk.at.length; i++) { const v = mk.at[i]!, m = Math.hypot(mk.d[i]!, mk.d[i + mk.at.length]!, mk.d[i + 2 * mk.at.length]!); if (Q[v * 3]! > 0 && m > best) { best = m; mouth.set(Q[v * 3]!, Q[v * 3 + 1]!, Q[v * 3 + 2]!); } }
  mx = mouth.x;
  for (let i = 0; i < nv; i++) {
    const x = Q[i * 3]!, y = Q[i * 3 + 1]!, z = Q[i * 3 + 2]!;
    if (D.ear[i]! > 0.6 && x > 0 && y < lobe.y) lobe.set(x, y, z);
    if (Math.abs(x) < 0.012 * size) { if (z > nose.z && y < eye.y && y > mouth.y) nose.set(0, y, z); }
    if (D.wt[i]! < 200 || D.ear[i]! > 0.12) continue;
    const dx = x - centre.x, dy = y - centre.y, dz = z - centre.z, l = Math.hypot(dx, dy, dz);
    if (l < 0.055 * size) continue;
    const a = Math.floor(((Math.atan2(dx, dz) / (2 * Math.PI) + 1) % 1) * NA) % NA, e = Math.min(NE - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, dy / l))) / Math.PI + 0.5) * NE)), j = e * NA + a;
    far[j] = Math.max(far[j]!, l);
  }
  for (let i = 0; i < nv; i++) { const x = Q[i * 3]!, y = Q[i * 3 + 1]!, z = Q[i * 3 + 2]!; if (Math.abs(x) < 0.01 * size && z > mouth.z - 0.03 * size && D.wt[i]! > 200 && y < chin.y) chin.set(0, y, z); }
  // Fill what no corner fell in, then smooth.
  for (let pass = 0; pass < 30; pass++) { let left = 0; const next = far.slice(); for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { if (far[e * NA + a]) continue; let s = 0, n = 0; for (const [de, da] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) { const E2 = e + de; if (E2 < 0 || E2 >= NE) continue; const q = far[E2 * NA + ((a + da + NA) % NA)]!; if (q) { s += q; n++; } } if (n) next[e * NA + a] = s / n; else left++; } far.set(next); if (!left) break; }
  const smooth = far.slice();
  for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { let s = 0, n = 0; for (let de = -1; de <= 1; de++) for (let da = -1; da <= 1; da++) { const E2 = Math.max(0, Math.min(NE - 1, e + de)); const w = de || da ? 1 : 6; s += far[E2 * NA + ((a + da + NA) % NA)]! * w; n += w; } smooth[e * NA + a] = s / n; }
  const skin = (x: number, y: number, z: number): number => {
    const u = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * NA - 0.5, w = (Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI + 0.5) * NE - 0.5;
    const a0 = Math.floor(u), e0 = Math.max(0, Math.min(NE - 2, Math.floor(w))), fa = u - a0, fe = Math.max(0, Math.min(1, w - e0)), at = (e: number, a: number) => smooth[e * NA + ((a + NA) % NA)]!;
    return (at(e0, a0) * (1 - fa) + at(e0, a0 + 1) * fa) * (1 - fe) + (at(e0 + 1, a0) * (1 - fa) + at(e0 + 1, a0 + 1) * fa) * fe;
  };
  return { centre, skin, eye, eyeR, lobe, nose, mouth: new THREE.Vector3(0, mouth.y, nose.z - 0.012 * size), mouthW: mx, chin, brow: new THREE.Vector3(eye.x, eye.y + 0.024 * size, eye.z), neck, shoulder: pose.joint('upperarm_l'), cloth, scale: size };
}

function eyeball(pile: Pile, c: THREE.Vector3, r: number, side: number, low: boolean): void {
  const n = low ? 8 : 14, m = low ? 5 : 9, first = pile.pos.length / 3;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const t = (i / m) * 1.75, a = (j / n) * Math.PI * 2, s = Math.sin(t), x = s * Math.cos(a), y = s * Math.sin(a), z = Math.cos(t);
    // The cornea stands out a little.
    const k = r * (1 + 0.035 * Math.max(0, 1 - t / 0.55)), q = inStrip(EYE, 0.5 + (t / 1.75) * 0.5 * Math.cos(a) * side, 0.5 - (t / 1.75) * 0.5 * Math.sin(a));
    pile.pos.push(c.x + x * k, c.y + y * k, c.z + z * k);
    pile.nor.push(x, y, z);
    pile.uv.push(...q);
    if (i && j) { const d = first + i * (n + 1) + j, b = d - n - 1; pile.idx.push(b - 1, d - 1, d, b - 1, d, b); }
  }
}

// ------------------------------------------------------------------ paint
const places = new Map<number, Float32Array>();
/** Where on the plain head each point of the picture is (metres; nothing: 9). */
function placeMap(D: HeadData, S: number): Float32Array {
  const known = places.get(S);
  if (known) return known;
  const out = new Float32Array(S * S * 3).fill(9), t = D.tri, p = D.pos;
  for (let i = 0; i < t.length; i += 3) {
    const c = [t[i]!, t[i + 1]!, t[i + 2]!], x = c.map((q) => D.uv[q * 2]! * S - 0.5), y = c.map((q) => D.uv[q * 2 + 1]! * S - 0.5), w = c.map((q) => D.weld[q]! * 3);
    const ar = (x[1]! - x[0]!) * (y[2]! - y[0]!) - (x[2]! - x[0]!) * (y[1]! - y[0]!);
    if (Math.abs(ar) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...x)) - 1), x1 = Math.min(S - 1, Math.ceil(Math.max(...x)) + 1), y0 = Math.max(0, Math.floor(Math.min(...y)) - 1), y1 = Math.min(S - 1, Math.ceil(Math.max(...y)) + 1), lim = -1.6 / Math.sqrt(Math.abs(ar));
    for (let j = y0; j <= y1; j++) for (let k = x0; k <= x1; k++) {
      const a = ((x[1]! - k) * (y[2]! - j) - (x[2]! - k) * (y[1]! - j)) / ar, b = ((x[2]! - k) * (y[0]! - j) - (x[0]! - k) * (y[2]! - j)) / ar, e = 1 - a - b, m = Math.min(a, b, e), q = (j * S + k) * 3;
      if (m < lim || (m < 0 && out[q] !== 9)) continue;
      for (let d = 0; d < 3; d++) out[q + d] = a * p[w[0]! + d]! + b * p[w[1]! + d]! + e * p[w[2]! + d]!;
    }
  }
  places.set(S, out);
  return out;
}
type C3 = [number, number, number];
const rgb = (h: number): C3 => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const css = (c: C3, k = 1): string => `rgb(${c.map((q) => Math.round(Math.max(0, Math.min(255, q * k)))).join(',')})`;
const ss = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const grain = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (grain(i, j) * (1 - a) + grain(i + 1, j) * a) * (1 - b) + (grain(i, j + 1) * (1 - a) + grain(i + 1, j + 1) * a) * b; };
/** Distance to a line through points. */
function near(px: number, py: number, pts: readonly number[]): number {
  let m = 9;
  for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i]!, ay = pts[i + 1]!, dx = pts[i + 2]! - ax, dy = pts[i + 3]! - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); m = Math.min(m, Math.hypot(px - ax - dx * t, py - ay - dy * t)); }
  return m;
}
/** Marks painted on the skin; x to the side (always positive for mirrored ones), y up from the eyes, in centimetres. */
function markAt(kind: number, x: number, y: number, z: number): number {
  const a = Math.abs(x), line = (d: number, w: number) => 1 - ss(w * 0.75, w * 1.1, d);
  if (z < 0) return 0;
  switch (kind) {
    case 1: return a < 7.2 ? line(Math.abs(y + 1.9 + a * 0.05), 0.62) : 0;
    case 2: return Math.max(...[1.9, 3.1, 4.3].map((q, i) => (y < -0.9 && y > -4.6 + i * 0.8 ? line(Math.abs(a - q - (y + 1) * -0.05), 0.3 * ss(-4.8 + i * 0.8, -3, y)) : 0)));
    case 3: return x > 0.1 ? ss(0.1, 0.3, x) * (y < 5.2 ? 1 : 0) * (1 - line(near(x, y, [1.2, 5.2, 2.2, 3.4, 1.4, 1.6, 0.4, 0.6]), 0.25)) * (1 - line(near(x, y, [1, -7, 2.6, -4.4, 5, -3.4, 6, -1]), 0.25)) : 0;
    case 4: return Math.max(line(near(a, y, [0, 5.6, 0, 3.4]), 0.18), line(near(a, y, [0, 4.9, 1.1, 4.2, 0, 3.7]), 0.18), line(near(a, y, [2.6, 4.6, 3.6, 5.0, 4.6, 4.2]), 0.18), line(near(a, y, [3.6, 5.0, 3.6, 3.9]), 0.18), line(near(a, y, [4.4, -1.6, 4.4, -4.2, 5.4, -3.4]), 0.18));
    case 5: return y < -6.6 ? Math.max(line(a, 0.28), line(Math.abs(a - 0.9), 0.2), line(Math.abs(a - 1.7), 0.16)) * ss(-6.6, -6.9, y) : 0;
    case 6: return Math.max(...[-0.9, 0, 0.9].map((q) => line(near(x, y, [2.4 + q * 1.3, 3.4 + q * 0.3, 3.6 + q * 1.3, 0, 3.2 + q * 1.2, -4.6 + q * 0.2]), 0.2 + 0.12 * ss(4, 0, Math.abs(y)))));
    case 7: return Math.max(...[[1.5, -1.8], [2.4, -2.1], [3.4, -2.0], [4.3, -1.6], [0, 3.6], [0, 4.5], [0, 5.3], [0, -7.2]].map(([p, q]) => line(Math.hypot(a - p!, y - q!), 0.24)));
    case 8: { const d = Math.hypot((a - 3.4) / 1.35, y - 0.1); return Math.max(d < 2.0 ? ss(2.0, 1.5, d) : 0, line(near(a, y, [4.8, 0.1, 6.6, 0.7]), 0.2)); }
    case 9: return Math.max(line(near(a, y, [5.4, 4.2, 5.9, 2.2, 5.2, 0.2, 5.6, -2, 4.6, -4.2]), 0.17), ...[[5.9, 3], [5.2, 1.6], [5.9, 0], [5.0, -1.2], [5.7, -2.8], [4.4, -3.4]].map(([p, q], i) => { const dx = a - p!, dy = y - q!, s = i % 2 ? 1 : -1; return line(Math.hypot(dx * 0.7 + dy * s * 0.7, (dx * -s * 0.7 + dy * 0.7) * 2.1), 0.52); }));
    case 10: return Math.max(line(near(a, y, [0, 2.9, 1.5, 3.6, 2.6, 5.4]), 0.24), line(near(a, y, [0, 3.8, 0.9, 4.5, 1.4, 5.8]), 0.2), line(near(a, y, [0, 6.2, 0, 4.8]), 0.2), line(Math.hypot(a, y - 1.9), 0.3));
  }
  return 0;
}
function scarAt(kind: number, x: number, y: number, z: number): number {
  if (z < 0) return 0;
  const L: Record<number, number[][]> = { 1: [[2.6, 3.9, 3.3, 1.8, 3.9, -0.4, 4.2, -2.6]], 2: [[-5.4, -1.6, -4.0, -3.4, -2.6, -4.4]], 3: [[1.0, -3.6, 1.3, -4.9, 0.9, -6.2]], 4: [[-1.6, -1.2, 0.2, -1.9, 1.9, -1.7]], 5: [[-5.6, 1.2, -3.8, -1.8, -2.9, -4.4], [-4.5, 1.6, -2.8, -1.6, -2.0, -4.2], [-6.2, 0, -4.8, -2.4, -4.0, -4.6]] };
  let d = 9;
  for (const l of L[kind] ?? []) d = Math.min(d, near(x + (noise(y * 1.7, 3) - 0.5) * 0.35, y, l));
  return d;
}

function paintHead(D: HeadData, look: Look, S: number, glow: boolean, iris: number, skin: number, hooded: boolean, hairAs?: number): { map: THREE.Texture; mask: THREE.Texture } {
  const R = RACES[look.race], canvas = document.createElement('canvas'), H = Math.round(S * (1 + STRIP));
  canvas.width = S;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true })!, im = g.createImageData(S, S), out = im.data, where = placeMap(D, S);
  const ref = rgb(D.f.skin), sk = rgb(skin), tint = sk.map((q, i) => q / ref[i]!) as C3, woman = look.sex === 'k', hair = rgb(hairAs ?? R.hair[look.hairColor] ?? 0x2b1d15), hairId = HAIRS[look.hair]!.id, mark = rgb(MARK_COLORS[look.markColor] ?? 0x2a4a8a), old = Math.max(0, look.tune[9] ?? 0) + (look.race === 'gjenganger' ? 0.3 : 0);
  const lum = (sk[0] * 0.5 + sk[1] * 0.4 + sk[2] * 0.1) / 255, warm = sk[0] > sk[2] * 1.12, lip: C3 = warm ? [sk[0] * 0.86, sk[1] * 0.6, sk[2] * 0.62] : [sk[0] * 0.78 + 14, sk[1] * 0.66, sk[2] * 0.8 + 6], blush: C3 = warm ? [1.07, 0.84, 0.82] : [1.08, 0.88, 1.0];
  const [ex, ey] = D.f.eye, bald = hairId === 'skallet', crown = hairId === 'krone', sides = hairId === 'hanekam' || hairId === 'kriger', cz = D.f.eye[2] - 0.088, cy = ey + 0.022, beard = look.beard, browK = look.brow, browDark: C3 = lerp(hair, [28, 20, 16], hair[0] + hair[1] + hair[2] > 420 ? 0.35 : 0.2);
  const cs = D.col.width / S, as = D.aux.width / S, cd = D.col.data, ad = D.aux.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4, q = (j * S + i) * 3, c = (Math.floor(j * cs) * D.col.width + Math.floor(i * cs)) * 4, u = (Math.floor(j * as) * D.aux.width + Math.floor(i * as)) * 4;
    let r = cd[c]! * tint[0], G = cd[c + 1]! * tint[1], b = cd[c + 2]! * tint[2];
    const lips = ad[u]! / 255, red = ad[u + 1]! / 255, deep = ad[u + 2]! / 255, wx = where[q]!, wy = where[q + 1]!, wz = where[q + 2]!;
    const mixTo = (t: C3, k: number) => { r += (t[0] - r) * k; G += (t[1] - G) * k; b += (t[2] - b) * k; };
    const kr = red * (woman ? 0.75 : 0.6);
    r *= 1 + (blush[0] - 1) * kr; G *= 1 + (blush[1] - 1) * kr; b *= 1 + (blush[2] - 1) * kr;
    if (deep > 0) { const k = deep * 0.42; r *= 1 - k * 0.8; G *= 1 - k; b *= 1 - k * 0.92; }
    if (wx < 8) {
      const x = wx * 100, y = (wy - ey) * 100, z = wz, a = Math.abs(x), mottled = noise(wx * 420, wy * 420) - 0.5, broad = noise(wx * 60 + 9, wy * 60) - 0.5;
      const m = 1 + mottled * 0.05 + broad * 0.07; r *= m; G *= m; b *= m;
      if (lips > 0.02) mixTo(lip, lips * (woman ? 0.8 : 0.5));
      if (z > 0.02) {
        // Lids: a darker line at the lashes, soft shade in the socket.
        const dx = a - ex * 100, e0 = Math.hypot(dx / 1.75, (y - 0.05) / 0.86), lash = y > -0.1 ? 1 - ss(0.1, woman ? 0.34 : 0.2, Math.abs(e0 - 1.05)) : (1 - ss(0.06, 0.16, Math.abs(e0 - 1.02))) * 0.45;
        if (e0 < 1.7) { mixTo([42, 26, 26], lash * (woman ? 0.85 : 0.55)); const k = (1 - ss(0.9, 1.9, e0)) * 0.16; r *= 1 - k; G *= 1 - k * 1.15; b *= 1 - k; }
        // Brows, hair by hair.
        const t = (a - 1.0) / 5.2, B = [[2.1, 0.32, 0.36], [2.0, 0.85, 0.32], [1.95, 0.45, 0.6], [2.15, 0.6, 0.2], [1.5, 1.15, 0.42], [2.0, 0.4, 0.72]][browK]!;
        if (t > -0.05 && t < 1.05 && y > 0.4) {
          const yb = B[0]! + Math.sin(Math.min(1, t / 0.68) * 1.57) * B[1]! - (t > 0.68 ? (t - 0.68) ** 1.3 * 3.4 : 0) + (woman ? 0.12 : -0.1), w = B[2]! * (woman ? 0.78 : 1.08) * (1 - 0.62 * ss(0.45, 1.05, t)) * ss(-0.06, 0.12, t), d = Math.abs(y - yb), h = noise(a * 9 - y * 7, y * 3 + a * 2);
          mixTo(browDark, (1 - ss(w * 0.55, w * 1.15, d + (h - 0.5) * w * 0.9)) * 0.9);
        }
        if (beard > 0) {
          // A shadow of beard under whatever grows there.
          const jaw = 1 - ss(3.1, 2.2, a) * ss(-5.3, -4.7, y), top = ss(-3.4 + a * 0.45, -4.2 + a * 0.45, y), mt = a < 2.9 ? ss(-4.45, -4.7, y) * ss(-5.7, -5.5, y) : 0, k = Math.max(jaw * top, mt) * (1 - lips) * ss(0.02, 0.05, z);
          mixTo(lerp(lerp(hair, [58, 44, 40], 0.45), sk, beard === 1 ? 0.35 : 0.2), k * (beard === 1 ? 0.28 + 0.3 * grain(i, j) : beard >= 4 ? 0.62 : beard === 3 ? (a < 1.7 ? 0.5 : 0.12) : 0.16));
        }
        if (old > 0.02) {
          const wr = Math.max(...[3.7, 4.6, 5.5].map((l) => (a < 4.2 ? 1 - ss(0.04, 0.15, Math.abs(y - l - 0.18 * Math.sin(a * 1.4 + l))) : 0)), ...[0.35, 0, -0.35].map((s) => (a > 5.0 && a < 6.6 ? 1 - ss(0.03, 0.13, Math.abs(y - 0.1 - s * (a - 4.4))) : 0)), 1 - ss(0.05, 0.22, near(a, y, [1.9, -3.2, 2.9, -4.6, 3.1, -6]))) * old * 0.4;
          r *= 1 - wr * 0.8; G *= 1 - wr; b *= 1 - wr;
        }
        if (look.mark) { const k = markAt(look.mark, x, y, z) * (0.72 + mottled * 0.5) * (1 - lips * 0.5); if (k > 0) { const sh = (r + G + b) / (sk[0] + sk[1] + sk[2]); mixTo([mark[0] * sh, mark[1] * sh, mark[2] * sh], Math.min(1, k * 0.85)); } }
        if (look.scar) { const d = scarAt(look.scar, x, y, z); if (d < 0.5) { const inn = 1 - ss(0.05, 0.13, d), rim = 1 - ss(0.12, 0.34, d); mixTo([sk[0] * 1.02, sk[1] * 0.72, sk[2] * 0.7], rim * 0.5); mixTo([Math.min(255, sk[0] * 1.2 + 14), Math.min(255, sk[1] * 1.12 + 12), Math.min(255, sk[2] * 1.12 + 14)], inn * 0.9); } }
        // Freckles for the fair.
        if (look.face % 4 === 1 && lum > 0.62 && warm && y < 0.2 && y > -3.4 && a < 6) { const f = noise(wx * 900, wy * 900); if (f > 0.8) mixTo([sk[0] * 0.72, sk[1] * 0.56, sk[2] * 0.46], (f - 0.8) * 2.4); }
      }
      // Under the hair the scalp has its colour.
      if (!bald && !hooded) {
        const dz = wz - cz, dy = wy - cy, az = Math.atan2(wx, dz), el = Math.atan2(dy, Math.hypot(wx, dz)), l = hairline(az) + (noise(wx * 260, wy * 260) - 0.5) * 0.09;
        let k = ss(l - 0.05, l + 0.07, el);
        if (crown) k *= 1 - ss(0.56, 0.66, el);
        if (sides && (hairId === 'kriger' ? el < 0.5 : Math.abs(Math.sin(az) * Math.cos(el)) > 0.2)) k *= 0.3;
        if (hairId === 'snau') k *= 0.62 + 0.25 * grain(i, j);
        if (k > 0) { const st = 0.62 + 0.3 * noise(wx * 700 + wz * 500, wy * 60 + wz * 90); mixTo([hair[0] * st, hair[1] * st, hair[2] * st], k * 0.92); }
      }
    }
    out[o] = r; out[o + 1] = G; out[o + 2] = b; out[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  strip(g, S, hair, iris, glow, look);
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // Which parts are metal, and which shine by themselves.
  const mc = document.createElement('canvas');
  mc.width = 128;
  mc.height = 160;
  const m = mc.getContext('2d')!, box = ([x, y, w, h]: [number, number, number, number]) => [x * 128, 128 + y * 32, w * 128, h * 32] as const;
  m.fillStyle = '#000';
  m.fillRect(0, 0, 128, 160);
  m.fillStyle = 'rgb(255,0,0)';
  m.fillRect(...box(SW.gull));
  m.fillRect(...box(SW.staal));
  m.fillStyle = 'rgb(0,190,0)';
  m.fillRect(...box(SW.stein));
  if (glow) { const [x, y, w, h] = box(EYE), r = m.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.22); r.addColorStop(0, 'rgb(0,150,0)'); r.addColorStop(0.75, 'rgb(0,125,0)'); r.addColorStop(1, 'rgb(0,0,0)'); m.fillStyle = r; m.fillRect(x, y, w, h); }
  const mask = new THREE.CanvasTexture(mc);
  mask.flipY = false;
  return { map, mask };
}
function lerp(a: C3, b: C3, k: number): C3 { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }

/** Hair in eight shades, an eye, and a square for each thing one can wear. */
function strip(g: CanvasRenderingContext2D, S: number, hair: C3, iris: number, glow: boolean, look: Look): void {
  const h = S * STRIP, at = ([x, y, w, q]: [number, number, number, number]) => [x * S, S + y * h, w * S, q * h] as const;
  const strands = (r: readonly [number, number, number, number], seed: number) => {
    const [x, y, w, q] = r, im = g.createImageData(Math.ceil(w), Math.ceil(q)), d = im.data;
    for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) {
      const u = (i / im.width) * 8, lockN = Math.floor(u), f = u - lockN, v = j / im.height, tone = 0.86 + 0.3 * grain(lockN + seed, 3), n = noise(i * 0.42 + seed, v * 5 + lockN * 7), fine = grain(i, lockN + seed) * 0.14;
      // Dark at the root and along the edges, a soft shine a third of the way down.
      const k = tone * (0.66 + 0.34 * ss(0, 0.28, v)) * (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, f)))) * (0.84 + 0.3 * n + fine) + 0.2 * Math.exp(-(((v - 0.36 - 0.05 * n) / 0.1) ** 2)) * Math.sin(Math.PI * f), o = (j * im.width + i) * 4;
      d[o] = Math.min(255, hair[0] * k + 6 * k); d[o + 1] = Math.min(255, hair[1] * k + 4 * k); d[o + 2] = Math.min(255, hair[2] * k + 4 * k); d[o + 3] = 255;
    }
    g.putImageData(im, Math.round(x), Math.round(y));
  };
  strands(at(SW.har), 1);
  strands(at(SW.skjegg), 5);
  // The eye.
  {
    const [x, y, w, q] = at(EYE), cx = x + w / 2, cy = y + q / 2, r = (w / 2) * 0.94, c = rgb(iris), white: C3 = glow ? lerp([214, 212, 206], c, 0.3) : [232, 226, 218];
    g.fillStyle = css(white, 0.72);
    g.fillRect(x, y, w, q);
    const sc = g.createRadialGradient(cx, cy + r * 0.1, r * 0.1, cx, cy, r * 0.85);
    sc.addColorStop(0, css(white)); sc.addColorStop(0.5, css(white, 0.97)); sc.addColorStop(0.75, css(lerp(white, [190, 120, 110], 0.35), 0.86)); sc.addColorStop(1, css(white, 0.6));
    g.fillStyle = sc;
    g.fillRect(x, y, w, q);
    const ir = r * 0.36, disc = (a: number, fill: string | CanvasGradient, dy = 0) => { g.fillStyle = fill; g.beginPath(); g.arc(cx, cy + dy, a, 0, 7); g.fill(); };
    disc(ir * 1.08, css(c, 0.28));
    const gr = g.createLinearGradient(0, cy - ir, 0, cy + ir);
    gr.addColorStop(0, css(c, 0.5)); gr.addColorStop(0.55, css(c, 1)); gr.addColorStop(1, css(lerp(c, [255, 255, 255], 0.25), 1.18));
    disc(ir, gr);
    g.strokeStyle = css(c, 0.55);
    g.lineWidth = Math.max(1, ir * 0.03);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, k = 0.55 + 0.35 * grain(i, 2); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * ir * 0.45, cy + Math.sin(a) * ir * 0.45); g.lineTo(cx + Math.cos(a) * ir * (0.45 + k * 0.5), cy + Math.sin(a) * ir * (0.45 + k * 0.5)); g.stroke(); }
    g.globalAlpha = 1;
    if (!glow) disc(ir * 0.44, '#0a070a');
    else disc(ir * 0.36, css(lerp(c, [255, 255, 255], 0.45)));
    // Shade from the lid, and the light in it.
    const sh = g.createLinearGradient(0, cy - r * 0.6, 0, cy);
    sh.addColorStop(0, 'rgba(30,14,20,0.75)'); sh.addColorStop(1, 'rgba(30,14,20,0)');
    g.fillStyle = sh;
    g.fillRect(x, y, w, q / 2);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.ellipse(cx - ir * 0.36, cy - ir * 0.42, ir * 0.2, ir * 0.24, -0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.beginPath(); g.arc(cx + ir * 0.4, cy + ir * 0.42, ir * 0.12, 0, 7); g.fill();
  }
  const flat = (s: Swatch, a: string, b: string) => { const [x, y, w, q] = at(SW[s]), l = g.createLinearGradient(0, y, 0, y + q); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(x - 1, y, w + 2, q); };
  flat('gull', '#f6cf6a', '#a8701e'); flat('staal', '#d8dee8', '#7a8292'); flat('bein', '#c9b182', '#fff4d8'); flat('horn', '#4a3a34', '#cbb690'); flat('laer', '#5a3a26', '#3a2418'); flat('glass', '#bfe8f4', '#7ab8d0'); flat('stein', '#8ae4ff', '#3aa0e8');
  flat('stoff', css(rgb(MARK_COLORS[look.markColor] ?? 0x8a2020), 1.05), css(rgb(MARK_COLORS[look.markColor] ?? 0x8a2020), 0.7));
}
export const browNames = BROWS;
