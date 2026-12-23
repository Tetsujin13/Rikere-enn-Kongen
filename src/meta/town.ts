// The town: smithy, forging, the shopkeeper and the wandering merchant.
// Online the server decides (and keeps a ledger of real items); offline the
// same rules run on the save.

import { forgeWeapon } from '../core/hero/forgeQuality';
import { MAX_LEVEL } from '../core/rules';
import { todayKey } from '../core/ai/generator';
import { heroLevel } from '../core/hero/hero';
import { craftArmour, craftCost, craftProblem, meltYield, type CraftGrade } from '../core/hero/armoury';
import type { StatKey } from '../core/hero/stats';
import type { Item } from '../core/hero/items';
import {
  forgeProblem,
  forgeRng,
  makeWeapon,
  merchantStock,
  rollWeaponDrops,
  sellValue,
  shopStock,
  smithyUpgradeCost,
  WEAPON_NODES,
  type DropFacts,
  type MaterialDrops,
  type Offer,
} from '../core/hero/weapons';
import { online } from '../net/online';
import { store, type Profile } from './store';
import { recordQuestEvent } from './quests';

const latest = (p: Profile) => store.snapshot.profiles.find((x) => x.id === p.id) ?? p;
const useServer = (p: Profile) => online.on && !!latest(p).remoteId;

function addMaterials(into: Record<string, number>, delta: Record<string, number>): Record<string, number> {
  const out = { ...into };
  for (const [k, v] of Object.entries(delta)) out[k] = (out[k] ?? 0) + v;
  return out;
}

export async function upgradeSmithy(profile: Profile): Promise<void> {
  const p = latest(profile);
  const cost = smithyUpgradeCost(p.smithyLevel);
  if (cost === null) throw new Error('Smia er allerede på toppnivå.');
  if (p.gold < cost) throw new Error(`Du trenger ${cost} gull.`);
  if (useServer(p)) {
    await online.town(p, { action: 'upgrade-smithy' });
    return;
  }
  store.update(p.id, (q) => ({ ...q, gold: q.gold - cost, smithyLevel: q.smithyLevel + 1 }));
}

export async function forge(profile: Profile, nodeId: string, fromUid: string): Promise<Item> {
  const p = latest(profile);
  const node = WEAPON_NODES[nodeId];
  if (!node) throw new Error('Ukjent våpen.');
  const from = node.from.length === 0 ? null : (p.hero.items.find((i) => i.uid === fromUid) ?? null);
  const why = forgeProblem(node, from, { gold: p.gold, smithyLevel: p.smithyLevel, materials: p.materials, plans: p.plans, level: heroLevel(p.hero) });
  if (why) throw new Error(why);
  if (p.hero.specs.some((s) => Object.values(s.equipment).includes(fromUid)) && !fromUid.startsWith('w-')) throw new Error('Ta av våpenet før du smir det om.');
  if (useServer(p)) {
    const res = await online.town(p, { action: 'forge', nodeId, fromUid });
    if (!res.item) throw new Error('Smeden fant ikke noe.');
    recordQuestEvent(p, { kind: 'forge' });
    return res.item;
  }
  const { item } = forgeWeapon(forgeRng(p.id, p.forgeCounter), node, { heroLevel: heroLevel(p.hero), smithyLevel: p.smithyLevel, from });
  const negative = Object.fromEntries(Object.entries(node.materials).map(([k, v]) => [k, -v]));
  store.update(p.id, (q) => ({
    ...q,
    gold: q.gold - node.gold,
    materials: addMaterials(q.materials, negative),
    forgeCounter: q.forgeCounter + 1,
    hero: { ...q.hero, items: [...q.hero.items.filter((i) => !from || fromUid.startsWith('w-') || i.uid !== fromUid), item] },
  }));
  recordQuestEvent(p, { kind: 'forge' });
  return item;
}

/** Orders a piece of armour or jewellery. */
export async function craft(profile: Profile, base: string, grade: CraftGrade, focus: StatKey | null): Promise<Item> {
  const p = latest(profile), level = heroLevel(p.hero);
  const why = craftProblem(base, grade, { gold: p.gold, smithyLevel: p.smithyLevel, materials: p.materials, level });
  if (why) throw new Error(why);
  if (useServer(p)) {
    const res = await online.town(p, { action: 'craft', base, grade, focus });
    if (!res.item) throw new Error('Smeden fant ikke noe.');
    recordQuestEvent(p, { kind: 'forge' });
    return res.item;
  }
  const { item } = craftArmour(forgeRng(p.id, p.forgeCounter), base, grade, { heroLevel: level, smithyLevel: p.smithyLevel, focus });
  const cost = craftCost(base, grade, level);
  store.update(p.id, (q) => ({
    ...q,
    gold: q.gold - cost.gold,
    materials: addMaterials(q.materials, Object.fromEntries(Object.entries(cost.materials).map(([k, v]) => [k, -v]))),
    forgeCounter: q.forgeCounter + 1,
    hero: { ...q.hero, items: [...q.hero.items, item] },
  }));
  recordQuestEvent(p, { kind: 'forge' });
  return item;
}

