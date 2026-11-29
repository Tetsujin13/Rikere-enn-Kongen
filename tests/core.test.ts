import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot';
import { buildCastleMap, rotateLocal, rotateSide, Tile } from '../src/core/castleMap';
import { DEMO_CASTLE } from '../src/core/castles/demo';
import { HERO, MONSTERS } from '../src/core/content';
import { createRng } from '../src/core/rng';
import { computeStars, timeLimitSeconds } from '../src/core/rules';
import { makeInput, NO_INPUT, type TickInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import type { Castle } from '../src/core/types';

/** Random but reproducible input sequence. */
function randomInputs(seed: number, count: number): TickInput[] {
  const rng = createRng(seed);
  const out: TickInput[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      makeInput(rng.next() * 2 - 1, rng.next() * 2 - 1.3, rng.next() * 2 - 1, rng.next() * 2 - 1, rng.next() < 0.3, rng.next() < 0.02),
    );
  }
  return out;
}

describe('castle map', () => {
  it('builds the demo castle without errors', () => {
    const map = buildCastleMap(DEMO_CASTLE);
    expect(map.errors).toEqual([]);
    expect(map.monsters).toHaveLength(10);
    expect(map.traps).toHaveLength(6);
    expect(map.links).toHaveLength(3);
  });

  it('rotates sides and tiles clockwise', () => {
    expect(rotateSide('N', 90)).toBe('E');
    expect(rotateSide('W', 180)).toBe('E');
    expect(rotateLocal({ x: 6, y: 0 }, 90)).toEqual({ x: 12, y: 6 });
    expect(rotateLocal({ x: 3, y: 5 }, 0)).toEqual({ x: 3, y: 5 });
  });

  it('reports a castle without a treasure room', () => {
    const castle: Castle = { ...DEMO_CASTLE, rooms: DEMO_CASTLE.rooms.filter((r) => r.template !== 'treasure') };
    const map = buildCastleMap(castle);
    expect(map.errors.join(' ')).toContain('skattkammer');
  });

  it('reports rooms that are not connected', () => {
    const castle: Castle = {
      ...DEMO_CASTLE,
      rooms: [...DEMO_CASTLE.rooms, { id: 'ensom', template: 'hall', cell: { x: 5, y: 5 }, rotation: 0, placements: [] }],
    };
    expect(buildCastleMap(castle).errors.join(' ')).toContain('ensom');
  });

  it('opens doors only between matching rooms', () => {
    const map = buildCastleMap(DEMO_CASTLE);
    // Entrance (cell 2,4) north door tile at local (6,0) → world (32, 52).
    expect(map.tiles[52 * map.width + 32]).toBe(Tile.Floor);
    // The hall's west door has no neighbour, so it stays a wall: local (0,6) → world (26, 45).
    expect(map.tiles[45 * map.width + 26]).toBe(Tile.Wall);
  });
});

describe('rules', () => {
  it('uses the profile factor and a 60 s minimum for the time limit', () => {
    expect(timeLimitSeconds(45_000, 'standard')).toBe(67.5);
    expect(timeLimitSeconds(45_000, 'junior')).toBe(90);
    expect(timeLimitSeconds(10_000, 'junior')).toBe(60);
  });

  it('gives stars for treasure, target time and no deaths', () => {
    expect(computeStars(true, 40_000, 45_000, 0).stars).toBe(3);
    expect(computeStars(true, 50_000, 45_000, 0).stars).toBe(2);
    expect(computeStars(true, 50_000, 45_000, 2).stars).toBe(1);
    expect(computeStars(false, 10_000, 45_000, 0).stars).toBe(0);
  });
});

describe('raid simulation', () => {
  it('is deterministic: same seed and inputs give the same state', () => {
    const inputs = randomInputs(42, 1200);
    const run = () => {
      const sim = new RaidSim(DEMO_CASTLE, { seed: 7, profile: 'standard' });
      const hashes: number[] = [];
      for (const input of inputs) {
        sim.step(input);
        if (sim.tick % 100 === 0) hashes.push(sim.stateHash());
      }
      return { hashes, final: sim.stateHash() };
    };
    expect(run()).toEqual(run());
  });

  it('keeps the hero out of walls under random input', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard' });
    for (const input of randomInputs(99, 2000)) {
      sim.step(input);
      expect(sim.heroInsideWall()).toBe(false);
    }
  });

  it('kills a snotling with two sword hits', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard' });
    const m = sim.monsters[0]!;
    sim.hero.x = m.x;
    sim.hero.y = m.y + 0.8;
    const swing = makeInput(0, 0, 0, -1, true, false);
    sim.step(swing);
    expect(m.hp).toBe(MONSTERS.snotling.maxHp - HERO.sword.damage);
    for (let i = 0; i < 20 && m.mode !== 'dead'; i++) {
      // Keep facing the monster as it moves.
      sim.step(makeInput(0, 0, m.x - sim.hero.x, m.y - sim.hero.y, true, false));
    }
    expect(m.mode).toBe('dead');
    expect(sim.roomGold).toBe(MONSTERS.snotling.goldDrop);
  });

  it('fails the raid when the time limit runs out', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard' });
    while (sim.status === 'running') sim.step(NO_INPUT);
    expect(sim.status).toBe('lost');
    expect(sim.elapsedMs).toBe(60_000);
    expect(sim.outcome().stars).toBe(0);
  });

  it('can be completed by the bot within the time limit', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 3, profile: 'standard' });
    const bot = new Bot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    const outcome = sim.outcome();
    expect(sim.status).toBe('won');
    expect(outcome.stars).toBeGreaterThanOrEqual(1);
    // Useful numbers for balancing, printed in the test log.
    console.log(`Bot: ${(outcome.timeMs / 1000).toFixed(1)} s, ${outcome.deaths} deaths, ${outcome.roomGold} gold, ${outcome.stars} stars`);
  });
});
