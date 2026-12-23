// Turns a Castle (rooms on a macro grid) into one tile map the simulation
// can walk on, and checks that the castle is playable.

import { CELL_TILES, DOOR_DEPTH, DOOR_OFFSETS, ROOM_SCALE, ROOM_TEMPLATES, type DoorDef, type RoomTemplate, type Side } from './rooms';
import { railingTiles } from './dungeon/height';
import { reliefOf, toEdge } from './dungeon/relief';
import type { MobId } from './mobs';
import { FLOORS, isBossId, type Castle, type MonsterId, type Rotation, type TilePos, type TrapId } from './types';

export const CASTLE_CELLS = 6;
export const MAP_TILES = CASTLE_CELLS * CELL_TILES;
/**
 * Floors are laid side by side in the simulation, far enough apart that you
 * never see one from another (the renderer shows one floor at a time).
 */
export const FLOOR_STRIDE_CELLS = CASTLE_CELLS + 5;
export const FLOOR_STRIDE = FLOOR_STRIDE_CELLS * CELL_TILES;

export const enum Tile {
  Floor = 0,
  Wall = 1,
  Pillar = 2,
  Vault = 3,
  Pit = 4,
  Table = 5,
  /** Stair steps: you can't walk on them (take the top step), but you can see over them. */
  Stair = 6,
  /** A secret door: looks like a cracked wall until someone pushes on it. */
  Secret = 7,
}

/** Tiles you can walk on. */
export function tileWalkable(t: number | undefined): boolean {
  return t === Tile.Floor;
}

/** Tiles you can see and shoot across. */
export function tileTransparent(t: number | undefined): boolean {
  return t === Tile.Floor || t === Tile.Pit || t === Tile.Table || t === Tile.Stair;
}

export interface MonsterSpawn {
  placementId: string;
  type: MonsterId;
  elite: boolean;
  /** Room index the monster was placed in. */
  room: number;
  /** Centre of the tile, in tile units. */
  pos: { x: number; y: number };
  skin?: MobId;
  aggro?: number;
  group?: string;
}

export interface TrapSpawn {
  placementId: string;
  type: TrapId;
  tile: TilePos;
  /** World direction the trap faces, after room rotation. */
  dir: TilePos;
  hidden?: boolean;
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
  /** The final boss room (-1 if none), its doorway tiles (the gate) and how deep you must go before the boss wakes. */
  bossRoom: number;
  bossGate: TilePos[];
  bossAggroDepth: number;
  /** Every door of every room; `open` when it meets a door of the next room. For the editor. */
  doors: { room: number; side: Side; tiles: TilePos[]; open: boolean }[];
  /** The floors in this map and where each starts (tile x). */
  floors: { floor: number; x0: number }[];
  /** Stair mouths: walking onto `tile` takes you to `to` on the other floor. */
  portals: { tile: number; to: { x: number; y: number }; from: number; toFloor: number }[];
  /** For path finding: tile → tiles one step away through the stairs, and back. */
  jumps: Map<number, number[]>;
  jumpsBack: Map<number, number[]>;
  /** Stairs to draw: the steps, the mouth and which way they go. */
  stairs: { room: number; floor: number; kind: 'spiral' | 'straight'; descends: boolean; mouth: { x: number; y: number }; steps: TilePos[] }[];
  /** Secret doors (closed at the start of a raid). */
  secretDoors: { tiles: TilePos[]; rooms: [number, number]; alongX: boolean }[];
  errors: string[];
}

/** The floor a tile x lies on (or the nearest one). */
export function floorAt(map: Pick<CastleMap, 'floors'>, x: number): { floor: number; x0: number } {
  let best = map.floors[0] ?? { floor: 0, x0: 0 };
  for (const f of map.floors) if (x >= f.x0) best = f;
  return best;
}

/** Where a floor starts in the map (tile x), or null if the map has no such floor. */
export function floorOrigin(map: Pick<CastleMap, 'floors'>, floor: number): number | null {
  return map.floors.find((f) => f.floor === floor)?.x0 ?? null;
}

