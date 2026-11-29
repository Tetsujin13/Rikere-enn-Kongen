// Abilities: what heroes learn from their equipment (AP) and slot in the
// ability menu. Four kinds, each with its own slots:
//   Angrep (attack)          – active, weapon moves, 2 slots
//   Trylleformler (spell)    – active, magic any class can learn, 3 slots
//   Ferdigheter (skill)      – passive combat bonuses, 3 slots
//   Evner (trait)            – passive utility, 3 slots
// Actives cost Kraft, the one shared resource.

import type { ClassId } from '../types';
import type { StatMods } from './stats';

export type AbilityKind = 'attack' | 'spell' | 'skill' | 'trait';

export const ABILITY_SLOTS: Record<AbilityKind, number> = { attack: 2, spell: 3, skill: 3, trait: 3 };

export const ABILITY_KIND_NAMES: Record<AbilityKind, string> = {
  attack: 'Angrep',
  spell: 'Trylleformler',
  skill: 'Ferdigheter',
  trait: 'Evner',
};

export type Effect =
  | { kind: 'whirl'; hits: number; damage: number; radius: number; duration: number; moveFactor: number }
  | { kind: 'fan'; fan: 3 | 5; damage: number; speed: number; range: number; projectile: 'arrow' | 'bolt' }
  | { kind: 'pierce'; damage: number; speed: number; range: number }
  | { kind: 'rootShot'; damage: number; speed: number; range: number; rootSeconds: number }
  | { kind: 'bolt'; damage: number; speed: number; range: number; blast: number }
  | { kind: 'nova'; radius: number; damage: number; knockback: number; slowSeconds: number; rootSeconds: number }
  | { kind: 'charge'; distance: number; seconds: number; damage: number; radius: number }
  | { kind: 'blink'; distance: number }
  | { kind: 'meteor'; range: number; radius: number; damage: number; delay: number }
  | { kind: 'heal'; fraction: number }
  | { kind: 'buff'; seconds: number; mods: StatMods };

export interface ActiveAbility {
  id: string;
  name: string;
  kind: 'attack' | 'spell';
  /** Attacks only work with their weapon; spells work for everyone. */
  classes?: readonly ClassId[];
  cost: number;
  cooldown: number;
  effect: Effect;
  /** AP needed to learn it for good. */
  ap: number;
  description: string;
}

export interface PassiveAbility {
  id: string;
  name: string;
  kind: 'skill' | 'trait';
  mods: StatMods;
  ap: number;
  description: string;
}

export type Ability = ActiveAbility | PassiveAbility;

export const isActive = (a: Ability): a is ActiveAbility => a.kind === 'attack' || a.kind === 'spell';

