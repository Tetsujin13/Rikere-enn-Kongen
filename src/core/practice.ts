// Practice heroes: every class at level 30 with a ready-made bar, so the new
// combat can be tried with any class without owning its weapon first.

import { defaultLoadout, newHero, buildLoadout, type Loadout } from './hero/hero';
import type { ClassId } from './types';

export const PRACTICE_LEVEL = 30;

/** 1–4 are for fighting, Shift+1–4 for staying alive. Every bar can slow, root or stun. */
export const PRACTICE_BARS: Record<ClassId, readonly string[]> = {
  warrior: ['w_heroic', 'w_thunder', 'w_whirlwind', 'w_hamstring', 'w_charge', 'w_victory', 'w_block', 'w_execute'],
  paladin: ['p_crusader', 'p_judgment', 'p_divine_storm', 'p_consecration', 'p_hammer', 'p_exorcism', 'p_flash', 'p_divine_shield'],
  deathknight: ['dk_icy_touch', 'dk_plague', 'dk_death_strike', 'dk_blood_boil', 'dk_chains', 'dk_decay', 'dk_coil', 'dk_ams'],
  shaman: ['s_lightning', 's_frost_shock', 's_chain', 's_flame_shock', 's_earthbind', 's_searing', 's_healing_wave', 's_lightning_shield'],
  hunter: ['h_steady', 'h_arcane', 'h_multi', 'h_concussive', 'h_disengage', 'h_trap', 'h_kill_command', 'h_rapid'],
  rogue: ['r_sinister', 'r_eviscerate', 'r_fan', 'r_kidney', 'r_shadowstep', 'r_sprint', 'r_evasion', 'r_gouge'],
  druid: ['d_wrath', 'd_moonfire', 'd_hurricane', 'd_roots', 'd_starfire', 'd_rejuv', 'd_healing_touch', 'd_bear'],
  priest: ['pr_smite', 'pr_swp', 'pr_mind_blast', 'pr_mind_flay', 'pr_scream', 'pr_shield', 'pr_renew', 'pr_holy_fire'],
  mage: ['m_frostbolt', 'm_fire_blast', 'm_blizzard', 'm_nova', 'm_blink', 'm_explosion', 'm_fireball', 'm_ice_barrier'],
  warlock: ['wl_shadow_bolt', 'wl_corruption', 'wl_rain', 'wl_fear', 'wl_drain_life', 'wl_immolate', 'wl_imp', 'wl_soul_fire'],
};

export function practiceLoadout(classId: ClassId): Loadout {
  const hero = newHero(classId);
  const spec = hero.specs[0];
  if (!spec) return defaultLoadout(classId, PRACTICE_LEVEL);
  spec.bars = { ...spec.bars, [classId]: [...PRACTICE_BARS[classId]] };
  return buildLoadout(hero, 0, PRACTICE_LEVEL);
}
