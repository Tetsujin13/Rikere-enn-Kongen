// What a raid needs to know about the hero, resolved from class, level,
// talents and gear: final numbers only. JSON-safe (the server stores it and
// replays with it).

import type { Look } from '../hero/look';
import type { HeroStats, StatMods } from '../hero/stats';
import type { ClassId } from '../types';
import type { AutoAttack, Cost, Form, Fx, Gain, Proc, Resource } from './types';

export interface BarSpell {
  id: string;
  name: string;
  icon: string;
  cost: Cost;
  gain?: Gain;
  cast: number;
  channel?: number;
  cooldown: number;
  offGcd?: boolean;
  range: 'self' | 'melee' | number;
  finisher?: boolean;
  forms?: Form[];
  mobile?: boolean;
  /** Amounts already scaled for level and talents. */
  effects: Fx[];
}

export interface CombatLoadout {
  /** Only for the eye. */
  look?: Look;
  classId: ClassId;
  level: number;
  stats: HeroStats;
  resource: Resource;
  formResources?: Partial<Record<Form, Resource>>;
  gcd: number;
  auto: AutoAttack;
  formAuto?: Partial<Record<Form, AutoAttack>>;
  formMods?: Partial<Record<Form, StatMods>>;
  /** The action bar, up to ten. */
  bar: BarSpell[];
  /** Talent procs (amounts scaled). */
  procs: Proc[];
  /** The weapon's glow in the raid (uncommon and up). */
  weaponGlow?: { rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'; masterwork: boolean };
  /** The talent tree with the most points (for the bot and the UI). */
  specTree?: string;
  passives: string[];
  /** A shield in the off hand: the hero can block. */
  shield?: boolean;
}

/** The action bar: 1–4 and Shift+1–4. */
export const BAR_SIZE = 8;

/** Multiplies every amount in a list of effects. */
/**
 * Multiplies the damage numbers in a list of effects. `weapon` also scales
 * weapon strikes (talents do; levels don't, since the weapon itself grows).
 */
export function scaleFx(list: Fx[], mult: number, weapon = false): Fx[] {
  return list.map((fx) => {
    switch (fx.k) {
      case 'strike':
        return { ...fx, ...(weapon ? { weapon: fx.weapon * mult } : {}), ...(fx.flat ? { flat: fx.flat * mult } : {}) };
      case 'damage':
      case 'dot':
      case 'meteor':
        return { ...fx, amount: fx.amount * mult };
      case 'aoe':
        return { ...fx, ...(fx.amount ? { amount: fx.amount * mult } : {}), ...(weapon && fx.weapon ? { weapon: fx.weapon * mult } : {}) };
      case 'missile':
        return { ...fx, then: scaleFx(fx.then, mult, weapon) };
      case 'summon':
        return { ...fx, ally: { ...fx.ally, damage: fx.ally.damage * mult, ...(fx.ally.pulse?.damage ? { pulse: { ...fx.ally.pulse, damage: fx.ally.pulse.damage * mult } } : {}) } };
      default:
        return fx;
    }
  });
}
