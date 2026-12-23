// A dungeon as the player builds it: rooms, groups of mobs, traps and
// decoration, all in metres. toCastle() turns it into the floor plan the
// simulation and the renderer already understand.

import { buildCastleMap } from '../castleMap';
import { areaGrid } from './height';
import { FORMS, NATURAL, outlinesOf, type FormId } from './outline';
import { nearestRoom, roomFor } from './relief';
import { MOBS, mobDef, type MobId } from '../mobs';
import { TRAPS } from '../content';
import type { Castle, CastleLayout, Rotation, Side4, TilePos, TrapId } from '../types';
import { DECOR, PIECES, TILESET_IDS, type DecorId, type PieceId, type TilesetId } from './tilesets';

export const DUNGEON_SIZE = 150;
/** Rock kept round the edge. */
export const DUNGEON_MARGIN = 3;
export const AGGRO_MIN = 4;
export const AGGRO_MAX = 30;
export const AGGRO_DEFAULT = 14;
export const MAX_MOBS = 90;
export const MAX_TRAPS = 60;
export const MAX_DECOR = 200;

export interface DungeonRoom {
  id: string;
  kind: PieceId;
  x: number;
  y: number;
  w: number;
  h: number;
  ceiling: number;
  pillars: boolean;
  /** Slopes: metres climbed towards `up`. */
  rise?: number;
  up?: Side4;
  /** No roof: open sky over it (your own castle). */
  open?: boolean;
  /** The shape of its walls (default: the game picks one that suits the place). */
  form?: FormId;
}

export interface DungeonGroup {
  id: string;
  name: string;
  /** Metres at which its mobs notice you. */
  aggro: number;
  /** One wakes, all wake. */
  linked: boolean;
}

export interface DungeonMob {
  id: string;
  mob: MobId;
  x: number;
  y: number;
  /** Which group it fights with; none = alone. */
  group: string | null;
  /** Its own noticing range (alone, or to differ from its group). */
  aggro?: number;
  elite?: boolean;
}

export interface DungeonTrap {
  id: string;
  type: TrapId;
  x: number;
  y: number;
  rotation: Rotation;
  /** Can't be seen until you're close. */
  hidden: boolean;
}

export interface DungeonDecor {
  id: string;
  piece: DecorId;
  x: number;
  y: number;
  rotation: Rotation;
}

export interface Dungeon {
  schema: 1;
  id: string;
  name: string;
  tileset: TilesetId;
  /** Monster level. */
  level: number;
  /** Seconds before the treasure locks. */
  timeLimit: number;
  rooms: DungeonRoom[];
  groups: DungeonGroup[];
  mobs: DungeonMob[];
  traps: DungeonTrap[];
  decor: DungeonDecor[];
  start: TilePos;
  vault: TilePos;
}

