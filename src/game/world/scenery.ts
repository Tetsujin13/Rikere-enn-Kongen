// Sculpted pieces, set out by the hundred: each kind is drawn in one go, and
// every single one knows the lamp light at its foot, at its top and which way
// it comes from.

import * as THREE from 'three';
import { isTree, trees } from './trees';
import { hasLeaves, leavesFor } from './leaves';
import { graphics } from '../post';
import { figureOf, type Figure } from '../cast/figures';
import type { TilesetId } from '../../core/dungeon/tilesets';
import { cutAway, heroAt, SEE_THROUGH, caustics, flicker, hash, ONLY_TWO, put, worldTime, type Kit } from './kit';
import type { Prop } from './looks';

export interface SpotLight {
  color: THREE.Color;
  dir: THREE.Vector3;
}
export type LightAt = (x: number, y: number, z: number) => SpotLight;

interface Lot {
  fig: Figure;
  part: string;
  at: THREE.Matrix4[];
  tint: number[];
  /** What it is drawn by, near and far. */
  drawn?: THREE.InstancedMesh[];
}
export interface Handle { lot: Lot; index: number }
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Takes one piece out of the picture. */
export function hide(h: Handle): void {
  for (const m of h.lot.drawn ?? []) { m.setMatrixAt(h.index, NONE); m.instanceMatrix.needsUpdate = true; }
}

/** The kits a place draws from. */
export function kitsFor(set: TilesetId): string[] {
  const own = set === 'solkloster' ? ['solkloster', 'skog'] : [set];
  return [...new Set(['felles', 'smaa', 'krypt', 'gruve', ...own])].map((k) => `kit_${k}`);
}

