import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot';
import { DEMO_CASTLE } from '../src/core/castles/demo';
import { forgeWeapon, masterworkChance, nodeEffects, weaponPower, WEAPON_EFFECTS } from '../src/core/hero/forgeQuality';
import { FORGE_TREES } from '../src/core/hero/forgeTrees';
import { buildLoadout, newHero } from '../src/core/hero/hero';
import { RARITIES } from '../src/core/hero/items';
import { makeWeapon, WEAPON_NODES, weaponProblem } from '../src/core/hero/weapons';
import { createRng } from '../src/core/rng';
import { RaidSim } from '../src/core/sim/raidSim';

const sumMods = (m: Record<string, number | undefined>) => Object.values(m).reduce<number>((a, b) => a + Math.abs(b ?? 0), 0);

describe('the forge', () => {
  it('every tier-3+ weapon in every tree has a known effect; lower tiers none', () => {
    for (const tree of Object.values(FORGE_TREES)) {
      for (const node of tree) {
        const fx = nodeEffects(node);
        if (node.tier < 3) expect(fx).toEqual([]);
        else {
          expect(fx.length).toBeGreaterThan(0);
          for (const id of fx) expect(WEAPON_EFFECTS[id]).toBeDefined();
        }
        if (node.tier === 5) expect(fx.length).toBe(2);
      }
    }
  });

  it('forged weapons beat dropped ones of the same rarity, and pass the server check', () => {
    const node = WEAPON_NODES.k_flame!;
    let forged = 0;
    let dropped = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const f = forgeWeapon(createRng(seed), node, { heroLevel: 30, smithyLevel: 1 }).item;
      expect(weaponProblem(f)).toBeNull();
      if (f.rarity !== 'rare') continue;
      forged += sumMods(f.mods as Record<string, number>);
      dropped += sumMods(makeWeapon(createRng(seed), node, { level: f.level, rarity: 'rare' }).mods as Record<string, number>);
    }
    expect(forged).toBeGreaterThan(dropped * 1.1);
  });

  it('a better smithy makes more masterworks, which are a rarity step up with a stronger effect', () => {
    const node = WEAPON_NODES.k_dragon!;
    const count = (smithy: number) => {
      let n = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const r = forgeWeapon(createRng(seed), node, { heroLevel: 50, smithyLevel: smithy });
        if (!r.masterwork) continue;
        n++;
        expect(r.item.rarity).toBe('legendary');
        expect(r.item.tags).toContain('masterwork');
        expect(r.item.effects?.[0]?.rank).toBe(3);
        expect(weaponProblem(r.item)).toBeNull();
      }
      return n;
    };
    expect(masterworkChance(5)).toBeGreaterThan(masterworkChance(1));
    expect(count(5)).toBeGreaterThan(count(1));
  });

  it('never forges a weapon weaker (lower level) than the one it came from', () => {
    const from = forgeWeapon(createRng(1), WEAPON_NODES.k_flame!, { heroLevel: 40, smithyLevel: 3 }).item;
    const next = forgeWeapon(createRng(2), WEAPON_NODES.k_dragon!, { heroLevel: 20, smithyLevel: 3, from }).item;
    expect(next.level).toBeGreaterThan(from.level);
    expect(weaponPower(next)).toBeGreaterThan(weaponPower(from));
    expect(RARITIES.indexOf(next.rarity)).toBeGreaterThanOrEqual(RARITIES.indexOf('epic'));
  });

  it('rejects made-up effects', () => {
    const w = forgeWeapon(createRng(3), WEAPON_NODES.k_flame!, { heroLevel: 30, smithyLevel: 1 }).item;
    expect(weaponProblem({ ...w, effects: [{ id: 'kingswrath', rank: 1 }] })).not.toBeNull();
    expect(weaponProblem({ ...w, effects: [{ id: w.effects![0]!.id, rank: 9 }] })).not.toBeNull();
  });

  it('the effect comes along into the raid and fires, deterministically', () => {
    const h = newHero('warrior');
    const w = forgeWeapon(createRng(4), WEAPON_NODES.k_flame!, { heroLevel: 30, smithyLevel: 5 }).item;
    h.items.push(w);
    h.specs[0]!.equipment.weapon = w.uid;
    h.xp = 999999;
    const lo = buildLoadout(h);
    expect(lo.procs.some((p) => p.effect.k === 'aoe' && p.effect.school === 'fire')).toBe(true);
    expect(lo.weaponGlow?.rarity).toBe(w.rarity);
    const run = (loadout = lo) => {
      const sim = new RaidSim(DEMO_CASTLE, { seed: 2, profile: 'standard', loadouts: [loadout] });
      const bot = new Bot(sim);
      let novas = 0;
      while (sim.status === 'running') for (const e of sim.step(bot.input())) if (e.type === 'nova') novas++;
      return { hash: sim.stateHash(), novas, status: sim.status };
    };
    // (A level-100 hero kills in a few swings: make the effect fire on every swing to see it.)
    const sure = { ...lo, procs: lo.procs.map((p) => ({ ...p, chance: 1 })) };
    const a = run(sure);
    expect(a).toEqual(run(sure));
    // Same hero with the plain starter sword: fewer blasts (only its own spells).
    const plain = newHero('warrior');
    plain.xp = 999999;
    expect(a.novas).toBeGreaterThan(run(buildLoadout(plain)).novas);
    expect(a.status).toBe('won');
  });
});
