// Game content: start values from the design document ("Innhold i v1").
// Units: distance in tiles (1 tile = 1 metre), time in seconds, damage in HP.
// Every balance number lives here or in rules.ts, never in the simulation.

import type { ClassId, MonsterId, TrapId } from './types';

/** Shared by all classes in M2. Moves to the ability system in M7. */
/** Getting out of the way: rolling and sprinting share one store of breath. */
export const STAMINA = {
  max: 100,
  /** Light feet have more of it, robes a little less. */
  byClass: { rogue: 130, hunter: 115, druid: 115, warrior: 110, shaman: 105, priest: 90, mage: 90, warlock: 90 } as Partial<Record<string, number>>,
  roll: 30,
  /** Seconds between two rolls. */
  rollEvery: 0.75,
  /** Of the roll itself, so long nothing can touch you. */
  rollSafe: 0.42,
  sprintSpeed: 1.4,
  /** Per second, in a fight and out of one. */
  sprint: { fight: 20, calm: 8 },
  refill: { fight: 17, calm: 34 },
  /** Seconds of rest before it comes back. */
  rest: 0.6,
  /** Run dry, and you have to catch your breath up to here before you can sprint again. */
  winded: 25,
} as const;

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

export interface ClassDef {
  id: ClassId;
  name: string;
  weapon: string;
  maxHp: number;
  speed: number;
  /** Fights from range (for the bot, the AI and the renderer). */
  ranged: boolean;
  description: string;
}

/** cos/sin of −30°, −15°, 0°, 15°, 30°: a 60° fan of five directions. */
export const FAN_60 = [
  [0.8660254037844387, -0.5],
  [0.9659258262890683, -0.25881904510252074],
  [1, 0],
  [0.9659258262890683, 0.25881904510252074],
  [0.8660254037844387, 0.5],
] as const;

/** The plain facts about each class; the combat kit lives in classes/. */
export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: { id: 'warrior', name: 'Kriger', weapon: 'Sverd', maxHp: 110, speed: 4.5, ranged: false, description: 'Bygger raseri ved å slå og bli slått. Jo surere, jo farligere.' },
  paladin: { id: 'paladin', name: 'Paladin', weapon: 'Hammer', maxHp: 105, speed: 4.5, ranged: false, description: 'Hellig hammer, tykk rustning, og alltid et lys å helbrede seg med.' },
  deathknight: { id: 'deathknight', name: 'Dødsridder', weapon: 'Runeblad', maxHp: 110, speed: 4.5, ranged: false, description: 'Seks runer og et sverd som hvisker.' },
  shaman: { id: 'shaman', name: 'Sjaman', weapon: 'Øks', maxHp: 100, speed: 4.5, ranged: true, description: 'Lyn, lava og totemer.' },
  hunter: { id: 'hunter', name: 'Jeger', weapon: 'Bue', maxHp: 85, speed: 4.7, ranged: true, description: 'Skyter på avstand mens ulven tar seg av det nære.' },
  rogue: { id: 'rogue', name: 'Tyv', weapon: 'Dolker', maxHp: 85, speed: 4.8, ranged: false, description: 'Bygger kombopoeng og bruker dem på én stor finale.' },
  druid: { id: 'druid', name: 'Druide', weapon: 'Naturstav', maxHp: 95, speed: 4.5, ranged: true, description: 'Katt, bjørn eller trehugger med stjerner.' },
  priest: { id: 'priest', name: 'Prest', weapon: 'Septer', maxHp: 85, speed: 4.5, ranged: true, description: 'Lys eller skygge, du velger.' },
  mage: { id: 'mage', name: 'Magiker', weapon: 'Tryllestav', maxHp: 85, speed: 4.6, ranged: true, description: 'Ild, is eller lilla greier.' },
  warlock: { id: 'warlock', name: 'Heksemester', weapon: 'Svartebok', maxHp: 88, speed: 4.5, ranged: true, description: 'Plager, demoner og sjelesplinter.' },
};

// ------------------------------------------------------------------ monsters

