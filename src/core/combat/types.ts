// The WoW-style combat model: spells with costs, cast times, cooldowns and a
// global cooldown; per-class resources; a list of small effects per spell.
// Everything here is plain data so the simulation, the server replay, the UI
// and the talent trees all read the same thing.

import type { StatMods } from '../hero/stats';
import type { ClassId } from '../types';

export type Resource = 'rage' | 'energy' | 'mana' | 'focus' | 'runic';
export type School = 'physical' | 'fire' | 'frost' | 'arcane' | 'nature' | 'shadow' | 'holy';
export type Form = 'caster' | 'bear' | 'cat';

export const RESOURCE_NAMES: Record<Resource, string> = { rage: 'Raseri', energy: 'Energi', mana: 'Mana', focus: 'Fokus', runic: 'Runekraft' };
export const RESOURCE_COLORS: Record<Resource, string> = { rage: '#d8402f', energy: '#f2d14e', mana: '#3b6fd8', focus: '#d98a3a', runic: '#38c6e0' };
export const SCHOOL_COLORS: Record<School, number> = {
  physical: 0xd8d0c0,
  fire: 0xff7a1a,
  frost: 0x9fe0ff,
  arcane: 0xd38aff,
  nature: 0x7dff6a,
  shadow: 0x9a4fd8,
  holy: 0xfff0a0,
};

/** What a spell costs. Mana is a fraction of the maximum (so it scales with level). */
export interface Cost {
  rage?: number;
  energy?: number;
  mana?: number;
  focus?: number;
  runic?: number;
  runes?: number;
  shards?: number;
}

/** What a spell gives back. */
export interface Gain {
  rage?: number;
  energy?: number;
  focus?: number;
  runic?: number;
  combo?: number;
  shards?: number;
  /** Mana as a fraction of the maximum. */
  mana?: number;
}

/** A pet, totem or other helper. Untargetable; fights the hero's target. */
export interface AllyDef {
  id: string;
  name: string;
  kind: 'pet' | 'totem' | 'guardian';
  /** Hit per attack, at level 1 (scales with the hero's level and power). */
  damage: number;
  attackEvery: number;
  range: number;
  school: School;
  speed: number;
  /** Totems: pulses around themselves. */
  pulse?: { radius: number; damage?: number; healFraction?: number; slowSeconds?: number; every: number };
  /** Model hint for the renderer. */
  look: 'wolf' | 'imp' | 'ghoul' | 'totem' | 'elemental' | 'treant' | 'spirit';
}

export type Fx =
  /** Weapon strike on the target: weapon × auto-attack damage + flat. */
  | { k: 'strike'; weapon: number; flat?: number; school?: School; cleave?: number; crit?: number; leech?: number }
  /** Direct damage on the target (spells). */
  | { k: 'damage'; amount: number; school: School; crit?: number; leech?: number }
  /** Something that flies to the target and then applies its effects there. */
  | { k: 'missile'; speed: number; look: 'arrow' | 'bolt'; school: School; then: Fx[] }
  /** Area around the hero or the target. */
  | { k: 'aoe'; at: 'self' | 'target'; radius: number; amount?: number; weapon?: number; school: School; slow?: number; root?: number; stun?: number; knock?: number; crit?: number; leech?: number }
  /** Damage over time on the target. */
  | { k: 'dot'; id: string; amount: number; seconds: number; every: number; school: School }
  | { k: 'heal'; fraction: number }
  | { k: 'hot'; id: string; fraction: number; seconds: number; every: number }
  /** Shield that soaks damage, as a fraction of max health. */
  | { k: 'absorb'; fraction: number; seconds: number }
  | { k: 'buff'; id: string; mods: StatMods; seconds: number }
  /** Crowd control and weakening on the target. */
  | { k: 'debuff'; slow?: number; root?: number; stun?: number }
  /** Rush to the target and hit. */
  | { k: 'charge'; stun?: number }
  | { k: 'blink'; distance: number }
  /** Something lands at the target's spot after a delay. */
  | { k: 'meteor'; radius: number; amount: number; delay: number; school: School }
  | { k: 'summon'; ally: AllyDef; seconds: number; count?: number }
  | { k: 'form'; form: Form }
  | { k: 'gain'; gain: Gain }
  /** Only if the target is below this health fraction: extra multiplier on damage. */
  | { k: 'execute'; below: number; mult: number }
  /** Instantly finishes one of your cooldowns. */
  | { k: 'reset'; spell: string }
  /** Pay health (fraction of max, never below 1). */
  | { k: 'selfDamage'; fraction: number };

export interface SpellDef {
  id: string;
  name: string;
  classId: ClassId;
  /** Learned at this level (0 = only from a talent). */
  level: number;
  /** Which spec it belongs to (for the spellbook), if any. */
  tree?: string;
  icon: string;
  cost: Cost;
  gain?: Gain;
  /** Cast time in seconds (0 = instant). */
  cast: number;
  /** Channel: effects repeat this many times over the cast. */
  channel?: number;
  cooldown: number;
  /** Off the global cooldown. */
  offGcd?: boolean;
  /** 'melee', a range in tiles, or 'self'. */
  range: 'self' | 'melee' | number;
  /** Damage multiplied by combo points (rogues, cat druids); uses them all. */
  finisher?: boolean;
  /** Druid forms it works in (default: any). */
  forms?: Form[];
  /** Can move while casting/channeling (e.g. Bladestorm). */
  mobile?: boolean;
  effects: Fx[];
  description: string;
}

/** Talent effects, per rank. */
export interface TalentEffect {
  mods?: StatMods;
  /** By spell id: more damage, shorter cooldown, cheaper, faster cast. */
  spellMods?: Record<string, { damage?: number; cooldown?: number; cost?: number; cast?: number }>;
  /** Teaches this spell (at rank 1). */
  grants?: string;
  /** Engine hooks with a chance (0–1) per rank. */
  proc?: Proc;
}

export interface Proc {
  on: 'crit' | 'auto' | 'cast' | 'kill' | 'hurt';
  chance: number;
  effect: Fx;
}

export interface TalentDef {
  id: string;
  name: string;
  icon: string;
  row: number;
  col: number;
  ranks: number;
  /** Needs this talent maxed first (arrow in the tree). */
  requires?: string;
  effect: TalentEffect;
  description: string;
}

export interface TalentTreeDef {
  id: string;
  name: string;
  icon: string;
  /** One line on how it plays. */
  role: string;
  talents: TalentDef[];
}

export interface AutoAttack {
  damage: number;
  speed: number;
  range: number;
  ranged: boolean;
  look?: 'arrow' | 'bolt';
  school: School;
  /** Two weapons: an off-hand swing on its own timer, at half damage. */
  dual?: boolean;
}

export interface ClassKit {
  id: ClassId;
  name: string;
  /** The weapon type that makes you this class. */
  weapon: string;
  resource: Resource;
  /** Druids: resource per form. */
  formResources?: Partial<Record<Form, Resource>>;
  /** Global cooldown in seconds. */
  gcd: number;
  maxHp: number;
  speed: number;
  /** Auto-attack at level 1. */
  auto: AutoAttack;
  /** Druids: auto-attack and stat bonus per form. */
  formAuto?: Partial<Record<Form, AutoAttack>>;
  formMods?: Partial<Record<Form, StatMods>>;
  /** Built-in procs (e.g. warlocks get a soul shard per kill). */
  procs?: Proc[];
  /** Spell and auto-attack damage multiplier (evens out classes). */
  power?: number;
  /** Can carry a shield in the off hand. */
  shield: boolean;
  description: string;
  spells: SpellDef[];
  trees: TalentTreeDef[];
}
