// Turns a floor plan into a dungeon: any plan, ours or a player's, in any set.
// Walls follow the edge of the floor; arches, vaults, timber, windows, lamps
// and clutter are worked out from the shape of each room.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../../core/castleMap';
import { areaHeight } from '../../core/dungeon/height';
import { reliefOf, type Relief } from '../../core/dungeon/relief';
import type { Edge } from '../../core/dungeon/outline';
import type { TilesetId } from '../../core/dungeon/tilesets';
import type { CastleLayout } from '../../core/types';
import { candles, chandelier, decorate, sconce } from './props';
import { caustics, chunk, hash, Kit, lathe, put, soften, wobble, worldTime, type Surface } from './kit';
import { EDGES, LIGHT, LITTER, LOOKS, YARD, type Look, type Prop } from './looks';
import { airOf, cliffs, forest, hinterland, poolSurface, skyBall } from './nature';
import { grass, Scenery, type Handle, type LightAt } from './scenery';

type Area = CastleLayout['areas'][number];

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
  /** Inside a cleft: bare rock. */
  cleft?: [number, number];
  /** How the wall looks at its two ends, shared with its neighbours so that corners close. */
  a?: [number, number];
  b?: [number, number];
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
  const yard = layout.areas.some((a) => a.open);
  const look: Look = yard ? { ...LOOKS[set], ...YARD } : LOOKS[set];
  const k = new Kit(), sc = new Scenery();
  const W = map.width, H = map.height;
  const relief = reliefOf(layout, W, H), own = relief.own;
  const areas = layout.areas;
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= W || z >= H ? -1 : own[z * W + x]!);
  /** The floor and the coves beside it: walls and roofs stand round both. */
  const cove = relief.pool;
  const wide = (x: number, z: number) => { const i = at(x, z); return i >= 0 || x < 0 || z < 0 || x >= W || z >= H ? i : cove[z * W + x]!; };
  // One tile more all round: floors and roofs run in under the walls, which seldom follow the tiles.
  const ext = new Int16Array(W * H).fill(-1);
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    let i = wide(x, z), best = 9;
    if (i < 0) for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const o = wide(x + p, z + q), d = p * p + q * q; if (o >= 0 && d < best && d <= 5) { best = d; i = o; } }
    ext[z * W + x] = i;
  }
  const over = (x: number, z: number) => (x < 0 || z < 0 || x >= W || z >= H ? -1 : ext[z * W + x]!);
  const ground = relief.ground;
  const isPillar = (x: number, z: number) => map.tiles[z * W + x] === Tile.Pillar;
  const solid = (x: number, z: number) => wide(x, z) < 0 || isPillar(x, z);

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
  /** How each room is roofed. */
  type Roof = { kind: 'flat' | 'vault' | 'nave' | 'cave' | 'open' | 'dome'; along: 'x' | 'z'; spring: number; inset: number };
  const roofs: Roof[] = areas.map((a, i) => {
    const along = a.h >= a.w ? 'z' : 'x';
    const short = Math.min(a.w, a.h), c = a.ceiling ?? 5;
    if (look.style === 'open' || a.open) return { kind: 'open', along, spring: c, inset: 0 };
    if (look.style === 'cave') return { kind: 'cave', along, spring: c, inset: 0 };
    const form = relief.outlines[i]!.form;
    if (a.rise) return { kind: 'flat', along, spring: c, inset: 0 };
    const rows = (layout.pillars ?? []).filter((p) => at(p.x, p.y) === i).map((p) => (along === 'z' ? p.x - a.x : p.y - a.y));
    if ((form === 'rund' || form === 'aatte') && rows.length === 0 && short >= 12 && c >= 7 && Math.max(a.w, a.h) / short < 1.45) return { kind: 'dome', along, spring: c * 0.6, inset: 0 };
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
    if (r.kind === 'dome' && !look.dome) return base + domeAt(a, r.spring, c, x, z);
    if (r.kind === 'open' || (look.dome && !yard && r.kind !== 'flat')) return base + 60;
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
    const n = new THREE.Vector3();
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      let i = at(x, z);
      // (Under the walls too, but never into a pool.)
      if (i < 0 && wide(x, z) < 0) i = over(x, z);
      if (i < 0) continue;
      const a = areas[i]!;
      if (a.rise && a.steps) { if (at(x, z) >= 0) continue; if (x >= a.x && x < a.x + a.w && z >= a.y && z < a.y + a.h) continue; }
      const y = (px: number, pz: number) => relief.lie(i, px, pz);
      for (const [dx, dz] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) {
        const px = x + dx, pz = z + dz;
        pos.push(px, y(px, pz), pz);
        n.set(y(px - 0.5, pz) - y(px + 0.5, pz), 1, y(px, pz - 0.5) - y(px, pz + 0.5)).normalize();
        nor.push(n.x, n.y, n.z);
      }
    }
    if (pos.length) {
      const much = look.overMuch ?? 0;
      if (look.over) k.add(`mix:${look.floor as 'pyr_floor'}:${look.over as 'pyr_sand'}`, geometry(pos, nor), { per: look.floorPer, ...(set === 'skog' ? { tint: 0xb8c4a8 } : set === 'hav' ? { tint: 0xa8b4b0 } : {}), blend: (x, z) => much + wobble(x * 0.11, 2, z * 0.11) * 0.62 + wobble(x * 0.31, 7, z * 0.31) * 0.22 + (set === 'skog' ? toWall(x, z) * 0.06 - 0.12 : 0.34 - toWall(x, z) * 0.16) });
      else k.add(look.floor, geometry(pos, nor), { per: look.floorPer });
    }
  }
  areas.forEach((a) => {
    if (a.rise && a.steps) stairs(k, look, a);
  });

  const group0 = new THREE.Group();
  // ------------------------------------------------------------------ walls
  const runs = runsOf(relief);
  const natural = look.style !== 'masonry';
  coveEdges(k, sc, set, look, own, cove, areas, W, H, group0);
  round(k, look, relief, set);
  const south = Math.max(...areas.map((a) => a.y + a.h));
  const openings: Run[] = [];
  for (const r of runs) {
    const a = areas[r.area]!;
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const foot = (t: number) => relief.lie(r.area, r.x0 + (r.x1 - r.x0) * t + r.nx * 0.01, r.z0 + (r.z1 - r.z0) * t + r.nz * 0.01);
    const c = a.ceiling ?? 5;
    if (r.other < 0) {
      if (look.style === 'open' && r.cleft) continue;
      if (look.style !== 'open') wall(k, look, r, len, (t) => foot(t) - 0.35, (t) => foot(t) + c + 0.1, natural);
      if (r.cleft) { if (r.x0 !== r.x1 && hash(Math.round(r.x0 * 9), Math.round(r.z0 * 9), 3) < 0.16) hollow(k, sc, set, r, foot(0.5)); continue; }
      if (natural) cliffs(sc, set, r, len, foot, look.style === 'open' ? 4.6 + hash(Math.round(r.x0), Math.round(r.z0)) * 2.4 : c);
      // (The wall with the gate in it keeps clear of banners.)
      if (!(yard && a.open && r.nz < 0 && r.z0 === south)) dressWall(k, sc, set, look, r, len, foot, c, a, roofs[r.area]!);
      if (a.open) battlements(k, look, r, len, foot(0.5) + c);
      continue;
    }
    const b = areas[r.other]!;
    const footB = (t: number) => relief.lie(r.other, r.x0 + (r.x1 - r.x0) * t, r.z0 + (r.z1 - r.z0) * t);
    const cb = b.ceiling ?? 5;
    const mid = footB(0.5) - foot(0.5);
    // A drop: the low side sees a wall up to the other floor.
    if (mid > 0.06 || footB(0) - foot(0) > 0.06 || footB(1) - foot(1) > 0.06) {
      wall(k, look, r, len, foot, (t) => Math.max(foot(t), footB(t)));
      if (natural && mid > 1.6) cliffs(sc, set, r, len, foot, mid - 0.5);
    }
    // A lower roof next door: the wall above the opening.
    if (look.style !== 'open' && foot(0.5) + c > footB(0.5) + cb + 0.05) wall(k, look, r, len, (t) => Math.max(foot(t), footB(t) + (roofs[r.other]!.kind === 'cave' ? cb - 0.9 : cb)), (t) => foot(t) + c + 0.1);
    if (r.area < r.other && Math.abs(mid) < 0.7) openings.push(r);
    // Railing on the high side.
    if (mid < -0.7 || footB(0) - foot(0) < -0.7 || footB(1) - foot(1) < -0.7) railing(k, set, look, r, len, foot, footB);
  }
  for (const r of openings) doorway(k, sc, set, look, r, areas);

  // ------------------------------------------------------------------ roofs
  areas.forEach((a, i) => roof(k, sc, set, yard ? LOOKS[set] : look, a, i, roofs[i]!, over, layout));
  const land = look.style === 'open' ? hinterland(k, look, set, over, W, H, areas) : null;
  if (land) forest(sc, set, land, W, H);

  if (yard) {
    keep(k, look, areas);
    // The way out: the southernmost end of the gatehouse.
    const g = areas.reduce((a, b) => (b.y + b.h > a.y + a.h ? b : a));
    gate(k, look, g.x + g.w / 2, g.y + g.h);
  }

  // ------------------------------------------------------------------ pillars
  for (const p of layout.pillars ?? []) {
    if (map.tiles[p.y * W + p.x] !== Tile.Pillar) continue;
    const i = at(p.x, p.y);
    if (i < 0) continue;
    const top = roofs[i]!.kind === 'nave' ? roofs[i]!.spring * 0.94 : look.style === 'open' ? Math.min(9, areas[i]!.ceiling ?? 5) : (areas[i]!.ceiling ?? 5);
    pillar(k, sc, set, look, p.x + 1, p.y + 1, ground(p.x + 1, p.y + 1), top);
  }

  // ------------------------------------------------------------------ the middle of rooms
  areas.forEach((a, i) => {
    const r = roofs[i]!;
    const long = Math.max(a.w, a.h), short = Math.min(a.w, a.h), base = a.floor ?? 0, c = a.ceiling ?? 5;
    if (a.rise || a.open || short < 12) return;
    const n = Math.max(1, Math.round(long / 17));
    if ((set === 'solkloster' || set === 'krypt') && c >= 9) {
      for (let j = 0; j < n; j++) {
        const t = ((j + 0.5) / n) * long;
        const x = r.along === 'z' ? a.x + a.w / 2 : a.x + t, z = r.along === 'z' ? a.y + t : a.y + a.h / 2;
        chandelier(k, set, x, base + Math.max(5.8, Math.min(c * 0.6, 8.5)), z, base + c);
      }
    }
    const runner = ({ solkloster: 'sol_carpet', pyramide: 'pyr_carpet' } as Partial<Record<TilesetId, Surface>>)[set];
    if (runner && long >= 24) {
      const g = new THREE.PlaneGeometry(4, long - 6, 4, Math.round(long)).rotateX(-Math.PI / 2);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) * ((long - 6) / 4));
      // It lies over every bump, and stops where something else begins.
      g.applyMatrix4(put(a.x + a.w / 2, 0, a.y + a.h / 2, r.along === 'x' ? Math.PI / 2 : 0));
      const q = g.getAttribute('position');
      for (let j = 0; j < q.count; j++) q.setY(j, relief.height_(q.getX(j), q.getZ(j)) + 0.03);
      g.computeVertexNormals();
      if (!relief.daises.some((d) => d.x === a.x + a.w / 2 && d.y === a.y + a.h / 2)) k.add(runner, g, { per: 'keep', clean: true });
    }
    // Light falling in from above, where there is something above.
    if (set === 'hav' || set === 'skog') for (let j = 0; j < n * 2; j++) {
      const x = a.x + 3 + hash(i, j, 5) * (a.w - 6), z = a.y + 3 + hash(i, j, 6) * (a.h - 6), h = set === 'hav' ? 17 : 13, w = 2.2 + hash(i, j, 7) * 2.6;
      for (const q of [0, 1.05, 2.1]) k.add('shaft', new THREE.PlaneGeometry(w, h).translate(0, h / 2 - 0.4, 0), { at: put(x, base, z, q, 1, new THREE.Euler(0, 0, 0.16)), per: 'keep', tint: set === 'hav' ? 0x0b2228 : 0x1c180c });
      k.lamp(x, base + 4.5, z, set === 'hav' ? 0x9af0ff : 0xffe8b0, set === 'hav' ? 0.75 : 0.45, 13);
    }
    // Caves and open ground have no lamps on the walls: something in the room glows instead.
    if (natural && set !== 'gruve') k.lamp(a.x + a.w / 2, base + Math.min(7, c * 0.6), a.y + a.h / 2, LIGHT[set].lamp, set === 'skog' ? 0.5 : 1.15, Math.max(18, short * 0.7));
  });
  if (set === 'gruve') areas.forEach((a, i) => mineWorks(k, sc, look, a, i, at, relief));

  // Along the walls: what gathers there. Never in anyone's way.
  const busy = new Set<number>();
  const block = (x: number, z: number, r = 1) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) busy.add((Math.floor(z) + j) * W + Math.floor(x) + i);
  };
  block(layout.start.x, layout.start.y, 2);
  block(layout.vault.x, layout.vault.y, 2);
  for (const p of layout.placements) block(p.tile.x, p.tile.y);
  for (const p of layout.decor ?? []) block(p.tile.x, p.tile.y);
  // (Where they stand is settled in relief.ts, so that they are as solid as they look.)
  const parts: { of: number; handle: Handle }[] = [];
  for (const q of relief.pieces) {
    const handle = sc.prop(k, q.p, q.x, q.z, q.y, q.yaw, q.size, LIGHT[set].flame);
    if (q.of >= 0 && handle) parts.push({ of: q.of, handle });
  }
  // And out on the floor: small things, thicker near the walls and in patches.
  const litter = LITTER[set], total = litter.list.reduce((q, e) => q + e[0], 0);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const i = at(x, z);
    if (i < 0 || areas[i]!.rise || busy.has(z * W + x)) continue;
    const patch = 0.35 + 1.3 * (0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2) * Math.cos(z * 0.27 + Math.sin(x * 0.19) * 2));
    if (hash(x, z, 21) > litter.many * patch) continue;
    let pick = hash(x, z, 22) * total;
    const found = litter.list.find((e) => (pick -= e[0]) < 0) ?? litter.list[0]!;
    const px = x + hash(x, z, 23), pz = z + hash(x, z, 24);
    sc.prop(k, found[1], px, relief.height_(px, pz) + 0.01, pz, hash(x, z, 25) * 6.28, 0.75 + hash(x, z, 26) * 0.6, LIGHT[set].flame);
  }
  for (const [i, p] of (layout.decor ?? []).entries()) {
    const x = p.tile.x + 0.5, z = p.tile.y + 0.5;
    if (at(p.tile.x, p.tile.y) < 0) continue;
    decorate(k, sc, set, p.piece, { x, y: relief.height_(x, z), z, yaw: (-p.rotation * Math.PI) / 180 }, i * 37 + 5);
  }

  /** Lamp light at a point, and where most of it comes from. */
  const lightAt: LightAt = (x, y, z) => {
    const color = new THREE.Color(0, 0, 0), dir = new THREE.Vector3(0, 0.4, 0);
    for (const l of k.lamps) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.range * l.range) continue;
      const fade = 1 - d2 / (l.range * l.range);
      const q = ((l.power * fade * fade * 3.4) / (3.4 + d2 * 0.33)) * (clear(l.x, l.z, x, z) ? 1 : 0.16);
      if (q < 0.004) continue;
      color.r += l.color.r * q;
      color.g += l.color.g * q;
      color.b += l.color.b * q;
      const d = Math.sqrt(d2) || 1;
      dir.x += (dx / d) * q;
      dir.y += (dy / d) * q;
      dir.z += (dz / d) * q;
    }
    color.multiplyScalar(soften(Math.max(color.r, color.g, color.b)));
    return { color, dir: dir.normalize() };
  };
  const group = k.build({ clear, toWall, ground });
  const built = sc.build(lightAt);
  group.userData.lods = built.userData.lods;
  group.add(flames(k), built, group0, airOf(look.air));
  if (set === 'skog') group.add(grass(tufts(own, areas, W, H, busy, toWall, land, relief), lightAt));
  if (look.dome) group.add(skyBall(look.dome, look.fog, set === 'hav'));
  caustics.value = look.caustics ?? 0;
  group.userData.ceiling = ceiling;
  group.userData.ground = relief.height_;
  group.userData.brittle = parts;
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

