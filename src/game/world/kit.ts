// The workbench for dungeon scenery: shapes are gathered per material, lit
// once by every lamp in the place, and handed over as a handful of meshes.
//
// Lamp light is baked into the corners of the shapes, with shadows from walls
// and pillars. That way a dungeon can have a hundred torches and still cost
// the graphics card no more than one with none.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { painted, paintedGlow, paintedNormal, type PaintName } from '../textures';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  power: number;
  range: number;
}

/** `mix:a:b` lays b over a where `blend` says so. */
export type Surface = PaintName | 'glow' | 'shaft' | `mix:${PaintName}:${PaintName}`;

export interface AddOptions {
  at?: THREE.Matrix4;
  /** Multiplies the painting. */
  tint?: number;
  /** Metres per repeat of the texture; 'keep' uses the shape's own coordinates. */
  per?: number | 'keep';
  /** Turns the texture a quarter (grain along the other way). */
  turn?: boolean;
  /** Skips the darkening near floors and corners. */
  clean?: boolean;
  /** Light bounced up to high ceilings, which no lamp reaches. */
  lift?: number;
  /** For `mix:` surfaces: how much of the second picture lies here, 0..1. */
  blend?: (x: number, z: number) => number;
}

const up = new THREE.Vector3(0, 1, 0);
/** Place, turn and size in one matrix. */
export function put(x: number, y: number, z: number, yaw = 0, s: number | [number, number, number] = 1, tilt?: THREE.Euler): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromAxisAngle(up, yaw);
  if (tilt) q.multiply(new THREE.Quaternion().setFromEuler(tilt));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
}

/** A box with worn edges, standing on y = 0. */
export function chunk(w: number, h: number, d: number, bevel = Math.min(w, h, d) * 0.12): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, w / 2.01, h / 2.01, d / 2.01)).translate(0, h / 2, 0);
}
/** A turned shape from [radius, height] pairs. */
export function lathe(profile: [number, number][], sides = 12): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}
export function rock(seed: number, r = 0.5): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const k = 0.78 + 0.4 * hash(Math.round(v.x * 40) + seed * 13, Math.round(v.y * 40), Math.round(v.z * 40));
    p.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
export function shard(r: number, h: number): THREE.BufferGeometry {
  return lathe([[0.001, 0], [r * 0.8, 0], [r, h * 0.55], [r * 0.7, h * 0.8], [0.001, h]], 6);
}

