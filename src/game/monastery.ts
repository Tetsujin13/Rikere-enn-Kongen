// The monastery look: a vaulted nave with arcades, side aisles, stained glass,
// candles and banners, built in metres from a hand-drawn floor plan. All of it
// is made here (geometry and painted textures); nothing is copied from a game.
//
//   nave 24 m between the arcades, barrel vault from 11 m up to 16 m
//   aisles with a beamed ceiling at 10.4 m
//   arches 9 m wide between 3 m piers, springing at 5.5 m, crown at 10 m

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALL, PIERS } from '../core/castles/monasteryHall';
import { Tile, type CastleMap } from '../core/castleMap';
import type { CastleLayout } from '../core/types';
import { pieceParts } from './assets';
import type { Torch } from './level';

const WEST = 65.5;
const EAST = 89.5;
const CX = HALL.cx;
const Z0 = HALL.y;
const Z1 = HALL.y + HALL.h;
const AISLE = 10.4;
const SPRING = 11;
const RISE = 5;
const ARCH_SPRING = 5.5;
const ARCH_R = 4.5;
const BAY = 12;
/** Middles of the arches between the piers (and the half bays at the ends). */
const PIER_Z = [...new Set(PIERS.map((p) => p.y + 0.5))].sort((a, b) => a - b);
const BAYS = PIER_Z.slice(0, -1).map((z) => z + BAY / 2);

/** How high it is above a spot on the floor (for the camera). */
export function monasteryCeiling(layout: CastleLayout, x: number, z: number): number {
  if (z >= Z0 && z <= Z1 && x >= HALL.x && x <= HALL.x + HALL.w) {
    for (const line of [WEST, EAST]) {
      if (Math.abs(x - line) > 0.9) continue;
      const mid = BAYS.find((b) => Math.abs(z - b) < ARCH_R);
      if (mid !== undefined) return ARCH_SPRING + Math.sqrt(ARCH_R ** 2 - (z - mid) ** 2);
      return z < PIER_Z[0]! || z > PIER_Z[PIER_Z.length - 1]! ? ARCH_SPRING + 2 : 0;
    }
    if (x < WEST || x > EAST) return AISLE;
    return vaultHeight(x);
  }
  const a = layout.areas.find((r) => x >= r.x && x < r.x + r.w && z >= r.y && z < r.y + r.h);
  return a?.ceiling ?? 5;
}

/** The vault: a flattened barrel over the nave. */
function vaultHeight(x: number): number {
  const half = (EAST - WEST) / 2;
  const k = Math.min(1, Math.abs(x - CX) / half);
  return SPRING + RISE * Math.sqrt(Math.max(0, 1 - k * k));
}