const SIDE_ORDER: Side[] = ['N', 'E', 'S', 'W'];
const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };
export const SIDE_STEP: Record<Side, TilePos> = { N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, E: { x: 1, y: 0 }, W: { x: -1, y: 0 } };

/** Rotates a side clockwise by a rotation. */
export function rotateSide(side: Side, rotation: Rotation): Side {
  return SIDE_ORDER[(SIDE_ORDER.indexOf(side) + rotation / 90) % 4] as Side;
}

/**
 * Rotates a tile position clockwise inside a w × h grid (w, h before rotation).
 * Defaults to one square cell.
 */
export function rotateLocal(pos: TilePos, rotation: Rotation, w = CELL_TILES, h = CELL_TILES): TilePos {
  let { x, y } = pos;
  let cw = w;
  let ch = h;
  for (let i = 0; i < rotation / 90; i++) {
    const nx = ch - 1 - y;
    const ny = x;
    x = nx;
    y = ny;
    [cw, ch] = [ch, cw];
  }
  return { x, y };
}

/** Size in cells of a template after rotation. */
export function rotatedCells(t: RoomTemplate, rotation: Rotation): { w: number; h: number } {
  return rotation === 90 || rotation === 270 ? { w: t.cellsH, h: t.cellsW } : { w: t.cellsW, h: t.cellsH };
}

function charToTile(ch: string): Tile {
  switch (ch) {
    case '#':
      return Tile.Wall;
    case 'o':
      return Tile.Pillar;
    case 'T':
      return Tile.Vault;
    case '~':
      return Tile.Pit;
    case 't':
      return Tile.Table;
    case '=':
      return Tile.Stair;
    default:
      return Tile.Floor;
  }
}

/** Local tiles of a doorway, before rotation: the edge row first, then the rows behind it. */
function doorTiles(t: RoomTemplate, door: DoorDef): TilePos[] {
  const w = t.cellsW * CELL_TILES;
  const h = t.cellsH * CELL_TILES;
  const base = door.seg * CELL_TILES;
  const out: TilePos[] = [];
  for (let k = 0; k < DOOR_DEPTH; k++) {
    for (const o of DOOR_OFFSETS) {
      switch (door.side) {
        case 'N':
          out.push({ x: base + o, y: k });
          break;
        case 'S':
          out.push({ x: base + o, y: h - 1 - k });
          break;
        case 'W':
          out.push({ x: k, y: base + o });
          break;
        case 'E':
          out.push({ x: w - 1 - k, y: base + o });
          break;
      }
    }
  }
  return out;
}

/** Index of the middle edge tile in a doorway's tile list. */
export const DOOR_MID_INDEX = Math.floor(DOOR_OFFSETS.length / 2);

/**
 * Castles saved before rooms grew (schema 1) have placements on the 13-tile
 * design grid: move them to the game grid. Validations from then are stale
 * (see validationState), but kept so ids and history survive.
 */
export function migrateCastle(c: Castle): Castle {
  if (c.schemaVersion === 3) return c;
  // v1 → v2: rooms doubled in size.
  const v2: Castle =
    c.schemaVersion === 2
      ? c
      : { ...c, rooms: c.rooms.map((r) => ({ ...r, placements: r.placements.map((p) => ({ ...p, tile: { x: p.tile.x * ROOM_SCALE, y: p.tile.y * ROOM_SCALE } })) })) };
  // v2 → v3: rooms became compact chambers and corridors; anything now inside
  // the rock moves to the nearest free floor tile of its room (or goes back in the bag).
  return { ...v2, schemaVersion: 3, rooms: v2.rooms.map((r) => ({ ...r, placements: settlePlacements(r.template, r.placements) })) };
}

