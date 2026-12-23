// What the game asks of anyone who moves: heroes, monsters and town folk all
// answer to the same few calls, whatever moves them inside.

import type { Look } from '../core/hero/look';
import type * as THREE from 'three';
import type { MobId } from '../core/mobs';
import type { ClassId } from '../core/types';
import { createCastHero, createMob } from './cast/cast';
import type { MoveId } from './cast/moves';
import type { FigureLight } from './cast/sculpt';

export type Base = 'Knight' | 'Skeleton';
/** How the character fights, which picks its moves. */
export type Style = 'twohand' | 'onehand' | 'dual' | 'ranged' | 'caster' | 'unarmed';

export interface Actor {
  root: THREE.Group;
  /** Materials of this actor only: safe to flash. */
  materials: THREE.MeshStandardMaterial[];
  /** What it holds in its hands (for weapon glow). */
  held: THREE.Object3D[];
  height: number;
  style: Style;
  base: Base;
  /** Loop clip for standing, running, casting. */
  loop(name: 'idle' | 'combat' | 'run' | 'channel' | 'pose', speed?: number): void;
  /** One-shot clip; holds the last frame if `hold`. Returns its length in seconds. */
  once(name: 'attack' | 'special' | 'cast' | 'shoot' | 'hit' | 'death' | 'dodge' | 'cheer' | 'awaken' | 'block', opts?: { speed?: number; hold?: boolean; duration?: number }): number;
  /** True while a one-shot is playing. */
  busy(): boolean;
  /** The running loop at a real speed in metres per second (negative: backwards), so the feet don't slide. */
  runAt(mps: number, size?: number): void;
  /** Running? Then attacks play on the upper body while the legs keep going. */
  setMoving(on: boolean): void;
  /** Turns the hips towards the way the feet go (radians) while the chest keeps facing ahead. */
  turnLegs?(angle: number): void;
  /** A named move (see cast/moves.ts); `hitIn`: the blow lands this many seconds from now. */
  act?(name: MoveId, opts?: { duration?: number; speed?: number; hitIn?: number; loop?: boolean }): number;
  /** The next blow of its weapon, landing `hitIn` seconds from now. */
  swing?(hitIn: number): number;
  /** A dodge roll straight ahead (turn the figure first). */
  roll?(angle: number, duration?: number): number;
  /** Off the ground: 1 on the way up, −1 on the way down; null = standing. */
  air?(way: number | null): void;
  /** Came down, softly (0) or hard (1). */
  land?(power: number): void;
  /** Shaken by a blow, without stopping what it does. `side`: -1 … 1. */
  flinch?(side: number, power: number): void;
  /** Stops for a blink: a blow that bit. */
  hold?(seconds: number): void;
  /** Keeps its guard up. */
  guard?(on: boolean): void;
  /** What it is doing right now, if anything. */
  doing?(): string | null;
  /** Light of the place on a sculpted figure. */
  light?: FigureLight;
  update(dt: number): void;
  dispose(): void;
}

export const createHeroActor = (classId: ClassId, look?: Look): Actor | null => (look ? createCastHero(classId, look) : createCastHero(classId));
export const createMonsterActor = (skin?: MobId): Actor | null => (skin ? createMob(skin) : null);
