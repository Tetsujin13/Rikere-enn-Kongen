// Places nobody built: rock faces, coves of water and lava, the land beyond
// the path, the sky over it and what drifts in the air.

import * as THREE from 'three';
import type { TilesetId } from '../../core/dungeon/tilesets';
import { areaHeight } from '../../core/dungeon/height';
import type { CastleLayout } from '../../core/types';
import { painted } from '../textures';
import { hash, put, wobble, worldTime, type Kit } from './kit';
import type { Look } from './looks';
import type { Scenery } from './scenery';

type Area = CastleLayout['areas'][number];

/** Room for coves: void tiles beside a floor, well clear of every other room. */
export function coves(own: Int16Array, W: number, H: number, areas: Area[], look: Look): Int16Array {
  const out = new Int16Array(W * H).fill(-1);
  if (!look.pool) return out;
  const DEEP = 4, CLEAR = 3;
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= W || z >= H ? -1 : own[z * W + x]!);
  for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) {
    if (at(x, z) >= 0) continue;
    let near = -1, best = 99, clash = false;
    for (let j = -DEEP - CLEAR; j <= DEEP + CLEAR && !clash; j++) for (let i = -DEEP - CLEAR; i <= DEEP + CLEAR; i++) {
      const o = at(x + i, z + j);
      if (o < 0) continue;
      const d = Math.hypot(i, j);
      if (areas[o]!.rise) {
        if (d < 3.5) clash = true;
        continue;
      }
      if (d < best) { best = d; if (near >= 0 && near !== o && d < CLEAR + 1) clash = true; near = o; } else if (o !== near && near >= 0 && d < best + CLEAR) clash = true;
    }
    if (clash || near < 0) continue;
    const n = wobble(x * 0.09 + 3, 5, z * 0.09) + 0.35 * wobble(x * 0.27, 9, z * 0.27);
    if (best <= 1.5 + DEEP * Math.max(0, n - (0.55 - (look.poolMuch ?? 0.4))) * 2.2 && n > 0.55 - (look.poolMuch ?? 0.4)) out[z * W + x] = near;
  }
  return out;
}

/** A pool: lava that creeps, or water that catches the light. */
export function poolSurface(kind: NonNullable<Look['pool']>, tiles: { x: number; z: number; y: number }[]): THREE.Mesh | null {
  if (!tiles.length) return null;
  const pos: number[] = [];
  for (const t of tiles) for (const [dx, dz] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) pos.push(t.x + dx, t.y, t.z + dz);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDeep: { value: new THREE.Color(kind === 'ice' ? 0x1c4a88 : 0x0e3a4c) }, uTop: { value: new THREE.Color(kind === 'ice' ? 0x9ad8ff : 0x4ac0b8) } }]),
    vertexShader: `varying vec3 vP;
#include <fog_pars_vertex>
void main() {
  vP = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `varying vec3 vP;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uTop;
uniform sampler2D map;
#include <common>
#include <fog_pars_fragment>
float w(vec2 p) { return sin(p.x * 1.3 + sin(p.y * 0.9 + uTime * 0.6)) * 0.5 + sin(p.y * 1.7 + sin(p.x * 1.2 - uTime * 0.5)) * 0.5; }
void main() {
  vec3 c;
  ${kind === 'lava'
    ? `vec2 q = vP.xz * 0.11;
  vec2 bend = 0.05 * vec2(sin(vP.z * 0.7 + uTime * 0.25), cos(vP.x * 0.6 - uTime * 0.2));
  vec3 a = texture2D(map, q + bend + vec2(uTime * 0.008, uTime * 0.005)).rgb;
  vec3 b = texture2D(map, q * 0.6 - bend + vec2(-uTime * 0.006, uTime * 0.009)).rgb;
  c = max(a, b * 0.75);
  float glow = smoothstep(0.25, 0.9, c.r);
  c = c * (0.75 + 1.25 * glow) * (1.0 + 0.12 * sin(uTime * 0.9 + vP.x * 0.5));`
    : `vec3 view = normalize(cameraPosition - vP);
  float h = w(vP.xz * 0.8), k = w(vP.xz * 2.3 + 4.0);
  vec3 n = normalize(vec3(h * 0.16 + k * 0.07, 1.0, w(vP.zx * 0.8 + 7.0) * 0.16));
  float edge = pow(1.0 - max(0.0, dot(n, view)), 3.0);
  c = mix(uDeep, uTop, 0.18 + 0.72 * edge + 0.1 * h);
  float net = pow(clamp(1.0 - abs(h + k * 0.7) * 1.6, 0.0, 1.0), 4.0);
  c += uTop * net * 0.35;
  c += vec3(1.0) * pow(max(0.0, dot(reflect(-view, n), normalize(vec3(-0.4, 0.8, 0.3)))), 60.0) * 0.5;`}
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    fog: true,
  });
  m.uniforms.uTime = worldTime;
  m.uniforms.map = { value: painted('lava_flow') };
  const mesh = new THREE.Mesh(g, m);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** The land beyond the path, rising from the edge of every floor. Returns its height, for the trees. */
