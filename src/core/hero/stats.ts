// Hero numbers: attributes, stat modifiers and the final stats a raid uses.

import { CLASSES, DASH, POTIONS } from '../content';
import type { ClassId } from '../types';

export type Attribute = 'str' | 'agi' | 'int' | 'sta';
export const ATTRIBUTE_NAMES: Record<Attribute, string> = { str: 'Styrke', agi: 'Smidighet', int: 'Intellekt', sta: 'Utholdenhet' };

/** Additive modifiers. Percentages as fractions (0.1 = +10 %). */
export interface StatMods {
  str?: number;
  agi?: number;
  int?: number;
  sta?: number;
  maxHp?: number;
  damage?: number;
  attackSpeed?: number;
  speed?: number;
  armor?: number;
  crit?: number;
  critDamage?: number;
  kraftMax?: number;
  kraftRegen?: number;
  cooldown?: number;
  lifesteal?: number;
  potions?: number;
  potionHeal?: number;
  dashCooldown?: number;
  goldFind?: number;
  xpBonus?: number;
  apBonus?: number;
  spellPower?: number;
  /** More health, as a fraction (talents). */
  health?: number;
}

export type StatKey = keyof StatMods;

export const STAT_NAMES: Record<StatKey, string> = {
  str: 'Styrke',
  agi: 'Smidighet',
  int: 'Intellekt',
  sta: 'Utholdenhet',
  maxHp: 'Liv',
  damage: 'Skade',
  attackSpeed: 'Angrepsfart',
  speed: 'Fart',
  armor: 'Rustning',
  crit: 'Kritisk sjanse',
  critDamage: 'Kritisk skade',
  kraftMax: 'Mana',
  kraftRegen: 'Mana-flyt',
  cooldown: 'Kortere ventetid',
  lifesteal: 'Livstyveri',
  potions: 'Drikker',
  potionHeal: 'Drikkestyrke',
  dashCooldown: 'Rulling',
  goldFind: 'Gullfunn',
  xpBonus: 'Erfaring',
  apBonus: 'Læring (AP)',
  spellPower: 'Trolldomskraft',
  health: 'Liv',
};

/** Shown as percentages in the UI. */
export const PERCENT_STATS: ReadonlySet<StatKey> = new Set(['damage', 'attackSpeed', 'speed', 'armor', 'crit', 'critDamage', 'cooldown', 'lifesteal', 'potionHeal', 'goldFind', 'xpBonus', 'apBonus', 'spellPower', 'health']);

export function addMods(into: StatMods, mods: StatMods, times = 1): StatMods {
  for (const k of Object.keys(mods) as StatKey[]) into[k] = (into[k] ?? 0) + (mods[k] ?? 0) * times;
  return into;
}

export function formatMod(key: StatKey, value: number): string {
  const sign = value >= 0 ? '+' : '−';
  const abs = Math.abs(value);
  if (PERCENT_STATS.has(key)) return `${sign}${Math.round(abs * 1000) / 10} % ${STAT_NAMES[key].toLowerCase()}`;
  // Kept as seconds in old saves; it means a cheaper roll now.
  if (key === 'dashCooldown') return `Rulling koster ${Math.round((Math.abs(value) / DASH.cooldown) * 100)} % ${value < 0 ? 'mindre' : 'mer'}`;
  return `${sign}${Math.round(abs * 10) / 10} ${STAT_NAMES[key].toLowerCase()}`;
}

/** The numbers a raid runs on. */
export interface HeroStats {
  maxHp: number;
  damageMult: number;
  /** Divides attack cooldowns. */
  attackSpeedMult: number;
  speed: number;
  armor: number;
  crit: number;
  critMult: number;
  kraftMax: number;
  kraftRegen: number;
  /** Multiplies ability cooldowns. */
  cooldownMult: number;
  lifesteal: number;
  potions: number;
  potionHeal: number;
  dashCooldown: number;
  goldFind: number;
  spellPower: number;
  xpBonus: number;
  apBonus: number;
}