/** Merlons along the top of an outer wall, with a walk behind them. */
function battlements(k: Kit, look: Look, r: Run, len: number, top: number): void {
  const dx = (r.x1 - r.x0) / len, dz = (r.z1 - r.z0) / len, yaw = Math.atan2(r.nx, r.nz);
  const n = Math.max(1, Math.round(len / 2.1));
  // The coping, as deep as the wall.
  k.add(look.stone, chunk(len + 0.9, 0.42, 1.5, 0.08), { at: put(r.x0 + dx * (len / 2) - r.nx * 0.55, top - 0.05, r.z0 + dz * (len / 2) - r.nz * 0.55, yaw), per: 4 });
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) * len) / n;
    k.add(look.wall, chunk(1.15, 1.15, 0.62, 0.07), { at: put(r.x0 + dx * d - r.nx * 0.3, top + 0.34, r.z0 + dz * d - r.nz * 0.3, yaw), per: 4 });
    k.add(look.stone, chunk(1.27, 0.2, 0.74, 0.06), { at: put(r.x0 + dx * d - r.nx * 0.3, top + 1.46, r.z0 + dz * d - r.nz * 0.3, yaw), per: 4 });
  }
}

/** The castle gate, standing open on the evening: arch, doors thrown back, the portcullis drawn up. */
function gate(k: Kit, look: Look, x: number, z: number): void {
  const w = 4.6, h = 5.6, at = (dx: number, dy: number, dz: number, yaw = 0) => put(x, 0, z, Math.PI).multiply(put(dx, dy, dz, yaw));
  k.add('glow', new THREE.ShapeGeometry(pointed(w, h), 14), { at: at(0, 0.02, 0.05), tint: 0xffc878 });
  // Hills and road against the light.
  const hill = (pts: [number, number][], tint: number, d: number) => k.add('glow', new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)))), { at: at(0, 0.02, d), tint });
  hill([[-2.2, 0], [2.2, 0], [2.2, 1.9], [1.2, 2.5], [0.3, 1.9], [-0.9, 2.7], [-2.2, 2.1]], 0x9a7458, 0.07);
  hill([[-2.2, 0], [2.2, 0], [2.2, 1.0], [0.8, 1.45], [-0.8, 1.0], [-2.2, 1.6]], 0x5a5a3c, 0.09);
  hill([[-1.1, 0], [1.1, 0], [0.3, 0.9], [0.45, 1.25], [0.25, 1.25], [0.02, 0.9]], 0xd8b070, 0.11);
  k.add(look.stone, frame(w, h, 0.62, 0.75, pointed), { at: at(0, 0, 0.1), per: 4 });
  for (let i = -3; i <= 3; i++) {
    const top = h - Math.abs(i) * 0.42 - 0.35;
    k.add('m_metal', new THREE.CylinderGeometry(0.055, 0.055, 1.3, 6), { at: at(i * 0.62, top - 0.75, 0.3), tint: 0x6a6470, per: 1 });
    k.add('m_metal', new THREE.ConeGeometry(0.08, 0.26, 6).rotateX(Math.PI), { at: at(i * 0.62, top - 1.52, 0.3), tint: 0x8a8490, per: 1 });
  }
  k.add('m_metal', chunk(4.2, 0.1, 0.1, 0.02), { at: at(0, h - 1.75, 0.3), tint: 0x6a6470, per: 1 });
  for (const e of [-1, 1]) {
    const leaf = (dx: number, dy: number, dz: number) => at(e * (w / 2 + 0.28), 0, 0.5, e * -1.25).multiply(put(dx * -e, dy, dz));
    k.add('planks', chunk(2.2, 3.9, 0.16, 0.04), { at: leaf(1.1, 0.02, 0), per: 1.6, turn: true });
    for (const y of [0.6, 1.9, 3.2]) k.add('m_metal', chunk(2.0, 0.2, 0.22, 0.03), { at: leaf(1.05, y, 0), tint: 0x5a5560, per: 1 });
  }
  k.lamp(x, 2.6, z - 2.2, 0xffc070, 1.9, 16);
}

