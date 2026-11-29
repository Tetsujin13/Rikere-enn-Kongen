// The hero: level, equipment, abilities, talents and two specs. Turns all of
// it into a Loadout, the plain numbers a raid simulation runs on.

import { CLASSES, MONSTERS } from '../content';
import { createRng } from '../rng';
import { CLASS_IDS, type ClassId } from '../types';
import { ABILITIES, ABILITY_SLOTS, isActive, usableBy, type AbilityKind, type ActiveAbility, type Effect } from './abilities';
import { EQUIP_SLOTS, itemMods, itemProblem, itemSlotOf, newUid, rollBossItem, rollItem, rollRarity, STARTER_WEAPONS, type EquipSlot, type Item } from './items';
import { addMods, levelMods, resolveStats, type HeroStats, type StatMods } from './stats';
import { weaponProblem } from './weapons';
import { MAX_LEVEL, pointsAvailable, talentMods, talentProblems, type TalentPoints } from './talents';

export interface Spec {
  equipment: Partial<Record<EquipSlot, string>>;
  abilities: Record<AbilityKind, string[]>;
}

export interface HeroData {
  version: 1;
  xp: number;
  items: Item[];
  specs: Spec[];
  activeSpec: number;
  /** Bought at the hero trainer: a second spec you can swap to in a raid. */
  dualSpec: boolean;
  talents: Partial<Record<ClassId, TalentPoints>>;
  ap: Record<string, number>;
  learned: string[];
}

export interface ResolvedActive {
  id: string;
  name: string;
  kind: 'attack' | 'spell';
  cost: number;
  cooldown: number;
  effect: Effect;
}

/** Everything the simulation needs to know about the hero. JSON-safe. */
export interface Loadout {
  classId: ClassId;
  stats: HeroStats;
  /** Up to five, in button order. */
  actives: ResolvedActive[];
  passives: string[];
}

export const MAX_ACTIVES = ABILITY_SLOTS.attack + ABILITY_SLOTS.spell;
export const DUAL_SPEC_COST = 1000;
export const TALENT_RESET_COST = 100;

const emptyAbilities = (): Record<AbilityKind, string[]> => ({ attack: [], spell: [], skill: [], trait: [] });

export function newHero(classId: ClassId = 'knight'): HeroData {
  const items: Item[] = CLASS_IDS.map((id) => ({ ...STARTER_WEAPONS[id], uid: `w-${id}` }));
  return {
    version: 1,
    xp: 0,
    items,
    specs: [{ equipment: { weapon: `w-${classId}` }, abilities: { ...emptyAbilities(), attack: [CLASSES[classId].defaultAbility] } }],
    activeSpec: 0,
    dualSpec: false,
    talents: {},
    ap: {},
    learned: CLASS_IDS.map((id) => CLASSES[id].defaultAbility),
  };
}

// ------------------------------------------------------------ levels

