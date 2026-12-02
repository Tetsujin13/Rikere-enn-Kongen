// Server side of the economy: the player's wallet, mine, heart level and
// unlocks, and paying out raids. Offline, the app runs the same rules
// (src/core/economy.ts) against its local save.

import { dungeonGold, parseDungeonKey } from '../core/dungeons';
import { MAX_HEART_LEVEL } from '../core/building';
import {
  AI_PAID_TRIES,
  grandfatheredUnlocks,
  heartUpgradeCost,
  heartUpgradeProblem,
  mineAmount,
  PLUNDER,
  settleAiRaid,
  settlePlayerRaid,
  UNLOCKS,
  unlockProblem,
  type UnlockId,
} from '../core/economy';
import type { RaidOutcome } from '../core/sim/raidSim';
import { DUAL_SPEC_COST, TALENT_RESET_COST, levelForXp, xpForLevel } from '../core/hero/hero';
import type { Castle } from '../core/types';

export interface EconomyRow {
  gold: number;
  crowns: number;
  heartLevel: number;
  unlocks: string[];
  mineCollectedAt: number;
  shieldUntil: number | null;
  imported: boolean;
  xp: number;
  dualSpec: boolean;
}

export interface EconomyPatch {
  goldDelta?: number;
  crownsDelta?: number;
  heartLevel?: number;
  addUnlock?: string;
  mineCollectedAt?: number;
  shieldUntil?: number;
  imported?: boolean;
  xpDelta?: number;
  dualSpec?: boolean;
}

export interface EconomyDb {
  economy(playerId: string): Promise<EconomyRow | null>;
  /** Atomic; must fail without changes if gold would go below zero. */
  applyEconomy(playerId: string, patch: EconomyPatch): Promise<EconomyRow>;
  /** Earlier finished raids by this player on this AI castle. */
  aiHistory(attackerId: string, aiKey: string, excludeRaidId: string): Promise<{ tries: number; bestStars: number }>;
  playerAccount(playerId: string): Promise<string | null>;
}

export class EconomyError extends Error {
  constructor(
    public code: 'forbidden' | 'invalid' | 'not-enough',
    message: string,
  ) {
    super(message);
  }
}

export type EconomyRequest =
  | { playerId: string; action: 'state' }
  | { playerId: string; action: 'collect' }
  | { playerId: string; action: 'upgrade-heart' }
  | { playerId: string; action: 'unlock'; id: UnlockId }
  | { playerId: string; action: 'buy-dual-spec' }
  | { playerId: string; action: 'reset-talents' }
  | { playerId: string; action: 'import'; gold: number; heartLevel: number; castle: Castle; xp?: number };

/** Offline progress may be brought along once, within reason. */
export const IMPORT_LIMITS = { gold: 5000, heartLevel: 3, xp: xpForLevel(8) };

export async function economyAction(db: EconomyDb, accountId: string, req: EconomyRequest, now: number): Promise<EconomyRow> {
  if ((await db.playerAccount(req.playerId)) !== accountId) throw new EconomyError('forbidden', 'Ikke din spiller.');
  const eco = await db.economy(req.playerId);
  if (!eco) throw new EconomyError('forbidden', 'Ikke din spiller.');

  switch (req.action) {
    case 'state':
      return eco;
    case 'collect': {
      const amount = mineAmount(eco.mineCollectedAt, now, eco.heartLevel);
      return db.applyEconomy(req.playerId, { goldDelta: amount, mineCollectedAt: now });
    }
    case 'upgrade-heart': {
      const cost = heartUpgradeCost(eco.heartLevel);
      if (cost === null) throw new EconomyError('invalid', 'Hjertet er allerede på toppnivå.');
      const why = heartUpgradeProblem(eco.heartLevel, eco.gold, levelForXp(eco.xp));
      if (why) throw new EconomyError(eco.gold < cost ? 'not-enough' : 'invalid', why);
      // Collect the mine first so the new rate starts now.
      const mined = mineAmount(eco.mineCollectedAt, now, eco.heartLevel);
      return db.applyEconomy(req.playerId, { goldDelta: mined - cost, heartLevel: eco.heartLevel + 1, mineCollectedAt: now });
    }
    case 'unlock': {
      if (!(req.id in UNLOCKS)) throw new EconomyError('invalid', 'Ukjent.');
      const problem = unlockProblem(req.id, eco.heartLevel, eco.gold, eco.unlocks);
      if (problem === 'owned') return eco;
      if (problem === 'heart') throw new EconomyError('invalid', `Krever hjertenivå ${UNLOCKS[req.id].heart}.`);
      if (problem === 'gold') throw new EconomyError('not-enough', `Du trenger ${UNLOCKS[req.id].gold} gull.`);
      return db.applyEconomy(req.playerId, { goldDelta: -UNLOCKS[req.id].gold, addUnlock: req.id });
    }
    case 'buy-dual-spec': {
      if (eco.dualSpec) return eco;
      if (eco.gold < DUAL_SPEC_COST) throw new EconomyError('not-enough', `Du trenger ${DUAL_SPEC_COST} gull.`);
      return db.applyEconomy(req.playerId, { goldDelta: -DUAL_SPEC_COST, dualSpec: true });
    }
    case 'reset-talents': {
      if (eco.gold < TALENT_RESET_COST) throw new EconomyError('not-enough', `Du trenger ${TALENT_RESET_COST} gull.`);
      return db.applyEconomy(req.playerId, { goldDelta: -TALENT_RESET_COST });
    }
    case 'import': {
      if (eco.imported) return eco;
      const gold = Math.max(0, Math.min(IMPORT_LIMITS.gold, Math.floor(req.gold)));
      const heart = Math.max(eco.heartLevel, Math.min(IMPORT_LIMITS.heartLevel, MAX_HEART_LEVEL, Math.floor(req.heartLevel)));
      const xp = Math.max(0, Math.min(IMPORT_LIMITS.xp, Math.floor(req.xp ?? 0)));
      let row = await db.applyEconomy(req.playerId, { goldDelta: gold, heartLevel: heart, imported: true, xpDelta: xp });
      for (const id of grandfatheredUnlocks(req.castle)) {
        if (!row.unlocks.includes(id) && UNLOCKS[id].heart <= heart) row = await db.applyEconomy(req.playerId, { addUnlock: id });
      }
      return row;
    }
  }
}

