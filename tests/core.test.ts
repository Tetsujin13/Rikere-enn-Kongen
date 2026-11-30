import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot';
import { buildCastleMap, rotateLocal, rotateSide, Tile } from '../src/core/castleMap';
import { DEMO_CASTLE, demoCastleWithBoss } from '../src/core/castles/demo';
import { CLASS_KITS } from '../src/core/classes';
import { ELITE, MONSTERS, POTIONS, TRAPS } from '../src/core/content';
import { createRng } from '../src/core/rng';
import { ROOM_TEMPLATE_LIST } from '../src/core/rooms';
import { computeStars, timeLimitSeconds } from '../src/core/rules';
import { makeInput, NO_INPUT, type TickInput } from '../src/core/sim/input';
import { RaidSim, type SimEvent } from '../src/core/sim/raidSim';
import { BOSS_IDS, type Castle, type ClassId, type Placement } from '../src/core/types';

/** Random but reproducible input sequence, including skills, dashes and potions. */
function randomInputs(seed: number, count: number): TickInput[] {
  const rng = createRng(seed);
  const out: TickInput[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      makeInput(rng.next() * 2 - 1, rng.next() * 2 - 1.3, rng.next() * 2 - 1, rng.next() * 2 - 1, {
        attack: rng.next() < 0.3,
        skill: rng.next() < 0.02,
        dash: rng.next() < 0.02,
        potion: rng.next() < 0.005,
      }),
    );
  }
  return out;
}

const BOSS: Placement = { id: 'boss', kind: 'monster', type: 'troll_chieftain', tile: { x: 6, y: 6 } };

/** Entrance (1,2) → Hall (1,1) → Treasure (1,0) with a final boss, and extra placements in the hall. */
function testCastle(hallPlacements: Placement[], sleeping: string[] = [], treasurePlacements: Placement[] = [BOSS]): Castle {
  return {
    schemaVersion: 1,
    id: 'test',
    ownerId: null,
    name: 'Test',
    version: 1,
    heartLevel: 1,
    rooms: [
      { id: 'inn', template: 'entrance', cell: { x: 1, y: 2 }, rotation: 0, placements: [] },
      { id: 'hall', template: 'hall', cell: { x: 1, y: 1 }, rotation: 0, placements: hallPlacements },
      { id: 'skatt', template: 'treasure', cell: { x: 1, y: 0 }, rotation: 0, placements: treasurePlacements },
    ],
    validation: { castleVersion: 1, structureHash: 't', bpAtValidation: 0, targetTimeMs: 30_000, sleepingPlacementIds: sleeping },
  };
}

/** World position of a hall tile in testCastle. */
const hallTile = (x: number, y: number) => ({ x: 13 + x + 0.5, y: 13 + y + 0.5 });

function place(sim: RaidSim, x: number, y: number) {
  sim.hero.x = x;
  sim.hero.y = y;
}

const run = (sim: RaidSim, input: TickInput, n: number) => {
  for (let i = 0; i < n; i++) sim.step(input);
};