export type MonsterBehaviour =
  | { kind: 'melee'; attackRange: number; windup: number; attackCooldown: number; knockback: number }
  | { kind: 'archer'; range: number; keepDistance: number; fleeDistance: number; windup: number; attackCooldown: number; projectileSpeed: number }
  | { kind: 'lobber'; range: number; keepDistance: number; windup: number; attackCooldown: number; projectileSpeed: number; blastRadius: number }
  | { kind: 'healer'; keepDistance: number; healRadius: number; healPerPulse: number; pulseEvery: number }
  | { kind: 'bomber'; triggerRange: number; fuse: number; blastRadius: number }
  | { kind: 'guard'; attackRange: number; windup: number; attackCooldown: number; knockback: number; blockFactor: number; blockCos: number; turnRate: number }
  | { kind: 'mimic'; revealRange: number; attackRange: number; windup: number; attackCooldown: number; knockback: number }
  | { kind: 'boss'; patterns: readonly BossPattern[]; keepDistance: number; enrageAt: number; enrageCooldownFactor: number };

/**
 * One boss attack. Bosses pick the first pattern in the list that is off
 * cooldown and whose range condition holds, telegraph it during `windup`,
 * then strike. Below `enrageAt` of max HP all cooldowns are shortened.
 */
export type BossPattern =
  /** Melee blow that hits everything within `radius` of the boss. */
  | { kind: 'slam'; name: string; maxGap: number; windup: number; radius: number; damage: number; knockback: number; cooldown: number }
  /** Big telegraphed blast around the boss; step out of the circle. */
  | { kind: 'quake'; name: string; maxDistance: number; windup: number; radius: number; damage: number; knockback: number; cooldown: number }
  /** Runs in a straight line at the hero; hits once on contact. */
  | { kind: 'charge'; name: string; minDistance: number; maxDistance: number; windup: number; distance: number; speed: number; damage: number; knockback: number; cooldown: number }
  /** Calls minions from a hidden reserve. */
  | { kind: 'summon'; name: string; windup: number; monster: MonsterId; count: number; reserve: number; cooldown: number }
  /** Cone of slowing blobs. */
  | { kind: 'spray'; name: string; maxDistance: number; windup: number; count: number; damage: number; slowSeconds: number; speed: number; range: number; cooldown: number }
  /** Fireballs on and around the hero's position. */
  | { kind: 'volley'; name: string; maxDistance: number; windup: number; count: number; spread: number; damage: number; blastRadius: number; speed: number; cooldown: number }
  /** Teleports away from the hero inside its room. */
  | { kind: 'blink'; name: string; maxDistance: number; distance: number; cooldown: number };

export interface MonsterDef {
  name: string;
  description: string;
  /** Final bosses only live in the treasure room and seal the vault. */
  boss?: boolean;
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
  troll_chieftain: {
    name: 'Trollhøvdingen',
    description: 'Sjefen for alle troll. Slår hardt, får bakken til å skjelve og stormer mot deg.',
    boss: true,
    maxHp: 600,
    damage: 24,
    speed: 1.8,
    radius: 0.75,
    aggroRange: 7,
    callRange: 6,
    goldDrop: 60,
    buildPoints: 15,
    unlockGold: 0,
    behaviour: {
      kind: 'boss',
      keepDistance: 0,
      enrageAt: 0.5,
      enrageCooldownFactor: 0.65,
      patterns: [
        { kind: 'quake', name: 'Jordskjelv', maxDistance: 4.5, windup: 1.4, radius: 3.5, damage: 30, knockback: 1.5, cooldown: 9 },
        { kind: 'charge', name: 'Stormløp', minDistance: 3.5, maxDistance: 9, windup: 0.8, distance: 7, speed: 10, damage: 22, knockback: 2, cooldown: 7 },
        { kind: 'slam', name: 'Køllesmell', maxGap: 0.9, windup: 0.8, radius: 1.9, damage: 24, knockback: 2, cooldown: 2.2 },
      ],
    },
  },
  snot_king: {
    name: 'Snørrkongen',
    description: 'Den største snørrlingen av dem alle. Spruter slim og roper på undersåttene sine.',
    boss: true,
    maxHp: 480,
    damage: 16,
    speed: 2.2,
    radius: 0.7,
    aggroRange: 7,
    callRange: 6,
    goldDrop: 60,
    buildPoints: 15,
    unlockGold: 0,
    behaviour: {
      kind: 'boss',
      keepDistance: 0,
      enrageAt: 0.5,
      enrageCooldownFactor: 0.65,
      patterns: [
        { kind: 'summon', name: 'Til meg, undersåtter!', windup: 1.0, monster: 'snotling', count: 3, reserve: 9, cooldown: 10 },
        { kind: 'spray', name: 'Snørrsprut', maxDistance: 6, windup: 0.7, count: 5, damage: 6, slowSeconds: 2, speed: 7, range: 7, cooldown: 5 },
        { kind: 'slam', name: 'Kongebitt', maxGap: 0.8, windup: 0.6, radius: 1.4, damage: 16, knockback: 1, cooldown: 1.6 },
      ],
    },
  },
  fire_witch: {
    name: 'Ildheksa',
    description: 'Holder avstand, regner ild over deg og forsvinner når du kommer nær.',
    boss: true,
    maxHp: 380,
    damage: 16,
    speed: 2.4,
    radius: 0.45,
    aggroRange: 8,
    callRange: 6,
    goldDrop: 60,
    buildPoints: 15,
    unlockGold: 0,
    behaviour: {
      kind: 'boss',
      keepDistance: 5,
      enrageAt: 0.5,
      enrageCooldownFactor: 0.65,
      patterns: [
        { kind: 'quake', name: 'Ildring', maxDistance: 2.4, windup: 0.8, radius: 2.3, damage: 20, knockback: 1.5, cooldown: 6 },
        { kind: 'blink', name: 'Forsvinn', maxDistance: 2.6, distance: 5, cooldown: 5 },
        { kind: 'volley', name: 'Ildregn', maxDistance: 9, windup: 0.9, count: 3, spread: 1.6, damage: 16, blastRadius: 1.3, speed: 6, cooldown: 3.5 },
      ],
    },
  },
};