const list: Ability[] = [
  // ------------------------------------------------------------ Ridder
  {
    id: 'whirl',
    name: 'Virvel',
    kind: 'attack',
    classes: ['knight'],
    cost: 0,
    cooldown: 8,
    effect: { kind: 'whirl', hits: 3, damage: 8, radius: 1.8, duration: 0.6, moveFactor: 0.6 },
    ap: 0,
    description: 'Snurr rundt med sverdet og treff alle rundt deg tre ganger.',
  },
  {
    id: 'shield_bash',
    name: 'Skjoldsmell',
    kind: 'attack',
    classes: ['knight'],
    cost: 20,
    cooldown: 7,
    effect: { kind: 'nova', radius: 1.6, damage: 10, knockback: 1.2, slowSeconds: 0, rootSeconds: 1 },
    ap: 60,
    description: 'Dunk skjoldet i bakken. Fiender rundt deg blir stående og lure på hva som skjedde.',
  },
  {
    id: 'lunge',
    name: 'Utfall',
    kind: 'attack',
    classes: ['knight'],
    cost: 15,
    cooldown: 6,
    effect: { kind: 'charge', distance: 4, seconds: 0.25, damage: 16, radius: 1.3 },
    ap: 80,
    description: 'Et langt steg fram og et stikk som merkes.',
  },
  // ------------------------------------------------------------ Jeger
  {
    id: 'multishot',
    name: 'Flerskudd',
    kind: 'attack',
    classes: ['hunter'],
    cost: 0,
    cooldown: 6,
    effect: { kind: 'fan', fan: 5, damage: 8, speed: 14, range: 8, projectile: 'arrow' },
    ap: 0,
    description: 'Fem piler i vifte. Noen av dem treffer nok noe.',
  },
  {
    id: 'piercing_shot',
    name: 'Gjennomboring',
    kind: 'attack',
    classes: ['hunter'],
    cost: 15,
    cooldown: 5,
    effect: { kind: 'pierce', damage: 22, speed: 18, range: 11 },
    ap: 60,
    description: 'En pil som ikke stopper for noen. Perfekt for køer.',
  },
  {
    id: 'snare_shot',
    name: 'Snarepil',
    kind: 'attack',
    classes: ['hunter'],
    cost: 15,
    cooldown: 8,
    effect: { kind: 'rootShot', damage: 8, speed: 14, range: 9, rootSeconds: 2.5 },
    ap: 70,
    description: 'Lim på pilspissen. Fienden står fast og tenker over livet sitt.',
  },
  // ------------------------------------------------------------ Barbar
  {
    id: 'quake',
    name: 'Jordskjelv',
    kind: 'attack',
    classes: ['barbarian'],
    cost: 0,
    cooldown: 8,
    effect: { kind: 'nova', radius: 2.2, damage: 18, knockback: 0.8, slowSeconds: 1.5, rootSeconds: 0 },
    ap: 0,
    description: 'Hopp opp og land tungt. Gulvet og fiendene rister.',
  },
  {
    id: 'charge',
    name: 'Stormløp',
    kind: 'attack',
    classes: ['barbarian'],
    cost: 15,
    cooldown: 7,
    effect: { kind: 'charge', distance: 6, seconds: 0.4, damage: 20, radius: 1.6 },
    ap: 60,
    description: 'Løp rett fram og ikke stopp før noe gir etter.',
  },
  {
    id: 'blood_rage',
    name: 'Blodrus',
    kind: 'attack',
    classes: ['barbarian'],
    cost: 25,
    cooldown: 16,
    effect: { kind: 'buff', seconds: 6, mods: { damage: 0.35, attackSpeed: 0.25, speed: 0.1 } },
    ap: 80,
    description: 'Seks sekunder der alt er en god idé.',
  },
  // ------------------------------------------------------------ Magiker
  {
    id: 'fireball',
    name: 'Ildkule',
    kind: 'attack',
    classes: ['mage'],
    cost: 0,
    cooldown: 5,
    effect: { kind: 'bolt', damage: 22, speed: 10, range: 9, blast: 1.8 },
    ap: 0,
    description: 'En kule av ild som sprekker der den treffer.',
  },
  {
    id: 'frost_ring',
    name: 'Frostring',
    kind: 'attack',
    classes: ['mage'],
    cost: 20,
    cooldown: 9,
    effect: { kind: 'nova', radius: 2.4, damage: 8, knockback: 0, slowSeconds: 3, rootSeconds: 1 },
    ap: 60,
    description: 'Is rundt føttene. Fiendene fryser fast, og det er ikke deg sin feil.',
  },
  {
    id: 'arcane_fan',
    name: 'Stjerneskudd',
    kind: 'attack',
    classes: ['mage'],
    cost: 15,
    cooldown: 6,
    effect: { kind: 'fan', fan: 3, damage: 11, speed: 11, range: 8, projectile: 'bolt' },
    ap: 70,
    description: 'Tre glitrende prosjektiler. Glitteret er gratis.',
  },
  // ------------------------------------------------------------ Trylleformler (alle)
  {
    id: 'heal',
    name: 'Helbred',
    kind: 'spell',
    cost: 35,
    cooldown: 14,
    effect: { kind: 'heal', fraction: 0.3 },
    ap: 80,
    description: 'Gir tilbake en tredjedel av livet. Smaker vagt av mynte.',
  },
  {
    id: 'stoneskin',
    name: 'Steinhud',
    kind: 'spell',
    cost: 25,
    cooldown: 18,
    effect: { kind: 'buff', seconds: 6, mods: { armor: 0.35 } },
    ap: 70,
    description: 'Huden blir hard som stein i seks sekunder. Ikke klø deg.',
  },
  {
    id: 'haste',
    name: 'Hastverk',
    kind: 'spell',
    cost: 20,
    cooldown: 15,
    effect: { kind: 'buff', seconds: 5, mods: { speed: 0.35, attackSpeed: 0.2 } },
    ap: 60,
    description: 'Alt går fortere. Til og med pratingen.',
  },
  {
    id: 'blink',
    name: 'Blink',
    kind: 'spell',
    cost: 20,
    cooldown: 9,
    effect: { kind: 'blink', distance: 5 },
    ap: 90,
    description: 'Forsvinn og dukk opp litt lenger fram. Ingen vet hvordan.',
  },
  {
    id: 'meteor',
    name: 'Meteor',
    kind: 'spell',
    cost: 45,
    cooldown: 16,
    effect: { kind: 'meteor', range: 6, radius: 2.2, damage: 45, delay: 1 },
    ap: 140,
    description: 'Bestill en stein fra himmelen. Leveres om ett sekund.',
  },
  // ------------------------------------------------------------ Ferdigheter
  { id: 'thick_skin', name: 'Tykk hud', kind: 'skill', mods: { armor: 0.08 }, ap: 50, description: '8 % mindre skade.' },
  { id: 'lifesteal', name: 'Livstyv', kind: 'skill', mods: { lifesteal: 0.05 }, ap: 70, description: '5 % av skaden du gjør blir til liv.' },
  { id: 'sharp_edges', name: 'Skarpe kanter', kind: 'skill', mods: { crit: 0.08 }, ap: 60, description: '8 % sjanse for kritisk treff.' },
  { id: 'quick_hands', name: 'Raske hender', kind: 'skill', mods: { attackSpeed: 0.12 }, ap: 60, description: '12 % raskere angrep.' },
  { id: 'kraft_well', name: 'Kraftkilde', kind: 'skill', mods: { kraftRegen: 3, kraftMax: 20 }, ap: 60, description: 'Mer Kraft, og den kommer fortere tilbake.' },
  { id: 'brute', name: 'Rå styrke', kind: 'skill', mods: { damage: 0.1 }, ap: 80, description: '10 % mer skade.' },
  // ------------------------------------------------------------ Evner
  { id: 'gold_nose', name: 'Gullnese', kind: 'trait', mods: { goldFind: 0.15 }, ap: 60, description: 'Finner 15 % mer gull i rommene.' },
  { id: 'extra_potion', name: 'Ekstra flaske', kind: 'trait', mods: { potions: 1 }, ap: 70, description: 'En drikk til i sekken.' },
  { id: 'light_feet', name: 'Lett på foten', kind: 'trait', mods: { dashCooldown: -1, speed: 0.05 }, ap: 50, description: 'Kortere ventetid på dash og litt raskere gange.' },
  { id: 'fast_learner', name: 'Lærenem', kind: 'trait', mods: { xpBonus: 0.15 }, ap: 50, description: '15 % mer erfaring.' },
  { id: 'eager_student', name: 'Skoleflink', kind: 'trait', mods: { apBonus: 0.25 }, ap: 50, description: 'Lærer evner 25 % fortere.' },
  { id: 'potion_master', name: 'Bryggemester', kind: 'trait', mods: { potionHeal: 0.15 }, ap: 60, description: 'Drikkene gir 15 % mer liv.' },
];

export const ABILITIES: Record<string, Ability> = Object.fromEntries(list.map((a) => [a.id, a]));
export const ABILITY_LIST: readonly Ability[] = list;

export function ability(id: string): Ability | undefined {
  return ABILITIES[id];
}

/** Can this class use the ability (attacks are weapon moves)? */
export function usableBy(a: Ability, classId: ClassId): boolean {
  return a.kind !== 'attack' || !(a as ActiveAbility).classes || (a as ActiveAbility).classes!.includes(classId);
}
