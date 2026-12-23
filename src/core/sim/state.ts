// Plain state objects for the raid simulation. Numbers only, so the whole
// state can be hashed, compared and (later) sent to the server.

import type { RunState } from './runLogic';
import type { MobId } from '../mobs';
import type { ClassId, MonsterId, TrapId } from '../types';
import type { Loadout } from '../hero/hero';
import type { AllyDef, Form, Fx } from '../combat/types';
import type { StatMods } from '../hero/stats';

/**
 * 'won' = reached the treasure in time. 'bossOnly' = the time ran out, but
 * the final boss was beaten in overtime: boss loot, no treasure.
 */
export type RaidStatus = 'running' | 'won' | 'lost' | 'bossOnly';

/** Why a raid ended. */
export type EndReason = 'treasure' | 'timeout' | 'wipe' | 'bossOnly';

/** What the hero has selected: a monster or a breakable trap. */
export interface TargetRef {
  kind: 'monster' | 'trap';
  id: number;
}

export interface Resources {
  rage: number;
  energy: number;
  mana: number;
  focus: number;
  runic: number;
  /** Ticks until each of the six runes is back (0 = ready). */
  runes: number[];
  combo: number;
  shards: number;
}

export interface CastState {
  slot: number;
  ticks: number;
  total: number;
  /** Times this cast was pushed back by damage (at most 3 count). */
  pushes?: number;
  /** Channels: effects still to apply. */
  pulsesLeft: number;
  target: TargetRef | null;
}

export interface HeroState {
  /** Index in RaidSim.heroes (0 leads the group). */
  id: number;
  classId: ClassId;
  x: number;
  y: number;
  /** Facing, unit vector. */
  fx: number;
  fy: number;
  hp: number;
  maxHp: number;
  /** Ticks of the swing/shot animation (for the renderer). */
  swingTicks: number;
  /** Selected target. */
  target: TargetRef | null;
  /** Auto-attack is on (after attacking or using an ability on a target). */
  autoAttack: boolean;
  /** Ticks until the next auto-attack swing. */
  swingTimer: number;
  /** Off-hand swing timer (dual wield). */
  offTimer: number;
  /** Global cooldown, ticks. */
  /** Where the player steers: along the walk, else the way the hero looks. */
  headX: number;
  headY: number;
  gcd: number;
  /** Cooldown ticks per action bar slot. */
  cooldowns: number[];
  cast: CastState | null;
  /** Pressed during a cast or the global cooldown: fires when ready. */
  queued: number;
  queuedTicks: number;
  res: Resources;
  form: Form;
  /** Damage soak left, and ticks until it fades. */
  absorb: number;
  absorbTicks: number;
  hots: { id: string; perTick: number; every: number; next: number; left: number }[];
  /** A charge in progress (rush to the target, then hit). */
  charge: { ticks: number; stepX: number; stepY: number; stun: number } | null;
  /** Kept for the renderer's spin animation. */
  whirlTicks: number;
  /** Active loadout (index into loadouts) and both specs' loadouts. */
  loadouts: Loadout[];
  spec: number;
  buffs: { ticks: number; mods: StatMods; id: string }[];
  /** Dual spec: ticks left of the swap cast, 0 = not swapping. */
  swapTicks: number;
  lastHurtTick: number;
  /** Last tick the hero dealt or took damage (out of combat after a few seconds). */
  lastCombatTick: number;
  dashCooldown: number;
  /** Breath for rolling and sprinting. */
  stamina: number;
  maxStamina: number;
  /** Ticks until it starts coming back. */
  staminaRest: number;
  /** Sprinting this tick. */
  sprinting: boolean;
  /** Ran dry: no sprint before it has caught its breath. */
  winded: boolean;
  /** Ticks after an ability before the hero runs on. */
  sprintLock: number;
  /** Height of the feet, and the speed up. */
  z: number;
  vz: number;
  /** Feet on something. */
  grounded: boolean;
  /** Presses a moment too early still jump on landing, a moment too late still jump off the edge. */
  jumpTicks: number;
  coyote: number;
  /** Walks up to the target by itself for this long (a blow was asked for from too far off). */
  chase: number;
  /** You chose the target yourself not long ago: nobody changes it for you. */
  picked: number;
  /** The last spot with room to stand. */
  safeX: number;
  safeY: number;
  wedged: number;
  dashTicks: number;
  dashX: number;
  dashY: number;
  invulnerableTicks: number;
  dead: boolean;
  respawnTicks: number;
  room: number;
  checkpointX: number;
  checkpointY: number;
  potions: number;
  potionCooldown: number;
  slowTicks: number;
  rootTicks: number;
  /** Stairs are ignored until this tick (so you don't bounce straight back). */
  portalLock: number;
  /** What this run has given the hero so far. */
  run: RunState;
}