/** Towers at the corners of the yards and a keep behind them: something to look up at. */
function keep(k: Kit, look: Look, areas: readonly Area[]): void {
  const SLATE = 0x4a6c9c, TILE = 0xb0583a;
  const inside = (x: number, z: number, m: number) => areas.some((a) => x > a.x - m && x < a.x + a.w + m && z > a.y - m && z < a.y + a.h + m);
  const tower = (x: number, z: number, r: number, h: number, roof: number, flag: number) => {
    if (inside(x, z, r + 0.2)) return;
    k.add(look.wall, new THREE.CylinderGeometry(r, r * 1.06, h, 18, 6, true).translate(0, h / 2, 0), { at: put(x, 0, z), per: 5 });
    for (const y of [h * 0.55, h - 1.5]) k.add(look.stone, new THREE.CylinderGeometry(r + 0.22, r + 0.22, 0.45, 18), { at: put(x, y, z), per: 4 });
    k.add(look.stone, new THREE.CylinderGeometry(r + 0.75, r + 0.1, 1.1, 18), { at: put(x, h + 0.1, z), per: 4 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.add(look.wall, chunk(r * 0.36, 1.1, 0.5, 0.06), { at: put(x + Math.sin(a) * (r + 0.45), h + 0.6, z + Math.cos(a) * (r + 0.45), a), per: 4 }); }
    k.add('planks', new THREE.ConeGeometry(r + 0.55, r * 2.3, 18, 4, true).translate(0, r * 1.15, 0), { at: put(x, h + 0.9, z), per: 1.6, tint: roof });
    const top = h + 0.9 + r * 2.3;
    // Evening light on the upper half (nothing down in the yard reaches it).
    k.lamp(x + (x < 75 ? 6 : -6), h + 1, z + (z < 80 ? 6 : -6), 0xffdcb0, 11, 17);
    k.add('m_metal', new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), { at: put(x, top + 1, z), tint: 0xd8a24a, per: 1 });
    k.add('m_cloth', wave(2.2, 1), { at: put(x + 1.1, top + 1.55, z), tint: flag, per: 'keep' });
    // Arrow slits that glow.
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4; k.add('glow', new THREE.PlaneGeometry(0.34, 1.25), { at: put(x + Math.sin(a) * (r + 0.05), h * 0.78, z + Math.cos(a) * (r + 0.05), a), tint: 0xb8803a }); }
  };
  for (const a of areas) {
    if (!a.open || a.w < 14 || a.h < 14) continue;
    const g = 3.1;
    for (const [x, z] of [[a.x - g, a.y - g], [a.x + a.w + g, a.y - g], [a.x - g, a.y + a.h + g], [a.x + a.w + g, a.y + a.h + g]] as const) tower(x, z, 2.8, 13.5, SLATE, 0x2f5fae);
  }
  // The keep over the great hall.
  const hall = areas.find((a) => !a.open && a.w > 20);
  if (!hall) return;
  const cx = hall.x + hall.w / 2, z = hall.y + hall.h * 0.45;
  const w = hall.w + 3, d = hall.h - 3;
  k.add(look.wall, new THREE.BoxGeometry(w, 7, d, 8, 2, 6).translate(0, 3.5, 0), { at: put(cx, (hall.ceiling ?? 8) + 1.2, z), per: 5 });
  k.add(look.stone, chunk(w + 1, 0.7, d + 1, 0.1), { at: put(cx, (hall.ceiling ?? 8) + 8.1, z), per: 4 });
  const roof = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.8, 0), new THREE.Vector2(w / 2 + 0.8, 0), new THREE.Vector2(0, 11)]);
  k.add('planks', new THREE.ExtrudeGeometry(roof, { depth: d + 1.2, bevelEnabled: false }).translate(0, 0, -d / 2 - 0.6), { at: put(cx, (hall.ceiling ?? 8) + 8.7, z), per: 1.8, tint: TILE });
  for (let i = 0; i < 4; i++) {
    const x = cx + (i - 1.5) * 7;
    k.add('glow', new THREE.ShapeGeometry(pointed(1.7, 3.6), 8), { at: put(x, (hall.ceiling ?? 8) + 2.8, z + d / 2 + 0.06), tint: 0xc89048 });
    k.add(look.stone, frame(1.7, 3.6, 0.3, 0.3, pointed), { at: put(x, (hall.ceiling ?? 8) + 2.8, z + d / 2 + 0.02), per: 4 });
  }
  for (const e of [-0.5, 0, 0.5]) k.lamp(cx + e * w, (hall.ceiling ?? 8) + 6, z + d / 2 + 8, 0xffdcb0, 12, 20);
  for (const e of [-1, 1]) {
    k.lamp(cx + e * (w / 2 - 2), 22, z + d / 2 + 7, 0xffdcb0, 12, 18);
    const x = cx + e * (w / 2 + 1.4), zz = z + d / 2 - 1.2, r = 3.3, h = 25;
    k.add(look.wall, new THREE.CylinderGeometry(r, r, h - 9, 18, 5, true).translate(0, (h - 9) / 2, 0), { at: put(x, 9, zz), per: 5 });
    k.add(look.stone, new THREE.CylinderGeometry(r + 0.8, r + 0.1, 1.2, 18), { at: put(x, h, zz), per: 4 });
    k.add('planks', new THREE.ConeGeometry(r + 0.7, 9, 18, 4, true).translate(0, 4.5, 0), { at: put(x, h + 0.7, zz), per: 1.6, tint: SLATE });
    k.add('m_metal', new THREE.CylinderGeometry(0.07, 0.07, 3, 6), { at: put(x, h + 11, zz), tint: 0xd8a24a, per: 1 });
    k.add('m_cloth', wave(3, 1.4), { at: put(x + 1.5, h + 11.7, zz), tint: 0xb03a2c, per: 'keep' });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.add('glow', new THREE.PlaneGeometry(0.5, 1.7), { at: put(x + Math.sin(a) * (r + 0.05), h - 4, zz + Math.cos(a) * (r + 0.05), a), tint: 0xc89048 }); }
  }
}
/** A pennant, caught in the wind. */
function wave(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 8, 2), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) / w + 0.5; p.setZ(i, Math.sin(t * 7) * 0.16 * t); p.setY(i, p.getY(i) * (1 - t * 0.75)); }
  g.computeVertexNormals();
  return g;
}

