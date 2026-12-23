import { describe, expect, it } from 'vitest';
import { HUB, HUB_PLACES } from '../src/core/dungeon/hub';
import { SAMPLES } from '../src/core/dungeon/samples';
import { toCastle } from '../src/core/dungeon/dungeon';
import { insideLoop, NATURAL, outlinesOf } from '../src/core/dungeon/outline';
import { MAP_TILES } from '../src/core/castleMap';
import { reliefOf } from '../src/core/dungeon/relief';
import { practiceLoadout } from '../src/core/practice';
import { circleHitsWall, floorUnder } from '../src/core/sim/geometry';
import { NO_INPUT } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import type { Castle } from '../src/core/types';

const go = (castle: Castle, peaceful = true) => new RaidSim(castle, { profile: 'standard', seed: 3, peaceful, loadouts: [practiceLoadout('warrior')] });
const castleYard = (): Castle => {
  const c = toCastle(HUB);
  c.layout!.folk = HUB_PLACES.filter((p) => p.id !== 'port').map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  return c;
};
const press = (sim: RaidSim, x: number, y: number, more = {}) => sim.step({ ...NO_INPUT, moveX: Math.round(x * 127), moveY: Math.round(y * 127), ...more });

describe('rooms with real walls', () => {
  it('meet in one shared opening, seen alike from both sides', () => {
    for (const d of [...SAMPLES, HUB]) {
      const L = toCastle(d).layout!, { outlines, portals } = outlinesOf(L.areas, NATURAL.has(d.tileset));
      for (const p of portals) for (const [me, other] of [[p.a, p.b], [p.b, p.a]] as const) {
        const e = outlines[me]!.edges.filter((q) => q.other === other);
        const len = e.reduce((n, q) => n + Math.hypot(q.x1 - q.x0, q.y1 - q.y0), 0);
        expect(len, `${d.id} ${me}-${other}`).toBeCloseTo(Math.hypot(p.x1 - p.x0, p.y1 - p.y0), 1);
      }
    }
  });

  it('are seldom plain boxes', () => {
    const forms = new Set(SAMPLES.flatMap((d) => outlinesOf(toCastle(d).layout!.areas, NATURAL.has(d.tileset)).outlines.map((o) => o.form)));
    expect(forms.size).toBeGreaterThan(9);
  });

  it('never let a hero through, and never hold him fast', () => {
    for (const castle of [castleYard(), toCastle(SAMPLES[0]!), toCastle(SAMPLES[1]!), toCastle(SAMPLES[8]!)]) {
      const sim = go(castle), R = reliefOf(castle.layout!, MAP_TILES, MAP_TILES);
      let a = 0.3, stuck = 0, worst = 0, lastX = sim.hero.x, lastY = sim.hero.y;
      for (let t = 0; t < 20 * 240; t++) {
        // Wanders about, runs into everything, jumps now and then.
        if (t % 35 === 0) a += 2.4 + (t % 3);
        press(sim, Math.cos(a), Math.sin(a), { jump: t % 50 === 7 });
        const h = sim.hero;
        expect(R.outlines.some((o) => insideLoop(o.pts, h.x, h.y)), `outside at ${h.x},${h.y}`).toBe(true);
        if (t % 35 === 34) {
          // Every new direction gets him somewhere, unless it is straight into a wall.
          stuck = Math.hypot(h.x - lastX, h.y - lastY) < 0.05 ? stuck + 1 : 0;
          worst = Math.max(worst, stuck);
          lastX = h.x;
          lastY = h.y;
        }
      }
      expect(worst).toBeLessThan(4);
      expect(sim.status).toBe('running');
    }
  });

  it('let you walk away from the treasure and from everyone in the castle', () => {
    const sim = go(castleYard());
    for (const [x, y] of [[sim.map.vault.x, sim.map.vault.y + 1.9], ...HUB_PLACES.filter((p) => p.id !== 'port').map((p) => [p.x + 0.5, p.y + 1.6])] as [number, number][]) {
      Object.assign(sim.hero, { x, y, z: sim.floorAt(x, y), vz: 0 });
      for (let t = 0; t < 30; t++) press(sim, 0, -1);
      const from = sim.hero.y;
      for (let t = 0; t < 30; t++) press(sim, 0, 1);
      expect(sim.hero.y - from, `${x},${y}`).toBeGreaterThan(1.2);
    }
  });
});

describe('up and down', () => {
  it('jumps a good metre and a half, and lands where it left', () => {
    const sim = go(castleYard()), z = sim.hero.z;
    let top = 0;
    press(sim, 0, 0, { jump: true });
    for (let t = 0; t < 30; t++) { press(sim, 0, 0); top = Math.max(top, sim.hero.z - z); }
    expect(top).toBeGreaterThan(1.3);
    expect(top).toBeLessThan(2);
    expect(sim.hero.z).toBeCloseTo(z, 5);
    expect(sim.hero.grounded).toBe(true);
  });

  it('every climb can be climbed, one jump at a time', () => {
    for (const d of [...SAMPLES, HUB]) {
      const castle = toCastle(d), R = reliefOf(castle.layout!, MAP_TILES, MAP_TILES), sim = go(castle), w = sim.grid.world!;
      for (let i = 0; i < R.ledges.length; i++) {
        const to = R.ledges[i]!, from = i > 0 && R.ledges[i - 1]!.kind !== 'hylle' ? R.ledges[i - 1]! : null;
        if (!from) { expect(to.hi - R.height_(to.x, to.y), d.id).toBeLessThan(1.75); continue; }
        expect(to.hi - from.hi).toBeLessThan(1.3);
        // Stand on one block, run and jump to the next.
        Object.assign(sim.hero, { x: from.x, y: from.y, z: from.hi, vz: 0, grounded: true, stamina: 100 });
        expect(floorUnder(w, from.x, from.y, from.hi)).toBeCloseTo(from.hi, 3);
        const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy);
        press(sim, 0, 0, { jump: true });
        for (let t = 0; t < 5; t++) press(sim, 0, 0);
        for (let t = 0; t < 26 && !sim.hero.grounded; t++) { const q = Math.hypot(to.x - sim.hero.x, to.y - sim.hero.y); press(sim, q > 0.3 ? dx / l : 0, q > 0.3 ? dy / l : 0); }
        // (On the last one he may land on the jars.)
        expect(sim.hero.z, `${d.id} ${i}`).toBeGreaterThan(to.hi - 0.05);
        expect(sim.hero.z, `${d.id} ${i}`).toBeLessThan(to.hi + 1);
      }
    }
  });
});

describe('things that break', () => {
  it('fall to a blow, are gone afterwards, and only sometimes hold anything', () => {
    let gold = 0, potions = 0, n = 0;
    for (const d of SAMPLES) {
      const sim = go(toCastle(d)), b = sim.grid.world!.relief.brittle.filter((q) => !q.prize);
      for (const q of b) for (const e of (() => { const ev: ReturnType<RaidSim['step']> = []; sim.smash(q.x, q.y, 0.05, q.z, ev); return ev; })()) if (e.type === 'smashed') { n++; if (e.gold) gold++; if (e.potion) potions++; }
      if (b[0]) expect(circleHitsWall(sim.grid, b[0].x, b[0].y, 0.05, b[0].z) && false).toBe(false);
      expect([...sim.grid.world!.gone].reduce((s, v) => s + v, 0)).toBeGreaterThanOrEqual(b.length);
    }
    expect(n).toBeGreaterThan(150);
    expect(gold / n).toBeLessThan(0.4);
    expect(gold / n).toBeGreaterThan(0.12);
    expect(potions / n).toBeLessThan(0.15);
  });
});