/** A pet, totem or summoned helper. */
export interface AllyState {
  id: number;
  /** The hero who summoned it. */
  owner: number;
  def: AllyDef;
  x: number;
  y: number;
  /** Ticks left (−1 = until the raid ends). */
  ticksLeft: number;
  attackTimer: number;
  pulseTimer: number;
}

export type MonsterMode = 'idle' | 'dormant' | 'chase' | 'windup' | 'recover' | 'fuse' | 'dead';

export interface MonsterState {
  id: number;
  /** Damage multiplier from affixes (Forsterket, Tyrannisk, Styrkende). */
  dmgMult: number;
  /** Times it was strengthened by a fallen friend (Styrkende). */
  bolster: number;
  /** Threat per hero (index = hero id); only used in a group. */
  threat: number[];
  /** The hero it is after right now. */
  targetHero: number;
  placementId: string;
  /** Who it is, its own noticing range, and the group it wakes with (built dungeons). */
  skin?: MobId;
  aggro?: number;
  group?: string;
  /** Bosses at WoW scale: ticks until the next special attack may start. */
  restTicks?: number;
  /** When each special was last used (tick). */
  usedAt?: number[];
  type: MonsterId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mode: MonsterMode;
  aware: boolean;
  /** Not killed while the owner validated: barely notices anything until hit. */
  asleep: boolean;
  modeTicks: number;
  attackCooldown: number;
  fx: number;
  fy: number;
  slowTicks: number;
  rootTicks: number;
  /** Where a lobbed fireball will land (set at windup start). */
  aimX: number;
  aimY: number;
  pulseTicks: number;
  /** Mid-way boss: stronger, stays in its room, guards bonus chests. */
  elite: boolean;
  /** Final boss: seals the vault while alive. */
  boss: boolean;
  /** Below half HP: faster attacks. */
  enraged: boolean;
  /** Room it was placed in; elites and bosses never leave it. */
  homeRoom: number;
  /** Where it was placed; elites and bosses walk back here when the hero leaves their room. */
  spawnX: number;
  spawnY: number;
  /** Boss pattern being wound up, or −1. */
  pattern: number;
  /** Ticks left on each boss pattern's cooldown. */
  cooldowns: number[];
  /** Boss charge: ticks left, direction, and whether it already hit. */
  chargeTicks: number;
  chargeX: number;
  chargeY: number;
  chargeHit: boolean;
  /** Hidden minion waiting to be summoned by a boss (counts as dead until then). */
  reserve: boolean;
  /** Healing back to full after the hero left its room. */
  resetting: boolean;
  /** Stunned: no moving, no attacking. */
  stunTicks: number;
  /** Damage over time from the hero. */
  dots: { id: string; perTick: number; every: number; next: number; left: number; school: string; owner: number }[];
}

export type TrapMode = 'armed' | 'cooldown' | 'fuse' | 'gone' | 'open';

export interface TrapState {
  id: number;
  /** Drawn only once a hero is close (or it has sprung). */
  hidden?: boolean;
  placementId: string;
  type: TrapId;
  tx: number;
  ty: number;
  dirX: number;
  dirY: number;
  /** Tick offset so neighbouring traps alternate. */
  phase: number;
  hp: number;
  mode: TrapMode;
  timer: number;
  /** Hamster wheel: offset along its axis and travel direction (+1 / −1). */
  wheelPos: number;
  wheelDir: number;
  wheelMin: number;
  wheelMax: number;
  /** Flamethrower: the tiles its flame reaches. */
  flameTiles: number[];
  /**
   * Last tick (or cycle) each target was hit: index 0 = hero, 1.. = monsters.
   * Stops one spike or one wheel pass from hitting the same target twice.
   */
  lastHit: Int32Array;
}