/** Vault profile: 1 at the crown, 0 at the spring. Round for the cloister, pointed for the crypt. */
function arc(t: number, set: TilesetId): number {
  // The pyramid's halls step inwards, stone by stone.
  if (set === 'pyramide') return Math.min(1, Math.ceil(Math.max(0, 1 - t) * 6) / 5);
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

/** The walls of every room, as the outline has them, each with how its corners look. */
function runsOf(relief: Relief): Run[] {
  const out: Run[] = [];
  for (const o of relief.outlines) o.edges.forEach((e, i) => {
    const n = o.edges.length, prev = o.edges[(i + n - 1) % n]!, next = o.edges[(i + 1) % n]!;
    const mitre = (p: Edge, q: Edge): [number, number] => {
      const c = p.cleft ?? q.cleft;
      if (c) return c;
      if (p.other >= 0 || q.other >= 0) return [e.nx, e.ny];
      const x = p.nx + q.nx, y = p.ny + q.ny, l = Math.hypot(x, y);
      return l < 0.3 ? [e.nx, e.ny] : [x / l, y / l];
    };
    out.push({ area: e.area, other: e.other, x0: e.x0, z0: e.y0, x1: e.x1, z1: e.y1, nx: e.nx, nz: e.ny, a: mitre(prev, e), b: mitre(e, next), ...(e.cleft ? { cleft: e.cleft } : {}) });
  });
  return out;
}

/** Vault of a round hall. */
function domeAt(a: Area, spring: number, c: number, x: number, z: number): number {
  const u = (x - a.x - a.w / 2) / (a.w / 2), v = (z - a.y - a.h / 2) / (a.h / 2), q = u * u + v * v;
  return q >= 1 ? spring : spring + (c - spring) * Math.sqrt(1 - q);
}

/** The ledges you climb, and the round steps in the middle of the halls. */
function round(k: Kit, look: Look, relief: Relief, set: TilesetId): void {
  for (const d of relief.daises) {
    const y = relief.ground(d.x, d.y), top = relief.height_(d.x + d.r - 0.05, d.y);
    const inner = relief.daises.find((o) => o.x === d.x && o.y === d.y && o.r < d.r);
    k.add(look.stone, new THREE.CylinderGeometry(d.r, d.r + 0.05, 1, 40, 1, true).translate(0, -0.5, 0), { at: put(d.x, top, d.y), per: 3 });
    const face = new THREE.RingGeometry(inner ? inner.r - 0.05 : 0.01, d.r, 40, 4).rotateX(-Math.PI / 2);
    k.add(inner ? look.stone : look.trim, face, { at: put(d.x, Math.max(top, y + d.h), d.y), per: 3 });
    k.add(look.stone, new THREE.TorusGeometry(d.r, 0.06, 6, 48).rotateX(Math.PI / 2), { at: put(d.x, top - 0.03, d.y), per: 3 });
  }
  const wood = set === 'gruve';
  for (const l of relief.ledges) {
    const h = l.hi - l.lo;
    if (wood) {
      // Crates of rock in the mine, planked over.
      k.add('planks', chunk(l.w, h - 0.12, l.d, 0.06), { at: put(l.x, l.lo, l.y, l.yaw), per: 1.8, turn: true });
      k.add('planks', chunk(l.w + 0.16, 0.14, l.d + 0.12, 0.04), { at: put(l.x, l.hi - 0.14, l.y, l.yaw), per: 1.6 });
      for (const e of [-1, 1]) if (l.kind === 'blokk') k.add('planks', chunk(0.16, h - 0.1, 0.1, 0.03), { at: put(l.x, l.lo, l.y, l.yaw).multiply(put(e * (l.w / 2 - 0.1), 0, l.d / 2 + 0.02)), per: 1.4, turn: true });
      continue;
    }
    const rough = relief.natural;
    k.add(rough ? look.wall : look.stone, chunk(l.w, h - 0.16, l.d, rough ? 0.16 : 0.07), { at: put(l.x, l.lo, l.y, l.yaw), per: rough ? 5 : 3.4 });
    k.add(rough ? look.stone : look.trim, chunk(l.w + 0.1, 0.2, l.d + 0.08, 0.06), { at: put(l.x, l.hi - 0.2, l.y, l.yaw), per: 3, tint: 0xf4ece2 });
    if (l.kind === 'hylle' && !rough) for (const e of [-1, 1]) k.add(look.stone, chunk(0.42, 0.7, 0.9, 0.08), { at: put(l.x, l.lo - 0.62, l.y, l.yaw).multiply(put(e * (l.w / 2 - 0.5), 0, -l.d / 2 + 0.5)), per: 3 });
  }
}

/** Something glimmers in a cleft too narrow for anyone. */
function hollow(k: Kit, sc: Scenery, set: TilesetId, r: Run, y: number): void {
  const x = (r.x0 + r.x1) / 2 + r.nx * 0.12, z = (r.z0 + r.z1) / 2 + r.nz * 0.12, c = LIGHT[set];
  const glow = ({ gruve: ['gruve', 'krystall'], grotte: ['grotte', 'krystall'], isen: ['isen', 'iskrystall'], skog: ['grotte', 'sopper'] } as Partial<Record<TilesetId, [string, string]>>)[set];
  if (glow) sc.add(glow[0], glow[1], put(x, y - 0.1, z, r.x0 * 7, 0.32));
  else candles(k, set, { x, y: y + 0.02, z, yaw: Math.atan2(r.nx, r.nz) }, Math.round(r.x0 * 31));
  k.lamp(x, y + 0.7, z, set === 'slagg' ? 0xff6a20 : c.second, 0.9, 6);
}

/** A wall between two heights. Rock bulges, but never into the way: it leans out over your head instead. Masonry is flat. */
function wall(k: Kit, look: Look, r: Run, len: number, y0: (t: number) => number, y1: (t: number) => number, rock = false): void {
  const tall = Math.max(y1(0) - y0(0), y1(1) - y0(1), y1(0.5) - y0(0.5));
  if (tall < 0.02) return;
  const nu = Math.max(1, Math.ceil(len / (rock ? 0.9 : 1.5))), nv = Math.max(1, Math.ceil(tall / (rock ? 1 : 1.5)));
  const a = r.a ?? [r.nx, r.nz], b = r.b ?? [r.nx, r.nz];
  k.add(look.wall, sheet(nu, nv, (u, v) => {
    const x = r.x0 + (r.x1 - r.x0) * u, z = r.z0 + (r.z1 - r.z0) * u;
    const lo = y0(u), y = lo + (Math.max(lo, y1(u)) - lo) * v;
    if (!rock) return [x, y, z];
    const rough = wobble(x * 0.33, y * 0.4, z * 0.33) * 0.8 + wobble(x * 0.9 + 9, y, z * 0.9) * 0.4, up = Math.max(0, y - lo - 2.3);
    const out = Math.min(0.02 + up * 0.35, rough - 0.95 + up * 0.22);
    return [x + (a[0] + (b[0] - a[0]) * u) * out, y, z + (a[1] + (b[1] - a[1]) * u) * out];
  }, () => [r.nx, 0, r.nz]), { per: look.wallPer, ...(r.cleft ? { tint: 0x8a8088 } : {}) });
}

/** The brink of every cove: a drop, loose stones, and what lies in it. */
function coveEdges(k: Kit, sc: Scenery, set: TilesetId, look: Look, own: Int16Array, cove: Int16Array, areas: Area[], W: number, H: number, group: THREE.Group): void {
  if (!look.pool) return;
  const tiles: { x: number; z: number; y: number }[] = [];
  const pos: number[] = [], nor: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: [number, number, number]) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); }
  };
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = cove[z * W + x]!;
    if (i < 0) continue;
    const y = areas[i]!.floor ?? 0;
    tiles.push({ x, z, y: y - 0.42 });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (own[(z + dz) * W + x + dx]! < 0) continue;
      // The face of the floor, seen from the cove.
      const ex = x + (dx > 0 ? 1 : 0), ez = z + (dz > 0 ? 1 : 0), top = y + 0.02, low = y - 1.1;
      if (dx) quad(...(dx > 0 ? [[ex, low, z], [ex, low, z + 1], [ex, top, z + 1], [ex, top, z]] : [[ex, low, z + 1], [ex, low, z], [ex, top, z], [ex, top, z + 1]]) as [number[], number[], number[], number[]], [-dx, 0, 0]);
      else quad(...(dz > 0 ? [[x + 1, low, ez], [x, low, ez], [x, top, ez], [x + 1, top, ez]] : [[x, low, ez], [x + 1, low, ez], [x + 1, top, ez], [x, top, ez]]) as [number[], number[], number[], number[]], [0, 0, -dz]);
      const s = hash(x * 3 + dx, z * 3 + dz, 11);
      const cx = x + 0.5 + dx * 0.55, cz = z + 0.5 + dz * 0.55;
      if (s < 0.62) sc.add(set, s < 0.3 ? 'stein0' : 'stein1', put(cx - dx * 0.2, y - 0.42, cz - dz * 0.2, s * 19, 0.26 + s * 0.42));
      if (s > 0.86) sc.add(set, ({ grotte: 'sopper', skog: 'bregne', isen: 'istapp', slagg: 'pigg' } as Record<string, string>)[set] ?? 'stein0', put(cx - dx * 0.5, y - 0.35, cz - dz * 0.5, s * 20, 0.4 + (1 - s) * 2));
    }
    if (look.pool === 'lava' && hash(x, z, 4) < 0.13) k.lamp(x + 0.5, y + 0.7, z + 0.5, 0xff6a1c, 0.95, 12);
    if (look.pool === 'water' && set === 'grotte' && hash(x, z, 4) < 0.05) k.lamp(x + 0.5, y + 0.6, z + 0.5, 0x3ac8d8, 0.6, 9);
  }
  if (pos.length) k.add(look.wall, geometry(pos, nor), { per: look.wallPer, clean: true });
  const pool = poolSurface(look.pool, tiles);
  if (pool) group.add(pool);
}

