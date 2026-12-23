// Reads the sculpted figures (public/figures/*.fig, made by scripts/forge):
// one mesh, one painted picture and one mask each. They are fetched when a
// place needs them and then kept.

import * as THREE from 'three';
import type { Style } from '../actors';
import { decode91 } from '../base91';
import { litFigure, type FigureLight } from './sculpt';
import type { Build } from './rig';

/** How much of the hair a figure's own headgear hides. */
export type Cover = 'ingen' | 'hatt' | 'hette';
/** What the sculptor noted about a face that is made in the game. */
export interface FaceNote {
  /** The head against a person's. */
  size?: number;
  skin: number;
  eye?: number;
  brow?: number;
  jaw?: number;
  nose?: number;
  age?: number;
  glow?: number;
  ears?: string;
  tusks?: number;
  female?: boolean;
  hair?: string;
  hairc?: number;
  beard?: string;
  beardc?: number;
}
export interface Figure {
  id: string;
  geometry: THREE.BufferGeometry;
  map: THREE.Texture;
  mask: THREE.Texture;
  /** Relief: how the surface leans along u (left half) and v (right half). */
  relief: THREE.Texture | null;
  build: Partial<Build>;
  size: number;
  style: Style | 'feral' | 'float';
  stoop: number;
  top: number;
  skinned: boolean;
  /** Scenery kits hold many pieces that share one picture. */
  parts: Map<string, THREE.BufferGeometry>;
  hat: [number, number] | null;
  keys: Map<string, { max: number; d: Int8Array }>;
  face: FaceNote | null;
  cover: Cover;
}
interface Head {
  build?: Partial<Build>;
  size?: number;
  style?: Figure['style'];
  stoop?: number;
  top?: number;
  nv: number;
  nt: number;
  lo: [number, number, number];
  span: number;
  geo: number;
  col: number;
  msk: number;
  skin?: number;
  nrm?: number;
  parts?: [string, number, number, number, number][];
  /** Triangles of what sits on the head (first, how many). */
  hat?: [number, number];
  /** Other shapes of the same body: name, biggest move in metres. */
  keys?: [string, number][];
  face?: FaceNote;
  cover?: Cover;
}

