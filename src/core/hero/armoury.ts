// Armour and jewellery from your own smithy, and melting down what you don't
// need. Finding gear feeds making gear: everything you melt becomes materials.
// Plain rules: the save and the server use the same ones.

import { createRng, hashString, type Rng } from '../rng';
import { MAX_LEVEL } from '../rules';
import { masterworkChance } from './forgeQuality';
import { ARMOUR_BASES, RARITIES, rollItem, type Item, type Rarity } from './items';
import { MATERIALS } from './weapons';
import type { StatKey } from './stats';

export type CraftGrade = Exclude<Rarity, 'common'>;
export const CRAFT_GRADES: readonly CraftGrade[] = ['uncommon', 'rare', 'epic', 'legendary'];
interface Grade {
  smithy: number;
  hero: number;
  gold: (level: number) => number;
  /** Plain stuff, better stuff, crystals, a boss's keepsake, the King's gold. */
  plain: number;
  fine: number;
  crystal: number;
  keepsake: number;
  king: number;
}
export const GRADES: Record<CraftGrade, Grade> = {
  uncommon: { smithy: 1, hero: 1, gold: (l) => 60 + l * 8, plain: 4, fine: 1, crystal: 0, keepsake: 0, king: 0 },
  rare: { smithy: 2, hero: 10, gold: (l) => 250 + l * 20, plain: 6, fine: 4, crystal: 1, keepsake: 0, king: 0 },
  epic: { smithy: 3, hero: 25, gold: (l) => 1200 + l * 40, plain: 8, fine: 8, crystal: 3, keepsake: 1, king: 0 },
  legendary: { smithy: 5, hero: 50, gold: (l) => 6000 + l * 100, plain: 10, fine: 12, crystal: 6, keepsake: 2, king: 1 },
};

type Stuff = 'plate' | 'leather' | 'cloth' | 'jewel';
const STUFF: Record<string, Stuff> = {
  helm: 'plate', plate: 'plate', pauldrons: 'plate', bracers: 'plate', greaves: 'plate', belt: 'plate', chain: 'plate',
  hood: 'leather', jerkin: 'leather', sleeves: 'leather', sash: 'leather', trousers: 'leather', boots: 'leather',
  hat: 'cloth', robe: 'cloth', cuffs: 'cloth', slippers: 'cloth', amulet: 'jewel',
  ring: 'jewel', signet: 'jewel', charm: 'jewel', idol: 'jewel', whetstone: 'jewel',
};
/** What each kind of thing is made of. */
const MADE_OF: Record<Stuff, { plain: string; fine: string; keepsake: string }> = {
  plate: { plain: 'scrap', fine: 'ember', keepsake: 'crown_shard' },
  leather: { plain: 'bone', fine: 'hair', keepsake: 'crown_shard' },
  cloth: { plain: 'snot', fine: 'herb', keepsake: 'slime_core' },
  jewel: { plain: 'scrap', fine: 'powder', keepsake: 'ash_heart' },
};
const stuffOf = (base: string): Stuff => STUFF[base] ?? 'plate';

/** Pieces from the smithy are made for the one who ordered them. */
export const CRAFTED_BONUS = 1.15;

export interface CraftState {
  gold: number;
  smithyLevel: number;
  materials: Readonly<Record<string, number>>;
  level: number;
}
export function craftCost(base: string, grade: CraftGrade, level: number): { gold: number; materials: Record<string, number> } {
  const g = GRADES[grade], m = MADE_OF[stuffOf(base)], out: Record<string, number> = {};
  const add = (id: string, n: number) => {
    if (n > 0) out[id] = (out[id] ?? 0) + n;
  };
  add(m.plain, g.plain);
  add(m.fine, g.fine);
  add('crystal', g.crystal);
  add(m.keepsake, g.keepsake);
  add('kings_gold', g.king);
  return { gold: g.gold(level), materials: out };
}
export function craftProblem(base: string, grade: CraftGrade, st: CraftState): string | null {
  const g = GRADES[grade];
  if (!ARMOUR_BASES.some((b) => b.id === base) || !g) return 'Ukjent oppskrift.';
  if (st.smithyLevel < g.smithy) return `Smia må være nivå ${g.smithy}.`;
  if (st.level < g.hero) return `Helten må være nivå ${g.hero}.`;
  const c = craftCost(base, grade, st.level);
  if (st.gold < c.gold) return `Trenger ${c.gold} gull.`;
  for (const [m, k] of Object.entries(c.materials)) if ((st.materials[m] ?? 0) < k) return `Trenger ${k} × ${MATERIALS[m]?.name}.`;
  return null;
}

/** Makes the piece. `focus`: the stat you asked the smith to put his weight behind. */
export function craftArmour(rng: Rng, base: string, grade: CraftGrade, opts: { heroLevel: number; smithyLevel: number; focus?: StatKey | null }): { item: Item; masterwork: boolean } {
  const masterwork = rng.next() < masterworkChance(opts.smithyLevel);
  const rarity = masterwork ? RARITIES[Math.min(RARITIES.length - 1, RARITIES.indexOf(grade) + 1)]! : grade;
  const level = Math.max(1, Math.min(MAX_LEVEL, opts.heroLevel + 1));
  const it = rollItem(rng, level, rarity, base, { fill: CRAFTED_BONUS, focus: opts.focus ?? null });
  const name = ARMOUR_BASES.find((b) => b.id === base)!.name;
  const tail = masterwork ? ' (mesterverk)' : '';
  const uid = `c${Math.floor(rng.next() * 2 ** 31).toString(36)}${Math.floor(rng.next() * 2 ** 31).toString(36)}`;
  return { item: { ...it, uid, name: `${CRAFT_NAMES[grade]} ${name.toLowerCase()}${tail}`, tags: ['forged', ...(masterwork ? ['masterwork'] : [])] }, masterwork };
}
const CRAFT_NAMES: Record<CraftGrade, string> = { uncommon: 'Hjemmesmidd', rare: 'Finsmidd', epic: 'Mestersmedens', legendary: 'Kongelig' };

/** What comes out of the melting pot. Always the same for the same thing. */
export function meltYield(item: Pick<Item, 'uid' | 'base' | 'rarity' | 'slot'>): Record<string, number> {
  const rng = createRng(hashString(`smelt:${item.uid}`));
  const m = MADE_OF[item.slot === 'weapon' || item.slot === 'shield' ? 'plate' : stuffOf(item.base)], out: Record<string, number> = {};
  const add = (id: string, n: number) => {
    if (n > 0) out[id] = (out[id] ?? 0) + n;
  };
  const maybe = (p: number) => (rng.next() < p ? 1 : 0);
  const r = RARITIES.indexOf(item.rarity);
  add(m.plain, 1 + Math.min(3, r) + maybe(0.5));
  add(m.fine, r === 0 ? 0 : r + maybe(0.4));
  add('crystal', r >= 4 ? 4 : r === 3 ? 2 : r === 2 ? maybe(0.45) : 0);
  add(m.keepsake, r >= 4 ? 1 : r === 3 ? maybe(0.25) : 0);
  return out;
}