/** Moves placements off walls onto the nearest free floor tile of the template. */
function settlePlacements<P extends { tile: TilePos }>(templateId: string, placements: readonly P[]): P[] {
  const t = ROOM_TEMPLATES[templateId as keyof typeof ROOM_TEMPLATES];
  if (!t) return [...placements];
  const floor = (x: number, y: number) => (t.rows[y]?.[x] ?? '#') === '.';
  const used = new Set<string>();
  const out: P[] = [];
  for (const p of placements) {
    let best: TilePos | null = null;
    for (let r = 0; r <= 12 && !best; r++) {
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = p.tile.x + dx;
          const y = p.tile.y + dy;
          if (!floor(x, y) || used.has(`${x},${y}`)) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD) {
            bestD = d2;
            best = { x, y };
          }
        }
      }
    }
    if (!best) continue;
    used.add(`${best.x},${best.y}`);
    out.push({ ...p, tile: best });
  }
  return out;
}

interface DoorRecord {
  room: number;
  side: Side;
  tiles: TilePos[];
  open?: boolean;
}

function roomLabel(template: string): string {
  return ROOM_TEMPLATES[template as keyof typeof ROOM_TEMPLATES]?.name ?? 'Et rom';
}

export function buildCastleMap(input: Castle, opts: { floors?: readonly number[] } = {}): CastleMap {
  const castle = migrateCastle(input);
  const errors: string[] = [];
  const floorOfRoom = (r: { floor?: number }) => r.floor ?? 0;

  // Which floors the castle uses (stairs reach one floor further).
  const used = new Set<number>([0, ...(opts.floors ?? [])]);
  for (const room of castle.rooms) {
    const t = ROOM_TEMPLATES[room.template];
    used.add(floorOfRoom(room));
    if (t?.stairs) used.add(floorOfRoom(room) + t.stairs.dir);
  }
  const floorList = [...used].filter((f) => (FLOORS as readonly number[]).includes(f)).sort((a, b) => a - b);
  const minFloor = floorList[0] as number;
  const floors = floorList.map((f) => ({ floor: f, x0: (f - minFloor) * FLOOR_STRIDE }));
  const origin = (f: number) => (f - minFloor) * FLOOR_STRIDE;
  const width = (floorList[floorList.length - 1]! - minFloor) * FLOOR_STRIDE + MAP_TILES;
  const height = MAP_TILES;
  const tiles = new Uint8Array(width * height).fill(Tile.Wall);
  const roomOf = new Int16Array(width * height).fill(-1);
  const monsters: MonsterSpawn[] = [];
  const traps: TrapSpawn[] = [];
  const links: [number, number][] = [];
  const portals: CastleMap['portals'] = [];
  const stairs: CastleMap['stairs'] = [];
  const secretDoors: CastleMap['secretDoors'] = [];
  let heroStart: { x: number; y: number } | null = null;
  let vault: { x: number; y: number } | null = null;

  const idx = (x: number, y: number) => y * width + x;
  const occupied = new Map<string, number>();
  const validRoom: boolean[] = [];
  const doors: DoorRecord[] = [];
  const doorAt = new Map<string, number>();
  const bossGate: TilePos[] = [];
  /** Per stair room: its two parts' mouths and arrival tiles. */
  const stairParts = new Map<number, { floor: number; mouth: TilePos[]; arrive: TilePos | null }[]>();

  /** Stamps one floor's part of a room: tiles, doors, stair mouths. */
  const stamp = (r: number, room: Castle['rooms'][number], t: RoomTemplate, rows: readonly string[], doorDefs: readonly DoorDef[], floor: number, main: boolean) => {
    const tw = t.cellsW * CELL_TILES;
    const th = t.cellsH * CELL_TILES;
    const ox = origin(floor) + room.cell.x * CELL_TILES;
    const oy = room.cell.y * CELL_TILES;
    const mouth: TilePos[] = [];
    const steps: TilePos[] = [];
    let arrive: TilePos | null = null;
    for (let ly = 0; ly < th; ly++) {
      const row = rows[ly] ?? '';
      for (let lx = 0; lx < tw; lx++) {
        const ch = row[lx] ?? '#';
        const p = rotateLocal({ x: lx, y: ly }, room.rotation, tw, th);
        const wx = ox + p.x;
        const wy = oy + p.y;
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
        if (ch === 'P') mouth.push({ x: wx, y: wy });
        if (ch === 'A') arrive = { x: wx, y: wy };
        if (ch === '=') steps.push({ x: wx, y: wy });
      }
    }
    for (const door of doorDefs) {
      const world = doorTiles(t, door).map((p) => {
        const q = rotateLocal(p, room.rotation, tw, th);
        return { x: ox + q.x, y: oy + q.y };
      });
      const rec: DoorRecord = { room: r, side: rotateSide(door.side, room.rotation), tiles: world };
      const i = doors.push(rec) - 1;
      for (const p of world) doorAt.set(`${p.x},${p.y}`, i);
    }
    if (t.stairs && mouth.length > 0) {
      const list = stairParts.get(r) ?? [];
      list.push({ floor, mouth, arrive });
      stairParts.set(r, list);
      const mx = mouth.reduce((a, p) => a + p.x + 0.5, 0) / mouth.length;
      const my = mouth.reduce((a, p) => a + p.y + 0.5, 0) / mouth.length;
      // The main part of a down stair (and the far part of an up stair) goes down.
      stairs.push({ room: r, floor, kind: t.stairs.kind, descends: main === (t.stairs.dir < 0), mouth: { x: mx, y: my }, steps });
    }
  };

  // 1. Stamp each rotated room into the map (stairs on two floors).
  castle.rooms.forEach((room, r) => {
    const t = ROOM_TEMPLATES[room.template];
    if (!t) {
      errors.push(`Rom ${room.id} har en ukjent mal.`);
      validRoom.push(false);
      return;
    }
    const floor = floorOfRoom(room);
    const other = t.stairs ? floor + t.stairs.dir : null;
    if (!(FLOORS as readonly number[]).includes(floor) || (other !== null && !(FLOORS as readonly number[]).includes(other))) {
      errors.push(other !== null ? `${roomLabel(room.template)} fører ut av slottet: det finnes ingen etasje der.` : `${roomLabel(room.template)} ligger på en etasje som ikke finnes.`);
      validRoom.push(false);
      return;
    }
    const size = rotatedCells(t, room.rotation);
    const cells: string[] = [];
    for (const f of other === null ? [floor] : [floor, other])
      for (let cy = room.cell.y; cy < room.cell.y + size.h; cy++) for (let cx = room.cell.x; cx < room.cell.x + size.w; cx++) cells.push(`${f}:${cx},${cy}`);
    const outside = room.cell.x < 0 || room.cell.y < 0 || room.cell.x + size.w > CASTLE_CELLS || room.cell.y + size.h > CASTLE_CELLS;
    if (outside) {
      errors.push(`${roomLabel(room.template)} ligger utenfor rutenettet.`);
      validRoom.push(false);
      return;
    }
    if (cells.some((c) => occupied.has(c))) {
      errors.push(`${roomLabel(room.template)} overlapper et annet rom${other !== null ? ' (trapper tar samme rute i etasjen ' + (other < floor ? 'under' : 'over') + ')' : ''}.`);
      validRoom.push(false);
      return;
    }
    for (const c of cells) occupied.set(c, r);
    validRoom.push(true);
    stamp(r, room, t, t.rows, t.doors, floor, true);
    if (t.stairs && other !== null) stamp(r, room, t, t.stairs.rows, t.stairs.doors, other, false);
  });

  // A floor plan drawn in metres (the test course): carved straight into the castle floor.
  if (castle.layout) {
    const L = castle.layout;
    const x0 = origin(0);
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_TILES && y < MAP_TILES;
    const relief = reliefOf(L, MAP_TILES, MAP_TILES);
    for (let y = 0; y < MAP_TILES; y++)
      for (let x = 0; x < MAP_TILES; x++) {
        const t = y * MAP_TILES + x, o = relief.own[t]!, wet = relief.pool[t]!;
        if (o < 0 && wet < 0) continue;
        tiles[idx(x0 + x, y)] = o >= 0 ? Tile.Floor : Tile.Pit;
        roomOf[idx(x0 + x, y)] = L.areas[o >= 0 ? o : wet]!.room;
        // Things in the way (what breaks at a touch is not).
        if (o < 0) continue;
        const z = relief.height_(x + 0.5, y + 0.5);
        if (relief.wallsAt(x, y).some((e) => toEdge(e, x + 0.5, y + 0.5) < 0.4)) { tiles[idx(x0 + x, y)] = Tile.Table; continue; }
        for (const s of relief.solidsAt(x, y)) {
          if (s.of >= 0 || s.hi <= z + 0.44 || s.lo >= z + 1.75) continue;
          const dx = x + 0.5 - s.x, dy = y + 0.5 - s.y;
          if (s.hy === 0 ? dx * dx + dy * dy < (s.hx + 0.28) ** 2 : Math.abs(dx * s.ux + dy * s.uy) < s.hx + 0.28 && Math.abs(-dx * s.uy + dy * s.ux) < s.hy + 0.28) { tiles[idx(x0 + x, y)] = Tile.Table; break; }
        }
      }
    for (const p of L.pillars ?? []) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (inside(p.x + dx, p.y + dy)) tiles[idx(x0 + p.x + dx, p.y + dy)] = Tile.Pillar;
    if (heroStart) errors.push('Slottet har mer enn én inngang.');
    heroStart = { x: x0 + L.start.x + 0.5, y: L.start.y + 0.5 };
    if (vault) errors.push('Slottet har mer enn ett skattkammer.');
    vault = { x: x0 + L.vault.x + 0.5, y: L.vault.y + 0.5 };
    tiles[idx(x0 + L.vault.x, L.vault.y)] = Tile.Vault;
    for (const i of railingTiles(L, MAP_TILES, MAP_TILES)) {
      const t = idx(x0 + (i % MAP_TILES), Math.floor(i / MAP_TILES));
      if (tiles[t] === Tile.Floor) tiles[t] = Tile.Table;
    }
    for (const pl of L.placements) {
      const wx = x0 + pl.tile.x;
      const wy = pl.tile.y;
      if (tiles[idx(wx, wy)] !== Tile.Floor && tiles[idx(wx, wy)] !== Tile.Table) {
        errors.push(`${pl.id} står ikke på gulvet.`);
        continue;
      }
      if (pl.kind === 'monster') monsters.push({ placementId: pl.id, type: pl.type, elite: !!pl.elite && !isBossId(pl.type), room: pl.room, pos: { x: wx + 0.5, y: wy + 0.5 }, ...(pl.skin ? { skin: pl.skin } : {}), ...(pl.aggro !== undefined ? { aggro: pl.aggro } : {}), ...(pl.group ? { group: pl.group } : {}) });
      else traps.push({ placementId: pl.id, type: pl.type, tile: { x: wx, y: wy }, dir: SIDE_STEP[rotateSide('E', pl.rotation ?? 0)], ...(pl.hidden ? { hidden: true } : {}) });
    }
  }

  // Stair mouths lead to the arrival tile on the other part.
  for (const parts of stairParts.values()) {
    if (parts.length !== 2) continue;
    for (const [a, b] of [
      [parts[0]!, parts[1]!],
      [parts[1]!, parts[0]!],
    ] as const) {
      if (!b.arrive) continue;
      for (const m of a.mouth) portals.push({ tile: idx(m.x, m.y), to: { x: b.arrive.x + 0.5, y: b.arrive.y + 0.5 }, from: a.floor, toFloor: b.floor });
    }
  }
  const jumps = new Map<number, number[]>();
  const jumpsBack = new Map<number, number[]>();
  for (const p of portals) {
    const to = idx(Math.floor(p.to.x), Math.floor(p.to.y));
    jumps.set(p.tile, [...(jumps.get(p.tile) ?? []), to]);
    jumpsBack.set(to, [...(jumpsBack.get(to) ?? []), p.tile]);
  }

  // 2. Open doors where two rooms both have a door facing each other.
  //    A secret room's doors stay shut as a cracked wall (the edge rows) until pushed open.
  const isSecret = (r: number) => !!ROOM_TEMPLATES[castle.rooms[r]!.template]?.secret;
  for (const door of doors) {
    const step = SIDE_STEP[door.side];
    const mid = door.tiles[DOOR_MID_INDEX] as TilePos;
    const otherIndex = doorAt.get(`${mid.x + step.x},${mid.y + step.y}`);
    if (otherIndex === undefined) continue;
    const other = doors[otherIndex] as DoorRecord;
    if (other.room === door.room || other.side !== OPPOSITE[door.side]) continue;
    door.open = true;
    const secret = isSecret(door.room) || isSecret(other.room);
    if (door.room < other.room) {
      links.push([door.room, other.room]);
      if (secret) secretDoors.push({ tiles: [...door.tiles.slice(0, DOOR_OFFSETS.length), ...other.tiles.slice(0, DOOR_OFFSETS.length)], rooms: [door.room, other.room], alongX: door.side === 'N' || door.side === 'S' });
    }
    door.tiles.forEach((p, k) => (tiles[idx(p.x, p.y)] = secret && k < DOOR_OFFSETS.length ? Tile.Secret : Tile.Floor));
    if (ROOM_TEMPLATES[castle.rooms[door.room]!.template]?.boss) bossGate.push(...door.tiles);
  }

  // 3. Placements.
  castle.rooms.forEach((room, r) => {
    if (!validRoom[r]) return;
    const t = ROOM_TEMPLATES[room.template];
    const tw = t.cellsW * CELL_TILES;
    const th = t.cellsH * CELL_TILES;
    for (const pl of room.placements) {
      const p = rotateLocal(pl.tile, room.rotation, tw, th);
      const wx = origin(floorOfRoom(room)) + room.cell.x * CELL_TILES + p.x;
      const wy = room.cell.y * CELL_TILES + p.y;
      if (tiles[idx(wx, wy)] !== Tile.Floor) {
        errors.push(`Noe står ikke på gulvet i ${roomLabel(room.template).toLowerCase()}.`);
        continue;
      }
      if (pl.kind === 'monster') {
        if (isBossId(pl.type) && !ROOM_TEMPLATES[room.template]?.boss) errors.push(`Sluttbossen ${pl.id} må stå i bossrommet.`);
        if (isBossId(pl.type) && pl.elite) errors.push(`Sluttbossen ${pl.id} kan ikke være elite.`);
        monsters.push({ placementId: pl.id, type: pl.type, elite: !!pl.elite && !isBossId(pl.type), room: r, pos: { x: wx + 0.5, y: wy + 0.5 } });
      } else {
        // A trap faces east by default; its own rotation turns it, then the room's.
        const total = (((pl.rotation ?? 0) + room.rotation) % 360) as Rotation;
        traps.push({ placementId: pl.id, type: pl.type, tile: { x: wx, y: wy }, dir: SIDE_STEP[rotateSide('E', total)] });
      }
    }
  });

  const bosses = monsters.filter((m) => isBossId(m.type)).length;
  if (bosses === 0) errors.push('Skattkammeret mangler en sluttboss.');
  if (bosses > 1) errors.push('Slottet kan bare ha én sluttboss.');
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
      if (validRoom[i] && !seen.has(i)) errors.push(`${roomLabel(rm.template)} er ikke koblet til inngangen. Snu eller flytt det så dørene møtes.`);
    });
  }

  // 5. The vault must be reachable on foot from the hero's start.
  //    Barricades and barrels are placements, so they never make a castle impossible.
  const start = heroStart as { x: number; y: number } | null;
  const goal = vault as { x: number; y: number } | null;
  if (start && goal) {
    const walk = walkMask(tiles);
    const dist = floodDistances(walk, width, height, Math.floor(start.x), Math.floor(start.y), jumps);
    const gx = Math.floor(goal.x);
    const gy = Math.floor(goal.y);
    // (A chest in a dungeon is as big as it looks: standing two metres off is close enough.)
    const near: number[][] = [[gx + 1, gy], [gx - 1, gy], [gx, gy + 1], [gx, gy - 1]];
    if (castle.layout) near.push([gx + 2, gy], [gx - 2, gy], [gx, gy + 2], [gx, gy - 2]);
    const reachable = near.some(([x, y]) => (dist[idx(x as number, y as number)] ?? -1) >= 0);
    if (!reachable) errors.push(secretDoors.length > 0 ? 'Det finnes ingen vei fra inngangen til skattkammeret (hemmelige dører teller ikke).' : 'Det finnes ingen vei fra inngangen til skattkammeret.');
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
    bossRoom: castle.rooms.findIndex((rm, i) => validRoom[i] && !!ROOM_TEMPLATES[rm.template]?.boss),
    bossGate,
    bossAggroDepth: ROOM_TEMPLATES[castle.rooms.find((rm) => !!ROOM_TEMPLATES[rm.template]?.boss)?.template ?? 'treasure']?.boss?.aggroDepth ?? 4,
    doors: doors.map((d) => ({ room: d.room, side: d.side, tiles: d.tiles, open: !!d.open })),
    floors,
    portals,
    jumps,
    jumpsBack,
    stairs,
    secretDoors,
    errors,
  };
}

