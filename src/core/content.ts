// Game content: start values from the design document ("Innhold i v1").
// Units: distance in tiles (1 tile = 1 metre), time in seconds.
// Every balance number lives here or in rules.ts, never in the simulation.

import type { MonsterId, TrapId } from './types';

export const HERO = {
  maxHp: 100,
  speed: 4.5,
  radius: 0.35,
  sword: {
    damage: 12,
    /** Time between swings. */
    cooldown: 0.45,
    /** Total arc in degrees (for documentation). */
    arcDegrees: 100,
    /** cos(arcDegrees / 2), precomputed so the simulation needs no trig. */
    arcCos: 0.6427876096865394,
    /** Reach measured from the hero's centre to the target's edge. */
    range: 1.2,
    knockback: 0.35,
  },
  dash: {
    distance: 4,
    duration: 0.2,
    cooldown: 4,
    /** Invulnerable for the whole dash. */
    invulnerable: 0.2,
  },
  /** Brief invulnerability after taking a hit, so swarms don't stack instantly. */
  hurtInvulnerable: 0.25,
} as const;

export interface MonsterDef {
  name: string;
  maxHp: number;
  damage: number;
  speed: number;
  radius: number;
  /** Distance at which it notices the hero. */
  aggroRange: number;
  /** When it notices the hero, sleeping/idle neighbours within this range wake too. */
  callRange: number;
  /** Reach for its melee attack, from its edge to the hero's edge. */
  attackRange: number;
  /** Delay between starting an attack and the hit landing. */
  windup: number;
  attackCooldown: number;
  goldDrop: number;
  buildPoints: number;
}

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  snotling: {
    name: 'Snørrling',
    maxHp: 18,
    damage: 4,
    speed: 3.5,
    radius: 0.3,
    aggroRange: 4,
    callRange: 3,
    attackRange: 0.45,
    windup: 0.3,
    attackCooldown: 1.0,
    goldDrop: 2,
    buildPoints: 1,
  },
};

export interface TrapDef {
  name: string;
  damage: number;
  /** Seconds the spikes are up, then down. */
  upTime: number;
  downTime: number;
  buildPoints: number;
}

export const TRAPS: Record<TrapId, TrapDef> = {
  spikes: {
    name: 'Pigger',
    damage: 10,
    upTime: 1,
    downTime: 1,
    buildPoints: 1,
  },
};