export type ProjectileKind = 'arrow' | 'bolt' | 'fireball' | 'trap_arrow' | 'snot';

export interface Projectile {
  id: number;
  /** The hero who shot it (hero shots only). */
  owner: number;
  kind: ProjectileKind;
  fromHero: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  ticksLeft: number;
  /** Fireballs explode when they reach (tx, ty). */
  tx: number;
  ty: number;
  blastRadius: number;
  /** Slows the hero on hit, in ticks (boss snot). */
  slowTicks: number;
  /** Hero shots: fly through monsters (ids already hit). */
  pierce?: number[];
  /** Hero shots: root what they hit, in ticks. */
  rootTicks?: number;
  /** Hero spells: fly to this target and apply these effects there. */
  homing?: { kind: 'monster' | 'trap'; id: number };
  fx?: Fx[];
  crit?: boolean;
  /** Spell (spell power) or weapon (attack power). */
  spell?: boolean;
  school?: string;
}

/** A meteor (or similar) on its way down. */
export interface GroundStrike {
  /** The hero who called it down. */
  owner: number;
  /** Lava (Vulkansk): hurts heroes instead of monsters. */
  hostile?: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  ticks: number;
  total: number;
  /** Lands without a bang (a trail of embers). */
  quiet?: boolean;
}

