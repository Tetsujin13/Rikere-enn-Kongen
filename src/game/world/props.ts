// Lights on the walls and under the vaults, and the decoration the builder sets out.

import * as THREE from 'three';
import type { DecorId, TilesetId } from '../../core/dungeon/tilesets';
import { chunk, hash, lathe, put, type Kit, type Surface } from './kit';
import { COMMON, DRESS, LIGHT, type Prop } from './looks';
import type { Scenery } from './scenery';

const IRON = 0x5a5560;
const BRASS = 0xe0a94e;

type Spot = { x: number; y: number; z: number; yaw: number };
const local = (s: Spot, dx: number, dy: number, dz: number, yaw = 0, k: number | [number, number, number] = 1, tilt?: THREE.Euler) =>
  put(s.x, s.y, s.z, s.yaw).multiply(put(dx, dy, dz, yaw, k, tilt));
const world = (s: Spot, dx: number, dy: number, dz: number) => new THREE.Vector3(dx, dy, dz).applyMatrix4(put(s.x, s.y, s.z, s.yaw));

/** A wall torch or lantern; the spot faces out from the wall (+z). */
export function sconce(k: Kit, sc: Scenery, set: TilesetId, s: Spot): void {
  const c = LIGHT[set];
  if (set === 'gruve' || set === 'slagg') {
    sc.add('felles', 'lykt', put(s.x, s.y, s.z, s.yaw));
    const p = world(s, 0, 0.02, 0.5);
    k.flame(p.x, p.y, p.z, 0.9, c.flame);
    const l = world(s, 0, 0.1, 1.2);
    k.lamp(l.x, l.y, l.z, c.lamp, 1.15, 15);
    return;
  }
  if (set === 'hav') {
    // A pearl that never went out, in an open shell.
    k.add('hav_stone', lathe([[0.001, 0], [0.3, 0.06], [0.34, 0.14], [0.26, 0.12], [0.001, 0.05]], 10), { at: local(s, 0, -0.05, 0.3), per: 2, tint: 0xffe8e0 });
    k.add('glow', new THREE.SphereGeometry(0.15, 12, 10), { at: local(s, 0, 0.16, 0.3), tint: 0xc8f4ff });
    const p = world(s, 0, 0.2, 0.32), l = world(s, 0, 0.3, 1);
    k.flame(p.x, p.y, p.z, 1.3, 0x5ad0f0);
    k.lamp(l.x, l.y, l.z, c.lamp, 1.05, 14);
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

export function candles(k: Kit, set: TilesetId, s: Spot, seed: number): void {
  for (let i = 0; i < 4; i++) {
    const x = (hash(seed, i) - 0.5) * 0.7, z = (hash(seed, i, 1) - 0.5) * 0.4, h = 0.15 + hash(seed, i, 2) * 0.35;
    k.add('glow', new THREE.CylinderGeometry(0.06, 0.08, h, 7), { at: local(s, x, h / 2, z), tint: set === 'krypt' ? 0x9fc4a8 : 0xd8c090 });
    const p = world(s, x, h + 0.14, z);
    k.flame(p.x, p.y, p.z, 0.5, LIGHT[set].flame);
  }
  k.lamp(s.x, s.y + 0.8, s.z, LIGHT[set].lamp, 0.5, 8);
}
/** A market stall: posts, a striped awning, and something on the counter. */
function stall(k: Kit, sc: Scenery, s: Spot, seed: number, at: (p: Prop, dx: number, dy: number, dz: number, yaw: number, size: number) => void): void {
  void sc;
  const [a, b] = [[0xb8402c, 0xf0e2c0], [0x2f6a9c, 0xf0e2c0], [0x4a7c3a, 0xf0d890], [0x8a3a78, 0xf0e2c0]][Math.floor(hash(seed, 3) * 4)]!;
  for (const x of [-1.7, 1.7]) for (const [z, h] of [[-0.9, 2.9], [1.1, 2.35]] as const) k.add('planks', chunk(0.14, h, 0.14, 0.03), { at: local(s, x, 0, z), per: 1.4, turn: true });
  const n = 9;
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(4 / n + 0.005, 2.6, 1, 6).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let j = 0; j < p.count; j++) { const t = p.getZ(j) / 2.6 + 0.5; p.setY(j, 2.95 - t * 0.62 - Math.sin(t * Math.PI) * 0.12); }
    g.computeVertexNormals();
    const x = (i + 0.5) * (4 / n) - 2;
    k.add('m_cloth', g, { at: local(s, x, 0, 0.1), tint: i % 2 ? b! : a!, per: 2 });
    // The scalloped edge.
    k.add('m_cloth', new THREE.CircleGeometry(2 / n, 8, Math.PI, Math.PI), { at: local(s, x, 2.33, 1.41), tint: i % 2 ? b! : a!, per: 2 });
  }
  k.add('planks', chunk(3.5, 0.1, 0.9, 0.03), { at: local(s, 0, 0.92, 0.75), per: 1.8 });
  k.add('planks', chunk(3.3, 0.86, 0.08, 0.02), { at: local(s, 0, 0.05, 1.12), per: 1.8, tint: 0xd8c0a0 });
  const goods: Prop[] = [['felles', 'krukke', 0.42], ['smaa', 'mynter', 1], ['smaa', 'bok', 1.2], ['felles', 'kasse', 0.32], ['krypt', 'urne', 0.4], ['smaa', 'halm', 1], ['smaa', 'tau', 1]];
  for (let i = 0; i < 6; i++) at(goods[Math.floor(hash(seed, i, 8) * goods.length)]!, -1.4 + i * 0.56, 1.02, 0.7 + (hash(seed, i, 9) - 0.5) * 0.3, hash(seed, i) * 6, 1);
  at(['felles', 'kasse', 1], -1.1, 0, -0.5, 0.2, 0.7);
  at(['felles', 'toenne', 1], 1.2, 0, -0.5, 0.2, 0.75);
  const l = world(s, 0, 2, 0.9);
  k.lamp(l.x, l.y, l.z, 0xffc070, 0.5, 8);
}

