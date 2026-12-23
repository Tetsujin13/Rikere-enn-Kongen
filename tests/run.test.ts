import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/core/dungeon/samples';
import { dungeonProblems, toCastle } from '../src/core/dungeon/dungeon';
import { KiteBot } from '../src/core/kiteBot';
import { practiceLoadout } from '../src/core/practice';
import { AUTO_IDS, AUTOS, cardOf, drawCards, LIFTS, MAX_AUTOS, tweaksFor } from '../src/core/run/cards';
import { decodeInputs, encodeInputs, NO_INPUT, type TickInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import type { ClassId } from '../src/core/types';

const CLASSES: ClassId[] = ['warrior', 'paladin', 'deathknight', 'shaman', 'hunter', 'rogue', 'druid', 'priest', 'mage', 'warlock'];
const start = (i = 0, c: ClassId = 'mage', seed = 5) => new RaidSim(toCastle(SAMPLES[i]!), { profile: 'standard', seed, loadouts: [practiceLoadout(c)], monsterLevel: 30, timeLimitSeconds: 900 });

describe('growing during a run', () => {
  it('starts from nothing, and grows from kills', () => {
    const sim = start();
    expect(sim.hero.run.level).toBe(0);
    const bot = new KiteBot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    expect(sim.status).toBe('won');
    // A handful of choices in a run, not a flood of them.
    expect(sim.hero.run.level).toBeGreaterThanOrEqual(5);
    expect(sim.hero.run.level).toBeLessThanOrEqual(8);
    expect(Object.values(sim.hero.run.cards).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(11);
  });

  it('replays bit for bit, picks and all', () => {
    const sim = start(3, 'warlock');
    const bot = new KiteBot(sim);
    const log: TickInput[] = [];
    while (sim.status === 'running') {
      const i = bot.input();
      log.push(i);
      sim.step(i);
    }
    const again = start(3, 'warlock');
    for (const i of decodeInputs(encodeInputs(log))) again.step(i);
    expect(again.stateHash()).toBe(sim.stateHash());
    expect(again.hero.run.cards).toEqual(sim.hero.run.cards);
  });

  it('deals three different cards that fit the class and its bar', () => {
    for (const c of CLASSES) {
      const lo = practiceLoadout(c);
      for (let s = 0; s < 40; s++) {
        const hand = drawCards({}, lo.bar, c, s, 'x');
        expect(new Set(hand).size).toBe(3);
        for (const id of hand) expect(cardOf(id, {}, lo.bar)).not.toBeNull();
      }
      // Every spell that hurts can grow.
      expect(lo.bar.filter((b) => tweaksFor(b).length > 0).length).toBeGreaterThan(3);
    }
  });

  it('evolves a full power when its partner is there, and never offers more than four powers', () => {
    const lo = practiceLoadout('mage');
    for (const a of AUTO_IDS) {
      const full = { [`a:${a}`]: AUTOS[a].max };
      expect(cardOf(`e:${a}`, full, lo.bar)).toBeNull();
      expect(cardOf(`e:${a}`, { ...full, [`l:${AUTOS[a].partner}`]: 1 }, lo.bar)?.rarity).toBe('legende');
      expect(LIFTS[AUTOS[a].partner]).toBeDefined();
    }
    const four = Object.fromEntries(AUTO_IDS.slice(0, MAX_AUTOS).map((a) => [`a:${a}`, 1]));
    for (let s = 0; s < 60; s++) for (const id of drawCards(four, lo.bar, 'mage', s, 'y')) if (id.startsWith('a:')) expect(four[id]).toBe(1);
  });

  it('every power does something in a fight', () => {
    for (const a of AUTO_IDS) {
      const sim = start(0, 'warrior');
      sim.hero.run.cards = { [`a:${a}`]: 3 };
      const bot = new KiteBot(sim);
      const seen = new Set<string>();
      let hits = 0;
      for (let k = 0; k < 20 * 60 && sim.status === 'running'; k++) for (const e of sim.step(bot.input())) { seen.add(e.type); if (e.type === 'spellHit') hits++; }
      expect(hits, a).toBeGreaterThan(5);
      const mark: Record<string, string> = { kniver: 'spellHit', lyn: 'chain', frostpuls: 'pulse', ildregn: 'strikeIncoming', aander: 'shot', torner: 'pulse', lysbronn: 'pulse', glodspor: 'ember', giftsky: 'cloud', hammer: 'hammer' };
      expect(seen.has(mark[a]!), a).toBe(true);
    }
  });

  it('a hand waits: ability buttons still work, and 15 deals a new one twice', () => {
    const sim = start();
    sim.hero.run.waiting = 1;
    sim.step(NO_INPUT);
    const first = sim.hero.run.hand!;
    expect(first).toHaveLength(3);
    sim.step({ ...NO_INPUT, ability: 15 });
    expect(sim.hero.run.hand).not.toEqual(first);
    sim.step({ ...NO_INPUT, ability: 15 });
    const third = sim.hero.run.hand!;
    sim.step({ ...NO_INPUT, ability: 15 });
    expect(sim.hero.run.hand).toEqual(third);
    sim.step({ ...NO_INPUT, ability: 12 });
    expect(sim.hero.run.cards[third[1]!]).toBe(1);
    expect(sim.hero.run.hand).toBeNull();
  });
});

describe('the nine dungeons', () => {
  it('have no problems', () => {
    for (const d of SAMPLES) expect(dungeonProblems(d), d.id).toEqual([]);
  });
});