/** Where grass grows: thick along the edges, thin where feet have worn the path. */
function tufts(own: Int16Array, areas: Area[], W: number, H: number, busy: Set<number>, toWall: (x: number, z: number) => number, land: ((x: number, z: number) => { y: number; far: number }) | null, relief: Relief): { x: number; y: number; z: number; size: number; color: number }[] {
  const out: { x: number; y: number; z: number; size: number; color: number }[] = [];
  const greens = [0x4a8426, 0x5f9a30, 0x3f7430, 0x74a83e, 0x8a9a3c];
  for (let z = -6; z < H + 6; z++) for (let x = -6; x < W + 6; x++) {
    const i = x < 0 || z < 0 || x >= W || z >= H ? -1 : own[z * W + x]!;
    for (let q = 0; q < 3; q++) {
      const X = x + hash(x + 99, z + 99, q), Z = z + hash(x + 99, z + 99, q + 7), s = hash(x + 99, z + 99, q + 17);
      if (i >= 0) {
        if (busy.has(z * W + x) || areas[i]!.steps) continue;
        const worn = 0.42 + wobble(X * 0.11, 2, Z * 0.11) * 0.62 + wobble(X * 0.31, 7, Z * 0.31) * 0.22 + toWall(X, Z) * 0.06 - 0.12;
        if (worn > 0.5 || s > 0.75 - worn * 0.5) continue;
        out.push({ x: X, y: relief.lie(i, X, Z), z: Z, size: 0.7 + s * 0.7, color: greens[Math.floor(s * 37) % 5]! });
      } else if (land && s < 0.3) {
        const l = land(X, Z);
        if (l.far > 1.5 && l.far < 7) out.push({ x: Math.round(X), y: l.y, z: Math.round(Z), size: 1.1 + s * 2, color: greens[Math.floor(s * 37) % 5]! });
      }
    }
  }
  return out;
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
function dressWall(k: Kit, sc: Scenery, set: TilesetId, look: Look, r: Run, len: number, foot: (t: number) => number, c: number, a: Area, roofed: { kind: string; spring: number; along: 'x' | 'z' }): void {
  const dx = (r.x1 - r.x0) / len, dz = (r.z1 - r.z0) / len;
  const yaw = Math.atan2(r.nx, r.nz);
  const slope = !!a.rise;
  const spot = (d: number, out: number, up = 0) => ({ x: r.x0 + dx * d + r.nx * out, y: foot(Math.min(0.999, Math.max(0.001, d / len))) + up, z: r.z0 + dz * d + r.nz * out, yaw });
  const wallTop = roofed.kind === 'nave' ? roofed.spring * 0.94 : roofed.kind === 'vault' && roofed.along === (r.nx === 0 ? 'x' : 'z') ? roofed.spring : c;
  const bay = 6;
  const n = Math.max(1, Math.round(len / bay));
  const step = len / n;

  if (set === 'gruve') {
    if (len < 2) return;
    // Timber against the rock, lanterns between.
    for (let i = 0; i <= (n === 1 ? 0 : n); i++) {
      const d = Math.min(len - 0.4, Math.max(0.4, i * step));
      const s = spot(d, 0.12);
      const h = Math.min(c - 0.9, 7.5);
      k.add('planks', chunk(0.42, h, 0.42, 0.07), { at: put(s.x, s.y, s.z, yaw + (hash(i, len) - 0.5) * 0.08), per: 1.8, turn: true });
      sc.add('gruve', i % 2 ? 'stein0' : 'stein1', put(s.x, s.y - 0.1, s.z, i, 0.42));
      if (i < n && step > 3 && !slope) {
        const m = spot(d + step / 2, 0.14);
        k.add('planks', chunk(step, 0.34, 0.34, 0.06), { at: put(m.x, m.y + Math.min(h, 7) - 0.4, m.z, yaw), per: 2 });
        if (hash(Math.round(m.x), Math.round(m.z)) < 0.5) k.add('planks', chunk(0.22, 2.2, 0.22, 0.04), { at: put(s.x + dx * 0.8, s.y + Math.min(h, 7) - 2, s.z + dz * 0.8, yaw, 1, new THREE.Euler(0, 0, 0.75)), per: 1.4, turn: true });
      }
      if (i > 0 && i < n && i % 2 === 1) {
        const q = spot(d, 0.35, 2.6);
        sconce(k, sc, set, q);
      }
    }
    if (n === 1 && hash(Math.round(r.x0 * 3), Math.round(r.z0 * 3), 5) < 0.3) sconce(k, sc, set, spot(len / 2, 0.05, 2.6));
    if (len > 14 && c > 7) for (let i = 1; i < n; i += 4) hang(k, 'gruve_banner', spot((i + 0.5) * step, 0.55, Math.min(c - 1.2, 6.6)), 1.5);
    return;
  }

  if (look.style !== 'masonry') {
    // Rock needs no dressing: a light here and there, and a banner by the bigger rooms.
    if (len < 2.4 || slope) return;
    for (let i = 0; i < n; i++) {
      const d = (i + 0.5) * step, s = spot(d, 0.75), q = hash(Math.round(s.x * 3), Math.round(s.z * 3), 21);
      const lamp = ({ grotte: ['grotte', 'sopper', 0.8, 0xff8ad8, 1.1], skog: ['skog', 'lyktestolpe', 0.95, 0xffc070, 1], isen: ['isen', 'iskrystall', 0.75, 0x7ac8ff, 0.85], slagg: ['felles', 'fyrfat', 1, 0xff8a40, 1.1] } as const)[set as 'skog'];
      if (lamp && (len > 8 ? i % 2 === 0 : q < 0.13)) sc.prop(k, lamp as unknown as Prop, s.x, s.y, s.z, yaw + q, 1, LIGHT[set].flame);
      else if (c >= 8 && len > 3 && q > 0.93) hang(k, `${PREFIX[set]}_banner` as Surface, spot(d, 0.95, Math.min(c - 1.6, 5.6)), 1.6);
    }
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
    if ((set === 'pyramide' || set === 'hav') && wallTop > 4.5) {
      // A carved frieze all the way round, at the height of a tall man's reach.
      const m = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i < m; i++) { const s = spot(((i + 0.5) * len) / m, 0.05, 1.15); k.add(look.trim, new THREE.BoxGeometry(len / m, 1.3, 0.12).translate(0, 0.65, 0), { at: put(s.x, s.y, s.z, yaw), per: 2.6 }); }
    }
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
    if (i > 0 && i < n && (n < 4 || i % 2 === 1)) sconce(k, sc, set, spot(d, 0.33, 2.7));
  }
  if (n === 1 && len > 3) sconce(k, sc, set, spot(len / 2, 0.02, 2.7));
  for (let i = 0; i < n; i++) {
    const d = (i + 0.5) * step;
    if (step < 4 || slope) continue;
    const s = spot(d, 0);
    const even = i % 2 === 0;
    if (set === 'pyramide' || set === 'hav') {
      const p = put(s.x, s.y, s.z, s.yaw);
      if (even && wallTop >= 5.5) hang(k, `${PREFIX[set]}_banner` as Surface, { ...s, x: s.x + r.nx * 0.22, z: s.z + r.nz * 0.22, y: s.y + Math.min(wallTop - 0.9, 7) }, 1.7);
      else if (wallTop >= 4 && !even) {
        // Statues in line, or an opening to the blue outside.
        if (set === 'pyramide') sc.prop(k, ['pyramide', i % 4 === 1 ? 'statue' : 'obelisk', 0.72], s.x + r.nx * 0.95, s.y, s.z + r.nz * 0.95, s.yaw);
        else {
          const h = Math.min(4.6, wallTop - 2.4), w = h * 0.46;
          k.add('glow', new THREE.ShapeGeometry(pointed(w, h), 10), { at: p.clone().multiply(put(0, 1.9, 0.14)), tint: 0x2f9ab8 });
          k.add(look.stone, frame(w, h, 0.32, 0.3, pointed), { at: p.clone().multiply(put(0, 1.9, 0.06)), per: 4 });
          for (const o of [-0.4, 0.4]) k.add('shaft', new THREE.PlaneGeometry(w * 0.8, h * 1.7).translate(0, -h * 0.85, 0), { at: p.clone().multiply(put(o * w * 0.5, 1.9 + h * 0.95, 0.2, o * 0.5, 1, new THREE.Euler(-0.72, 0, 0))), per: 'keep', tint: 0x16404a });
          k.lamp(s.x + r.nx * 1.4, s.y + 3.4, s.z + r.nz * 1.4, 0x7ae0ff, 0.9, 12);
        }
      }
    } else if (set === 'solkloster') {
      if (wallTop >= 7.5 && even) window_(k, look, s, Math.min(6.2, wallTop - 3.6));
      else if (wallTop >= 5.5) hang(k, 'sol_banner', { ...s, x: s.x + r.nx * 0.2, z: s.z + r.nz * 0.2, y: s.y + Math.min(wallTop - 0.9, 7.6) }, 1.7);
    } else if (even) niche(k, sc, look, s, i + Math.round(s.x));
    else if (wallTop >= 5.5) hang(k, 'krypt_banner', { ...s, x: s.x + r.nx * 0.2, z: s.z + r.nz * 0.2, y: s.y + Math.min(wallTop - 0.9, 7) }, 1.6);
  }
}