/** What the builder has set out, in the version that belongs to the place. */
export function decorate(k: Kit, sc: Scenery, set: TilesetId, piece: DecorId, s: Spot, seed: number): void {
  const flame = LIGHT[set].flame;
  const at = (p: Prop, dx: number, dy: number, dz: number, yaw: number, size: number) => {
    const w = world(s, dx, dy, dz);
    sc.prop(k, p, w.x, w.y, w.z, s.yaw + yaw, size, flame);
  };
  if (piece === 'kasser') {
    at(['felles', 'kasse', 1], -0.3, 0, 0.05, 0.12, 0.95);
    at(['felles', 'kasse', 1], 0.55, 0, 0.12, -0.3, 0.66);
    at(['felles', 'kasse', 1], -0.24, 0.93, 0.02, 0.5, 0.6);
    return;
  }
  if (piece === 'toenner') {
    at(['felles', 'toenne', 1], -0.4, 0, 0, 0, 0.95);
    at(['felles', 'toenne', 1], 0.48, 0, 0.18, 1, 0.88);
    at(['felles', 'toenne', 1], 0.05, 0, -0.6, 2, 1);
    return;
  }
  if (piece === 'teppe') {
    const cloth = ({ solkloster: 'sol', gruve: 'gruve', krypt: 'krypt', grotte: 'grotte', skog: 'skog', pyramide: 'pyr', hav: 'hav', isen: 'is', slagg: 'lava' } as const)[set];
    k.add(`${cloth}_carpet` as Surface, new THREE.PlaneGeometry(3, 5, 2, 4).rotateX(-Math.PI / 2), { at: local(s, 0, 0.03, 0), per: 'keep', clean: true });
    return;
  }
  if (piece === 'bod') return stall(k, sc, s, seed, at);
  if (piece === 'esse') {
    // The smith's hearth, his anvil, and water to cool things in.
    at(['slagg', 'ovn', 1], 0, 0, 0, 0, 0.95);
    at(['slagg', 'ambolt', 1], 2.3, 0, 1.1, -0.4, 1);
    at(['felles', 'toenne', 1], -1.9, 0, 0.7, 0.4, 0.8);
    const l = world(s, 0, 1.6, 1.4);
    k.lamp(l.x, l.y, l.z, 0xff8a40, 1.6, 13);
    return;
  }
  const list = DRESS[set][piece] ?? COMMON[piece] ?? (piece === 'fakkel' ? [['felles', 'fyrfat', 1.05] as Prop] : null);
  if (!list) return;
  const p = list[seed % list.length]!;
  if (piece === 'krukke' && p[1] !== 'stokk' && p[1] !== 'barrer') {
    at(p, -0.35, 0, 0.1, 0, 1);
    at(p, 0.42, 0, -0.05, 1.3, 0.8);
    at(p, 0.1, 0, 0.55, 2.4, 0.62);
    return;
  }
  at(p, 0, 0, 0, 0, 1);
  if (piece === 'fakkel' && p[3] === undefined) k.lamp(s.x, s.y + 2.1, s.z, LIGHT[set].lamp, 1.9, 19);
  if (piece === 'bord') candles(k, set, { ...s, x: world(s, 0.55, 0, 0).x, y: s.y + 0.9, z: world(s, 0.55, 0, 0).z }, seed);
}