describe('castle map', () => {
  it('builds the demo castle without errors', () => {
    const map = buildCastleMap(DEMO_CASTLE);
    expect(map.errors).toEqual([]);
    expect(map.monsters.length).toBeGreaterThanOrEqual(30);
    expect(map.monsters.filter((m) => m.elite)).toHaveLength(2);
    expect(map.traps.length).toBeGreaterThanOrEqual(20);
    expect(map.links.length).toBe(14);
  });

  it('uses every room template, monster and trap in the demo castle', () => {
    const map = buildCastleMap(DEMO_CASTLE);
    expect(new Set(DEMO_CASTLE.rooms.map((r) => r.template)).size).toBe(ROOM_TEMPLATE_LIST.length);
    // Every normal monster, plus one of the three final bosses.
    expect(new Set(map.monsters.map((m) => m.type)).size).toBe(Object.keys(MONSTERS).length - BOSS_IDS.length + 1);
    expect(new Set(map.traps.map((t) => t.type)).size).toBe(Object.keys(TRAPS).length);
  });

  it('has 13 room templates with valid sizes and doors on their edges', () => {
    expect(ROOM_TEMPLATE_LIST).toHaveLength(13);
    for (const t of ROOM_TEMPLATE_LIST) {
      expect(t.rows).toHaveLength(t.cellsH * 13);
      for (const row of t.rows) expect(row).toHaveLength(t.cellsW * 13);
      for (const d of t.doors) expect(d.seg).toBeLessThan(d.side === 'N' || d.side === 'S' ? t.cellsW : t.cellsH);
    }
  });

  it('rotates sides and tiles clockwise, also for 2 × 1 rooms', () => {
    expect(rotateSide('N', 90)).toBe('E');
    expect(rotateSide('W', 180)).toBe('E');
    expect(rotateLocal({ x: 6, y: 0 }, 90)).toEqual({ x: 12, y: 6 });
    expect(rotateLocal({ x: 0, y: 0 }, 90, 26, 13)).toEqual({ x: 12, y: 0 });
    expect(rotateLocal({ x: 25, y: 12 }, 180, 26, 13)).toEqual({ x: 0, y: 0 });
    expect(rotateLocal({ x: 25, y: 0 }, 270, 26, 13)).toEqual({ x: 0, y: 0 });
  });

  it('rejects a rotated longhall that overlaps another room', () => {
    const base = testCastle([]);
    const free: Castle = { ...base, rooms: [...base.rooms, { id: 'lang', template: 'longhall', cell: { x: 0, y: 1 }, rotation: 90, placements: [] }] };
    // Rotated 90°, the longhall covers cells (0,1) and (0,2): free, so no overlap…
    expect(buildCastleMap(free).errors.join(' ')).not.toContain('overlapper');
    // …but one cell to the right it would cover the hall.
    const clash: Castle = { ...base, rooms: [...base.rooms, { id: 'lang', template: 'longhall', cell: { x: 1, y: 1 }, rotation: 90, placements: [] }] };
    expect(buildCastleMap(clash).errors.join(' ')).toContain('overlapper');
  });

  it('reports missing treasure rooms and unconnected rooms', () => {
    const noTreasure: Castle = { ...DEMO_CASTLE, rooms: DEMO_CASTLE.rooms.filter((r) => r.template !== 'treasure') };
    expect(buildCastleMap(noTreasure).errors.join(' ')).toContain('skattkammer');
    const base = testCastle([]);
    const lonely: Castle = { ...base, rooms: [...base.rooms, { id: 'ensom', template: 'hall', cell: { x: 5, y: 5 }, rotation: 0, placements: [] }] };
    expect(buildCastleMap(lonely).errors.join(' ')).toContain('ensom');
  });

  it('opens doors only between matching rooms', () => {
    const map = buildCastleMap(testCastle([]));
    // Entrance (cell 1,2) north door, local (6,0) → world (19, 26).
    expect(map.tiles[26 * map.width + 19]).toBe(Tile.Floor);
    // The hall's west door has no neighbour, so it stays a wall: local (0,6) → world (13, 19).
    expect(map.tiles[19 * map.width + 13]).toBe(Tile.Wall);
  });
});

