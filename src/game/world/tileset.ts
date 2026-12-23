// Turns a floor plan into a dungeon: any plan, ours or a player's, in any set.
// Walls follow the edge of the floor; arches, vaults, timber, windows, lamps
// and clutter are worked out from the shape of each room.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../../core/castleMap';
import { areaGrid, areaHeight } from '../../core/dungeon/height';
import type { TilesetId } from '../../core/dungeon/tilesets';
import type { CastleLayout } from '../../core/types';
import { bones, brazier, candles, chandelier, crystals, decorate, mushrooms, rubble, sconce } from './props';
import { chunk, hash, Kit, lathe, put, rock, wobble, type Surface } from './kit';

type Area = CastleLayout['areas'][number];

interface Look {
  wall: Surface;
  trim: Surface;
  /** Dressed stone without joints. */
  stone: Surface;
  floor: Surface;
  roof: Surface;
  wallPer: number;
  floorPer: number;
  fog: number;
  near: number;
  far: number;
  sky: number;
  bounce: number;
  hemi: number;
  sun: number;
  sunPower: number;
}
const LOOKS: Record<TilesetId, Look> = {
  solkloster: { wall: 'sol_wall', trim: 'sol_trim', stone: 'sol_stone', floor: 'sol_floor', roof: 'sol_vault', wallPer: 5, floorPer: 5, fog: 0x4a4258, near: 30, far: 150, sky: 0xc4cdea, bounce: 0xa08a78, hemi: 1.45, sun: 0xffe2b8, sunPower: 1.1 },
  gruve: { wall: 'gruve_wall', trim: 'planks', stone: 'planks', floor: 'gruve_floor', roof: 'gruve_wall', wallPer: 7, floorPer: 6, fog: 0x3a3040, near: 22, far: 120, sky: 0x9aa8dc, bounce: 0x8a6c5c, hemi: 2.1, sun: 0xffcf9a, sunPower: 1.0 },
  krypt: { wall: 'krypt_wall', trim: 'krypt_trim', stone: 'krypt_stone', floor: 'krypt_floor', roof: 'krypt_vault', wallPer: 5, floorPer: 5, fog: 0x24323e, near: 20, far: 110, sky: 0x8fa8d8, bounce: 0x6a7484, hemi: 1.95, sun: 0xd8dcff, sunPower: 0.9 },
};

export interface LevelMood {
  fog: number;
  near: number;
  far: number;
  sky: number;
  bounce: number;
  hemi: number;
  sun: number;
  sunPower: number;
}

/** Straight stretch of wall seen from inside `area`: along +x or +z, facing (nx, nz). */
interface Run {
  area: number;
  other: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  nx: number;
  nz: number;
}