const materials = new Map<string, THREE.MeshStandardMaterial>();
function kitMaterial(f: Figure): THREE.MeshStandardMaterial {
  const known = materials.get(f.id);
  if (known) return known;
  const m = new THREE.MeshStandardMaterial({ map: f.map, roughness: 0.85 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMask = { value: f.mask };
    shader.uniforms.uFlicker = flicker;
    shader.uniforms.uTime = worldTime;
    shader.uniforms.uCaustic = caustics;
    shader.uniforms.uHeroAt = heroAt;
    shader.uniforms.uCut = cutAway;
    // Under an open sky no side of a rock is black, not even the back of it.
    shader.uniforms.uLift = { value: new THREE.Color(f.id === 'kit_skog' ? 0x86867a : 0x000000) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 iLo;\nattribute vec3 iHi;\nattribute vec4 iDir;\nvarying vec3 vLamp;\nvarying vec3 vAt;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
{
  vec3 wn = normalize(mat3(instanceMatrix) * normal);
  float up = clamp(position.y / iDir.w, 0.0, 1.0);
  vLamp = mix(iLo, iHi, up) * (0.45 + 0.85 * max(0.0, dot(wn, iDir.xyz) * 0.75 + 0.25));
  vAt = (instanceMatrix * vec4(position, 1.0)).xyz;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMask;\nuniform vec3 uLift;\nuniform float uFlicker;\nuniform float uTime;\nuniform float uCaustic;\nvarying vec3 vLamp;\nvarying vec3 vAt;' + SEE_THROUGH)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nseeThrough(vAt);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb += uLift * smoothstep(0.24, 0.0, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 mk = texture2D(uMask, vMapUv).rgb;\nroughnessFactor = mix(roughnessFactor, 0.4, mk.r);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mk.r * 0.35;')
      .replace('#include <lights_fragment_begin>', ONLY_TWO())
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vLamp * uFlicker;
totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.25, 0.9, mk.g) * 1.6;
if (uCaustic > 0.0) { float w = abs(sin(vAt.x * 1.5 + sin(vAt.z * 1.1 + uTime * 0.5)) + sin(vAt.z * 1.4 + vAt.y - uTime * 0.4)); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 1.0, 1.0) * pow(clamp(1.0 - w * 0.62, 0.0, 1.0), 3.0) * uCaustic * 0.8; }`,
      );
  };
  m.customProgramCacheKey = () => 'scenery';
  m.userData.keep = true;
  materials.set(f.id, m);
  return m;
}

const CELL = 26;
export interface Lod {
  near: THREE.Object3D;
  far: THREE.Object3D;
  x: number;
  z: number;
  r: number;
}
/** Swaps far rock and trees for their plain twins. */
export function updateLods(lods: readonly Lod[], x: number, z: number): void {
  for (const l of lods) {
    const near = Math.hypot(l.x - x, l.z - z) - l.r < 14;
    l.near.visible = near;
    l.far.visible = !near;
  }
}

export class Scenery {
  private lots = new Map<string, Lot>();

  has(kit: string, part: string): boolean {
    return !!figureOf(`kit_${kit}`)?.parts.has(part);
  }

  /** Returns a handle for taking the piece away again (see hide). */
  add(kit: string, part: string, at: THREE.Matrix4, tint = 0xffffff): Handle | null {
    const fig = figureOf(`kit_${kit}`);
    if (!fig?.parts.has(part)) return null;
    const key = `${kit}|${part}|${Math.floor(at.elements[12]! / CELL)}|${Math.floor(at.elements[14]! / CELL)}`;
    let lot = this.lots.get(key);
    if (!lot) this.lots.set(key, (lot = { fig, part, at: [], tint: [] }));
    lot.at.push(at);
    lot.tint.push(tint);
    return { lot, index: lot.at.length - 1 };
  }

  /** A piece from the tables, standing on the ground, with its lamp and flames. */
  prop(k: Kit, p: Prop, x: number, y: number, z: number, yaw: number, size = 1, flame = 0xffc060): Handle | null {
    const [kit, part, own, lamp, power] = p;
    const s = own * size;
    const handle = this.add(kit, part, put(x, y, z, yaw, s));
    if (lamp !== undefined) k.lamp(x, y + 1.3 * s, z, lamp, (power ?? 1) * Math.min(1.3, 0.6 + size * 0.4), 8 + 7 * (power ?? 1));
    if (part === 'fat' || part === 'fyrfat') k.flame(x, y + (part === 'fat' ? 1.45 : 1.3) * s, z, 1.9 * s, flame);
    if (part === 'lysestake') for (let i = 0; i < 5; i++) k.flame(x + Math.cos(i * 1.257 - yaw) * 0.41 * s, y + 1.46 * s, z + Math.sin(i * 1.257 - yaw) * 0.41 * s, 0.4 * s, flame);
    return handle;
  }

  build(light: LightAt): THREE.Group {
    const group = new THREE.Group();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
    const lods: Lod[] = [];
    const make = (lot: Lot, src: THREE.BufferGeometry) => {
      const n = lot.at.length;
      // Crowns let the sky through.
      const leafy = lot.fig.id === 'kit_skog' && /^(eik|host|gran|busk|hostbusk|bregne)/.test(lot.part);
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = src.index;
      for (const [name, a] of Object.entries(src.attributes)) geo.setAttribute(name, a);
      const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), dir = new Float32Array(n * 4);
      const mesh = new THREE.InstancedMesh(geo, kitMaterial(lot.fig), n);
      const tall = Math.max(0.05, src.boundingBox!.max.y);
      lot.at.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        m.decompose(p, q, s);
        const h = tall * Math.abs(s.y);
        const a = light(p.x, p.y + Math.min(0.5, h * 0.3), p.z);
        lo.set([a.color.r, a.color.g, a.color.b], i * 3);
        const b = light(p.x, p.y + Math.min(6, h * 0.9), p.z);
        hi.set([b.color.r, b.color.g, b.color.b], i * 3);
        dir.set([b.dir.x, b.dir.y, b.dir.z, tall], i * 4);
        mesh.setColorAt(i, c.setHex(lot.tint[i]!).multiplyScalar(leafy ? 1.7 : 1));
      });
      geo.setAttribute('iLo', new THREE.InstancedBufferAttribute(lo, 3));
      geo.setAttribute('iHi', new THREE.InstancedBufferAttribute(hi, 3));
      geo.setAttribute('iDir', new THREE.InstancedBufferAttribute(dir, 4));
      geo.boundingSphere = src.boundingSphere;
      geo.boundingBox = src.boundingBox;
      mesh.computeBoundingSphere();
      // Rock walls stand in their own shade already, and small things hardly throw any.
      mesh.castShadow = graphics.quality === 'high' && !lot.part.startsWith('klippe') && lot.fig.id !== 'kit_smaa';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.name = lot.part;
      (lot.drawn ??= []).push(mesh);
      group.add(mesh);
      return mesh;
    };
    for (const lot of this.lots.values()) {
      if (isTree(lot.part)) {
        const [near, far] = trees(lot.part, lot.at, lot.tint);
        group.add(near, far);
        const box = new THREE.Box3();
        for (const m of lot.at) box.expandByPoint(p.setFromMatrixPosition(m));
        far.visible = false;
        box.getCenter(p);
        lods.push({ near, far, x: p.x, z: p.z, r: box.getSize(s).length() / 2 + 7 });
        continue;
      }
      const near = make(lot, lot.fig.parts.get(lot.part)!);
      if (hasLeaves(lot.fig.id, lot.part)) group.add(leavesFor(lot.part, lot.fig.parts.get(lot.part)!, lot.at));
      // Rock and trees have a plain twin for the distance.
      const plain = lot.fig.parts.get(`${lot.part}_`);
      if (!plain) continue;
      const far = make(lot, plain);
      far.castShadow = far.visible = false;
      const at = near.boundingSphere!;
      lods.push({ near, far, x: at.center.x, z: at.center.z, r: at.radius });
    }
    group.userData.lods = lods;
    return group;
  }
}

/** Tufts of grass, swaying a little; lit like the ground they grow on. */
export function grass(spots: { x: number; y: number; z: number; size: number; color: number }[], light: LightAt): THREE.Group {
  const group = new THREE.Group();
  if (!spots.length) return group;
  const blade: number[] = [], tip: number[] = [], idx: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + hash(i) * 0.8, r = 0.05 + hash(i, 1) * 0.1, lean = 0.12 + hash(i, 2) * 0.2, h = 0.32 + hash(i, 3) * 0.32, w = 0.035;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, dx = -Math.sin(a) * w, dz = Math.cos(a) * w;
    const b = blade.length / 3;
    blade.push(cx - dx, 0, cz - dz, cx + dx, 0, cz + dz, cx + Math.cos(a) * lean * 0.4 - dx * 0.8, h * 0.6, cz + Math.sin(a) * lean * 0.4 - dz * 0.8, cx + Math.cos(a) * lean * 0.4 + dx * 0.8, h * 0.6, cz + Math.sin(a) * lean * 0.4 + dz * 0.8, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    tip.push(0, 0, 0.6, 0.6, 1);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldTime;
    shader.uniforms.uFlicker = flicker;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tip;\nattribute vec3 iLo;\nvarying vec3 vLamp;\nvarying float vTip;\nuniform float uTime;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip = tip;\nvLamp = iLo;\nfloat wx = instanceMatrix[3].x, wz = instanceMatrix[3].z;\ntransformed.x += tip * tip * (0.07 * sin(uTime * 1.6 + wx * 0.5 + wz * 0.3) + 0.03 * sin(uTime * 3.7 + wx * 1.9));\ntransformed.z += tip * tip * 0.05 * sin(uTime * 1.3 + wz * 0.6);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLamp;\nvarying float vTip;\nuniform float uFlicker;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.42 + 0.85 * vTip;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', ONLY_TWO())
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLamp * uFlicker;');
  };
  const cells = new Map<string, typeof spots>();
  for (const s of spots) {
    const key = `${Math.floor(s.x / 30)}|${Math.floor(s.z / 30)}`;
    cells.set(key, [...(cells.get(key) ?? []), s]);
  }
  const c = new THREE.Color();
  for (const list of cells.values()) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(blade.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.setIndex(idx);
    const lo = new Float32Array(list.length * 3);
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, put(s.x, s.y, s.z, hash(Math.round(s.x * 9), Math.round(s.z * 9)) * 6, s.size));
      mesh.setColorAt(i, c.setHex(s.color));
      const l = light(s.x, s.y + 0.3, s.z);
      lo.set([l.color.r, l.color.g, l.color.b], i * 3);
    });
    g.setAttribute('iLo', new THREE.InstancedBufferAttribute(lo, 3));
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}