/** Total XP needed to reach a level. */
export function xpForLevel(level: number): number {
  return Math.round(120 * Math.pow(Math.max(0, level - 1), 1.7));
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

export function heroLevel(h: HeroData): number {
  return levelForXp(h.xp);
}

// ------------------------------------------------------------ specs

export function itemByUid(h: HeroData, uid: string | undefined): Item | undefined {
  return uid ? h.items.find((i) => i.uid === uid) : undefined;
}

export function specClass(h: HeroData, spec: Spec): ClassId {
  return itemByUid(h, spec.equipment.weapon)?.classId ?? 'knight';
}

export function equippedItems(h: HeroData, spec: Spec): Item[] {
  return EQUIP_SLOTS.map((s) => itemByUid(h, spec.equipment[s])).filter((i): i is Item => !!i);
}

/** Learned for good, or taught by something you wear. */
export function availableAbilities(h: HeroData, spec: Spec): Set<string> {
  const out = new Set(h.learned);
  for (const it of equippedItems(h, spec)) for (const a of it.teaches) out.add(a);
  return out;
}

/** Abilities you're learning from equipment right now. */
export function learningAbilities(h: HeroData, spec: Spec): string[] {
  const out = new Set<string>();
  for (const it of equippedItems(h, spec)) for (const a of it.teaches) if (!h.learned.includes(a)) out.add(a);
  return [...out];
}

// ------------------------------------------------------------ loadout

function scaleEffect(e: Effect, mult: number): Effect {
  return 'damage' in e ? ({ ...e, damage: Math.round(e.damage * mult * 100) / 100 } as Effect) : e;
}

export function buildLoadout(h: HeroData, specIndex = h.activeSpec): Loadout {
  const spec = h.specs[specIndex] ?? h.specs[0]!;
  const classId = specClass(h, spec);
  const level = heroLevel(h);
  const available = availableAbilities(h, spec);
  const talents = talentMods(classId, h.talents[classId] ?? {});

  const mods: StatMods = {};
  addMods(mods, levelMods(classId, level));
  addMods(mods, talents.mods);
  addMods(mods, itemMods(equippedItems(h, spec)));
  const passives: string[] = [];
  for (const kind of ['skill', 'trait'] as const) {
    for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
      const a = ABILITIES[id];
      if (!a || isActive(a) || !available.has(id)) continue;
      addMods(mods, a.mods);
      passives.push(id);
    }
  }
  const stats = resolveStats(classId, mods);

  const actives: ResolvedActive[] = [];
  for (const kind of ['attack', 'spell'] as const) {
    for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
      const a = ABILITIES[id];
      if (!a || !isActive(a) || !available.has(id) || !usableBy(a, classId)) continue;
      const am = talents.abilityMods[id] ?? {};
      const mult = (1 + (am.damage ?? 0)) * (a.kind === 'spell' ? stats.spellPower : 1);
      actives.push({
        id: a.id,
        name: a.name,
        kind: a.kind,
        cost: a.cost,
        cooldown: Math.max(0.5, a.cooldown * stats.cooldownMult * (1 - Math.min(0.5, am.cooldown ?? 0))),
        effect: scaleEffect(a.effect, mult),
      });
    }
  }
  return { classId, stats, actives, passives };
}

/** The class's plain loadout (no hero data): what raids used before heroes. */
export function defaultLoadout(classId: ClassId): Loadout {
  const a = ABILITIES[CLASSES[classId].defaultAbility] as ActiveAbility;
  return {
    classId,
    stats: resolveStats(classId, {}),
    actives: [{ id: a.id, name: a.name, kind: a.kind, cost: a.cost, cooldown: a.cooldown, effect: a.effect }],
    passives: [],
  };
}

/** Loadouts for a raid: the active spec, plus the other one with dual spec. */
export function raidLoadouts(h: HeroData): Loadout[] {
  const main = buildLoadout(h, h.activeSpec);
  if (!h.dualSpec || h.specs.length < 2) return [main];
  return [main, buildLoadout(h, h.activeSpec === 0 ? 1 : 0)];
}

/** What the server checks before trusting a hero. */
export function heroProblems(h: HeroData, level: number): string[] {
  const out: string[] = [];
  if (h.version !== 1 || !Array.isArray(h.items) || !Array.isArray(h.specs) || h.specs.length < 1 || h.specs.length > 2) return ['Ugyldig helt.'];
  if (h.dualSpec === false && h.activeSpec !== 0) out.push('Ugyldig spesialisering.');
  for (const it of h.items) {
    if (it.base.startsWith('w_') && it.uid.startsWith('w-')) continue; // starter weapons
    if (it.slot === 'weapon') {
      const wp = weaponProblem(it);
      if (wp) out.push(wp);
      if (it.level > level + 2) out.push(`${it.name} har for høyt nivå.`);
      continue;
    }
    const p = itemProblem(it, level);
    if (p) out.push(p);
  }
  for (const [ci, pts] of Object.entries(h.talents)) out.push(...talentProblems(ci as ClassId, level, pts ?? {}));
  for (const spec of h.specs) {
    for (const slot of EQUIP_SLOTS) {
      const uid = spec.equipment[slot];
      if (!uid) continue;
      const it = itemByUid(h, uid);
      if (!it) out.push('Utstyr som ikke finnes.');
      else if (itemSlotOf(slot) !== it.slot) out.push(`${it.name} passer ikke i den plassen.`);
    }
    if ((spec.equipment.ring1 && spec.equipment.ring1 === spec.equipment.ring2) || (spec.equipment.trinket1 && spec.equipment.trinket1 === spec.equipment.trinket2)) out.push('Samme ting brukt to ganger.');
    for (const kind of Object.keys(ABILITY_SLOTS) as AbilityKind[]) if ((spec.abilities[kind]?.length ?? 0) > ABILITY_SLOTS[kind]) out.push('For mange evner.');
  }
  if (h.learned.some((id) => !ABILITIES[id])) out.push('Ukjent evne.');
  return out;
}

