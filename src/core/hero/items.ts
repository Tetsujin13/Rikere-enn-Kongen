// Equipment: 14 slots (a shield in the off hand for warriors, paladins and
// shamans). The weapon decides the class. Items carry stats and
// may teach abilities (learned for good once their AP bar is full).
// Weapons with rarities, crafting and synthesis come in M8; here are the
// starter weapons and the armour and jewellery that drop in raids.

import { createRng, type Rng } from '../rng';
import type { ClassId } from '../types';
import { addMods, type StatKey, type StatMods } from './stats';

export type EquipSlot = 'weapon' | 'offhand' | 'head' | 'chest' | 'arms' | 'wrist' | 'waist' | 'legs' | 'feet' | 'ring1' | 'ring2' | 'neck' | 'trinket1' | 'trinket2';
export type ItemSlot = 'weapon' | 'shield' | 'head' | 'chest' | 'arms' | 'wrist' | 'waist' | 'legs' | 'feet' | 'ring' | 'neck' | 'trinket';

export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'offhand', 'head', 'neck', 'chest', 'arms', 'wrist', 'waist', 'legs', 'feet', 'ring1', 'ring2', 'trinket1', 'trinket2'];

export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: 'Våpen',
  offhand: 'Skjold',
  head: 'Hode',
  neck: 'Hals',
  chest: 'Bryst',
  arms: 'Armer',
  wrist: 'Håndledd',
  waist: 'Midje',
  legs: 'Bein',
  feet: 'Føtter',
  ring1: 'Ring',
  ring2: 'Ring',
  trinket1: 'Pyntegjenstand',
  trinket2: 'Pyntegjenstand',
};

