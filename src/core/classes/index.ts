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
import { DEATHKNIGHT_TREES } from './talents/deathknight';
import { DRUID_TREES } from './talents/druid';
import { HUNTER_TREES } from './talents/hunter';
import { MAGE_TREES } from './talents/mage';
import { PALADIN_TREES } from './talents/paladin';
import { PRIEST_TREES } from './talents/priest';
import { ROGUE_TREES } from './talents/rogue';
import { SHAMAN_TREES } from './talents/shaman';
import { WARLOCK_TREES } from './talents/warlock';
import { WARRIOR_TREES } from './talents/warrior';

export const CLASS_KITS: Record<ClassId, ClassKit> = {
  warrior: { ...WARRIOR, trees: WARRIOR_TREES },
  paladin: { ...PALADIN, trees: PALADIN_TREES },
  deathknight: { ...DEATHKNIGHT, trees: DEATHKNIGHT_TREES },
  shaman: { ...SHAMAN, trees: SHAMAN_TREES },
  hunter: { ...HUNTER, trees: HUNTER_TREES },
  rogue: { ...ROGUE, trees: ROGUE_TREES },
  druid: { ...DRUID, trees: DRUID_TREES },
  priest: { ...PRIEST, trees: PRIEST_TREES },
  mage: { ...MAGE, trees: MAGE_TREES },
  warlock: { ...WARLOCK, trees: WARLOCK_TREES },
};

export const SPELLS: Record<string, SpellDef> = Object.fromEntries(Object.values(CLASS_KITS).flatMap((k) => k.spells.map((s) => [s.id, s])));

/** Spells a class knows at a level without talents, in the order they're learned. */
export function spellsAtLevel(classId: ClassId, level: number): SpellDef[] {
  return CLASS_KITS[classId].spells.filter((s) => s.level > 0 && s.level <= level);
}
