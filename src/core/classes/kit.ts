// Small helpers for writing class kits: spells and talents in a compact form.

import type { AllyDef, Fx, Proc, SpellDef, TalentDef, TalentEffect, TalentTreeDef } from '../combat/types';
import type { StatMods } from '../hero/stats';
import type { ClassId } from '../types';

type SpellIn = Omit<SpellDef, 'classId' | 'cost' | 'cast' | 'cooldown' | 'range'> & {
  cost?: SpellDef['cost'];
  cast?: number;
  cooldown?: number;
  range?: SpellDef['range'];
};

export function spells(classId: ClassId, list: SpellIn[]): SpellDef[] {
  return list.map((s) => ({ cost: {}, cast: 0, cooldown: 0, range: 'melee', ...s, classId }));
}

/** A talent. `requires` draws an arrow from that talent. */
export function talent(
  id: string,
  name: string,
  icon: string,
  row: number,
  col: number,
  ranks: number,
  effect: TalentEffect,
  description: string,
  requires?: string,
): TalentDef {
  return { id, name, icon, row, col, ranks, effect, description, ...(requires ? { requires } : {}) };
}

// ------------------------------------------------------------ effect shorthands

export const strike = (weapon: number, extra: Partial<Extract<Fx, { k: 'strike' }>> = {}): Fx => ({ k: 'strike', weapon, ...extra });
export const dmg = (amount: number, school: Extract<Fx, { k: 'damage' }>['school']): Fx => ({ k: 'damage', amount, school });
export const bolt = (school: Extract<Fx, { k: 'missile' }>['school'], then: Fx[], speed = 12): Fx => ({ k: 'missile', speed, look: 'bolt', school, then });
export const arrow = (then: Fx[], school: Extract<Fx, { k: 'missile' }>['school'] = 'physical', speed = 18): Fx => ({ k: 'missile', speed, look: 'arrow', school, then });
export const dot = (id: string, amount: number, seconds: number, school: Extract<Fx, { k: 'dot' }>['school'], every = 3): Fx => ({ k: 'dot', id, amount, seconds, every, school });
export const heal = (fraction: number): Fx => ({ k: 'heal', fraction });
export const hot = (id: string, fraction: number, seconds: number, every = 3): Fx => ({ k: 'hot', id, fraction, seconds, every });
export const absorb = (fraction: number, seconds: number): Fx => ({ k: 'absorb', fraction, seconds });
export const buff = (id: string, mods: Extract<Fx, { k: 'buff' }>['mods'], seconds: number): Fx => ({ k: 'buff', id, mods, seconds });
export const aoe = (o: Omit<Extract<Fx, { k: 'aoe' }>, 'k'>): Fx => ({ k: 'aoe', ...o });
export const control = (o: Omit<Extract<Fx, { k: 'debuff' }>, 'k'>): Fx => ({ k: 'debuff', ...o });
export const summon = (ally: AllyDef, seconds: number, count = 1): Fx => ({ k: 'summon', ally, seconds, count });
export const gain = (g: Extract<Fx, { k: 'gain' }>['gain']): Fx => ({ k: 'gain', gain: g });

// ------------------------------------------------------------ helpers (pets, totems, summons)