export interface RaidSettlement {
  /** Gold the raider got (rooms + plunder or AI vault). */
  gold: number;
  plunder: number;
  crowns: number;
  practice: boolean;
}

/** Pays out a finished raid. Validation runs pay nothing. */
export async function settleRaid(
  db: EconomyDb,
  raid: { id: string; attackerId: string; ownerId: string | null; aiKey: string | null; mode: string },
  outcome: RaidOutcome,
  now: number,
): Promise<RaidSettlement> {
  if (raid.mode !== 'raid') return { gold: 0, plunder: 0, crowns: 0, practice: false };
  const attacker = await db.economy(raid.attackerId);
  if (!attacker) return { gold: 0, plunder: 0, crowns: 0, practice: false };

  const dng = raid.aiKey ? parseDungeonKey(raid.aiKey) : null;
  if (raid.aiKey && dng) {
    const hist = await db.aiHistory(raid.attackerId, raid.aiKey, raid.id);
    const gold = dungeonGold(dng.dungeon, dng.difficulty, outcome.stars, outcome.roomGold, hist.bestStars === 0 && outcome.stars > 0);
    const crowns = Math.max(0, outcome.stars - hist.bestStars);
    if (gold || crowns) await db.applyEconomy(raid.attackerId, { goldDelta: gold, crownsDelta: crowns });
    return { gold, plunder: 0, crowns, practice: false };
  }

  if (raid.aiKey) {
    const level = Number(raid.aiKey.split(':')[2] ?? 1);
    const hist = await db.aiHistory(raid.attackerId, raid.aiKey, raid.id);
    const s = settleAiRaid({ level, stars: outcome.stars, prevBestStars: hist.bestStars, roomGold: outcome.roomGold, triesBefore: hist.tries });
    if (s.gold || s.crowns) await db.applyEconomy(raid.attackerId, { goldDelta: s.gold, crownsDelta: s.crowns });
    return { gold: s.gold, plunder: 0, crowns: s.crowns, practice: s.practice };
  }

  if (raid.ownerId && raid.ownerId !== raid.attackerId) {
    const owner = await db.economy(raid.ownerId);
    if (!owner) return { gold: 0, plunder: 0, crowns: 0, practice: false };
    const s = settlePlayerRaid({ stars: outcome.stars, roomGold: outcome.roomGold, ownerGold: owner.gold, attackerHeart: attacker.heartLevel, ownerHeart: owner.heartLevel });
    await db.applyEconomy(raid.attackerId, { goldDelta: s.attackerGold, crownsDelta: s.attackerCrowns });
    await db.applyEconomy(raid.ownerId, {
      goldDelta: s.ownerGoldGain - Math.min(owner.gold, s.ownerGoldLoss),
      crownsDelta: s.ownerCrowns,
      ...(s.shield ? { shieldUntil: now + PLUNDER.shieldHours * 3600_000 } : {}),
    });
    return { gold: s.attackerGold, plunder: s.plunder, crowns: s.attackerCrowns, practice: false };
  }
  return { gold: 0, plunder: 0, crowns: 0, practice: false };
}

export { AI_PAID_TRIES };