export function hinterland(k: Kit, look: Look, set: TilesetId, at: (x: number, z: number) => number, W: number, H: number, areas: Area[]): (x: number, z: number) => { y: number; far: number } {
  const M = 30, w = W + M * 2, h = H + M * 2;
  const far = new Float32Array(w * h).fill(1e6), base = new Float32Array(w * h);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = at(x - M, z - M);
    if (i < 0) continue;
    far[z * w + x] = 0;
    base[z * w + x] = areaHeight(areas[i]!, x - M + 0.5, z - M + 0.5);
  }
  // Two sweeps carry the distance outwards, and the height of the nearest floor with it.
  const pull = (x: number, z: number, i: number, j: number, d: number) => {
    const a = x + i, b = z + j;
    if (a < 0 || b < 0 || a >= w || b >= h) return;
    const v = far[b * w + a]! + d;
    if (v < far[z * w + x]!) { far[z * w + x] = v; base[z * w + x] = base[b * w + a]!; }
  };
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { pull(x, z, -1, 0, 1); pull(x, z, 0, -1, 1); pull(x, z, -1, -1, 1.414); pull(x, z, 1, -1, 1.414); }
  for (let z = h - 1; z >= 0; z--) for (let x = w - 1; x >= 0; x--) { pull(x, z, 1, 0, 1); pull(x, z, 0, 1, 1); pull(x, z, 1, 1, 1.414); pull(x, z, -1, 1, 1.414); }
  // Bases blend softly, so terraces meet in slopes.
  for (let r = 0; r < 6; r++) {
    const old = base.slice();
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) if (far[z * w + x]! > 1.2) base[z * w + x] = (old[z * w + x - 1]! + old[z * w + x + 1]! + old[(z - 1) * w + x]! + old[(z + 1) * w + x]!) / 4;
  }
  const corner = (x: number, z: number) => {
    // Corners sit between four tiles.
    let d = 1e6, b = 0, n = 0;
    for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      const a = Math.max(0, Math.min(w - 1, x + M + i)), c = Math.max(0, Math.min(h - 1, z + M + j));
      d = Math.min(d, far[c * w + a]!);
      b += base[c * w + a]!;
      n++;
    }
    return { d, b: b / n };
  };
  const height = (x: number, z: number) => {
    const { d, b } = corner(x, z);
    if (d <= 0) return b;
    const rough = wobble(x * 0.13, 1, z * 0.13), lump = wobble(x * 0.4, 6, z * 0.4);
    const cliff = 3.6 + 1.6 * rough;
    return b + Math.min(1, d / 1.6) * cliff + Math.min(1, Math.max(0, d - 2) / 14) * (3.5 + 3.5 * rough) + lump * 0.6 * Math.min(1, d / 2) - Math.max(0, d - 18) * 0.25;
  };
  const pos: number[] = [], nor: number[] = [];
  const v = new THREE.Vector3();
  for (let z = -M + 1; z < H + M - 1; z++) for (let x = -M + 1; x < W + M - 1; x++) {
    const d = far[(z + M) * w + x + M]!;
    if (d <= 0 || d > 26) continue;
    for (const [dx, dz] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) {
      const X = x + dx, Z = z + dz;
      pos.push(X, height(X, Z), Z);
      v.set(height(X - 1, Z) - height(X + 1, Z), 2, height(X, Z - 1) - height(X, Z + 1)).normalize();
      nor.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  const top = set === 'skog' ? 'skog_grass' : 'is_snow';
  k.add(`mix:${look.wall as 'skog_rock'}:${top}`, g, { per: 6, clean: true, blend: (x, z) => {
    const s = Math.hypot(height(x + 0.7, z) - height(x - 0.7, z), height(x, z + 0.7) - height(x, z - 0.7)) / 1.4;
    return 1.15 - s * 0.55;
  } });
  return (x, z) => {
    const i = Math.max(0, Math.min(w - 1, Math.round(x) + M)), j = Math.max(0, Math.min(h - 1, Math.round(z) + M));
    return { y: height(Math.round(x), Math.round(z)), far: far[j * w + i]! };
  };
}

/** Trees (or snowy firs) on the high ground, thick near the path. */
export function forest(s: Scenery, set: TilesetId, land: (x: number, z: number) => { y: number; far: number }, W: number, H: number): void {
  for (let z = -22; z < H + 22; z += 4.2) for (let x = -22; x < W + 22; x += 4.2) {
    const a = hash(Math.round(x * 7), Math.round(z * 7)), b = hash(Math.round(x * 7), Math.round(z * 7), 3);
    const X = x + a * 3.6, Z = z + b * 3.6;
    const { y, far } = land(X, Z);
    if (far < 2.2 || far > 20 || a > (far < 7 ? 0.62 : 0.8)) continue;
    const size = 0.75 + b * 0.6;
    if (set === 'skog') {
      if (b < 0.16) s.add('skog', a < 0.3 ? 'stein0' : 'stein1', put(X, y - 0.4, Z, a * 9, 1.6 * size));
      else s.add('skog', b < 0.5 ? 'gran' : b < 0.8 ? 'eik' : 'host', put(X, y - 0.3, Z, a * 9, size), [0xffffff, 0xe8f0d8, 0xfff0d0][Math.floor(a * 9) % 3]);
    } else if (b < 0.3) s.add('isen', a < 0.2 ? 'istapp' : 'stein1', put(X, y - 0.4, Z, a * 9, 1.5 * size));
    else s.add('isen', 'snogran', put(X, y - 0.3, Z, a * 9, size * 1.1));
  }
}

/** A row of sculpted cliffs along a stretch of wall. */
export function cliffs(s: Scenery, set: TilesetId, r: { x0: number; z0: number; x1: number; z1: number; nx: number; nz: number }, len: number, foot: (t: number) => number, tall: number, tint = 0xffffff): void {
  const n = Math.max(1, Math.round(len / 4));
  const w = len / n;
  const yaw = Math.atan2(r.nx, r.nz);
  const rows = Math.max(1, Math.round(tall / 6.2));
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, seed = Math.round((r.x0 + r.x1) * 3 + (r.z0 + r.z1) * 7) + i * 13 + j * 31;
    const h = tall / rows;
    // So far back that the foot of the rock ends where you are stopped.
    const kind = Math.floor(hash(seed) * 3), back = (set === 'slagg' && kind !== 1 ? 0.4 : 1.2) + j * 0.25 + hash(seed, 1) * 0.25;
    const x = r.x0 + (r.x1 - r.x0) * t - r.nx * back, z = r.z0 + (r.z1 - r.z0) * t - r.nz * back;
    const y = Math.min(foot(Math.max(0.001, t - 0.4 / n)), foot(Math.min(0.999, t + 0.4 / n))) - 0.35 + j * h;
    s.add(set, `klippe${kind}`, put(x, y, z, yaw + (hash(seed, 2) - 0.5) * 0.12, [Math.max(0.45, (w / 4.3) * (1.02 + hash(seed, 3) * 0.12)), (h + 0.9) / 6.9, 0.85 + hash(seed, 4) * 0.3]), tint);
  }
  // Boulders where two faces meet, so no corner shows its seam.
  if (len > 3) for (const e of [0.02, 0.98]) {
    const a = hash(Math.round(r.x0 + e * 99), Math.round(r.z0));
    s.add(set, a < 0.5 ? 'stein0' : 'stein1', put(r.x0 + (r.x1 - r.x0) * e - r.nx * 0.5, foot(e) - 0.25, r.z0 + (r.z1 - r.z0) * e - r.nz * 0.5, a * 9, 0.9 + a * 0.7), tint);
  }
}