export function buildTileset(map: CastleMap, layout: CastleLayout): THREE.Group {
  const set = layout.look ?? 'solkloster';
  const look = LOOKS[set];
  const k = new Kit();
  const W = map.width, H = map.height;
  const own = areaGrid(layout, W, H);
  const areas = layout.areas;
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= W || z >= H ? -1 : own[z * W + x]!);
  const ground = (x: number, z: number) => {
    const i = at(Math.floor(x), Math.floor(z));
    return i < 0 ? 0 : areaHeight(areas[i]!, x, z);
  };
  const isPillar = (x: number, z: number) => map.tiles[z * W + x] === Tile.Pillar;
  const solid = (x: number, z: number) => at(x, z) < 0 || isPillar(x, z);

  // Metres to the nearest wall or pillar, for the dark in the corners.
  const toWall = (x: number, z: number) => {
    let best = 3;
    const cx = Math.floor(x), cz = Math.floor(z);
    for (let j = cz - 2; j <= cz + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) {
      if (!solid(i, j)) continue;
      const dx = Math.max(i - x, 0, x - i - 1), dz = Math.max(j - z, 0, z - j - 1);
      best = Math.min(best, Math.hypot(dx, dz));
    }
    return best;
  };
  const clear = (x0: number, z0: number, x1: number, z1: number) => {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(d / 0.6);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (solid(Math.floor(x0 + (x1 - x0) * t), Math.floor(z0 + (z1 - z0) * t))) return false;
    }
    return true;
  };

  // ------------------------------------------------------------------ rooms
  const covered = areas.map((a, i) => {
    let n = 0;
    for (let z = a.y; z < a.y + a.h; z++) for (let x = a.x; x < a.x + a.w; x++) if (at(x, z) === i) n++;
    return n / (a.w * a.h);
  });
  /** How each room is roofed. */
  type Roof = { kind: 'flat' | 'vault' | 'nave' | 'cave'; along: 'x' | 'z'; spring: number; inset: number };
  const roofs: Roof[] = areas.map((a, i) => {
    const along = a.h >= a.w ? 'z' : 'x';
    const short = Math.min(a.w, a.h), c = a.ceiling ?? 5;
    if (set === 'gruve') return { kind: 'cave', along, spring: c, inset: 0 };
    if (a.rise || covered[i]! < 0.999) return { kind: 'flat', along, spring: c, inset: 0 };
    const rows = (layout.pillars ?? []).filter((p) => at(p.x, p.y) === i).map((p) => (along === 'z' ? p.x - a.x : p.y - a.y));
    if (rows.length >= 4) return { kind: 'nave', along, spring: c * 0.66, inset: Math.min(...rows) + 1 };
    if (short >= 12 && c >= 7) return { kind: 'vault', along, spring: c * 0.55, inset: 0 };
    return { kind: 'flat', along, spring: c, inset: 0 };
  });
  /** Ceiling above a point, in world height. */
  const ceiling = (x: number, z: number): number => {
    const i = at(Math.floor(x), Math.floor(z));
    if (i < 0) return 0;
    const a = areas[i]!, r = roofs[i]!;
    const base = areaHeight(a, x, z), c = a.ceiling ?? 5;
    if (r.kind === 'flat') return base + c;
    if (r.kind === 'cave') return base + c - 0.9;
    const across = r.along === 'z' ? x - a.x : z - a.y, wide = r.along === 'z' ? a.w : a.h;
    const half = wide / 2 - r.inset, off = Math.abs(across - wide / 2);
    if (off >= half) return base + (r.kind === 'nave' ? r.spring * 0.94 : r.spring);
    return base + r.spring + (c - r.spring) * arc(off / half, set);
  };

  // ------------------------------------------------------------------ floors
  {
    const pos: number[] = [], nor: number[] = [];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = at(x, z);
      if (i < 0) continue;
      const a = areas[i]!;
      if (a.rise && a.steps) continue;
      const h = [areaHeight(a, x, z), areaHeight(a, x + 1, z), areaHeight(a, x + 1, z + 1), areaHeight(a, x, z + 1)] as const;
      const n = new THREE.Vector3(h[0] - h[1], 1, h[0] - h[3]).normalize();
      for (const [dx, dz, c] of [[0, 0, 0], [0, 1, 3], [1, 1, 2], [0, 0, 0], [1, 1, 2], [1, 0, 1]] as const) {
        pos.push(x + dx, h[c], z + dz);
        nor.push(n.x, n.y, n.z);
      }
    }
    if (pos.length) k.add(look.floor, geometry(pos, nor), { per: look.floorPer });
  }
  areas.forEach((a) => {
    if (a.rise && a.steps) stairs(k, look, a);
  });

  // ------------------------------------------------------------------ walls
  const runs = findRuns(at, W, H, areas);
  const openings: Run[] = [];
  for (const r of runs) {
    const a = areas[r.area]!;
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const foot = (t: number) => areaHeight(a, r.x0 + (r.x1 - r.x0) * t - r.nx * -0.01, r.z0 + (r.z1 - r.z0) * t - r.nz * -0.01);
    const c = a.ceiling ?? 5;
    if (r.other < 0) {
      wall(k, set, look, r, len, foot, (t) => foot(t) + c + 0.1);
      dressWall(k, set, look, r, len, foot, c, a, roofs[r.area]!, map);
      continue;
    }
    const b = areas[r.other]!;
    const footB = (t: number) => areaHeight(b, r.x0 + (r.x1 - r.x0) * t, r.z0 + (r.z1 - r.z0) * t);
    const cb = b.ceiling ?? 5;
    const mid = footB(0.5) - foot(0.5);
    // A drop: the low side sees a wall up to the other floor.
    if (mid > 0.06 || footB(0) - foot(0) > 0.06 || footB(1) - foot(1) > 0.06) wall(k, set, look, r, len, foot, (t) => Math.max(foot(t), footB(t)));
    // A lower roof next door: the wall above the opening.
    if (foot(0.5) + c > footB(0.5) + cb + 0.05) wall(k, set, look, r, len, (t) => Math.max(foot(t), footB(t) + (roofs[r.other]!.kind === 'cave' ? cb - 0.9 : cb)), (t) => foot(t) + c + 0.1);
    if (r.area < r.other && Math.abs(mid) < 0.7) openings.push(r);
    // Railing on the high side.
    if (mid < -0.7 || footB(0) - foot(0) < -0.7 || footB(1) - foot(1) < -0.7) railing(k, set, look, r, len, foot, footB);
  }
  for (const r of openings) doorway(k, set, look, r, areas, roofs);

  // ------------------------------------------------------------------ roofs
  areas.forEach((a, i) => roof(k, set, look, a, i, roofs[i]!, at, layout));

  // ------------------------------------------------------------------ pillars
  for (const p of layout.pillars ?? []) {
    if (map.tiles[p.y * W + p.x] !== Tile.Pillar) continue;
    const i = at(p.x, p.y);
    if (i < 0) continue;
    const top = roofs[i]!.kind === 'nave' ? roofs[i]!.spring * 0.94 : (areas[i]!.ceiling ?? 5);
    pillar(k, set, look, p.x + 1, p.y + 1, ground(p.x + 1, p.y + 1), top);
  }

  // ------------------------------------------------------------------ the middle of rooms
  areas.forEach((a, i) => {
    const r = roofs[i]!;
    const long = Math.max(a.w, a.h), short = Math.min(a.w, a.h), base = a.floor ?? 0, c = a.ceiling ?? 5;
    if (a.rise || short < 12 || covered[i]! < 0.999) return;
    const n = Math.max(1, Math.round(long / 17));
    if (set !== 'gruve' && c >= 9) {
      for (let j = 0; j < n; j++) {
        const t = ((j + 0.5) / n) * long;
        const x = r.along === 'z' ? a.x + a.w / 2 : a.x + t, z = r.along === 'z' ? a.y + t : a.y + a.h / 2;
        chandelier(k, set, x, base + Math.max(5.8, Math.min(c * 0.6, 8.5)), z, base + c);
      }
    }
    if (set === 'solkloster' && long >= 24) {
      const g = new THREE.PlaneGeometry(4, long - 6, 2, Math.round(long / 3)).rotateX(-Math.PI / 2);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) * ((long - 6) / 4));
      k.add('sol_carpet', g, { at: put(a.x + a.w / 2, base + 0.025, a.y + a.h / 2, r.along === 'x' ? Math.PI / 2 : 0), per: 'keep', clean: true });
    }
  });
  if (set === 'gruve') areas.forEach((a, i) => mineWorks(k, look, a, i, at));

  // Along the walls: what gathers there. Never in anyone's way.
  const busy = new Set<number>();
  const block = (x: number, z: number, r = 1) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) busy.add((Math.floor(z) + j) * W + Math.floor(x) + i);
  };
  block(layout.start.x, layout.start.y, 2);
  block(layout.vault.x, layout.vault.y, 2);
  for (const p of layout.placements) block(p.tile.x, p.tile.y);
  for (const p of layout.decor ?? []) block(p.tile.x, p.tile.y);
  for (const r of runs) {
    if (r.other >= 0 || areas[r.area]!.rise) continue;
    const len = Math.abs(r.x1 - r.x0) + Math.abs(r.z1 - r.z0);
    for (let d = 1.5; d < len - 1; d += 2.6) {
      const x = r.x0 + (Math.sign(r.x1 - r.x0) || 0) * d + r.nx * 0.55, z = r.z0 + (Math.sign(r.z1 - r.z0) || 0) * d + r.nz * 0.55;
      const s = hash(Math.round(x * 3), Math.round(z * 3), 7);
      if (s > 0.42 || busy.has(Math.floor(z) * W + Math.floor(x))) continue;
      const seed = Math.floor(s * 9999) + Math.round(x * 31 + z * 17);
      const spot = { x, y: ground(x, z), z, yaw: Math.atan2(r.nx, r.nz) + (s - 0.2) };
      const kind = hash(seed, 1);
      if (kind < 0.42) rubble(k, set, spot, seed);
      else if (set === 'gruve') {
        if (kind < 0.62) mushrooms(k, spot, seed);
        else crystals(k, spot, seed, 0.45 + kind * 0.4);
      } else if (kind < 0.66) candles(k, set, spot, seed);
      else if (set === 'krypt') bones(k, spot, seed);
    }
  }
  for (const [i, p] of (layout.decor ?? []).entries()) {
    const x = p.tile.x + 0.5, z = p.tile.y + 0.5;
    if (at(p.tile.x, p.tile.y) < 0) continue;
    decorate(k, set, p.piece, { x, y: ground(x, z), z, yaw: (-p.rotation * Math.PI) / 180 }, i * 37 + 5);
  }

  const group = k.build({ clear, toWall, ground });
  group.add(flames(k));
  group.userData.ceiling = ceiling;
  group.userData.ground = ground;
  group.userData.mood = look satisfies LevelMood;
  const probe = new THREE.Color();
  /** Lamp light at a spot, for the people standing there. */
  group.userData.probe = (x: number, y: number, z: number): THREE.Color => {
    probe.setRGB(0, 0, 0);
    for (const l of k.lamps) {
      const d2 = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2;
      if (d2 > l.range * l.range) continue;
      const fade = 1 - d2 / (l.range * l.range);
      const q = ((l.power * fade * fade * 2.6) / (3 + d2 * 0.35)) * (clear(l.x, l.z, x, z) ? 1 : 0.16);
      probe.r += l.color.r * q;
      probe.g += l.color.g * q;
      probe.b += l.color.b * q;
    }
    return probe;
  };
  // The brightest lamps also light the people walking past (see TorchLights).
  group.userData.torches = k.lamps.filter((l) => l.power >= 0.8).map((l) => ({ pos: new THREE.Vector3(l.x, l.y, l.z), flame: null, color: l.color }));
  return group;
}

