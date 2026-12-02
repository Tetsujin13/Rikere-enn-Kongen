import { describe, expect, it } from 'vitest';
import { CLASS_KITS, SPELLS } from '../src/core/classes';
import { CLASSES } from '../src/core/content';
import { BAR_SIZE } from '../src/core/combat/loadout';
import { actionBar, applyRaid, buildLoadout, defaultBar, defaultLoadout, heroLevel, heroProblems, knownSpells, levelForXp, migrateHero, newHero, raidLoadouts, rollDrops, xpForLevel, type HeroData } from '../src/core/hero/hero';
import { budgetUsed, rollItem, RARITIES, statBudget } from '../src/core/hero/items';
import { MAX_LEVEL, pointsAvailable } from '../src/core/hero/talents';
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
      expect(buildLoadout(h).bar.length).toBeGreaterThanOrEqual(2);
    }
    expect(defaultLoadout('warrior').stats.maxHp).toBe(110);
    // The plain class facts and the combat kit agree.
    for (const c of CLASS_IDS) {
      expect(CLASSES[c].maxHp, c).toBe(CLASS_KITS[c].maxHp);
      expect(CLASSES[c].speed, c).toBe(CLASS_KITS[c].speed);
      expect(CLASSES[c].name, c).toBe(CLASS_KITS[c].name);
      expect(CLASSES[c].ranged, c).toBe(CLASS_KITS[c].auto.ranged || c === 'shaman');
    }
  });

  it('levels on a curve up to 100, with talent points from level 9', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(xpForLevel(2))).toBe(2);
    expect(levelForXp(xpForLevel(2) - 1)).toBe(1);
    expect(levelForXp(1e12)).toBe(MAX_LEVEL);
    expect(MAX_LEVEL).toBe(100);
    expect(pointsAvailable(8)).toBe(0);
    expect(pointsAvailable(9)).toBe(1);
    expect(pointsAvailable(100)).toBe(92);
  });

  it('learns spells by level and fills the bar with them', () => {
    for (const c of CLASS_IDS) {
      const lvl1 = knownSpells(c, 1, {});
      const lvl60 = knownSpells(c, 60, {});
      expect(lvl60.length).toBeGreaterThan(lvl1.length);
      expect(defaultBar(c, 60, {}).length).toBeLessThanOrEqual(BAR_SIZE);
      for (const s of CLASS_KITS[c].spells) expect(SPELLS[s.id]?.classId, s.id).toBe(c);
    }
    const h = newHero('mage');
    h.xp = xpForLevel(10);
    expect(actionBar(h, h.specs[0]!)).toContain('m_blink');
  });

  it('migrates heroes from before ten classes: weapons and talents reset, the rest kept', () => {
    const old = {
      version: 1,
      xp: 5000,
      items: [
        { uid: 'w-knight', base: 'w_sword', name: 'Treningssverd og skjold', slot: 'weapon', level: 1, rarity: 'common', mods: {}, teaches: ['whirl'], classId: 'knight' },
        { uid: 'r1', base: 'ring', name: 'Ring', slot: 'ring', level: 2, rarity: 'common', mods: { str: 1 }, teaches: ['brute', 'whirl'] },
      ],
      specs: [{ equipment: { weapon: 'w-knight', ring1: 'r1' }, abilities: { attack: ['whirl'], spell: ['heal'], skill: ['brute'], trait: [] } }],
      activeSpec: 0,
      dualSpec: false,
      talents: { knight: { k_plate: 3 } },
      ap: { heal: 30, brute: 80 },
      learned: ['whirl', 'brute'],
    };
    const h = migrateHero(old);
    expect(h.version).toBe(2);
    expect(h.xp).toBe(5000);
    expect(buildLoadout(h).classId).toBe('warrior');
    expect(h.specs[0]!.equipment.ring1).toBe('r1');
    expect(h.specs[0]!.abilities.skill).toEqual(['brute']);
    expect(h.learned).toEqual(['brute']);
    expect(h.items.find((i) => i.uid === 'r1')!.teaches).toEqual(['brute']);
    expect(h.items.filter((i) => i.slot === 'weapon')).toHaveLength(CLASS_IDS.length);
    expect(heroProblems(h, heroLevel(h))).toEqual([]);
  });

  it('rolls items inside their budget and spots forged ones', () => {
    const rng = createRng(7);
    for (let i = 0; i < 300; i++) {
      const rarity = RARITIES[i % RARITIES.length]!;
      const level = 1 + (i % 20);
      const it = rollItem(rng, level, rarity);
      expect(budgetUsed(it.mods)).toBeLessThanOrEqual(statBudget(level, rarity) + 1e-9);
    }
    const h = newHero('warrior');
    h.items.push({ uid: 'x', base: 'ring', name: 'Juks', slot: 'ring', level: 1, rarity: 'common', mods: { damage: 2 }, teaches: [] });
    expect(heroProblems(h, 1).length).toBeGreaterThan(0);
    const bad = newHero('warrior');
    bad.specs[0]!.bars.warrior = ['m_fireball'];
    expect(heroProblems(bad, 1)).toContain('Ukjent trolldom på handlingslinjen.');
  });

  it('learns passives from equipment through AP, and drops loot from the seed', () => {
    let h: HeroData = newHero('warrior');
    h.items.push({ uid: 'amu', base: 'amulet', name: 'Amulett', slot: 'neck', level: 1, rarity: 'uncommon', mods: { int: 1 }, teaches: ['gold_nose'] });
    h.specs[0]!.equipment.neck = 'amu';
    h.specs[0]!.abilities.trait = ['gold_nose'];
    expect(buildLoadout(h).passives).toEqual(['gold_nose']);
    const facts = { stars: 3, reachedTreasure: true, killedBp: 40, bossKilled: true, chestsOpened: 1 };
    for (let i = 0; i < 5 && !h.learned.includes('gold_nose'); i++) h = applyRaid(h, facts, i, { practice: false, specsUsed: [0] }).hero;
    expect(h.learned).toContain('gold_nose');
    expect(heroLevel(h)).toBeGreaterThan(1);
    expect(rollDrops(42, facts, 3)).toEqual(rollDrops(42, facts, 3));
    expect(rollDrops(42, facts, 3).length).toBeGreaterThanOrEqual(2);
  });

  it('round-trips ability, target and swap inputs', () => {
    const inputs = [makeInput(1, 0, 0, 0, { ability: 10 }), makeInput(0, 0, 0, 0, { swap: true, target: 201 }), makeInput(0, 0, 0, 0, { target: 255, attack: true }), { ...NO_INPUT }];
    expect(decodeInputs(encodeInputs(inputs))).toEqual(inputs);
  });
});