/** Short names of the painted pictures. */
const PREFIX: Record<TilesetId, string> = { solkloster: 'sol', gruve: 'gruve', krypt: 'krypt', grotte: 'grotte', skog: 'skog', pyramide: 'pyr', hav: 'hav', isen: 'is', slagg: 'lava' };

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

function niche(k: Kit, sc: Scenery, look: Look, s: { x: number; y: number; z: number; yaw: number }, seed: number): void {
  const at = put(s.x, s.y + 0.8, s.z, s.yaw);
  const w = 2.3, h = 2.9;
  k.add('krypt_wall', new THREE.ShapeGeometry(pointed(w, h), 8), { at: at.clone().multiply(put(0, 0, 0.04)), per: 4, tint: 0x39404c });
  k.add(look.stone, frame(w, h, 0.34, 0.4, pointed), { at, per: 4 });
  k.add(look.stone, chunk(w + 0.9, 0.3, 0.75, 0.06), { at: at.clone().multiply(put(0, -0.3, 0.2)), per: 4 });
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  const shelf = { x: s.x + n * 0.34, y: s.y + 0.8, z: s.z + c * 0.34, yaw: s.yaw };
  if (hash(seed, 5) < 0.55) for (const e of [-0.7, 0.05, 0.72]) sc.add('krypt', 'urne', put(shelf.x + c * e, shelf.y, shelf.z - n * e, seed + e * 3, 0.42 + hash(seed, e * 10) * 0.2));
  else sc.add('felles', 'hodeskaller', put(shelf.x, shelf.y, shelf.z, shelf.yaw, 0.62));
  candles(k, 'krypt', { ...shelf, x: shelf.x + c * 0.55, z: shelf.z - n * 0.55 }, seed);
}

/** An arch (or timber frame) where one room opens into the next. */
function doorway(k: Kit, sc: Scenery, set: TilesetId, look: Look, r: Run, areas: Area[]): void {
  const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  if (len < 2.8 || len > 18) return;
  const a = areas[r.area]!, b = areas[r.other]!;
  const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2;
  const base = Math.max(areaHeight(a, mx, mz), areaHeight(b, mx, mz));
  const h = Math.min((a.ceiling ?? 5), (b.ceiling ?? 5)) - (set === 'gruve' ? 1 : 0.02);
  const yaw = Math.atan2(r.nx, r.nz);
  if (set === 'grotte') {
    for (const e of [-1, 1]) sc.add(set, 'dryppstein', put(mx, base - 0.2, mz, yaw).multiply(put(e * (len / 2 + 0.1), 0, 0, e, [1.3, 1.5, 1.3])));
    return;
  }
  if (look.style === 'open') {
    // Two old stones (or a gate of runes) mark the way on.
    for (const e of [-1, 1]) {
      const at = put(mx, base - 0.15, mz, yaw).multiply(put(e * (len / 2 + 0.2), 0, 0));
      if (set === 'isen') sc.add(set, 'soyle', at.multiply(put(0, 0, 0, 0, [2, 5.4, 2])));
      else sc.add(set, 'ruin', at.multiply(put(0, 0, 0, e > 0 ? Math.PI : 0, [1.15, 1.5, 1.2])));
    }
    if (set === 'isen') for (let i = 0; i < 3; i++) k.add('is_stone', chunk(len / 3 + 0.5, 0.75, 1, 0.09), { at: put(mx, base + 5.2, mz, yaw).multiply(put((i - 1) * (len / 3 + 0.35), 0, 0, 0, 1, new THREE.Euler(0, 0, (i - 1) * 0.02))), per: 4 });
    return;
  }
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
}