/** Vault profile: 1 at the crown, 0 at the spring. Round for the cloister, pointed for the crypt. */
function arc(t: number, set: TilesetId): number {
  return set === 'krypt' ? Math.pow(Math.max(0, 1 - Math.pow(t, 1.55)), 0.72) : Math.sqrt(Math.max(0, 1 - t * t));
}

function geometry(pos: number[], nor: number[], uv?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Array((pos.length / 3) * 2).fill(0), 2));
  return g;
}

/** A curved or flat sheet from a grid of points; `f(u, v)` gives position. Faces the way its normals say. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], towards: (x: number, y: number, z: number) => [number, number, number]): THREE.BufferGeometry {
  const pts: THREE.Vector3[][] = [];
  for (let j = 0; j <= nv; j++) pts.push(Array.from({ length: nu + 1 }, (_, i) => new THREE.Vector3(...f(i / nu, j / nv))));
  const normals = pts.map((row, j) => row.map((_, i) => {
    const du = pts[j]![Math.min(nu, i + 1)]!.clone().sub(pts[j]![Math.max(0, i - 1)]!);
    const dv = pts[Math.min(nv, j + 1)]![i]!.clone().sub(pts[Math.max(0, j - 1)]![i]!);
    const n = du.cross(dv).normalize();
    const p = pts[j]![i]!;
    return n.dot(new THREE.Vector3(...towards(p.x, p.y, p.z))) < 0 ? n.negate() : n;
  }));
  const pos: number[] = [], nor: number[] = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    for (const tri of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]] as [number, number][][]) {
      const v = tri.map(([a, b]) => pts[b!]![a!]!), n = tri.map(([a, b]) => normals[b!]![a!]!);
      const front = e1.subVectors(v[1]!, v[0]!).cross(e2.subVectors(v[2]!, v[0]!)).dot(n[0]!) >= 0;
      for (const q of front ? [0, 1, 2] : [0, 2, 1]) {
        pos.push(v[q]!.x, v[q]!.y, v[q]!.z);
        nor.push(n[q]!.x, n[q]!.y, n[q]!.z);
      }
    }
  }
  return geometry(pos, nor);
}

function findRuns(at: (x: number, z: number) => number, W: number, H: number, areas: Area[]): Run[] {
  const out: Run[] = [];
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    const flat = nx === 0;
    for (let line = 1; line < (flat ? H : W) - 1; line++) {
      let from = -1, a = -1, b = -1;
      for (let i = 0; i <= (flat ? W : H); i++) {
        const x = flat ? i : line, z = flat ? line : i;
        const inside = at(x, z);
        // The tile behind this one: rock, or another room at another height.
        let behind = inside < 0 ? -2 : at(x - nx, z - nz);
        if (inside >= 0 && behind === inside) behind = -2;
        const na = behind === -2 ? -1 : inside, nb = behind === -2 ? -1 : behind;
        if (na === a && nb === b) continue;
        if (a >= 0) {
          const edge = line + (nx + nz > 0 ? 0 : 1);
          out.push(flat ? { area: a, other: b, x0: from, z0: edge, x1: i, z1: edge, nx, nz } : { area: a, other: b, x0: edge, z0: from, x1: edge, z1: i, nx, nz });
        }
        from = i;
        a = na;
        b = nb;
      }
    }
  }
  void areas;
  return out;
}

/** A wall between two heights. Rock bulges; masonry is flat. */
function wall(k: Kit, set: TilesetId, look: Look, r: Run, len: number, y0: (t: number) => number, y1: (t: number) => number): void {
  const tall = Math.max(y1(0) - y0(0), y1(1) - y0(1), y1(0.5) - y0(0.5));
  if (tall < 0.02) return;
  const cave = set === 'gruve';
  const nu = Math.max(1, Math.ceil(len / (cave ? 1 : 1.5))), nv = Math.max(1, Math.ceil(tall / (cave ? 1 : 1.5)));
  k.add(look.wall, sheet(nu, nv, (u, v) => {
    const x = r.x0 + (r.x1 - r.x0) * u, z = r.z0 + (r.z1 - r.z0) * u;
    const a = y0(u), y = a + (Math.max(a, y1(u)) - a) * v;
    if (!cave) return [x, y, z];
    // Bulges stay out of the walkway and die out at the ends, so corners close.
    const ends = Math.min(1, (u * len) / 1.5, ((1 - u) * len) / 1.5);
    const out = (wobble(x * 0.33, y * 0.4, z * 0.33) * 0.75 + wobble(x * 0.9 + 9, y, z * 0.9) * 0.3 - 0.35 + (v > 0.55 ? (v - 0.55) * 1.9 : 0)) * Math.max(0, ends);
    return [x + r.nx * out, y, z + r.nz * out];
  }, () => [r.nx, 0, r.nz]), { per: look.wallPer });
}

function stairs(k: Kit, look: Look, a: Area): void {
  const len = a.up === 'E' || a.up === 'W' ? a.w : a.h;
  const wide = a.up === 'E' || a.up === 'W' ? a.h : a.w;
  const n = Math.max(2, Math.round((a.rise ?? 0) / 0.24));
  const yaw = a.up === 'N' ? 0 : a.up === 'S' ? Math.PI : a.up === 'E' ? -Math.PI / 2 : Math.PI / 2;
  const cx = a.x + a.w / 2, cz = a.y + a.h / 2;
  const step = len / n, up = (a.rise ?? 0) / n;
  const wood = look.trim === 'planks';
  for (let i = 0; i < n; i++) {
    // Towards −z is up (then turned). Each step overlaps the one below, with a worn nose.
    const at = put(cx, a.floor ?? 0, cz, yaw).multiply(put(0, i * up - 0.3, len / 2 - (i + 0.5) * step));
    for (let s = 0; s < Math.ceil(wide / 2); s++) {
      const w = wide / Math.ceil(wide / 2);
      k.add(wood ? 'planks' : look.stone, chunk(w, 0.3 + up, step + 0.12, 0.045), { at: at.clone().multiply(put(-wide / 2 + (s + 0.5) * w, 0, 0)), per: wood ? 2 : 5, tint: 0xf0ece6 });
    }
  }
}