let counter = 0;
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const inRoom = (r: DungeonRoom, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** The topmost room on a tile (later rooms lie on top). */
export function roomAt(d: Pick<Dungeon, 'rooms'>, x: number, y: number): DungeonRoom | null {
  for (let i = d.rooms.length - 1; i >= 0; i--) if (inRoom(d.rooms[i]!, x, y)) return d.rooms[i]!;
  return null;
}

/** Corners of the 2 × 2 m pillars in a room: two rows along its long side, clear of the ends. */
export function pillarSpots(r: Pick<DungeonRoom, 'x' | 'y' | 'w' | 'h' | 'pillars'>): TilePos[] {
  if (!r.pillars) return [];
  const tall = r.h >= r.w;
  const long = tall ? r.h : r.w;
  const short = tall ? r.w : r.h;
  if (short < 18 || long < 14) return [];
  const inset = Math.round(short * 0.24);
  const n = Math.max(1, Math.floor((long - 6) / 11));
  const out: TilePos[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.round((long * (i + 0.5)) / n) - 1;
    for (const s of [inset - 1, short - inset - 1]) out.push(tall ? { x: r.x + s, y: r.y + a } : { x: r.x + a, y: r.y + s });
  }
  return out;
}

export function makeRoom(kind: PieceId, x: number, y: number, size?: { w: number; h: number }): DungeonRoom {
  const p = PIECES[kind];
  return { id: newId('r'), kind, x, y, w: size?.w ?? p.w, h: size?.h ?? p.h, ceiling: p.ceiling, pillars: 'pillars' in p && !!p.pillars, ...('rise' in p ? { rise: p.rise, up: 'N' as const } : {}) };
}

export const RISE_MAX = 10;

/**
 * Works out how high every room lies: the entrance is at 0, rooms that touch
 * share a floor, and whatever lies beyond the top of a slope is lifted (or,
 * coming from the top, lowered). The builder never types a height.
 */
export function roomLevels(d: Pick<Dungeon, 'rooms' | 'start'>): number[] {
  const n = d.rooms.length;
  const own = areaGrid({ areas: d.rooms.map((r, i) => ({ x: r.x, y: r.y, w: r.w, h: r.h, room: i })) }, DUNGEON_SIZE, DUNGEON_SIZE);
  /** touch[a] = b → which sides of a it meets b on. */
  const touch: Map<number, Set<Side4>>[] = Array.from({ length: n }, () => new Map());
  const sides: [Side4, number, number][] = [['E', 1, 0], ['W', -1, 0], ['S', 0, 1], ['N', 0, -1]];
  for (let y = 1; y < DUNGEON_SIZE - 1; y++)
    for (let x = 1; x < DUNGEON_SIZE - 1; x++) {
      const a = own[y * DUNGEON_SIZE + x]!;
      if (a < 0) continue;
      for (const [side, dx, dy] of sides) {
        const b = own[(y + dy) * DUNGEON_SIZE + x + dx]!;
        if (b < 0 || b === a) continue;
        const set = touch[a]!.get(b) ?? new Set<Side4>();
        set.add(side);
        touch[a]!.set(b, set);
      }
    }
  const flip: Record<Side4, Side4> = { N: 'S', S: 'N', E: 'W', W: 'E' };
  /** Height of room r (relative to its own low floor) where it meets side s; null = no way through there. */
  const at = (r: DungeonRoom, s: Side4): number | null => (!r.rise ? 0 : s === r.up ? r.rise : s === flip[r.up ?? 'N'] ? 0 : null);
  const level: (number | null)[] = d.rooms.map(() => null);
  const first = Math.max(0, own[d.start.y * DUNGEON_SIZE + d.start.x] ?? 0);
  const order = [first, ...d.rooms.map((_, i) => i)];
  for (const seed of order) {
    if (n === 0 || level[seed] !== null) continue;
    level[seed] = 0;
    const queue = [seed];
    while (queue.length > 0) {
      const a = queue.shift()!;
      for (const [b, met] of touch[a]!) {
        if (level[b] !== null) continue;
        for (const s of met) {
          const here = at(d.rooms[a]!, s);
          const there = at(d.rooms[b]!, flip[s]);
          if (here === null || there === null) continue;
          level[b] = level[a]! + here - there;
          queue.push(b);
          break;
        }
      }
    }
  }
  return level.map((v) => v ?? 0);
}

/** The rooms as the simulation knows them. */
export function areasOf(d: Pick<Dungeon, 'rooms' | 'start'>): CastleLayout['areas'] {
  const levels = roomLevels(d);
  return d.rooms.map((r, i) => ({ x: r.x, y: r.y, w: r.w, h: r.h, room: i, ceiling: r.ceiling, floor: levels[i]!, kind: r.kind, seed: r.x * 7 + r.y * 13 + r.w, ...(r.form && r.form !== 'auto' ? { form: r.form } : {}), ...(r.pillars ? { pillars: true } : {}), ...(r.rise ? { rise: r.rise, up: r.up ?? 'N', steps: r.kind === 'trapp' } : {}), ...(r.open ? { open: true } : {}) }));
}

export function toCastle(input: Dungeon): Castle {
  const areas = areasOf(input), { outlines } = outlinesOf(areas, NATURAL.has(input.tileset));
  // Walls are seldom straight: whoever would stand in one takes a step into the room.
  const used = new Set<string>();
  const stand = <T extends TilePos>(p: T, r: number, keep = true): T => {
    const i = input.rooms.indexOf(roomAt(input, p.x, p.y)!), o = outlines[i];
    if (!o) return p;
    const q = nearestRoom(o, p, r, (x, y) => (keep && used.has(`${x},${y}`)) || roomAt(input, x, y) !== input.rooms[i]) ?? p;
    if (keep) used.add(`${q.x},${q.y}`);
    return { ...p, x: q.x, y: q.y };
  };
  const vault = stand(input.vault, 2), start = stand(input.start, 1.6);
  const d: Dungeon = { ...input, vault, start, mobs: input.mobs.map((m) => (MOBS[m.mob] ? stand(m, mobDef(m.mob).boss ? 3 : 1.25) : m)), traps: input.traps.map((t) => stand(t, 1.1)), decor: input.decor.map((p) => (p.piece === 'teppe' ? p : stand(p, DECOR[p.piece].solid ? 1.35 : 0.8))) };
  // Leave out what no longer stands on a floor (a room was moved away): the builder marks it red.
  const pillars = d.rooms.flatMap((r) => pillarSpots(r).filter((p) => roomAt(d, p.x, p.y)?.id === r.id && roomFor(outlines[d.rooms.indexOf(r)]!, p.x + 1, p.y + 1, 2.4)));
  const blocked = new Set<string>();
  for (const p of pillars) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) blocked.add(`${p.x + dx},${p.y + dy}`);
  blocked.add(`${d.vault.x},${d.vault.y}`);
  const free = (x: number, y: number) => !!roomAt(d, x, y) && !blocked.has(`${x},${y}`);
  const roomIndex = (x: number, y: number) => d.rooms.indexOf(roomAt(d, x, y)!);
  const decor = d.decor.filter((p) => free(p.x, p.y));
  for (const p of decor) if (DECOR[p.piece].solid) blocked.add(`${p.x},${p.y}`);
  const groups = new Map(d.groups.map((g) => [g.id, g]));

  const placements: CastleLayout['placements'] = [];
  for (const m of d.mobs) {
    if (!free(m.x, m.y) || !(m.mob in MOBS)) continue;
    const g = m.group ? groups.get(m.group) : undefined;
    const def = mobDef(m.mob);
    placements.push({
      id: m.id,
      kind: 'monster',
      type: def.type,
      tile: { x: m.x, y: m.y },
      room: roomIndex(m.x, m.y),
      skin: m.mob,
      aggro: m.aggro ?? g?.aggro ?? AGGRO_DEFAULT,
      ...(g?.linked ? { group: g.id } : {}),
      ...(m.elite && !def.boss ? { elite: true } : {}),
    });
  }
  for (const t of d.traps) {
    if (!free(t.x, t.y)) continue;
    placements.push({ id: t.id, kind: 'trap', type: t.type, tile: { x: t.x, y: t.y }, room: roomIndex(t.x, t.y), rotation: t.rotation, ...(t.hidden && !TRAPS[t.type].blocks ? { hidden: true } : {}) });
  }
  const layout: CastleLayout = {
    look: d.tileset,
    areas,
    pillars,
    start: d.start,
    vault: d.vault,
    placements,
    decor: decor.map((p) => ({ piece: p.piece, tile: { x: p.x, y: p.y }, rotation: p.rotation })),
  };
  return { schemaVersion: 3, id: d.id, ownerId: null, name: d.name, version: 1, heartLevel: 10, validation: null, scale: 'wow', monsterLevel: d.level, rooms: [], layout };
}