/** Melts a thing down to materials. */
export async function melt(profile: Profile, uid: string): Promise<Record<string, number>> {
  const p = latest(profile);
  const item = p.hero.items.find((i) => i.uid === uid);
  if (!item) throw new Error('Finner ikke tingen.');
  if (uid.startsWith('w-')) throw new Error('Startvåpen kan ikke smeltes.');
  if (p.hero.specs.some((s) => Object.values(s.equipment).includes(uid))) throw new Error('Ta den av først.');
  const got = meltYield(item);
  if (useServer(p)) {
    await online.town(p, { action: 'melt', uid });
    return got;
  }
  store.update(p.id, (q) => ({ ...q, materials: addMaterials(q.materials, got), hero: { ...q.hero, items: q.hero.items.filter((i) => i.uid !== uid) } }));
  return got;
}

export function todaysShop(profile: Profile, now = new Date()): { day: string; offers: Offer[] } {
  const day = todayKey(now);
  return { day, offers: shopStock(day, heroLevel(profile.hero)) };
}

function applyOffer(p: Profile, offer: Offer): void {
  store.update(p.id, (q) => ({
    ...q,
    gold: q.gold - offer.price,
    materials: offer.material ? addMaterials(q.materials, { [offer.material.id]: offer.material.count }) : q.materials,
    plans: offer.plan && !q.plans.includes(offer.plan) ? [...q.plans, offer.plan] : q.plans,
    hero: offer.item ? { ...q.hero, items: [...q.hero.items, { ...offer.item, uid: `${offer.item.uid}-${q.gold}` }] } : q.hero,
  }));
}

export async function buyFromShop(profile: Profile, day: string, offer: Offer): Promise<void> {
  const p = latest(profile);
  if (p.gold < offer.price) throw new Error(`Du trenger ${offer.price} gull.`);
  if (offer.plan && p.plans.includes(offer.plan)) throw new Error('Du har allerede den tegningen.');
  if (useServer(p)) {
    await online.town(p, { action: 'buy', day, offerId: offer.id });
    return;
  }
  applyOffer(p, offer);
}

/** Merchant wares for a raid where you met him. `bought` tracks offers already taken. */
export function merchantOffers(profile: Profile, seed: number): Offer[] {
  const p = latest(profile);
  return merchantStock(seed, heroLevel(p.hero), p.plans);
}

export async function buyFromMerchant(profile: Profile, raidId: string | null, offer: Offer): Promise<void> {
  const p = latest(profile);
  if (p.gold < offer.price) throw new Error(`Du trenger ${offer.price} gull.`);
  if (raidId && useServer(p)) {
    await online.town(p, { action: 'buy-merchant', raidId, offerId: offer.id });
    return;
  }
  applyOffer(p, offer);
}

export async function sell(profile: Profile, uid: string): Promise<number> {
  const p = latest(profile);
  const item = p.hero.items.find((i) => i.uid === uid);
  if (!item) throw new Error('Finner ikke tingen.');
  if (uid.startsWith('w-')) throw new Error('Startvåpen kan ikke selges.');
  if (p.hero.specs.some((s) => Object.values(s.equipment).includes(uid))) throw new Error('Ta den av først.');
  const value = sellValue(item);
  if (useServer(p)) {
    await online.town(p, { action: 'sell', uid });
    return value;
  }
  store.update(p.id, (q) => ({ ...q, gold: q.gold + value, hero: { ...q.hero, items: q.hero.items.filter((i) => i.uid !== uid) } }));
  return value;
}

/** Materials, weapons and plans from a raid (the server rolls the same). */
export function applyLoot(profile: Profile, facts: DropFacts, seed: number, level: number): MaterialDrops {
  const p = latest(profile);
  const drops = rollWeaponDrops(seed, facts, level, p.plans);
  store.update(p.id, (q) => ({
    ...q,
    materials: addMaterials(q.materials, drops.materials),
    plans: [...q.plans, ...drops.plans.filter((x) => !q.plans.includes(x))],
    hero: { ...q.hero, items: [...q.hero.items, ...drops.weapons] },
  }));
  return drops;
}