export const CLASS_MAIN: Record<ClassId, Attribute> = {
  warrior: 'str',
  paladin: 'str',
  deathknight: 'str',
  shaman: 'int',
  hunter: 'agi',
  rogue: 'agi',
  druid: 'int',
  priest: 'int',
  mage: 'int',
  warlock: 'int',
};

/** Attribute points gained per level after the first. */
export const GROWTH = { main: 2, sta: 2, other: 1 };

export const BASE_KRAFT = { max: 100, regen: 4 };

/**
 * How much of an attribute (or flat health/mana) it takes for the same effect
 * at a level: like WoW's ratings, numbers grow with level but don't run away.
 * Level 1 = 1, level 100 ≈ 16.
 */
export function attributeDivisor(level: number): number {
  return 1 + (Math.max(1, level) - 1) * 0.15;
}

/** Base health and damage grow 4 % per level (level 100 ≈ 49×); monsters grow the same way. */
export function levelScale(level: number): number {
  return Math.pow(1.04, Math.max(1, Math.min(100, level)) - 1);
}

/** Final stats for a class, from summed modifiers (level, talents, gear, passives). */
export function resolveStats(classId: ClassId, mods: StatMods, level = 1): HeroStats {
  const cls = CLASSES[classId];
  const k = attributeDivisor(level);
  const main = CLASS_MAIN[classId];
  const str = (mods.str ?? 0) / k;
  const agi = (mods.agi ?? 0) / k;
  const int = (mods.int ?? 0) / k;
  const sta = (mods.sta ?? 0) / k;
  const mainValue = main === 'str' ? str : main === 'agi' ? agi : int;
  return {
    maxHp: Math.round((cls.maxHp + sta * 3 + str * 0.5 + (mods.maxHp ?? 0) / k) * levelScale(level) * (1 + (mods.health ?? 0))),
    damageMult: 1 + mainValue * 0.01 + (mods.damage ?? 0),
    attackSpeedMult: 1 + agi * 0.003 + (mods.attackSpeed ?? 0),
    speed: cls.speed * (1 + Math.min(0.5, mods.speed ?? 0)),
    armor: Math.min(0.6, Math.max(0, mods.armor ?? 0)),
    crit: Math.min(0.6, agi * 0.001 + mainValue * 0.001 + (mods.crit ?? 0)),
    critMult: 1.5 + (mods.critDamage ?? 0),
    kraftMax: Math.round(BASE_KRAFT.max + int * 2 + (mods.kraftMax ?? 0) / k),
    kraftRegen: BASE_KRAFT.regen + (mods.kraftRegen ?? 0),
    cooldownMult: 1 - Math.min(0.4, mods.cooldown ?? 0),
    lifesteal: Math.min(0.3, mods.lifesteal ?? 0),
    potions: POTIONS.perRaid + Math.floor(mods.potions ?? 0),
    potionHeal: POTIONS.heal + (mods.potionHeal ?? 0),
    dashCooldown: Math.max(1.5, DASH.cooldown + (mods.dashCooldown ?? 0)),
    goldFind: 1 + (mods.goldFind ?? 0),
    // Spells scale with the class's main attribute (a paladin's holy strikes with strength).
    spellPower: 1 + mainValue * 0.01 + (mods.spellPower ?? 0),
    xpBonus: 1 + (mods.xpBonus ?? 0),
    apBonus: 1 + (mods.apBonus ?? 0),
  };
}

export function levelMods(classId: ClassId, level: number): StatMods {
  const n = Math.max(0, level - 1);
  const main = CLASS_MAIN[classId];
  const mods: StatMods = { str: n * GROWTH.other, agi: n * GROWTH.other, int: n * GROWTH.other, sta: n * GROWTH.sta };
  mods[main] = n * GROWTH.main;
  return mods;
}