function railing(k: Kit, set: TilesetId, look: Look, r: Run, len: number, foot: (t: number) => number, other: (t: number) => number): void {
  const dx = (r.x1 - r.x0) / len, dz = (r.z1 - r.z0) / len;
  const yaw = Math.atan2(-dz, dx);
  const mine = set === 'gruve';
  const mat = mine ? 'planks' : look.stone;
  const n = Math.max(1, Math.round(len / 1.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (foot(t) - other(t) < 0.7) continue;
    const x = r.x0 + (r.x1 - r.x0) * t + r.nx * 0.35, z = r.z0 + (r.z1 - r.z0) * t + r.nz * 0.35, y = foot(Math.min(0.999, Math.max(0.001, t)));
    const post = i % 3 === 0;
    if (mine) {
      if (post) k.add(mat, chunk(0.2, 1.25, 0.2, 0.04), { at: put(x, y, z, yaw), per: 1.4, turn: true });
    } else k.add(mat, post ? chunk(0.42, 1.2, 0.42, 0.06) : lathe([[0.12, 0], [0.09, 0.12], [0.16, 0.36], [0.08, 0.7], [0.13, 0.85]], 8), { at: put(x, y, z, yaw), per: 3 });
    if (i === n) continue;
    const y2 = foot(Math.min(0.999, (i + 1) / n));
    const tilt = Math.atan2(y2 - y, len / n);
    for (const h of mine ? [0.5, 1] : [0.86]) k.add(mat, chunk(len / n + 0.05, mine ? 0.13 : 0.16, mine ? 0.09 : 0.4, 0.04), { at: put(x + (dx * len) / n / 2, (y + y2) / 2 + h, z + (dz * len) / n / 2, yaw, 1, new THREE.Euler(0, 0, tilt)), per: mine ? 1.6 : 3 });
  }
}

/** Pilasters, windows, banners, niches, lamps and mouldings along a wall. */
function dressWall(k: Kit, set: TilesetId, look: Look, r: Run, len: number, foot: (t: number) => number, c: number, a: Area, roofed: { kind: string; spring: number; along: 'x' | 'z' }, map: CastleMap): void {
  const dx = (r.x1 - r.x0) / len, dz = (r.z1 - r.z0) / len;
  const yaw = Math.atan2(r.nx, r.nz);
  const slope = !!a.rise;
  const spot = (d: number, out: number, up = 0) => ({ x: r.x0 + dx * d + r.nx * out, y: foot(Math.min(0.999, Math.max(0.001, d / len))) + up, z: r.z0 + dz * d + r.nz * out, yaw });
  const wallTop = roofed.kind === 'nave' ? roofed.spring * 0.94 : roofed.kind === 'vault' && roofed.along === (r.nx === 0 ? 'x' : 'z') ? roofed.spring : c;
  const bay = 6;
  const n = Math.max(1, Math.round(len / bay));
  const step = len / n;

  if (set === 'gruve') {
    if (len < 3) return;
    // Timber against the rock, lanterns between.
    for (let i = 0; i <= n; i++) {
      const d = Math.min(len - 0.4, Math.max(0.4, i * step));
      const s = spot(d, 0.12);
      const h = Math.min(c - 0.9, 7.5);
      k.add('planks', chunk(0.42, h, 0.42, 0.07), { at: put(s.x, s.y, s.z, yaw + (hash(i, len) - 0.5) * 0.08), per: 1.8, turn: true });
      k.add('gruve_wall', rock(i + len, 0.38), { at: put(s.x, s.y, s.z, i), per: 3 });
      if (i < n && step > 3 && !slope) {
        const m = spot(d + step / 2, 0.14);
        k.add('planks', chunk(step, 0.34, 0.34, 0.06), { at: put(m.x, m.y + Math.min(h, 7) - 0.4, m.z, yaw), per: 2 });
        if (hash(Math.round(m.x), Math.round(m.z)) < 0.5) k.add('planks', chunk(0.22, 2.2, 0.22, 0.04), { at: put(s.x + dx * 0.8, s.y + Math.min(h, 7) - 2, s.z + dz * 0.8, yaw, 1, new THREE.Euler(0, 0, 0.75)), per: 1.4, turn: true });
      }
      if (i > 0 && i < n && i % 2 === 1) {
        const q = spot(d, 0.35, 2.6);
        sconce(k, set, q);
      }
    }
    if (n === 1 && len > 5) sconce(k, set, spot(len / 2, 0.05, 2.6));
    if (len > 14 && c > 7) for (let i = 1; i < n; i += 4) hang(k, 'gruve_banner', spot((i + 0.5) * step, 0.55, Math.min(c - 1.2, 6.6)), 1.5);
    return;
  }

  // Plinth and mouldings in straight lengths.
  if (!slope) {
    const band = (y: number, h: number, d: number) => {
      const m = Math.max(1, Math.round(len / 3));
      for (let i = 0; i < m; i++) {
        const s = spot(((i + 0.5) * len) / m, d / 2 - 0.06);
        k.add(look.stone, chunk(len / m, h, d, 0.05), { at: put(s.x, s.y + y, s.z, yaw), per: 4 });
      }
    };
    band(0, 0.62, 0.34);
    band(0.62, 0.16, 0.24);
    if (wallTop > 4) band(wallTop - 0.55, 0.5, 0.42);
  }
  if (len < 3) return;
  for (let i = 0; i <= n; i++) {
    const d = Math.min(len - 0.6, Math.max(0.6, i * step));
    const s = spot(d, 0.1);
    const h = wallTop - 0.5;
    k.add(look.stone, chunk(1.25, 0.95, 0.66, 0.08), { at: put(s.x, s.y, s.z, yaw), per: 4 });
    for (let y = 0.95; y < h - 0.7; y += 1.5) k.add(look.trim, chunk(0.92, Math.min(1.5, h - 0.7 - y), 0.46, 0.05), { at: put(s.x, s.y + y, s.z, yaw), per: 4, tint: 0xeeeaf0 });
    k.add(look.stone, chunk(1.1, 0.28, 0.6, 0.05), { at: put(s.x, s.y + h - 0.7, s.z, yaw), per: 4 });
    k.add(look.stone, chunk(1.35, 0.42, 0.8, 0.08), { at: put(s.x, s.y + h - 0.42, s.z, yaw), per: 4 });
    // Lamps on every other pilaster, or on each when the wall is short.
    if (i > 0 && i < n && (n < 4 || i % 2 === 1)) sconce(k, set, spot(d, 0.33, 2.7));
  }
  if (n === 1 && len > 3) sconce(k, set, spot(len / 2, 0.02, 2.7));
  for (let i = 0; i < n; i++) {
    const d = (i + 0.5) * step;
    if (step < 4 || slope) continue;
    const s = spot(d, 0);
    const even = i % 2 === 0;
    if (set === 'solkloster') {
      if (wallTop >= 7.5 && even) window_(k, look, s, Math.min(6.2, wallTop - 3.6));
      else if (wallTop >= 5.5) hang(k, 'sol_banner', { ...s, x: s.x + r.nx * 0.2, z: s.z + r.nz * 0.2, y: s.y + Math.min(wallTop - 0.9, 7.6) }, 1.7);
    } else if (even) niche(k, look, s, i + Math.round(s.x));
    else if (wallTop >= 5.5) hang(k, 'krypt_banner', { ...s, x: s.x + r.nx * 0.2, z: s.z + r.nz * 0.2, y: s.y + Math.min(wallTop - 0.9, 7) }, 1.6);
  }
  void map;
}

function hang(k: Kit, cloth: Surface, s: { x: number; y: number; z: number; yaw: number }, w: number): void {
  const g = new THREE.PlaneGeometry(w, w * 2, 6, 8);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5.5) * 0.06 + 0.05);
  g.computeVertexNormals();
  k.add(cloth, g, { at: put(s.x, s.y - w, s.z, s.yaw), per: 'keep', clean: true });
  k.add('m_metal', new THREE.CylinderGeometry(0.05, 0.05, w + 0.4, 6).rotateZ(Math.PI / 2), { at: put(s.x, s.y + 0.02, s.z, s.yaw).multiply(put(0, 0, 0.06)), tint: 0xd8a24a, per: 1 });
  for (const e of [-1, 1]) k.add('m_metal', new THREE.SphereGeometry(0.1, 8, 6), { at: put(s.x, s.y + 0.02, s.z, s.yaw).multiply(put(e * (w / 2 + 0.2), 0, 0.06)), tint: 0xd8a24a, per: 1 });
}

