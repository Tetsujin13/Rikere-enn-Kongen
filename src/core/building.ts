// Castle building rules shared by the editor, the AI generator and the
// server: build points, room limits, placement rules, and whether a castle
// still counts as validated after a change ("soft" vs "full" change).

import { buildCastleMap, floodDistances, rotatedCells, rotateLocal, walkMask, CASTLE_CELLS, type CastleMap } from './castleMap';
import { ELITE, MONSTERS, TRAPS } from './content';
import { hashString } from './rng';
import { CELL_TILES, DOOR_OFFSETS, ROOM_TEMPLATES, isBossRoom } from './rooms';
import { isBossId, type Castle, type MonsterId, type Placement, type RoomInstance, type Rotation, type TilePos, type TrapId, type Validation } from './types';

/**
 * Slottshjerte levels: limits for building. Gold costs live in economy.ts.
 * `hero` is the hero level needed to upgrade the heart to this level.
 */
export const HEART_LEVELS = [
  { level: 1, maxRooms: 5, buildPoints: 40, hero: 1 },
  { level: 2, maxRooms: 6, buildPoints: 55, hero: 1 },
  { level: 3, maxRooms: 7, buildPoints: 75, hero: 1 },
  { level: 4, maxRooms: 8, buildPoints: 95, hero: 5 },
  { level: 5, maxRooms: 10, buildPoints: 120, hero: 10 },
  { level: 6, maxRooms: 11, buildPoints: 145, hero: 18 },
  { level: 7, maxRooms: 12, buildPoints: 170, hero: 28 },
  { level: 8, maxRooms: 13, buildPoints: 200, hero: 42 },
  { level: 9, maxRooms: 14, buildPoints: 230, hero: 60 },
  { level: 10, maxRooms: 16, buildPoints: 260, hero: 80 },
] as const;

export const MAX_HEART_LEVEL = HEART_LEVELS.length;

/** Extra build points from the owner's hero: one per level above 1. */
export function heroBuildPoints(heroLevel: number): number {
  return Math.max(0, Math.min(99, Math.floor(heroLevel) - 1));
}

export interface HeartLimits {
  maxRooms: number;
  /** Total: the heart's points plus the hero's. */
  buildPoints: number;
  heartPoints: number;
  heroPoints: number;
}

export function heartLimits(level: number, heroLevel = 1): HeartLimits {
  const row = HEART_LEVELS[Math.max(1, Math.min(MAX_HEART_LEVEL, level)) - 1] ?? HEART_LEVELS[0];
  const heroPoints = heroBuildPoints(heroLevel);
  return { maxRooms: row.maxRooms, buildPoints: row.buildPoints + heroPoints, heartPoints: row.buildPoints, heroPoints };
}

/** Hero level needed to upgrade the heart from `level` to `level + 1` (null at the top). */
export function heartHeroRequirement(level: number): number | null {
  return HEART_LEVELS[level]?.hero ?? null;
}

/** AI castles keep their own, smaller limits (five levels); their monsters scale with the raider instead. */
const AI_LIMITS = [
  { maxRooms: 4, buildPoints: 20 },
  { maxRooms: 5, buildPoints: 30 },
  { maxRooms: 6, buildPoints: 42 },
  { maxRooms: 8, buildPoints: 56 },
  { maxRooms: 10, buildPoints: 72 },
] as const;

export function aiLimits(level: number): { maxRooms: number; buildPoints: number } {
  return AI_LIMITS[Math.max(1, Math.min(AI_LIMITS.length, level)) - 1] ?? AI_LIMITS[0];
}

/** Build points one placement costs. Final bosses are free: every castle must have one. */
export function placementCost(p: Placement): number {
  if (p.kind === 'monster') {
    if (isBossId(p.type)) return 0;
    return MONSTERS[p.type].buildPoints * (p.elite ? ELITE.buildPointFactor : 1);
  }
  return TRAPS[p.type].buildPoints;
}

export function castleBuildPoints(c: Castle): number {
  let sum = 0;
  for (const r of c.rooms) for (const p of r.placements) sum += placementCost(p);
  return sum;
}

/** Fingerprint of the rooms and doors. Changing it needs a full re-validation. */
export function structureHash(c: Castle): string {
  const parts = [...c.rooms]
    .sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x)
    .map((r) => `${r.template}@${r.cell.x},${r.cell.y}/${r.rotation}`);
  return hashString(parts.join(';')).toString(36);
}

export type ValidationState =
  /** Never validated, or a structural change since. */
  | { kind: 'needs-validation'; reason: string }
  /** Live and unchanged since validation. */
  | { kind: 'live' }
  /** Live, but monsters or traps moved since validation (soft change). */
  | { kind: 'adjusted' };

