// Turns a Castle (rooms on a macro grid) into one tile map the simulation
// can walk on, and checks that the castle is playable.

import { CELL_TILES, DOOR_TILES, ROOM_TEMPLATES, type Side } from './rooms';
import type { Castle, MonsterId, Rotation, TilePos, TrapId } from './types';

export const CASTLE_CELLS = 6;
export const MAP_TILES = CASTLE_CELLS * CELL_TILES;

export const enum Tile {
  Floor = 0,
  Wall = 1,
  Pillar = 2,
  Vault = 3,
}

export interface MonsterSpawn {
  placementId: string;
  type: MonsterId;
  /** Centre of the tile, in tile units. */
  pos: { x: number; y: number };
}

export interface TrapSpawn {
  placementId: string;
  type: TrapId;
  tile: TilePos;
}

export interface CastleMap {
  width: number;
  height: number;
  tiles: Uint8Array;
  /** Room index per tile, -1 outside rooms. */
  roomOf: Int16Array;
  heroStart: { x: number; y: number };
  vault: { x: number; y: number };
  monsters: MonsterSpawn[];
  traps: TrapSpawn[];
  /** Pairs of room indices joined by a door. */
  links: [number, number][];
  errors: string[];
}

const SIDE_ORDER: Side[] = ['N', 'E', 'S', 'W'];
const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };
const SIDE_STEP: Record<Side, TilePos> = { N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, E: { x: 1, y: 0 }, W: { x: -1, y: 0 } };

function quarterTurns(rotation: Rotation): number {
  return rotation / 90;
}

/** Rotates a side clockwise by the room's rotation. */
export function rotateSide(side: Side, rotation: Rotation): Side {
  const i = SIDE_ORDER.indexOf(side);
  return SIDE_ORDER[(i + quarterTurns(rotation)) % 4] as Side;
}

/** Rotates a local tile position clockwise inside a cell. */
export function rotateLocal(pos: TilePos, rotation: Rotation): TilePos {
  let { x, y } = pos;
  const max = CELL_TILES - 1;
  for (let i = 0; i < quarterTurns(rotation); i++) {
    const nx = max - y;
    const ny = x;
    x = nx;
    y = ny;
  }
  return { x, y };
}

function charToTile(ch: string): Tile {
  switch (ch) {
    case '#':
      return Tile.Wall;
    case 'o':
      return Tile.Pillar;
    case 'T':
      return Tile.Vault;
    default:
      return Tile.Floor;
  }
}

/** Local edge tiles of a door on a given (already rotated) side. */
function doorEdgeTiles(side: Side): TilePos[] {
  const max = CELL_TILES - 1;
  return DOOR_TILES.map((d) => {
    switch (side) {
      case 'N':
        return { x: d, y: 0 };
      case 'S':
        return { x: d, y: max };
      case 'W':
        return { x: 0, y: d };
      case 'E':
        return { x: max, y: d };
    }
  });
}

