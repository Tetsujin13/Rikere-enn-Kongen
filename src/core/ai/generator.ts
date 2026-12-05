// AI castles: a seeded generator that lays out rooms, fills them from a
// personality's encounter list within a build-point budget, and measures a
// target time by letting the autopilot raid the result.
// Same seed + level → same castle, so every player sees the same daily castles.

import { MAX_HEART_LEVEL, castleProblems, heartLimits, doorLaneTiles, makeValidation, placementCost, placementProblem, templateChar } from '../building';
import { Bot } from '../bot';
import { CASTLE_CELLS, rotatedCells, rotateLocal, rotateSide, SIDE_STEP } from '../castleMap';
import { createRng, hashString, type Rng } from '../rng';
import { CELL_TILES, DOOR_MID, ROOM_TEMPLATES, type DoorDef, type Side, isBossRoom } from '../rooms';
import { RaidSim } from '../sim/raidSim';
import type { BossId, Castle, MonsterId, Placement, RoomInstance, RoomTemplateId, Rotation, TilePos, TrapId } from '../types';
import { PERSONALITIES, type Encounter, type EncounterItem, type Personality, type PersonalityId } from './personalities';

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };

interface Port {
  /** Cell offset from the room's anchor cell, after rotation. */
  cell: TilePos;
  /** World-facing side after rotation. */
  side: Side;
  door: DoorDef;
}

interface Shape {
  template: RoomTemplateId;
  rotation: Rotation;
  w: number;
  h: number;
  ports: Port[];
}

/** Every template in every rotation, with its doors as (cell, side) ports. */
const SHAPES: Shape[] = [];
for (const t of Object.values(ROOM_TEMPLATES)) {
  for (const rotation of ROTATIONS) {
    const size = rotatedCells(t, rotation);
    const ports = t.doors.map((door) => {
      const local = door.side === 'N' ? { x: door.seg, y: 0 } : door.side === 'S' ? { x: door.seg, y: t.cellsH - 1 } : door.side === 'W' ? { x: 0, y: door.seg } : { x: t.cellsW - 1, y: door.seg };
      return { cell: rotateLocal(local, rotation, t.cellsW, t.cellsH), side: rotateSide(door.side, rotation), door };
    });
    SHAPES.push({ template: t.id, rotation, w: size.w, h: size.h, ports });
  }
}

interface Placed {
  room: RoomInstance;
  shape: Shape;
  /** The door the raid comes in through (template space), or null for the entrance. */
  entry: DoorDef | null;
  /** On the way to the treasure (false = side branch). */
  main: boolean;
  /** A hidden room (the bot never finds it). */
  secret?: boolean;
}

/** Stairs and secret rooms are laid out on their own, after the main path. */
const FLOOR_TEMPLATES = new Set<RoomTemplateId>(['spiral_down', 'spiral_up', 'cellar_stairs', 'secret_room']);

export interface AiCastleOptions {
  seed: number;
  /** 1–10, the heart level scale: room count and build points. */
  level: number;
  personality?: PersonalityId;
}

export interface AiCastle {
  castle: Castle;
  personality: Personality;
  /** The owner's (an AI noble's) name. */
  owner: string;
}

// ------------------------------------------------------------- layout

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function shapeCells(shape: Shape, anchor: TilePos): TilePos[] {
  const out: TilePos[] = [];
  for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) out.push({ x: anchor.x + x, y: anchor.y + y });
  return out;
}

function fits(shape: Shape, anchor: TilePos, taken: Set<string>): boolean {
  return shapeCells(shape, anchor).every((c) => c.x >= 0 && c.y >= 0 && c.x < CASTLE_CELLS && c.y < CASTLE_CELLS && !taken.has(cellKey(c.x, c.y)));
}

/** Cells next to a port, outside the room. */
function beyond(anchor: TilePos, port: Port): TilePos {
  const s = SIDE_STEP[port.side];
  return { x: anchor.x + port.cell.x + s.x, y: anchor.y + port.cell.y + s.y };
}

function inGrid(c: TilePos): boolean {
  return c.x >= 0 && c.y >= 0 && c.x < CASTLE_CELLS && c.y < CASTLE_CELLS;
}

