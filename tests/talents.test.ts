import { describe, expect, it } from 'vitest';
import { CLASS_KITS, SPELLS } from '../src/core/classes';
import { buildLoadout, knownSpells, newHero, xpForLevel } from '../src/core/hero/hero';
import { cannotAdd, cannotRemove, pointsAvailable, rowRequirement, talentEffects, talentProblems, TALENT_ROWS, type TalentPoints } from '../src/core/hero/talents';
import { RaidSim } from '../src/core/sim/raidSim';
import { makeInput } from '../src/core/sim/input';
import { DEMO_CASTLE } from '../src/core/castles/demo';
import { Bot } from '../src/core/bot';
import { CLASS_IDS, type ClassId } from '../src/core/types';

/** Spends points greedily: fill the tree in order, then the next tree. */
function spend(classId: ClassId, level: number, order: number[]): TalentPoints {
  const points: TalentPoints = {};
  const trees = CLASS_KITS[classId].trees;
  let progress = true;
  while (progress) {
    progress = false;
    for (const ti of order) {
      for (const t of [...trees[ti]!.talents].sort((a, b) => a.row - b.row || a.col - b.col)) {
        while (!cannotAdd(classId, level, points, t.id)) {
          points[t.id] = (points[t.id] ?? 0) + 1;
          progress = true;
        }
      }
      if (progress) break;
    }
  }
  return points;
}

describe('talent trees', () => {
  it('has three sound WoW-style trees per class', () => {
    const ids = new Set<string>();
    for (const c of CLASS_IDS) {
      const kit = CLASS_KITS[c];
      expect(kit.trees, c).toHaveLength(3);
      const classSpells = new Set(kit.spells.map((s) => s.id));
      const granted = new Set<string>();
      for (const tree of kit.trees) {
        const cells = new Set<string>();
        let ranks = 0;
        const byId = new Map(tree.talents.map((t) => [t.id, t]));
        for (const t of tree.talents) {
          expect(ids.has(t.id), t.id).toBe(false);
          ids.add(t.id);
          expect(t.row >= 1 && t.row <= TALENT_ROWS && t.col >= 1 && t.col <= 4, t.id).toBe(true);
          expect(cells.has(`${t.row}:${t.col}`), `${t.id} overlaps`).toBe(false);
          cells.add(`${t.row}:${t.col}`);
          ranks += t.ranks;
          if (t.requires) {
            const req = byId.get(t.requires);
            expect(req, `${t.id} requires ${t.requires}`).toBeTruthy();
            expect(req!.row, t.id).toBeLessThan(t.row);
          }
          for (const sid of Object.keys(t.effect.spellMods ?? {})) expect(classSpells.has(sid), `${t.id} boosts ${sid}`).toBe(true);
          if (t.effect.grants) {
            const s = SPELLS[t.effect.grants];
            expect(s?.classId, t.id).toBe(c);
            expect(s?.tree, t.id).toBe(tree.id);
            granted.add(t.effect.grants);
          }
        }
        expect(ranks, tree.id).toBeGreaterThanOrEqual(50);
        expect(tree.talents.filter((t) => t.effect.grants)).toHaveLength(2);
        expect(tree.talents.some((t) => t.row === TALENT_ROWS), tree.id).toBe(true);
        // Every row can be opened from the rows above it.
        for (let r = 2; r <= TALENT_ROWS; r++) {
          const above = tree.talents.filter((t) => t.row < r).reduce((s, t) => s + t.ranks, 0);
          expect(above, `${tree.id} row ${r}`).toBeGreaterThanOrEqual(rowRequirement(r));
        }
      }
      // Every talent spell is taught by exactly one talent.
      for (const s of kit.spells.filter((x) => x.level === 0)) expect(granted.has(s.id), s.id).toBe(true);
    }
  });

  it('gives 92 points at level 100: one tree full and a good way into another', () => {
    expect(pointsAvailable(100)).toBe(92);
    for (const c of CLASS_IDS) {
      const points = spend(c, 100, [0, 1, 2]);
      expect(talentProblems(c, 100, points), c).toEqual([]);
      const trees = CLASS_KITS[c].trees;
      const full = trees[0]!.talents.every((t) => (points[t.id] ?? 0) === t.ranks);
      expect(full, c).toBe(true);
      const known = knownSpells(c, 100, points).map((s) => s.id);
      for (const t of trees[0]!.talents) if (t.effect.grants) expect(known).toContain(t.effect.grants);
    }
  });

  it('only lets you take points out when nothing depends on them', () => {
    const tree = CLASS_KITS.warrior.trees[0]!;
    const r1 = tree.talents.find((t) => t.row === 1)!;
    const r2 = tree.talents.find((t) => t.row === 2)!;
    // Five points in row 1 open row 2; with a point in row 2, row 1 can't lose any.
    const points: TalentPoints = { [r1.id]: 5, [r2.id]: 1 };
    expect(talentProblems('warrior', 20, points)).toEqual([]);
    expect(cannotRemove('warrior', points, r1.id)).toMatch(/avhenger/);
    expect(cannotRemove('warrior', points, r2.id)).toBeNull();
    // An arrow: the talent below needs the one above maxed.
    const arrowed = tree.talents.find((t) => t.requires)!;
    const full = spend('warrior', 100, [0]);
    expect(cannotRemove('warrior', full, arrowed.requires!)).toMatch(/avhenger/);
    expect(cannotAdd('warrior', 8, {}, r1.id)).toMatch(/nivå 9/);
  });

  it('talents change stats and spells, and every build runs deterministically', () => {
    for (const c of CLASS_IDS) {
      for (const order of [
        [0, 1, 2],
        [1, 2, 0],
        [2, 0, 1],
      ]) {
        const h = newHero(c);
        h.xp = xpForLevel(100);
        const points = spend(c, 100, order);
        h.specs[0]!.talents[c] = points;
        const lo = buildLoadout(h);
        const te = talentEffects(c, points);
        expect(te.grants.length).toBeGreaterThanOrEqual(3);
        expect(lo.bar.length).toBe(10);
        const run = () => {
          const sim = new RaidSim(DEMO_CASTLE, { seed: 9, profile: 'standard', loadouts: [lo] });
          const bot = new Bot(sim);
          for (let t = 0; t < 1200 && sim.status === 'running'; t++) sim.step(bot.input());
          return sim.stateHash();
        };
        expect(run(), `${c} ${order}`).toBe(run());
      }
    }
  });

  it('a level 100 hero with talents beats the demo castle quickly with every class', () => {
    for (const c of CLASS_IDS) {
      const h = newHero(c);
      h.xp = xpForLevel(100);
      h.specs[0]!.talents[c] = spend(c, 100, [0, 1, 2]);
      const sim = new RaidSim(DEMO_CASTLE, { seed: 4, profile: 'standard', loadouts: [buildLoadout(h)] });
      const bot = new Bot(sim);
      while (sim.status === 'running') sim.step(bot.input());
      expect(sim.status, c).toBe('won');
      expect(sim.deaths, c).toBe(0);
    }
    void makeInput;
  });
});