export function hash(x: number, y = 0, z = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise, −1..1. */
export function wobble(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (a: number, b: number, d: number) => hash(xi + a, yi + b, zi + d);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

export interface BakeContext {
  /** Can light pass between two points on the map? */
  clear(x0: number, z0: number, x1: number, z1: number): boolean;
  /** Metres to the nearest wall or pillar (up to about 3). */
  toWall(x: number, z: number): number;
  ground(x: number, z: number): number;
}

/** One flicker for all baked light, moved along each frame by the renderer. */
export const flicker = { value: 1 };
/** Seconds, and how strongly the light ripples as if through water. */
export const worldTime = { value: 0 };
export const caustics = { value: 0 };
/** The hero's shoulders: whatever stands between them and the camera turns to lace. */
export const heroAt = { value: new THREE.Vector3(0, -99, 0) };
/** 1: the camera stands inside a wall, and what is nearer than the hero is cut away. */
export const cutAway = { value: 0 };
export const SEE_THROUGH = `
uniform vec3 uHeroAt;
uniform float uCut;
void seeThrough(vec3 p) {
  vec3 q = p - cameraPosition;
  vec3 d = uHeroAt - cameraPosition;
  float t = dot(q, d) / max(0.01, dot(d, d));
  float k = max(smoothstep(1.7, 0.7, length(q)), smoothstep(1.15, 0.7, length(q - d * t)) * step(0.0, t) * step(t, 0.8) * 0.92);
  if (uCut > 0.0 && p.y > uHeroAt.y - 1.2) k = max(k, uCut * smoothstep(0.98, 0.86, t));
  if (k > 0.01 && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584)))) < k) discard;
}`;
const RIPPLES = `
uniform float uTime;
uniform float uCaustic;
float ripple(vec2 p) {
  // Two sets of bent waves: where they meet, the light gathers.
  float t = uTime * 0.55;
  vec2 q = p + 0.35 * vec2(sin(p.y * 1.7 + t), cos(p.x * 1.5 - t * 1.1));
  float a = abs(sin(q.x * 1.9 + sin(q.y * 1.3 + t * 0.9)) + sin(q.y * 1.7 - t * 0.7 + sin(q.x * 1.1)));
  return pow(clamp(1.0 - a * 0.62, 0.0, 1.0), 3.0);
}`;
/** Lamps that are stored in the corners instead of being worked out per point. */
export const ONLY_TWO = (): string => THREE.ShaderChunk.lights_fragment_begin.replace('for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ )', 'for ( int i = 0; i < 2; i ++ )');

const bakedMaterials = new Map<string, THREE.Material>();

function material(s: Surface): THREE.Material {
  const known = bakedMaterials.get(s);
  if (known) return known;
  let m: THREE.Material;
  if (s === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else if (s === 'sol_glass') m = new THREE.MeshBasicMaterial({ map: painted(s), vertexColors: true, toneMapped: false });
  else if (s === 'shaft') m = new THREE.MeshBasicMaterial({ map: shaftTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  else {
    const banner = s.endsWith('_banner');
    const [, first, second] = s.startsWith('mix:') ? (s.split(':') as [string, PaintName, PaintName]) : [null, s as PaintName, null];
    const std = new THREE.MeshStandardMaterial({
      map: painted(first),
      vertexColors: true,
      roughness: s === 'm_metal' ? 0.42 : first === 'is_floor' || first === 'is_wall' ? 0.38 : first.endsWith('_floor') ? 0.72 : 0.92,
      metalness: s === 'm_metal' ? 0.35 : 0,
      ...(banner ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}),
    });
    const n = paintedNormal(first);
    if (n) {
      std.normalMap = n;
      std.normalScale.set(0.9, 0.9);
    }
    const hot = paintedGlow(first);
    std.onBeforeCompile = (shader) => {
      shader.uniforms.uFlicker = flicker;
      shader.uniforms.uTime = worldTime;
      shader.uniforms.uCaustic = caustics;
      shader.uniforms.uHeroAt = heroAt;
    shader.uniforms.uCut = cutAway;
      if (second) shader.uniforms.map2 = { value: painted(second) };
      if (hot) shader.uniforms.uHot = { value: hot };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec3 baked;\nvarying vec3 vBaked;\nvarying vec3 vAt;${second ? '\nattribute float blend;\nvarying float vBlend;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBaked = baked;\nvAt = position;${second ? '\nvBlend = blend;' : ''}`);
      // The lamps are in `baked`: only the first two moving lights (the hero's and the flash of spells) are worked out here.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vBaked;\nvarying vec3 vAt;\nuniform float uFlicker;${second ? '\nvarying float vBlend;\nuniform sampler2D map2;' : ''}${hot ? '\nuniform sampler2D uHot;' : ''}${RIPPLES}${SEE_THROUGH}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nseeThrough(vAt);')
        .replace('#include <map_fragment>', second ? `
vec4 over = texture2D(map2, vMapUv);
vec4 under = texture2D(map, vMapUv);
// The brighter grains of the drift lie on top: a ragged edge instead of a fade.
float lay = smoothstep(0.42, 0.62, vBlend + (dot(over.rgb, vec3(0.33)) - dot(under.rgb, vec3(0.33))) * 0.35 + (over.g - 0.5) * 0.18);
diffuseColor *= mix(under, over, lay);` : '#include <map_fragment>')
        .replace('#include <normal_fragment_maps>', second && n ? '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vNormal), lay * 0.8));' : '#include <normal_fragment_maps>')
        .replace('#include <lights_fragment_begin>', ONLY_TWO())
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  // Lamps hang above most things: let the relief catch their light from there.
  vec3 above = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 0.7 + normalize(vNormal) * 0.8);
  float relief = clamp(dot(normal, above) / max(0.25, dot(normalize(vNormal), above)), 0.45, 1.55);
  totalEmissiveRadiance += diffuseColor.rgb * vBaked * relief * uFlicker;
  if (uCaustic > 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 1.0, 1.0) * ripple(vAt.xz * 0.8 + vAt.y * 0.4) * uCaustic * 0.9;
  ${hot ? 'float heat = texture2D(uHot, vMapUv).r; totalEmissiveRadiance += vec3(1.0, 0.36, 0.08) * heat * heat * (1.15 + 0.35 * sin(uTime * 1.3 + vAt.x * 0.4 + vAt.z * 0.3));' : ''}
}`,
        );
    };
    std.customProgramCacheKey = () => `world:${banner}:${!!n}:${!!second}:${!!hot}`;
    m = std;
  }
  m.userData.keep = true;
  bakedMaterials.set(s, m);
  return m;
}

function shaftTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const im = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const side = Math.sin((x / 63) * Math.PI) ** 1.6;
    const v = 255 * side * (1 - y / 255) ** 1.4 * (0.75 + 0.25 * Math.sin(x * 0.7) * Math.sin(x * 0.23 + 1));
    const i = (y * 64 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
    im.data[i + 3] = Math.max(0, v);
  }
  g.putImageData(im, 0, 0);
  return new THREE.CanvasTexture(c);
}

export class Kit {
  private lots = new Map<Surface, THREE.BufferGeometry[]>();
  readonly lamps: Lamp[] = [];
  /** Flames to draw: x, y, z, size, colour. */
  readonly flames: { x: number; y: number; z: number; size: number; color: number }[] = [];

  add(surface: Surface, shape: THREE.BufferGeometry, o: AddOptions = {}): void {
    let g = shape.index ? shape.toNonIndexed() : shape.clone();
    if (o.at) g = g.applyMatrix4(o.at);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    if (o.per !== 'keep' || !g.getAttribute('uv')) {
      const per = typeof o.per === 'number' ? o.per : 4;
      const nor = g.getAttribute('normal');
      const uv = new Float32Array(pos.count * 2);
      for (let t = 0; t < pos.count; t += 3) {
        // One direction per triangle, so no triangle is smeared across two.
        const nx = Math.abs(nor.getX(t) + nor.getX(t + 1) + nor.getX(t + 2));
        const ny = Math.abs(nor.getY(t) + nor.getY(t + 1) + nor.getY(t + 2));
        const nz = Math.abs(nor.getZ(t) + nor.getZ(t + 1) + nor.getZ(t + 2));
        for (let i = t; i < t + 3; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          let [a, b] = ny >= nx && ny >= nz ? [x, z] : nx > nz ? [z, y] : [x, y];
          if (o.turn) [a, b] = [b, a];
          uv[i * 2] = a / per;
          uv[i * 2 + 1] = b / per;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const c = new THREE.Color(o.tint ?? 0xffffff);
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (surface.startsWith('mix:')) {
      const b = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) b[i] = o.blend?.(pos.getX(i), pos.getZ(i)) ?? 0;
      g.setAttribute('blend', new THREE.BufferAttribute(b, 1));
    }
    g.userData.clean = !!o.clean;
    g.userData.lift = o.lift ?? 0;
    const lot = this.lots.get(surface) ?? [];
    lot.push(g);
    this.lots.set(surface, lot);
  }

  lamp(x: number, y: number, z: number, color: number, power = 1, range = 15): void {
    this.lamps.push({ x, y, z, color: new THREE.Color(color), power, range });
  }

  flame(x: number, y: number, z: number, size: number, color: number): void {
    this.flames.push({ x, y, z, size, color });
  }

  build(ctx: BakeContext): THREE.Group {
    const group = new THREE.Group();
    // Lamps by 8 m squares.
    const cells = new Map<number, Lamp[]>();
    const key = (cx: number, cz: number) => (cx + 64) * 4096 + cz + 64;
    for (const l of this.lamps) {
      const r = Math.ceil(l.range / 8);
      const cx = Math.floor(l.x / 8), cz = Math.floor(l.z / 8);
      for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
        const k = key(i, j);
        const list = cells.get(k);
        if (list) list.push(l);
        else cells.set(k, [l]);
      }
    }
    for (const [surface, geos] of this.lots) {
      const basic = surface === 'glow' || surface === 'sol_glass' || surface === 'shaft';
      if (!basic) for (const g of geos) bake(g, cells, key, ctx);
      const mesh = new THREE.Mesh(mergeGeometries(geos)!, material(surface));
      mesh.castShadow = !basic && !surface.startsWith('mix:') && !surface.endsWith('_floor') && !surface.endsWith('_vault') && !surface.endsWith('_wall');
      mesh.receiveShadow = !basic;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      for (const g of geos) g.dispose();
    }
    return group;
  }
}

/** Where several lamps meet, light piles up less and less instead of burning out. */
export const soften = (m: number): number => (m <= 0.7 ? 1 : (0.7 + (m - 0.7) / (1 + (m - 0.7) * 1.2)) / m);

function bake(g: THREE.BufferGeometry, cells: Map<number, Lamp[]>, key: (x: number, z: number) => number, ctx: BakeContext): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const out = new Float32Array(pos.count * 3);
  const seen = new Map<string, number>();
  const clean = !!g.userData.clean;
  const lift = g.userData.lift as number;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    // Corners shared by several triangles are lit once.
    const id = `${(x * 50) | 0},${(y * 50) | 0},${(z * 50) | 0},${(nx * 4) | 0},${(ny * 4) | 0},${(nz * 4) | 0}`;
    const same = seen.get(id);
    if (same !== undefined) {
      out.copyWithin(i * 3, same * 3, same * 3 + 3);
      col.setXYZ(i, col.getX(same), col.getY(same), col.getZ(same));
      continue;
    }
    seen.set(id, i);
    const px = x + nx * 0.3, pz = z + nz * 0.3;
    let r = lift, gr = lift * 0.95, b = lift * 0.95;
    for (const l of cells.get(key(Math.floor(x / 8), Math.floor(z / 8))) ?? []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.range * l.range) continue;
      const d = Math.sqrt(d2) || 1;
      const face = (dx * nx + dy * ny + dz * nz) / d;
      const lit = Math.max(0, (face + 0.35) / 1.35);
      if (lit <= 0) continue;
      const fade = 1 - d2 / (l.range * l.range);
      let k = (l.power * lit * fade * fade * 3.9) / (3.6 + d2 * 0.33);
      if (k < 0.004) continue;
      if (!ctx.clear(l.x, l.z, px, pz)) k *= 0.16;
      r += l.color.r * k;
      gr += l.color.g * k;
      b += l.color.b * k;
    }
    const s = soften(Math.max(r, gr, b));
    out[i * 3] = r * s;
    out[i * 3 + 1] = gr * s;
    out[i * 3 + 2] = b * s;
    if (!clean) {
      // Corners collect dust and shadow.
      const h = y - ctx.ground(px, pz);
      let ao = 0.62 + 0.38 * Math.min(1, Math.max(0, h) / 1.4);
      if (ny > 0.7 && h < 0.4) ao = 0.58 + 0.42 * Math.min(1, ctx.toWall(x, z) / 1.8);
      col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao * 0.99, col.getZ(i) * (ao * 0.94 + 0.06));
    }
  }
  g.setAttribute('baked', new THREE.BufferAttribute(out, 3));
}
