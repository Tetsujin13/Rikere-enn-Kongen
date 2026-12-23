// Passive abilities: what heroes learn from their equipment (AP) and slot in
// the ability menu. Two kinds, three slots each:
//   Ferdigheter (skill)      – combat bonuses
//   Evner (trait)            – utility
// Active spells come from the class and level (see classes/), not from gear.

import type { StatMods } from './stats';

export type AbilityKind = 'skill' | 'trait';

export const ABILITY_SLOTS: Record<AbilityKind, number> = { skill: 3, trait: 3 };

export const ABILITY_KIND_NAMES: Record<AbilityKind, string> = {
  skill: 'Ferdigheter',
  trait: 'Evner',
};

export interface PassiveAbility {
  id: string;
  name: string;
  kind: AbilityKind;
  mods: StatMods;
  ap: number;
  description: string;
}

export type Ability = PassiveAbility;

const list: Ability[] = [
  // ------------------------------------------------------------ Ferdigheter
  { id: 'thick_skin', name: 'Tykk hud', kind: 'skill', mods: { armor: 0.08 }, ap: 50, description: '8 % mindre skade.' },
  { id: 'lifesteal', name: 'Livstyv', kind: 'skill', mods: { lifesteal: 0.05 }, ap: 70, description: '5 % av skaden du gjør blir til liv.' },
  { id: 'sharp_edges', name: 'Skarpe kanter', kind: 'skill', mods: { crit: 0.08 }, ap: 60, description: '8 % sjanse for kritisk treff.' },
  { id: 'quick_hands', name: 'Raske hender', kind: 'skill', mods: { attackSpeed: 0.12 }, ap: 60, description: '12 % raskere angrep.' },
  { id: 'kraft_well', name: 'Kraftkilde', kind: 'skill', mods: { kraftRegen: 3, kraftMax: 20 }, ap: 60, description: 'Mer mana, og den kommer fortere tilbake.' },
  { id: 'brute', name: 'Rå styrke', kind: 'skill', mods: { damage: 0.1 }, ap: 80, description: '10 % mer skade.' },
  // ------------------------------------------------------------ Evner
  { id: 'gold_nose', name: 'Gullnese', kind: 'trait', mods: { goldFind: 0.15 }, ap: 60, description: 'Finner 15 % mer gull i rommene.' },
  { id: 'extra_potion', name: 'Ekstra flaske', kind: 'trait', mods: { potions: 1 }, ap: 70, description: 'En drikk til i sekken.' },
  { id: 'light_feet', name: 'Lett på foten', kind: 'trait', mods: { dashCooldown: -1, speed: 0.05 }, ap: 50, description: 'Rulling koster mindre Stamina, og du går litt raskere.' },
  { id: 'fast_learner', name: 'Lærenem', kind: 'trait', mods: { xpBonus: 0.15 }, ap: 50, description: '15 % mer erfaring.' },
  { id: 'eager_student', name: 'Skoleflink', kind: 'trait', mods: { apBonus: 0.25 }, ap: 50, description: 'Lærer evner 25 % fortere.' },
  { id: 'potion_master', name: 'Bryggemester', kind: 'trait', mods: { potionHeal: 0.15 }, ap: 60, description: 'Drikkene gir 15 % mer liv.' },
];

export const ABILITIES: Record<string, Ability> = Object.fromEntries(list.map((a) => [a.id, a]));
export const ABILITY_LIST: readonly Ability[] = list;

export function ability(id: string): Ability | undefined {
  return ABILITIES[id];
}
