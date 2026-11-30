import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { buildLoadout, newHero, heroProblems } from '../src/core/hero/hero';
import { CLASS_FORGE_TREE, FORGE_TREES } from '../src/core/hero/forgeTrees';
import {
  forgeProblem,
  makeWeapon,
  MATERIALS,
  merchantStock,
  rollWeaponDrops,
  shopStock,
  WEAPON_NODE_LIST,
  WEAPON_NODES,
  weaponProblem,
} from '../src/core/hero/weapons';
import { ABILITIES } from '../src/core/hero/abilities';
import { CLASS_IDS } from '../src/core/types';

describe('weapons', () => {
  it('has a WoW-style forge tree per weapon type and one for shields', () => {
    expect(Object.keys(FORGE_TREES)).toHaveLength(11);
    for (const c of CLASS_IDS) expect(FORGE_TREES[CLASS_FORGE_TREE[c]]!.every((n) => n.classId === c && n.kind === 'weapon'), c).toBe(true);
    expect(FORGE_TREES.shield!.every((n) => n.kind === 'shield' && !n.classId)).toBe(true);
    for (const [id, tree] of Object.entries(FORGE_TREES)) {
      // Three basic variants on top, one legendary at the bottom.
      expect(tree.filter((n) => n.tier === 1), id).toHaveLength(3);
      expect(tree.filter((n) => n.tier === 5), id).toHaveLength(1);
      expect(tree.filter((n) => n.tier === 3 && !n.plan), `${id}: one tier-3 weapon without plan`).toHaveLength(1);
      const cells = new Set<string>();
      for (const n of tree) {
        expect(cells.has(`${n.tier}:${n.col}`), n.id).toBe(false);
        cells.add(`${n.tier}:${n.col}`);
        expect(n.col >= 1 && n.col <= 3, n.id).toBe(true);
        if (n.tier === 1) expect(n.from, n.id).toEqual([]);
        else expect(n.from.length, n.id).toBeGreaterThan(0);
        for (const f of n.from) {
          // Arrows go down one tier, inside the tree.
          expect(tree.some((x) => x.id === f), `${n.id} from ${f}`).toBe(true);
          expect(WEAPON_NODES[f]!.tier, `${n.id} from ${f}`).toBe(n.tier - 1);
        }
        for (const t of n.teaches) expect(ABILITIES[t], `${n.id} teaches ${t}`).toBeTruthy();
        for (const m of Object.keys(n.materials)) expect(MATERIALS[m], `${n.id} needs ${m}`).toBeTruthy();
      }
      // Every weapon below tier 1 can be reached from the top.
      const reach = new Set(tree.filter((n) => n.tier === 1).map((n) => n.id));
      for (const tier of [2, 3, 4, 5]) for (const n of tree.filter((x) => x.tier === tier)) if (n.from.some((f) => reach.has(f))) reach.add(n.id);
      expect(reach.size, id).toBe(tree.length);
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
    expect(weaponProblem({ ...w, teaches: ['gold_nose'] })).toMatch(/lærer/);
    const h = newHero('warrior');
    h.items.push({ ...w, level: 15 });
    expect(heroProblems(h, 5).some((p) => p.includes('for høyt nivå'))).toBe(true);
  });

  it('checks what forging needs', () => {
    const node = WEAPON_NODES.k_flame!;
    const iron = makeWeapon(createRng(1), WEAPON_NODES.k_iron!, { level: 5 });
    const base = { gold: 10000, smithyLevel: 1, materials: { ember: 99, scrap: 99, crystal: 9 }, plans: ['k_flame'] };
    expect(forgeProblem(node, iron, base)).toMatch(/Smia/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2, plans: [] })).toMatch(/tegningen/);
    expect(forgeProblem(node, null, { ...base, smithyLevel: 2 })).toMatch(/Trenger/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2, materials: {} })).toMatch(/Glør/);
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2 })).toBeNull();
    expect(forgeProblem(node, iron, { ...base, smithyLevel: 2, level: 20 })).toMatch(/nivå 25/);
    // Tier 1: from scratch, except the starter everyone has.
    expect(forgeProblem(WEAPON_NODES.sw_broad!, null, { ...base, materials: { scrap: 9, snot: 9 } })).toBeNull();
    expect(forgeProblem(WEAPON_NODES.w_sword!, null, base)).toMatch(/allerede/);
  });

  it('shields go in the off hand, and only count for classes that carry one', () => {
    const shield = makeWeapon(createRng(2), WEAPON_NODES.sh_tower!, { level: 1 });
    expect(shield.slot).toBe('shield');
    expect(weaponProblem(shield)).toBeNull();
    for (const [cls, counts] of [
      ['warrior', true],
      ['mage', false],
    ] as const) {
      const h = newHero(cls);
      h.items.push(shield);
      const without = buildLoadout(h).stats.armor;
      h.specs[0]!.equipment.offhand = shield.uid;
      expect(heroProblems(h, 1)).toEqual([]);
      expect(buildLoadout(h).stats.armor > without, cls).toBe(counts);
    }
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