function roof(k: Kit, sc: Scenery, set: TilesetId, look: Look, a: Area, i: number, r: { kind: string; along: 'x' | 'z'; spring: number; inset: number }, at: (x: number, z: number) => number, layout: CastleLayout): void {
  const c = a.ceiling ?? 5, base = a.floor ?? 0;
  const down = (): [number, number, number] => [0, -1, 0];
  if (r.kind === 'open') return;
  if (r.kind === 'dome') {
    if (look.dome) return;
    const cx = a.x + a.w / 2, cz = a.y + a.h / 2, eye = 0.13;
    const p = (u: number, v: number): [number, number, number] => {
      const t = u * Math.PI * 2, q = eye + (1.5 - eye) * v, x = cx + Math.cos(t) * q * (a.w / 2), z = cz + Math.sin(t) * q * (a.h / 2);
      return [x, base + domeAt(a, r.spring, c, x, z), z];
    };
    k.add(look.roof, sheet(48, 12, p, (x, y, z) => [cx - x, base - y, cz - z]), { per: 5, clean: true, lift: set === 'krypt' ? 0.28 : 0.5 });
    // Ribs to the eye of the dome, and the day falling in through it.
    const ribs = 8, rx = a.w / 2, rz = a.h / 2;
    for (let j = 0; j < ribs; j++) {
      const t = ((j + 0.5) / ribs) * Math.PI * 2;
      const line = Array.from({ length: 9 }, (_, i) => { const q = eye + (1.02 - eye) * (i / 8), x = cx + Math.cos(t) * q * rx, z = cz + Math.sin(t) * q * rz; return new THREE.Vector3(x, base + domeAt(a, r.spring, c, x, z) - 0.12, z); });
      k.add(look.stone, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 14, 0.2, 5), { per: 3, clean: true });
    }
    const ring = new THREE.TorusGeometry(1, 0.32, 6, 32).rotateX(Math.PI / 2).scale(rx * eye, 1, rz * eye), top = base + domeAt(a, r.spring, c, cx + rx * eye, cz);
    k.add(look.stone, ring, { at: put(cx, top, cz), per: 3, clean: true });
    k.add(look.stone, new THREE.TorusGeometry(1, 0.22, 5, 48).rotateX(Math.PI / 2).scale(rx * 0.99, 1, rz * 0.99), { at: put(cx, base + r.spring, cz), per: 3, clean: true });
    k.add('glow', new THREE.CircleGeometry(1, 24).rotateX(Math.PI / 2).scale(rx * eye, 1, rz * eye), { at: put(cx, top + 0.1, cz), tint: set === 'krypt' ? 0x3a6a5c : set === 'pyramide' ? 0xffd890 : 0xcfe0ff });
    for (const q of [0, 1.05, 2.1]) k.add('shaft', new THREE.PlaneGeometry(rx * eye * 2.2, c + 1).translate(0, -(c + 1) / 2, 0), { at: put(cx, top, cz, q), per: 'keep', tint: set === 'krypt' ? 0x10281f : 0x2e2a20 });
    k.lamp(cx, top - 2.5, cz, set === 'krypt' ? 0x8dffc0 : 0xffeccc, 1.5, Math.max(18, rx * 1.3));
    return;
  }
  if (r.kind === 'cave') {
    // Hanging rock, tile by tile so oddly shaped rooms close too.
    const h = (x: number, z: number) => areaHeight(a, x, z) + c + wobble(x * 0.22, 3, z * 0.22) * 1.1 + wobble(x * 0.7, 8, z * 0.7) * 0.45 + 0.25;
    const pos: number[] = [], nor: number[] = [];
    // (The coves beside the room lie under the same roof.)
    for (let z = a.y - 3; z < a.y + a.h + 3; z++) for (let x = a.x - 3; x < a.x + a.w + 3; x++) {
      if (at(x, z) !== i) continue;
      const n = (px: number, pz: number) => new THREE.Vector3(h(px + 0.3, pz) - h(px - 0.3, pz), -0.6, h(px, pz + 0.3) - h(px, pz - 0.3)).normalize();
      for (const [dx, dz] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]] as const) {
        pos.push(x + dx, h(x + dx, z + dz), z + dz);
        const q = n(x + dx, z + dz);
        nor.push(q.x, q.y, q.z);
      }
    }
    if (pos.length) k.add(look.roof, geometry(pos, nor), { per: 7, clean: true, tint: 0xc8c0c4, lift: set === 'slagg' ? 0.2 : 0.13 });
    if (!a.rise) for (let j = 0; j < (a.w * a.h) / 45; j++) {
      const x = a.x + 1 + hash(i, j) * (a.w - 2), z = a.y + 1 + hash(i, j, 1) * (a.h - 2);
      if (at(Math.floor(x), Math.floor(z)) !== i) continue;
      const l = (0.5 + hash(i, j, 2) * 0.9) * Math.min(1, (c - 3) / 6);
      const spike = set === 'slagg' ? 'pigg' : 'dryppstein';
      sc.add(set, spike, put(x, h(x, z) + 0.35, z, j, [l * 1.1, l * 1.25, l * 1.1], new THREE.Euler(Math.PI, 0, 0)));
      if (set === 'slagg' && hash(i, j, 3) < 0.3) sc.add('slagg', 'kjetting', put(x + 1, h(x + 1, z) - 2.5, z + 1, j, 1.1));
    }
    return;
  }
  if (r.kind === 'flat') {
    const pos: number[] = [], nor: number[] = [];
    for (let z = a.y - 2; z < a.y + a.h + 2; z++) for (let x = a.x - 2; x < a.x + a.w + 2; x++) {
      if (at(x, z) !== i) continue;
      for (const [dx, dz] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]] as const) {
        pos.push(x + dx, areaHeight(a, x + dx, z + dz) + c, z + dz);
        nor.push(0, -1, 0);
      }
    }
    // (Wound to face down.)
    for (let t = 0; t < pos.length; t += 9) if (new THREE.Vector3(pos[t + 3]! - pos[t]!, 0, pos[t + 5]! - pos[t + 2]!).cross(new THREE.Vector3(pos[t + 6]! - pos[t]!, 0, pos[t + 8]! - pos[t + 2]!)).y > 0) for (let q = 0; q < 3; q++) [pos[t + 3 + q], pos[t + 6 + q]] = [pos[t + 6 + q]!, pos[t + 3 + q]!];
    if (pos.length) k.add(look.boards, geometry(pos, nor), { per: look.boards === 'planks' ? 3 : 5, clean: true, turn: r.along === 'x', lift: 0.2 });
    // Beams or stone ribs across.
    const long = r.along === 'z' ? a.h : a.w, short = r.along === 'z' ? a.w : a.h;
    const n = Math.max(1, Math.round(long / 3.4));
    for (let j = 0; j < n; j++) {
      const t = ((j + 0.5) / n) * long;
      const x = r.along === 'z' ? a.x + a.w / 2 : a.x + t, z = r.along === 'z' ? a.y + t : a.y + a.h / 2;
      if (at(Math.floor(x), Math.floor(z)) !== i) continue;
      const y = areaHeight(a, x, z) + c;
      k.add(look.boards === 'planks' ? 'planks' : look.stone, chunk(short, 0.42, 0.5, 0.07), { at: put(x, y - 0.4, z, r.along === 'z' ? 0 : Math.PI / 2), per: look.boards === 'planks' ? 2.2 : 4, clean: true });
      for (const e of [-1, 1]) k.add(look.boards === 'planks' ? 'planks' : look.stone, chunk(0.4, 1.5, 0.4, 0.06), { at: put(x, y - 1.4, z, r.along === 'z' ? 0 : Math.PI / 2).multiply(put(e * (short / 2 - 0.45), 0, 0, 0, 1, new THREE.Euler(0, 0, e * -0.7))), per: 2, turn: true, clean: true });
    }
    return;
  }
  // A vault along the room; `nave` leaves flat aisles behind the pillars.
  const wide = r.along === 'z' ? a.w : a.h, long = r.along === 'z' ? a.h : a.w;
  const half = wide / 2 - r.inset;
  const p = (across: number, y: number, along: number): [number, number, number] => (r.along === 'z' ? [a.x + across, base + y, a.y + along] : [a.x + along, base + y, a.y + across]);
  const mid = wide / 2;
  // Under the sea the great roofs have fallen in; the arches still stand.
  const fallen = !!look.dome;
  if (!fallen) k.add(look.roof, sheet(18, Math.max(1, Math.round(long / 2)), (u, v) => {
    const t = Math.cos(Math.PI * (1 - u));
    return p(mid + t * half, r.spring + (c - r.spring) * arc(Math.abs(t), set), v * long);
  }, (x, y, z) => { const o = p(mid, r.spring, 0); return r.along === 'z' ? [o[0] - x, o[1] - y - 0.5, 0] : [0, o[1] - y - 0.5, o[2] - z]; }), { per: 5, clean: true, lift: set === 'krypt' ? 0.28 : 0.5 });
  const ribs = Math.max(1, Math.round(long / 6));
  for (let j = 0; j <= ribs; j++) {
    if (fallen && hash(i, j, 9) < 0.35 && j > 0 && j < ribs) continue;
    const along = Math.min(long - 0.3, Math.max(0.3, (j / ribs) * long));
    for (let q = 0; q < 14; q++) {
      const t0 = Math.cos(Math.PI * (1 - q / 14)), t1 = Math.cos(Math.PI * (1 - (q + 1) / 14));
      const y0 = r.spring + (c - r.spring) * arc(Math.abs(t0), set), y1 = r.spring + (c - r.spring) * arc(Math.abs(t1), set);
      const [x, y, z] = p(mid + ((t0 + t1) / 2) * half, (y0 + y1) / 2, along);
      const l = Math.hypot((t1 - t0) * half, y1 - y0);
      k.add(look.stone, chunk(l + 0.08, 0.46, 0.6, 0.07), { at: put(x, y - 0.32, z, r.along === 'z' ? 0 : -Math.PI / 2, 1, new THREE.Euler(0, 0, Math.atan2(y1 - y0, (t1 - t0) * half))), per: 3, clean: true });
    }
  }
  if (!fallen && set !== 'pyramide') for (let j = 0; j < long; j += 3) {
    const [x, y, z] = p(mid, c - 0.5, Math.min(long, j + 1.5));
    k.add(look.stone, chunk(0.6, 0.36, Math.min(3, long - j), 0.07), { at: put(x, y, z, r.along === 'z' ? 0 : Math.PI / 2), per: 3, clean: true });
  }
  if (r.kind !== 'nave') return;
  // Aisles and the arcade that carries the vault.
  const low = r.spring * 0.94;
  for (const side of [0, 1]) {
    const from = side ? wide - r.inset : 0;
    k.add(look.boards, sheet(Math.max(1, Math.round(r.inset / 2)), Math.round(long / 2), (u, v) => p(from + u * r.inset, low, v * long), down), { per: look.boards === 'planks' ? 3 : 5, clean: true, turn: r.along === 'x' });
    const beams = Math.round(long / 3);
    for (let j = 0; j < beams; j++) {
      const [x, y, z] = p(from + r.inset / 2, low - 0.4, ((j + 0.5) / beams) * long);
      k.add(look.boards === 'planks' ? 'planks' : look.stone, chunk(r.inset, 0.4, 0.42, 0.06), { at: put(x, y, z, r.along === 'z' ? 0 : Math.PI / 2), per: 2, clean: true });
    }
    const line = side ? wide - r.inset : r.inset;
    const spots = (layout.pillars ?? []).filter((q) => at(q.x, q.y) === i && Math.abs((r.along === 'z' ? q.x - a.x : q.y - a.y) + 1 - line) < 1.6).map((q) => (r.along === 'z' ? q.y - a.y : q.x - a.x) + 1).sort((m, n) => m - n);
    // The legs stand inside the pillars, so slender columns need slender legs.
    const leg = set === 'pyramide' || set === 'hav' ? 0.5 : 1;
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
      const z0 = Math.max(0, stops[j]! + leg), z1 = Math.min(long, stops[j + 1]! - leg);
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
    const g = new THREE.ExtrudeGeometry(shape, { depth: leg < 1 ? 0.9 : 1.1, bevelEnabled: false }).translate(0, 0, leg < 1 ? 0.1 : 0);
    const [ox, oy, oz] = p(line, 0, 0);
    const m = r.along === 'z' ? put(ox + 0.55, oy, oz, -Math.PI / 2) : put(ox, oy, oz - 0.55, 0);
    k.add(look.wall, g, { at: m, per: look.wallPer });
  }
}

