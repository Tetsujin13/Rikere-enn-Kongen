// The hero: level, equipment, passive abilities, talents and two specs.
// Turns all of it into a CombatLoadout, the plain numbers a raid runs on.
// Spells come from the class (the weapon) and the level, like in WoW; gear
// teaches passives (Ferdigheter and Evner) through AP.

import { readLook, type Look } from './look';
import { DIFFICULTIES, DIFFICULTY, type Difficulty } from '../dungeons';
import { itemProcs } from './forgeQuality';
import { CLASS_KITS, SPELLS, spellsAtLevel } from '../classes';
import { BAR_SIZE, scaleFx, type BarSpell, type CombatLoadout } from '../combat/loadout';
import type { SpellDef } from '../combat/types';
import { MONSTERS } from '../content';
import { createRng } from '../rng';
import { CLASS_IDS, toClassId, type ClassId } from '../types';
import { ABILITIES, ABILITY_SLOTS, type AbilityKind } from './abilities';
import { EQUIP_SLOTS, RARITIES, type Rarity, itemMods, itemProblem, itemSlotOf, newUid, rollBossItem, rollItem, rollRarity, STARTER_BASES, type EquipSlot, type Item } from './items';
import { addMods, levelMods, levelScale, resolveStats, type StatMods } from './stats';
import { mainTree, MAX_LEVEL, pointsAvailable, talentEffects, talentProblems, type TalentPoints } from './talents';
import { WEAPON_NODES, weaponProblem } from './weapons';

export interface Spec {
  equipment: Partial<Record<EquipSlot, string>>;
  abilities: Record<AbilityKind, string[]>;
  /** Talent points per class (the weapon decides the class). */
  talents: Partial<Record<ClassId, TalentPoints>>;
  /** Action bar per class: spell ids by slot; missing = the default bar. */
  bars: Partial<Record<ClassId, (string | null)[]>>;
}

export interface HeroData {
  version: 2;
  xp: number;
  items: Item[];
  specs: Spec[];
  activeSpec: number;
  /** Bought at the hero trainer: a second spec you can swap to in a raid. */
  dualSpec: boolean;
  ap: Record<string, number>;
  learned: string[];
  /** How the hero looks (default: the way the class is usually drawn). */
  look?: Look;
}

export type Loadout = CombatLoadout;

export const DUAL_SPEC_COST = 1000;
export const TALENT_RESET_COST = 100;
export const HERO_VERSION = 2;

const emptyAbilities = (): Record<AbilityKind, string[]> => ({ skill: [], trait: [] });

export function starterWeapon(classId: ClassId): Item {
  const node = WEAPON_NODES[STARTER_BASES[classId]]!;
  // The starter keeps no stats (as before): the class kit carries the numbers.
  return { uid: `w-${classId}`, base: node.id, name: node.name, slot: 'weapon', level: 1, rarity: 'common', mods: {}, teaches: [...node.teaches], classId };
}

export function newSpec(classId: ClassId): Spec {
  return { equipment: { weapon: `w-${classId}` }, abilities: emptyAbilities(), talents: {}, bars: {} };
}

export function newHero(classId: ClassId = 'warrior'): HeroData {
  return {
    version: 2,
    xp: 0,
    items: CLASS_IDS.map(starterWeapon),
    specs: [newSpec(classId)],
    activeSpec: 0,
    dualSpec: false,
    ap: {},
    learned: [],
  };
}

/**
 * Brings an old hero up to date. Version 1 (four classes, gear-taught
 * attacks) is reset as announced: weapons and talents start over, while
 * level, armour, and passives already learned are kept.
 */
