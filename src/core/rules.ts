// Raid rules: start values from the design document ("Raid-regler").

import type { ProfileType } from './types';

/** Fixed simulation rate. Same rate on client and server. */
export const TICK_RATE = 20;
export const TICK_SECONDS = 1 / TICK_RATE;

/** Seconds → whole simulation ticks. */
export const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

export const RULES = {
  minTimeLimitSeconds: 60,
  /** The owner proving their own castle can be beaten. */
  validationTimeLimitSeconds: 300,
  /** Raiding the same player: at most this many tries… */
  raidsPerCooldown: 3,
  /** …per this many hours. */
  raidCooldownHours: 8,
  /** Time limit = max(min, factor × target time). Factor follows the attacker's profile. */
  timeLimitFactor: { junior: 2.0, standard: 1.5 } as Record<ProfileType, number>,
  respawnDelaySeconds: 3,
  /** Distance from the vault's centre that counts as reaching it. */
  treasureReach: 1.2,
  /** Invulnerability after respawning. */
  respawnInvulnerableSeconds: 1,
  /** Sleeping monsters only notice a hero this close (or when hit). */
  sleepingAggroRange: 1.5,
} as const;

export function timeLimitSeconds(targetTimeMs: number, profile: ProfileType): number {
  const factor = RULES.timeLimitFactor[profile];
  return Math.max(RULES.minTimeLimitSeconds, (factor * targetTimeMs) / 1000);
}

export interface StarResult {
  reachedTreasure: boolean;
  beatTarget: boolean;
  noDeaths: boolean;
  stars: 0 | 1 | 2 | 3;
}

/**
 * ★1 reach the treasure within the time limit (otherwise the raid fails: 0 stars).
 * ★2 beat the owner's target time.
 * ★3 no deaths.
 */
export function computeStars(reachedTreasure: boolean, timeMs: number, targetTimeMs: number, deaths: number): StarResult {
  const beatTarget = reachedTreasure && timeMs <= targetTimeMs;
  const noDeaths = reachedTreasure && deaths === 0;
  const stars = (reachedTreasure ? 1 : 0) + (beatTarget ? 1 : 0) + (noDeaths ? 1 : 0);
  return { reachedTreasure, beatTarget, noDeaths, stars: stars as 0 | 1 | 2 | 3 };
}

/** Heroes level from 1 to 100. */
export const MAX_LEVEL = 100;

/** AI castles follow the raider's level: the day's four castles go from a little easier to harder. */
export const AI_LEVEL_OFFSETS = [-1, 0, 1, 3] as const;

export function aiMonsterLevel(heroLevel: number, index: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, heroLevel + (AI_LEVEL_OFFSETS[index] ?? 0)));
}