/** Events about a hero carry its index (see RaidSim.withHero). */
export type SimEvent = { hero?: number } & SimEventBody;
export type SimEventBody =
  | { type: 'swing' }
  | { type: 'shot'; from: 'hero' | 'monster' | 'trap'; id: number }
  | { type: 'skill' }
  | { type: 'ability'; id: string; slot: number }
  | { type: 'heroHeal'; amount: number; target?: number }
  | { type: 'nova'; x: number; y: number; radius: number; frost: boolean; school?: string }
  | { type: 'heroBlink'; fromX: number; fromY: number }
  | { type: 'strikeIncoming'; x: number; y: number; radius: number; delay: number; school?: string }
  | { type: 'swapStarted' }
  | { type: 'swapped'; classId: ClassId }
  | { type: 'swapInterrupted' }
  | { type: 'noKraft' }
  | { type: 'crit'; id: number }
  | { type: 'merchantMet' }
  | { type: 'targetChanged' }
  | { type: 'castStart'; slot: number; id: string }
  | { type: 'castDone'; slot: number; id: string }
  | { type: 'castInterrupted' }
  | { type: 'castPushed' }
  | { type: 'avoided'; who: 'hero' | 'monster'; id: number; kind: 'miss' | 'dodge' | 'parry' }
  | { type: 'blocked'; who: 'hero' | 'monster'; id: number }
  | { type: 'glancing'; id: number }
  | { type: 'outOfRange' }
  | { type: 'noTarget' }
  | { type: 'notReady' }
  /** A spell with a cast time was pressed while running. */
  | { type: 'needStill' }
  | { type: 'spellHit'; id: number; school: string; amount: number; crit: boolean; trap?: boolean }
  | { type: 'allySummoned'; id: number }
  | { type: 'formChanged'; form: Form }
  | { type: 'absorbed'; amount: number }
  | { type: 'monsterReset'; id: number }
  | { type: 'dash' }
  | { type: 'jump' }
  | { type: 'land'; speed: number }
  | { type: 'splash'; pool: 'lava' | 'water' | 'ice' }
  | { type: 'swungAir' }
  | { type: 'risen' }
  | { type: 'smashed'; id: number; x: number; y: number; z: number; part: string; gold: number; potion: boolean; prize: boolean }
  | { type: 'potion'; amount: number }
  | { type: 'heroHit'; amount: number; source: 'monster' | 'trap' | 'blast' }
  | { type: 'heroRooted' }
  | { type: 'monsterHit'; id: number; amount: number; blocked: boolean }
  | { type: 'monsterHealed'; id: number; amount: number }
  | { type: 'monsterWindup'; id: number }
  | { type: 'monsterAggro'; id: number }
  | { type: 'monsterDied'; id: number; gold: number }
  | { type: 'mimicRevealed'; id: number }
  | { type: 'trapHit'; id: number }
  | { type: 'trapTriggered'; id: number }
  | { type: 'trapDestroyed'; id: number }
  | { type: 'explosion'; x: number; y: number; radius: number }
  | { type: 'slam'; x: number; y: number; radius: number }
  | { type: 'bossPattern'; id: number; pattern: number; name: string }
  | { type: 'enraged'; id: number }
  | { type: 'monsterSpawned'; id: number }
  | { type: 'blink'; id: number; fromX: number; fromY: number }
  | { type: 'chestOpened'; id: number; gold: number }
  | { type: 'vaultSealed'; boss: number }
  | { type: 'vaultOpened' }
  | { type: 'heroDied' }
  | { type: 'bossGateClosed' }
  | { type: 'bossGateOpened' }
  | { type: 'bossNotReady' }
  | { type: 'overtime'; seconds: number }
  | { type: 'bossWipe' }
  /** The boss won, but you may try again. */
  | { type: 'bossRetry'; left: number }
  | { type: 'bossOnly' }
  | { type: 'heroRespawned' }
  /** Growing during the run. */
  | { type: 'runLevel'; level: number }
  | { type: 'cardPicked'; id: string }
  | { type: 'echo' }
  /** Powers that fire by themselves. */
  | { type: 'chain'; line: [number, number][]; school?: string }
  | { type: 'pulse'; x: number; y: number; radius: number; school: string }
  | { type: 'ember'; x: number; y: number; radius: number; school?: string }
  | { type: 'cloud'; x: number; y: number; radius: number; school?: string }
  | { type: 'hammer'; x: number; y: number; school?: string }
  | { type: 'roomEntered'; room: number }
  | { type: 'stairs'; floor: number; down: boolean }
  | { type: 'heroFell'; floor: number }
  | { type: 'secretOpened'; index: number }
  | { type: 'won' }
  | { type: 'lost' };

/** Events that belong to one hero: shown only on that hero's screen (others see the animation). */
const PERSONAL = new Set<SimEventBody['type']>([
  'swing', 'skill', 'ability', 'heroBlink', 'swapStarted', 'swapped', 'swapInterrupted', 'noKraft', 'crit', 'targetChanged',
  'castStart', 'castDone', 'castInterrupted', 'castPushed', 'avoided', 'blocked', 'glancing', 'outOfRange', 'noTarget', 'notReady',
  'spellHit', 'formChanged', 'absorbed', 'dash', 'potion', 'heroHit', 'heroRooted', 'heroDied', 'heroRespawned', 'roomEntered',
  'stairs', 'heroFell', 'runLevel', 'cardPicked', 'echo',
]);

/**
 * Splits a tick's events for one screen: what this hero sees and hears, and
 * what the other heroes did (for their animations).
 */
export function splitEvents(events: readonly SimEvent[], local: number): { mine: SimEvent[]; others: SimEvent[] } {
  const mine: SimEvent[] = [];
  const others: SimEvent[] = [];
  for (const e of events) {
    if (e.type === 'heroHeal') {
      // A heal is mine if it landed on me (whoever cast it).
      if ((e.target ?? e.hero ?? local) === local) mine.push(e);
      else others.push(e);
      continue;
    }
    if (e.type === 'shot' && e.from === 'hero' && e.hero !== undefined && e.hero !== local) {
      others.push(e);
      continue;
    }
    // Monster hits still flash the monster for everyone; numbers only for my own.
    if (e.hero === undefined || e.hero === local || !PERSONAL.has(e.type)) mine.push(e);
    else others.push(e);
  }
  return { mine, others };
}
