import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot';
import { buildCastleMap } from '../src/core/castleMap';
import { AFFIX_INFO, DIFFICULTIES, DIFFICULTY, DUNGEONS, dungeonCastle, dungeonMonsterLevel, weekKey, weeklyAffixes, type Affix, type Difficulty } from '../src/core/dungeons';
import { defaultLoadout, rollDrops } from '../src/core/hero/hero';
import { RARITIES } from '../src/core/hero/items';
import { RaidSim } from '../src/core/sim/raidSim';
import type { ClassId } from '../src/core/types';

const elites = (d: Difficulty) => dungeonCastle(DUNGEONS[0]!, d).rooms.flatMap((r) => r.placements).filter((p) => p.kind === 'monster' && p.elite).length;

function run(dungeon = DUNGEONS[0]!, d: Difficulty, classes: ClassId[], level: number, affixes: Affix[] = []) {
  const castle = { ...dungeonCastle(dungeon, d), monsterLevel: dungeonMonsterLevel(dungeon, d, level), difficulty: d, affixes };
  const [lead, ...rest] = classes;
  const sim = new RaidSim(castle, { seed: 5, profile: 'standard', loadouts: [defaultLoadout(lead!, level)], party: rest.map((c) => [defaultLoadout(c, level)]) });
  const bots = sim.heroes.map((_, i) => new Bot(sim, i, i === 0 ? null : 0));
  for (let t = 0; t < 20 * 60 * 15 && sim.status === 'running'; t++) sim.step(bots.map((b) => b.input()));
  return sim;
}

describe('dungeons', () => {
  it('every dungeon builds the same playable castle each time', () => {
    for (const dg of DUNGEONS) {
      for (const d of DIFFICULTIES) {
        const a = dungeonCastle(dg, d);
        expect(buildCastleMap(a).errors).toEqual([]);
        expect(JSON.stringify(dungeonCastle(dg, d))).toBe(JSON.stringify(a));
      }
    }
  });

  it('harder means more elites, higher monster level, stronger monsters', () => {
    expect(elites('normal')).toBeLessThan(elites('elite'));
    expect(elites('elite')).toBeLessThan(elites('mythic'));
    const dg = DUNGEONS[0]!;
    expect(dungeonMonsterLevel(dg, 'mythic', 10)).toBe(10 + DIFFICULTY.mythic.levelBonus);
    const hp = (d: Difficulty) => {
      const sim = new RaidSim({ ...dungeonCastle(dg, d), difficulty: d }, { seed: 1, profile: 'standard' });
      return sim.monsters.find((m) => m.boss)!.maxHp;
    };
    expect(hp('heroic')).toBeGreaterThan(hp('normal') * 1.5);
  });

  it('the week decides the mythic affixes', () => {
    expect(weekKey(new Date('2026-12-02T12:00:00Z'))).toBe('2026-W49');
    const a = weeklyAffixes('2026-W49');
    expect(a).toHaveLength(2);
    expect(['fortified', 'tyrannical']).toContain(a[0]);
    for (const x of a) expect(AFFIX_INFO[x]).toBeDefined();
  });

  it('a lone hero clears Normal; a group of three clears Heroisk', () => {
    expect(run(undefined, 'normal', ['warrior'], 3).status).toBe('won');
    expect(run(undefined, 'heroic', ['paladin', 'priest', 'mage'], 6).status).toBe('won');
  });

  it('mythic affixes run deterministically and a full group can still win', () => {
    // The hardest pair a week can bring.
    const all: Affix[] = ['tyrannical', 'volcanic'];
    const a = run(undefined, 'mythic', ['paladin', 'priest', 'hunter', 'mage', 'druid'], 12, all);
    const b = run(undefined, 'mythic', ['paladin', 'priest', 'hunter', 'mage', 'druid'], 12, all);
    expect(a.stateHash()).toBe(b.stateHash());
    console.log(`Mythic group: ${a.status} in ${(a.elapsedMs / 1000).toFixed(1)} s, ${a.deaths} deaths`);
    expect(a.status).toBe('won');
    expect(a.outcome().difficulty).toBe('mythic');
  });

  it('loot gets better with each difficulty', () => {
    const facts = (difficulty: Difficulty) => ({ stars: 3, reachedTreasure: true, killedBp: 50, bossKilled: true, chestsOpened: 1, killedTypes: {}, monsterLevel: 10, difficulty });
    let normal = 0;
    let mythic = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const n = rollDrops(seed, facts('normal'), 10);
      const m = rollDrops(seed, facts('mythic'), 10);
      normal += n.length;
      mythic += m.length;
      for (const it of m) expect(RARITIES.indexOf(it.rarity)).toBeGreaterThanOrEqual(RARITIES.indexOf('epic'));
      for (const it of m) expect(it.level).toBeGreaterThanOrEqual(10 + DIFFICULTY.mythic.itemLevelBonus);
    }
    expect(mythic).toBeGreaterThan(normal);
  });
});
