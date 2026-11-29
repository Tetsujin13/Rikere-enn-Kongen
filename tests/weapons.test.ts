import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { newHero, heroProblems } from '../src/core/hero/hero';
import {
  forgeProblem,
  makeWeapon,
  merchantStock,
  rollWeaponDrops,
  shopStock,
  WEAPON_NODE_LIST,
  WEAPON_NODES,
  weaponProblem,
} from '../src/core/hero/weapons';
import { ABILITIES, usableBy, isActive } from '../src/core/hero/abilities';
import { CLASS_IDS } from '../src/core/types';

describe('weapons', () => {
  it('has a sound synthesis tree per class', () => {
    for (const c of CLASS_IDS) {
      const nodes = WEAPON_NODE_LIST.filter((n) => n.classId === c);
      expect(nodes.filter((n) => n.tier === 1)).toHaveLength(1);
      expect(nodes.filter((n) => n.tier === 5)).toHaveLength(1);
      for (const n of nodes) {
        for (const f of n.from) {
          expect(WEAPON_NODES[f]?.classId).toBe(c);
          expect(WEAPON_NODES[f]!.tier).toBe(n.tier - 1);
        }
        for (const t of n.teaches) {
          const a = ABILITIES[t];
          expect(a, `${n.id} teaches ${t}`).toBeTruthy();
          if (a && isActive(a)) expect(usableBy(a, c), `${n.id}: ${t}`).toBe(true);
        }
      }
    }
  });

  it('rolls weapons inside their budget and catches forged ones', () => {
    const rng = createRng(3);
    for (const node of WEAPON_NODE_LIST) {
      const w = makeWeapon(rng, node, { level: 10 });
      expect(weaponProblem(w), node.id).toBeNull();
    }
    const w = makeWeapon(rng, WEAPON_NODES.k_iron!, { level: 5 });
    expect(weaponProblem({ ...w, mods: { damage: 3 } })).toMatch(/for sterkt/);
    expect(weaponProblem({ ...w, teaches: ['meteor'] })).toMatch(/lærer/);
    const h = newHero('knight');
    h.items.push({ ...w, level: 15 });
    expect(heroProblems(h, 5).some((p) => p.includes('for høyt nivå'))).toBe(true);
  });

  it('checks what forging needs', () => {
    const node = WEAPON_NODES.k_flame!;
    const iron = makeWeapon(createRng(1), WEAPON_NODES.k_iron!, { level: 5 });
    const base = { gold: 10000, smithyLevel: 1, materials: { ember: 99, scrap: 99 }, plans: ['k_flame'] };
    expect(forgeProblem(node, iron, base)).toMatch(/Smia/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2, plans: [] })).toMatch(/tegningen/);
    expect(forgeProblem(node, null, { ...base, smithyLevel: 2 })).toMatch(/Trenger/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2, materials: {} })).toMatch(/Glør/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2 })).toBeNull();
  });

  it('drops materials, weapons and plans deterministically', () => {
    const facts = { killedTypes: { snotling: 10, troll: 3, troll_chieftain: 1 }, bossKilled: true, reachedTreasure: true };
    expect(rollWeaponDrops(9, facts, 5, [])).toEqual(rollWeaponDrops(9, facts, 5, []));
    let snot = 0;
    let weapons = 0;
    for (let seed = 0; seed < 300; seed++) {
      const d = rollWeaponDrops(seed, facts, 5, []);
      snot += d.materials.snot ?? 0;
      weapons += d.weapons.length;
      for (const w of d.weapons) expect(weaponProblem(w)).toBeNull();
    }
    expect(snot / 300).toBeGreaterThan(4);
    expect(weapons).toBeGreaterThan(20);
  });

  it('stocks the same shop for everyone on a day', () => {
    expect(shopStock('2026-11-29', 5)).toEqual(shopStock('2026-11-29', 5));
    expect(shopStock('2026-11-29', 5)).not.toEqual(shopStock('2026-11-30', 5));
    const m = merchantStock(5, 3, []);
    expect(m.some((o) => o.kind === 'plan')).toBe(true);
    for (const o of shopStock('2026-11-29', 5)) if (o.item) expect(weaponProblem(o.item)).toBeNull();
  });
});
