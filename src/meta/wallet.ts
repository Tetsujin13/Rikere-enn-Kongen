// Spending and earning gold. Online, the server decides and the result is
// mirrored into the save; offline, the same rules run here on the save.

import { dungeonGold, parseDungeonKey } from '../core/dungeons';
import { MAX_HEART_LEVEL } from '../core/building';
import {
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
import { heroLevel } from '../core/hero/hero';
import type { RaidOutcome } from '../core/sim/raidSim';
import { online } from '../net/online';
import { store, type Profile } from './store';
import { recordQuestEvent } from './quests';

export interface Reward {
  gold: number;
  plunder: number;
  crowns: number;
  practice: boolean;
}

const useServer = (p: Profile) => online.on && !!p.remoteId;

function latest(p: Profile): Profile {
  return store.snapshot.profiles.find((x) => x.id === p.id) ?? p;
}

export async function collectMine(profile: Profile): Promise<number> {
  const before = latest(profile).gold;
  if (useServer(profile)) {
    const row = await online.economy(profile, { action: 'collect' });
    if (row.gold > before) recordQuestEvent(profile, { kind: 'mine' });
    return row.gold - before;
  }
  const now = Date.now();
  const amount = mineAmount(profile.mineCollectedAt, now, profile.castle.heartLevel);
  store.update(profile.id, (p) => ({ ...p, gold: p.gold + amount, mineCollectedAt: now }));
  if (amount > 0) recordQuestEvent(profile, { kind: 'mine' });
  return amount;
}

/** Most gold a day from smashing your own barrels. */
export const FINDS_A_DAY = 25;
/** Gold from a broken barrel at home. (Online the server keeps the purse, and it does not pay for this yet.) */
export function findAtHome(profile: Profile, gold: number, now = new Date()): number {
  const p = latest(profile);
  if (useServer(p)) return 0;
  const day = now.toISOString().slice(0, 10), had = p.finds?.day === day ? p.finds.gold : 0, got = Math.max(0, Math.min(gold, FINDS_A_DAY - had));
  if (got > 0) store.update(p.id, (q) => ({ ...q, gold: q.gold + got, finds: { day, gold: had + got } }));
  return got;
}

export async function upgradeHeart(profile: Profile): Promise<void> {
  const p = latest(profile);
  const cost = heartUpgradeCost(p.castle.heartLevel);
  const why = heartUpgradeProblem(p.castle.heartLevel, p.gold, heroLevel(p.hero));
  if (why || cost === null) throw new Error(why ?? 'Hjertet er allerede på toppnivå.');
  if (useServer(p)) {
    await online.economy(p, { action: 'upgrade-heart' });
    return;
  }
  const now = Date.now();
  const mined = mineAmount(p.mineCollectedAt, now, p.castle.heartLevel);
  store.update(p.id, (q) => ({
    ...q,
    gold: q.gold + mined - cost,
    mineCollectedAt: now,
    castle: { ...q.castle, heartLevel: Math.min(MAX_HEART_LEVEL, q.castle.heartLevel + 1) },
  }));
}

export async function unlock(profile: Profile, id: UnlockId): Promise<void> {
  const p = latest(profile);
  const problem = unlockProblem(id, p.castle.heartLevel, p.gold, p.unlocks);
  if (problem === 'owned') return;
  if (problem === 'heart') throw new Error(`Krever hjertenivå ${UNLOCKS[id].heart}.`);
  if (problem === 'gold') throw new Error(`Du trenger ${UNLOCKS[id].gold} gull.`);
  if (useServer(p)) {
    await online.economy(p, { action: 'unlock', id });
    return;
  }
  store.update(p.id, (q) => ({ ...q, gold: q.gold - UNLOCKS[id].gold, unlocks: [...q.unlocks, id] }));
}

/** Offline payout for a raid. Call before the raid is recorded. */
export function settleLocally(profile: Profile, recordKey: string | undefined, outcome: RaidOutcome): Reward | null {
  if (!recordKey) return null;
  const me = latest(profile);
  if (recordKey.startsWith('ai:')) {
    const rec = me.records?.[recordKey];
    const level = Number(recordKey.split(':')[2] ?? 1);
    const s = settleAiRaid({ level, stars: outcome.stars, prevBestStars: rec?.stars ?? 0, roomGold: outcome.roomGold, triesBefore: rec?.tries ?? 0 });
    store.update(me.id, (p) => ({ ...p, gold: p.gold + s.gold, crowns: p.crowns + s.crowns }));
    return { gold: s.gold, plunder: 0, crowns: s.crowns, practice: s.practice };
  }
  const dng = parseDungeonKey(recordKey);
  if (dng) {
    const rec = me.records?.[recordKey];
    const gold = dungeonGold(dng.dungeon, dng.difficulty, outcome.stars, outcome.roomGold, (rec?.stars ?? 0) === 0 && outcome.stars > 0);
    const crowns = Math.max(0, outcome.stars - (rec?.stars ?? 0));
    store.update(me.id, (p) => ({ ...p, gold: p.gold + gold, crowns: p.crowns + crowns }));
    return { gold, plunder: 0, crowns, practice: false };
  }
  if (recordKey.startsWith('castle:') || recordKey.startsWith('bygd:')) {
    const id = recordKey.split(':')[1];
    const owner = store.snapshot.profiles.find((p) => p.id !== me.id && (recordKey.startsWith('bygd:') ? p.id : p.castle.id) === id);
    if (!owner) return null;
    const s = settlePlayerRaid({ stars: outcome.stars, roomGold: outcome.roomGold, ownerGold: owner.gold, attackerHeart: me.castle.heartLevel, ownerHeart: owner.castle.heartLevel });
    store.update(me.id, (p) => ({ ...p, gold: p.gold + s.attackerGold, crowns: Math.max(0, p.crowns + s.attackerCrowns) }));
    store.update(owner.id, (p) => ({
      ...p,
      gold: Math.max(0, p.gold - s.ownerGoldLoss) + s.ownerGoldGain,
      crowns: Math.max(0, p.crowns + s.ownerCrowns),
      shieldUntil: s.shield ? Date.now() + PLUNDER.shieldHours * 3600_000 : p.shieldUntil,
    }));
    return { gold: s.attackerGold, plunder: s.plunder, crowns: s.attackerCrowns, practice: false };
  }
  return null;
}

export function isShielded(p: Profile, now = Date.now()): boolean {
  return !!p.shieldUntil && p.shieldUntil > now;
}

export function markTutorial(profile: Profile, step: string): void {
  if (latest(profile).tutorial.includes(step)) return;
  store.update(profile.id, (p) => ({ ...p, tutorial: [...p.tutorial, step] }));
}