export function migrateHero(raw: unknown): HeroData {
  const h = (raw ?? {}) as Partial<HeroData> & { version?: number; talents?: unknown };
  if (h.version === HERO_VERSION && Array.isArray(h.specs)) {
    if (!h.look) return h as HeroData;
    const hero = h as HeroData;
    return { ...hero, look: readLook(hero.look, specClass(hero, hero.specs[hero.activeSpec] ?? hero.specs[0]!)) };
  }
  const fresh = newHero();
  const oldItems = Array.isArray(h.items) ? (h.items as Item[]) : [];
  const keep = oldItems.filter((it) => it.slot !== 'weapon').map((it) => ({ ...it, teaches: (it.teaches ?? []).filter((id) => !!ABILITIES[id]) }));
  const oldSpecs = Array.isArray(h.specs) ? (h.specs as Partial<Spec>[]) : [];
  const specs = (oldSpecs.length > 0 ? oldSpecs : [{}]).slice(0, 2).map((old) => {
    const weapon = old.equipment?.weapon ? oldItems.find((i) => i.uid === old.equipment!.weapon) : undefined;
    const classId = toClassId(weapon?.classId);
    const spec = newSpec(classId);
    for (const slot of EQUIP_SLOTS) {
      const uid = old.equipment?.[slot];
      if (slot !== 'weapon' && uid && keep.some((i) => i.uid === uid)) spec.equipment[slot] = uid;
    }
    for (const kind of ['skill', 'trait'] as const) spec.abilities[kind] = (old.abilities?.[kind] ?? []).filter((id) => !!ABILITIES[id]).slice(0, ABILITY_SLOTS[kind]);
    return spec;
  });
  return {
    ...fresh,
    xp: typeof h.xp === 'number' ? h.xp : 0,
    items: [...fresh.items, ...keep],
    specs,
    activeSpec: h.dualSpec && specs.length > 1 ? Math.min(1, Math.max(0, h.activeSpec ?? 0)) : 0,
    dualSpec: !!h.dualSpec,
    ap: Object.fromEntries(Object.entries(h.ap ?? {}).filter(([id]) => !!ABILITIES[id])),
    learned: (h.learned ?? []).filter((id) => !!ABILITIES[id]),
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
  return toClassId(itemByUid(h, spec.equipment.weapon)?.classId);
}

export function specTalents(h: HeroData, spec: Spec): TalentPoints {
  return spec.talents[specClass(h, spec)] ?? {};
}

export function equippedItems(h: HeroData, spec: Spec): Item[] {
  // Shields only count for classes that can carry one.
  const shield = CLASS_KITS[specClass(h, spec)].shield;
  return EQUIP_SLOTS.filter((s) => s !== 'offhand' || shield)
    .map((s) => itemByUid(h, spec.equipment[s]))
    .filter((i): i is Item => !!i);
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
  for (const it of equippedItems(h, spec)) for (const a of it.teaches) if (!h.learned.includes(a) && ABILITIES[a]) out.add(a);
  return [...out];
}

// ------------------------------------------------------------ spells and the action bar

/** Every spell this class knows at this level with these talents. */
export function knownSpells(classId: ClassId, level: number, points: TalentPoints): SpellDef[] {
  const base = spellsAtLevel(classId, level);
  const granted = talentEffects(classId, points)
    .grants.map((id) => SPELLS[id])
    .filter((s): s is SpellDef => !!s && s.classId === classId);
  return [...base, ...granted.filter((g) => !base.includes(g))];
}

/** The default bar: talent spells first (they define the spec), then by level. */
export function defaultBar(classId: ClassId, level: number, points: TalentPoints): string[] {
  const known = knownSpells(classId, level, points);
  const granted = known.filter((s) => s.level === 0);
  const rest = known.filter((s) => s.level > 0);
  return [...rest.slice(0, BAR_SIZE - granted.length), ...granted].slice(0, BAR_SIZE).map((s) => s.id);
}

/** The bar as the player set it, minus spells no longer known; empty slots are null. */
export function actionBar(h: HeroData, spec: Spec, level = heroLevel(h)): (string | null)[] {
  const classId = specClass(h, spec);
  const points = specTalents(h, spec);
  const saved = spec.bars[classId];
  if (!saved) return defaultBar(classId, level, points);
  const known = new Set(knownSpells(classId, level, points).map((s) => s.id));
  const bar = saved.slice(0, BAR_SIZE).map((id) => (id && known.has(id) ? id : null));
  // Newly learned spells go into free slots.
  const placed = new Set(bar.filter(Boolean));
  for (const id of defaultBar(classId, level, points)) {
    if (placed.has(id)) continue;
    const free = bar.indexOf(null);
    if (free >= 0) bar[free] = id;
    else if (bar.length < BAR_SIZE) bar.push(id);
    placed.add(id);
  }
  return bar;
}

function toBarSpell(s: SpellDef, sm: { damage: number; cooldown: number; cost: number; cast: number } | undefined, scale = 1): BarSpell {
  const dmg = 1 + (sm?.damage ?? 0);
  const cost = Object.fromEntries(Object.entries(s.cost).map(([k, v]) => [k, k === 'runes' || k === 'shards' ? v : (v as number) * (1 - Math.min(0.6, sm?.cost ?? 0))]));
  return {
    id: s.id,
    name: s.name,
    icon: s.icon,
    cost,
    ...(s.gain ? { gain: s.gain } : {}),
    cast: Math.max(0, s.cast * (1 - Math.min(0.6, sm?.cast ?? 0))),
    ...(s.channel ? { channel: s.channel } : {}),
    cooldown: Math.max(0, s.cooldown * (1 - Math.min(0.6, sm?.cooldown ?? 0))),
    ...(s.offGcd ? { offGcd: true } : {}),
    range: s.range,
    ...(s.finisher ? { finisher: true } : {}),
    ...(s.forms ? { forms: s.forms } : {}),
    ...(s.mobile ? { mobile: true } : {}),
    effects: scaleFx(dmg !== 1 ? scaleFx(s.effects, dmg, true) : s.effects, scale),
  };
}

/** How the weapon looks in a raid: its rarity glows, masterworks shine brighter. */
function weaponLook(items: readonly Item[]): { weaponGlow?: { rarity: Item['rarity']; masterwork: boolean } } {
  const w = items.find((i) => i.slot === 'weapon');
  if (!w || w.rarity === 'common') return {};
  return { weaponGlow: { rarity: w.rarity, masterwork: (w.tags ?? []).includes('masterwork') } };
}

export function buildLoadout(h: HeroData, specIndex = h.activeSpec, levelOverride?: number): Loadout {
  const spec = h.specs[specIndex] ?? h.specs[0]!;
  const classId = specClass(h, spec);
  const kit = CLASS_KITS[classId];
  const level = levelOverride ?? heroLevel(h);
  const points = specTalents(h, spec);
  const te = talentEffects(classId, points);
  const available = availableAbilities(h, spec);

  const mods: StatMods = {};
  addMods(mods, levelMods(classId, level));
  addMods(mods, te.mods);
  addMods(mods, itemMods(equippedItems(h, spec)));
  const passives: string[] = [];
  for (const kind of ['skill', 'trait'] as const) {
    for (const id of spec.abilities[kind].slice(0, ABILITY_SLOTS[kind])) {
      const a = ABILITIES[id];
      if (!a || !available.has(id)) continue;
      addMods(mods, a.mods);
      passives.push(id);
    }
  }
  const stats = resolveStats(classId, mods, level);
  const scale = levelScale(level) * (kit.power ?? 1);
  const scaleAuto = (a: Loadout['auto']) => ({ ...a, damage: a.damage * scale });
  const bar = actionBar(h, spec, level)
    .map((id) => (id ? SPELLS[id] : undefined))
    .filter((s): s is SpellDef => !!s)
    .map((s) => toBarSpell(s, te.spellMods[s.id], scale));
  return {
    classId,
    level,
    stats,
    resource: kit.resource,
    ...(kit.formResources ? { formResources: kit.formResources } : {}),
    gcd: kit.gcd,
    auto: scaleAuto(kit.auto),
    ...(kit.formAuto ? { formAuto: Object.fromEntries(Object.entries(kit.formAuto).map(([f, a]) => [f, scaleAuto(a)])) } : {}),
    ...(kit.formMods ? { formMods: kit.formMods } : {}),
    bar,
    ...(mainTree(classId, points) ? { specTree: mainTree(classId, points)!.id } : {}),
    procs: [...(kit.procs ?? []), ...te.procs, ...itemProcs(equippedItems(h, spec))].map((p) => ({ ...p, effect: scaleFx([p.effect], scale)[0]! })),
    ...weaponLook(equippedItems(h, spec)),
    passives,
    ...(kit.shield && equippedItems(h, spec).some((i) => i.slot === 'shield') ? { shield: true } : {}),
  };
}

/** A class's plain loadout (no hero data): bots, AI castles and tests. */
export function defaultLoadout(classId: ClassId, level = 1): Loadout {
  return buildLoadout(newHero(classId), 0, level);
}

/** Loadouts for a raid: the active spec, plus the other one with dual spec. */
export function raidLoadouts(h: HeroData): Loadout[] {
  const mine = (i: number): Loadout => ({ ...buildLoadout(h, i), ...(h.look ? { look: h.look } : {}) });
  const main = mine(h.activeSpec);
  if (!h.dualSpec || h.specs.length < 2) return [main];
  return [main, mine(h.activeSpec === 0 ? 1 : 0)];
}

/** What the server checks before trusting a hero. */
export function heroProblems(h: HeroData, level: number): string[] {
  const out: string[] = [];
  if (h.version !== HERO_VERSION || !Array.isArray(h.items) || !Array.isArray(h.specs) || h.specs.length < 1 || h.specs.length > 2) return ['Ugyldig helt.'];
  if (h.dualSpec === false && h.activeSpec !== 0) out.push('Ugyldig spesialisering.');
  for (const it of h.items) {
    if (it.slot === 'weapon' || it.slot === 'shield') {
      if (it.uid.startsWith('w-') && it.level === 1 && Object.keys(it.mods).length === 0 && WEAPON_NODES[it.base]?.tier === 1) continue; // starter weapons
      const wp = weaponProblem(it);
      if (wp) out.push(wp);
      if (it.level > level + 2) out.push(`${it.name} har for høyt nivå.`);
      continue;
    }
    const p = itemProblem(it, level);
    if (p) out.push(p);
  }
  for (const spec of h.specs) {
    for (const [ci, pts] of Object.entries(spec.talents ?? {})) out.push(...talentProblems(ci as ClassId, level, pts ?? {}));
    for (const [ci, bar] of Object.entries(spec.bars ?? {})) {
      // Older saves had ten slots; only the first eight are used.
      if (!Array.isArray(bar) || bar.length > 10) out.push('Ugyldig handlingslinje.');
      else if (bar.some((id) => id !== null && SPELLS[id]?.classId !== ci)) out.push('Ukjent trolldom på handlingslinjen.');
    }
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
  /** Dungeon difficulty: harder means more and better loot, more XP. */
  difficulty?: Difficulty;
  reachedTreasure: boolean;
  monsterLevel?: number;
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
  // Stronger castles teach more: +6 % per monster level.
  const levelFactor = 1 + (Math.max(1, f.monsterLevel ?? 1) - 1) * 0.06;
  const diff = DIFFICULTY[f.difficulty ?? 'normal'].xp;
  return Math.round(base * xpBonus * levelFactor * diff * (practice ? 0.25 : 1));
}

/** Loot: deterministic from the raid seed, so the server rolls the same items. */
export function rollDrops(seed: number, f: RaidFacts, level: number): Item[] {
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  const diff = DIFFICULTY[f.difficulty ?? 'normal'];
  let count = f.chestsOpened + (f.bossKilled ? 1 : 0);
  if (rng.next() < (f.reachedTreasure ? 0.3 : 0.15)) count++;
  // Harder dungeons: extra pieces for finishing.
  if (f.reachedTreasure || f.bossKilled) count += diff.extraDrops;
  count = Math.min(4 + diff.extraDrops, count);
  const luck = (1 + f.stars * 0.15 + (f.bossKilled ? 0.3 : 0)) * diff.luck;
  const floor = RARITIES.indexOf(diff.minRarity);
  const atLeast = (r: Rarity): Rarity => (RARITIES.indexOf(r) < floor ? diff.minRarity : r);
  const items: Item[] = [];
  // The final boss: a one in four chance of one of its own pieces.
  const boss = f.bossKilled ? BOSSES.find((b) => (f.killedTypes?.[b] ?? 0) > 0) : undefined;
  if (boss && rng.next() < 0.25 + DIFFICULTIES.indexOf(f.difficulty ?? 'normal') * 0.15) {
    const unique = rollBossItem(rng, boss, Math.max(1, Math.min(MAX_LEVEL, level + 1 + diff.itemLevelBonus)));
    if (unique) {
      items.push({ ...unique, uid: newUid(rng) });
      count--;
    }
  }
  for (let i = 0; i < count; i++) {
    const itemLevel = Math.max(1, Math.min(MAX_LEVEL, level + diff.itemLevelBonus + (rng.next() < 0.3 ? 1 : 0)));
    items.push({ ...rollItem(rng, itemLevel, atLeast(rollRarity(rng, luck))), uid: newUid(rng) });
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

export function itemClass(it: Item): ClassId | undefined {
  return it.classId ? toClassId(it.classId) : undefined;
}