/** Sky, clouds, stars and northern light on the inside of a ball that follows the eye. */
export function skyBall(d: NonNullable<Look['dome']>, fog: number, water: boolean): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uLow: { value: new THREE.Color(d.low) }, uMid: { value: new THREE.Color(d.mid) }, uHigh: { value: new THREE.Color(d.top) }, uFog: { value: new THREE.Color(fog) }, uSun: { value: new THREE.Color(d.sun ?? 0) }, uClouds: { value: d.clouds ?? 0 } },
    vertexShader: 'varying vec3 vD;\nvoid main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD;
uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHigh; uniform vec3 uFog; uniform vec3 uSun; uniform float uClouds; uniform float uTime;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(vec3(i, 0.0)), h(vec3(i + vec2(1, 0), 0.0)), f.x), mix(h(vec3(i + vec2(0, 1), 0.0)), h(vec3(i + vec2(1, 1), 0.0)), f.x), f.y); }
float f4(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.27 + n(p * 4.3) * 0.15 + n(p * 8.7) * 0.08; }
void main() {
  vec3 d = normalize(vD);
  float y = d.y;
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.32, y));
  c = mix(c, uHigh, smoothstep(0.25, 0.9, y));
  ${d.sun ? 'vec3 s = normalize(vec3(-0.45, 0.42, 0.5)); float q = max(0.0, dot(d, s)); c += uSun * (pow(q, 900.0) * 6.0 + pow(q, 24.0) * 0.28 + pow(q, 5.0) * 0.12);' : ''}
  ${d.stars ? 'vec3 g = floor(d * 190.0); float st = step(0.9965, h(g)); c += vec3(0.9, 0.95, 1.0) * st * smoothstep(0.1, 0.4, y) * (0.6 + 0.4 * sin(uTime * 2.0 + h(g + 5.0) * 40.0)); vec3 mo = normalize(vec3(-0.35, 0.55, 0.6)); float mq = dot(d, mo); c += vec3(0.95, 0.97, 1.0) * smoothstep(0.9975, 0.998, mq) * 1.2 + vec3(0.3, 0.42, 0.7) * pow(max(0.0, mq), 40.0) * 0.5;' : ''}
  ${d.aurora ? 'for (int i = 0; i < 3; i++) { float k = float(i); vec2 p = d.xz / max(0.12, y + 0.12); float line = p.y * 0.5 + sin(p.x * 0.9 + k * 2.1 + uTime * 0.09) * 0.7 + sin(p.x * 2.3 - uTime * 0.07 + k) * 0.22 - k * 0.9 + 0.7; float band = exp(-line * line * 9.0) * (0.55 + 0.45 * sin(p.x * 14.0 + uTime * 0.6 + k * 3.0 + n(p * 3.0) * 5.0)); c += mix(vec3(0.15, 1.0, 0.6), vec3(0.55, 0.3, 1.0), clamp(line * 1.6 + 0.35, 0.0, 1.0)) * band * 0.75 * smoothstep(0.03, 0.3, y); }' : ''}
  if (uClouds > 0.0) { vec2 p = d.xz / (y + 0.18) * 1.1 + uTime * 0.006; float k = smoothstep(0.42, 0.78, f4(p)); float lit = smoothstep(0.3, 0.8, f4(p + vec2(0.12, -0.1))); c = mix(c, mix(vec3(1.0, 0.95, 0.86), vec3(0.62, 0.68, 0.8), lit), k * uClouds * smoothstep(0.02, 0.2, y)); }
  ${water ? 'vec2 p = d.xz / max(0.2, y); float a = abs(sin(p.x * 5.0 + sin(p.y * 4.0 + uTime * 0.7)) + sin(p.y * 6.0 - uTime * 0.6 + sin(p.x * 3.0))); c += vec3(0.6, 1.0, 1.0) * pow(clamp(1.0 - a * 0.6, 0.0, 1.0), 3.0) * smoothstep(0.35, 0.95, y) * 0.7; c = mix(uFog, c, smoothstep(0.05, 0.75, y));' : 'c = mix(uFog, c, smoothstep(-0.02, 0.16, y));'}
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  m.uniforms.uTime = worldTime;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** What drifts about: a box of specks that is always around the eye. */
export function airOf(a: Look['air']): THREE.Points {
  const BOX = 34;
  const n = a.many;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([hash(i, 1) * BOX, hash(i, 2) * BOX * 0.6, hash(i, 3) * BOX], i * 3);
    seed[i] = hash(i, 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const [vel, sway, size, round] = ({
    dust: [[0.1, 0.05, 0.06], 0.5, 0.035, 1], spores: [[0.06, 0.12, 0.05], 0.9, 0.055, 1], leaves: [[0.7, -0.75, 0.35], 1.3, 0.11, 0],
    bubbles: [[0.05, 0.75, 0.04], 0.35, 0.075, 2], snow: [[0.45, -0.95, 0.25], 0.7, 0.05, 1], embers: [[0.18, 0.7, 0.1], 0.9, 0.05, 1], sand: [[1.5, -0.12, 0.5], 0.5, 0.03, 1],
  } as Record<Look['air']['kind'], [number[], number, number, number]>)[a.kind];
  const glow = a.kind === 'embers' || a.kind === 'spores';
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: glow || a.kind === 'dust' ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(a.color) }, uEye: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(...(vel as [number, number, number])) } },
    vertexShader: `attribute float seed; varying float vA; varying float vS; uniform float uTime; uniform vec3 uEye; uniform vec3 uVel;
void main() {
  vec3 box = vec3(${BOX.toFixed(1)}, ${(BOX * 0.6).toFixed(1)}, ${BOX.toFixed(1)});
  vec3 p = position + uVel * uTime * (0.6 + seed * 0.8);
  p += vec3(sin(uTime * 0.9 + seed * 40.0), 0.0, cos(uTime * 0.7 + seed * 60.0)) * ${sway.toFixed(2)};
  p = mod(p - uEye, box) - box * 0.5 + uEye;
  vec4 v = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * v;
  gl_PointSize = ${size.toFixed(3)} * (0.6 + seed) * projectionMatrix[1][1] * 540.0 / max(0.5, -v.z);
  vA = smoothstep(0.6, 2.5, -v.z) * (1.0 - smoothstep(10.0, 17.0, length(p - uEye)));
  vS = seed;
}`,
    fragmentShader: `varying float vA; varying float vS; uniform vec3 uColor; uniform float uTime;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  ${round === 0
    ? 'float a = uTime * (1.5 + vS * 2.0) + vS * 30.0; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q.x /= 0.35 + 0.65 * abs(sin(a * 0.7)); float d = max(abs(q.y) * 0.8 + abs(q.x) * 1.7, 0.0); float k = smoothstep(1.0, 0.85, d); vec3 c = mix(uColor, vec3(0.8, 0.3, 0.12), step(0.5, vS)) * (0.6 + 0.4 * abs(sin(a)));'
    : round === 2
      ? 'float d = length(q); float k = smoothstep(1.0, 0.92, d) * (0.12 + 0.75 * smoothstep(0.62, 0.95, d) + step(length(q - vec2(-0.35, -0.35)), 0.2)); vec3 c = uColor;'
      : `float d = length(q); float k = smoothstep(1.0, 0.0, d) ${glow ? '* (0.6 + 0.4 * sin(uTime * 3.0 + vS * 50.0)) * 1.5' : '* 0.8'}; vec3 c = uColor;`}
  gl_FragColor = vec4(c, k * vA * ${a.kind === 'dust' ? '0.35' : '0.85'});
  #include <colorspace_fragment>
}`,
  });
  m.uniforms.uTime = worldTime;
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 5;
  p.onBeforeRender = (_r, _s, camera) => {
    (m.uniforms.uEye!.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld);
    m.uniformsNeedUpdate = true;
  };
  return p;
}
