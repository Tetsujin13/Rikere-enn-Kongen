import { describe, expect, it } from 'vitest';
import {
  castleBuildPoints,
  castleProblems,
  doorLaneTiles,
  heartHeroRequirement,
  heartLimits,
  MAX_HEART_LEVEL,
  localToRoom,
  makeValidation,
  placementProblem,
  roomFits,
  roomTiles,
  roomToLocal,
  starterCastle,
  validationState,
} from '../src/core/building';
import { Bot } from '../src/core/bot';
import { RaidSim } from '../src/core/sim/raidSim';
import { ROOM_TEMPLATE_LIST } from '../src/core/rooms';
import type { Castle, RoomInstance, Rotation } from '../src/core/types';

function killed(sim: RaidSim): Set<string> {
  return new Set(sim.monsters.filter((m) => m.mode === 'dead' && !m.reserve).map((m) => m.placementId));
}

function validated(c: Castle): Castle {
  const sim = new RaidSim(c, { seed: 11, profile: 'standard', classId: 'warrior', timeLimitSeconds: 300 });
  const bot = new Bot(sim);
  while (sim.status === 'running') sim.step(bot.input());
  expect(sim.status).toBe('won');
  return { ...c, validation: makeValidation(c, sim.outcome().timeMs, killed(sim)) };
}

