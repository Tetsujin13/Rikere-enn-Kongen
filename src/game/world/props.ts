// Things that stand in a dungeon, built from chunky worn shapes.

import * as THREE from 'three';
import type { DecorId, TilesetId } from '../../core/dungeon/tilesets';
import { chunk, hash, lathe, put, rock, shard, type Kit } from './kit';

/** Colours of light for each set. */
export const LIGHT: Record<TilesetId, { flame: number; lamp: number; second: number }> = {
  solkloster: { flame: 0xffc36a, lamp: 0xffc48a, second: 0x8fc4ff },
  gruve: { flame: 0xffb050, lamp: 0xffa860, second: 0x46b4ff },
  krypt: { flame: 0x8dffc0, lamp: 0x4fe0a0, second: 0x9a6cff },
};
const IRON = 0x5a5560;
const BRASS = 0xe0a94e;
const trimOf = (s: TilesetId) => (s === 'solkloster' ? 'sol_stone' : s === 'krypt' ? 'krypt_stone' : 'gruve_wall') as 'sol_stone' | 'krypt_stone' | 'gruve_wall';

type Spot = { x: number; y: number; z: number; yaw: number };
const local = (s: Spot, dx: number, dy: number, dz: number, yaw = 0, k: number | [number, number, number] = 1, tilt?: THREE.Euler) =>
  put(s.x, s.y, s.z, s.yaw).multiply(put(dx, dy, dz, yaw, k, tilt));
const world = (s: Spot, dx: number, dy: number, dz: number) => new THREE.Vector3(dx, dy, dz).applyMatrix4(put(s.x, s.y, s.z, s.yaw));

/** A wall torch or lantern; the spot faces out from the wall (+z). */
export function sconce(k: Kit, set: TilesetId, s: Spot): void {
  const c = LIGHT[set];
  if (set === 'gruve') {
    k.add('planks', chunk(0.16, 0.16, 0.9, 0.03), { at: local(s, 0, 0.5, 0.42), per: 1.5 });
    k.add('m_metal', lathe([[0.001, 0], [0.17, 0], [0.2, 0.06], [0.05, 0.09]], 6), { at: local(s, 0, -0.12, 0.78), tint: IRON, per: 1 });
    k.add('m_metal', lathe([[0.2, 0], [0.12, 0.12], [0.03, 0.2], [0.03, 0.34]], 6), { at: local(s, 0, 0.2, 0.78), tint: IRON, per: 1 });
    k.add('glow', lathe([[0.001, 0], [0.12, 0.02], [0.13, 0.2], [0.001, 0.24]], 6), { at: local(s, 0, -0.03, 0.78), tint: 0xffd890 });
    const p = world(s, 0, 0.08, 0.78);
    k.flame(p.x, p.y, p.z, 0.9, c.flame);
    const l = world(s, 0, 0.1, 1.3);
    k.lamp(l.x, l.y, l.z, c.lamp, 1.15, 15);
    return;
  }
  k.add('m_metal', chunk(0.34, 0.5, 0.1, 0.04), { at: local(s, 0, -0.2, 0.05), tint: set === 'krypt' ? IRON : BRASS, per: 1 });
  k.add('m_metal', new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), { at: local(s, 0, 0.02, 0.28, 0, 1, new THREE.Euler(1.2, 0, 0)), tint: IRON, per: 1 });
  k.add('m_metal', lathe([[0.001, -0.08], [0.1, -0.04], [0.24, 0.12], [0.27, 0.2], [0.2, 0.18], [0.001, 0.1]], 8), { at: local(s, 0, 0.12, 0.5), tint: set === 'krypt' ? IRON : BRASS, per: 1 });
  const p = world(s, 0, 0.5, 0.5);
  k.flame(p.x, p.y, p.z, 1.1, c.flame);
  const l = world(s, 0, 0.55, 1.1);
  k.lamp(l.x, l.y, l.z, c.lamp, 1.2, 15);
}

