// Shared data contract for the whole game.
// The editor writes a Castle, the AI generator creates one, the raid
// simulation reads one and the database stores one as JSON.
// core/ must never import from game/, ui/ or any backend code.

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
  | 'longhall';

export type MonsterId =
  | 'snotling'
  | 'skeleton_archer'
  | 'troll'
  | 'shaman'
  | 'bomb_beetle'
  | 'shield_guard'
  | 'fire_imp'
  | 'mimic';

export type TrapId =
  | 'spikes'
  | 'flamethrower'
  | 'slime'
  | 'barricade'
  | 'hamster_wheel'
  | 'arrow_trap'
  | 'bear_trap'
  | 'powder_barrel';

/** The weapon type picks the class (see design doc "Helten: våpenet er klassen"). */
export type ClassId = 'knight' | 'hunter';

export interface TilePos {
  x: number;
  y: number;
}

export type Placement =
  | { id: string; kind: 'monster'; type: MonsterId; tile: TilePos }
  | { id: string; kind: 'trap'; type: TrapId; tile: TilePos; rotation?: Rotation };

export interface RoomInstance {
  id: string;
  template: RoomTemplateId;
  /** Top-left cell of the room's footprint on the macro grid, after rotation. */
  cell: TilePos;
  rotation: Rotation;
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
}

export interface Castle {
  schemaVersion: 1;
  id: string;
  /** null = AI castle. */
  ownerId: string | null;
  name: string;
  version: number;
  heartLevel: number;
  rooms: RoomInstance[];
  /** null = not live yet. */
  validation: Validation | null;
}

export type ProfileType = 'junior' | 'standard';
