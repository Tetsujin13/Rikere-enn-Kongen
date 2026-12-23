// The monastery hall: WoW-size rooms, running speed and kiting.

import { describe, expect, it } from 'vitest';
import { HALL_CASTLE, PIERS } from '../src/core/castles/monasteryHall';
import { KiteBot } from '../src/core/kiteBot';
import { practiceLoadout } from '../src/core/practice';
import { makeInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import { CLASS_IDS, type ClassId } from '../src/core/types';

const enter = (cls: ClassId, seed = 1) => new RaidSim(HALL_CASTLE, { seed, profile: 'standard', loadouts: [practiceLoadout(cls)], monsterLevel: 30, timeLimitSeconds: 600 });

describe('monastery hall', () => {
  it('builds cleanly and is big enough: 15 seconds flat out in a straight line, not the 5 of the old course', () => {
    const sim = enter('mage');
    expect(sim.map.errors).toEqual([]);
    expect(sim.monsters.length).toBe(23);
    const metres = Math.hypot(sim.hero.x - sim.map.vault.x, sim.hero.y - sim.map.vault.y);
    expect(metres / sim.heroSpeed()).toBeGreaterThan(14);
  });

  it('runs at 7 m/s', () => {
    const sim = enter('mage');
    const y = sim.hero.y;
    for (let i = 0; i < 20; i++) sim.step(makeInput(0, -1, 0, -1));
    expect(y - sim.hero.y).toBeGreaterThan(6.6);
    expect(y - sim.hero.y).toBeLessThan(7.4);
  });

  it('slides round the corner of a pier instead of stopping', () => {
    const sim = enter('mage');
    for (const m of sim.monsters) m.mode = 'dead';
    const p = PIERS[2]!;
    // Run straight at the pier, just inside its edge.
    sim.hero.x = p.x + 0.5 + 1.7;
    sim.hero.y = p.y + 6;
    const y = sim.hero.y;
    for (let i = 0; i < 30; i++) sim.step(makeInput(0, -1, 0, -1));
    expect(y - sim.hero.y).toBeGreaterThan(8);
  });

  it.each(CLASS_IDS)('%s clears the hall alone by kiting', (cls) => {
    const sim = enter(cls);
    const bot = new KiteBot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    expect(sim.status).toBe('won');
    expect(sim.deaths).toBe(0);
  });

  it('replays the same for the same input', () => {
    const run = () => {
      const sim = enter('hunter', 7);
      const bot = new KiteBot(sim);
      for (let i = 0; i < 1500 && sim.status === 'running'; i++) sim.step(bot.input());
      return [sim.hero.x, sim.hero.y, sim.hero.hp, ...sim.monsters.map((m) => m.hp)];
    };
    expect(run()).toEqual(run());
  });
});