/** A standing fire bowl. */
export function brazier(k: Kit, set: TilesetId, s: Spot): void {
  const c = LIGHT[set];
  for (let i = 0; i < 3; i++) k.add('m_metal', chunk(0.09, 1.1, 0.09, 0.02), { at: local(s, 0, 0, 0, (i * Math.PI * 2) / 3).multiply(put(0, 0, 0.34, 0, 1, new THREE.Euler(-0.28, 0, 0))), tint: IRON, per: 1 });
  k.add('m_metal', lathe([[0.001, 0.78], [0.3, 0.82], [0.52, 1.02], [0.58, 1.2], [0.5, 1.2], [0.4, 1.06], [0.001, 1.02]], 10), { at: local(s, 0, 0, 0), tint: set === 'krypt' ? IRON : BRASS, per: 1.2 });
  for (let i = 0; i < 4; i++) k.add('gruve_wall', rock(i, 0.16), { at: local(s, Math.cos(i * 1.7) * 0.2, 1.12, Math.sin(i * 1.7) * 0.2), tint: 0x553028, per: 2 });
  k.flame(s.x, s.y + 1.62, s.z, 2.1, c.flame);
  k.lamp(s.x, s.y + 2, s.z, c.lamp, 1.9, 19);
}

export function chandelier(k: Kit, set: TilesetId, x: number, y: number, z: number, top: number): void {
  const c = LIGHT[set];
  const tint = set === 'krypt' ? IRON : BRASS;
  k.add('m_metal', new THREE.TorusGeometry(1.5, 0.09, 6, 24).rotateX(Math.PI / 2), { at: put(x, y, z), tint, per: 1 });
  k.add('m_metal', new THREE.CylinderGeometry(0.05, 0.05, top - y, 5), { at: put(x, (top + y) / 2, z), tint: IRON, per: 1 });
  k.add('m_metal', lathe([[0.001, -0.5], [0.16, -0.3], [0.3, 0], [0.16, 0.24], [0.06, 0.5]], 8), { at: put(x, y, z), tint, per: 1 });
  for (let i = 0; i < 4; i++) k.add('m_metal', chunk(3, 0.08, 0.08, 0.02), { at: put(x, y - 0.04, z, (i * Math.PI) / 4), tint, per: 1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = x + Math.cos(a) * 1.5, pz = z + Math.sin(a) * 1.5;
    k.add('glow', new THREE.CylinderGeometry(0.06, 0.07, 0.3, 6), { at: put(px, y + 0.22, pz), tint: 0xe8d2a0 });
    k.flame(px, y + 0.5, pz, 0.55, c.flame);
  }
  k.lamp(x, y - 0.2, z, c.lamp, 2.3, 21);
}

export function crystals(k: Kit, s: Spot, seed: number, size = 1): void {
  const blue = hash(seed, 3) < 0.7;
  const tint = blue ? 0x3aa8ff : 0xb070ff;
  for (let i = 0; i < 6; i++) {
    const a = hash(seed, i) * 6.28, r = i ? 0.2 + hash(seed, i, 1) * 0.35 : 0;
    const h = (i ? 0.5 + hash(seed, i, 2) * 0.7 : 1.5) * size;
    k.add('glow', shard(0.15 * size + h * 0.05, h), { at: local(s, Math.cos(a) * r * size, -0.05, Math.sin(a) * r * size, a, 1, new THREE.Euler(i ? 0.25 + hash(seed, i, 4) * 0.35 : 0.06, 0, 0)), tint: new THREE.Color(tint).multiplyScalar(0.45 + hash(seed, i, 5) * 0.5).getHex() });
  }
  k.add('gruve_wall', rock(seed, 0.5 * size), { at: local(s, 0, 0, 0), per: 2 });
  k.flame(s.x, s.y + 0.8 * size, s.z, 1.9 * size, blue ? 0x2a6cff : 0x7a3aff);
  k.lamp(s.x, s.y + 1.1 * size, s.z, tint, 0.9 * size, 11);
}

function crate(k: Kit, s: Spot, dx: number, dy: number, dz: number, yaw: number, z: number): void {
  const at = (x: number, y: number, q: number) => local(s, dx, dy, dz, yaw).multiply(put(x, y, q));
  k.add('planks', chunk(z * 0.92, z * 0.92, z * 0.92, 0.03), { at: at(0, z * 0.04, 0), per: 1.6 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.add('planks', chunk(z * 0.16, z, z * 0.16, 0.03), { at: at((a * z * 0.84) / 2, 0, (b * z * 0.84) / 2), per: 1.2, turn: true, tint: 0xd0b8a0 });
    for (const y of [0, z * 0.84]) {
      k.add('planks', chunk(z * 0.7, z * 0.16, z * 0.14, 0.03), { at: at(0, y, (b * z * 0.88) / 2), per: 1.2, tint: 0xd0b8a0 });
      k.add('planks', chunk(z * 0.14, z * 0.16, z * 0.7, 0.03), { at: at((b * z * 0.88) / 2, y, 0), per: 1.2, tint: 0xd0b8a0 });
    }
  }
}
function barrel(k: Kit, s: Spot, dx: number, dz: number, yaw: number, z = 1): void {
  k.add('planks', lathe([[0.001, 0], [0.33, 0], [0.42, 0.28], [0.44, 0.5], [0.42, 0.72], [0.33, 1], [0.3, 0.96], [0.001, 0.95]], 12), { at: local(s, dx, 0, dz, yaw, z), per: 1.4, turn: true });
  for (const [y, r] of [[0.16, 0.395], [0.5, 0.45], [0.84, 0.395]] as const) k.add('m_metal', new THREE.TorusGeometry(r, 0.03, 4, 14).rotateX(Math.PI / 2), { at: local(s, dx, y * z, dz, 0, z), tint: IRON, per: 1 });
}
export function skull(k: Kit, s: Spot, dx: number, dy: number, dz: number, yaw: number, z = 1): void {
  k.add('m_hide', new THREE.SphereGeometry(0.17, 8, 6), { at: local(s, dx, dy + 0.15 * z, dz, yaw, [z, z * 0.95, z * 1.12]), tint: 0xe6dcc0, per: 1 });
  k.add('m_hide', chunk(0.18, 0.11, 0.14, 0.03), { at: local(s, dx, dy, dz, yaw).multiply(put(0, 0, 0.09 * z, 0, z)), tint: 0xd8ccac, per: 1 });
  for (const e of [-1, 1]) k.add('glow', new THREE.SphereGeometry(0.045, 6, 4), { at: local(s, dx, dy, dz, yaw).multiply(put(e * 0.065 * z, 0.15 * z, 0.165 * z, 0, z)), tint: 0x0a0608 });
}
export function bones(k: Kit, s: Spot, seed: number): void {
  skull(k, s, 0, 0, 0, hash(seed) * 6, 1);
  for (let i = 0; i < 5; i++) {
    const a = hash(seed, i) * 6.28;
    k.add('m_hide', lathe([[0.001, -0.3], [0.06, -0.28], [0.028, -0.2], [0.028, 0.2], [0.06, 0.28], [0.001, 0.3]], 6), { at: local(s, Math.cos(a) * 0.38, 0.05, Math.sin(a) * 0.38, a * 2, 1, new THREE.Euler(Math.PI / 2, 0, 0)), tint: 0xdccfae, per: 1 });
  }
}
export function rubble(k: Kit, set: TilesetId, s: Spot, seed: number): void {
  const stone = set === 'krypt' ? 'krypt_wall' : set === 'gruve' ? 'gruve_wall' : 'sol_wall';
  for (let i = 0; i < 5; i++) k.add(stone, rock(seed + i, 0.12 + hash(seed, i) * 0.24), { at: local(s, (hash(seed, i, 1) - 0.5) * 1.3, 0.05, (hash(seed, i, 2) - 0.5) * 0.7, i), per: 2 });
}
export function candles(k: Kit, set: TilesetId, s: Spot, seed: number): void {
  for (let i = 0; i < 4; i++) {
    const x = (hash(seed, i) - 0.5) * 0.7, z = (hash(seed, i, 1) - 0.5) * 0.4, h = 0.15 + hash(seed, i, 2) * 0.35;
    k.add('glow', new THREE.CylinderGeometry(0.06, 0.08, h, 7), { at: local(s, x, h / 2, z), tint: set === 'krypt' ? 0x9fc4a8 : 0xd8c090 });
    const p = world(s, x, h + 0.14, z);
    k.flame(p.x, p.y, p.z, 0.5, LIGHT[set].flame);
  }
  k.lamp(s.x, s.y + 0.8, s.z, LIGHT[set].lamp, 0.5, 8);
}
export function mushrooms(k: Kit, s: Spot, seed: number): void {
  for (let i = 0; i < 5; i++) {
    const z = 0.5 + hash(seed, i) * 0.9;
    const at = local(s, (hash(seed, i, 1) - 0.5) * 1.1, 0, (hash(seed, i, 2) - 0.5) * 0.6, i, z);
    k.add('m_hide', lathe([[0.001, 0], [0.07, 0], [0.045, 0.3], [0.05, 0.36]], 7), { at, tint: 0xd8cbb0, per: 1 });
    k.add('glow', lathe([[0.02, 0.3], [0.2, 0.3], [0.22, 0.36], [0.12, 0.5], [0.001, 0.54]], 9), { at, tint: 0x2f8f9f });
  }
  k.lamp(s.x, s.y + 0.6, s.z, 0x40d0e0, 0.35, 6);
}

/** A robed keeper holding a bell, a pick or an urn. */
function statue(k: Kit, set: TilesetId, s: Spot): void {
  const stone = trimOf(set);
  k.add(stone, chunk(1.5, 0.5, 1.5, 0.08), { at: local(s, 0, 0, 0), per: 3 });
  k.add(stone, chunk(1.15, 0.35, 1.15, 0.06), { at: local(s, 0, 0.5, 0), per: 3 });
  const t = { per: 3, tint: 0xd8d4d0 };
  k.add(stone, lathe([[0.5, 0], [0.42, 0.5], [0.32, 1.2], [0.36, 1.6], [0.44, 1.85], [0.2, 2.02], [0.001, 2.05]], 12), { at: local(s, 0, 0.85, 0, 0, [1, 1, 0.8]), ...t });
  k.add(stone, new THREE.SphereGeometry(0.27, 10, 8), { at: local(s, 0, 3.0, 0.03, 0, [1, 1.15, 1]), ...t });
  k.add(stone, lathe([[0.33, 0], [0.34, 0.25], [0.2, 0.5], [0.001, 0.62]], 10), { at: local(s, 0, 2.75, -0.05, 0, [1, 1, 1.05]), ...t });
  for (const e of [-1, 1]) k.add(stone, new THREE.CapsuleGeometry(0.13, 0.62, 3, 8), { at: local(s, e * 0.33, 2.25, 0.25, 0, 1, new THREE.Euler(1.05, 0, e * 0.55)), ...t });
  if (set === 'gruve') k.add('m_metal', chunk(0.12, 1.3, 0.12, 0.03), { at: local(s, 0, 1.4, 0.55), tint: IRON, per: 1 });
  else {
    k.add('m_metal', lathe([[0.2, 0], [0.16, 0.1], [0.12, 0.3], [0.05, 0.4], [0.001, 0.42]], 10), { at: local(s, 0, 1.95, 0.6), tint: set === 'krypt' ? 0x9aa0b0 : BRASS, per: 1 });
    if (set === 'krypt') {
      const p = world(s, 0, 2.6, 0.6);
      k.flame(p.x, p.y, p.z, 1, LIGHT.krypt.flame);
      k.lamp(p.x, p.y + 0.2, p.z, LIGHT.krypt.lamp, 0.8, 11);
    }
  }
}
export function coffin(k: Kit, set: TilesetId, s: Spot): void {
  const stone = trimOf(set);
  k.add(stone, chunk(1.1, 0.25, 2.3, 0.05), { at: local(s, 0, 0, 0), per: 3 });
  k.add(stone, chunk(0.9, 0.55, 2.05, 0.05), { at: local(s, 0, 0.25, 0), per: 3 });
  k.add(stone, chunk(1.06, 0.2, 2.2, 0.07), { at: local(s, 0.1, 0.8, 0.05, 0.09), per: 3, tint: 0xe6e6f0 });
  k.add(stone, chunk(0.5, 0.1, 1.2, 0.05), { at: local(s, 0.1, 1, 0.05, 0.09), per: 2 });
}
function bench(k: Kit, s: Spot): void {
  k.add('planks', chunk(1.9, 0.12, 0.5, 0.03), { at: local(s, 0, 0.45, 0), per: 1.6 });
  k.add('planks', chunk(1.9, 0.5, 0.1, 0.03), { at: local(s, 0, 0.6, -0.24), per: 1.6 });
  for (const e of [-1, 1]) k.add('planks', chunk(0.14, 1.1, 0.56, 0.04), { at: local(s, e * 0.9, 0, 0), per: 1.2, turn: true, tint: 0xc8b0a0 });
}
function table(k: Kit, set: TilesetId, s: Spot): void {
  k.add('planks', chunk(2.1, 0.14, 1.1, 0.04), { at: local(s, 0, 0.78, 0), per: 1.6 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add('planks', chunk(0.16, 0.8, 0.16, 0.04), { at: local(s, a * 0.88, 0, b * 0.4), per: 1.2, turn: true });
  k.add('m_cloth', chunk(0.5, 0.12, 0.36, 0.03), { at: local(s, -0.5, 0.92, 0.1, 0.3), tint: 0x7a3030, per: 1 });
  k.add('m_metal', lathe([[0.001, 0], [0.12, 0], [0.04, 0.05], [0.04, 0.16], [0.11, 0.22], [0.12, 0.36], [0.1, 0.36], [0.001, 0.24]], 8), { at: local(s, 0.2, 0.92, -0.15), tint: BRASS, per: 1 });
  candles(k, set, { ...s, x: world(s, 0.65, 0, 0).x, y: s.y + 0.92, z: world(s, 0.65, 0, 0).z }, 5);
}
function carpet(k: Kit, set: TilesetId, s: Spot): void {
  k.add(set === 'solkloster' ? 'sol_carpet' : set === 'gruve' ? 'gruve_carpet' : 'krypt_carpet', new THREE.PlaneGeometry(3, 5, 2, 4).rotateX(-Math.PI / 2), { at: local(s, 0, 0.03, 0), per: 'keep', clean: true });
}

export function decorate(k: Kit, set: TilesetId, piece: DecorId, s: Spot, seed: number): void {
  switch (piece) {
    case 'kasser':
      crate(k, s, -0.3, 0, 0.05, 0.12, 0.95);
      crate(k, s, 0.5, 0, 0.12, -0.3, 0.66);
      crate(k, s, -0.24, 0.96, 0.02, 0.5, 0.6);
      break;
    case 'toenner':
      barrel(k, s, -0.35, 0, 0);
      barrel(k, s, 0.42, 0.18, 1, 0.92);
      barrel(k, s, 0.05, -0.5, 2, 1.06);
      break;
    case 'fakkel':
      brazier(k, set, s);
      break;
    case 'statue':
      statue(k, set, s);
      break;
    case 'benk':
      bench(k, s);
      break;
    case 'bord':
      table(k, set, s);
      break;
    case 'krystall':
      crystals(k, s, seed, 1.25);
      break;
    case 'kiste':
      coffin(k, set, s);
      break;
    case 'bein':
      bones(k, s, seed);
      break;
    case 'teppe':
      carpet(k, set, s);
      break;
  }
}
