// Game content: start values from the design document ("Innhold i v1").
// Units: distance in tiles (1 tile = 1 metre), time in seconds, damage in HP.
// Every balance number lives here or in rules.ts, never in the simulation.

import type { ClassId, MonsterId, TrapId } from './types';

/** Shared by all classes in M2. Moves to the ability system in M7. */
export const DASH = {
  distance: 4,
  duration: 0.2,
  cooldown: 4,
} as const;

export const POTIONS = {
  perRaid: 3,
  /** Share of max HP restored. */
  heal: 0.4,
  cooldown: 1,
} as const;

/** Brief invulnerability after taking a hit, so swarms don't stack instantly. */
export const HURT_INVULNERABLE = 0.25;
export const HERO_RADIUS = 0.35;

export interface MeleeAttackDef {
  kind: 'melee';
  name: string;
  damage: number;
  cooldown: number;
  /** cos(arc / 2), precomputed so the simulation needs no trigonometry. */
  arcCos: number;
  arcDegrees: number;
  /** Reach from the hero's centre to the target's edge. */
  range: number;
  knockback: number;
}

export interface ShotAttackDef {
  kind: 'shot';
  name: string;
  damage: number;
  cooldown: number;
  speed: number;
  range: number;
}

export interface WhirlSkillDef {
  kind: 'whirl';
  name: string;
  cooldown: number;
  hits: number;
  damagePerHit: number;
  radius: number;
  duration: number;
  /** Movement speed multiplier while spinning. */
  moveFactor: number;
}

export interface MultishotSkillDef {
  kind: 'multishot';
  name: string;
  cooldown: number;
  arrows: number;
  damage: number;
  speed: number;
  range: number;
  /** Unit vectors for the fan, relative to "straight ahead" = (1, 0). Precomputed for 60°. */
  fan: readonly (readonly [number, number])[];
}

export interface ClassDef {
  id: ClassId;
  name: string;
  weapon: string;
  maxHp: number;
  speed: number;
  attack: MeleeAttackDef | ShotAttackDef;
  skill: WhirlSkillDef | MultishotSkillDef;
}

// cos/sin of −30°, −15°, 0°, 15°, 30°.
const FAN_60 = [
  [0.8660254037844387, -0.5],
  [0.9659258262890683, -0.25881904510252074],
  [1, 0],
  [0.9659258262890683, 0.25881904510252074],
  [0.8660254037844387, 0.5],
] as const;

export const CLASSES: Record<ClassId, ClassDef> = {
  knight: {
    id: 'knight',
    name: 'Ridder',
    weapon: 'Sverd og skjold',
    maxHp: 100,
    speed: 4.5,
    attack: { kind: 'melee', name: 'Sverdslag', damage: 12, cooldown: 0.45, arcDegrees: 100, arcCos: 0.6427876096865394, range: 1.2, knockback: 0.35 },
    skill: { kind: 'whirl', name: 'Virvel', cooldown: 8, hits: 3, damagePerHit: 8, radius: 1.8, duration: 0.6, moveFactor: 0.6 },
  },
  hunter: {
    id: 'hunter',
    name: 'Jeger',
    weapon: 'Bue',
    maxHp: 85,
    speed: 4.8,
    attack: { kind: 'shot', name: 'Pil', damage: 10, cooldown: 0.4, speed: 14, range: 9 },
    skill: { kind: 'multishot', name: 'Flerskudd', cooldown: 6, arrows: 5, damage: 8, speed: 14, range: 8, fan: FAN_60 },
  },
};

// ------------------------------------------------------------------ monsters

export type MonsterBehaviour =
  | { kind: 'melee'; attackRange: number; windup: number; attackCooldown: number; knockback: number }
  | { kind: 'archer'; range: number; keepDistance: number; fleeDistance: number; windup: number; attackCooldown: number; projectileSpeed: number }
  | { kind: 'lobber'; range: number; keepDistance: number; windup: number; attackCooldown: number; projectileSpeed: number; blastRadius: number }
  | { kind: 'healer'; keepDistance: number; healRadius: number; healPerPulse: number; pulseEvery: number }
  | { kind: 'bomber'; triggerRange: number; fuse: number; blastRadius: number }
  | { kind: 'guard'; attackRange: number; windup: number; attackCooldown: number; knockback: number; blockFactor: number; blockCos: number; turnRate: number }
  | { kind: 'mimic'; revealRange: number; attackRange: number; windup: number; attackCooldown: number; knockback: number };

