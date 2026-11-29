import { describe, expect, it } from 'vitest';
import { ABILITY_LIST, isActive } from '../src/core/hero/abilities';
import { applyRaid, buildLoadout, defaultLoadout, heroLevel, heroProblems, levelForXp, newHero, raidLoadouts, rollDrops, xpForLevel, type HeroData } from '../src/core/hero/hero';
import { budgetUsed, rollItem, RARITIES, statBudget } from '../src/core/hero/items';
import { cannotAdd, MAX_LEVEL, pointsAvailable, talentProblems, TALENT_TREES } from '../src/core/hero/talents';
import { createRng } from '../src/core/rng';
import { Bot } from '../src/core/bot';
import { DEMO_CASTLE } from '../src/core/castles/demo';
import { starterCastle } from '../src/core/building';
import { RaidSim } from '../src/core/sim/raidSim';
import { decodeInputs, encodeInputs, makeInput, NO_INPUT } from '../src/core/sim/input';
import { CLASS_IDS } from '../src/core/types';

describe('hero rules', () => {
  it('starts every class with its plain loadout', () => {
    for (const c of CLASS_IDS) {
      const h = newHero(c);
      expect(buildLoadout(h)).toEqual(defaultLoadout(c));
    }
    expect(defaultLoadout('knight').stats.maxHp).toBe(100);
  });

  it('levels on a curve up to 20', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(xpForLevel(2))).toBe(2);
    expect(levelForXp(xpForLevel(2) - 1)).toBe(1);
    expect(levelForXp(1e9)).toBe(MAX_LEVEL);
    expect(pointsAvailable(1)).toBe(0);
    expect(pointsAvailable(20)).toBe(19);
  });

  it('opens talent tiers with points below and caps points by level', () => {
    const tree = TALENT_TREES.knight[0]!;
    const [t1, t2] = tree.talents;
    expect(cannotAdd('knight', 1, {}, t1!.id)).toMatch(/Ingen ledige/);
    expect(cannotAdd('knight', 5, {}, t1!.id)).toBeNull();
    expect(cannotAdd('knight', 5, {}, t2!.id)).toMatch(/Trenger 3/);
    expect(cannotAdd('knight', 5, { [t1!.id]: 3 }, t2!.id)).toBeNull();
    expect(talentProblems('knight', 3, { [t1!.id]: 3 })).toContain('For mange talentpoeng.');
    expect(talentProblems('knight', 9, { [t2!.id]: 1 }).length).toBe(1);
  });

  it('talents and gear change the loadout', () => {
    const h = newHero('knight');
    h.xp = xpForLevel(10);
    h.talents.knight = { k_plate: 3, k_shield: 2 };
    const lo = buildLoadout(h);
    expect(lo.stats.maxHp).toBeGreaterThan(100 + 36);
    expect(lo.stats.armor).toBeCloseTo(0.06);
  });

  it('rolls items inside their budget and spots forged ones', () => {
    const rng = createRng(7);
    for (let i = 0; i < 300; i++) {
      const rarity = RARITIES[i % RARITIES.length]!;
      const level = 1 + (i % 20);
      const it = rollItem(rng, level, rarity);
      expect(budgetUsed(it.mods)).toBeLessThanOrEqual(statBudget(level, rarity) + 1e-9);
    }
    const h = newHero('knight');
    h.items.push({ uid: 'x', base: 'ring', name: 'Juks', slot: 'ring', level: 1, rarity: 'common', mods: { damage: 2 }, teaches: [] });
    expect(heroProblems(h, 1).length).toBeGreaterThan(0);
  });

  it('learns abilities from equipment through AP, and drops loot from the seed', () => {
    let h: HeroData = newHero('knight');
    h.items.push({ uid: 'amu', base: 'amulet', name: 'Amulett', slot: 'neck', level: 1, rarity: 'uncommon', mods: { int: 1 }, teaches: ['heal'] });
    h.specs[0]!.equipment.neck = 'amu';
    expect(buildLoadout(h).actives.map((a) => a.id)).toEqual(['whirl']);
    h.specs[0]!.abilities.spell = ['heal'];
    expect(buildLoadout(h).actives.map((a) => a.id)).toEqual(['whirl', 'heal']);
    const facts = { stars: 3, reachedTreasure: true, killedBp: 40, bossKilled: true, chestsOpened: 1 };
    for (let i = 0; i < 5 && !h.learned.includes('heal'); i++) h = applyRaid(h, facts, i, { practice: false, specsUsed: [0] }).hero;
    expect(h.learned).toContain('heal');
    expect(heroLevel(h)).toBeGreaterThan(1);
    expect(rollDrops(42, facts, 3)).toEqual(rollDrops(42, facts, 3));
    expect(rollDrops(42, facts, 3).length).toBeGreaterThanOrEqual(2);
  });

  it('round-trips ability and swap inputs', () => {
    const inputs = [makeInput(1, 0, 0, 0, { ability: 3 }), makeInput(0, 0, 0, 0, { swap: true }), { ...NO_INPUT }];
    expect(decodeInputs(encodeInputs(inputs))).toEqual(inputs);
  });
});