function pointed(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const spring = h - w * 0.9;
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, spring);
  s.quadraticCurveTo(w / 2, h - w * 0.28, 0, h);
  s.quadraticCurveTo(-w / 2, h - w * 0.28, -w / 2, spring);
  s.lineTo(-w / 2, 0);
  return s;
}
/** A stone frame round an opening. */
function frame(w: number, h: number, thick: number, depth: number, shape: (w: number, h: number) => THREE.Shape): THREE.BufferGeometry {
  const outer = shape(w + thick * 2, h + thick);
  outer.holes.push(new THREE.Path(shape(w, h).getPoints(8)));
  return new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 8 });
}

function window_(k: Kit, look: Look, s: { x: number; y: number; z: number; yaw: number }, h: number): void {
  const w = h * 0.42;
  const at = put(s.x, s.y + 2.3, s.z, s.yaw);
  const g = new THREE.ShapeGeometry(pointed(w, h), 10);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
  k.add('sol_glass', g, { at: at.clone().multiply(put(0, 0, 0.06)), per: 'keep', tint: 0xf4e8d8 });
  k.add(look.stone, frame(w, h, 0.36, 0.34, pointed), { at, per: 4 });
  k.add(look.stone, chunk(w + 1, 0.28, 0.6, 0.05), { at: at.clone().multiply(put(0, -0.28, 0.12)), per: 4 });
  k.add(look.stone, chunk(0.12, h * 0.9, 0.12, 0.03), { at: at.clone().multiply(put(0, 0, 0.1)), per: 3 });
  // Light falling in, and the warm patch it leaves on the floor.
  for (const o of [-0.5, 0.5]) k.add('shaft', new THREE.PlaneGeometry(w * 0.8, h * 1.7).translate(0, -h * 0.85, 0), { at: at.clone().multiply(put(o * w * 0.5, h * 0.95, 0.1, o * 0.5, 1, new THREE.Euler(-0.72, 0, 0))), per: 'keep', tint: 0x4a3a28 });
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  k.lamp(s.x + n * 1.6, s.y + 2.3 + h * 0.5, s.z + c * 1.6, 0xffd9a0, 1.25, 15);
}

function niche(k: Kit, look: Look, s: { x: number; y: number; z: number; yaw: number }, seed: number): void {
  const at = put(s.x, s.y + 0.8, s.z, s.yaw);
  const w = 2.3, h = 2.9;
  k.add('krypt_wall', new THREE.ShapeGeometry(pointed(w, h), 8), { at: at.clone().multiply(put(0, 0, 0.04)), per: 4, tint: 0x39404c });
  k.add(look.stone, frame(w, h, 0.34, 0.4, pointed), { at, per: 4 });
  k.add(look.stone, chunk(w + 0.9, 0.3, 0.75, 0.06), { at: at.clone().multiply(put(0, -0.3, 0.2)), per: 4 });
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  const shelf = { x: s.x + n * 0.34, y: s.y + 0.8, z: s.z + c * 0.34, yaw: s.yaw };
  if (hash(seed, 5) < 0.55) {
    for (const e of [-0.7, 0.05, 0.72]) k.add('m_metal', lathe([[0.001, 0], [0.13, 0], [0.24, 0.24], [0.22, 0.42], [0.1, 0.54], [0.15, 0.62], [0.001, 0.62]], 10), { at: put(shelf.x, shelf.y, shelf.z, shelf.yaw).multiply(put(e, 0, 0, 0, 0.9 + hash(seed, e * 10) * 0.4)), tint: 0x8f7f9a, per: 1 });
    candles(k, 'krypt', { ...shelf }, seed);
  } else {
    bones(k, shelf, seed);
    candles(k, 'krypt', { ...shelf, x: shelf.x + c * 0.7, z: shelf.z - n * 0.7 }, seed);
  }
}

