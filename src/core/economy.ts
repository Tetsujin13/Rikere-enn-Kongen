// Economy rules, shared by the app (offline) and the server (online):
// gold, the mine, heart upgrades, unlocks, plunder, shields and crowns.

import { MAX_HEART_LEVEL, heartHeroRequirement } from './building';
import type { Castle, MonsterId, TrapId } from './types';

export type UnlockId = MonsterId | TrapId | 'elite';

export interface UnlockRule {
  heart: number;
  gold: number;
}

/** What it takes to use a monster, trap or elites in your own castle. */
export const UNLOCKS: Record<UnlockId, UnlockRule> = {
  snotling: { heart: 1, gold: 0 },
  skeleton_archer: { heart: 1, gold: 150 },
  shaman: { heart: 1, gold: 200 },
  troll: { heart: 2, gold: 400 },
  bomb_beetle: { heart: 2, gold: 300 },
  shield_guard: { heart: 2, gold: 450 },
  fire_imp: { heart: 3, gold: 600 },
  mimic: { heart: 3, gold: 500 },
  troll_chieftain: { heart: 1, gold: 0 },
  snot_king: { heart: 2, gold: 500 },
  fire_witch: { heart: 3, gold: 900 },
  spikes: { heart: 1, gold: 0 },
  barricade: { heart: 1, gold: 0 },
  slime: { heart: 1, gold: 100 },
  bear_trap: { heart: 1, gold: 150 },
  arrow_trap: { heart: 2, gold: 250 },
  powder_barrel: { heart: 2, gold: 250 },
  flamethrower: { heart: 2, gold: 350 },
  hamster_wheel: { heart: 3, gold: 500 },
  bonus_chest: { heart: 2, gold: 200 },
  trapdoor: { heart: 2, gold: 250 },
  elite: { heart: 2, gold: 300 },
};

export const STARTER_UNLOCKS: UnlockId[] = (Object.keys(UNLOCKS) as UnlockId[]).filter((id) => UNLOCKS[id].gold === 0);

/** Gold to go from `level` to `level + 1`. */
export const HEART_UPGRADE_COST = [400, 1200, 3000, 7000, 12000, 20000, 32000, 50000, 75000];

export function heartUpgradeCost(level: number): number | null {
  return level >= MAX_HEART_LEVEL ? null : (HEART_UPGRADE_COST[level - 1] ?? null);
}

/** Why the heart can't go up a level right now, or null. */
export function heartUpgradeProblem(level: number, gold: number, heroLevel: number): string | null {
  const cost = heartUpgradeCost(level);
  if (cost === null) return 'Hjertet er allerede på toppnivå.';
  const hero = heartHeroRequirement(level) ?? 1;
  if (heroLevel < hero) return `Hjertenivå ${level + 1} krever heltenivå ${hero}.`;
  if (gold < cost) return `Du trenger ${cost} gull.`;
  return null;
}

/** The mine fills the vault slowly; collect it before it's full. */
export const MINE = {
  perHour: [30, 45, 65, 90, 120, 150, 185, 225, 270, 320],
  capHours: 8,
};

export function mineRate(heart: number): number {
  return MINE.perHour[Math.max(1, Math.min(MAX_HEART_LEVEL, heart)) - 1] ?? 30;
}

export function mineAmount(collectedAt: number, now: number, heart: number): number {
  const hours = Math.max(0, Math.min(MINE.capHours, (now - collectedAt) / 3600_000));
  return Math.floor(hours * mineRate(heart));
}

export function mineCapacity(heart: number): number {
  return mineRate(heart) * MINE.capHours;
}

export const PLUNDER = {
  /** This share of the owner's gold can never be taken. */
  protectedShare: 0.3,
  /** Share of the unprotected gold the raider takes, by stars. */
  shareByStars: [0, 0.08, 0.12, 0.16],
  /** The owner only loses half of what the raider gets (the rest is "found"). */
  ownerLossFactor: 0.5,
  /** Most a single raid can take, per raider heart level. */
  capPerHeart: 400,
  shieldHours: 4,
  crownsByStars: [0, 8, 12, 16],
  /** Owner keeps the castle safe: crowns and gold. */
  defenseCrowns: 4,
  defenseGoldPerHeart: 15,
  /** Owner loses this many crowns per star the raider got. */
  ownerCrownLossPerStar: 2,
};

