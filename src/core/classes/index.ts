// All ten class kits, and lookups by class and spell.

import type { ClassKit, SpellDef } from '../combat/types';
import type { ClassId } from '../types';
import { DEATHKNIGHT } from './deathknight';
import { DRUID } from './druid';
import { HUNTER } from './hunter';
import { MAGE } from './mage';
import { PALADIN } from './paladin';
import { PRIEST } from './priest';
import { ROGUE } from './rogue';
import { SHAMAN } from './shaman';
import { WARLOCK } from './warlock';
import { WARRIOR } from './warrior';

export const CLASS_KITS: Record<ClassId, ClassKit> = {
  warrior: WARRIOR,
  paladin: PALADIN,
  deathknight: DEATHKNIGHT,
  shaman: SHAMAN,
  hunter: HUNTER,
  rogue: ROGUE,
  druid: DRUID,
  priest: PRIEST,
  mage: MAGE,
  warlock: WARLOCK,
};

export const SPELLS: Record<string, SpellDef> = Object.fromEntries(Object.values(CLASS_KITS).flatMap((k) => k.spells.map((s) => [s.id, s])));

/** Spells a class knows at a level without talents, in the order they're learned. */
export function spellsAtLevel(classId: ClassId, level: number): SpellDef[] {
  return CLASS_KITS[classId].spells.filter((s) => s.level > 0 && s.level <= level);
}