/** What stops a dungeon from being played, in the player's own words. Empty = ready. */
export function dungeonProblems(d: Dungeon): string[] {
  if (d.rooms.length === 0) return ['Legg ut minst ett rom.'];
  const out: string[] = [];
  if (!roomAt(d, d.start.x, d.start.y)) out.push('Inngangen må stå i et rom.');
  if (!roomAt(d, d.vault.x, d.vault.y)) out.push('Skattkisten må stå i et rom.');
  if (d.rooms.some((a, i) => d.rooms.some((b, j) => j > i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))) out.push('To rom ligger oppå hverandre. La dem møtes kant i kant.');
  const bosses = d.mobs.filter((m) => mobDef(m.mob).boss).length;
  if (bosses === 0) out.push('Sett ut en boss.');
  if (bosses > 1) out.push('Det kan bare være én boss.');
  const spots = new Set<string>();
  const lost = [...d.mobs, ...d.traps].filter((m) => {
    const key = `${m.x},${m.y}`;
    const twice = spots.has(key);
    spots.add(key);
    return twice || !roomAt(d, m.x, m.y) || (m.x === d.vault.x && m.y === d.vault.y);
  }).length;
  if (lost > 0) out.push(`${lost} fiender eller feller står utenfor gulvet eller oppå hverandre.`);
  if (out.length === 0) out.push(...buildCastleMap(toCastle(d)).errors.map((e) => e.replace('Slottet', 'Dungeonen')));
  return out;
}