// ------------------------------------------------------------ raid progress

export interface RaidFacts {
  stars: number;
  reachedTreasure: boolean;
  killedBp: number;
  bossKilled: boolean;
  chestsOpened: number;
  /** Which monsters died (finds the boss for its own loot). */
  killedTypes?: Partial<Record<string, number>>;
}

const BOSSES = ['troll_chieftain', 'snot_king', 'fire_witch'];

export interface HeroGains {
  xp: number;
  ap: Record<string, number>;
  learnedNow: string[];
  levelBefore: number;
  levelAfter: number;
  items: Item[];
}

export function raidXp(f: RaidFacts, xpBonus: number, practice: boolean): number {
  const base = f.killedBp * 4 + f.stars * 25 + (f.bossKilled ? 40 : 0) + f.chestsOpened * 10;
  return Math.round(base * xpBonus * (practice ? 0.25 : 1));
}

/** Loot: deterministic from the raid seed, so the server rolls the same items. */
export function rollDrops(seed: number, f: RaidFacts, level: number): Item[] {
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  let count = f.chestsOpened + (f.bossKilled ? 1 : 0);
  if (rng.next() < (f.reachedTreasure ? 0.3 : 0.15)) count++;
  count = Math.min(4, count);
  const luck = 1 + f.stars * 0.15 + (f.bossKilled ? 0.3 : 0);
  const items: Item[] = [];
  // The final boss: a one in four chance of one of its own pieces.
  const boss = f.bossKilled ? BOSSES.find((b) => (f.killedTypes?.[b] ?? 0) > 0) : undefined;
  if (boss && rng.next() < 0.25) {
    const unique = rollBossItem(rng, boss, Math.max(1, Math.min(MAX_LEVEL, level + 1)));
    if (unique) {
      items.push({ ...unique, uid: newUid(rng) });
      count--;
    }
  }
  for (let i = 0; i < count; i++) {
    const itemLevel = Math.max(1, Math.min(MAX_LEVEL, level + (rng.next() < 0.3 ? 1 : 0)));
    items.push({ ...rollItem(rng, itemLevel, rollRarity(rng, luck)), uid: newUid(rng) });
  }
  return items;
}

/** Applies a raid to the hero: XP, AP towards abilities, new items. */
export function applyRaid(h: HeroData, f: RaidFacts, seed: number, opts: { practice: boolean; specsUsed: number[] }): { hero: HeroData; gains: HeroGains } {
  const levelBefore = heroLevel(h);
  const loadout = buildLoadout(h);
  const xp = raidXp(f, loadout.stats.xpBonus, opts.practice);
  const apGain = Math.round(xp * 0.25 * loadout.stats.apBonus);
  const ap = { ...h.ap };
  const learned = [...h.learned];
  const gainedAp: Record<string, number> = {};
  const learnedNow: string[] = [];
  const learning = new Set<string>();
  for (const si of opts.specsUsed) {
    const spec = h.specs[si];
    if (spec) for (const id of learningAbilities(h, spec)) learning.add(id);
  }
  for (const id of learning) {
    const need = ABILITIES[id]?.ap ?? 0;
    ap[id] = Math.min(need, (ap[id] ?? 0) + apGain);
    gainedAp[id] = apGain;
    if (ap[id]! >= need && !learned.includes(id)) {
      learned.push(id);
      learnedNow.push(id);
    }
  }
  const items = rollDrops(seed, f, levelBefore);
  const hero: HeroData = { ...h, xp: h.xp + xp, ap, learned, items: [...h.items, ...items] };
  return { hero, gains: { xp, ap: gainedAp, learnedNow, levelBefore, levelAfter: heroLevel(hero), items } };
}

export function killedBuildPoints(types: { type: keyof typeof MONSTERS; elite: boolean }[]): number {
  return types.reduce((s, m) => s + (MONSTERS[m.type].buildPoints ?? 0) * (m.elite ? 4 : 1), 0);
}

export { pointsAvailable };