export interface MonsterDef {
  name: string;
  description: string;
  maxHp: number;
  /** Damage per attack (for bombers and lobbers: the blast). */
  damage: number;
  speed: number;
  radius: number;
  /** Distance at which it notices the hero (needs line of sight). */
  aggroRange: number;
  /** When it notices the hero, idle neighbours within this range wake too. */
  callRange: number;
  goldDrop: number;
  buildPoints: number;
  unlockGold: number;
  behaviour: MonsterBehaviour;
}

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  snotling: {
    name: 'Snørrling',
    description: 'Svak, rask og aldri alene. Roper på vennene sine.',
    maxHp: 18,
    damage: 4,
    speed: 3.5,
    radius: 0.3,
    aggroRange: 4,
    callRange: 3,
    goldDrop: 2,
    buildPoints: 1,
    unlockGold: 0,
    behaviour: { kind: 'melee', attackRange: 0.45, windup: 0.3, attackCooldown: 1.0, knockback: 0 },
  },
  skeleton_archer: {
    name: 'Skjelettskytter',
    description: 'Skyter fra avstand og rygger unna når du kommer nær.',
    maxHp: 24,
    damage: 8,
    speed: 2.0,
    radius: 0.3,
    aggroRange: 6,
    callRange: 3,
    goldDrop: 4,
    buildPoints: 3,
    unlockGold: 150,
    behaviour: { kind: 'archer', range: 6, keepDistance: 4, fleeDistance: 2.5, windup: 0.5, attackCooldown: 1.6, projectileSpeed: 9 },
  },
  troll: {
    name: 'Troll',
    description: 'Tregt og tungt. Lader opp et slag som kaster deg bakover.',
    maxHp: 120,
    damage: 18,
    speed: 1.6,
    radius: 0.5,
    aggroRange: 4,
    callRange: 3,
    goldDrop: 10,
    buildPoints: 6,
    unlockGold: 400,
    behaviour: { kind: 'melee', attackRange: 0.6, windup: 0.8, attackCooldown: 2.0, knockback: 1.5 },
  },
  shaman: {
    name: 'Sjaman',
    description: 'Helbreder allierte i nærheten. Holder seg bak de andre.',
    maxHp: 30,
    damage: 0,
    speed: 2.0,
    radius: 0.3,
    aggroRange: 5,
    callRange: 4,
    goldDrop: 5,
    buildPoints: 4,
    unlockGold: 600,
    behaviour: { kind: 'healer', keepDistance: 5, healRadius: 3, healPerPulse: 3, pulseEvery: 0.5 },
  },
  bomb_beetle: {
    name: 'Bombebille',
    description: 'Løper rett på deg og eksploderer. Drep den før lunta brenner ut.',
    maxHp: 12,
    damage: 25,
    speed: 4.2,
    radius: 0.3,
    aggroRange: 5,
    callRange: 2,
    goldDrop: 3,
    buildPoints: 2,
    unlockGold: 250,
    behaviour: { kind: 'bomber', triggerRange: 0.4, fuse: 0.5, blastRadius: 1.8 },
  },
  shield_guard: {
    name: 'Skjoldvakt',
    description: 'Tar knapt skade forfra. Snur seg sakte – gå rundt den.',
    maxHp: 60,
    damage: 10,
    speed: 2.2,
    radius: 0.4,
    aggroRange: 4,
    callRange: 3,
    goldDrop: 6,
    buildPoints: 4,
    unlockGold: 350,
    // Blocks 80 % of damage in a 120° front (cos 60° = 0.5) unless it is attacking.
    behaviour: { kind: 'guard', attackRange: 0.55, windup: 0.5, attackCooldown: 1.4, knockback: 0.5, blockFactor: 0.2, blockCos: 0.5, turnRate: 0.06 },
  },
  fire_imp: {
    name: 'Ildimp',
    description: 'Kaster ildkuler som eksploderer der du stod. Ikke bli stående.',
    maxHp: 20,
    damage: 14,
    speed: 2.6,
    radius: 0.3,
    aggroRange: 6,
    callRange: 3,
    goldDrop: 5,
    buildPoints: 4,
    unlockGold: 450,
    behaviour: { kind: 'lobber', range: 6.5, keepDistance: 4.5, windup: 0.6, attackCooldown: 2.5, projectileSpeed: 6, blastRadius: 1.2 },
  },
  mimic: {
    name: 'Mimik',
    description: 'Ser ut som en kiste. Biter hardt når du kommer for nær.',
    maxHp: 70,
    damage: 20,
    speed: 2.8,
    radius: 0.45,
    aggroRange: 1.8,
    callRange: 0,
    goldDrop: 15,
    buildPoints: 5,
    unlockGold: 500,
    behaviour: { kind: 'mimic', revealRange: 1.8, attackRange: 0.5, windup: 0.4, attackCooldown: 1.5, knockback: 0.8 },
  },
};