/** Soft change = monsters and traps only, and at most 10 % more build points. */
export function validationState(c: Castle): ValidationState {
  const v = c.validation;
  if (!v) return { kind: 'needs-validation', reason: 'Slottet er ikke validert ennå.' };
  if (v.structureHash !== structureHash(c)) return { kind: 'needs-validation', reason: 'Rom eller dører er endret.' };
  if (castleBuildPoints(c) > v.bpAtValidation * 1.1 + 0.001) return { kind: 'needs-validation', reason: 'Mer enn 10 % flere byggepoeng enn ved validering.' };
  return v.castleVersion === c.version ? { kind: 'live' } : { kind: 'adjusted' };
}

export function isLive(c: Castle): boolean {
  return validationState(c).kind !== 'needs-validation';
}

/** Validation record after the owner beat their own castle. */
export function makeValidation(c: Castle, timeMs: number, killedPlacementIds: Set<string>): Validation {
  const sleeping: string[] = [];
  for (const r of c.rooms) {
    for (const p of r.placements) {
      if (p.kind === 'monster' && !isBossId(p.type) && !killedPlacementIds.has(p.id)) sleeping.push(p.id);
    }
  }
  return { castleVersion: c.version, structureHash: structureHash(c), bpAtValidation: castleBuildPoints(c), targetTimeMs: timeMs, sleepingPlacementIds: sleeping };
}

/**
 * Everything wrong with a castle for its owner's heart level, in plain Norwegian.
 * AI castles (no owner) use the AI limits; player castles add the owner's hero points.
 */
export function castleProblems(c: Castle, ownerHeroLevel = 1): string[] {
  const map = buildCastleMap(c);
  const problems = [...map.errors];
  if (problems.length === 0 && trapsBlockVault(map)) problems.push('Feller som ikke kan ødelegges (flammekastere, pilfeller, kister) sperrer veien til skattkammeret.');
  const limits = c.ownerId === null ? aiLimits(c.heartLevel) : heartLimits(c.heartLevel, ownerHeroLevel);
  if (c.rooms.length > limits.maxRooms) problems.push(`For mange rom: ${c.rooms.length} av maks ${limits.maxRooms} på hjertenivå ${c.heartLevel}.`);
  const bp = castleBuildPoints(c);
  if (bp > limits.buildPoints) problems.push(`For mange byggepoeng: ${bp} av maks ${limits.buildPoints}.`);
  for (const r of c.rooms) for (const p of r.placements) {
    const why = placementProblem(r, p.tile, p);
    if (why) problems.push(`${placementName(p)} i ${ROOM_TEMPLATES[r.template].name.toLowerCase()}: ${why}`);
  }
  return problems;
}

/** True if unbreakable blockers wall off the vault (barricades and barrels can be broken). */
export function trapsBlockVault(map: CastleMap): boolean {
  const walk = walkMask(map.tiles);
  for (const t of map.traps) {
    const b = TRAPS[t.type];
    if (b.blocks && b.behaviour.kind !== 'barricade' && b.behaviour.kind !== 'barrel') walk[t.tile.y * map.width + t.tile.x] = 0;
  }
  const dist = floodDistances(walk, map.width, map.height, Math.floor(map.heroStart.x), Math.floor(map.heroStart.y));
  const gx = Math.floor(map.vault.x);
  const gy = Math.floor(map.vault.y);
  return ![
    [gx + 1, gy],
    [gx - 1, gy],
    [gx, gy + 1],
    [gx, gy - 1],
  ].some(([x, y]) => (dist[(y as number) * map.width + (x as number)] ?? -1) >= 0);
}

export function placementName(p: Placement): string {
  if (p.kind === 'monster') return (p.elite ? `${ELITE.namePrefix} ` : '') + MONSTERS[p.type].name;
  return TRAPS[p.type].name;
}

// ------------------------------------------------------------ geometry

/** Template size in tiles (before rotation). */
export function templateTiles(room: RoomInstance): { w: number; h: number } {
  const t = ROOM_TEMPLATES[room.template];
  return { w: t.cellsW * CELL_TILES, h: t.cellsH * CELL_TILES };
}

/** Room footprint in tiles after rotation. */
export function roomTiles(room: RoomInstance): { w: number; h: number } {
  const c = rotatedCells(ROOM_TEMPLATES[room.template], room.rotation);
  return { w: c.w * CELL_TILES, h: c.h * CELL_TILES };
}

/** Local template tile → tile inside the rotated room. */
export function localToRoom(room: RoomInstance, p: TilePos): TilePos {
  const t = templateTiles(room);
  return rotateLocal(p, room.rotation, t.w, t.h);
}