describe('combat in the simulation', () => {
  it('casts every spell of every class without breaking determinism', () => {
    for (const c of CLASS_IDS) {
      const h = newHero(c);
      h.xp = xpForLevel(60);
      // Every spell the class has, ten at a time.
      const all = CLASS_KITS[c].spells.map((s) => s.id);
      for (let k = 0; k < all.length; k += BAR_SIZE) {
        const lo = buildLoadout(h, 0, 60);
        lo.bar = all.slice(k, k + BAR_SIZE).map((id) => {
          const s = SPELLS[id]!;
          return { ...s, cooldown: Math.min(s.cooldown, 3) };
        });
        const run = () => {
          const sim = new RaidSim(DEMO_CASTLE, { seed: 5, profile: 'standard', loadouts: [lo] });
          for (let t = 0; t < 600; t++) {
            const moving = t % 60 < 15;
            sim.step(makeInput(moving ? 0.3 : 0, moving ? -1 : 0, 0, -1, { attack: t % 7 === 0, ability: 1 + ((t >> 3) % lo.bar.length), target: t % 50 === 0 ? 1 + (t / 50) % 6 : 0 }));
          }
          return sim.stateHash();
        };
        expect(run(), c).toBe(run());
      }
    }
  });

  it('auto-attacks the target, respects the global cooldown and queues the next spell', () => {
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', classId: 'warrior' });
    const id = sim.monsters.findIndex((m) => !m.reserve);
    expect(id).toBeGreaterThanOrEqual(0);
    sim.step(makeInput(0, 0, 0, 0, { target: id + 1, attack: true }));
    expect(sim.hero.target).toEqual({ kind: 'monster', id });
    expect(sim.hero.autoAttack).toBe(true);
    // Charge is off the GCD: two presses in a row both work when in range and paid.
    sim.hero.res.rage = 100;
    sim.monsters[id]!.hp = sim.monsters[id]!.maxHp = 100_000;
    sim.hero.x = sim.monsters[id]!.x;
    sim.hero.y = sim.monsters[id]!.y + 1.1;
    const ev = sim.step(makeInput(0, 0, 0, 0, { ability: 1 }));
    expect(ev.some((e) => e.type === 'ability')).toBe(true);
    expect(sim.hero.gcd).toBeGreaterThan(0);
    // Pressing during the GCD queues the spell once it's close to ready.
    for (let i = 0; i < 12; i++) sim.step(makeInput(0, 0, 0, 0, { ability: 1 }));
    let fired = false;
    for (let i = 0; i < 20 && !fired; i++) fired = sim.step(NO_INPUT).some((e) => e.type === 'ability');
    expect(fired).toBe(true);
  });

  it('interrupts casts when you move', () => {
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', classId: 'mage' });
    const id = sim.monsters.findIndex((m) => !m.reserve);
    const m = sim.monsters[id]!;
    sim.hero.x = m.x;
    sim.hero.y = m.y + 4;
    const slot = sim.loadout.bar.findIndex((b) => b.id === 'm_fireball');
    sim.step(makeInput(0, 0, 0, 0, { target: id + 1, ability: slot + 1 }));
    expect(sim.hero.cast).not.toBeNull();
    const ev = sim.step(makeInput(1, 0, 0, 0));
    expect(ev.some((e) => e.type === 'castInterrupted')).toBe(true);
    expect(sim.hero.cast).toBeNull();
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
    const h = newHero('warrior');
    h.dualSpec = true;
    h.specs.push({ equipment: { weapon: 'w-mage' }, abilities: { skill: [], trait: [] }, talents: {}, bars: {} });
    const sim = new RaidSim(starterCastle('a', 'b'), { seed: 1, profile: 'standard', loadouts: raidLoadouts(h) });
    sim.step(makeInput(0, 0, 0, 0, { swap: true }));
    expect(sim.hero.swapTicks).toBeGreaterThan(0);
    for (let i = 0; i < 70; i++) sim.step(NO_INPUT);
    expect(sim.hero.classId).toBe('mage');
    expect(sim.hero.maxHp).toBe(CLASS_KITS.mage.maxHp);
    expect(sim.outcome().specsUsed).toEqual([0, 1]);
  });
});