/**
 * Elite monsters are optional mid-way bosses: any normal monster can be made
 * elite. They hit harder, live longer, stay in their room, guard the bonus
 * chests in it, and gain one extra ability depending on their kind:
 * melee kinds slam everything around them, archers fire three bolts,
 * imps throw three fireballs, shamans heal twice as much over a wider area,
 * bomb beetles explode bigger. Below half HP they become enraged.
 */
export const ELITE = {
  hpFactor: 4,
  damageFactor: 1.5,
  goldFactor: 5,
  buildPointFactor: 4,
  /** Visual size; the collision radius stays the same. */
  scale: 1.35,
  slamRadius: 1.6,
  healFactor: 2,
  healRadiusFactor: 1.5,
  blastFactor: 1.6,
  enrageAt: 0.5,
  enrageCooldownFactor: 0.6,
  enrageSpeedFactor: 1.3,
  namePrefix: 'Mektig',
} as const;

// --------------------------------------------------------------------- traps

export type TrapBehaviour =
  | { kind: 'spikes'; upTime: number; downTime: number }
  | { kind: 'flamethrower'; length: number; onTime: number; offTime: number; pulseEvery: number }
  | { kind: 'slime'; radius: number; slowFactor: number }
  | { kind: 'barricade'; hp: number }
  | { kind: 'wheel'; reach: number; speed: number; radius: number; knockback: number; hitCooldown: number }
  | { kind: 'arrow'; every: number; projectileSpeed: number; range: number }
  | { kind: 'beartrap'; root: number; rearm: number }
  | { kind: 'barrel'; fuse: number; blastRadius: number }
  | { kind: 'chest'; gold: number; reach: number }
  /** Falls to the floor below (fraction of max life lost on landing); just a nasty drop if there is nothing below. */
  | { kind: 'trapdoor'; fallDamage: number; rearm: number };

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
  trapdoor: {
    name: 'Fanghull',
    description: 'En lumsk luke i gulvet. Den som tråkker på den, faller ned til etasjen under (eller ned i et hull).',
    damage: 6,
    blocks: false,
    buildPoints: 2,
    unlockGold: 250,
    behaviour: { kind: 'trapdoor', fallDamage: 0.12, rearm: 5 },
  },
  bonus_chest: {
    name: 'Bonuskiste',
    description: 'Ekstra gull. Forseglet så lenge et elitemonster i samme rom lever.',
    damage: 0,
    blocks: true,
    buildPoints: 3,
    unlockGold: 250,
    behaviour: { kind: 'chest', gold: 40, reach: 1.4 },
  },
};