/** Tile inside the rotated room → local template tile. */
export function roomToLocal(room: RoomInstance, p: TilePos): TilePos {
  const r = roomTiles(room);
  return rotateLocal(p, ((360 - room.rotation) % 360) as Rotation, r.w, r.h);
}

/** The template character at a local tile. */
export function templateChar(room: RoomInstance, p: TilePos): string {
  return ROOM_TEMPLATES[room.template].rows[p.y]?.[p.x] ?? '#';
}

/** Local tiles of the door lanes: 3 tiles in from each door's centre. Only barricades may stand there. */
export function doorLaneTiles(room: RoomInstance): Set<string> {
  const t = ROOM_TEMPLATES[room.template];
  const w = t.cellsW * CELL_TILES;
  const h = t.cellsH * CELL_TILES;
  const out = new Set<string>();
  const mid = DOOR_OFFSETS[1];
  for (const d of t.doors) {
    const base = d.seg * CELL_TILES + mid;
    for (let k = 1; k <= 3; k++) {
      if (d.side === 'N') out.add(`${base},${k}`);
      if (d.side === 'S') out.add(`${base},${h - 1 - k}`);
      if (d.side === 'W') out.add(`${k},${base}`);
      if (d.side === 'E') out.add(`${w - 1 - k},${base}`);
    }
  }
  return out;
}

/** Why a placement can't go on this local tile, or null if it can. */
export type PlacementKind = { kind: 'monster'; type: MonsterId } | { kind: 'trap'; type: TrapId };

export function placementProblem(room: RoomInstance, tile: TilePos, p: PlacementKind & { id?: string }): string | null {
  const ch = templateChar(room, tile);
  if (ch !== '.') return ch === 'S' ? 'helten starter her' : 'ikke gulv';
  if (p.kind === 'monster' && isBossId(p.type) && !isBossRoom(room.template)) return 'sluttbossen må stå i bossrommet';
  if (!(p.kind === 'trap' && p.type === 'barricade') && doorLaneTiles(room).has(`${tile.x},${tile.y}`)) return 'døråpningen må være fri (bare barrikader)';
  const other = room.placements.find((q) => q.id !== p.id && q.tile.x === tile.x && q.tile.y === tile.y);
  if (other) return 'ruten er opptatt';
  return null;
}

/** Cells covered by a room after rotation. */
export function roomCells(room: RoomInstance): TilePos[] {
  const c = rotatedCells(ROOM_TEMPLATES[room.template], room.rotation);
  const out: TilePos[] = [];
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) out.push({ x: room.cell.x + x, y: room.cell.y + y });
  return out;
}

export function roomFits(c: Castle, room: RoomInstance, ignoreId?: string): boolean {
  const taken = new Set<string>();
  for (const r of c.rooms) if (r.id !== ignoreId) for (const cell of roomCells(r)) taken.add(`${cell.x},${cell.y}`);
  return roomCells(room).every((cell) => cell.x >= 0 && cell.y >= 0 && cell.x < CASTLE_CELLS && cell.y < CASTLE_CELLS && !taken.has(`${cell.x},${cell.y}`));
}

let idCounter = 0;
/** Short unique id for new rooms and placements. */
export function newId(prefix: string): string {
  idCounter = (idCounter + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}`;
}

/** A small castle every new player starts with. */
export function starterCastle(ownerId: string, name: string): Castle {
  return {
    schemaVersion: 1,
    id: `castle-${ownerId}`,
    ownerId,
    name,
    version: 1,
    heartLevel: 1,
    rooms: [
      { id: 'inngang', template: 'entrance', cell: { x: 2, y: 4 }, rotation: 0, placements: [] },
      {
        id: 'hall',
        template: 'hall',
        cell: { x: 2, y: 3 },
        rotation: 0,
        placements: [
          { id: 's1', kind: 'monster', type: 'snotling', tile: { x: 4, y: 5 } },
          { id: 's2', kind: 'monster', type: 'snotling', tile: { x: 8, y: 5 } },
          { id: 's3', kind: 'monster', type: 'snotling', tile: { x: 6, y: 8 } },
          { id: 'p1', kind: 'trap', type: 'spikes', tile: { x: 5, y: 6 } },
          { id: 'p2', kind: 'trap', type: 'spikes', tile: { x: 7, y: 6 } },
        ],
      },
      { id: 'korridor', template: 'corridor', cell: { x: 2, y: 2 }, rotation: 0, placements: [{ id: 's4', kind: 'monster', type: 'snotling', tile: { x: 6, y: 4 } }] },
      { id: 'skattkammer', template: 'treasure', cell: { x: 2, y: 1 }, rotation: 0, placements: [{ id: 'boss', kind: 'monster', type: 'troll_chieftain', tile: { x: 6, y: 5 } }] },
    ],
    validation: null,
  };
}
