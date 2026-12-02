import { describe, expect, it } from 'vitest';
import { heroDefense, isBehind, missChance, monsterDefense, rollAttack, type Outcome } from '../src/core/combat/table';
import { createRng } from '../src/core/rng';
import { RaidSim } from '../src/core/sim/raidSim';
import { starterCastle } from '../src/core/building';
import { makeInput } from '../src/core/sim/input';
import { defaultLoadout } from '../src/core/hero/hero';

function tally(n: number, roll: () => Outcome): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const o = roll();
    out[o] = (out[o] ?? 0) + 1 / n;
  }
  return out;
}

describe('WoW attack table', () => {
  it('misses more against higher levels, spells worst of all', () => {
    expect(missChance({ attackerLevel: 10, defenderLevel: 10, spell: false })).toBeCloseTo(0.05);
    expect(missChance({ attackerLevel: 10, defenderLevel: 13, spell: false })).toBeCloseTo(0.08);
    expect(missChance({ attackerLevel: 10, defenderLevel: 13, spell: true })).toBeCloseTo(0.08);
    expect(missChance({ attackerLevel: 10, defenderLevel: 15, spell: true })).toBeCloseTo(0.12);
    expect(missChance({ attackerLevel: 20, defenderLevel: 10, spell: false })).toBe(0.01);
  });

  it('only dodges, parries and blocks from the front; spells only miss or crit', () => {
    const rng = createRng(7);
    const base = { attackerLevel: 10, defenderLevel: 10, auto: false, defense: monsterDefense('shield_guard', false), crit: 0.1 };
    const front = tally(20000, () => rollAttack(rng, { ...base, spell: false, behind: false }));
    const back = tally(20000, () => rollAttack(rng, { ...base, spell: false, behind: true }));
    const spell = tally(20000, () => rollAttack(rng, { ...base, spell: true, behind: false }));
    expect(front.dodge).toBeGreaterThan(0.03);
    expect(front.parry).toBeGreaterThan(0.04);
    expect(front.block).toBeGreaterThan(0.15);
    expect(back.dodge ?? 0).toBe(0);
    expect(back.parry ?? 0).toBe(0);
    expect(back.block ?? 0).toBe(0);
    expect(spell.dodge ?? 0).toBe(0);
    expect(spell.crit).toBeGreaterThan(0.08);
  });

  it('lets auto-attacks glance off higher-level enemies', () => {
    const rng = createRng(3);
    const t = tally(20000, () => rollAttack(rng, { attackerLevel: 10, defenderLevel: 13, spell: false, auto: true, behind: true, defense: { dodge: 0, parry: 0, block: 0 }, crit: 0 }));
    expect(t.glancing).toBeGreaterThan(0.25);
  });

  it('knows behind from in front', () => {
    expect(isBehind(0, 0, 0, 1, 0, -2)).toBe(true);
    expect(isBehind(0, 0, 0, 1, 0, 2)).toBe(false);
    expect(heroDefense('warrior', true).block).toBeGreaterThan(0);
    expect(heroDefense('mage', false).parry).toBe(0);
  });
});

describe('casting under fire', () => {
  it('pushes a cast back by half a second at most three times', () => {
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', classId: 'mage' });
    const id = sim.monsters.findIndex((m) => !m.reserve);
    const m = sim.monsters[id]!;
    sim.hero.x = m.x;
    sim.hero.y = m.y + 4;
    const slot = sim.loadout.bar.findIndex((b) => b.id === 'm_fireball');
    sim.step(makeInput(0, 0, 0, 0, { target: id + 1, ability: slot + 1 }));
    const c = sim.hero.cast!;
    expect(c).not.toBeNull();
    sim.step(makeInput(0, 0, 0, 0));
    const before = c.ticks;
    for (let i = 0; i < 5; i++) sim.pushBackCast([]);
    expect(c.ticks).toBe(Math.min(c.total, before + 30));
    expect(c.pushes).toBe(3);
  });

  it('gives dual-wielding rogues an off-hand swing', () => {
    expect(defaultLoadout('rogue').auto.dual).toBe(true);
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', classId: 'rogue' });
    const id = sim.monsters.findIndex((m) => !m.reserve);
    const m = sim.monsters[id]!;
    m.hp = m.maxHp = 100000;
    sim.hero.x = m.x;
    sim.hero.y = m.y + 1;
    let swings = 0;
    sim.step(makeInput(0, 0, 0, 0, { target: id + 1, attack: true }));
    for (let i = 0; i < 100; i++) {
      sim.hero.x = m.x;
      sim.hero.y = m.y + 1;
      swings += sim.step(makeInput(0, 0, 0, 0)).filter((e) => e.type === 'swing').length;
    }
    // 5 seconds at 0.55 s per swing: about 9 main-hand and 9 off-hand swings.
    expect(swings).toBeGreaterThan(14);
  });
});