export const ALLIES = {
  wolf: { id: 'wolf', name: 'Ulv', kind: 'pet', damage: 6, attackEvery: 1.5, range: 1.1, school: 'physical', speed: 5, look: 'wolf' },
  spiritBeast: { id: 'spirit_beast', name: 'Åndedyr', kind: 'guardian', damage: 12, attackEvery: 1.2, range: 1.1, school: 'nature', speed: 6, look: 'spirit' },
  spiritWolf: { id: 'spirit_wolf', name: 'Åndeulv', kind: 'guardian', damage: 7, attackEvery: 1.2, range: 1.1, school: 'nature', speed: 6, look: 'wolf' },
  imp: { id: 'imp', name: 'Imp', kind: 'pet', damage: 5, attackEvery: 1.6, range: 6, school: 'fire', speed: 4, look: 'imp' },
  voidwalker: { id: 'voidwalker', name: 'Tomromsvandrer', kind: 'pet', damage: 7, attackEvery: 1.6, range: 1.2, school: 'shadow', speed: 4, look: 'elemental' },
  felguard: { id: 'felguard', name: 'Fryktvokter', kind: 'pet', damage: 12, attackEvery: 1.5, range: 1.2, school: 'physical', speed: 4.5, look: 'imp' },
  infernal: { id: 'infernal', name: 'Infernal', kind: 'guardian', damage: 20, attackEvery: 1.5, range: 1.3, school: 'fire', speed: 3.5, look: 'elemental' },
  ghoul: { id: 'ghoul', name: 'Ghoul', kind: 'pet', damage: 8, attackEvery: 1.4, range: 1.1, school: 'physical', speed: 4.5, look: 'ghoul' },
  armyGhoul: { id: 'army_ghoul', name: 'Hærghoul', kind: 'guardian', damage: 5, attackEvery: 1.4, range: 1.1, school: 'physical', speed: 4.5, look: 'ghoul' },
  gargoyle: { id: 'gargoyle', name: 'Gargoyl', kind: 'guardian', damage: 14, attackEvery: 1.2, range: 7, school: 'shadow', speed: 5, look: 'imp' },
  shadowfiend: { id: 'shadowfiend', name: 'Skyggeånd', kind: 'guardian', damage: 9, attackEvery: 1.2, range: 1.1, school: 'shadow', speed: 5, look: 'spirit' },
  mirror: { id: 'mirror', name: 'Speilbilde', kind: 'guardian', damage: 4, attackEvery: 1.2, range: 7, school: 'frost', speed: 4, look: 'spirit' },
  waterElemental: { id: 'water_elemental', name: 'Vannelementar', kind: 'guardian', damage: 11, attackEvery: 1.6, range: 7, school: 'frost', speed: 4, look: 'elemental' },
  fireElemental: { id: 'fire_elemental', name: 'Ildelementar', kind: 'guardian', damage: 16, attackEvery: 1.4, range: 1.3, school: 'fire', speed: 4.5, look: 'elemental' },
  treant: { id: 'treant', name: 'Trebukk', kind: 'guardian', damage: 6, attackEvery: 1.5, range: 1.1, school: 'nature', speed: 4, look: 'treant' },
  starfall: { id: 'starfall', name: 'Stjernefall', kind: 'guardian', damage: 9, attackEvery: 0.6, range: 6, school: 'arcane', speed: 0, look: 'spirit' },
  searingTotem: { id: 'searing_totem', name: 'Brennende totem', kind: 'guardian', damage: 5, attackEvery: 1.5, range: 7, school: 'fire', speed: 0, look: 'totem' },
  healingTotem: { id: 'healing_totem', name: 'Helbredende totem', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'nature', speed: 0, look: 'totem', pulse: { radius: 5, healFraction: 0.03, every: 2 } },
  healingRain: { id: 'healing_rain', name: 'Helbredende regn', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'nature', speed: 0, look: 'totem', pulse: { radius: 5, healFraction: 0.05, every: 1 } },
  earthbind: { id: 'earthbind', name: 'Jordbindingstotem', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'nature', speed: 0, look: 'totem', pulse: { radius: 4, slowSeconds: 2, every: 1 } },
  magma: { id: 'magma_totem', name: 'Magmatotem', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'fire', speed: 0, look: 'totem', pulse: { radius: 2.5, damage: 6, every: 2 } },
  consecration: { id: 'consecration', name: 'Innvielse', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'holy', speed: 0, look: 'spirit', pulse: { radius: 2.4, damage: 4, slowSeconds: 1.5, every: 1 } },
  deathAndDecay: { id: 'death_and_decay', name: 'Død og forråtnelse', kind: 'totem', damage: 0, attackEvery: 1, range: 0, school: 'shadow', speed: 0, look: 'spirit', pulse: { radius: 2.5, damage: 5, every: 1 } },
} satisfies Record<string, AllyDef>;

// ------------------------------------------------------------ talent trees

/** [row, col, ranks, id, name, icon, effect, description, requires?] */
export type TalentRow = [number, number, number, string, string, string, TalentEffect, string, string?];

export function tree(id: string, name: string, icon: string, role: string, rows: TalentRow[]): TalentTreeDef {
  return {
    id,
    name,
    icon,
    role,
    talents: rows.map(([row, col, ranks, tid, tname, ticon, effect, description, requires]) => talent(tid, tname, ticon, row, col, ranks, effect, description, requires)),
  };
}

/** Stats per rank. */
export const stat = (mods: StatMods): TalentEffect => ({ mods });
/** A spell (or several) gets better per rank: damage/cooldown/cost/cast as fractions. */
export const boost = (ids: string | string[], m: { damage?: number; cooldown?: number; cost?: number; cast?: number }): TalentEffect => ({
  spellMods: Object.fromEntries((Array.isArray(ids) ? ids : [ids]).map((id) => [id, m])),
});
export const grant = (spell: string): TalentEffect => ({ grants: spell });
export const proc = (on: Proc['on'], chance: number, effect: Fx): TalentEffect => ({ proc: { on, chance, effect } });
/** Several effects in one talent. */
export const all = (...parts: TalentEffect[]): TalentEffect => {
  const out: TalentEffect = {};
  for (const p of parts) {
    if (p.mods) out.mods = { ...(out.mods ?? {}), ...p.mods };
    if (p.spellMods) out.spellMods = { ...(out.spellMods ?? {}), ...p.spellMods };
    if (p.grants) out.grants = p.grants;
    if (p.proc) out.proc = p.proc;
  }
  return out;
};