export function walkMask(tiles: Uint8Array): Uint8Array {
  const out = new Uint8Array(tiles.length);
  for (let i = 0; i < tiles.length; i++) out[i] = tileWalkable(tiles[i]) ? 1 : 0;
  return out;
}

export function sightMask(tiles: Uint8Array): Uint8Array {
  const out = new Uint8Array(tiles.length);
  for (let i = 0; i < tiles.length; i++) out[i] = tileTransparent(tiles[i]) ? 1 : 0;
  return out;
}

/**
 * Breadth-first distances (in steps) from a tile to every walkable tile.
 * Unreachable tiles get -1. Used for validity checks, monster chasing and the bot.
 */
export function floodDistances(walk: Uint8Array, width: number, height: number, sx: number, sy: number, jumps?: ReadonlyMap<number, readonly number[]>): Int32Array {
  const dist = new Int32Array(width * height).fill(-1);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return dist;
  if (walk[sy * width + sx] !== 1) return dist;
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * width + sx;
  dist[sy * width + sx] = 0;
  while (head < tail) {
    const cur = queue[head++] as number;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const nd = (dist[cur] as number) + 1;
    if (cx + 1 < width && dist[cur + 1] === -1 && walk[cur + 1] === 1) {
      dist[cur + 1] = nd;
      queue[tail++] = cur + 1;
    }
    if (cx > 0 && dist[cur - 1] === -1 && walk[cur - 1] === 1) {
      dist[cur - 1] = nd;
      queue[tail++] = cur - 1;
    }
    if (cy + 1 < height && dist[cur + width] === -1 && walk[cur + width] === 1) {
      dist[cur + width] = nd;
      queue[tail++] = cur + width;
    }
    if (cy > 0 && dist[cur - width] === -1 && walk[cur - width] === 1) {
      dist[cur - width] = nd;
      queue[tail++] = cur - width;
    }
    // Stairs: one step to the other floor.
    const via = jumps?.get(cur);
    if (via) {
      for (const n of via) {
        if (dist[n] !== -1 || walk[n] !== 1) continue;
        dist[n] = nd;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}
