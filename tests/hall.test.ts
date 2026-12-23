// The painted dungeons: big rooms, floors at different heights, groups that
// wake together, bosses with a rhythm, and every class able to win by kiting.

import { describe, expect, it } from 'vitest';
import { buildCastleMap, Tile } from '../src/core/castleMap';
import { dungeonProblems, makeRoom, readDungeon, roomLevels, toCastle, type Dungeon } from '../src/core/dungeon/dungeon';
import { groundOf } from '../src/core/dungeon/height';
import { SAMPLES } from '../src/core/dungeon/samples';
import { KiteBot } from '../src/core/kiteBot';
import { practiceLoadout } from '../src/core/practice';
import { makeInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import { CLASS_IDS, type ClassId } from '../src/core/types';

const enter = (d: Dungeon, cls: ClassId, seed = 1) => new RaidSim(toCastle(d), { seed, profile: 'standard', loadouts: [practiceLoadout(cls)], timeLimitSeconds: d.timeLimit });
const NOTHING = makeInput(0, 0, 0, -1);

describe('sample dungeons', () => {
  it.each(SAMPLES.map((d) => [d.name, d] as const))('%s is complete and climbs or falls', (_n, d) => {
    expect(dungeonProblems(d)).toEqual([]);
    expect(buildCastleMap(toCastle(d)).monsters.length).toBe(d.mobs.length);
    const levels = roomLevels(d);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThanOrEqual(5);
    expect(readDungeon(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it('floors meet at both ends of every slope', () => {
    for (const d of SAMPLES) {
      const map = buildCastleMap(toCastle(d));
      const g = groundOf(toCastle(d).layout, map.width, map.height)!;
      // Walk every pair of neighbouring floor tiles: no step higher than a stride.
      for (let y = 1; y < map.height - 1; y++)
        for (let x = 1; x < map.width - 1; x++) {
          if (map.tiles[y * map.width + x] !== Tile.Floor) continue;
          for (const [dx, dy] of [[1, 0], [0, 1]] as const)
            if (map.tiles[(y + dy) * map.width + x + dx] === Tile.Floor) expect(Math.abs(g(x + 0.5, y + 0.5) - g(x + dx + 0.5, y + dy + 0.5)), `${d.name} ${x},${y}`).toBeLessThan(0.75);
        }
    }
  });

  it.each(CLASS_IDS)('%s clears Klokketårnet alone by kiting', (cls) => {
    const sim = enter(SAMPLES[0]!, cls);
    const bot = new KiteBot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    expect(sim.status).toBe('won');
  });

  it.each(SAMPLES.slice(1).map((d) => [d.name, d] as const))('%s can be won', (_n, d) => {
    const sim = enter(d, 'mage');
    const bot = new KiteBot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    expect(sim.status).toBe('won');
  });
});

/** One room, one hero, and what the test puts in it. */
const room = (change: (d: Dungeon) => void): Dungeon => {
  const d: Dungeon = { schema: 1, id: 't', name: 'T', tileset: 'krypt', level: 30, timeLimit: 600, rooms: [makeRoom('storsal', 10, 10)], groups: [], mobs: [{ id: 'boss', mob: 'abbed', x: 33, y: 22, group: null, aggro: 6 }], traps: [], decor: [], start: { x: 33, y: 70 }, vault: { x: 33, y: 13 } };
  change(d);
  return d;
};

describe('groups', () => {
  it('one wakes, the whole group wakes, and nobody else', () => {
    const d = room((x) => {
      x.groups = [{ id: 'a', name: 'A', aggro: 12, linked: true }, { id: 'b', name: 'B', aggro: 5, linked: true }];
      x.mobs.push({ id: 'a1', mob: 'gravgast', x: 33, y: 60, group: 'a' }, { id: 'a2', mob: 'gravgast', x: 46, y: 40, group: 'a' }, { id: 'b1', mob: 'gravgast', x: 34, y: 60, group: 'b' });
    });
    const sim = enter(d, 'mage');
    sim.step(NOTHING);
    const awake = sim.monsters.filter((m) => m.aware).map((m) => m.placementId);
    expect(awake.sort()).toEqual(['a1', 'a2']);
  });

  it('keeps to its own noticing range', () => {
    for (const [aggro, seen] of [[8, false], [12, true]] as const) {
      const sim = enter(room((d) => d.mobs.push({ id: 'm', mob: 'gravgast', x: 33, y: 60, group: null, aggro })), 'mage');
      sim.step(NOTHING);
      expect(sim.monsters.find((m) => m.placementId === 'm')!.aware).toBe(seen);
    }
  });
});

describe('boss rhythm', () => {
  it.each(['abbed', 'storformann', 'askedronning'] as const)('%s leaves at least six seconds between specials, with ordinary blows between', (mob) => {
    const sim = enter(room((d) => { d.mobs[0]!.mob = mob; }), 'warrior');
    const boss = sim.monsters.find((m) => m.boss)!;
    const special: number[] = [];
    let blows = 0;
    for (let t = 0; t < 20 * 90; t++) {
      // Stand beside it, unhurt.
      if (Math.hypot(sim.hero.x - boss.x, sim.hero.y - boss.y) > 4) { sim.hero.x = boss.x + 2; sim.hero.y = boss.y + 1; }
      sim.hero.hp = sim.hero.maxHp;
      boss.hp = boss.maxHp * 0.9;
      for (const e of sim.step(NOTHING)) {
        if (e.type === 'bossPattern') special.push(sim.tick);
        if (e.type === 'monsterWindup' && e.id === boss.id && boss.pattern < 0) blows++;
      }
    }
    const gaps = special.slice(1).map((t, i) => (t - special[i]!) / 20);
    expect(special.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(6);
    expect(blows).toBeGreaterThan(special.length);
  });
});

describe('heights', () => {
  it('lifts everything beyond a stair and fences the drop', () => {
    const d = room((x) => {
      x.rooms = [makeRoom('kammer', 10, 40, { w: 20, h: 20 }), { ...makeRoom('trapp', 16, 28), up: 'N' as const, rise: 5 }, makeRoom('kammer', 10, 8, { w: 20, h: 20 }), makeRoom('gang', 30, 10, { w: 20, h: 8 })];
      x.start = { x: 20, y: 55 };
    });
    expect(roomLevels(d)).toEqual([0, 0, 5, 5]);
  });
});