/** Shapes that can be entered at `cell` through `side`, with the anchor that makes it so. */
function candidates(cell: TilePos, entrySide: Side, taken: Set<string>, allowed: (t: RoomTemplateId) => boolean): { shape: Shape; anchor: TilePos; entry: Port }[] {
  const out: { shape: Shape; anchor: TilePos; entry: Port }[] = [];
  for (const shape of SHAPES) {
    if (!allowed(shape.template)) continue;
    for (const port of shape.ports) {
      if (port.side !== entrySide) continue;
      const anchor = { x: cell.x - port.cell.x, y: cell.y - port.cell.y };
      if (fits(shape, anchor, taken)) out.push({ shape, anchor, entry: port });
    }
  }
  return out;
}

function pickWeighted<T>(rng: Rng, items: T[], weight: (t: T) => number): T | null {
  let total = 0;
  for (const it of items) total += weight(it);
  if (total <= 0) return null;
  let r = rng.next() * total;
  for (const it of items) {
    r -= weight(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1] ?? null;
}

/** How much a castle level likes each size of boss room. */
const BOSS_ROOM_WEIGHT: Record<number, Record<string, number>> = {
  1: { liten: 3, middels: 1, stor: 0 },
  2: { liten: 2, middels: 2, stor: 0.5 },
  3: { liten: 1, middels: 2, stor: 1.5 },
  4: { liten: 0.5, middels: 2, stor: 2.5 },
  5: { liten: 0.3, middels: 1.5, stor: 3 },
  6: { liten: 0.2, middels: 1.2, stor: 3 },
  7: { liten: 0.1, middels: 1, stor: 3 },
  8: { liten: 0.1, middels: 0.8, stor: 3 },
  9: { liten: 0, middels: 0.6, stor: 3 },
  10: { liten: 0, middels: 0.5, stor: 3 },
};

function layout(rng: Rng, mainRooms: number, branches: number, personality: Personality, level = 3): Placed[] | null {
  const taken = new Set<string>();
  const placed: Placed[] = [];
  const bossWeights = BOSS_ROOM_WEIGHT[level] ?? BOSS_ROOM_WEIGHT[3]!;
  const weightOf = (t: RoomTemplateId) => {
    const boss = ROOM_TEMPLATES[t].boss;
    return boss ? (bossWeights[boss.size] ?? 1) : (personality.roomWeights[t] ?? 1);
  };
  const middle = (t: RoomTemplateId) => t !== 'entrance' && !isBossRoom(t) && !FLOOR_TEMPLATES.has(t);

  // Entrance on the bottom row, door facing north.
  const entranceShape = SHAPES.find((s) => s.template === 'entrance' && s.rotation === 0) as Shape;
  const ex = 1 + Math.floor(rng.next() * (CASTLE_CELLS - 2));
  const entranceAnchor = { x: ex, y: CASTLE_CELLS - 1 };
  placed.push({ room: { id: 'r0', template: 'entrance', cell: entranceAnchor, rotation: 0, placements: [] }, shape: entranceShape, entry: null, main: true });
  for (const c of shapeCells(entranceShape, entranceAnchor)) taken.add(cellKey(c.x, c.y));
  let exitAnchor = entranceAnchor;
  let exit = entranceShape.ports[0] as Port;

  for (let i = 0; i < mainRooms; i++) {
    const last = i === mainRooms - 1;
    const target = beyond(exitAnchor, exit);
    if (!inGrid(target) || taken.has(cellKey(target.x, target.y))) return null;
    const entrySide = OPPOSITE[exit.side];
    const options = candidates(target, entrySide, taken, last ? (t) => isBossRoom(t) && weightOf(t) > 0 : middle).filter((o) => {
      if (last) return true;
      // Needs a way on: another port leading to a free cell.
      const nextTaken = new Set(taken);
      for (const c of shapeCells(o.shape, o.anchor)) nextTaken.add(cellKey(c.x, c.y));
      return o.shape.ports.some((p) => p !== o.entry && inGrid(beyond(o.anchor, p)) && !nextTaken.has(cellKey(beyond(o.anchor, p).x, beyond(o.anchor, p).y)));
    });
    // Prefer heading up and away from the entrance so castles feel like a climb.
    const pick = pickWeighted(rng, options, (o) => weightOf(o.shape.template) * (o.shape.ports.length > 2 ? 0.7 : 1));
    if (!pick) return null;
    const room: RoomInstance = { id: `r${placed.length}`, template: pick.shape.template, cell: pick.anchor, rotation: pick.shape.rotation, placements: [] };
    placed.push({ room, shape: pick.shape, entry: pick.entry.door, main: true });
    for (const c of shapeCells(pick.shape, pick.anchor)) taken.add(cellKey(c.x, c.y));
    if (last) break;
    const exits = pick.shape.ports.filter((p) => p !== pick.entry && inGrid(beyond(pick.anchor, p)) && !taken.has(cellKey(beyond(pick.anchor, p).x, beyond(pick.anchor, p).y)));
    const next = pickWeighted(rng, exits, (p) => (p.side === 'N' ? 3 : p.side === 'S' ? 0.4 : 1));
    if (!next) return null;
    exitAnchor = pick.anchor;
    exit = next;
  }

  // Side branches: dead ends hanging off free doors of middle rooms.
  for (let b = 0; b < branches; b++) {
    const spots: { from: Placed; port: Port }[] = [];
    for (const p of placed) {
      if (!p.main || p.room.template === 'entrance' || isBossRoom(p.room.template)) continue;
      for (const port of p.shape.ports) {
        if (port.door === p.entry) continue;
        const c = beyond(p.room.cell, port);
        if (inGrid(c) && !taken.has(cellKey(c.x, c.y))) spots.push({ from: p, port });
      }
    }
    const spot = spots[Math.floor(rng.next() * spots.length)];
    if (!spot) break;
    const target = beyond(spot.from.room.cell, spot.port);
    const options = candidates(target, OPPOSITE[spot.port.side], taken, middle);
    const pick = pickWeighted(rng, options, (o) => weightOf(o.shape.template) * (o.shape.ports.length === 2 ? 1.5 : 1));
    if (!pick) continue;
    const room: RoomInstance = { id: `r${placed.length}`, template: pick.shape.template, cell: pick.anchor, rotation: pick.shape.rotation, placements: [] };
    placed.push({ room, shape: pick.shape, entry: pick.entry.door, main: false });
    for (const c of shapeCells(pick.shape, pick.anchor)) taken.add(cellKey(c.x, c.y));
  }
  return placed;
}

// ------------------------------------------------------------ floors

/** Free ports of a placed room on its own floor: (cell beyond, side). */
function freePorts(p: Placed, taken: Set<string>): Port[] {
  return p.shape.ports.filter((port) => port.door !== p.entry && inGrid(beyond(p.room.cell, port)) && !taken.has(cellKey(beyond(p.room.cell, port).x, beyond(p.room.cell, port).y)));
}

/** The far end of a stair: its doors as ports, rotated like the room. */
function stairPorts(template: RoomTemplateId, rotation: Rotation): Port[] {
  const t = ROOM_TEMPLATES[template];
  return (t.stairs?.doors ?? []).map((door) => {
    const local = door.side === 'N' ? { x: door.seg, y: 0 } : door.side === 'S' ? { x: door.seg, y: t.cellsH - 1 } : door.side === 'W' ? { x: 0, y: door.seg } : { x: t.cellsW - 1, y: door.seg };
    return { cell: rotateLocal(local, rotation, t.cellsW, t.cellsH), side: rotateSide(door.side, rotation), door };
  });
}

/**
 * Bigger AI castles hide a secret room off a side door, and go down into a
 * cellar (or up into a tower) by a stair, with a few rooms there.
 */
function extendFloors(rng: Rng, placed: Placed[], roomsLeft: number, level: number, weightOf: (t: RoomTemplateId) => number): void {
  const taken = new Map<number, Set<string>>([[0, new Set(placed.flatMap((p) => shapeCells(p.shape, p.room.cell).map((c) => cellKey(c.x, c.y))))]]);
  const takenOn = (f: number) => taken.get(f) ?? (taken.set(f, new Set()), taken.get(f)!);
  const middle = (t: RoomTemplateId) => t !== 'entrance' && !isBossRoom(t) && !FLOOR_TEMPLATES.has(t);
  const spotsOn = (f: number) =>
    placed
      .filter((p) => (p.room.floor ?? 0) === f && !p.secret && p.room.template !== 'entrance' && !isBossRoom(p.room.template) && !ROOM_TEMPLATES[p.room.template].stairs)
      .flatMap((p) => freePorts(p, takenOn(f)).map((port) => ({ from: p, port })));
  const add = (p: Placed) => {
    placed.push(p);
    const f = p.room.floor ?? 0;
    for (const c of shapeCells(p.shape, p.room.cell)) takenOn(f).add(cellKey(c.x, c.y));
    const st = ROOM_TEMPLATES[p.room.template].stairs;
    if (st) for (const c of shapeCells(p.shape, p.room.cell)) takenOn(f + st.dir).add(cellKey(c.x, c.y));
    roomsLeft--;
  };

  // A cellar below (or a tower above) reached by stairs, with a short run of rooms.
  const goTo = (dir: -1 | 1) => {
    const stairsIds: RoomTemplateId[] = dir < 0 ? ['spiral_down', 'cellar_stairs'] : ['spiral_up'];
    const spots = spotsOn(0);
    for (let tries = 0; tries < 6 && spots.length > 0; tries++) {
      const spot = spots.splice(Math.floor(rng.next() * spots.length), 1)[0]!;
      const target = beyond(spot.from.room.cell, spot.port);
      const options = candidates(target, OPPOSITE[spot.port.side], takenOn(0), (t) => stairsIds.includes(t)).filter((o) => fits(o.shape, o.anchor, takenOn(dir)));
      const pick = options[Math.floor(rng.next() * options.length)];
      if (!pick) continue;
      const stair: Placed = { room: { id: `r${placed.length}`, template: pick.shape.template, cell: pick.anchor, rotation: pick.shape.rotation, placements: [] }, shape: pick.shape, entry: pick.entry.door, main: false };
      add(stair);
      // Rooms on the other floor, chained from the stair's far doors.
      let from = { cell: pick.anchor, ports: stairPorts(pick.shape.template, pick.shape.rotation) };
      const want = Math.min(roomsLeft, 1 + Math.floor(rng.next() * 3));
      for (let k = 0; k < want; k++) {
        const exits = from.ports.filter((port) => inGrid(beyond(from.cell, port)) && !takenOn(dir).has(cellKey(beyond(from.cell, port).x, beyond(from.cell, port).y)));
        const exit = exits[Math.floor(rng.next() * exits.length)];
        if (!exit) break;
        const opts2 = candidates(beyond(from.cell, exit), OPPOSITE[exit.side], takenOn(dir), middle);
        const room = pickWeighted(rng, opts2, (o) => weightOf(o.shape.template) * (o.shape.w * o.shape.h === 1 ? 1.5 : 0.6));
        if (!room) break;
        const pl: Placed = { room: { id: `r${placed.length}`, template: room.shape.template, cell: room.anchor, rotation: room.shape.rotation, placements: [], floor: dir }, shape: room.shape, entry: room.entry.door, main: false };
        add(pl);
        from = { cell: room.anchor, ports: room.shape.ports.filter((p) => p !== room.entry) };
      }
      return;
    }
  };

  // A secret room off a free side door, on any floor.
  if (level >= 3 && roomsLeft >= 1 && rng.next() < 0.75) {
    const spots = [...spotsOn(0), ...spotsOn(-1), ...spotsOn(1)];
    const spot = spots[Math.floor(rng.next() * spots.length)];
    if (spot) {
      const f = spot.from.room.floor ?? 0;
      const target = beyond(spot.from.room.cell, spot.port);
      const opts = candidates(target, OPPOSITE[spot.port.side], takenOn(f), (t) => t === 'secret_room');
      const pick = opts[0];
      if (pick)
        add({
          room: { id: `r${placed.length}`, template: 'secret_room', cell: pick.anchor, rotation: pick.shape.rotation, placements: [], ...(f !== 0 ? { floor: f } : {}) },
          shape: pick.shape,
          entry: pick.entry.door,
          main: false,
          secret: true,
        });
    }
  }

  if (level >= 4 && roomsLeft >= 2 && rng.next() < 0.65) goTo(-1);
  if (level >= 6 && roomsLeft >= 2 && rng.next() < 0.45) goTo(1);
}

/** Trap doors in rooms that have a room below them: a shortcut into trouble. */
const TRAPDOOR: Encounter = { name: 'Fanghull', items: [{ kind: 'trap', type: 'trapdoor', count: 1, where: 'mid', optional: true }] };
/** The reward behind the cracked wall. */
const SECRET_LOOT: Encounter = { name: 'Skjult skatt', items: [{ kind: 'trap', type: 'bonus_chest', count: 1, where: 'back', optional: true }] };

// ------------------------------------------------------------ filling

/** Template-space centre of a door. */
function doorCentre(template: RoomTemplateId, door: DoorDef): TilePos {
  const t = ROOM_TEMPLATES[template];
  const w = t.cellsW * CELL_TILES;
  const h = t.cellsH * CELL_TILES;
  const base = door.seg * CELL_TILES + DOOR_MID;
  if (door.side === 'N') return { x: base, y: 0 };
  if (door.side === 'S') return { x: base, y: h - 1 };
  if (door.side === 'W') return { x: 0, y: base };
  return { x: w - 1, y: base };
}

/** Free floor tiles of a room in template space, nearest the entry door first. */
function floorByDepth(p: Placed): TilePos[] {
  const t = ROOM_TEMPLATES[p.room.template];
  const w = t.cellsW * CELL_TILES;
  const h = t.cellsH * CELL_TILES;
  const lanes = doorLaneTiles(p.room);
  const from = p.entry ? doorCentre(p.room.template, p.entry) : { x: Math.floor(w / 2), y: h - 1 };
  const out: { pos: TilePos; d: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (templateChar(p.room, { x, y }) !== '.' || lanes.has(`${x},${y}`)) continue;
      const d = Math.hypot(x - from.x, y - from.y);
      if (d < 3) continue;
      out.push({ pos: { x, y }, d });
    }
  }
  out.sort((a, b) => a.d - b.d || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
  return out.map((o) => o.pos);
}

/** Trap rotation (template space) that points it towards a tile. */
function faceTowards(from: TilePos, to: TilePos): Rotation {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 180;
  return dy >= 0 ? 90 : 270;
}

function itemCost(item: EncounterItem): number {
  const n = item.count ?? 1;
  if (item.kind === 'monster') return placementCost({ id: '', kind: 'monster', type: item.type, tile: { x: 0, y: 0 }, ...(item.elite ? { elite: true } : {}) }) * n;
  return placementCost({ id: '', kind: 'trap', type: item.type, tile: { x: 0, y: 0 } }) * n;
}

export function encounterCost(e: Encounter): number {
  return e.items.reduce((s, it) => s + itemCost(it), 0);
}

/** Tries to put an encounter in a room. Returns the placements, or null if it doesn't fit. */
function placeEncounter(rng: Rng, p: Placed, e: Encounter, nextId: () => string): Placement[] | null {
  const tiles = floorByDepth(p);
  if (tiles.length === 0) return null;
  const room: RoomInstance = { ...p.room, placements: [...p.room.placements] };
  const added: Placement[] = [];
  const entry = p.entry ? doorCentre(p.room.template, p.entry) : tiles[0]!;
  const third = Math.max(1, Math.floor(tiles.length / 3));
  for (const item of e.items) {
    for (let k = 0; k < (item.count ?? 1); k++) {
      const band = item.where === 'front' ? tiles.slice(0, third) : item.where === 'back' ? tiles.slice(-third) : item.where === 'mid' ? tiles.slice(third, -third) : tiles;
      const pool = band.length > 0 ? band : tiles;
      let placedOne = false;
      for (let attempt = 0; attempt < 24 && !placedOne; attempt++) {
        const tile = pool[Math.floor(rng.next() * pool.length)] as TilePos;
        const kind = item.kind === 'monster' ? ({ kind: 'monster', type: item.type } as const) : ({ kind: 'trap', type: item.type } as const);
        if (placementProblem(room, tile, kind)) continue;
        // Keep a little room around blockers so paths stay open.
        if (item.kind === 'trap' && (item.type === 'powder_barrel' || item.type === 'bonus_chest') && room.placements.some((q) => Math.abs(q.tile.x - tile.x) <= 1 && Math.abs(q.tile.y - tile.y) <= 1)) continue;
        const pl: Placement =
          item.kind === 'monster'
            ? { id: nextId(), kind: 'monster', type: item.type, tile, ...(item.elite ? { elite: true } : {}) }
            : { id: nextId(), kind: 'trap', type: item.type, tile, ...(item.type === 'flamethrower' || item.type === 'arrow_trap' ? { rotation: faceTowards(tile, entry) } : item.type === 'hamster_wheel' ? { rotation: ROTATIONS[Math.floor(rng.next() * 4)] as Rotation } : {}) };
        room.placements.push(pl);
        added.push(pl);
        placedOne = true;
      }
      if (!placedOne && !item.optional) return null;
    }
  }
  return added;
}

function placeBoss(p: Placed, boss: BossId, id: string): Placement {
  // The room says where its boss waits.
  const at = ROOM_TEMPLATES[p.room.template].boss?.bossAt;
  if (at && !placementProblem(p.room, at, { kind: 'monster', type: boss })) return { id, kind: 'monster', type: boss, tile: { ...at } };
  const tiles = floorByDepth(p);
  // Deep in the room, in front of the vault, close to the middle line.
  const centreX = (ROOM_TEMPLATES[p.room.template].cellsW * CELL_TILES) / 2;
  const sorted = tiles.slice(Math.floor(tiles.length * 0.4)).sort((a, b) => Math.abs(a.x + 0.5 - centreX) - Math.abs(b.x + 0.5 - centreX));
  for (const tile of sorted) {
    if (!placementProblem(p.room, tile, { kind: 'monster', type: boss })) return { id, kind: 'monster', type: boss, tile };
  }
  return { id, kind: 'monster', type: boss, tile: tiles[Math.floor(tiles.length / 2)] as TilePos };
}

// ----------------------------------------------------------- generator

/** Rooms on the way to the treasure, and side branches, per castle level (1–10). */
const LEVEL_SHAPE = [
  { main: 3, branches: 0 },
  { main: 3, branches: 1 },
  { main: 4, branches: 1 },
  { main: 5, branches: 1 },
  { main: 6, branches: 2 },
  { main: 6, branches: 3 },
  { main: 7, branches: 3 },
  { main: 7, branches: 4 },
  { main: 8, branches: 4 },
  { main: 9, branches: 5 },
];

/** AI castles go up to the same level as the castle heart. */
export const AI_MAX_LEVEL = MAX_HEART_LEVEL;

/** Builds the castle without measuring it. Deterministic for a seed. */
export function generateLayout(opts: AiCastleOptions, attemptSeed = 0): AiCastle {
  const level = Math.max(1, Math.min(AI_MAX_LEVEL, Math.round(opts.level)));
  const seedRng = createRng(hashString(`ai:${opts.seed}:${level}:${attemptSeed}`));
  const ids = Object.keys(PERSONALITIES) as PersonalityId[];
  const personality = PERSONALITIES[opts.personality ?? (ids[Math.floor(seedRng.next() * ids.length)] as PersonalityId)];
  const limits = heartLimits(level);
  const shape = LEVEL_SHAPE[level - 1]!;
  const mainRooms = Math.min(shape.main + 1, limits.maxRooms - 1); // + treasure
  // Keep a few rooms for a secret room, a cellar or a tower.
  const reserve = level >= 6 ? 4 : level >= 4 ? 3 : level >= 3 ? 1 : 0;
  const branches = Math.max(0, Math.min(shape.branches, limits.maxRooms - 1 - mainRooms - reserve));

  for (let attempt = 0; attempt < 60; attempt++) {
    const rng = createRng(hashString(`ai-layout:${opts.seed}:${level}:${attemptSeed}:${attempt}`));
    const placed = layout(rng, mainRooms, branches, personality, level);
    if (!placed) continue;
    extendFloors(rng, placed, limits.maxRooms - placed.length, level, (t) => personality.roomWeights[t] ?? 1);
    let counter = 0;
    const nextId = () => `a${(counter++).toString(36)}`;

    // Budget: most of the level's build points, ramping up towards the treasure.
    const budget = Math.floor(limits.buildPoints * (0.82 + rng.next() * 0.15));
    let spent = 0;
    const treasure = placed.find((p) => isBossRoom(p.room.template)) as Placed;
    const boss = personality.bosses[Math.floor(rng.next() * personality.bosses.length)] as BossId;
    treasure.room.placements.push(placeBoss(treasure, boss, 'boss'));

    // Elite guards + bonus chests: in side branches if there are any, else main rooms. More of them higher up.
    if (level >= 2) {
      const eliteCount = 1 + Math.floor((level - 2) / 3);
      const spots = [...placed.filter((p) => !p.main && !p.secret && !ROOM_TEMPLATES[p.room.template].stairs), ...placed.filter((p) => p.main && p.room.template !== 'entrance' && !isBossRoom(p.room.template)).reverse()];
      for (let k = 0; k < eliteCount && k < spots.length; k++) {
        const branch = spots[k]!;
        const elites = personality.elites.filter((e) => spent + encounterCost(e) <= budget * (0.3 + 0.15 * (k + 1)));
        const e = elites[Math.floor(rng.next() * elites.length)];
        if (!e) break;
        const added = placeEncounter(rng, branch, e, nextId);
        if (added) {
          branch.room.placements.push(...added);
          spent += encounterCost(e);
        }
      }
    }

    const fillOrder = placed.filter((p) => p.main && p.room.template !== 'entrance');
    fillOrder.forEach((p, i) => {
      const left = fillOrder.length - i;
      // Later rooms get a bigger share of what's left.
      const share = left === 1 ? budget - spent : Math.floor(((budget - spent) / left) * (0.8 + (i / fillOrder.length) * 0.5));
      let roomSpent = 0;
      for (let tries = 0; tries < 8 + level; tries++) {
        const room = isBossRoom(p.room.template) ? personality.guards : personality.encounters;
        const affordable = room.filter((e) => spent + encounterCost(e) <= budget);
        const fitting = affordable.filter((e) => encounterCost(e) <= share - roomSpent + 2);
        // An empty room is dull: if nothing fits the share, take the cheapest affordable encounter.
        const cheapest = roomSpent === 0 && fitting.length === 0 ? affordable.reduce<Encounter | null>((a, b) => (!a || encounterCost(b) < encounterCost(a) ? b : a), null) : null;
        const e = cheapest ?? pickWeighted(rng, fitting, (x) => x.weight ?? 1);
        if (!e) break;
        const added = placeEncounter(rng, p, e, nextId);
        if (!added) continue;
        p.room.placements.push(...added);
        const cost = added.reduce((s, pl) => s + placementCost(pl), 0);
        roomSpent += cost;
        spent += cost;
        if (isBossRoom(p.room.template)) break;
      }
    });
    // Secrets hold a chest; rooms above a cellar room may hide a trap door.
    for (const p of placed) {
      const extra = p.secret ? SECRET_LOOT : (p.room.floor ?? 0) > -1 && !p.secret && p.room.template !== 'entrance' && !isBossRoom(p.room.template) && !ROOM_TEMPLATES[p.room.template].stairs && placed.some((q) => (q.room.floor ?? 0) === (p.room.floor ?? 0) - 1 && q.room.cell.x === p.room.cell.x && q.room.cell.y === p.room.cell.y && !q.secret) ? TRAPDOOR : null;
      if (!extra || spent + encounterCost(extra) > limits.buildPoints) continue;
      const added = placeEncounter(rng, p, extra, nextId);
      if (!added) continue;
      p.room.placements.push(...added);
      spent += added.reduce((sum, pl) => sum + placementCost(pl), 0);
    }
    // Leftover points: spikes and snotlings where they fit, so no castle feels empty.
    for (const p of [1, 2, 3].flatMap(() => placed.filter((x) => x.room.template !== 'entrance'))) {
      if (spent >= budget - 1) break;
      const added = placeEncounter(rng, p, personality.filler, nextId);
      if (added) {
        const cost = added.reduce((s, pl) => s + placementCost(pl), 0);
        if (spent + cost <= limits.buildPoints) {
          p.room.placements.push(...added);
          spent += cost;
        }
      }
    }

    const owner = personality.owners[Math.floor(rng.next() * personality.owners.length)] as string;
    const castleName = personality.castleNames[Math.floor(rng.next() * personality.castleNames.length)] as string;
    const castle: Castle = {
      schemaVersion: 3,
      id: `ai-${opts.seed}-${level}`,
      ownerId: null,
      name: castleName,
      version: 1,
      heartLevel: level,
      rooms: placed.map((p) => p.room),
      validation: null,
    };
    if (castleProblems(castle).length === 0) return { castle, personality, owner };
  }
  throw new Error(`Fant ikke et gyldig AI-slott for frø ${opts.seed}`);
}

/** How much slower than the autopilot the target is: the bot plays well. */
export const AI_TARGET_FACTOR = 1.15;

/**
 * Builds and measures an AI castle: the autopilot raids it as warrior and as
 * hunter; the target is their average time × AI_TARGET_FACTOR.
 * If the bot can't win, the castle is rebuilt with another attempt seed.
 */
export function generateAiCastle(opts: AiCastleOptions): AiCastle {
  for (let attemptSeed = 0; attemptSeed < 12; attemptSeed++) {
    const ai = generateLayout(opts, attemptSeed);
    const runs: RaidSim[] = [];
    let ok = true;
    for (const classId of ['warrior', 'hunter'] as const) {
      const sim = new RaidSim(ai.castle, { seed: hashString(`${opts.seed}:${classId}`), profile: 'standard', classId, timeLimitSeconds: 600 });
      const bot = new Bot(sim);
      while (sim.status === 'running') sim.step(bot.input());
      if (sim.status !== 'won' || sim.deaths > 2) {
        ok = false;
        break;
      }
      runs.push(sim);
    }
    if (!ok) continue;
    const avgMs = runs.reduce((sum, r) => sum + r.outcome().timeMs, 0) / runs.length;
    const timeMs = Math.ceil((avgMs * AI_TARGET_FACTOR) / 500) * 500;
    // AI castles keep every monster awake: no owner run to skip them.
    const validation = { ...makeValidation(ai.castle, timeMs, new Set()), sleepingPlacementIds: [] };
    return { ...ai, castle: { ...ai.castle, validation } };
  }
  throw new Error(`Autopiloten klarte ikke AI-slott ${opts.seed}`);
}

/** The day's AI castles for a player: same for everyone at that level on that day. */
export function dailyAiSeeds(day: string, level: number): AiCastleOptions[] {
  const lv = Math.max(1, Math.min(AI_MAX_LEVEL, level));
  const levels = [Math.max(1, lv - 1), lv, lv, Math.min(AI_MAX_LEVEL, lv + 1)];
  return levels.map((l, i) => ({ seed: hashString(`daily:${day}:${i}`), level: l }));
}

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type { MonsterId, TrapId };

/** Key for one of the day's AI castles, as stored with raid results. */
export function aiKey(day: string, level: number, index: number): string {
  return `ai:${day}:${level}:${index}`;
}

/** Rebuilds a daily AI castle from its key (the server does this to check raids). */
export function aiCastleFromKey(key: string): AiCastle | null {
  const m = /^ai:(\d{4}-\d{2}-\d{2}):(10|[1-9]):([0-3])$/.exec(key);
  if (!m) return null;
  const [, day, level, index] = m;
  return generateAiCastle({ seed: hashString(`daily:${day}:${index}`), level: Number(level) });
}