/** Reads a saved or pasted dungeon; anything unknown or out of bounds is dropped. */
export function readDungeon(raw: unknown): Dungeon | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<Dungeon>;
  if (o.schema !== 1 || !Array.isArray(o.rooms) || !Array.isArray(o.mobs)) return null;
  const int = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : dflt);
  const pos = (v: unknown) => int(v, DUNGEON_MARGIN, DUNGEON_SIZE - DUNGEON_MARGIN - 1, DUNGEON_MARGIN);
  const rot = (v: unknown): Rotation => (v === 90 || v === 180 || v === 270 ? v : 0);
  const str = (v: unknown, dflt: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : dflt);
  const list = <T,>(v: unknown, max: number): T[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object').slice(0, max) as T[]) : []);
  const groups = list<DungeonGroup>(o.groups, 40).map((g, i) => ({ id: str(g.id, `g${i}`), name: str(g.name, `Gruppe ${i + 1}`), aggro: int(g.aggro, AGGRO_MIN, AGGRO_MAX, AGGRO_DEFAULT), linked: g.linked !== false }));
  const known = new Set(groups.map((g) => g.id));
  return {
    schema: 1,
    id: str(o.id, newId('d')),
    name: str(o.name, 'Min dungeon'),
    tileset: TILESET_IDS.find((t) => t === o.tileset) ?? 'solkloster',
    level: int(o.level, 1, 100, 30),
    timeLimit: int(o.timeLimit, 60, 1800, 600),
    rooms: list<DungeonRoom>(o.rooms, 40).filter((r) => r.kind in PIECES).map((r, i) => {
      const x = pos(r.x);
      const y = pos(r.y);
      return { id: str(r.id, `r${i}`), kind: r.kind, x, y, w: int(r.w, 4, DUNGEON_SIZE - DUNGEON_MARGIN - x, 8), h: int(r.h, 4, DUNGEON_SIZE - DUNGEON_MARGIN - y, 8), ceiling: int(r.ceiling, 4, 20, 8), pillars: !!r.pillars, ...(typeof r.form === 'string' && r.form in FORMS && r.form !== 'auto' ? { form: r.form } : {}), ...('rise' in PIECES[r.kind] ? { rise: int(r.rise, 1, RISE_MAX, 5), up: r.up === 'E' || r.up === 'S' || r.up === 'W' ? r.up : ('N' as const) } : {}) };
    }),
    groups,
    mobs: list<DungeonMob>(o.mobs, MAX_MOBS).filter((m) => typeof m.mob === 'string' && m.mob in MOBS).map((m, i) => ({ id: str(m.id, `m${i}`), mob: m.mob, x: pos(m.x), y: pos(m.y), group: m.group && known.has(m.group) ? m.group : null, ...(typeof m.aggro === 'number' ? { aggro: int(m.aggro, AGGRO_MIN, AGGRO_MAX, AGGRO_DEFAULT) } : {}), ...(m.elite ? { elite: true } : {}) })),
    traps: list<DungeonTrap>(o.traps, MAX_TRAPS).filter((t) => t.type in TRAPS).map((t, i) => ({ id: str(t.id, `t${i}`), type: t.type, x: pos(t.x), y: pos(t.y), rotation: rot(t.rotation), hidden: !!t.hidden })),
    decor: list<DungeonDecor>(o.decor, MAX_DECOR).filter((t) => t.piece in DECOR).map((t, i) => ({ id: str(t.id, `p${i}`), piece: t.piece, x: pos(t.x), y: pos(t.y), rotation: rot(t.rotation) })),
    start: { x: pos(o.start?.x), y: pos(o.start?.y) },
    vault: { x: pos(o.vault?.x), y: pos(o.vault?.y) },
  };
}