export function itemSlotOf(slot: EquipSlot): ItemSlot {
  return slot === 'ring1' || slot === 'ring2' ? 'ring' : slot === 'trinket1' || slot === 'trinket2' ? 'trinket' : slot === 'offhand' ? 'shield' : slot;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const RARITY_NAMES: Record<Rarity, string> = { common: 'Vanlig', uncommon: 'Uvanlig', rare: 'Sjelden', epic: 'Episk', legendary: 'Legendarisk' };
export const RARITY_COLORS: Record<Rarity, string> = { common: '#d8d0c0', uncommon: '#6fd36b', rare: '#5aa8ff', epic: '#c77dff', legendary: '#ffb340' };
const RARITY_BUDGET: Record<Rarity, number> = { common: 1, uncommon: 1.4, rare: 1.9, epic: 2.5, legendary: 3.2 };

export interface Item {
  uid: string;
  base: string;
  name: string;
  slot: ItemSlot;
  level: number;
  rarity: Rarity;
  mods: StatMods;
  /** Abilities it teaches while equipped. */
  teaches: string[];
  /** Weapons: the class they make you. */
  classId?: ClassId;
  /** Materials and extras for M8; 'forged' and 'masterwork' from the smithy. */
  tags?: string[];
  /** Weapon effects (tier 3 and up), see forgeQuality.ts. */
  effects?: { id: string; rank: number }[];
}

// ------------------------------------------------------------ stat budget

/** What one unit of a stat "costs" in the item budget. */
const STAT_COST: Record<StatKey, number> = {
  str: 1,
  agi: 1,
  int: 1,
  sta: 1,
  maxHp: 0.25,
  damage: 100,
  attackSpeed: 120,
  speed: 150,
  armor: 150,
  crit: 150,
  critDamage: 60,
  kraftMax: 0.3,
  kraftRegen: 4,
  cooldown: 150,
  lifesteal: 200,
  potions: 15,
  potionHeal: 80,
  dashCooldown: -10,
  goldFind: 60,
  xpBonus: 60,
  apBonus: 50,
  spellPower: 100,
  health: 150,
};

export function statBudget(level: number, rarity: Rarity): number {
  return (4 + level * 1.5) * RARITY_BUDGET[rarity];
}

export function budgetUsed(mods: StatMods): number {
  let sum = 0;
  for (const k of Object.keys(mods) as StatKey[]) sum += Math.abs((mods[k] ?? 0) * STAT_COST[k]);
  return sum;
}

// ------------------------------------------------------------ catalogue

export interface BaseItem {
  id: string;
  slot: ItemSlot;
  name: string;
  /** Stats this base rolls from (weights). */
  stats: Partial<Record<StatKey, number>>;
  /** Abilities it may teach. */
  teaches?: string[];
}

const BASES: BaseItem[] = [
  { id: 'helm', slot: 'head', name: 'Hjelm', stats: { sta: 3, str: 2, armor: 1 } },
  { id: 'hood', slot: 'head', name: 'Hette', stats: { agi: 3, crit: 1, sta: 1 } },
  { id: 'hat', slot: 'head', name: 'Spiss hatt', stats: { int: 3, kraftMax: 2, spellPower: 1 }, teaches: ['kraft_well'] },
  { id: 'amulet', slot: 'neck', name: 'Amulett', stats: { int: 2, kraftRegen: 1, sta: 1 }, teaches: ['potion_master', 'kraft_well'] },
  { id: 'chain', slot: 'neck', name: 'Kjede', stats: { str: 2, agi: 2, goldFind: 1 }, teaches: ['gold_nose'] },
  { id: 'plate', slot: 'chest', name: 'Brynje', stats: { sta: 3, armor: 2, maxHp: 1 }, teaches: ['thick_skin'] },
  { id: 'jerkin', slot: 'chest', name: 'Lærvest', stats: { agi: 3, sta: 2, speed: 1 } },
  { id: 'robe', slot: 'chest', name: 'Kappe', stats: { int: 3, sta: 1, kraftMax: 1 } },
  { id: 'pauldrons', slot: 'arms', name: 'Skulderplater', stats: { str: 3, sta: 2 } },
  { id: 'sleeves', slot: 'arms', name: 'Ermer', stats: { agi: 2, int: 2, attackSpeed: 1 }, teaches: ['quick_hands'] },
  { id: 'bracers', slot: 'wrist', name: 'Armbånd', stats: { str: 2, agi: 2, crit: 1 }, teaches: ['sharp_edges'] },
  { id: 'cuffs', slot: 'wrist', name: 'Mansjetter', stats: { int: 3, cooldown: 1 } },
  { id: 'belt', slot: 'waist', name: 'Belte', stats: { sta: 3, potionHeal: 1 }, teaches: ['extra_potion', 'potion_master'] },
  { id: 'sash', slot: 'waist', name: 'Skjerf', stats: { agi: 2, int: 2, speed: 1 } },
  { id: 'greaves', slot: 'legs', name: 'Benskinner', stats: { sta: 3, str: 2, armor: 1 } },
  { id: 'trousers', slot: 'legs', name: 'Bukser', stats: { agi: 3, sta: 2 } },
  { id: 'boots', slot: 'feet', name: 'Støvler', stats: { sta: 2, speed: 2 }, teaches: ['light_feet', 'quick_hands'] },
  { id: 'slippers', slot: 'feet', name: 'Tøfler', stats: { int: 2, speed: 1, kraftRegen: 1 }, teaches: ['light_feet'] },
  { id: 'ring', slot: 'ring', name: 'Ring', stats: { str: 1, agi: 1, int: 1, crit: 1, damage: 1 }, teaches: ['brute', 'lifesteal'] },
  { id: 'signet', slot: 'ring', name: 'Seglring', stats: { goldFind: 1, xpBonus: 1, sta: 1 }, teaches: ['fast_learner'] },
  { id: 'charm', slot: 'trinket', name: 'Lykkeamulett', stats: { crit: 1, goldFind: 1, apBonus: 1 }, teaches: ['eager_student', 'gold_nose'] },
  { id: 'idol', slot: 'trinket', name: 'Avgudsfigur', stats: { spellPower: 2, int: 1 }, teaches: ['kraft_well', 'sharp_edges'] },
  { id: 'whetstone', slot: 'trinket', name: 'Slipestein', stats: { damage: 2, str: 1 }, teaches: ['brute'] },
];

/** Everything the smithy knows how to make besides weapons and shields. */
export const ARMOUR_BASES: readonly BaseItem[] = BASES;
const BASE_BY_ID: Record<string, BaseItem> = Object.fromEntries(BASES.map((b) => [b.id, b]));

const SUFFIXES: Record<Rarity, string[]> = {
  common: ['', 'med hull', 'fra loppemarkedet'],
  uncommon: ['av styrke', 'av list', 'av omtanke'],
  rare: ['av Snørrklanen', 'fra Trollhula', 'til Grevinne Pilegrim'],
  epic: ['av Det Store Gjespet', 'fra Kongens skap', 'av evig flaks'],
  legendary: ['som Kongen savner', 'av Den Første Plyndrer', 'av ubeskrivelig gull'],
};

/** Starter weapons: the class comes with the weapon. */
/** Each class's starter weapon (tier 1 of its forge tree). */
export const STARTER_BASES: Record<ClassId, string> = {
  warrior: 'w_sword',
  paladin: 'w_hammer',
  deathknight: 'w_runeblade',
  shaman: 'w_axe',
  hunter: 'w_bow',
  rogue: 'w_daggers',
  druid: 'w_nature',
  priest: 'w_sceptre',
  mage: 'w_staff',
  warlock: 'w_grimoire',
};

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng.next() * items.length)] as T;
}

