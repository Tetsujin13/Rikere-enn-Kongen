import { describe, expect, it } from 'vitest';
import { craftArmour, craftCost, CRAFT_GRADES, craftProblem, GRADES, meltYield } from '../src/core/hero/armoury';
import { ARMOUR_BASES, itemProblem, rollItem } from '../src/core/hero/items';
import { forgeRng, MATERIALS } from '../src/core/hero/weapons';
import { createRng } from '../src/core/rng';
import type { StatKey } from '../src/core/hero/stats';

describe('armour from the smithy', () => {
  it('every piece can be made in every grade, from things that exist, within the rules', () => {
    for (const b of ARMOUR_BASES) for (const g of CRAFT_GRADES) {
      const cost = craftCost(b.id, g, 60);
      for (const m of Object.keys(cost.materials)) expect(MATERIALS[m], m).toBeDefined();
      const rich = { gold: 1e6, smithyLevel: 5, level: 60, materials: Object.fromEntries(Object.keys(MATERIALS).map((m) => [m, 99])) };
      expect(craftProblem(b.id, g, rich)).toBeNull();
      expect(craftProblem(b.id, g, { ...rich, gold: 0 })).toContain('gull');
      if (GRADES[g].smithy > 1) expect(craftProblem(b.id, g, { ...rich, smithyLevel: 1 })).toContain('Smia');
      for (let n = 0; n < 12; n++) {
        const { item } = craftArmour(forgeRng('x', n), b.id, g, { heroLevel: 60, smithyLevel: 5 });
        expect(itemProblem(item, 60), item.name).toBeNull();
        expect(Object.keys(item.mods).length).toBeGreaterThan(0);
      }
    }
  });
  it('the smith listens: the stat you ask for grows', () => {
    const sum = (focus: StatKey | null) => Array.from({ length: 40 }, (_, n) => craftArmour(forgeRng('y', n), 'helm', 'rare', { heroLevel: 30, smithyLevel: 2, focus }).item.mods.str ?? 0).reduce((a, b) => a + b, 0);
    expect(sum('str')).toBeGreaterThan(sum(null) * 1.4);
  });
  it('is the same for the same order, so the server can make it too', () => {
    const make = () => craftArmour(forgeRng('z', 4), 'ring', 'epic', { heroLevel: 40, smithyLevel: 3, focus: 'crit' });
    expect(make()).toEqual(make());
  });
  it('melting gives something back, more for rarer things, never more than making it cost', () => {
    const total = (r: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary') => {
      let n = 0;
      for (let i = 0; i < 60; i++) for (const k of Object.values(meltYield({ ...rollItem(createRng(i), 20, r), uid: `u${i}` }))) n += k;
      return n;
    };
    expect(total('common')).toBeGreaterThan(50);
    expect(total('epic')).toBeGreaterThan(total('uncommon') * 1.5);
    for (const g of CRAFT_GRADES) for (const b of ARMOUR_BASES) {
      const cost = craftCost(b.id, g, 60).materials;
      const got = meltYield({ uid: `${b.id}${g}`, base: b.id, rarity: g, slot: b.slot });
      for (const [k, n] of Object.entries(got)) if (k !== 'crystal') expect(n, `${b.id} ${g} ${k}`).toBeLessThanOrEqual((cost[k] ?? 0) + 1);
    }
  });
});