// ------------------------------------------------------------------ painted textures

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement, color: boolean, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Speckles and soft stains over everything, so no surface is flat. */
function weather(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, dark: number): void {
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 20 + r() * 90;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]] as const) {
      const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      const a = dark * (0.4 + r() * 0.6);
      grad.addColorStop(0, r() < 0.7 ? `rgba(20,12,8,${a})` : `rgba(255,226,180,${a * 0.5})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.05 + r() * 0.1})` : `rgba(255,240,215,${0.04 + r() * 0.07})`;
    const s = 1 + r() * 2;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

interface Painted {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

/** Cut stone in courses. One repeat = 4 × 4 m. */
function ashlar(seed: number, base: [number, number, number], courses = 5): Painted {
  const S = 512;
  const [c, g] = canvas(S);
  const [b, bg] = canvas(S);
  const r = rand(seed);
  g.fillStyle = `rgb(${base.map((v) => v * 0.42).join(',')})`;
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#000';
  bg.fillRect(0, 0, S, S);
  const ch = S / courses;
  for (let row = 0; row < courses; row++) {
    const n = 3 + (row % 2);
    const off = row % 2 ? -S / n / 2 : -S / n / 5;
    for (let k = 0; k <= n; k++) {
      const x = off + (k * S) / n;
      const w = S / n;
      const pr = rand(seed * 31 + row * 7 + (k % n));
      const tone = 0.82 + pr() * 0.3;
      const warm = (pr() - 0.5) * 16;
      const m = 3;
      g.fillStyle = `rgb(${base[0] * tone + warm},${base[1] * tone},${base[2] * tone - warm})`;
      g.fillRect(x + m, row * ch + m, w - m * 2, ch - m * 2);
      // Light on the upper edge, shade on the lower.
      g.fillStyle = 'rgba(255,240,214,0.16)';
      g.fillRect(x + m, row * ch + m, w - m * 2, 4);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x + m, (row + 1) * ch - m - 5, w - m * 2, 5);
      const v = 150 + pr() * 70;
      bg.fillStyle = `rgb(${v},${v},${v})`;
      bg.fillRect(x + m + 2, row * ch + m + 2, w - m * 2 - 4, ch - m * 2 - 4);
    }
  }
  weather(g, S, S, r, 0.16);
  return { map: texture(c, true), bump: texture(b, false) };
}

/** Floor slabs. `pattern`: big flags for the aisles, set diamonds for the nave. */
function flags(seed: number, pattern: 'flags' | 'diamonds'): Painted {
  const S = 1024;
  const [c, g] = canvas(S);
  const [b, bg] = canvas(S);
  const r = rand(seed);
  g.fillStyle = '#2a1f18';
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#000';
  bg.fillRect(0, 0, S, S);
  const slab = (pts: [number, number][], fill: string, h: number) => {
    for (const [ctx, style] of [[g, fill], [bg, `rgb(${h},${h},${h})`]] as const) {
      ctx.fillStyle = style;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    }
  };
  if (pattern === 'flags') {
    // Irregular rows of worn slabs.
    const rows = [0, 190, 420, 610, 830, 1024];
    for (let i = 0; i < rows.length - 1; i++) {
      const y0 = rows[i]!;
      const y1 = rows[i + 1]!;
      const pr = rand(seed + i * 97);
      const cuts = [0, 210 + pr() * 90, 480 + pr() * 90, 740 + pr() * 90, 1024];
      for (let k = 0; k < cuts.length - 1; k++) {
        const t = 0.78 + pr() * 0.34;
        slab([[cuts[k]! + 4, y0 + 4], [cuts[k + 1]! - 4, y0 + 4], [cuts[k + 1]! - 4, y1 - 4], [cuts[k]! + 4, y1 - 4]], `rgb(${134 * t},${112 * t},${88 * t})`, 150 + pr() * 60);
      }
    }
  } else {
    // Diamonds of pale and oxblood stone, 2 m across.
    const n = 4;
    const d = S / n;
    for (let y = -1; y <= n; y++) {
      for (let x = -1; x <= n; x++) {
        for (const half of [0, 1]) {
          const cx = (x + half * 0.5 + 0.5) * d;
          const cy = (y + half * 0.5 + 0.5) * d;
          const pr = rand(seed + ((x + n) % n) * 13 + ((y + n) % n) * 57 + half * 991);
          const t = 0.8 + pr() * 0.32;
          const m = d / 2 - 5;
          slab([[cx, cy - m], [cx + m, cy], [cx, cy + m], [cx - m, cy]], half ? `rgb(${120 * t},${54 * t},${44 * t})` : `rgb(${158 * t},${136 * t},${108 * t})`, 150 + pr() * 60);
        }
      }
    }
  }
  // Cracks.
  for (let i = 0; i < 12; i++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * 6.28;
    g.strokeStyle = 'rgba(15,9,6,0.55)';
    g.lineWidth = 1.5 + r() * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      a += (r() - 0.5) * 1.1;
      x += Math.cos(a) * 22;
      y += Math.sin(a) * 22;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  weather(g, S, S, r, 0.2);
  return { map: texture(c, true), bump: texture(b, false) };
}

function woodTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  const r = rand(77);
  g.fillStyle = '#5a3a20';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    g.strokeStyle = r() < 0.6 ? `rgba(28,15,6,${0.12 + r() * 0.25})` : `rgba(190,130,70,${0.06 + r() * 0.12})`;
    g.lineWidth = 0.6 + r() * 2;
    const y = r() * 256;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + (r() - 0.5) * 12, 170, y + (r() - 0.5) * 12, 256, y);
    g.stroke();
  }
  return texture(c, true);
}

/** The house's own badge: a crown over a key. */
function badge(g: CanvasRenderingContext2D, x: number, y: number, s: number, gold: string): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = gold;
  g.beginPath();
  g.moveTo(-40, 8);
  g.lineTo(-48, -36);
  g.lineTo(-22, -14);
  g.lineTo(0, -46);
  g.lineTo(22, -14);
  g.lineTo(48, -36);
  g.lineTo(40, 8);
  g.closePath();
  g.fill();
  g.fillRect(-40, 13, 80, 9);
  for (const px of [-48, 0, 48]) {
    g.beginPath();
    g.arc(px, px ? -40 : -51, 6, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.arc(0, 48, 17, 0, 7);
  g.arc(0, 48, 8, 0, 7, true);
  g.fill('evenodd');
  g.fillRect(-4.5, 62, 9, 52);
  g.fillRect(4, 88, 17, 7);
  g.fillRect(4, 102, 12, 7);
  g.restore();
}

function carpetTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 512);
  const r = rand(5);
  g.fillStyle = '#6d1512';
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#3c0a0a';
  g.fillRect(0, 0, 18, 512);
  g.fillRect(238, 0, 18, 512);
  g.fillStyle = '#c08a35';
  for (const x of [18, 34, 218, 234]) g.fillRect(x, 0, 4, 512);
  for (let y = 0; y < 512; y += 32) {
    for (const x of [28, 228]) {
      g.beginPath();
      g.moveTo(x, y + 4);
      g.lineTo(x + 5, y + 16);
      g.lineTo(x, y + 28);
      g.lineTo(x - 5, y + 16);
      g.fill();
    }
  }
  g.globalAlpha = 0.5;
  badge(g, 128, 236, 0.62, '#b98232');
  g.globalAlpha = 1;
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,170,130,0.06)';
    g.fillRect(r() * 256, r() * 512, 2, 1);
  }
  return texture(c, true);
}

function bannerTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 640);
  const grad = g.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 8; i++) grad.addColorStop(i / 8, i % 2 ? '#8e1d18' : '#66100f');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(256, 0);
  g.lineTo(256, 560);
  g.lineTo(128, 640);
  g.lineTo(0, 560);
  g.fill();
  g.strokeStyle = '#c8953c';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(14, 551);
  g.lineTo(128, 622);
  g.lineTo(242, 551);
  g.lineTo(242, 0);
  g.stroke();
  badge(g, 128, 236, 1.25, '#d8a84a');
  return texture(c, true, false);
}

/** Stained glass: leaded panes in warm or cool light, inside a pointed window. */
function glassTexture(seed: number, hues: number[], round = false): THREE.CanvasTexture {
  const W = 256;
  const H = round ? 256 : 640;
  const [c, g] = canvas(W, H);
  const r = rand(seed);
  g.fillStyle = '#0b0705';
  g.fillRect(0, 0, W, H);
  const pane = (pts: [number, number][], h: number, l: number) => {
    g.fillStyle = `hsl(${h},${58 + r() * 26}%,${l}%)`;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.strokeStyle = '#0b0705';
    g.lineWidth = 5;
    g.stroke();
  };
  if (round) {
    for (let ring = 0; ring < 4; ring++) {
      const n = 6 * (ring + 1);
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2;
        const a1 = ((k + 1) / n) * Math.PI * 2;
        const r0 = ring * 30;
        const r1 = (ring + 1) * 30;
        const p = (a: number, d: number): [number, number] => [128 + Math.cos(a) * d, 128 + Math.sin(a) * d];
        pane([p(a0, r0), p(a0, r1), p((a0 + a1) / 2, r1 + 4), p(a1, r1), p(a1, r0)], hues[(ring + k) % hues.length]!, 46 + r() * 22);
      }
    }
    return texture(c, true, false);
  }
  const cols = 4;
  const rows = 11;
  const jit = Array.from({ length: (rows + 1) * (cols + 1) }, () => [(r() - 0.5) * 16, (r() - 0.5) * 16] as const);
  const p = (x: number, y: number): [number, number] => {
    const j = jit[y * (cols + 1) + x]!;
    return [(x / cols) * W + (x % cols ? j[0] : 0), (y / rows) * H + (y % rows ? j[1] : 0)];
  };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) pane([p(x, y), p(x + 1, y), p(x + 1, y + 1), p(x, y + 1)], hues[Math.floor(r() * hues.length)]!, 42 + r() * 30);
  g.globalAlpha = 0.95;
  g.fillStyle = 'rgba(12,7,5,0.75)';
  g.beginPath();
  g.arc(128, 300, 84, 0, 7);
  g.fill();
  badge(g, 128, 280, 0.98, '#ffd98a');
  return texture(c, true, false);
}