const ready = new Map<string, Figure>();
const pending = new Map<string, Promise<Figure | null>>();
const listeners = new Set<() => void>();
/** Called each time another figure has arrived. */
export function onFigure(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const figureOf = (id: string): Figure | null => ready.get(id) ?? null;

export function loadFigure(id: string): Promise<Figure | null> {
  const known = pending.get(id);
  if (known) return known;
  const p = read(id).then(
    (f) => {
      ready.set(id, f);
      for (const fn of listeners) fn();
      return f;
    },
    (e: unknown) => {
      console.warn(`Fant ikke figuren ${id}.`, e);
      return null;
    },
  );
  pending.set(id, p);
  return p;
}
/** Things every figure needs before it can be put together (the heads). */
export const alongside: (() => Promise<unknown>)[] = [];
export const loadFigures = (ids: Iterable<string>): Promise<unknown> => Promise.all([...[...new Set(ids)].map(loadFigure), ...alongside.map((f) => f())]);

interface Page {
  /** Figures carried by the page itself, as text (see base91.ts). */
  __REK_FIGS__?: Record<string, string>;
  /** The page has them beside it as scripts (figs/<id>.js), which also work from a plain folder. */
  __REK_FIGS_BESIDE__?: boolean;
}

export async function figureBytes(id: string): Promise<ArrayBuffer> {
  const page = window as unknown as Page;
  if (page.__REK_FIGS_BESIDE__ && !page.__REK_FIGS__?.[id]) {
    await new Promise<void>((done, fail) => {
      const s = document.createElement('script');
      s.src = new URL(`./figs/${id}.js`, document.baseURI).href;
      s.onload = () => {
        s.remove();
        done();
      };
      s.onerror = () => fail(new Error(`Fikk ikke hentet ${id}.`));
      document.head.append(s);
    });
  }
  const inline = page.__REK_FIGS__?.[id];
  if (inline) {
    if (page.__REK_FIGS_BESIDE__) delete page.__REK_FIGS__![id];
    return decode91(inline).buffer;
  }
  const r = await fetch(new URL(`./figures/${id}.fig`, document.baseURI).href);
  if (!r.ok) throw new Error(String(r.status));
  return r.arrayBuffer();
}

async function picture(b: Uint8Array, color: boolean): Promise<THREE.Texture> {
  const bitmap = await createImageBitmap(new Blob([b as BlobPart], { type: 'image/webp' }));
  const t = new THREE.Texture(bitmap as unknown as HTMLImageElement);
  t.flipY = false;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const inflate = async (b: Uint8Array): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

async function read(id: string): Promise<Figure> {
  const all = await figureBytes(id);
  const n = new DataView(all).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, n))) as Head;
  let at = 4 + n;
  const take = (len: number) => new Uint8Array(all, (at += len) - len, len);
  const packed = take(h.geo), col = take(h.col), msk = take(h.msk), nrm = h.nrm ? take(h.nrm) : null;
  const raw = await inflate(packed);
  const { nv, nt } = h;
  let o = 0;
  // Each row is stored as differences, low bytes first, then high bytes.
  const row16 = (count: number) => {
    const out = new Uint16Array(count);
    let v = 0;
    for (let i = 0; i < count; i++) out[i] = v = (v + (raw[o + i]! | (raw[o + count + i]! << 8))) & 65535;
    o += count * 2;
    return out;
  };
  const P = [row16(nv), row16(nv), row16(nv)], U = [row16(nv), row16(nv)];
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = h.lo[k]! + (P[k]![i]! / 65535) * h.span;
    uv[i * 2] = U[0]![i]! / 65535;
    uv[i * 2 + 1] = U[1]![i]! / 65535;
  }
  const s8 = new Int8Array(raw.buffer);
  let a = 0, b = 0;
  for (let i = 0; i < nv; i++) {
    a = ((a + s8[o + i]!) << 24) >> 24;
    b = ((b + s8[o + nv + i]!) << 24) >> 24;
    let x = a / 127, y = b / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) {
      const q = x;
      x = (1 - Math.abs(y)) * (q >= 0 ? 1 : -1);
      y = (1 - Math.abs(q)) * (y >= 0 ? 1 : -1);
    }
    const l = Math.hypot(x, y, z) || 1;
    nor[i * 3] = x / l;
    nor[i * 3 + 1] = y / l;
    nor[i * 3 + 2] = z / l;
  }
  o += nv * 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (h.skin) {
    const si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
    for (let k = 0; k < 4; k++) for (let i = 0; i < nv; i++) {
      si[i * 4 + k] = raw[o + k * nv + i]!;
      sw[i * 4 + k] = raw[o + (4 + k) * nv + i]!;
    }
    o += nv * 8;
    for (let i = 0; i < nv; i++) {
      // Rounding must not make anyone shrink.
      const sum = sw[i * 4]! + sw[i * 4 + 1]! + sw[i * 4 + 2]! + sw[i * 4 + 3]!;
      sw[i * 4] = Math.min(255, sw[i * 4]! + 255 - sum);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  }
  const keys: Figure['keys'] = new Map();
  for (const [name, max] of h.keys ?? []) {
    const d = new Int8Array(nv * 3);
    for (let k = 0; k < 3; k++) { let q = 0; for (let i = 0; i < nv; i++) d[i * 3 + k] = q = ((q + s8[o + k * nv + i]!) << 24) >> 24; }
    o += nv * 3;
    keys.set(name, { max, d });
  }
  const idx = nv > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3);
  let v = 0;
  for (let i = 0; i < nt * 3; i++) {
    const z = raw[o + i]! | (raw[o + nt * 3 + i]! << 8);
    v += (z >>> 1) ^ -(z & 1);
    idx[i] = v &= 65535;
  }
  const parts = new Map<string, THREE.BufferGeometry>();
  for (const [name, v0, vn, t0, tn] of h.parts ?? []) {
    const p = new THREE.BufferGeometry();
    p.setAttribute('position', new THREE.BufferAttribute(pos.slice(v0 * 3, (v0 + vn) * 3), 3));
    p.setAttribute('normal', new THREE.BufferAttribute(nor.slice(v0 * 3, (v0 + vn) * 3), 3));
    p.setAttribute('uv', new THREE.BufferAttribute(uv.slice(v0 * 2, (v0 + vn) * 2), 2));
    p.setIndex(new THREE.BufferAttribute(idx.slice(t0 * 3, (t0 + tn) * 3).map((q) => q - v0), 1));
    p.computeBoundingBox();
    p.computeBoundingSphere();
    p.userData.shared = true;
    parts.set(name, p);
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.userData.shared = true;
  const [map, mask, relief] = await Promise.all([picture(col, true), picture(msk, false), nrm ? picture(nrm, false) : null]);
  return { id, geometry: g, map, mask, relief, build: h.build ?? {}, size: h.size ?? 1, style: h.style ?? 'unarmed', stoop: h.stoop ?? 0, top: h.top ?? 1.8, skinned: !!h.skin, parts, hat: h.hat ?? null, keys, face: h.face ?? null, cover: h.cover ?? 'ingen' };
}

/** Painted colour, with metal and light where the mask says so. */
export function figurePaint(f: Pick<Figure, 'map' | 'mask' | 'relief'>, light: FigureLight, skin?: THREE.Color): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: f.map, roughness: 0.86, metalness: 0 });
  m.userData.baseEmissive = 0x000000;
  m.userData.baseEmissiveIntensity = 1;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMask = { value: f.mask };
    if (skin) shader.uniforms.uSkin = { value: skin };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uMask;${skin ? '\nuniform vec3 uSkin;' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 mk = texture2D(uMask, vMapUv).rgb;\nroughnessFactor = mix(roughnessFactor, 0.42, mk.r);')
      .replace('#include <map_fragment>', skin ? '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uSkin, smoothstep(0.35, 0.65, texture2D(uMask, vMapUv).b));' : '#include <map_fragment>')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mk.r * 0.35;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.25, 0.9, mk.g) * 1.7;');
  };
  if (f.relief) {
    const flat = m.onBeforeCompile;
    m.onBeforeCompile = (shader, r) => {
      flat.call(m, shader, r);
      shader.uniforms.uRelief = { value: f.relief };
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform sampler2D uMask;', `uniform sampler2D uMask;
uniform sampler2D uRelief;
vec3 leaning(vec3 N, vec3 eye, vec2 uv, vec2 lean, float side) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B));
  float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize((T * lean.x + B * lean.y) * k * side + N * sqrt(max(0.05, 1.0 - dot(lean, lean))));
}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec2 h = vec2(vMapUv.x * 0.5, vMapUv.y);
  vec2 lean = vec2(texture2D(uRelief, h).r, texture2D(uRelief, h + vec2(0.5, 0.0)).r) * 2.0 - 1.0;
  normal = leaning(normal, -vViewPosition, vMapUv, lean, 1.0);
}`);
    };
  }
  m.customProgramCacheKey = () => `${f.relief ? 'figr' : 'fig'}${skin ? 's' : ''}`;
  litFigure(m, light);
  return m;
}