/** Unit size per stat for rolling (so a roll lands on readable numbers). */
const STEP: Partial<Record<StatKey, number>> = {
  maxHp: 4,
  kraftMax: 5,
  kraftRegen: 0.5,
  potions: 1,
  dashCooldown: -0.5,
};
const PCT_STEP = 0.01;

/** Rolls an armour or jewellery piece from a base, spending the budget on its stats. */
export function rollItem(rng: Rng, level: number, rarity: Rarity, baseId?: string, made?: { fill: number; focus: StatKey | null }): Omit<Item, 'uid'> {
  const base = baseId ? (BASE_BY_ID[baseId] as BaseItem) : pick(rng, BASES);
  const budget = statBudget(level, rarity) * (made ? made.fill : 0.85 + rng.next() * 0.15);
  const keys = Object.keys(base.stats) as StatKey[];
  const weights = keys.map((k) => (base.stats[k] ?? 0) * (made?.focus === k ? 4 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const mods: StatMods = {};
  let spent = 0;
  for (let guard = 0; guard < 400 && spent < budget; guard++) {
    let r = rng.next() * total;
    let key = keys[0] as StatKey;
    for (let i = 0; i < keys.length; i++) {
      r -= weights[i] as number;
      if (r <= 0) {
        key = keys[i] as StatKey;
        break;
      }
    }
    const step = STEP[key] ?? (['str', 'agi', 'int', 'sta'].includes(key) ? 1 : PCT_STEP);
    const cost = Math.abs(step * STAT_COST[key]);
    if (spent + cost > budget) break;
    mods[key] = Math.round(((mods[key] ?? 0) + step) * 1000) / 1000;
    spent += cost;
  }
  const teaches = base.teaches && rarity !== 'common' && rng.next() < 0.75 ? [pick(rng, base.teaches)] : [];
  const suffix = pick(rng, SUFFIXES[rarity]);
  return { base: base.id, name: suffix ? `${base.name} ${suffix}` : base.name, slot: base.slot, level, rarity, mods, teaches };
}

/** Final bosses' own loot: named pieces with fixed flavour (stats still roll). */
export const BOSS_LOOT: Record<string, { base: string; name: string; teaches: string[] }[]> = {
  troll_chieftain: [
    { base: 'helm', name: 'Trollhøvdingens Krone', teaches: ['thick_skin'] },
    { base: 'pauldrons', name: 'Skuldrene til en Høvding', teaches: ['brute'] },
    { base: 'belt', name: 'Høvdingens Bukseseler', teaches: ['extra_potion'] },
  ],
  snot_king: [
    { base: 'robe', name: 'Snørrkongens Kappe', teaches: ['potion_master'] },
    { base: 'signet', name: 'Den Klissete Seglringen', teaches: ['gold_nose'] },
    { base: 'slippers', name: 'Kongelige Slimtøfler', teaches: ['light_feet'] },
  ],
  fire_witch: [
    { base: 'hat', name: 'Ildheksas Spisse Hatt', teaches: ['kraft_well'] },
    { base: 'idol', name: 'Askedukken', teaches: ['sharp_edges'] },
    { base: 'cuffs', name: 'Glødende Mansjetter', teaches: ['quick_hands'] },
  ],
};

/** A boss's own piece: epic, at the given level. */
export function rollBossItem(rng: Rng, boss: string, level: number): Omit<Item, 'uid'> | null {
  const table = BOSS_LOOT[boss];
  if (!table) return null;
  const pickOne = table[Math.floor(rng.next() * table.length)]!;
  const it = rollItem(rng, level, 'epic', pickOne.base);
  return { ...it, name: pickOne.name, teaches: pickOne.teaches, tags: ['boss'] };
}

export function rollRarity(rng: Rng, luck: number): Rarity {
  const r = rng.next() / Math.max(0.2, luck);
  if (r < 0.01) return 'legendary';
  if (r < 0.05) return 'epic';
  if (r < 0.17) return 'rare';
  if (r < 0.45) return 'uncommon';
  return 'common';
}

export function itemMods(items: readonly Item[]): StatMods {
  const out: StatMods = {};
  for (const it of items) addMods(out, it.mods);
  return out;
}

/** Plausibility for the server: no item stronger than its level and rarity allow. */
export function itemProblem(item: Item, heroLevel: number): string | null {
  if (item.level > heroLevel + 2) return `${item.name} har for høyt nivå.`;
  if (budgetUsed(item.mods) > statBudget(item.level, item.rarity) * (item.tags?.includes('forged') ? 1.16 : 1.05) + 0.5) return `${item.name} er for sterk.`;
  return null;
}

export function newUid(rng?: Rng): string {
  const r = rng ?? createRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  return `i${Math.floor(r.next() * 2 ** 31).toString(36)}${Math.floor(r.next() * 2 ** 31).toString(36)}`;
}
