// Server side of the town: smithy, forging, the shopkeeper and the wandering
// merchant. Items the server creates go in a ledger, so selling and forging
// can only use items that really were found, forged or bought.

import { forgeWeapon } from '../core/hero/forgeQuality';
import { MAX_LEVEL } from '../core/rules';
import { todayKey } from '../core/ai/generator';
import { craftArmour, craftCost, craftProblem, meltYield, type CraftGrade } from '../core/hero/armoury';
import type { StatKey } from '../core/hero/stats';
import { activeQuests, rewardItems } from '../core/quests';
import { CLASS_IDS, toClassId, type ClassId } from '../core/types';
import { levelForXp } from '../core/hero/hero';
import { STARTER_BASES, type Item } from '../core/hero/items';
import {
  forgeProblem,
  forgeRng,
  makeWeapon,
  merchantStock,
  sellValue,
  shopStock,
  smithyUpgradeCost,
  WEAPON_NODES,
  type Offer,
} from '../core/hero/weapons';
import { EconomyError, type EconomyDb, type EconomyRow } from './economy';

export interface TownRow {
  materials: Record<string, number>;
  plans: string[];
  smithyLevel: number;
  forgeCounter: number;
}

export interface TownPatch {
  goldDelta?: number;
  materialsDelta?: Record<string, number>;
  addPlan?: string;
  smithyLevel?: number;
  bumpForge?: boolean;
}

export interface TownDb extends EconomyDb {
  town(playerId: string): Promise<TownRow | null>;
  /** Atomic; fails without changes if gold or a material would go below zero. */
  applyTown(playerId: string, patch: TownPatch): Promise<TownRow>;
  ledgerItem(playerId: string, uid: string): Promise<Item | null>;
  ledgerAdd(playerId: string, items: Item[]): Promise<void>;
  ledgerRemove(playerId: string, uid: string): Promise<boolean>;
  /** For the merchant: the raid's seed, attacker, whether he was met, and what's been bought. */
  merchantRaid(raidId: string): Promise<{ attackerId: string; seed: number; met: boolean; bought: string[] } | null>;
  markMerchantBought(raidId: string, offerId: string): Promise<boolean>;
  questClaims(playerId: string): Promise<string[]>;
  /** Records a claim; false if it was already claimed. */
  claimQuest(playerId: string, key: string): Promise<boolean>;
}

export type TownRequest =
  | { playerId: string; action: 'state' }
  | { playerId: string; action: 'upgrade-smithy' }
  | { playerId: string; action: 'forge'; nodeId: string; fromUid: string }
  | { playerId: string; action: 'buy'; day: string; offerId: string }
  | { playerId: string; action: 'buy-merchant'; raidId: string; offerId: string }
  | { playerId: string; action: 'sell'; uid: string }
  | { playerId: string; action: 'melt'; uid: string }
  | { playerId: string; action: 'craft'; base: string; grade: CraftGrade; focus: StatKey | null }
  | { playerId: string; action: 'claim-quest'; key: string; classId: ClassId };

export interface TownResult {
  economy: EconomyRow;
  town: TownRow;
  /** New item (forged or bought). */
  item?: Item;
  /** Item that left the inventory (forged from or sold). */
  removed?: string;
  plan?: string;
  items?: Item[];
}

function negate(m: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, -v]));
}

async function buyOffer(db: TownDb, playerId: string, offer: Offer, eco: EconomyRow, town: TownRow): Promise<{ item?: Item; plan?: string }> {
  if (eco.gold < offer.price) throw new EconomyError('not-enough', `Du trenger ${offer.price} gull.`);
  if (offer.kind === 'plan' && offer.plan && town.plans.includes(offer.plan)) throw new EconomyError('invalid', 'Du har allerede den tegningen.');
  await db.applyTown(playerId, {
    goldDelta: -offer.price,
    ...(offer.kind === 'material' && offer.material ? { materialsDelta: { [offer.material.id]: offer.material.count } } : {}),
    ...(offer.kind === 'plan' && offer.plan ? { addPlan: offer.plan } : {}),
  });
  if (offer.kind === 'weapon' && offer.item) {
    // A bought item gets its own uid, so buying the same offer twice gives two items.
    const item = { ...offer.item, uid: `${offer.item.uid}-${playerId.slice(0, 6)}-${eco.gold}` };
    await db.ledgerAdd(playerId, [item]);
    return { item };
  }
  return offer.plan ? { plan: offer.plan } : {};
}

