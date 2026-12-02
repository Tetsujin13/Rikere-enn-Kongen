// What makes a forged weapon special (M25).
//
// - Forged beats found: a weapon from the smithy rolls 20 % more stats than a
//   dropped one of the same rarity.
// - Mesterverk: now and then the smith outdoes himself (more often at a
//   better smithy): one rarity step up, or 15 % more stats on a legendary.
// - Weapon effects: from tier 3 every weapon carries an effect that fires in
//   combat (Flammeslag, Blodrus, Smiens vern …), one rank per tier above 2,
//   and the tier-5 kings' weapons carry a second one.
// - Glow: the weapon glows in the raid in its rarity's colour.

import type { Proc, School } from '../combat/types';
import { MAX_LEVEL } from '../rules';
import type { Rng } from '../rng';
import { RARITIES, type Item, type Rarity } from './items';
import { makeWeapon, TIER_LEVEL, type WeaponNode } from './weapons';

/** Forged weapons roll this much more than dropped ones. */
export const FORGED_BONUS = 1.2;
/** A legendary masterwork rolls this much more again. */
export const MASTERWORK_BONUS = 1.15;

/** Chance of a masterwork at a smithy level. */
export const masterworkChance = (smithyLevel: number): number => 0.08 + 0.04 * Math.max(1, smithyLevel);

/** Each forge tree's school, for the striking effects. */
const TREE_SCHOOL: Record<string, School> = {
  warrior: 'fire',
  paladin: 'holy',
  deathknight: 'frost',
  shaman: 'nature',
  hunter: 'nature',
  rogue: 'nature',
  druid: 'nature',
  priest: 'holy',
  mage: 'arcane',
  warlock: 'shadow',
};

export interface WeaponEffect {
  id: string;
  name: string;
  text: string;
  icon: string;
  /** At rank 1; higher ranks hit harder and fire more often. */
  proc: Proc;
}

const SCHOOL_STRIKE: Record<School, { name: string; icon: string }> = {
  physical: { name: 'Knusende slag', icon: '💥' },
  fire: { name: 'Flammeslag', icon: '🔥' },
  frost: { name: 'Frostbitt', icon: '❄️' },
  arcane: { name: 'Magisk utbrudd', icon: '✨' },
  nature: { name: 'Tordenslag', icon: '⚡' },
  shadow: { name: 'Skyggeslag', icon: '🌑' },
  holy: { name: 'Hellig dom', icon: '🌟' },
};

function strikeEffect(school: School): WeaponEffect {
  const s = SCHOOL_STRIKE[school];
  return {
    id: `strike_${school}`,
    name: s.name,
    icon: s.icon,
    text: 'Treff kan utløse et smell rundt målet.',
    proc: { on: 'auto', chance: 0.12, effect: { k: 'aoe', at: 'target', radius: 1.6, amount: 14, school, ...(school === 'frost' ? { slow: 2 } : {}) } },
  };
}

export const WEAPON_EFFECTS: Record<string, WeaponEffect> = {
  ...Object.fromEntries((Object.keys(SCHOOL_STRIKE) as School[]).map((s) => [`strike_${s}`, strikeEffect(s)])),
  bloodrush: {
    id: 'bloodrush',
    name: 'Blodrus',
    icon: '🩸',
    text: 'Kritiske treff gjør deg raskere en liten stund.',
    proc: { on: 'crit', chance: 0.3, effect: { k: 'buff', id: 'fx_bloodrush', mods: { attackSpeed: 0.15, speed: 0.1 }, seconds: 4 } },
  },
  smithward: {
    id: 'smithward',
    name: 'Smiens vern',
    icon: '🛡️',
    text: 'Når du blir truffet, kan du få et skjold som tar av skaden.',
    proc: { on: 'hurt', chance: 0.15, effect: { k: 'absorb', fraction: 0.08, seconds: 5 } },
  },
  spellsurge: {
    id: 'spellsurge',
    name: 'Kraftbølge',
    icon: '🌀',
    text: 'Trolldom kan gi deg mer trollkraft en stund.',
    proc: { on: 'cast', chance: 0.2, effect: { k: 'buff', id: 'fx_surge', mods: { spellPower: 0.15 }, seconds: 5 } },
  },
  kingswrath: {
    id: 'kingswrath',
    name: 'Kongens vrede',
    icon: '👑',
    text: 'Når et monster faller, slår himmelen ned rundt deg.',
    proc: { on: 'kill', chance: 0.5, effect: { k: 'aoe', at: 'self', radius: 2.4, amount: 22, school: 'holy', stun: 0.6 } },
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bastion',
    icon: '🏰',
    text: 'Når du blir truffet, kan du lege deg litt over tid.',
    proc: { on: 'hurt', chance: 0.12, effect: { k: 'hot', id: 'fx_bulwark', fraction: 0.06, seconds: 6, every: 2 } },
  },
};