/** AI castles: vault gold by level, paid by how much better than your best you did. */
export const AI_VAULT = [120, 220, 360, 540, 760, 1000, 1300, 1650, 2050, 2500];
export const STAR_FRACTION = [0, 0.5, 0.75, 1];
/** Rewards count for this many tries per AI castle; after that it's practice. */
export const AI_PAID_TRIES = 3;

export interface PlayerRaidSettlement {
  attackerGold: number;
  ownerGoldLoss: number;
  ownerGoldGain: number;
  attackerCrowns: number;
  ownerCrowns: number;
  shield: boolean;
  plunder: number;
}

export function settlePlayerRaid(args: { stars: number; roomGold: number; ownerGold: number; attackerHeart: number; ownerHeart: number }): PlayerRaidSettlement {
  const stars = Math.max(0, Math.min(3, args.stars));
  const unprotected = Math.max(0, args.ownerGold * (1 - PLUNDER.protectedShare));
  const plunder = Math.min(Math.floor(unprotected * (PLUNDER.shareByStars[stars] ?? 0)), PLUNDER.capPerHeart * Math.max(1, args.attackerHeart));
  const won = stars > 0;
  return {
    attackerGold: args.roomGold + plunder,
    plunder,
    ownerGoldLoss: Math.ceil(plunder * PLUNDER.ownerLossFactor),
    ownerGoldGain: won ? 0 : PLUNDER.defenseGoldPerHeart * Math.max(1, args.ownerHeart),
    attackerCrowns: PLUNDER.crownsByStars[stars] ?? 0,
    ownerCrowns: won ? -PLUNDER.ownerCrownLossPerStar * stars : PLUNDER.defenseCrowns,
    shield: won,
  };
}

export function settleAiRaid(args: { level: number; stars: number; prevBestStars: number; roomGold: number; triesBefore: number }): { gold: number; crowns: number; practice: boolean } {
  if (args.triesBefore >= AI_PAID_TRIES) return { gold: 0, crowns: 0, practice: true };
  const lv = Math.max(1, Math.min(AI_VAULT.length, args.level));
  const gain = Math.max(0, (STAR_FRACTION[args.stars] ?? 0) - (STAR_FRACTION[args.prevBestStars] ?? 0));
  return {
    gold: args.roomGold + Math.floor((AI_VAULT[lv - 1] ?? 120) * gain),
    crowns: Math.max(0, args.stars - args.prevBestStars),
    practice: false,
  };
}

/** Monster/trap types in a castle that the owner hasn't unlocked. */
export function lockedInCastle(castle: Castle, unlocks: readonly string[]): UnlockId[] {
  const have = new Set(unlocks);
  const missing = new Set<UnlockId>();
  for (const r of castle.rooms) {
    for (const p of r.placements) {
      if (!have.has(p.type)) missing.add(p.type);
      if (p.kind === 'monster' && p.elite && !have.has('elite')) missing.add('elite');
    }
  }
  return [...missing];
}

/** Everything a castle already uses, for saves made before unlocks existed. */
export function grandfatheredUnlocks(castle: Castle): UnlockId[] {
  return [...new Set<UnlockId>([...STARTER_UNLOCKS, ...lockedInCastle(castle, [])])];
}

export type UnlockProblem = 'heart' | 'gold' | 'owned' | null;

export function unlockProblem(id: UnlockId, heart: number, gold: number, unlocks: readonly string[]): UnlockProblem {
  if (unlocks.includes(id)) return 'owned';
  const rule = UNLOCKS[id];
  if (heart < rule.heart) return 'heart';
  if (gold < rule.gold) return 'gold';
  return null;
}