export async function townAction(db: TownDb, accountId: string, req: TownRequest, now: number): Promise<TownResult> {
  if ((await db.playerAccount(req.playerId)) !== accountId) throw new EconomyError('forbidden', 'Ikke din spiller.');
  const eco = await db.economy(req.playerId);
  const town = await db.town(req.playerId);
  if (!eco || !town) throw new EconomyError('forbidden', 'Ikke din spiller.');
  const done = async (extra: Partial<TownResult> = {}): Promise<TownResult> => ({
    economy: (await db.economy(req.playerId))!,
    town: (await db.town(req.playerId))!,
    ...extra,
  });

  switch (req.action) {
    case 'state':
      return done();
    case 'upgrade-smithy': {
      const cost = smithyUpgradeCost(town.smithyLevel);
      if (cost === null) throw new EconomyError('invalid', 'Smia er allerede på toppnivå.');
      if (eco.gold < cost) throw new EconomyError('not-enough', `Du trenger ${cost} gull.`);
      await db.applyTown(req.playerId, { goldDelta: -cost, smithyLevel: town.smithyLevel + 1 });
      return done();
    }
    case 'forge': {
      const node = WEAPON_NODES[req.nodeId];
      if (!node) throw new EconomyError('invalid', 'Ukjent våpen.');
      // Tier 1 is smithed from scratch; the rest from a weapon you have.
      const scratch = node.from.length === 0;
      const starter = !scratch && req.fromUid.startsWith('w-');
      const from = scratch ? null : starter ? { uid: req.fromUid, base: STARTER_BASES[toClassId(req.fromUid.slice(2))] } : await db.ledgerItem(req.playerId, req.fromUid);
      if (!scratch && !from) throw new EconomyError('invalid', 'Finner ikke våpenet du vil smi fra.');
      const why = forgeProblem(node, from as Item | null, { gold: eco.gold, smithyLevel: town.smithyLevel, materials: town.materials, plans: town.plans, level: levelForXp(eco.xp) });
      if (why) throw new EconomyError(why.startsWith('Trenger') && why.includes('gull') ? 'not-enough' : 'invalid', why);
      const { item } = forgeWeapon(forgeRng(req.playerId, town.forgeCounter), node, { heroLevel: levelForXp(eco.xp), smithyLevel: town.smithyLevel, from: from && 'level' in from ? (from as Item) : null });
      await db.applyTown(req.playerId, { goldDelta: -node.gold, materialsDelta: negate(node.materials), bumpForge: true });
      if (!scratch && !starter) await db.ledgerRemove(req.playerId, req.fromUid);
      await db.ledgerAdd(req.playerId, [item]);
      return done({ item, ...(scratch || starter ? {} : { removed: req.fromUid }) });
    }
    case 'craft': {
      const level = levelForXp(eco.xp);
      const why = craftProblem(req.base, req.grade, { gold: eco.gold, smithyLevel: town.smithyLevel, materials: town.materials, level });
      if (why) throw new EconomyError(why.startsWith('Trenger') && why.includes('gull') ? 'not-enough' : 'invalid', why);
      const cost = craftCost(req.base, req.grade, level);
      const { item } = craftArmour(forgeRng(req.playerId, town.forgeCounter), req.base, req.grade, { heroLevel: level, smithyLevel: town.smithyLevel, focus: req.focus });
      await db.applyTown(req.playerId, { goldDelta: -cost.gold, materialsDelta: negate(cost.materials), bumpForge: true });
      await db.ledgerAdd(req.playerId, [item]);
      return done({ item });
    }
    case 'melt': {
      const item = await db.ledgerItem(req.playerId, req.uid);
      if (!item || !(await db.ledgerRemove(req.playerId, req.uid))) throw new EconomyError('invalid', 'Finner ikke tingen.');
      await db.applyTown(req.playerId, { materialsDelta: meltYield(item) });
      return done({ removed: req.uid });
    }
    case 'buy': {
      // Today's stock (allow yesterday's/tomorrow's date for time zones).
      const age = Math.abs(now - Date.parse(`${req.day}T12:00:00Z`));
      if (!(age < 36 * 3600_000)) throw new EconomyError('invalid', 'Den varen er utsolgt.');
      const offer = shopStock(req.day, levelForXp(eco.xp)).find((o) => o.id === req.offerId);
      if (!offer) throw new EconomyError('invalid', 'Den varen finnes ikke.');
      return done(await buyOffer(db, req.playerId, offer, eco, town));
    }
    case 'buy-merchant': {
      const raid = await db.merchantRaid(req.raidId);
      if (!raid || raid.attackerId !== req.playerId || !raid.met) throw new EconomyError('invalid', 'Du møtte ikke Gubben Gnom i det raidet.');
      if (raid.bought.includes(req.offerId)) throw new EconomyError('invalid', 'Allerede kjøpt.');
      const offer = merchantStock(raid.seed, levelForXp(eco.xp), town.plans).find((o) => o.id === req.offerId);
      if (!offer) throw new EconomyError('invalid', 'Den varen finnes ikke.');
      if (!(await db.markMerchantBought(req.raidId, req.offerId))) throw new EconomyError('invalid', 'Allerede kjøpt.');
      return done(await buyOffer(db, req.playerId, offer, eco, town));
    }
    case 'claim-quest': {
      const claims = await db.questClaims(req.playerId);
      // Today's board in any time zone: yesterday, today or tomorrow (UTC).
      const days = [-1, 0, 1].map((d) => new Date(now + d * 86400_000).toISOString().slice(0, 10));
      const quest = days.flatMap((d) => activeQuests(d, claims)).find((q) => q.key === req.key);
      if (!quest) throw new EconomyError('invalid', 'Det oppdraget er ikke aktivt.');
      if (!CLASS_IDS.includes(req.classId)) throw new EconomyError('invalid', 'Ukjent klasse.');
      if (!(await db.claimQuest(req.playerId, req.key))) throw new EconomyError('invalid', 'Allerede hentet.');
      const r = quest.def.reward;
      await db.applyTown(req.playerId, { goldDelta: r.gold ?? 0, ...(r.materials ? { materialsDelta: r.materials } : {}), ...(r.plan ? { addPlan: r.plan } : {}) });
      if (r.xp) await db.applyEconomy(req.playerId, { xpDelta: r.xp });
      const items = rewardItems(r, req.key, req.classId, levelForXp(eco.xp));
      if (items.length > 0) await db.ledgerAdd(req.playerId, items);
      return done({ items });
    }
    case 'sell': {
      const item = await db.ledgerItem(req.playerId, req.uid);
      if (!item) throw new EconomyError('invalid', 'Den tingen kan ikke selges.');
      if (!(await db.ledgerRemove(req.playerId, req.uid))) throw new EconomyError('invalid', 'Allerede solgt.');
      await db.applyTown(req.playerId, { goldDelta: sellValue(item) });
      return done({ removed: req.uid });
    }
  }
}

export { todayKey };