export function buildCastleMap(castle: Castle): CastleMap {
  const width = MAP_TILES;
  const height = MAP_TILES;
  const tiles = new Uint8Array(width * height).fill(Tile.Wall);
  const roomOf = new Int16Array(width * height).fill(-1);
  const errors: string[] = [];
  const monsters: MonsterSpawn[] = [];
  const traps: TrapSpawn[] = [];
  const links: [number, number][] = [];
  let heroStart: { x: number; y: number } | null = null;
  let vault: { x: number; y: number } | null = null;

  const idx = (x: number, y: number) => y * width + x;
  const cellToRoom = new Map<string, number>();
  const roomDoors: Side[][] = [];
  const validRoom: boolean[] = [];

  // 1. Stamp each rotated room into the map.
  castle.rooms.forEach((room, r) => {
    const template = ROOM_TEMPLATES[room.template];
    const { x: cx, y: cy } = room.cell;
    if (cx < 0 || cy < 0 || cx >= CASTLE_CELLS || cy >= CASTLE_CELLS) {
      errors.push(`Rom ${room.id} ligger utenfor rutenettet.`);
      roomDoors.push([]);
      validRoom.push(false);
      return;
    }
    const key = `${cx},${cy}`;
    if (cellToRoom.has(key)) {
      errors.push(`Rom ${room.id} overlapper et annet rom.`);
      roomDoors.push([]);
      validRoom.push(false);
      return;
    }
    cellToRoom.set(key, r);
    validRoom.push(true);
    roomDoors.push(template.doors.map((s) => rotateSide(s, room.rotation)));

    for (let ly = 0; ly < CELL_TILES; ly++) {
      const row = template.rows[ly] ?? '';
      for (let lx = 0; lx < CELL_TILES; lx++) {
        const ch = row[lx] ?? '#';
        const p = rotateLocal({ x: lx, y: ly }, room.rotation);
        const wx = cx * CELL_TILES + p.x;
        const wy = cy * CELL_TILES + p.y;
        tiles[idx(wx, wy)] = charToTile(ch);
        roomOf[idx(wx, wy)] = r;
        if (ch === 'S') {
          if (heroStart) errors.push('Slottet har mer enn én inngang.');
          heroStart = { x: wx + 0.5, y: wy + 0.5 };
        }
        if (ch === 'T') {
          if (vault) errors.push('Slottet har mer enn ett skattkammer.');
          vault = { x: wx + 0.5, y: wy + 0.5 };
        }
      }
    }
  });

  // 2. Open doors where two neighbouring rooms both have a door facing each other.
  castle.rooms.forEach((room, r) => {
    for (const side of roomDoors[r] ?? []) {
      const step = SIDE_STEP[side];
      const other = cellToRoom.get(`${room.cell.x + step.x},${room.cell.y + step.y}`);
      if (other === undefined) continue;
      if (!(roomDoors[other] ?? []).includes(OPPOSITE[side])) continue;
      if (r < other) links.push([r, other]);
      for (const t of doorEdgeTiles(side)) {
        tiles[idx(room.cell.x * CELL_TILES + t.x, room.cell.y * CELL_TILES + t.y)] = Tile.Floor;
      }
    }
  });

  // 3. Placements.
  castle.rooms.forEach((room, r) => {
    if (!validRoom[r]) return;
    for (const pl of room.placements) {
      const p = rotateLocal(pl.tile, room.rotation);
      const wx = room.cell.x * CELL_TILES + p.x;
      const wy = room.cell.y * CELL_TILES + p.y;
      if (tiles[idx(wx, wy)] !== Tile.Floor) {
        errors.push(`${pl.id} står på en vegg i rom ${room.id}.`);
        continue;
      }
      if (pl.kind === 'monster') {
        monsters.push({ placementId: pl.id, type: pl.type, pos: { x: wx + 0.5, y: wy + 0.5 } });
      } else {
        traps.push({ placementId: pl.id, type: pl.type, tile: { x: wx, y: wy } });
      }
    }
  });

  if (!heroStart) errors.push('Slottet mangler en inngang.');
  if (!vault) errors.push('Slottet mangler et skattkammer.');

  // 4. Every room must be reachable from the entrance through doors.
  const entranceRoom = castle.rooms.findIndex((rm) => rm.template === 'entrance');
  if (entranceRoom >= 0) {
    const seen = new Set<number>([entranceRoom]);
    const queue = [entranceRoom];
    while (queue.length > 0) {
      const cur = queue.shift() as number;
      for (const [a, b] of links) {
        const next = a === cur ? b : b === cur ? a : -1;
        if (next >= 0 && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    castle.rooms.forEach((rm, i) => {
      if (!seen.has(i)) errors.push(`Rom ${rm.id} er ikke koblet til inngangen.`);
    });
  }

  // 5. The vault must be reachable on foot from the hero's start.
  const start = heroStart as { x: number; y: number } | null;
  const goal = vault as { x: number; y: number } | null;
  if (start && goal) {
    const dist = floodDistances(tiles, width, height, Math.floor(start.x), Math.floor(start.y));
    const gx = Math.floor(goal.x);
    const gy = Math.floor(goal.y);
    const reachable = [
      [gx + 1, gy],
      [gx - 1, gy],
      [gx, gy + 1],
      [gx, gy - 1],
    ].some(([x, y]) => (dist[idx(x as number, y as number)] ?? -1) >= 0);
    if (!reachable) errors.push('Det finnes ingen vei fra inngangen til skattkammeret.');
  }

  return {
    width,
    height,
    tiles,
    roomOf,
    heroStart: start ?? { x: 0.5, y: 0.5 },
    vault: goal ?? { x: 0.5, y: 0.5 },
    monsters,
    traps,
    links,
    errors,
  };
}

export function isWalkable(tile: number | undefined): boolean {
  return tile === Tile.Floor;
}

/**
 * Breadth-first distances (in steps) from a tile to every walkable tile.
 * Unreachable tiles get -1. Used for validity checks, monster chasing and the bot.
 */
export function floodDistances(tiles: Uint8Array, width: number, height: number, sx: number, sy: number): Int32Array {
  const dist = new Int32Array(width * height).fill(-1);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return dist;
  if (!isWalkable(tiles[sy * width + sx])) return dist;
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * width + sx;
  dist[sy * width + sx] = 0;
  while (head < tail) {
    const cur = queue[head++] as number;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const d = (dist[cur] as number) + 1;
    if (cx + 1 < width) visit(cur + 1);
    if (cx > 0) visit(cur - 1);
    if (cy + 1 < height) visit(cur + width);
    if (cy > 0) visit(cur - width);
    function visit(n: number) {
      if (dist[n] === -1 && isWalkable(tiles[n])) {
        dist[n] = d;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}