/** An arch (or timber frame) where one room opens into the next. */
function doorway(k: Kit, set: TilesetId, look: Look, r: Run, areas: Area[], roofs: { kind: string }[]): void {
  const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  if (len < 3 || len > 18) return;
  const a = areas[r.area]!, b = areas[r.other]!;
  const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2;
  const base = Math.max(areaHeight(a, mx, mz), areaHeight(b, mx, mz));
  const h = Math.min((a.ceiling ?? 5), (b.ceiling ?? 5)) - (set === 'gruve' ? 1 : 0.02);
  const yaw = Math.atan2(r.nx, r.nz);
  if (set === 'gruve') {
    for (const e of [-1, 1]) {
      k.add('planks', chunk(0.6, h, 0.6, 0.09), { at: put(mx, base, mz, yaw).multiply(put(e * (len / 2 - 0.25), 0, 0, 0, 1, new THREE.Euler(0, 0, e * 0.03))), per: 2, turn: true });
      k.add('planks', chunk(0.36, 2.3, 0.36, 0.06), { at: put(mx, base, mz, yaw).multiply(put(e * (len / 2 - 0.4), h - 2.1, 0, 0, 1, new THREE.Euler(0, 0, e * 0.72))), per: 1.6, turn: true });
    }
    k.add('planks', chunk(len + 0.8, 0.62, 0.7, 0.09), { at: put(mx, base + h - 0.5, mz, yaw), per: 2.2 });
    return;
  }
  const inner = len - 0.9;
  const rise = Math.min(inner * 0.5, h * 0.45);
  const top = h - 0.45;
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0);
  s.lineTo(-len / 2, h);
  s.lineTo(len / 2, h);
  s.lineTo(len / 2, 0);
  s.lineTo(inner / 2, 0);
  s.lineTo(inner / 2, top - rise);
  for (let i = 1; i <= 16; i++) {
    const t = 1 - i / 8;
    s.lineTo((inner / 2) * t, top - rise + rise * arc(Math.abs(t), set));
  }
  s.lineTo(-inner / 2, 0);
  k.add(look.stone, new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1 }), { at: put(mx, base, mz, yaw).multiply(put(0, 0, -0.6)), per: 4 });
  // Voussoirs standing proud of the arch, and a keystone.
  for (const side of [-1, 1]) {
    const n = Math.max(5, Math.round(inner / 0.9) | 1);
    for (let i = 0; i < n; i++) {
      const t = -1 + (2 * (i + 0.5)) / n;
      const y = arc(Math.abs(t), set), e = 0.02;
      const dy = arc(Math.min(1, Math.abs(t) + e), set) - arc(Math.max(0, Math.abs(t) - e), set);
      const ang = Math.atan2(dy * rise * Math.sign(t || 1), 2 * e * (inner / 2));
      const key = i === (n - 1) / 2;
      k.add(look.stone, chunk((inner / n) * 1.02 * Math.min(1.6, Math.hypot(1, (dy * rise) / (e * inner))), key ? 0.72 : 0.5, 0.18, 0.05), { at: put(mx, base, mz, yaw).multiply(put((t * inner) / 2, top - rise + rise * y - 0.03, side * 0.68, 0, 1, new THREE.Euler(0, 0, ang))), per: 2.5, tint: key ? 0xffffff : 0xe8e2dc });
    }
    for (const e of [-1, 1]) k.add(look.stone, chunk(0.75, 0.9, 0.3, 0.07), { at: put(mx, base, mz, yaw).multiply(put(e * (len / 2 - 0.25), 0, side * 0.62)), per: 4 });
  }
  void roofs;
}