/** A hero who knows everything, with the given actives slotted. */
function allKnowing(classId: (typeof CLASS_IDS)[number], actives: string[]): HeroData {
  const h = newHero(classId);
  h.learned = ABILITY_LIST.map((a) => a.id);
  h.specs[0]!.abilities.attack = actives.filter((id) => ABILITY_LIST.find((a) => a.id === id)?.kind === 'attack');
  h.specs[0]!.abilities.spell = actives.filter((id) => ABILITY_LIST.find((a) => a.id === id)?.kind === 'spell');
  return h;
}

describe('abilities in the simulation', () => {
  it('runs every active ability without breaking determinism', () => {
    for (const c of CLASS_IDS) {
      const attacks = ABILITY_LIST.filter((a) => isActive(a) && a.kind === 'attack' && a.classes?.includes(c)).map((a) => a.id);
      for (const spells of [
        ['heal', 'stoneskin', 'haste'],
        ['blink', 'meteor'],
      ]) {
        const lo = buildLoadout(allKnowing(c, [...attacks.slice(0, 2), ...spells]));
        const run = () => {
          const sim = new RaidSim(DEMO_CASTLE, { seed: 5, profile: 'standard', loadouts: [lo] });
          for (let t = 0; t < 400; t++) sim.step(makeInput(t % 40 < 20 ? 0.3 : -0.3, -1, 0, -1, { attack: t % 3 === 0, ability: 1 + (t % 25 === 0 ? (t / 25) % lo.actives.length : 99) }));
          return sim.stateHash();
        };
        expect(run()).toBe(run());
      }
    }
  });

  it('lets the bot beat the demo castle with every class', () => {
    for (const c of CLASS_IDS) {
      const sim = new RaidSim(DEMO_CASTLE, { seed: 11, profile: 'standard', loadouts: raidLoadouts(newHero(c)) });
      const bot = new Bot(sim);
      while (sim.status === 'running') sim.step(bot.input());
      expect(sim.status, c).toBe('won');
    }
  });

  it('swaps spec out of combat after a 3 s cast', () => {
    const h = newHero('knight');
    h.dualSpec = true;
    h.specs.push({ equipment: { weapon: 'w-mage' }, abilities: { attack: ['fireball'], spell: [], skill: [], trait: [] } });
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', loadouts: raidLoadouts(h) });
    sim.step(makeInput(0, 0, 0, 0, { swap: true }));
    expect(sim.hero.swapTicks).toBeGreaterThan(0);
    for (let i = 0; i < 70; i++) sim.step(NO_INPUT);
    expect(sim.hero.classId).toBe('mage');
    expect(sim.hero.maxHp).toBe(75);
    expect(sim.outcome().specsUsed).toEqual([0, 1]);
  });
});