describe('building rules', () => {
  it('gives new players a playable starter castle within the level 1 limits', () => {
    const c = starterCastle('p1', 'Testborg');
    expect(castleProblems(c)).toEqual([]);
    const limits = heartLimits(1);
    expect(c.rooms.length).toBeLessThanOrEqual(limits.maxRooms);
    expect(castleBuildPoints(c)).toBeLessThanOrEqual(limits.buildPoints);
    expect(validationState(c).kind).toBe('needs-validation');
  });

  it('gives more build points with the heart level and the hero level', () => {
    expect(heartLimits(1, 1)).toMatchObject({ buildPoints: 40, heartPoints: 40, heroPoints: 0, maxRooms: 5 });
    expect(heartLimits(1, 30).buildPoints).toBe(69);
    expect(heartLimits(10, 100)).toMatchObject({ buildPoints: 359, maxRooms: 16 });
    expect(heartLimits(99, 500).buildPoints).toBe(359);
    for (let h = 2; h <= MAX_HEART_LEVEL; h++) expect(heartLimits(h).buildPoints).toBeGreaterThan(heartLimits(h - 1).buildPoints);
    expect(heartHeroRequirement(4)).toBe(10);
    expect(heartHeroRequirement(MAX_HEART_LEVEL)).toBeNull();
  });

  it("counts the owner's hero level when checking a castle", () => {
    const c = starterCastle('p1', 'Testborg');
    const hall = c.rooms.find((r) => r.template === 'hall')!;
    const spots = [
      [3, 3], [9, 3], [3, 9], [9, 9], [5, 3], [7, 3], [5, 9], [7, 9],
    ];
    hall.placements.push(...spots.map(([x, y], i) => ({ id: `t${i}`, kind: 'monster' as const, type: 'troll' as const, tile: { x: x!, y: y! } })));
    const bp = castleBuildPoints(c);
    expect(bp).toBeGreaterThan(40);
    expect(castleProblems(c, 1).some((p) => p.includes('byggepoeng'))).toBe(true);
    expect(castleProblems(c, bp - 39).some((p) => p.includes('byggepoeng'))).toBe(false);
  });

  it('validates by beating the castle, then tells soft and full changes apart', () => {
    const c = validated(starterCastle('p1', 'Testborg'));
    expect(validationState(c).kind).toBe('live');
    expect(c.validation!.targetTimeMs).toBeGreaterThan(0);

    // Moving a monster is a soft change: still live.
    const hall = c.rooms.find((r) => r.template === 'hall')!;
    const moved: Castle = {
      ...c,
      version: c.version + 1,
      rooms: c.rooms.map((r) => (r.id === hall.id ? { ...r, placements: r.placements.map((p) => (p.id === 's1' ? { ...p, tile: { x: 3, y: 4 } } : p)) } : r)),
    };
    expect(validationState(moved).kind).toBe('adjusted');

    // Rotating a room changes the structure: validate again.
    const rotated: Castle = { ...c, version: c.version + 1, rooms: c.rooms.map((r) => (r.id === hall.id ? { ...r, rotation: 90 as Rotation } : r)) };
    expect(validationState(rotated).kind).toBe('needs-validation');

    // Far more build points than at validation: validate again.
    const extra: RoomInstance = {
      ...hall,
      placements: [
        ...hall.placements,
        { id: 'x1', kind: 'monster', type: 'troll', tile: { x: 3, y: 9 } },
        { id: 'x2', kind: 'monster', type: 'troll', tile: { x: 9, y: 9 } },
      ],
    };
    const heavier: Castle = { ...c, version: c.version + 1, rooms: c.rooms.map((r) => (r.id === hall.id ? extra : r)) };
    expect(validationState(heavier).kind).toBe('needs-validation');
  });

  it('keeps unkilled monsters asleep after validation', () => {
    const c = starterCastle('p1', 'Testborg');
    const v = makeValidation(c, 30_000, new Set(['s1']));
    expect(v.sleepingPlacementIds).toContain('s2');
    expect(v.sleepingPlacementIds).not.toContain('s1');
    expect(v.sleepingPlacementIds).not.toContain('boss');
  });

  it('maps tiles between template and rotated room both ways', () => {
    for (const t of ROOM_TEMPLATE_LIST) {
      for (const rotation of [0, 90, 180, 270] as Rotation[]) {
        const room: RoomInstance = { id: 'r', template: t.id, cell: { x: 0, y: 0 }, rotation, placements: [] };
        const size = roomTiles(room);
        for (const p of [
          { x: 0, y: 0 },
          { x: 3, y: 7 },
          { x: size.w - 1, y: size.h - 1 },
        ]) {
          const local = roomToLocal(room, p);
          expect(localToRoom(room, local)).toEqual(p);
        }
      }
    }
  });

  it('refuses walls, door lanes and taken tiles, but lets barricades block doors', () => {
    const c = starterCastle('p1', 'Testborg');
    const hall = c.rooms.find((r) => r.template === 'hall')!;
    expect(placementProblem(hall, { x: 0, y: 0 }, { kind: 'monster', type: 'snotling' })).toBe('ikke gulv');
    const lane = [...doorLaneTiles(hall)][0]!.split(',').map(Number) as [number, number];
    const laneTile = { x: lane[0], y: lane[1] };
    expect(placementProblem(hall, laneTile, { kind: 'trap', type: 'spikes' })).toMatch(/døråpningen/);
    expect(placementProblem(hall, laneTile, { kind: 'trap', type: 'barricade' })).toBeNull();
    expect(placementProblem(hall, { x: 4, y: 5 }, { kind: 'trap', type: 'spikes' })).toBe('ruten er opptatt');
    expect(placementProblem(hall, { x: 4, y: 5 }, { kind: 'monster', type: 'troll_chieftain' })).toMatch(/bossrommet/);
  });

  it('does not let rooms overlap or leave the grid', () => {
    const c = starterCastle('p1', 'Testborg');
    const room: RoomInstance = { id: 'n', template: 'corridor', cell: { x: 2, y: 2 }, rotation: 0, placements: [] };
    expect(roomFits(c, room)).toBe(false);
    expect(roomFits(c, { ...room, cell: { x: 3, y: 2 } })).toBe(true);
    expect(roomFits(c, { ...room, cell: { x: 6, y: 2 } })).toBe(false);
    const long: RoomInstance = { id: 'l', template: 'longhall', cell: { x: 5, y: 0 }, rotation: 0, placements: [] };
    expect(roomFits(c, long)).toBe(false);
    expect(roomFits(c, { ...long, rotation: 90 })).toBe(true);
  });

  it('notices unbreakable traps walling off the treasure', () => {
    const c = starterCastle('p1', 'Testborg');
    const wall: Castle = {
      ...c,
      rooms: c.rooms.map((r) =>
        r.template === 'corridor'
          ? { ...r, placements: [5, 6, 7].map((x) => ({ id: `a${x}`, kind: 'trap' as const, type: 'arrow_trap' as const, tile: { x, y: 2 } })) }
          : r,
      ),
    };
    expect(castleProblems(wall).some((p) => p.includes('sperrer veien'))).toBe(true);
    const barricades: Castle = {
      ...c,
      rooms: c.rooms.map((r) => (r.template === 'corridor' ? { ...r, placements: [5, 6, 7].map((x) => ({ id: `b${x}`, kind: 'trap' as const, type: 'barricade' as const, tile: { x, y: 2 } })) } : r)),
    };
    expect(castleProblems(barricades)).toEqual([]);
  });

  it('reports a castle without a treasure room', () => {
    const c = starterCastle('p1', 'Testborg');
    const broken: Castle = { ...c, rooms: c.rooms.filter((r) => r.template !== 'treasure') };
    expect(castleProblems(broken).length).toBeGreaterThan(0);
  });
});