function roof(k: Kit, set: TilesetId, look: Look, a: Area, i: number, r: { kind: string; along: 'x' | 'z'; spring: number; inset: number }, at: (x: number, z: number) => number, layout: CastleLayout): void {
  const c = a.ceiling ?? 5, base = a.floor ?? 0;
  const down = (): [number, number, number] => [0, -1, 0];
  if (r.kind === 'cave') {
    // Hanging rock, tile by tile so oddly shaped rooms close too.
    const h = (x: number, z: number) => areaHeight(a, x, z) + c + wobble(x * 0.22, 3, z * 0.22) * 1.1 + wobble(x * 0.7, 8, z * 0.7) * 0.45 + 0.25;
    const pos: number[] = [], nor: number[] = [];
    for (let z = a.y; z < a.y + a.h; z++) for (let x = a.x; x < a.x + a.w; x++) {
      if (at(x, z) !== i) continue;
      const n = (px: number, pz: number) => new THREE.Vector3(h(px + 0.3, pz) - h(px - 0.3, pz), -0.6, h(px, pz + 0.3) - h(px, pz - 0.3)).normalize();
      for (const [dx, dz] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]] as const) {
        pos.push(x + dx, h(x + dx, z + dz), z + dz);
        const q = n(x + dx, z + dz);
        nor.push(q.x, q.y, q.z);
      }
    }
    if (pos.length) k.add(look.roof, geometry(pos, nor), { per: 7, clean: true, tint: 0xc8c0c4, lift: 0.12 });
    if (!a.rise) for (let j = 0; j < (a.w * a.h) / 45; j++) {
      const x = a.x + 1 + hash(i, j) * (a.w - 2), z = a.y + 1 + hash(i, j, 1) * (a.h - 2);
      if (at(Math.floor(x), Math.floor(z)) !== i) continue;
      const l = 0.8 + hash(i, j, 2) * 2 * Math.min(1, (c - 4) / 6);
      k.add('gruve_wall', lathe([[0.001, 0], [0.09, l * 0.25], [0.18, l * 0.6], [0.5, l], [0.001, l]], 7), { at: put(x, h(x, z) - l + 0.25, z, j), per: 4, tint: 0xc8c0c4 });
    }
    return;
  }
  if (r.kind === 'flat') {
    const pos: number[] = [], nor: number[] = [];
    for (let z = a.y; z < a.y + a.h; z++) for (let x = a.x; x < a.x + a.w; x++) {
      if (at(x, z) !== i) continue;
      for (const [dx, dz] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]] as const) {
        pos.push(x + dx, areaHeight(a, x + dx, z + dz) + c, z + dz);
        nor.push(0, -1, 0);
      }
    }
    // (Wound to face down.)
    for (let t = 0; t < pos.length; t += 9) if (new THREE.Vector3(pos[t + 3]! - pos[t]!, 0, pos[t + 5]! - pos[t + 2]!).cross(new THREE.Vector3(pos[t + 6]! - pos[t]!, 0, pos[t + 8]! - pos[t + 2]!)).y > 0) for (let q = 0; q < 3; q++) [pos[t + 3 + q], pos[t + 6 + q]] = [pos[t + 6 + q]!, pos[t + 3 + q]!];
    if (pos.length) k.add(set === 'krypt' ? 'krypt_vault' : 'planks', geometry(pos, nor), { per: 3, clean: true, turn: r.along === 'x', lift: 0.2 });
    // Beams or stone ribs across.
    const long = r.along === 'z' ? a.h : a.w, short = r.along === 'z' ? a.w : a.h;
    const n = Math.max(1, Math.round(long / 3.4));
    for (let j = 0; j < n; j++) {
      const t = ((j + 0.5) / n) * long;
      const x = r.along === 'z' ? a.x + a.w / 2 : a.x + t, z = r.along === 'z' ? a.y + t : a.y + a.h / 2;
      if (at(Math.floor(x), Math.floor(z)) !== i) continue;
      const y = areaHeight(a, x, z) + c;
      k.add(set === 'krypt' ? look.stone : 'planks', chunk(short, 0.42, 0.5, 0.07), { at: put(x, y - 0.4, z, r.along === 'z' ? 0 : Math.PI / 2), per: set === 'krypt' ? 4 : 2.2, clean: true });
      for (const e of [-1, 1]) k.add(set === 'krypt' ? look.stone : 'planks', chunk(0.4, 1.5, 0.4, 0.06), { at: put(x, y - 1.4, z, r.along === 'z' ? 0 : Math.PI / 2).multiply(put(e * (short / 2 - 0.45), 0, 0, 0, 1, new THREE.Euler(0, 0, e * -0.7))), per: 2, turn: true, clean: true });
    }
    return;
  }
  // A vault along the room; `nave` leaves flat aisles behind the pillars.
  const wide = r.along === 'z' ? a.w : a.h, long = r.along === 'z' ? a.h : a.w;
  const half = wide / 2 - r.inset;
  const p = (across: number, y: number, along: number): [number, number, number] => (r.along === 'z' ? [a.x + across, base + y, a.y + along] : [a.x + along, base + y, a.y + across]);
  const mid = wide / 2;
  k.add(look.roof, sheet(18, Math.max(1, Math.round(long / 2)), (u, v) => {
    const t = Math.cos(Math.PI * (1 - u));
    return p(mid + t * half, r.spring + (c - r.spring) * arc(Math.abs(t), set), v * long);
  }, (x, y, z) => { const o = p(mid, r.spring, 0); return r.along === 'z' ? [o[0] - x, o[1] - y - 0.5, 0] : [0, o[1] - y - 0.5, o[2] - z]; }), { per: set === 'krypt' ? 4 : 8, clean: true, lift: set === 'krypt' ? 0.28 : 0.75 });
  const ribs = Math.max(1, Math.round(long / 6));
  for (let j = 0; j <= ribs; j++) {
    const along = Math.min(long - 0.3, Math.max(0.3, (j / ribs) * long));
    for (let q = 0; q < 14; q++) {
      const t0 = Math.cos(Math.PI * (1 - q / 14)), t1 = Math.cos(Math.PI * (1 - (q + 1) / 14));
      const y0 = r.spring + (c - r.spring) * arc(Math.abs(t0), set), y1 = r.spring + (c - r.spring) * arc(Math.abs(t1), set);
      const [x, y, z] = p(mid + ((t0 + t1) / 2) * half, (y0 + y1) / 2, along);
      const l = Math.hypot((t1 - t0) * half, y1 - y0);
      k.add(look.stone, chunk(l + 0.08, 0.46, 0.6, 0.07), { at: put(x, y - 0.32, z, r.along === 'z' ? 0 : -Math.PI / 2, 1, new THREE.Euler(0, 0, Math.atan2(y1 - y0, (t1 - t0) * half))), per: 3, clean: true });
    }
  }
  for (let j = 0; j < long; j += 3) {
    const [x, y, z] = p(mid, c - 0.5, Math.min(long, j + 1.5));
    k.add(look.stone, chunk(0.6, 0.36, Math.min(3, long - j), 0.07), { at: put(x, y, z, r.along === 'z' ? 0 : Math.PI / 2), per: 3, clean: true });
  }
  if (r.kind !== 'nave') return;
  // Aisles and the arcade that carries the vault.
  const low = r.spring * 0.94;
  for (const side of [0, 1]) {
    const from = side ? wide - r.inset : 0;
    k.add('planks', sheet(Math.max(1, Math.round(r.inset / 2)), Math.round(long / 2), (u, v) => p(from + u * r.inset, low, v * long), down), { per: 3, clean: true, turn: r.along === 'x' });
    const beams = Math.round(long / 3);
    for (let j = 0; j < beams; j++) {
      const [x, y, z] = p(from + r.inset / 2, low - 0.4, ((j + 0.5) / beams) * long);
      k.add('planks', chunk(r.inset, 0.4, 0.42, 0.06), { at: put(x, y, z, r.along === 'z' ? 0 : Math.PI / 2), per: 2, clean: true });
    }
    const line = side ? wide - r.inset : r.inset;
    const spots = (layout.pillars ?? []).filter((q) => at(q.x, q.y) === i && Math.abs((r.along === 'z' ? q.x - a.x : q.y - a.y) + 1 - line) < 1.6).map((q) => (r.along === 'z' ? q.y - a.y : q.x - a.x) + 1).sort((m, n) => m - n);
    const stops = [-1, ...spots, long + 1];
    const top = low - 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, r.spring + 0.3);
    shape.lineTo(long, r.spring + 0.3);
    shape.lineTo(long, 0);
    // Walk back along the arches.
    let pen = long;
    for (let j = stops.length - 2; j >= 0; j--) {
      const z0 = Math.max(0, stops[j]! + 1), z1 = Math.min(long, stops[j + 1]! - 1);
      if (z1 - z0 < 1) continue;
      if (z1 < pen) { shape.lineTo(pen, 0); shape.lineTo(z1, 0); }
      const rise = Math.min((z1 - z0) / 2, top * 0.45), m = (z0 + z1) / 2, hw = (z1 - z0) / 2;
      shape.lineTo(z1, top - rise);
      for (let q = 1; q < 14; q++) { const t = 1 - q / 7; shape.lineTo(m + t * hw, top - rise + rise * arc(Math.abs(t), set)); }
      shape.lineTo(z0, top - rise);
      shape.lineTo(z0, 0);
      pen = z0;
    }
    if (pen > 0) shape.lineTo(0, 0);
    // The legs stand inside the pillars.
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: false });
    const [ox, oy, oz] = p(line, 0, 0);
    const m = r.along === 'z' ? put(ox + 0.55, oy, oz, -Math.PI / 2) : put(ox, oy, oz - 0.55, 0);
    k.add(look.wall, g, { at: m, per: look.wallPer });
  }
}