function pillar(k: Kit, sc: Scenery, set: TilesetId, look: Look, x: number, z: number, y: number, h: number): void {
  if (set === 'pyramide' || set === 'hav' || set === 'isen' || set === 'slagg') {
    const w = set === 'isen' || set === 'slagg' ? 2.9 : 3.3;
    sc.add(set, 'soyle', put(x, y, z, hash(x, z) * 6, [w, h, w]));
    if (set === 'pyramide' || set === 'slagg') for (const e of [-1, 1]) sconce(k, sc, set, { x: x + e * 0.72, y: y + 2.7, z, yaw: (e * Math.PI) / 2 });
    else k.lamp(x + 1.6, y + 3, z, LIGHT[set].lamp, 0.55, 9);
    return;
  }
  if (set === 'skog') {
    // One of the old ones: its trunk carries the wood.
    sc.add('skog', 'eik', put(x, y - 0.25, z, hash(x, z) * 6, [1.45, 1.35, 1.45]));
    return;
  }
  if (look.style === 'cave') {
    // A stump of rock left standing, banded with timber.
    const g = lathe([[1.45, 0], [1.15, h * 0.2], [1, h * 0.5], [1.25, h * 0.8], [1.9, h + 0.6]], 11);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const q = 1 + wobble(p.getX(i) * 1.3 + x, p.getY(i) * 0.6, p.getZ(i) * 1.3 + z) * 0.2; p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); }
    g.computeVertexNormals();
    k.add(look.wall, g, { at: put(x, y, z), per: 6 });
    if (set === 'grotte') {
      for (let i = 0; i < 4; i++) sc.prop(k, ['grotte', i % 2 ? 'sopper' : 'bregne', 0.6, i === 1 ? 0xb070ff : undefined, 0.6], x + Math.cos(i * 1.7) * 1.35, y, z + Math.sin(i * 1.7) * 1.35, i);
      return;
    }
    sconce(k, sc, set, { x: x + 1.05, y: y + 2.6, z, yaw: Math.PI / 2 });
    sconce(k, sc, set, { x: x - 1.05, y: y + 2.6, z, yaw: -Math.PI / 2 });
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
  for (const e of [-1, 1]) sconce(k, sc, set, { x: x + e * 0.98, y: y + 2.7, z, yaw: (e * Math.PI) / 2 });
}

/** Rails and a parked cart, plank walks and props in the middle of the bigger caves. */
function mineWorks(k: Kit, sc: Scenery, look: Look, a: Area, i: number, at: (x: number, z: number) => number, relief: Relief): void {
  const along = a.rise ? (a.up === 'N' || a.up === 'S' ? 'z' : 'x') : a.h >= a.w ? 'z' : 'x';
  const long = along === 'z' ? a.h : a.w, short = along === 'z' ? a.w : a.h;
  if (short < 5 || long < 8) return;
  if (a.rise && a.steps) return;
  const spot = (t: number, off: number) => (along === 'z' ? { x: a.x + a.w / 2 + off, z: a.y + t } : { x: a.x + t, z: a.y + a.h / 2 + off });
  const yaw = along === 'z' ? 0 : Math.PI / 2;
  const tilt = (t: number) => { const p = spot(t - 0.4, 0), q = spot(t + 0.4, 0); return Math.atan2(relief.lie(i, q.x, q.z) - relief.lie(i, p.x, p.z), 0.8) * (along === 'z' ? -1 : 1); };
  for (let t = 0.4; t < long; t += 0.8) {
    const s = spot(t, 0);
    if (at(Math.floor(s.x), Math.floor(s.z)) !== i) continue;
    const y = relief.lie(i, s.x, s.z);
    const e = along === 'z' ? new THREE.Euler(tilt(t), 0, 0) : new THREE.Euler(tilt(t) * -1, 0, 0);
    k.add('planks', chunk(1.9, 0.1, 0.24, 0.03), { at: put(s.x, y - 0.02, s.z, yaw + (hash(i, t * 10) - 0.5) * 0.08, 1, e), per: 1.5 });
    for (const o of [-0.62, 0.62]) { const q = spot(t, o); k.add('m_metal', chunk(0.09, 0.12, 0.82, 0.02), { at: put(q.x, y + 0.07, q.z, yaw, 1, e), tint: 0x8a7f86, per: 1 }); }
  }
  void look;
}

/** Painted fire: tongues that lick upwards in three clear bands of colour, with a soft glow round them. */
function flames(k: Kit): THREE.Group {
  const group = new THREE.Group();
  const kinds = new Map<string, typeof k.flames>();
  for (const f of k.flames) { const id = `${f.size.toFixed(2)}/${f.color}`; kinds.set(id, [...(kinds.get(id) ?? []), f]); }
  for (const list of kinds.values()) {
    const { size, color } = list[0]!;
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((f) => [f.x, f.y, f.z]), 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: worldTime, uSize: { value: size }, uHigh: { value: 400 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
      vertexShader: `
uniform float uSize;
uniform float uHigh;
varying float vSeed;
varying float vFar;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * 1.25 * uHigh * projectionMatrix[1][1] / max(0.2, -mv.z);
  vSeed = fract(position.x * 0.713 + position.z * 0.377);
  vFar = 1.0 - smoothstep(55.0, 110.0, -mv.z);
}`,
      fragmentShader: `
uniform vec3 uColor;
uniform float uTime;
varying float vSeed;
varying float vFar;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float y = -p.y + 0.12, t = uTime * 1.5 + vSeed * 40.0;
  float up = clamp((y + 0.5) / 1.35, 0.0, 1.0);
  float sway = (n(vec2(p.x * 2.2 + vSeed * 9.0, y * 1.8 - t * 1.6)) - 0.5) * 0.62 * up + (n(vec2(t * 0.8, vSeed * 30.0)) - 0.5) * 0.24 * up;
  float x = p.x + sway;
  // Fat at the foot, split into tongues at the top.
  float wide = 0.36 * smoothstep(-0.52, -0.3, y) * pow(1.0 - up, 0.62);
  float tongue = n(vec2(x * 7.0 + vSeed * 20.0, y * 2.6 - t * 2.4));
  float d = 1.0 - abs(x) / max(0.001, wide) - tongue * up * 1.15;
  float edge = smoothstep(0.0, 0.06, d), mid = smoothstep(0.26, 0.34, d), core = smoothstep(0.56, 0.68, d - up * 0.35);
  vec3 c = uColor * uColor * vec3(1.0, 0.62, 0.62) * 0.75 * edge;
  c = mix(c, uColor * 0.95, mid);
  c = mix(c, mix(uColor, vec3(1.0), 0.55) * 1.12, core);
  float halo = pow(max(0.0, 1.0 - length(p * vec2(1.0, 0.9) + vec2(0.0, 0.05))), 2.6);
  c += uColor * halo * 0.3;
  gl_FragColor = vec4(c * vFar, 1.0);
  #include <colorspace_fragment>
}`,
    });
    const p = new THREE.Points(geo, m);
    const buffer = new THREE.Vector2();
    p.onBeforeRender = (r) => {
      m.uniforms.uHigh!.value = r.getDrawingBufferSize(buffer).y / 2;
    };
    group.add(p);
  }
  return group;
}
