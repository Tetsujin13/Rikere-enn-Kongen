// Shared data contract for the whole game.
// The editor writes a Castle, the AI generator creates one, the raid
// simulation reads one and the database stores one as JSON.
// core/ must never import from game/, ui/ or any backend code.

import type { PieceId, DecorId, TilesetId } from './dungeon/tilesets';
import type { FormId } from './dungeon/outline';
import type { MobId } from './mobs';

export type Rotation = 0 | 90 | 180 | 270;

export type RoomTemplateId =
  | 'entrance'
  | 'treasure'
  | 'corridor'
  | 'corner'
  | 'hall'
  | 'tjunction'
  | 'cross'
  | 'pillarhall'
  | 'bridge'
  | 'maze'
  | 'arena'
  | 'dining'
  | 'longhall'
  | 'throne'
  | 'crypt'
  | 'lava_court'
  | 'great_hall'
  | 'pit_arena'
  | 'cathedral'
  // Floors: stairs to the cellar and the tower, and hidden rooms.
  | 'spiral_down'
  | 'spiral_up'
  | 'cellar_stairs'
  | 'secret_room';

/** Floors of a castle: the cellar, the castle floor and the tower. */
export const FLOORS = [-1, 0, 1] as const;
export type FloorId = (typeof FLOORS)[number];
export const FLOOR_NAMES: Record<FloorId, string> = { [-1]: 'Kjelleren', 0: 'Slottet', 1: 'Tårnet' };

export type MonsterId =
  | 'snotling'
  | 'skeleton_archer'
  | 'troll'
  | 'shaman'
  | 'bomb_beetle'
  | 'shield_guard'
  | 'fire_imp'
  | 'mimic'
  // Final bosses: exactly one stands in the treasure room and seals the vault.
  | 'troll_chieftain'
  | 'snot_king'
  | 'fire_witch';

export const BOSS_IDS = ['troll_chieftain', 'snot_king', 'fire_witch'] as const;
export type BossId = (typeof BOSS_IDS)[number];
export const isBossId = (id: MonsterId): id is BossId => (BOSS_IDS as readonly string[]).includes(id);

export type TrapId =
  | 'spikes'
  | 'flamethrower'
  | 'slime'
  | 'barricade'
  | 'hamster_wheel'
  | 'arrow_trap'
  | 'bear_trap'
  | 'powder_barrel'
  /** Hidden hatch: whoever steps on it falls to the floor below. */
  | 'trapdoor'
  /** Bonus chest: sealed while an elite monster in the same room is alive. */
  | 'bonus_chest';

/** The weapon type picks the class (see design doc "Helten: våpenet er klassen"). */
export type ClassId = 'warrior' | 'paladin' | 'deathknight' | 'shaman' | 'hunter' | 'rogue' | 'druid' | 'priest' | 'mage' | 'warlock';
export const CLASS_IDS: readonly ClassId[] = ['warrior', 'paladin', 'deathknight', 'shaman', 'hunter', 'rogue', 'druid', 'priest', 'mage', 'warlock'];

/** Old class ids (before ten classes) and what they became. */
export const LEGACY_CLASSES: Record<string, ClassId> = { knight: 'warrior', barbarian: 'warrior' };

export function toClassId(v: unknown): ClassId {
  const s = typeof v === 'string' ? v : '';
  return (CLASS_IDS as readonly string[]).includes(s) ? (s as ClassId) : (LEGACY_CLASSES[s] ?? 'warrior');
}

export interface TilePos {
  x: number;
  y: number;
}

export type Placement =
  | {
      id: string;
      kind: 'monster';
      type: MonsterId;
      tile: TilePos;
      /** Elite: a stronger mid-way boss with an extra ability. Guards bonus chests in its room. */
      elite?: boolean;
    }
  | { id: string; kind: 'trap'; type: TrapId; tile: TilePos; rotation?: Rotation };

export interface RoomInstance {
  id: string;
  template: RoomTemplateId;
  /** Top-left cell of the room's footprint on the macro grid, after rotation. */
  cell: TilePos;
  rotation: Rotation;
  /** Which floor the room is on (stairs also fill the same cell one floor up or down). Default 0. */
  floor?: number;
  /** Tile coordinates are local to the template, before rotation. */
  placements: Placement[];
}

export interface Validation {
  /** The castle version that was validated. */
  castleVersion: number;
  /** Hash of rooms/doors; decides soft vs. full change (M3). */
  structureHash: string;
  bpAtValidation: number;
  targetTimeMs: number;
  /** Monsters the owner did not kill while validating start asleep. */
  sleepingPlacementIds: string[];
  /** Castle schema the castle had when validated; older ones need a new run. */
  schema?: number;
}

/** A floor plan drawn in metres (1 tile = 1 m): open areas, pillars and what stands where. */
/** The way a slope climbs. */
export type Side4 = 'N' | 'E' | 'S' | 'W';

export interface CastleLayout {
  /** How it looks (default: the plain dungeon kit). */
  look?: TilesetId;
  /** Rooms and corridors, carved in order. Areas with the same `room` are one room. */
  areas: { x: number; y: number; w: number; h: number; room: number; /** Ceiling height above its floor in metres (default 5). */ ceiling?: number; /** Height of the floor (the low end of a slope). */ floor?: number; /** Slopes: metres climbed towards `up`, on steps or as a bare hill. */ rise?: number; up?: Side4; steps?: boolean; /** No roof: open sky over it. */ open?: boolean; /** What it was laid out as, the shape of its outline, and what makes it different from the next one like it. */ kind?: PieceId; form?: FormId; seed?: number; pillars?: boolean }[];
  /** Top-left corner of each 2 × 2 m pillar. */
  pillars?: TilePos[];
  start: TilePos;
  vault: TilePos;
  placements: ({ id: string; tile: TilePos; room: number } & (
    | {
        kind: 'monster';
        type: MonsterId;
        elite?: boolean;
        /** Who it is (see mobs.ts); default: the plain monster. */
        skin?: MobId;
        /** Metres at which it notices you. */
        aggro?: number;
        /** Wakes together with everyone in the same group, and nobody else. */
        group?: string;
      }
    | { kind: 'trap'; type: TrapId; rotation?: Rotation; /** Not drawn until a hero is close. */ hidden?: boolean }
  ))[];
  decor?: { piece: DecorId; tile: TilePos; rotation: Rotation }[];
  /** People who stand about: nobody walks through them. */
  folk?: { x: number; y: number }[];
}

export interface Castle {
  /** 1 = placements on the old 13-tile grid (migrated on load), 2 = current. */
  schemaVersion: 1 | 2 | 3;
  id: string;
  /** null = AI castle. */
  ownerId: string | null;
  /** Dungeons: the difficulty and (Mytisk) the week's affixes this castle is played at. */
  difficulty?: 'normal' | 'elite' | 'heroic' | 'mythic';
  affixes?: ('fortified' | 'tyrannical' | 'raging' | 'bolstering' | 'volcanic')[];
  name: string;
  version: number;
  heartLevel: number;
  rooms: RoomInstance[];
  /** 'wow': World of Warcraft distances and running speeds (see wowScale.ts). */
  scale?: 'wow';
  /** A hand-drawn floor plan in metres, stamped beside or instead of rooms. */
  layout?: CastleLayout;
  /** null = not live yet. */
  validation: Validation | null;
  /**
   * Monster level for a raid, set when the raid starts (the owner's hero
   * level for player castles, the raider's level for AI castles).
   */
  monsterLevel?: number;
}

export type ProfileType = 'junior' | 'standard';
