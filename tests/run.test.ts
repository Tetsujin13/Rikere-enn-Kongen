import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/core/dungeon/samples';
import { dungeonProblems, toCastle } from '../src/core/dungeon/dungeon';
import { KiteBot } from '../src/core/kiteBot';
import { practiceLoadout } from '../src/core/practice';
import { buffsFor, cardOf, drawCards, LIFTS, POWER_IDS, POWER_MAX, POWERS, sumOf, TIERS } from '../src/core/run/cards';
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
    expect(sim.hero.run.level).toBeGreaterThanOrEqual(6);
    expect(sim.hero.run.level).toBeLessThanOrEqual(13);
    expect(Object.values(sim.hero.run.cards).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(18);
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
      expect(lo.bar.filter((b) => buffsFor(b)[0].length > 0).length).toBeGreaterThan(3);
    }
  });

  it('offers only what belongs to the class', () => {
    for (const c of CLASSES) {
      const lo = practiceLoadout(c), own = new Set(lo.bar.map((b) => b.id));
      expect(POWER_IDS.filter((p) => POWERS[p].classId === c)).toHaveLength(3);
      for (let s = 0; s < 80; s++) for (const id of drawCards({}, lo.bar, c, s, 'z')) {
        const [kind, what] = id.split(':') as [string, string];
        if (kind === 'p' || kind === 'e') expect(POWERS[what as keyof typeof POWERS].classId).toBe(c);
        else if (kind === 's') expect(own.has(what)).toBe(true);
        else expect(kind).toBe('l');
      }
    }
  });

  it('deals jewellery on its own, never mixed with abilities', () => {
    const lo = practiceLoadout('priest');
    for (let s = 0; s < 60; s++) {
      const hand = drawCards({}, lo.bar, 'priest', s, 'j', 'smykker', 1);
      expect(hand).toHaveLength(3);
      for (const id of hand) {
        const c = cardOf(id, {}, lo.bar)!;
        expect(c.kind).toBe('jewel');
        expect(c.tier).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('gives rarer cards more lines and bigger numbers, and they are rarer', () => {
    const lo = practiceLoadout('mage'), seen = [0, 0, 0, 0, 0];
    for (let s = 0; s < 900; s++) for (const id of drawCards({}, lo.bar, 'mage', s, 'q')) seen[cardOf(id, {}, lo.bar)!.tier]!++;
    for (let i = 1; i < 5; i++) expect(seen[i]!, TIERS[i]!.name).toBeLessThan(seen[i - 1]!);
    expect(seen[4]).toBeGreaterThan(0);
    const spell = lo.bar.find((b) => buffsFor(b)[0].includes('kraft'))!;
    expect(sumOf({ [`s:${spell.id}:4:smell=1,kraft=0.44`]: 1, [`n:${spell.id}:0:kraft=0.2`]: 1 }).spells[spell.id]).toEqual({ smell: 1, kraft: 0.64 });
  });

  it('evolves a full power when its partner is there', () => {
    const lo = practiceLoadout('mage');
    for (const p of POWER_IDS) {
      const full = { [`p:${p}:0`]: POWER_MAX };
      expect(cardOf(`e:${p}:4`, full, lo.bar)).toBeNull();
      expect(cardOf(`e:${p}:4`, { ...full, [`l:${POWERS[p].partner}:0`]: 1 }, lo.bar)?.rarity).toBe('legendarisk');
      expect(LIFTS[POWERS[p].partner]).toBeDefined();
    }
  });

  it('every power does something in a fight', () => {
    for (const p of POWER_IDS) {
      const sim = start(0, 'warrior');
      sim.hero.run.cards = { [`p:${p}:0`]: 3 };
      sim.hero.run.sum = sumOf(sim.hero.run.cards);
      const bot = new KiteBot(sim);
      const seen = new Set<string>();
      let hits = 0;
      for (let k = 0; k < 20 * 60 && sim.status === 'running'; k++) for (const e of sim.step(bot.input())) { seen.add(e.type); if (e.type === 'spellHit') hits++; }
      expect(hits, p).toBeGreaterThan(5);
      const mark: Record<string, string> = { kniver: 'spellHit', lyn: 'chain', frostpuls: 'pulse', ildregn: 'strikeIncoming', aander: 'shot', torner: 'pulse', lysbronn: 'pulse', glodspor: 'ember', giftsky: 'cloud', hammer: 'hammer' };
      expect(seen.has(mark[POWERS[p].engine]!), p).toBe(true);
    }
  });

  it('a hand waits: ability buttons still work, and 15 deals a new one twice', () => {
    const sim = start();
    sim.hero.run.waiting = 1;
    sim.hero.run.queue = [{ kind: 'evner', least: 0 }];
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
