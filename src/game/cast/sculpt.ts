// Clay for figures: tubes along bones, turned shapes and slabs, all skinned to
// the rig and painted with vertex colours over brushed textures. A finished
// figure is one mesh per material.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { painted, paintedNormal } from '../textures';
import { chunk } from '../world/kit';
import type { Pose } from './rig';

export type Stuff = 'cloth' | 'metal' | 'hide' | 'glow';
export type Weights = [string, number][];
type Paint = number | ((p: THREE.Vector3, t: number, a: number) => number | THREE.Color);

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export { smooth };

/** One ring of a tube: middle, half-width, half-depth, who carries it, and optional shape round the edge. */
export interface Ring {
  at: THREE.Vector3;
  rx: number;
  rz: number;
  w: Weights;
  /** Multiplies the radius at an angle (0 = +z front, turning towards +x). */
  form?: (a: number) => number;
}

export class Sculpt {
  private lots = new Map<Stuff, THREE.BufferGeometry[]>();
  private index: Map<string, number>;

  constructor(readonly pose: Pose) {
    this.index = new Map(pose.order.map((n, i) => [n, i]));
  }

  j(name: string): THREE.Vector3 {
    return this.pose.joint(name);
  }

  private push(stuff: Stuff, g: THREE.BufferGeometry, weigh: (p: THREE.Vector3, i: number) => Weights, paint: Paint, info?: { t: Float32Array; a: Float32Array }): void {
    const pos = g.getAttribute('position');
    const n = pos.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i);
      const w = weigh(p, i).filter(([, v]) => v > 0.001).sort((x, y) => y[1] - x[1]).slice(0, 4);
      const sum = w.reduce((s, [, v]) => s + v, 0) || 1;
      w.forEach(([name, v], k) => {
        si[i * 4 + k] = this.index.get(name) ?? 0;
        sw[i * 4 + k] = v / sum;
      });
      const q = typeof paint === 'number' ? paint : paint(p, info?.t[i] ?? 0, info?.a[i] ?? 0);
      if (typeof q === 'number') c.setHex(q);
      else c.copy(q);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const flat = g.index ? g.toNonIndexed() : g;
    // Texture by position: strokes keep their size on every part.
    const fp = flat.getAttribute('position'), fn = flat.getAttribute('normal');
    const uv = new Float32Array(fp.count * 2);
    for (let t = 0; t < fp.count; t += 3) {
      const nx = Math.abs(fn.getX(t) + fn.getX(t + 1) + fn.getX(t + 2)), ny = Math.abs(fn.getY(t) + fn.getY(t + 1) + fn.getY(t + 2)), nz = Math.abs(fn.getZ(t) + fn.getZ(t + 1) + fn.getZ(t + 2));
      for (let i = t; i < t + 3; i++) {
        const [a, b] = ny > nx && ny > nz ? [fp.getX(i), fp.getZ(i)] : nx > nz ? [fp.getZ(i), fp.getY(i)] : [fp.getX(i), fp.getY(i)];
        uv[i * 2] = a / 0.9;
        uv[i * 2 + 1] = b / 0.9;
      }
    }
    flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const k of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'color'].includes(k)) flat.deleteAttribute(k);
    const lot = this.lots.get(stuff) ?? [];
    lot.push(flat);
    this.lots.set(stuff, lot);
  }

  /** A shape that follows one bone stiffly. Placed in rest-pose metres. */
  fix(stuff: Stuff, bone: string | Weights, shape: THREE.BufferGeometry, at: THREE.Matrix4, paint: Paint): void {
    const g = shape.clone().applyMatrix4(at);
    if (at.determinant() < 0) flip(g);
    const w: Weights = typeof bone === 'string' ? [[bone, 1]] : bone;
    this.push(stuff, g, () => w, paint);
  }

  /** The same thing on both sides; bone names end in _l, which becomes _r. */
  pair(stuff: Stuff, bone: string, shape: THREE.BufferGeometry, at: THREE.Matrix4, paint: Paint): void {
    this.fix(stuff, bone, shape, at, paint);
    this.fix(stuff, bone.replace(/_l$/, '_r'), shape, new THREE.Matrix4().makeScale(-1, 1, 1).multiply(at), paint);
  }

  /** A closed tube through rings. */
  tube(stuff: Stuff, rings: Ring[], paint: Paint, o: { sides?: number; axis?: THREE.Vector3; open?: boolean } = {}): void {
    const sides = o.sides ?? 12;
    // Rounder in between: three rings for each one given.
    const fine: { at: THREE.Vector3; rx: number; rz: number; w: Weights; form: ((a: number) => number) | undefined; t: number }[] = [];
    const curve = new THREE.CatmullRomCurve3(rings.map((r) => r.at), false, 'centripetal');
    const steps = 3;
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < (i === rings.length - 2 ? steps + 1 : steps); k++) {
      const f = k / steps, a = rings[i]!, b = rings[i + 1]!, e = f * f * (3 - 2 * f);
      const w: Weights = [...a.w.map(([n, v]) => [n, v * (1 - f)] as [string, number])];
      for (const [n, v] of b.w) {
        const same = w.find((q) => q[0] === n);
        if (same) same[1] += v * f;
        else w.push([n, v * f]);
      }
      fine.push({ at: curve.getPoint((i + f) / (rings.length - 1)), rx: a.rx + (b.rx - a.rx) * e, rz: a.rz + (b.rz - a.rz) * e, w, form: a.form || b.form ? (q) => (a.form?.(q) ?? 1) * (1 - f) + (b.form?.(q) ?? 1) * f : undefined, t: (i + f) / (rings.length - 1) });
    }
    const pos: number[] = [], t: number[] = [], ang: number[] = [], idx: number[] = [], who: number[] = [];
    fine.forEach((r, i) => {
      const dir = (fine[Math.min(fine.length - 1, i + 1)]!.at.clone().sub(fine[Math.max(0, i - 1)]!.at)).normalize();
      // Side and front of the ring: front leans to +z, or up when the tube itself runs along z.
      const ref = o.axis ?? (Math.abs(dir.z) > 0.8 ? V(0, 1, 0) : V(0, 0, 1));
      const front = ref.clone().addScaledVector(dir, -ref.dot(dir)).normalize();
      const side = new THREE.Vector3().crossVectors(front, dir).normalize();
      if (side.x < -0.01) side.negate();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2, k = r.form?.(a) ?? 1;
        const p = r.at.clone().addScaledVector(side, Math.sin(a) * r.rx * k).addScaledVector(front, Math.cos(a) * r.rz * k);
        pos.push(p.x, p.y, p.z);
        t.push(r.t);
        ang.push(a);
        who.push(i);
      }
    });
    const rows = fine.length;
    for (let i = 0; i < rows - 1; i++) for (let s = 0; s < sides; s++) {
      const a = i * sides + s, b = i * sides + ((s + 1) % sides), c = a + sides, d = b + sides;
      idx.push(a, b, d, a, d, c);
    }
    if (!o.open) for (const end of [0, rows - 1]) {
      const m = pos.length / 3;
      pos.push(fine[end]!.at.x, fine[end]!.at.y, fine[end]!.at.z);
      t.push(fine[end]!.t);
      ang.push(0);
      who.push(end);
      for (let s = 0; s < sides; s++) idx.push(m, end * sides + s, end * sides + ((s + 1) % sides));
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(orient(pos, idx, fine.map((r) => r.at), who));
    g.computeVertexNormals();
    this.push(stuff, g, (_p, i) => fine[who[i]!]!.w, paint, { t: new Float32Array(t), a: new Float32Array(ang) });
    g = null!;
  }

  /** Limbs on both sides from rings given for the left. */
  limbs(stuff: Stuff, rings: Ring[], paint: Paint, o: { sides?: number; axis?: THREE.Vector3; open?: boolean } = {}): void {
    this.tube(stuff, rings, paint, o);
    this.tube(
      stuff,
      rings.map((r) => ({ ...r, at: V(-r.at.x, r.at.y, r.at.z), w: r.w.map(([n, v]) => [n.replace(/_l$/, '_r'), v] as [string, number]) })),
      paint,
      o,
    );
  }

  /** A hanging cloth: rows from top to bottom, columns from left to right. Both sides show. */
  drape(rows: number, cols: number, f: (u: number, v: number) => THREE.Vector3, w: (u: number, v: number) => Weights, paint: Paint): void {
    const pos: number[] = [], t: number[] = [], a: number[] = [], idx: number[] = [], ws: Weights[] = [];
    for (const back of [0, 1]) for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const p = f(c / cols, r / rows);
      pos.push(p.x, p.y, p.z);
      t.push(r / rows);
      a.push(c / cols);
      ws.push(w(c / cols, r / rows));
      if (r < rows && c < cols) {
        const q = back * (rows + 1) * (cols + 1) + r * (cols + 1) + c, d = q + cols + 1;
        idx.push(...(back ? [q, d, q + 1, q + 1, d, d + 1] : [q, q + 1, d, q + 1, d + 1, d]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.push('cloth', g, (_p, i) => ws[i]!, paint, { t: new Float32Array(t), a: new Float32Array(a) });
  }

  finish(): Map<Stuff, THREE.BufferGeometry> {
    const out = new Map<Stuff, THREE.BufferGeometry>();
    for (const [s, list] of this.lots) out.set(s, mergeGeometries(list)!);
    return out;
  }
}

function flip(g: THREE.BufferGeometry): void {
  if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
  const a = g.index!.array;
  for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2]!, a[i + 1]!];
}