function pillar(k: Kit, set: TilesetId, look: Look, x: number, z: number, y: number, h: number): void {
  if (set === 'gruve') {
    // A stump of rock left standing, banded with timber.
    const g = lathe([[1.45, 0], [1.15, h * 0.2], [1, h * 0.5], [1.25, h * 0.8], [1.9, h + 0.6]], 11);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const q = 1 + wobble(p.getX(i) * 1.3 + x, p.getY(i) * 0.6, p.getZ(i) * 1.3 + z) * 0.2; p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); }
    g.computeVertexNormals();
    k.add('gruve_wall', g, { at: put(x, y, z), per: 6 });
    sconce(k, set, { x: x + 1.05, y: y + 2.6, z, yaw: Math.PI / 2 });
    sconce(k, set, { x: x - 1.05, y: y + 2.6, z, yaw: -Math.PI / 2 });
    return;
  }
  const t = look.stone;
  k.add(t, chunk(2.5, 0.5, 2.5, 0.08), { at: put(x, y, z), per: 4 });
  k.add(t, chunk(2.2, 0.4, 2.2, 0.1), { at: put(x, y + 0.5, z), per: 4 });
  const s = h - 2.1;
  if (set === 'solkloster') {
    // A bundle of eight shafts round a core.
    k.add(t, new THREE.CylinderGeometry(0.72, 0.76, s, 12, 4).translate(0, s / 2, 0), { at: put(x, y + 0.9, z), per: 4 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add(t, new THREE.CylinderGeometry(0.2, 0.22, s, 8, 4).translate(0, s / 2, 0), { at: put(x + Math.cos(a) * 0.76, y + 0.9, z + Math.sin(a) * 0.76), per: 3 }); }
    k.add('m_metal', new THREE.TorusGeometry(1, 0.09, 6, 20).rotateX(Math.PI / 2), { at: put(x, y + 0.9 + s * 0.42, z), tint: 0xe0a94e, per: 1 });
  } else {
    for (let q = 0; q < s; q += 1.6) k.add(t, chunk(1.6, Math.min(1.6, s - q), 1.6, 0.16), { at: put(x, y + 0.9 + q, z), per: 4 });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) k.add(t, chunk(dx ? 0.3 : 0.7, s, dz ? 0.3 : 0.7, 0.06), { at: put(x + dx * 0.9, y + 0.9, z + dz * 0.9), per: 4, tint: 0xdfe2ee });
  }
  k.add(t, lathe([[0.8, 0], [1.02, 0.2], [0.95, 0.32], [1.3, 0.8], [0.001, 0.8]], 12), { at: put(x, y + h - 1.2, z), per: 4 });
  k.add(t, chunk(2.6, 0.42, 2.6, 0.08), { at: put(x, y + h - 0.42, z), per: 4 });
  for (const e of [-1, 1]) sconce(k, set, { x: x + e * 0.98, y: y + 2.7, z, yaw: (e * Math.PI) / 2 });
}

/** Rails and a parked cart, plank walks and props in the middle of the bigger caves. */
function mineWorks(k: Kit, look: Look, a: Area, i: number, at: (x: number, z: number) => number): void {
  const along = a.rise ? (a.up === 'N' || a.up === 'S' ? 'z' : 'x') : a.h >= a.w ? 'z' : 'x';
  const long = along === 'z' ? a.h : a.w, short = along === 'z' ? a.w : a.h;
  if (short < 5 || long < 8) return;
  if (a.rise && a.steps) return;
  const spot = (t: number, off: number) => (along === 'z' ? { x: a.x + a.w / 2 + off, z: a.y + t } : { x: a.x + t, z: a.y + a.h / 2 + off });
  const yaw = along === 'z' ? 0 : Math.PI / 2;
  const tilt = (t: number) => { const p = spot(t - 0.4, 0), q = spot(t + 0.4, 0); return Math.atan2(areaHeight(a, q.x, q.z) - areaHeight(a, p.x, p.z), 0.8) * (along === 'z' ? -1 : 1); };
  for (let t = 0.4; t < long; t += 0.8) {
    const s = spot(t, 0);
    if (at(Math.floor(s.x), Math.floor(s.z)) !== i) continue;
    const y = areaHeight(a, s.x, s.z);
    const e = along === 'z' ? new THREE.Euler(tilt(t), 0, 0) : new THREE.Euler(tilt(t) * -1, 0, 0);
    k.add('planks', chunk(1.9, 0.1, 0.24, 0.03), { at: put(s.x, y - 0.02, s.z, yaw + (hash(i, t * 10) - 0.5) * 0.08, 1, e), per: 1.5 });
    for (const o of [-0.62, 0.62]) { const q = spot(t, o); k.add('m_metal', chunk(0.09, 0.12, 0.82, 0.02), { at: put(q.x, y + 0.07, q.z, yaw, 1, e), tint: 0x8a7f86, per: 1 }); }
  }
  if (!a.rise && short >= 14) {
    // A loaded cart beside the track.
    const s = spot(long * (0.25 + hash(i, 9) * 0.5), short * 0.32);
    const y = areaHeight(a, s.x, s.z);
    const m = put(s.x, y, s.z, yaw + 0.3);
    k.add('m_metal', chunk(1.15, 0.8, 1.7, 0.09), { at: m.clone().multiply(put(0, 0.4, 0)), tint: 0x7a6258, per: 1.4 });
    for (const [q, w] of [[-0.55, 0.45], [0.55, 0.45], [-0.55, -0.45], [0.55, -0.45]] as const) k.add('m_metal', new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12).rotateZ(Math.PI / 2), { at: m.clone().multiply(put(q, 0.26, w)), tint: 0x4a444c, per: 1 });
    for (let j = 0; j < 7; j++) k.add('gruve_wall', rock(j, 0.28), { at: m.clone().multiply(put((hash(j) - 0.5) * 0.7, 1.22, (hash(j, 1) - 0.5) * 1.2)), per: 3 });
    crystals(k, { x: s.x, y: y + 1.1, z: s.z, yaw: 0 }, i, 0.4);
  }
  void look;
}

function flames(k: Kit): THREE.Group {
  const group = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const halo = g.createRadialGradient(32, 38, 0, 32, 34, 32);
  halo.addColorStop(0, 'rgba(255,255,255,0.75)');
  halo.addColorStop(0.35, 'rgba(255,255,255,0.22)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 64, 64);
  g.filter = 'blur(1.5px)';
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.moveTo(33, 10);
  g.bezierCurveTo(44, 26, 44, 34, 41, 42);
  g.bezierCurveTo(38, 50, 26, 50, 23, 42);
  g.bezierCurveTo(20, 33, 30, 27, 33, 10);
  g.fill();
  const map = new THREE.CanvasTexture(c);
  const kinds = new Map<string, typeof k.flames>();
  for (const f of k.flames) { const id = `${f.size.toFixed(2)}/${f.color}`; kinds.set(id, [...(kinds.get(id) ?? []), f]); }
  for (const list of kinds.values()) {
    const { size, color } = list[0]!;
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((f) => [f.x, f.y, f.z]), 3));
    const m = new THREE.PointsMaterial({ map, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, size, toneMapped: false });
    const p = new THREE.Points(geo, m);
    const phase = Math.random() * 6;
    p.onBeforeRender = (_r, _s, camera) => {
      const t = performance.now() / 1000 + phase;
      m.size = size * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]! * (1 + 0.09 * Math.sin(t * 11) + 0.06 * Math.sin(t * 17.3));
    };
    group.add(p);
  }
  return group;
}