let softGlow: THREE.CanvasTexture | null = null;
function glow(): THREE.CanvasTexture {
  if (softGlow) return softGlow;
  const [c, g] = canvas(64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,244,214,1)');
  grad.addColorStop(0.22, 'rgba(255,186,84,0.85)');
  grad.addColorStop(1, 'rgba(255,110,10,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  softGlow = texture(c, true, false);
  return softGlow;
}

// ------------------------------------------------------------------ geometry helpers

/** Gives a box texture coordinates in metres, so stone keeps its size on every piece. */
function metric(geo: THREE.BufferGeometry, per = 4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  g.computeVertexNormals();
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const [u, v] = ny > nx && ny > nz ? [x, z] : nx > nz ? [z, y] : [x, y];
    uv[i * 2] = u / per;
    uv[i * 2 + 1] = v / per;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** A pointed window or doorway outline, standing on y = 0, centred on x = 0. */
function lancet(width: number, height: number): THREE.Shape {
  const w = width / 2;
  const s = new THREE.Shape();
  const spring = height - width * 0.95;
  s.moveTo(-w, 0);
  s.lineTo(w, 0);
  s.lineTo(w, spring);
  s.quadraticCurveTo(w, height - width * 0.3, 0, height);
  s.quadraticCurveTo(-w, height - width * 0.3, -w, spring);
  s.lineTo(-w, 0);
  return s;
}

export function buildMonastery(map: CastleMap, layout: CastleLayout): THREE.Group {
  const group = new THREE.Group();
  const torches: Torch[] = [];
  group.userData.torches = torches;
  group.userData.lights = { count: 12, intensity: 26, range: 26 };
  group.userData.ceiling = (x: number, z: number) => monasteryCeiling(layout, x, z);

  const wallTex = ashlar(11, [156, 130, 100]);
  const trimTex = ashlar(23, [178, 152, 118], 4);
  const stone = new THREE.MeshStandardMaterial({ map: wallTex.map, bumpMap: wallTex.bump, bumpScale: 1.6, roughness: 0.92 });
  const trim = new THREE.MeshStandardMaterial({ map: trimTex.map, bumpMap: trimTex.bump, bumpScale: 1.1, roughness: 0.85 });
  const vault = new THREE.MeshStandardMaterial({ map: wallTex.map, color: 0xb9a68c, bumpMap: wallTex.bump, bumpScale: 1.2, roughness: 0.96, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2624, metalness: 0.75, roughness: 0.45 });
  const wax = new THREE.MeshStandardMaterial({ color: 0xf0e2c0, emissive: 0xffb060, emissiveIntensity: 0.55, roughness: 0.6 });

  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.tiles[y * map.width + x] !== Tile.Wall;
  const add = (geos: THREE.BufferGeometry[], material: THREE.Material, cast = true, receive = true) => {
    if (geos.length === 0) return;
    const m = new THREE.Mesh(mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q)))!, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    group.add(m);
  };

  // ---------------------------------------------------------------- floors
  const aisleTex = flags(3, 'flags');
  const naveTex = flags(9, 'diamonds');
  const floorPlane = (x: number, z: number, w: number, d: number, per: number, y = 0) => {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x + w / 2, y, z + d / 2);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - CX) / per, pos.getZ(i) / per);
    return g;
  };
  const flagMat = new THREE.MeshStandardMaterial({ map: aisleTex.map, bumpMap: aisleTex.bump, bumpScale: 1.4, roughness: 0.82 });
  const naveMat = new THREE.MeshStandardMaterial({ map: naveTex.map, bumpMap: naveTex.bump, bumpScale: 1.1, roughness: 0.66 });
  add(layout.areas.map((a) => floorPlane(a.x, a.y, a.w, a.h, 6)), flagMat, false);
  add([floorPlane(WEST + 1.5, Z0, EAST - WEST - 3, HALL.h, 8, 0.008), floorPlane(68, 15, 19, 11, 8, 0.008)], naveMat, false);
  // A border of trim stone along the arcades, and the red carpet from the porch to the vault.
  add([WEST + 1.75, EAST - 1.75].map((x) => metric(box(0.5, 0.03, HALL.h, x, 0.012, (Z0 + Z1) / 2))), trim, false);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 108).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 1 }));
  (carpet.geometry.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, i, arr) => {
    if (i % 2 === 1) (arr as Float32Array)[i] = v * (108 / 8.4);
  });
  carpet.position.set(CX, 0.018, 74);
  carpet.receiveShadow = true;
  group.add(carpet);

  // ---------------------------------------------------------------- walls
  // Every edge between floor and rock, in straight runs; and the wall above lower openings.
  const height = (x: number, y: number): number => {
    const a = layout.areas.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    if (!a) return 0;
    if (a.room === 2 && a.y === HALL.y) return x + 0.5 > WEST && x + 0.5 < EAST ? SPRING + RISE + 0.4 : AISLE;
    return a.ceiling ?? 5;
  };
  const wallGeos: THREE.BufferGeometry[] = [];
  const plinths: THREE.BufferGeometry[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, nx: number, nz: number) => {
    const g = new THREE.BufferGeometry();
    const p = [x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0];
    const along = (x: number, z: number) => (nx !== 0 ? z : x) / 4;
    const uv = [along(x0, z0), y0 / 4, along(x1, z1), y0 / 4, along(x1, z1), y1 / 4, along(x0, z0), y0 / 4, along(x1, z1), y1 / 4, along(x0, z0), y1 / 4];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [nx, 0, nz]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    wallGeos.push(g);
  };
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const horizontal = dx === 0;
    for (let line = 0; line < (horizontal ? map.height : map.width); line++) {
      let from = -1;
      let key = '';
      for (let i = 0; i <= (horizontal ? map.width : map.height); i++) {
        const x = horizontal ? i : line;
        const y = horizontal ? line : i;
        let k = '';
        if (open(x, y)) {
          const top = height(x, y);
          const other = open(x + dx, y + dy) ? height(x + dx, y + dy) : 0;
          // (The step between nave and aisle is the arcade's business.)
          const inHall = y >= Z0 && y < Z1 && y + dy >= Z0 && y + dy < Z1 && other > 0;
          if (top > other && !inHall) k = `${other}:${top}`;
        }
        if (k === key) continue;
        if (key) {
          const [b, t] = key.split(':').map(Number) as [number, number];
          const edge = line + (dx + dy > 0 ? 1 : 0);
          // Wind each quad so its front faces the room.
          const flip = horizontal ? dy > 0 : dx < 0;
          const [p, q] = flip ? [i, from] : [from, i];
          if (horizontal) quad(p, edge, q, edge, b, t, 0, -dy);
          else quad(edge, p, edge, q, b, t, -dx, 0);
          if (b === 0) {
            const len = i - from;
            const mid = (i + from) / 2;
            for (const [h, d, yy] of [[0.7, 0.36, 0.35], [0.2, 0.46, 0.78], [0.24, 0.3, 4.6]] as const) {
              plinths.push(metric(horizontal ? box(len, h, d, mid, yy, edge) : box(d, h, len, edge, yy, mid)));
            }
          }
        }
        key = k;
        from = i;
      }
    }
  }
  add(wallGeos, stone, false);
  add(plinths, trim);

  // ---------------------------------------------------------------- arcades
  const arcade = new THREE.Shape();
  arcade.moveTo(Z0, 0);
  arcade.lineTo(Z1, 0);
  arcade.lineTo(Z1, SPRING + 0.2);
  arcade.lineTo(Z0, SPRING + 0.2);
  for (const mid of BAYS) {
    const hole = new THREE.Path();
    hole.moveTo(mid - ARCH_R, 0.001);
    hole.lineTo(mid + ARCH_R, 0.001);
    hole.lineTo(mid + ARCH_R, ARCH_SPRING);
    hole.absarc(mid, ARCH_SPRING, ARCH_R, 0, Math.PI, false);
    hole.lineTo(mid - ARCH_R, 0.001);
    arcade.holes.push(hole);
  }
  // Half arches at both ends.
  for (const [a, b] of [[Z0 + 0.4, PIER_Z[0]! - 1.5], [PIER_Z[PIER_Z.length - 1]! + 1.5, Z1 - 0.4]] as const) {
    const hole = new THREE.Path();
    const r = (b - a) / 2;
    hole.moveTo(a, 0.001);
    hole.lineTo(b, 0.001);
    hole.lineTo(b, ARCH_SPRING);
    hole.absarc((a + b) / 2, ARCH_SPRING, r, 0, Math.PI, false);
    hole.lineTo(a, 0.001);
    arcade.holes.push(hole);
  }
  const DEPTH = 1.5;
  const arcadeGeo = new THREE.ExtrudeGeometry(arcade, { depth: DEPTH, bevelEnabled: false, curveSegments: 18 });
  // Shape x → world z, extrusion → world −x.
  arcadeGeo.rotateY(-Math.PI / 2);
  add([WEST, EAST].map((x) => metric(arcadeGeo.clone().translate(x + DEPTH / 2, 0, 0))), stone);
  // Mouldings round the arches, on both sides of both arcades.
  const rings: THREE.BufferGeometry[] = [];
  for (const mid of BAYS) {
    const ring = new THREE.Shape();
    ring.absarc(0, 0, ARCH_R + 0.42, 0, Math.PI, false);
    ring.absarc(0, 0, ARCH_R - 0.02, Math.PI, 0, true);
    const rg = new THREE.ExtrudeGeometry(ring, { depth: DEPTH + 0.5, bevelEnabled: false, curveSegments: 18 }).rotateY(-Math.PI / 2);
    for (const x of [WEST, EAST]) rings.push(metric(rg.clone().translate(x + (DEPTH + 0.5) / 2, ARCH_SPRING, mid)));
  }
  add(rings, trim);

  // Piers: a plinth, a square core, a half column on each side, and a capital.
  const pierGeos: THREE.BufferGeometry[] = [];
  const colGeos: THREE.BufferGeometry[] = [];
  for (const p of PIERS) {
    const x = p.x + 0.5;
    const z = p.y + 0.5;
    pierGeos.push(metric(box(3, 0.55, 3, x, 0.275, z)), metric(box(2.75, 0.3, 2.75, x, 0.7, z)));
    pierGeos.push(metric(box(3, 0.32, 3, x, ARCH_SPRING, z)), metric(box(2.7, 0.26, 2.7, x, ARCH_SPRING - 0.3, z)));
    colGeos.push(metric(box(2, ARCH_SPRING - 0.6, 2, x, ARCH_SPRING / 2 + 0.2, z)));
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) colGeos.push(metric(new THREE.CylinderGeometry(0.42, 0.42, ARCH_SPRING - 0.6, 12).translate(x + ox, ARCH_SPRING / 2 + 0.2, z + oz)));
    // A slim shaft climbs on to carry the vault's rib.
    const nave = x < CX ? 1 : -1;
    colGeos.push(metric(new THREE.CylinderGeometry(0.34, 0.34, SPRING - ARCH_SPRING, 10).translate(x + nave * 0.95, (SPRING + ARCH_SPRING) / 2, z)));
    pierGeos.push(metric(box(1.1, 0.3, 1.1, x + nave * 0.95, SPRING, z)));
  }
  add(pierGeos, trim);
  add(colGeos, stone);

  // ---------------------------------------------------------------- vault and ceilings
  const half = (EAST - WEST) / 2;
  const SEG = 26;
  const vaultGeo = new THREE.PlaneGeometry(1, 1, SEG, 1);
  {
    const pos = vaultGeo.getAttribute('position') as THREE.BufferAttribute;
    const uv = vaultGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.PI * (pos.getX(i) + 0.5);
      const z = pos.getY(i) > 0 ? Z0 : Z1;
      pos.setXYZ(i, CX - Math.cos(a) * half, SPRING + Math.sin(a) * RISE, z);
      uv.setXY(i, z / 4, (a * (half + RISE)) / 2 / 4);
    }
    vaultGeo.computeVertexNormals();
  }
  add([vaultGeo], vault, false);
  const rib = (hx: number, ry: number, y: number, z: number, wide: number, deep: number) => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, hx + 0.05, ry + 0.05, 0, Math.PI, false, 0);
    s.absellipse(0, 0, hx - deep, ry - deep, Math.PI, 0, true, 0);
    return metric(new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: false, curveSegments: 22 }).translate(CX, y, z - wide / 2));
  };
  add(PIER_Z.map((z) => rib(half, RISE, SPRING, z, 0.8, 0.55)), trim, false);
  add([metric(box(0.7, 0.5, HALL.h, CX, SPRING + RISE - 0.15, (Z0 + Z1) / 2))], trim, false);

  // Aisles: planks on heavy beams, one for each bay and two between.
  const planks: THREE.BufferGeometry[] = [];
  const beams: THREE.BufferGeometry[] = [];
  for (const [x0, x1] of [[HALL.x, WEST], [EAST, HALL.x + HALL.w]] as const) {
    planks.push(metric(new THREE.PlaneGeometry(x1 - x0, HALL.h).rotateX(Math.PI / 2).translate((x0 + x1) / 2, AISLE, (Z0 + Z1) / 2), 2));
    for (let z = Z0 + 3; z < Z1; z += 4) beams.push(metric(box(x1 - x0, 0.5, 0.45, (x0 + x1) / 2, AISLE - 0.25, z), 2));
    beams.push(metric(box(0.5, 0.5, HALL.h, (x0 + x1) / 2, AISLE - 0.6, (Z0 + Z1) / 2), 2));
  }
  add(planks, wood, false);
  add(beams, wood, false);

  // Porch, passage and apse: flat stone ceilings on ribs.
  const lids: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  for (const a of layout.areas) {
    if (a.room === 2 && a.y === HALL.y) continue;
    const h = a.ceiling ?? 5;
    lids.push(metric(new THREE.PlaneGeometry(a.w, a.h).rotateX(Math.PI / 2).translate(a.x + a.w / 2, h, a.y + a.h / 2)));
    for (let z = a.y + 1; z <= a.y + a.h; z += 5) {
      // A pointed frame across the room.
      const s = new THREE.Shape();
      const w = a.w / 2;
      s.moveTo(-w, 0);
      s.lineTo(-w, h);
      s.lineTo(w, h);
      s.lineTo(w, 0);
      s.lineTo(w - 0.55, 0);
      s.lineTo(w - 0.55, h * 0.52);
      s.quadraticCurveTo(w - 0.7, h * 0.86, 0, h - 0.5);
      s.quadraticCurveTo(-w + 0.7, h * 0.86, -w + 0.55, h * 0.52);
      s.lineTo(-w + 0.55, 0);
      frames.push(metric(new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 14 }).translate(a.x + w, 0, z - 0.4)));
    }
  }
  add(lids, vault, false);
  add(frames, trim);

  // ---------------------------------------------------------------- windows and their light
  const warm = new THREE.MeshBasicMaterial({ map: glassTexture(41, [34, 42, 18, 8, 52]), toneMapped: false, color: 0xd8c8b0 });
  const cool = new THREE.MeshBasicMaterial({ map: glassTexture(63, [212, 226, 190, 44, 262]), toneMapped: false, color: 0xa8b4c8 });
  const paneShape = lancet(3.2, 6.4);
  const paneGeo = new THREE.ShapeGeometry(paneShape, 12);
  {
    const uv = paneGeo.getAttribute('uv') as THREE.BufferAttribute;
    const pos = paneGeo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 3.2 + 0.5, pos.getY(i) / 6.4);
  }
  const frameShape = lancet(4, 7.1);
  const inner = lancet(3.2, 6.4).getPoints(12).map((q) => new THREE.Vector2(q.x, q.y + 0.35));
  frameShape.holes.push(new THREE.Path(inner));
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.4, bevelEnabled: false, curveSegments: 12 });
  const winFrames: THREE.BufferGeometry[] = [];
  const shaftTex = (() => {
    const [c, g] = canvas(64, 256);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    const side = g.createLinearGradient(0, 0, 64, 0);
    side.addColorStop(0, 'rgba(0,0,0,1)');
    side.addColorStop(0.35, 'rgba(0,0,0,0)');
    side.addColorStop(0.65, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = side;
    g.fillRect(0, 0, 64, 256);
    return texture(c, true, false);
  })();
  /** Same material, many places: gathered here and drawn in one go. */
  const lots = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; shade: boolean }>();
  const gather = (m: THREE.Mesh, shade = false) => {
    m.updateMatrix();
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    const lot = lots.get(m.material as THREE.Material) ?? { geos: [], shade };
    lot.geos.push(g);
    lots.set(m.material as THREE.Material, lot);
  };
  for (const west of [true, false]) {
    const x = west ? HALL.x : HALL.x + HALL.w;
    const yaw = west ? Math.PI / 2 : -Math.PI / 2;
    const beamMat = new THREE.MeshBasicMaterial({ map: shaftTex, color: west ? 0xffb765 : 0x7f9ed8, transparent: true, opacity: west ? 0.16 : 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const poolMat = new THREE.MeshBasicMaterial({ map: (west ? warm : cool).map, color: west ? 0x6a4a28 : 0x2c3c60, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const z of BAYS) {
      const pane = new THREE.Mesh(paneGeo, west ? warm : cool);
      pane.rotation.y = yaw;
      pane.position.set(x + (west ? 0.06 : -0.06), 2.6 + 0.35, z);
      gather(pane);
      winFrames.push(metric(frameGeo.clone().rotateY(yaw).translate(x + (west ? 0.02 : -0.02), 2.6, z)));
      // Light slanting down across the aisle, and the colours it paints on the floor.
      for (const o of [-0.7, 0, 0.7]) {
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(2, 11), beamMat);
        const dir = west ? 1 : -1;
        beam.position.set(x + dir * 3.4, 3.4, z + o * 1.1);
        beam.rotation.set(0, 0, dir * 0.86);
        beam.rotation.order = 'YXZ';
        beam.rotation.y = 0.35 * (o + 0.1);
        gather(beam);
      }
      const pool = new THREE.Mesh(paneGeo, poolMat);
      pool.rotation.set(-Math.PI / 2, 0, west ? -Math.PI / 2 : Math.PI / 2);
      pool.scale.set(1.05, 0.8, 1);
      pool.position.set(x + (west ? 3.2 : -3.2), 0.05, z);
      gather(pool);
    }
  }
  // Rose windows: over the way in, and over the treasure.
  for (const [z, y, r, dir, mat] of [[Z1 - 0.06, 11.2, 3, -1, cool], [15.06, 6.6, 2.7, 1, warm]] as const) {
    const roseMat = new THREE.MeshBasicMaterial({ map: glassTexture(z | 0, mat === cool ? [212, 226, 44, 262] : [34, 8, 48, 18], true), toneMapped: false, color: 0xd0c0a8 });
    const rose = new THREE.Mesh(new THREE.CircleGeometry(r, 40), roseMat);
    rose.position.set(CX, y, z);
    if (dir < 0) rose.rotation.y = Math.PI;
    group.add(rose);
    winFrames.push(metric(new THREE.TorusGeometry(r + 0.2, 0.32, 8, 40).translate(CX, y, z)));
  }
  add(winFrames, trim, false);

  // ---------------------------------------------------------------- candles, chandeliers, banners
  const flames = new Map<number, number[]>();
  const ironGeos: THREE.BufferGeometry[] = [];
  const waxGeos: THREE.BufferGeometry[] = [];
  const flame = (x: number, y: number, z: number, size: number) => {
    flames.set(size, [...(flames.get(size) ?? []), x, y, z]);
  };
  const candle = (x: number, y: number, z: number) => waxGeos.push(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 7).translate(x, y + 0.15, z));
  /** A three-armed bracket on a wall or pier; (nx, nz) points into the room. */
  const sconce = (x: number, y: number, z: number, nx: number, nz: number) => {
    ironGeos.push(box(0.12 + Math.abs(nx) * 0.5, 0.08, 0.12 + Math.abs(nz) * 0.5, x + nx * 0.25, y, z + nz * 0.25));
    ironGeos.push(box(0.1 + Math.abs(nz) * 0.7, 0.07, 0.1 + Math.abs(nx) * 0.7, x + nx * 0.45, y + 0.04, z + nz * 0.45));
    for (const o of [-0.34, 0, 0.34]) candle(x + nx * 0.45 + nz * o, y + 0.08, z + nz * 0.45 + nx * o);
    flame(x + nx * 0.47, y + 0.55, z + nz * 0.47, 0.95);
    torches.push({ pos: new THREE.Vector3(x + nx * 1.5, y + 0.7, z + nz * 1.5), flame: null });
  };
  for (const p of PIERS) {
    const x = p.x + 0.5;
    const z = p.y + 0.5;
    const nave = x < CX ? 1 : -1;
    sconce(x + nave * 1.42, 2.9, z, nave, 0);
    sconce(x - nave * 1.42, 2.9, z, -nave, 0);
  }
  for (const z of [104.6, 109.6, 114.6]) for (const s of [-1, 1]) sconce(CX + s * 5.45, 2.8, z, -s, 0);
  for (const s of [-1, 1]) {
    sconce(CX + s * 7.45, 2.8, 123, -s, 0);
    sconce(CX + s * 9.4, 2.8, 20.5, -s, 0);
  }
  // Chandeliers in every other bay of the nave.
  for (const z of [BAYS[0]!, BAYS[2]!, BAYS[4]!]) {
    const y = 8.2;
    ironGeos.push(new THREE.TorusGeometry(1.9, 0.09, 6, 28).rotateX(Math.PI / 2).translate(CX, y, z));
    ironGeos.push(new THREE.TorusGeometry(1.1, 0.07, 6, 20).rotateX(Math.PI / 2).translate(CX, y + 0.7, z));
    ironGeos.push(new THREE.CylinderGeometry(0.05, 0.05, SPRING + RISE - y, 6).translate(CX, (SPRING + RISE + y) / 2, z));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      ironGeos.push(new THREE.BoxGeometry(3.8, 0.07, 0.07).rotateY(a).translate(CX, y, z));
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      candle(CX + Math.cos(a) * 1.9, y + 0.05, z + Math.sin(a) * 1.9);
      flame(CX + Math.cos(a) * 1.9, y + 0.5, z + Math.sin(a) * 1.9, 0.5);
    }
    torches.push({ pos: new THREE.Vector3(CX, y - 0.6, z), flame: null });
  }
  // All flames of a size are one cloud of points, breathing a little.
  for (const [size, at] of flames) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    const m = new THREE.PointsMaterial({ map: glow(), color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, size });
    const cloud = new THREE.Points(g, m);
    cloud.onBeforeRender = (_r, _s, camera) => {
      const t = performance.now() / 1000;
      // (Three sizes points for a 90° view: correct for the real one.)
      m.size = size * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]! * (1 + 0.07 * Math.sin(t * 11) + 0.05 * Math.sin(t * 17.3));
    };
    group.add(cloud);
  }
  add(ironGeos, iron);
  add(waxGeos, wax, false, false);

  // Banners on the arcade wall, over every pier, facing the nave.
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
  const bannerGeo = new THREE.PlaneGeometry(1.9, 4.75, 6, 8);
  {
    const pos = bannerGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 4.2) * 0.07 + Math.sin(pos.getY(i) * 1.4) * 0.05);
    bannerGeo.computeVertexNormals();
  }
  for (const z of BAYS) {
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(bannerGeo, bannerMat);
      b.position.set((s < 0 ? WEST : EAST) - s * (DEPTH / 2 + 0.34), 0, z + 6);
      b.position.y = 8.1;
      b.position.x -= s * 0.95;
      b.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      gather(b, true);
    }
  }
  for (const [material, lot] of lots) add(lot.geos, material, lot.shade, lot.shade);

  // ---------------------------------------------------------------- odds and ends along the walls
  const props = new Map<string, THREE.Matrix4[]>();
  const prop = (piece: string, x: number, z: number, yaw: number, s: number) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
    props.set(piece, [...(props.get(piece) ?? []), m]);
  };
  for (const [z, k] of [[28.6, 0], [51.4, 1], [75.4, 2], [98.6, 3]] as const) {
    prop(k % 2 ? 'barrel_large' : 'crates_stacked', HALL.x + 1.1, z, 0.3 + k, 0.62);
    prop(k % 2 ? 'box_small' : 'barrel_small', HALL.x + 1.0, z + 1.7, k, 0.62);
    prop(k % 2 ? 'keg' : 'barrel_large', HALL.x + HALL.w - 1.1, z + 0.4, 1.2 + k, 0.62);
    prop('box_small', HALL.x + HALL.w - 1.0, z + 2, 0.6 * k, 0.62);
  }
  for (const s of [-1, 1]) for (const z of [16.4, 18.4, 23]) prop('candle_triple', CX + s * 8.6, z, z, 1.3);
  for (const [piece, mats] of props) {
    for (const part of pieceParts(piece)) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, mats.length);
      const tmp = new THREE.Matrix4();
      mats.forEach((m, i) => mesh.setMatrixAt(i, tmp.multiplyMatrices(m, part.matrix)));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  // Benches under the windows.
  const bench: THREE.BufferGeometry[] = [];
  for (const z of BAYS) {
    for (const s of [-1, 1]) {
      const x = s < 0 ? HALL.x + 0.75 : HALL.x + HALL.w - 0.75;
      bench.push(metric(box(0.6, 0.1, 3.4, x, 0.5, z), 2), metric(box(0.1, 0.7, 3.4, x + s * 0.32, 0.85, z), 2));
      for (const o of [-1.45, 1.45]) bench.push(metric(box(0.55, 0.5, 0.14, x, 0.25, z + o), 2));
    }
  }
  add(bench, wood);
  return group;
}