/** Winds the triangles so they face away from the middle line. */
function orient(pos: number[], idx: number[], mid: THREE.Vector3[], who: number[]): number[] {
  const p = (i: number) => V(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  let vote = 0;
  for (let i = 0; i < Math.min(idx.length, 240); i += 3) {
    const a = p(idx[i]!), n = p(idx[i + 1]!).sub(a).cross(p(idx[i + 2]!).sub(a));
    vote += Math.sign(n.dot(a.clone().sub(mid[who[idx[i]!]!]!)));
  }
  const body = vote < 0 ? idx.map((_, i) => idx[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) : idx;
  // The end caps are judged one by one.
  const lo = mid[0]!.clone().sub(mid[Math.min(1, mid.length - 1)]!), hi = mid[mid.length - 1]!.clone().sub(mid[Math.max(0, mid.length - 2)]!);
  const first = pos.length / 3 - 2;
  for (let i = 0; i < body.length; i += 3) {
    const c = body[i]!;
    const cap = c === first ? lo : c === first + 1 ? hi : null;
    if (!cap) continue;
    const a = p(c), n = p(body[i + 1]!).sub(a).cross(p(body[i + 2]!).sub(a));
    if (n.dot(cap) < 0) [body[i + 1], body[i + 2]] = [body[i + 2]!, body[i + 1]!];
  }
  return body;
}

// ------------------------------------------------------------------ materials

export interface FigureLight {
  /** Lamp light where the figure stands (set by the renderer). */
  ambient: { value: THREE.Color };
  rim: { value: THREE.Color };
}
export const figureLight = (): FigureLight => ({ ambient: { value: new THREE.Color(0.25, 0.2, 0.16) }, rim: { value: new THREE.Color(0.32, 0.36, 0.46) } });

/** Adds the light of the place and a painted edge light to any figure's material. */
export function litFigure(m: THREE.MeshStandardMaterial, l: FigureLight): void {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  const had = key();
  m.onBeforeCompile = (shader, r) => {
    before.call(m, shader, r);
    shader.uniforms.uAmbient = l.ambient;
    shader.uniforms.uRim = l.rim;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 uAmbient;\nuniform vec3 uRim;\nvoid main() {').replace(
      '#include <emissivemap_fragment>',
      `// White cloth and hair keep some room for the light.
diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.35, 1.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
#include <emissivemap_fragment>
{
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sky = 0.62 + 0.38 * dot(normal, upV);
  totalEmissiveRadiance += diffuseColor.rgb * uAmbient * sky;
  float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.12) * uRim * edge * (0.45 + 0.55 * sky);
}`,
    );
  };
  m.customProgramCacheKey = () => `${had}|figure`;
}

export function figureMaterial(stuff: Stuff, l: FigureLight): THREE.MeshStandardMaterial {
  if (stuff === 'glow') {
    const g = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    g.userData.baseEmissive = 0x000000;
    g.userData.baseEmissiveIntensity = 1;
    g.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 1.6;');
    };
    g.customProgramCacheKey = () => 'figure-glow';
    return g;
  }
  const name = stuff === 'cloth' ? 'm_cloth' : stuff === 'metal' ? 'm_metal' : 'm_hide';
  const m = new THREE.MeshStandardMaterial({ map: painted(name), normalMap: paintedNormal(name), vertexColors: true, roughness: stuff === 'metal' ? 0.38 : 0.85, metalness: stuff === 'metal' ? 0.45 : 0, side: stuff === 'metal' ? THREE.DoubleSide : THREE.FrontSide });
  const relief = stuff === 'metal' ? 0.2 : 0.4;
  m.normalScale.set(relief, relief);
  m.userData.baseEmissive = 0x000000;
  m.userData.baseEmissiveIntensity = 1;
  litFigure(m, l);
  return m;
}

/** A colour a little lighter or darker. */
export const shade = (hex: number, k: number): THREE.Color => new THREE.Color(hex).multiplyScalar(k);
export const slab = chunk;