const CASTERS = new Set(['priest', 'mage', 'warlock', 'druid', 'shaman']);

/** The effects a tree node's weapons carry (none below tier 3). */
export function nodeEffects(node: WeaponNode): string[] {
  if (node.tier < 3) return [];
  if (node.kind === 'shield') return node.tier >= 5 ? ['smithward', 'bulwark'] : [node.col === 3 ? 'bulwark' : 'smithward'];
  const school = TREE_SCHOOL[node.classId ?? 'warrior'] ?? 'physical';
  const caster = CASTERS.has(node.classId ?? '');
  const byCol = node.col === 1 ? `strike_${school}` : node.col === 2 ? (caster ? 'spellsurge' : 'bloodrush') : 'smithward';
  return node.tier >= 5 ? [`strike_${school}`, 'kingswrath'] : [byCol];
}

export interface ItemEffect {
  id: string;
  rank: number;
}

/** A weapon effect's proc at a rank: +50 % amount and +2 % chance per rank. */
export function effectProc(e: ItemEffect): Proc | null {
  const def = WEAPON_EFFECTS[e.id];
  if (!def) return null;
  const rank = Math.max(1, Math.min(5, e.rank));
  const mult = 1 + 0.5 * (rank - 1);
  const fx = def.proc.effect;
  const effect =
    fx.k === 'aoe' && fx.amount
      ? { ...fx, amount: fx.amount * mult }
      : fx.k === 'absorb'
        ? { ...fx, fraction: fx.fraction * mult }
        : fx.k === 'hot'
          ? { ...fx, fraction: fx.fraction * mult }
          : fx.k === 'buff'
            ? { ...fx, mods: Object.fromEntries(Object.entries(fx.mods).map(([k, v]) => [k, (v as number) * mult])) }
            : fx;
  return { on: def.proc.on, chance: Math.min(0.9, def.proc.chance + 0.02 * (rank - 1)), effect };
}

const step = (r: Rarity, by: number): Rarity => RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(r) + by)] as Rarity;

const TIER_RARITY: Record<number, Rarity> = { 1: 'common', 2: 'uncommon', 3: 'rare', 4: 'epic', 5: 'legendary' };

export interface ForgeResult {
  item: Item;
  masterwork: boolean;
}

/**
 * Forges a weapon: the tier's rarity, the forged bonus, maybe a masterwork,
 * the node's effects. Never weaker than the weapon it was forged from.
 * Deterministic from `rng`, so the server forges the same.
 */
export function forgeWeapon(rng: Rng, node: WeaponNode, opts: { heroLevel: number; smithyLevel: number; from?: Item | null }): ForgeResult {
  const masterwork = rng.next() < masterworkChance(opts.smithyLevel);
  const base = TIER_RARITY[node.tier] ?? 'common';
  const rarity = masterwork ? step(base, 1) : base;
  const legendaryMaster = masterwork && base === 'legendary';
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.max(opts.heroLevel + 1, TIER_LEVEL[node.tier] ?? 1, (opts.from?.level ?? 0) + 1)));
  const budget = FORGED_BONUS * (legendaryMaster ? MASTERWORK_BONUS : 1);
  const item = makeWeapon(rng, node, { level, rarity, budget });
  const effects: ItemEffect[] = nodeEffects(node).map((id) => ({ id, rank: Math.max(1, node.tier - 2) + (masterwork ? 1 : 0) }));
  const tags = [...(item.tags ?? []), 'forged', ...(masterwork ? ['masterwork'] : [])];
  return {
    item: { ...item, name: masterwork ? `${item.name} (mesterverk)` : item.name, tags, ...(effects.length > 0 ? { effects } : {}) },
    masterwork,
  };
}

/** How much a weapon's stats may add up to (for the plausibility check). */
export function weaponBudgetFactor(item: Item): number {
  const tags = item.tags ?? [];
  return (tags.includes('forged') ? FORGED_BONUS : 1) * (tags.includes('masterwork') && item.rarity === 'legendary' ? MASTERWORK_BONUS : 1);
}

/** The procs an equipped weapon brings into a raid. */
export function itemProcs(items: readonly Item[]): Proc[] {
  const out: Proc[] = [];
  for (const it of items) for (const e of it.effects ?? []) {
    const p = effectProc(e);
    if (p) out.push(p);
  }
  return out;
}

/** A rough "power" number to compare two weapons in the forge ceremony. */
export function weaponPower(item: Item | null | undefined): number {
  if (!item) return 0;
  const r = RARITIES.indexOf(item.rarity);
  return Math.round(item.level * 10 * (1 + r * 0.35) * weaponBudgetFactor(item) + (item.effects ?? []).reduce((a, e) => a + 25 * e.rank, 0));
}