// --------------------------------------------------------------------- traps

export type TrapBehaviour =
  | { kind: 'spikes'; upTime: number; downTime: number }
  | { kind: 'flamethrower'; length: number; onTime: number; offTime: number; pulseEvery: number }
  | { kind: 'slime'; radius: number; slowFactor: number }
  | { kind: 'barricade'; hp: number }
  | { kind: 'wheel'; reach: number; speed: number; radius: number; knockback: number; hitCooldown: number }
  | { kind: 'arrow'; every: number; projectileSpeed: number; range: number }
  | { kind: 'beartrap'; root: number; rearm: number }
  | { kind: 'barrel'; fuse: number; blastRadius: number };

export interface TrapDef {
  name: string;
  description: string;
  damage: number;
  /** Occupies its tile: nothing can walk through it. */
  blocks: boolean;
  buildPoints: number;
  unlockGold: number;
  behaviour: TrapBehaviour;
}

export const TRAPS: Record<TrapId, TrapDef> = {
  spikes: {
    name: 'Pigger',
    description: 'Spretter opp og ned. Treffer monstre også.',
    damage: 10,
    blocks: false,
    buildPoints: 1,
    unlockGold: 0,
    behaviour: { kind: 'spikes', upTime: 1, downTime: 1 },
  },
  flamethrower: {
    name: 'Flammekaster',
    description: 'Spruter ild 4 ruter i én retning, 3 s på og 2 s av.',
    damage: 4,
    blocks: true,
    buildPoints: 3,
    unlockGold: 200,
    behaviour: { kind: 'flamethrower', length: 4, onTime: 3, offTime: 2, pulseEvery: 0.25 },
  },
  slime: {
    name: 'Slimgulv',
    description: 'Gjør alt som går gjennom 50 % tregere.',
    damage: 0,
    blocks: false,
    buildPoints: 2,
    unlockGold: 150,
    behaviour: { kind: 'slime', radius: 1, slowFactor: 0.5 },
  },
  barricade: {
    name: 'Barrikade',
    description: 'Sperrer veien til noen hugger den ned.',
    damage: 0,
    blocks: true,
    buildPoints: 2,
    unlockGold: 100,
    behaviour: { kind: 'barricade', hp: 80 },
  },
  hamster_wheel: {
    name: 'Hamsterhjul',
    description: 'Et knusehjul drevet av en svært motivert hamster. Ruller frem og tilbake.',
    damage: 12,
    blocks: false,
    buildPoints: 4,
    unlockGold: 300,
    behaviour: { kind: 'wheel', reach: 2, speed: 2.5, radius: 0.55, knockback: 1.5, hitCooldown: 1 },
  },
  arrow_trap: {
    name: 'Pilfelle',
    description: 'En statue som skyter en pil hvert 2,5 sekund.',
    damage: 8,
    blocks: true,
    buildPoints: 3,
    unlockGold: 250,
    behaviour: { kind: 'arrow', every: 2.5, projectileSpeed: 9, range: 10 },
  },
  bear_trap: {
    name: 'Bjørnefelle',
    description: 'Holder fast den som tråkker på den i 1,5 sekund.',
    damage: 6,
    blocks: false,
    buildPoints: 2,
    unlockGold: 150,
    behaviour: { kind: 'beartrap', root: 1.5, rearm: 6 },
  },
  powder_barrel: {
    name: 'Kruttønne',
    description: 'Eksploderer når noe treffer den. Kan brukes mot monstrene.',
    damage: 30,
    blocks: true,
    buildPoints: 2,
    unlockGold: 200,
    behaviour: { kind: 'barrel', fuse: 0.5, blastRadius: 2.2 },
  },
};