describe('bosses in the castle map', () => {
  it('requires exactly one final boss, in the treasure room', () => {
    expect(buildCastleMap(testCastle([], [], [])).errors.join(' ')).toContain('mangler en sluttboss');
    expect(buildCastleMap(testCastle([{ ...BOSS, id: 'b2', tile: { x: 6, y: 4 } }], [], [])).errors.join(' ')).toContain('må stå i skattkammeret');
    expect(buildCastleMap(testCastle([], [], [BOSS, { ...BOSS, id: 'b2', tile: { x: 4, y: 6 } }])).errors.join(' ')).toContain('bare ha én');
    expect(buildCastleMap(testCastle([])).errors).toEqual([]);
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
  for (const classId of ['warrior', 'hunter'] as ClassId[]) {
    it(`is deterministic for the ${classId}`, () => {
      const inputs = randomInputs(42, 1500);
      const play = () => {
        const sim = new RaidSim(DEMO_CASTLE, { seed: 7, profile: 'standard', classId });
        const hashes: number[] = [];
        for (const input of inputs) {
          sim.step(input);
          if (sim.tick % 100 === 0) hashes.push(sim.stateHash());
        }
        return { hashes, final: sim.stateHash() };
      };
      expect(play()).toEqual(play());
    });

    it(`keeps the ${classId} out of walls under random input`, () => {
      const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard', classId });
      for (const input of randomInputs(99, 2500)) {
        sim.step(input);
        expect(sim.heroInsideWall()).toBe(false);
      }
    });

    for (const boss of BOSS_IDS) {
      it(`lets the bot beat ${boss} as ${classId}`, () => {
        const sim = new RaidSim(demoCastleWithBoss(boss), { seed: 3, profile: 'standard', classId });
        const bot = new Bot(sim);
        while (sim.status === 'running') sim.step(bot.input());
        expect(sim.status).toBe('won');
        const o = sim.outcome();
        console.log(`Bot (${classId} vs ${boss}): ${(o.timeMs / 1000).toFixed(1)} s, ${o.deaths} deaths, ${o.roomGold} gold, ${o.stars} stars`);
      });
    }
  }

  it('kills a snotling with two sword strikes', () => {
    const sim = new RaidSim(testCastle([{ id: 's', kind: 'monster', type: 'snotling', tile: { x: 6, y: 4 } }]), { seed: 1, profile: 'standard' });
    const m = sim.monsters[0]!;
    place(sim, m.x, m.y + 0.8);
    // Attack picks the nearest enemy as the target and starts swinging.
    sim.step(makeInput(0, 0, 0, -1, { attack: true }));
    expect(sim.hero.target).toEqual({ kind: 'monster', id: m.id });
    for (let i = 0; i < 10 && m.hp === MONSTERS.snotling.maxHp; i++) sim.step(NO_INPUT);
    expect(m.hp).toBe(MONSTERS.snotling.maxHp - CLASS_KITS.warrior.auto.damage);
    for (let i = 0; i < 40 && m.mode !== 'dead'; i++) sim.step(NO_INPUT);
    expect(m.mode).toBe('dead');
    expect(sim.roomGold).toBe(MONSTERS.snotling.goldDrop);
  });

  it('lets a hunter hit a monster from a distance with an arrow', () => {
    const sim = new RaidSim(testCastle([{ id: 's', kind: 'monster', type: 'troll', tile: { x: 6, y: 2 } }]), { seed: 1, profile: 'standard', classId: 'hunter' });
    const m = sim.monsters[0]!;
    place(sim, m.x, m.y + 6);
    sim.step(makeInput(0, 0, 0, -1, { attack: true, target: m.id + 1 }));
    for (let i = 0; i < 30 && m.hp === MONSTERS.troll.maxHp; i++) sim.step(NO_INPUT);
    expect(m.hp).toBe(MONSTERS.troll.maxHp - CLASS_KITS.hunter.auto.damage);
  });

  it('shield guards block most damage from the front but not from behind', () => {
    const sim = new RaidSim(testCastle([{ id: 'g', kind: 'monster', type: 'shield_guard', tile: { x: 6, y: 6 } }]), { seed: 1, profile: 'standard' });
    const g = sim.monsters[0]!;
    g.fx = 0;
    g.fy = 1; // facing south
    expect(sim.damageMonster(g, 12, g.x, g.y + 1, [])).toBe(2);
    expect(sim.damageMonster(g, 12, g.x, g.y - 1, [])).toBe(12);
  });

  it('barricades block the way until they are broken', () => {
    const sim = new RaidSim(testCastle([{ id: 'b', kind: 'trap', type: 'barricade', tile: { x: 6, y: 6 } }]), { seed: 1, profile: 'standard' });
    const t = sim.traps[0]!;
    const i = t.ty * sim.map.width + t.tx;
    expect(sim.grid.walk[i]).toBe(0);
    sim.damageTrap(t, 1000, []);
    expect(t.mode).toBe('gone');
    expect(sim.grid.walk[i]).toBe(1);
  });

  it('powder barrels explode, hurt monsters around them and set off other barrels', () => {
    const sim = new RaidSim(
      testCastle([
        { id: 'b1', kind: 'trap', type: 'powder_barrel', tile: { x: 4, y: 6 } },
        { id: 'b2', kind: 'trap', type: 'powder_barrel', tile: { x: 6, y: 6 } },
        { id: 's', kind: 'monster', type: 'snotling', tile: { x: 5, y: 7 } },
      ]),
      { seed: 1, profile: 'standard' },
    );
    sim.damageTrap(sim.traps[0]!, 1, []);
    run(sim, NO_INPUT, 30);
    expect(sim.traps[0]!.mode).toBe('gone');
    expect(sim.traps[1]!.mode).toBe('gone');
    expect(sim.monsters[0]!.mode).toBe('dead');
  });

  it('bear traps hold the hero in place', () => {
    const sim = new RaidSim(testCastle([{ id: 'bt', kind: 'trap', type: 'bear_trap', tile: { x: 6, y: 6 } }]), { seed: 1, profile: 'standard' });
    const p = hallTile(6, 6);
    place(sim, p.x, p.y);
    sim.step(NO_INPUT);
    expect(sim.hero.rootTicks).toBeGreaterThan(0);
    const x = sim.hero.x;
    run(sim, makeInput(1, 0, 0, 0), 10);
    expect(sim.hero.x).toBe(x);
  });

  it('potions heal 40 % and run out', () => {
    const sim = new RaidSim(testCastle([]), { seed: 1, profile: 'standard' });
    sim.hero.hp = 10;
    sim.step(makeInput(0, 0, 0, 0, { potion: true }));
    expect(sim.hero.hp).toBe(10 + Math.round(sim.hero.maxHp * POTIONS.heal));
    expect(sim.hero.potions).toBe(POTIONS.perRaid - 1);
  });

  it('sleeping monsters ignore a hero three tiles away; awake ones do not', () => {
    const placements: Placement[] = [{ id: 'zz', kind: 'monster', type: 'snotling', tile: { x: 6, y: 6 } }];
    for (const sleeping of [true, false]) {
      const sim = new RaidSim(testCastle(placements, sleeping ? ['zz'] : []), { seed: 1, profile: 'standard' });
      const m = sim.monsters[0]!;
      place(sim, m.x, m.y + 3);
      run(sim, NO_INPUT, 3);
      expect(m.aware).toBe(!sleeping);
    }
  });

  it('mimics stay dormant until the hero comes close', () => {
    const sim = new RaidSim(testCastle([{ id: 'mm', kind: 'monster', type: 'mimic', tile: { x: 6, y: 6 } }]), { seed: 1, profile: 'standard' });
    const m = sim.monsters[0]!;
    place(sim, m.x, m.y + 3);
    run(sim, NO_INPUT, 3);
    expect(m.mode).toBe('dormant');
    place(sim, m.x, m.y + 1.5);
    run(sim, NO_INPUT, 2);
    expect(m.mode).not.toBe('dormant');
  });

  it('bomb beetles explode next to the hero', () => {
    const sim = new RaidSim(testCastle([{ id: 'bb', kind: 'monster', type: 'bomb_beetle', tile: { x: 6, y: 4 } }]), { seed: 1, profile: 'standard' });
    const m = sim.monsters[0]!;
    place(sim, m.x, m.y + 2);
    run(sim, NO_INPUT, 40);
    expect(m.mode).toBe('dead');
    expect(sim.hero.hp).toBe(sim.hero.maxHp - MONSTERS.bomb_beetle.damage);
  });

  it('keeps the vault sealed until the final boss is dead', () => {
    const sim = new RaidSim(testCastle([]), { seed: 1, profile: 'standard' });
    const boss = sim.monsters.find((m) => m.boss)!;
    const v = sim.map.vault;
    place(sim, v.x, v.y + 1);
    const events: SimEvent[] = [];
    for (let i = 0; i < 3; i++) events.push(...sim.step(NO_INPUT));
    expect(sim.status).toBe('running');
    expect(events.some((e) => e.type === 'vaultSealed')).toBe(true);
    expect(boss.aware).toBe(true);
    const died: SimEvent[] = [];
    sim.damageMonster(boss, 10_000, boss.x, boss.y, died);
    expect(died.some((e) => e.type === 'vaultOpened')).toBe(true);
    sim.step(NO_INPUT);
    expect(sim.status).toBe('won');
  });

  it('elites are tougher, richer, and seal the bonus chest in their room', () => {
    const sim = new RaidSim(
      testCastle([
        { id: 'e', kind: 'monster', type: 'snotling', tile: { x: 6, y: 9 }, elite: true },
        { id: 'c', kind: 'trap', type: 'bonus_chest', tile: { x: 6, y: 2 } },
      ]),
      { seed: 1, profile: 'standard' },
    );
    const elite = sim.monsters.find((m) => m.elite)!;
    const chest = sim.traps[0]!;
    expect(elite.maxHp).toBe(MONSTERS.snotling.maxHp * ELITE.hpFactor);
    place(sim, chest.tx + 0.5, chest.ty + 1.6);
    sim.step(NO_INPUT);
    expect(chest.mode).toBe('armed');
    expect(sim.chestSealed(chest)).toBe(true);
    sim.damageMonster(elite, 10_000, elite.x, elite.y, []);
    expect(sim.roomGold).toBe(MONSTERS.snotling.goldDrop * ELITE.goldFactor);
    sim.step(NO_INPUT);
    expect(chest.mode).toBe('open');
    expect(sim.roomGold).toBe(MONSTERS.snotling.goldDrop * ELITE.goldFactor + 40);
  });

  it('the Snot King summons snotlings from its hidden reserve', () => {
    const sim = new RaidSim(testCastle([], [], [{ ...BOSS, type: 'snot_king' }]), { seed: 1, profile: 'standard' });
    const king = sim.monsters.find((m) => m.boss)!;
    const reserve = () => sim.monsters.filter((m) => m.reserve).length;
    expect(reserve()).toBe(9);
    place(sim, king.x, king.y + 4);
    run(sim, NO_INPUT, 40);
    expect(reserve()).toBe(6);
    expect(sim.monsters.filter((m) => !m.reserve && m.type === 'snotling' && m.mode !== 'dead')).toHaveLength(3);
  });

  it('bosses never leave their room', () => {
    for (const boss of BOSS_IDS) {
      const sim = new RaidSim(demoCastleWithBoss(boss), { seed: 5, profile: 'standard', classId: 'warrior' });
      const b = sim.monsters.find((m) => m.boss)!;
      const v = sim.map.vault;
      place(sim, v.x, v.y + 4);
      for (const input of randomInputs(11, 1200)) {
        sim.step(input);
        expect(sim.roomAt(b.x, b.y)).toBe(b.homeRoom);
      }
    }
  });

  it('fails the raid when the time limit runs out', () => {
    const sim = new RaidSim(testCastle([]), { seed: 1, profile: 'standard' });
    while (sim.status === 'running') sim.step(NO_INPUT);
    expect(sim.status).toBe('lost');
    expect(sim.elapsedMs).toBe(60_000);
    expect(sim.outcome().stars).toBe(0);
  });
});

describe('boss reset', () => {
  it('heals a boss to full when the hero leaves its room', async () => {
    const { DEMO_CASTLE } = await import('../src/core/castles/demo');
    const { RaidSim } = await import('../src/core/sim/raidSim');
    const { NO_INPUT } = await import('../src/core/sim/input');
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard', classId: 'hunter' });
    const boss = sim.monsters.find((m) => m.boss)!;
    // Wound it and put the hero outside its room.
    sim.alert(boss, []);
    boss.hp = boss.maxHp * 0.3;
    boss.enraged = true;
    for (let i = 0; i < 20; i++) sim.step(NO_INPUT);
    expect(boss.hp).toBe(boss.maxHp);
    expect(boss.enraged).toBe(false);
  });
});
